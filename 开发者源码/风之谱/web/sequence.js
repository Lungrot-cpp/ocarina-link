/* SPDX-License-Identifier: MIT */
(function(ns){
  // Read the public Online Sequencer note stream into the same model as a MIDI file.
  function fields(view,start,end,visit){
    let i=start;
    function number(){
      let result=0;
      for(let shift=0;shift<70;shift+=7){
        if(i>=end)throw Error('音序文件被截断。');
        const b=view.getUint8(i++);
        if(shift<32)result|=(b&127)<<shift;
        if(b<128)return result>>>0;
      }
      throw Error('音序字节无效。');
    }
    while(i<end){
      const tag=number(),id=tag>>>3,wire=tag&7;
      if(wire===0){visit(id,number(),wire);continue;}
      if(wire===2){
        const size=number();
        if(size>end-i)throw Error('音序文件被截断。');
        visit(id,[i,i+size],wire);i+=size;continue;
      }
      const size=wire===5?4:wire===1?8:0;
      if(!size||size>end-i)throw Error('音序字段无效。');
      if(wire===5)visit(id,view.getFloat32(i,true),wire);
      i+=size;
    }
  }
  const ppq=384;
  const drums=new Set([2,31,36,39,40,42,53,60,64]);
  function readSequence(bytes){
    const view=new DataView(bytes);
    if(view.byteLength>2*1024*1024)throw Error('音序超过 2 MB。');
    const parts=new Map(),markers=[];
    let bpm=110,noteCount=0;
    fields(view,0,view.byteLength,(id,region,wire)=>{
      if(wire!==2||id<1||id>3)return;
      const [a,b]=region;
      if(id===1){
        fields(view,a,b,(field,value,type)=>{if(field===1&&type===0&&value>=10&&value<=999)bpm=value;});
        return;
      }
      const data=[];
      fields(view,a,b,(field,value,type)=>{if(type!==2)data[field]=value;else if(field===7)data.annotation=true;});
      if(id===3){
        const speed=data[4];
        if((data[2]??0)===0&&speed>=10&&speed<=999){
          markers.push({t:Math.round((data[1]??0)*96),v:Math.round(60000000/speed)});
        }
        return;
      }
      if(data.annotation)return;
      const note=data[1]??0, instrument=data[4]??0;
      const start=Math.round((data[2]??0)*96),end=Math.round(start+(data[3]??0)*96);
      if(!Number.isInteger(note)||note>107||instrument>1000000||drums.has(instrument%10000)||
        !Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>10000000)return;
      if(++noteCount>32000)throw Error('音序音符太多。');
      if(!parts.has(instrument))parts.set(instrument,[]);
      parts.get(instrument).push({note,start,end,velocity:50});
    });
    const tracks=[...parts.entries()].sort((a,b)=>a[0]-b[0]).map(([instrument,events],i)=>({
      track:i+1,channel:i+1,instrument,label:'声部 '+(i+1)+' · 乐器 '+instrument+' · '+events.length+' 音',events
    }));
    if(!tracks.length)throw Error('没有可用的旋律声部。');
    return {tracks,tempos:[{t:0,v:Math.round(60000000/bpm)},...markers],ppq};
  }
  ns.readSequence=readSequence;
})(typeof module==='object'?module.exports:window.Ocarina);

