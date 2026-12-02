/* SPDX-License-Identifier: MIT */
(function (ns) {
  'use strict';
  const names = 'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ');
  const pitch = n => names[(n%12+12)%12] + (Math.floor(n/12)-1);
  const bases = [[74,'L',4],[77,'R',5],[81,'A',2],[83,'Y',0],[86,'X',3]];
  const bottom=71,top=89;
  const neutral = {mask:0,hat:15,ly:128,label:'松键'};
  const combos = bases.flatMap(([n,key,bit]) => [-1,0,1].flatMap(stick => [-1,0,1].map(pad => ({
    n:n+2*stick+pad, key, stick, pad, mask:1<<bit,
    hat:pad===1?0:pad===-1?4:15, ly:stick===1?0:stick===-1?255:128,
    label:key+(pad?' + 十字'+(pad>0?'↑':'↓'):'')+(stick?' + 左杆'+(stick>0?'↑':'↓'):'')
  }))));
  const chart = new Map();
  for(let n=bottom;n<=top;n++) chart.set(n, combos.filter(c=>c.n===n).sort((a,b)=>cost(a)-cost(b)));
  function cost(c){return Number(!!c.pad)+Number(!!c.stick)*1.1;}
  function fitOctaves(notes){
    const pitches=[...chart.keys()];
    let previous=[];
    for(const note of notes){
      const candidates=pitches.filter(p=>(p-note)%12===0);
      previous=candidates.map(pitch=>{
        const offset=pitch-note;
        const bias=Math.abs(offset)/60+cost(chart.get(pitch)[0])*.025;
        let winner=null,weight=Infinity;
        for(const candidate of previous){
          const score=candidate.weight+Math.abs(offset-candidate.offset)/12;
          if(score<weight){weight=score;winner=candidate;}
        }
        return {pitch,offset,previous:winner,weight:bias+(winner?weight:0)};
      });
    }
    let best=previous.reduce((a,b)=>a.weight<=b.weight?a:b);
    const fitted=[];
    while(best){fitted.push(best.pitch);best=best.previous;}
    return fitted.reverse();
  }
  function parse(text, {stream=false}={}) {
    const notes=[];
    for(const word of text.replace(/;[^\n]*/g,'').split(/[\s|]+/).filter(Boolean)){
      if(!stream&&notes.length>=2048) throw Error('输入太长，请把乐谱拆成几段。');
      const m=/^(?:(R|-)|([A-G])([#b♯♭]?)(-?\d))(?::(\d+(?:\.\d+)?|\d+\/\d+))?$/.exec(word);
      if(!m) throw Error('无法识别：'+word+'。示例：C#4:1/2 D4 R:0.5');
      const beats=(m[5]||'1').split('/').map(Number).reduce((a,b)=>a/b);
      if(!Number.isFinite(beats)||beats<1/1024||beats>64) throw Error('音符长度需在 1/1024–64 拍：'+word);
      const note=m[1]?null:12*(Number(m[4])+1)+({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[m[2]]+('#♯'.includes(m[3])&&m[3]?1:'b♭'.includes(m[3])&&m[3]?-1:0);
      if(note!==null&&(note<0||note>127)) throw Error('超出 MIDI 音域：'+word);
      notes.push({note,beats});
    }
    if(!notes.some(x=>x.note!==null)) throw Error('请至少输入一个音。');
    return notes;
  }
  function compile(notes,{bpm=100,shift='auto',gap=42,policy='strict',stream=false}={}) {
    if(!Number.isFinite(bpm)||bpm<30||bpm>300||!Number.isInteger(gap)||gap<32||gap>160) throw Error('请使用 30–300 BPM，并将松键间隔设为 32–160 ms。');
    const actual=notes.filter(x=>x.note!==null).map(x=>x.note);
    if(!actual.length) throw Error('没有可演奏的音符。');
    let min=Infinity,max=-Infinity;
    for(const note of actual){min=Math.min(min,note);max=Math.max(max,note);}
    if(shift==='auto'){
      const options=Array.from({length:19},(_,i)=>bottom-min+i).filter(s=>max+s<=top);
      const octaves=options.filter(s=>s%12===0);
      const allowed=octaves.length?octaves:options;
      if(octaves.length||(policy!=='fold'&&allowed.length)){
        allowed.sort((a,b)=>Math.abs(a)-Math.abs(b)||a-b);
        shift=allowed[0];
      }else if(policy==='fold')shift=0;
      else throw Error('这段旋律跨 '+(max-min)+' 个半音，陶笛最多 18 个。请截取片段，或启用八度折叠。');
    }else shift=Number(shift);
    if(!Number.isInteger(shift)||Math.abs(shift)>127) throw Error('移调必须是整数。');
    const fitted=policy==='fold'?fitOctaves(actual.map(n=>n+shift)):null;
    const rows=[],frames=[];let end=0,rounded=0,folded=0,noteIndex=0;
    for(const x of notes){
      const start=Math.round(end);
      end+=x.beats*60000/bpm;
      const ms=Math.round(end)-start;
      let n=x.note===null?null:x.note+shift;
      if(n===null){
        for(let left=ms;left>0;left-=60000) frames.push({...neutral,ms:Math.min(60000,left)});
        rows.push({n,ms,start,label:'休止'});
        continue;
      }
      const original=n;
      if(fitted){
        n=fitted[noteIndex++];
        folded+=Number(n!==original);
      }
      const c=chart.get(n)?.[0];
      if(!c) throw Error(pitch(original)+' 超出 B4–F6；请自动移调或启用八度折叠。');
      const g=Math.min(gap, Math.max(32,Math.floor(ms/3)));
      if(ms<64) throw Error('第 '+(rows.length+1)+' 项太短（'+ms+' ms）；请降速或延长到至少 64 ms。');
      const attack=ms-g;
      if(attack>60000) throw Error('单个长音不能超过 60 秒。');
      if (g!==gap) rounded++;
      frames.push({...c,ms:attack},{...neutral,ms:g});
      rows.push({...c,n,ms,start,attack});
    }
    if(!stream&&(frames.length>2048||end>300000)) throw Error('一次最多 2,048 个手柄帧、5 分钟。请拆分乐谱。');
    return {rows,frames,shift,folded,rounded,ms:Math.round(end)};
  }
  function encode(frames, {freePlay=false}={}) {
    const bytes=new Uint8Array(8+frames.length*8);
    bytes.set([79,67,82,49]); // OCR1
    const dv=new DataView(bytes.buffer);
    dv.setUint16(4,frames.length,true);
    if(freePlay) dv.setUint16(6,1,true);
    frames.forEach((f,i)=>{const at=8+i*8;dv.setUint16(at,f.ms,true);dv.setUint16(at+2,f.mask,true);bytes[at+4]=f.hat;bytes[at+5]=f.ly;});
    return bytes;
  }
  function asText(notes){
    return notes.map(x=>(x.note===null?'R':pitch(x.note))+(x.beats===1?'':':'+Number(x.beats.toFixed(5)))).join(' ');
  }
  Object.assign(ns,{pitch,parse,compile,encode,asText,chart,bases,neutral});
})(typeof module==='object'?module.exports:(window.Ocarina={}));
