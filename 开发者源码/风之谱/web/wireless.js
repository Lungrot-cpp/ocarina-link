/* SPDX-License-Identifier: MIT */
(() => {
  const statusPeriod = 1700;
  const actions = {
    join:[0x30,15,450], confirm:[4,15,140], back:[2,15,140], home:[0x1000,15,140],
    up:[0,0,140], right:[0,2,140], down:[0,4,140], left:[0,6,140],
    ocarina:[0,6,140], test:[16,15,550]
  };
  function crc(bytes){
    let value=0;
    for(const byte of bytes){
      value^=byte;
      for(let i=0;i<8;i++)value=((value<<1)^((value&128)?7:0))&255;
    }
    return value;
  }
  function packet(sequence,frame,zr=false){
    const bytes=new Uint8Array(38);
    bytes.set([0xaa,0x55,1,33,sequence,1]);
    const wire=new DataView(bytes.buffer);
    // SwitchKBM's face buttons use Xbox positions. Convert the Nintendo labels.
    const mask=frame?.mask||0, hat=frame?.hat??15;
    let buttons=mask&0x30;
    if(mask&1)buttons|=4;           // Y
    if(mask&2)buttons|=1;           // B
    if(mask&4)buttons|=2;           // A
    if(mask&8)buttons|=8;           // X
    if(mask&0x1000)buttons|=1<<16;   // HOME
    if(zr)buttons|=1<<7;
    if(hat===0)buttons|=1<<10;
    if(hat===2)buttons|=1<<13;
    if(hat===4)buttons|=1<<11;
    if(hat===6)buttons|=1<<12;
    wire.setUint32(7,buttons,true);
    wire.setInt16(13,frame?.ly===0?-512:frame?.ly===255?511:0,true);
    wire.setInt16(31,8192,true);
    bytes[37]=crc(bytes.subarray(2,37));
    return bytes;
  }
  function decodeScore(body){
    const bytes=Uint8Array.from(atob(body),c=>c.charCodeAt(0));
    if(bytes.length<16||String.fromCharCode(...bytes.subarray(0,4))!=='OCR1')throw Error('无效的按键谱。');
    const data=new DataView(bytes.buffer);
    const count=data.getUint16(4,true);
    if(bytes.length!==8+count*8||count>2048)throw Error('无效的按键帧数。');
    const frames=[];
    let end=0;
    for(let i=0;i<count;i++){
      const offset=8+8*i;
      end+=data.getUint16(offset,true);
      frames.push({end,mask:data.getUint16(offset+2,true),hat:bytes[offset+4],ly:bytes[offset+5]});
    }
    return {frames,zr:!!(data.getUint16(6,true)&1)};
  }
  function createWireless(){
    let port=null,reader=null,writer=null,timer=0,lastStatus=-Infinity,openedAt=0;
    let queue=null,sequence=0,writing=false,opening=false,pending=[];
    let lastHid=-Infinity,logTail='';
    const decoder=new TextDecoder();
    const ready=()=>!!port&&performance.now()-lastStatus<statusPeriod;
    function status(){
      return {device:'ocarina-link',protocol:1,usb:ready(),bluetooth:ready()&&performance.now()-lastHid<2500,handoff:true,freePlay:true,
        waitingMs:port?performance.now()-openedAt:0,
        playing:queue?.kind==='play',setupBusy:queue?.kind==='handoff',
        elapsed:queue?Math.max(0,performance.now()-queue.start):0};
    }
    function feed(bytes){
      const lines=(logTail+decoder.decode(bytes,{stream:true})).split('\n');
      logTail=lines.pop().slice(-140);
      for(const line of lines){
        if(line.includes('Switch desconectado'))lastHid=-Infinity;
        else if(/HID tx\/s=[1-9]|Switch conectado \(BTstack HID\)/.test(line))lastHid=performance.now();
      }
      pending.push(...bytes);
      while(pending.length>=7){
        const head=pending.indexOf(0xaa);
        if(head<0){pending=[];return;}
        if(head>0)pending.splice(0,head);
        if(pending.length<7)return;
        if(pending[1]===0x55&&pending[2]===3&&pending[3]===2&&crc(pending.slice(2,6))===pending[6]){
          lastStatus=performance.now();
          pending.splice(0,7);
        }else pending.shift();
      }
    }
    function tick(){
      if(!ready()){queue=null;return;}
      if(!writer||writing)return;
      if(queue){
        const elapsed=performance.now()-queue.start;
        while(queue.index<queue.frames.length&&elapsed>=queue.frames[queue.index].end)queue.index++;
        if(queue.index>=queue.frames.length)queue=null;
      }
      writing=true;
      writer.write(packet(sequence++&255,queue?.frames[queue.index],queue?.zr))
        .catch(()=>close()).finally(()=>{writing=false;});
    }
    async function close(){
      const current={port,reader,writer};
      if(!current.port)return;
      clearInterval(timer);
      queue=null;port=null;reader=null;writer=null;lastStatus=lastHid=-Infinity;logTail='';
      try{await current.reader?.cancel();}catch{}
      try{current.reader?.releaseLock();}catch{}
      try{await current.writer?.write(packet(sequence++&255));}catch{}
      try{current.writer?.releaseLock();}catch{}
      try{await current.port.close();}catch{}
    }
    async function connect(){
      if(port||opening)return;
      if(typeof navigator.serial?.requestPort!=='function')throw Error('请用桌面 Chrome 或 Edge 打开此 HTML。');
      opening=true;
      try{
        const selected=await navigator.serial.requestPort();
        await selected.open({baudRate:115200});
        port=selected;
        openedAt=performance.now();
        writer=port.writable.getWriter();
        reader=port.readable.getReader();
        const activeReader=reader;
        pending=[];
        timer=setInterval(tick,8);
        (async()=>{
          while(reader===activeReader){
            const {done,value}=await activeReader.read();
            if(done)break;
            feed(value);
          }
        })().catch(()=>{}).finally(()=>{if(reader===activeReader)close();});
      }catch(error){
        await close();
        if(error.name==='NetworkError'||error.name==='InvalidStateError'){
          throw Error('串口打开失败。请关闭其他风之谱或烧录标签页，再拔插 ESP32 的 USB 线，只在当前页重新连接开发板串口。');
        }
        throw error;
      }
      finally{opening=false;}
    }
    async function request(path,body){
      if(path==='status')return status();
      if(path==='stop'){queue=null;tick();return status();}
      if(!ready())throw Error('尚未收到无线固件的串口状态。');
      if(queue)throw Error('请先停止当前动作。');
      if(path==='play'){
        queue={...decodeScore(body),kind:'play',start:performance.now(),index:0};
      }else if(path==='handoff'&&actions[body]){
        const [mask,hat,end]=actions[body];
        queue={frames:[{mask,hat,end}],kind:'handoff',start:performance.now(),index:0};
      }else throw Error('未知的控制操作。');
      tick();
      return status();
    }
    return {connect,close,request,portOpen:()=>!!port};
  }
  window.Ocarina.createWireless=createWireless;
})();
