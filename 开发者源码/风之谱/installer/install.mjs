/* SPDX-License-Identifier: MIT */
const $=id=>document.getElementById(id);
const start=$('install'), manual=$('manual'), meter=$('flashProgress');
const status=(str,bad=false)=>{$('flashStatus').textContent=str;$('flashStatus').classList.toggle('error',bad);};
const supported=window.isSecureContext&&typeof navigator.serial?.requestPort==='function';
let busy=false, retry=false;
function buttons(){start.disabled=manual.disabled=!supported||busy;manual.hidden=!retry;}
const log=$('log');
const terminal={
  clean:()=>{log.textContent='';},
  writeLine:s=>terminal.write(s+'\n'),
  write:s=>{log.textContent=(log.textContent+s).slice(-24000);log.scrollTop=log.scrollHeight;}
};
const hex=buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('');
async function run(forceBoot){
  if(!supported||busy)return;
  busy=true;buttons();meter.value=0;terminal.clean();
  let serial, transport, verified=false, selected=false, startupWarning='';
  try{
    status('请选择刚接上的 USB 串口。');
    serial=await navigator.serial.requestPort();
    selected=true;
    const images=FACTORY.segments||[{...FACTORY,address:0}];
    const fileArray=[];
    for(const image of images){
      const data=Uint8Array.from(atob(image.base64),c=>c.charCodeAt(0));
      if(await hex(await crypto.subtle.digest('SHA-256',data))!==image.sha256)throw Error('安装文件校验失败，请重新下载。');
      fileArray.push({address:image.address,data});
    }
    status('正在识别芯片和闪存…');
    transport=new Transport(serial);
    const writer=new ESPLoader({transport,baudrate:115200,terminal});
    const description=await writer.main(forceBoot?'no_reset':'default_reset');
    const chip=FACTORY.chip||'ESP32-S3';
    if(writer.chip?.CHIP_NAME!==chip)throw Error('识别到 '+description+'。此固件只支持 '+chip+'，没有写入。');
    if(writer.secureDownloadMode)throw Error('此设备处于安全下载模式，向导不会写入。');
    const size=await writer.detectFlashSize();
    if(!/^\d+MB$/.test(size||'')||parseInt(size,10)<4)throw Error('未检测到至少 4 MB 的闪存，没有写入。');
    status('正在烧录固件，请保持 USB 连接。');
    let checkingFile=0;
    await writer.writeFlash({
      fileArray,flashSize:'keep',flashMode:'keep',flashFreq:'keep',
      eraseAll:false,compress:true,
      calculateMD5Hash:()=>images[checkingFile++].md5,
      reportProgress:(index,done,total)=>{
        meter.value=Math.round(99*(index+(total?done/total:0))/images.length);
        if(done===total&&index===images.length-1)status('写入完成，正在校验板上固件…');
      }
    });
    verified=true;
    try{await writer.after('hard_reset');}catch{startupWarning=' 自动重启未确认。请短按板上的 RST。';}
    meter.value=100;
    status((FACTORY.chip==='ESP32'
      ?'烧录并校验成功。保持 USB 连电脑，点击「连接 ESP32 串口」。'
      :'烧录并校验成功。现在把板子的 USB／OTG 口接到 Switch 2 底座。')+startupWarning);
    retry=false;
  }catch(e){
    if(!selected&&(e.name==='NotFoundError'||e.name==='AbortError'))status('已取消串口选择。准备好后可以重试。');
    else {
      retry=selected&&!verified;
      status((verified?'固件已通过校验：':'未完成安装：')+e.message,true);
      $('help').open=true;
    }
  }finally{
    if(transport){try{await transport.disconnect();}catch(e){terminal.writeLine('Serial close: '+e.message);}}
    busy=false;buttons();
  }
}
start.onclick=()=>run(false);manual.onclick=()=>run(true);
status(supported?'准备好后，点击上方按钮。':'烧录需要桌面版 Chrome 或 Edge。请用该浏览器打开风之谱控制台。',!supported);
buttons();
