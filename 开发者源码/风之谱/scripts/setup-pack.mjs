// SPDX-License-Identifier: MIT
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const path=p=>new URL('../'+p,import.meta.url);
const [directory,out='web/console.html',mode]=process.argv.slice(2);
if(!directory)throw Error('Usage: node scripts/setup-pack.mjs <firmware dir> [output html path] [classic]');
const classic=mode==='classic';
const hash=(data,alg)=>createHash(alg).update(data).digest('hex');
const packed=(data,address)=>({address,base64:data.toString('base64'),md5:hash(data,'md5'),sha256:hash(data,'sha256')});
let factory;
if(classic){
  const files=[[0x1000,'bootloader/bootloader.bin'],[0x8000,'partition_table/partition-table.bin'],[0x10000,'switch_side.bin']];
  const segments=[];
  for(const [address,name] of files){
    const data=await readFile(directory+'/'+name);
    if(address!==0x8000&&(data[0]!==0xe9||data.readUInt16LE(12)!==0))throw Error('Expected ESP32 image: '+name);
    if(address===0x8000&&data.readUInt16LE(0)!==0x50aa)throw Error('Invalid ESP32 partition table');
    segments.push(packed(data,address));
  }
  factory={chip:'ESP32',segments};
}else{
  const segment=name=>readFile(directory+'/OcarinaLink.ino.'+name);
  const full=await segment('merged.bin');
  const firmware=await segment('bin');
  const boot=await segment('bootloader.bin'), partitions=await segment('partitions.bin');
  if(full.length!==4194304||firmware[0]!==0xe9||firmware.readUInt16LE(12)!==9||
    !full.subarray(65536,65536+firmware.length).equals(firmware)||!full.subarray(0,boot.length).equals(boot)||
    !full.subarray(0x8000,0x8000+partitions.length).equals(partitions))throw Error('Expected a matched 4 MB ESP32-S3 build');
  factory=packed(full.subarray(0,(65536+firmware.length+3)&~3),0);
}
let html=await readFile(path('web/console.html'),'utf8');
let panel=await readFile(path('installer/panel.html'),'utf8');
if(classic){
  const guide=await readFile(path('installer/wireless-guide.html'),'utf8');
  const wireless=await readFile(path('web/wireless.js'),'utf8');
  if(wireless.toLowerCase().includes('</script'))throw Error('Unsafe module');
  html=html.replace(/<!--HANDOFF_STEPS_BEGIN-->.*?<!--HANDOFF_STEPS_END-->/s,()=>guide)
    .replace('<!--CLASSIC_WIRELESS-->',()=>'<script>'+wireless+'</script>');
  panel=panel.replace('ESP32-S3 的 <strong>UART／COM</strong> 口','普通 ESP32 的 <strong>USB</strong> 口');
}
const vendor=await readFile(path('installer/vendor/esptool-js.bundle.mjs'),'utf8');
const app=await readFile(path('installer/install.mjs'),'utf8');
const payload=JSON.stringify(factory);
if([vendor,app].some(x=>x.toLowerCase().includes('</script')))throw Error('Unsafe module');
const bindings=Object.fromEntries(['ESPLoader','Transport'].map(name=>{
  const re=new RegExp('([a-zA-Z0-9_$]+) as '+name+'[,}]');
  const binding=vendor.match(re)?.[1];
  if(!binding)throw Error('Expected named esptool-js export '+name);
  return [name,binding];
}));
const panelSlot=/<!--INSTALLER_PANEL_BEGIN-->.*?<!--INSTALLER_PANEL_END-->/s;
const moduleSlot='<!--INSTALLER_MODULE-->';
if(!panelSlot.test(html)||!html.includes(moduleSlot))throw Error('Run node scripts/embed.mjs before packing the console.');
const moduleCode='/* esptool-js 0.7.1 · Apache-2.0 · https://github.com/espressif/esptool-js */\n'+vendor+
  '\n{ const ESPLoader='+bindings.ESPLoader+',Transport='+bindings.Transport+';\nconst FACTORY='+payload+';\n'+app+'\n}';
await writeFile(out,html.replace(panelSlot,()=>panel).replace(moduleSlot,()=>'<script type="module">'+moduleCode+'</script>'));
console.log('Console ready for '+(factory.chip||'ESP32-S3')+'.');
