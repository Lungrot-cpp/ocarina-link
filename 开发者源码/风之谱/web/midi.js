/* SPDX-License-Identifier: MIT */
(function(ns) {
  'use strict';
  function readMidi(buf) {
    const d=new DataView(buf);let i=0,limit=d.byteLength;
    const need=n=>{if(i+n>limit)throw Error('MIDI 文件已截断');};
    const byte=()=>{need(1);return d.getUint8(i++);};
    const u16=()=>{need(2);const n=d.getUint16(i);i+=2;return n;};
    const u32=()=>{need(4);const n=d.getUint32(i);i+=4;return n;};
    const tag=()=>String.fromCharCode(byte(),byte(),byte(),byte());
    const vlq=()=>{let n=0;for(let j=0;j<4;j++){const b=byte();n=(n<<7)|(b&127);if(b<128)return n;}throw Error('无效 MIDI VLQ');};
    if(tag()!=='MThd')throw Error('需要标准 .mid 或 .midi 文件');
    const len=u32();if(len<6)throw Error('无效 MIDI 文件头');need(len);
    const after=i+len, type=u16(), count=u16(), ppq=u16();i=after;
    if(type>1||!ppq||ppq&32768||count<1||count>128)throw Error('支持 MIDI 0/1 与 PPQ 时间；不支持 MIDI 2 或 SMPTE');
    const tracks=[],tempos=[];
    const decoder=new TextDecoder();
    for(let tr=0;tr<count;tr++){
      limit=d.byteLength;
      if(tag()!=='MTrk')throw Error('找不到 MIDI 音轨');
      const length=u32();need(length);limit=i+length;
      let t=0,last=0,name='',instrument='';
      const pending=new Map(), byChannel=new Map(), programs=Array(16).fill(null);
      while(i<limit){
        t+=vlq();let status=byte();
        if(status<128){if(!last)throw Error('无效 MIDI 状态');i--;status=last;}
        if(status===255){
          last=0;const meta=byte(), n=vlq();need(n);
          if(meta===81&&n===3){const v=(d.getUint8(i)<<16)|(d.getUint8(i+1)<<8)|d.getUint8(i+2);if(v)tempos.push({t,v});}
          if((meta===3||meta===4)&&n){
            const label=decoder.decode(new Uint8Array(buf,i,Math.min(n,120))).replace(/[\u0000-\u001f]/g,' ').trim();
            if(meta===3)name=label;
            if(meta===4)instrument=label;
          }
          i+=n;
          if(meta===47){i=limit;break;}
          continue;
        }
        if(status===240||status===247){last=0;const n=vlq();need(n);i+=n;continue;}
        if(status>=240)throw Error('不支持此 MIDI 系统事件');
        last=status;const kind=status>>4,ch=status&15,a=byte(), b=(kind===12||kind===13)?0:byte();
        if(a>127||b>127)throw Error('无效 MIDI 数据');
        if(kind===12){programs[ch]=a;continue;}
        if((kind!==8&&kind!==9)||ch===9)continue;
        const k=ch*128+a;
        if(kind===9&&b>0){
          if(!pending.has(k))pending.set(k,[]);
          pending.get(k).push({start:t,program:programs[ch],velocity:b});
        }
        else if(pending.get(k)?.length){
          const event=pending.get(k).shift();
          if(t<=event.start)continue;
          if(!byChannel.has(ch))byChannel.set(ch,[]);
          byChannel.get(ch).push({...event,end:t,note:a});
        }
      }
      for(const [ch,events] of byChannel){
        const track=tr+1,channel=ch+1;
        const patches=[...new Set(events.map(e=>e.program).filter(n=>n!==null))];
        const label=[name,instrument,patches.length?'GM '+patches.map(n=>n+1).join('/'):''].filter(Boolean).join(' · ');
        tracks.push({track,channel,name,instrument,programs:patches,label:'轨 '+track+' / 声道 '+channel+(label?' · '+label:'')+' · '+events.length+' 音',events});
      }
    }
    if(!tracks.length)throw Error('MIDI 没有可用的旋律轨（已忽略打击乐）');
    return {tracks,tempos,ppq};
  }
  function tempoMap(tempos, ppq){
    const points=[{tick:0,microseconds:0,tempo:500000}];
    for(const {t,v} of tempos){
      const last=points.at(-1);
      if(t===last.tick)last.tempo=v;
      else points.push({tick:t,microseconds:last.microseconds+(t-last.tick)*last.tempo/ppq,tempo:v});
    }
    return tick=>{
      let low=0, high=points.length-1;
      while(low<high){
        const mid=Math.ceil((low+high)/2);
        if(points[mid].tick<=tick)low=mid;
        else high=mid-1;
      }
      const point=points[low];
      return point.microseconds+(tick-point.tick)*point.tempo/ppq;
    };
  }
  function upperVoice(events, minimum){
    const boundaries=[];
    for(const event of events){
      if(event.note<minimum)continue;
      boundaries.push({tick:event.start,start:true,event},{tick:event.end,start:false,event});
    }
    boundaries.sort((a,b)=>a.tick-b.tick);
    const active=new Set(), selected=[];
    let previous=null;
    for(let i=0;i<boundaries.length;){
      const tick=boundaries[i].tick;
      while(i<boundaries.length&&boundaries[i].tick===tick){
        const {start,event}=boundaries[i++];
        if(start)active.add(event);else active.delete(event);
      }
      let highest=null;
      for(const event of active){
        if(!highest||event.note>highest.note||(event.note===highest.note&&event.start>highest.start))highest=event;
      }
      if(highest!==previous){
        if(previous)selected.at(-1).end=tick;
        if(highest)selected.push({note:highest.note,start:tick,end:highest.end});
        previous=highest;
      }
    }
    return selected;
  }
  function melody(midi, track, {preserveTempo=false,upper=false,minimum=0}={}) {
    const source=midi.tracks[track].events;
    const ev=upper?upperVoice(source,minimum):source.slice().sort((a,b)=>a.start-b.start||b.note-a.note);
    const tempos=midi.tempos.slice().sort((a,b)=>a.t-b.t);
    const first=tempos[0];
    const bpm=Math.max(30,Math.min(300,Math.round(60000000/(first?.t===0?first.v:500000))));
    const timeAt=preserveTempo?tempoMap(tempos,midi.ppq):null;
    const beats=(start,end)=>timeAt?(timeAt(end)-timeAt(start))*bpm/60000000:(end-start)/midi.ppq;
    const out=[];let cursor=ev[0]?.start??0, skipped=0;
    for(let i=0;i<ev.length;){
      const e=ev[i++],start=e.start;
      while(i<ev.length&&ev[i].start===start){i++;skipped++;}
      const end=Math.min(e.end,ev[i]?.start??e.end);
      if(start>cursor)out.push({note:null,beats:beats(cursor,start)});
      if(end>start)out.push({note:e.note,beats:beats(start,end)});
      cursor=end;
    }
    return {notes:out,bpm,skipped,tempos:tempos.length};
  }
  Object.assign(ns,{readMidi,melody});
})(typeof module==='object'?module.exports:window.Ocarina);
