// SPDX-License-Identifier: MIT
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const flags=process.argv.slice(2);
const wsl=flags.includes('--wsl');
const web=new URL('../web/',import.meta.url);
let html=await readFile(new URL('console.html',web));
if(wsl){
  const packed=html.toString().match(/<script>window\.OCARINA_PACKED_CATALOG=[\s\S]*?<\/script>/)?.[0]||'';
  const assets={
    STYLES:'style.css',MUSIC:'music.js',MIDI:'midi.js',LIBRARY:'library.js',PRACTICE_SONGS:'practice-songs.js',
    CATALOG:'catalog.js',EXPANSION:'catalog-expansion.js',SEQUENCE:'sequence.js',
    SYNTH:'synth.js',POP909:'pop909.js',ONLINE:'online.js',WSL_KEYBOARD:'wsl-keyboard.js',APP:'app.js'
  };
  const contents=await Promise.all(Object.values(assets).map(file=>readFile(new URL(file,web),'utf8')));
  html=(await readFile(new URL('index.html',web),'utf8')).replace('<body>','<body data-wsl-controller>')
    .replace('<!--PACKED_CATALOG-->',()=>packed);
  Object.keys(assets).forEach((key,i)=>{
    const tag=key==='STYLES'?'style':'script';
    if(contents[i].toLowerCase().includes('</'+tag))throw Error('Unsafe inline '+assets[key]);
    html=html.replace('<!--'+key+'-->',()=>'<'+tag+'>'+contents[i]+'</'+tag+'>');
  });
}
const port=Number(flags.find(a=>/^\d+$/.test(a))||8787);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Use a port between 1024 and 65535.');
const address='http://127.0.0.1:'+port+'/';
const openOnLaunch=flags.includes('--open');
const passDevice=flags.includes('--device');
const windowsLauncher=flags.includes('--windows-launcher');
const mutopia='https://www.mutopiaproject.org';
const midiPath=/^\/ftp\/(?:[A-Za-z0-9_.%()+!~'-]+\/)*[A-Za-z0-9_.%()+!~'-]+\.mid$/i;
const bridgePort=port===8788?8789:8788;
let controller,controllerError,controllerTimer,controllerToken;
function startController(){
  const script='wsl-controller.py';
  clearInterval(controllerTimer);
  controllerError=null;
  controllerToken=randomBytes(24).toString('hex');
  const args=process.platform==='win32'
    ? ['-d','Ubuntu-24.04','-u','root','--cd',fileURLToPath(new URL('.',import.meta.url)),'--exec','python3','-u',script]
    : ['-u',fileURLToPath(new URL(script,import.meta.url))];
  const child=spawn(process.platform==='win32'?'wsl.exe':'python3',
    [...args,String(bridgePort),controllerToken],{windowsHide:true,stdio:['ignore','inherit','inherit']});
  controller=child;
  child.on('error',error=>{if(controller===child)controllerError=error;});
  child.on('close',code=>{if(controller===child)controllerError=Error('控制服务已退出（'+code+'），请查看启动窗口。');});
  controllerTimer=setInterval(()=>{
    // Requests between page views keep the locally owned controller session alive.
    controllerRequest('ping').catch(()=>{});
  },2000);
}
async function controllerRequest(method,data){
  if(method==='connection'&&controllerError&&(data==='on'||data==='off')){
    if(data==='on')startController();
    return {device:'ocarina-link',protocol:1,connectionEnabled:data==='on',usb:false};
  }
  if(controllerError)throw controllerError;
  const reply=await fetch('http://127.0.0.1:'+bridgePort+'/',{
    method:'POST',headers:{Authorization:'Bearer '+controllerToken,'Content-Type':'application/json'},
    body:JSON.stringify({method,data}),signal:AbortSignal.timeout(2000)
  });
  const payload=await reply.json();
  if(!reply.ok)throw Error(payload.error);
  return payload.result;
}
function clean(s) {
  return (s||'').replace(/<[^>]*>/g,'').replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,k=>{
    const a={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
    const entity=k.slice(1,-1).toLowerCase();
    if(entity[0]!=='#')return a[entity]||k;
    const n=entity[1]==='x'?parseInt(entity.slice(2),16):Number(entity.slice(1));
    return n>0&&n<=0x10ffff?String.fromCodePoint(n):k;
  }).trim();
}
export function catalog(html) {
  return [...html.matchAll(/<table class="table-bordered result-table">([\s\S]*?)<\/table>/g)].flatMap(([,r])=>{
    const cells=[...r.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(x=>clean(x[1]));
    const id=r.match(/piece-info\.cgi\?id=(\d+)/)?.[1];
    const path=r.match(/href="https:\/\/www\.mutopiaproject\.org(\/ftp\/[^"]+\.mid)"/i)?.[1];
    return id&&path&&midiPath.test(path)&&cells[0]?[{id,title:cells[0],composer:cells[1],path}]:[];
  });
}
async function body(r,max){
  const chunks=[];let size=0;
  for await(const c of r){const data=Buffer.from(c);if((size+=data.length)>max)throw Error('response too large');chunks.push(data);}
  return Buffer.concat(chunks,size);
}
async function upstream(path,max,opts={}){
  const res=await fetch(path,{...opts,signal:AbortSignal.timeout(7500),redirect:'error'});
  if(!res.ok)throw Error('remote HTTP '+res.status);
  return body(Readable.fromWeb(res.body),max);
}
const server=createServer(async(req,res)=>{
  const plain=(code,msg)=>res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}).end(msg);
  if(req.headers.host!=='127.0.0.1:'+port && req.headers.host!=='localhost:'+port)return plain(400,'Use the loopback address');
  const u=new URL(req.url,'http://127.0.0.1');
  try{
    if(wsl&&req.method==='HEAD'&&u.pathname==='/'){
      return res.writeHead(200,{'X-Ocarina-WSL':'1','Cache-Control':'no-store'}).end();
    }
    if(windowsLauncher&&req.method==='HEAD'&&u.pathname==='/'){
      return res.writeHead(200,{'X-Ocarina-Launcher':'0.6.3','Cache-Control':'no-store'}).end();
    }
    if(req.method==='GET'&&(u.pathname==='/'||u.pathname==='/console.html'))
      return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',...(wsl?{'Cache-Control':'no-store'}:{})}).end(html);
    if(req.method==='GET'&&u.pathname==='/setup')return res.writeHead(302,{Location:'/#handoff'}).end();
    if(req.method==='GET'&&u.pathname==='/catalog/search'){
      const query=(u.searchParams.get('q')||'').trim();
      if(!query||query.length>100)return plain(400,'Enter a title or composer');
      const target=new URL('/cgibin/make-table.cgi',mutopia);target.searchParams.set('searchingfor',query);
      const html=await upstream(target,1500000);
      return res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(catalog(html.toString())));
    }
    if(req.method==='GET'&&u.pathname==='/catalog/midi'){
      const path=u.searchParams.get('path')||'';
      const target=new URL(path,mutopia);
      if(!midiPath.test(path)||target.origin!==mutopia||!target.pathname.startsWith('/ftp/'))return plain(400,'Invalid MIDI path');
      const file=await upstream(target,2*1024*1024);
      return res.writeHead(200,{'Content-Type':'audio/midi'}).end(file);
    }
    if(req.method==='GET'&&u.pathname==='/catalog/zelda/epona'){
      const source='https://www.zeldadungeon.net/Zelda05/Midis/Eponas-Song.mid';
      const file=await upstream(source,2*1024*1024);
      if(file.toString('ascii',0,4)!=='MThd')return plain(502,'Source did not return a MIDI file');
      return res.writeHead(200,{'Content-Type':'audio/midi','Cache-Control':'no-store'}).end(file);
    }
    if(req.method==='GET'&&u.pathname==='/catalog/sequence'){
      const id=u.searchParams.get('id')||'';
      if(!/^[1-9]\d{0,8}$/.test(id))return plain(400,'Invalid sequence ID');
      const source=new URL('https://onlinesequencer.net/app/api/get_proto.php');
      source.searchParams.set('v','2');source.searchParams.set('id',id);source.searchParams.set('r','2');
      const sequence=await upstream(source,2*1024*1024);
      return res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store'}).end(sequence);
    }
    if(wsl&&((req.method==='GET'&&u.pathname==='/api/status')||
      (req.method==='POST'&&['/api/play','/api/stop','/api/handoff','/api/input','/api/record','/api/connection'].includes(u.pathname)))){
      const post=req.method==='POST';
      if(post&&(req.headers['x-ocarina-protocol']!=='1'||
        (req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)))return plain(403,'此接口只接受本机页面的手柄命令。');
      const method=u.pathname.slice(5);
      const raw=post?(await body(req,method==='play'?8*1024*1024:4096)).toString():'';
      const data=method==='play'||method==='input'?JSON.parse(raw):raw;
      const result=await controllerRequest(method,data);
      return res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(result));
    }
    if(passDevice&&((req.method==='GET'&&u.pathname==='/api/status')||
      (req.method==='POST'&&['/api/play','/api/stop','/api/handoff'].includes(u.pathname)))){
      if(req.method==='POST'&&req.headers['x-ocarina-protocol']!=='1')return plain(403,'Expected Ocarina Link API v1');
      const post=req.method==='POST';
      const data=post?await body(req,22500):undefined;
      const r=await fetch('http://192.168.4.1'+u.pathname,{
        method:req.method,body:data,headers:post?{'Content-Type':'text/plain','X-Ocarina-Protocol':'1'}:{},
        redirect:'error',signal:AbortSignal.timeout(1800)
      });
      return res.writeHead(r.status,{'Content-Type':r.headers.get('content-type')||'text/plain','Cache-Control':'no-store'})
        .end(await body(Readable.fromWeb(r.body),4096));
    }
    plain(404,'Not found');
  }catch(e){if(!res.headersSent)plain(502,'Upstream request failed: '+e.message);else res.end();}
});
function openPage(){
  const page=wsl?address+'?launch='+randomBytes(6).toString('hex')+'#keyboardController':address;
  const launchers={
    win32:['powershell.exe',['-NoProfile','-NonInteractive','-Command',"Start-Process -ErrorAction Stop -FilePath '"+page+"'"]],
    darwin:['open',[page]],
    linux:['xdg-open',[page]]
  };
  const launcher=launchers[process.platform];
  if(!launcher){console.log(page);return;}
  const [program,args]=launcher;
  const opener=spawn(program,args,{windowsHide:true,stdio:'ignore'});
  opener.on('error',()=>console.error('请在浏览器打开 '+page));
  opener.on('exit',code=>{
    if(code===0)console.log('已请求浏览器打开 '+page);
    else{console.error('浏览器打开失败，请手动打开 '+page);process.exitCode=1;}
  });
}
server.on('error',async error=>{
  if(error.code==='EADDRINUSE'&&wsl&&openOnLaunch){
    try{
      const check=await fetch(address,{method:'HEAD',signal:AbortSignal.timeout(2000)});
      if(check.ok&&check.headers.get('x-ocarina-wsl')==='1'){
        openPage();
        return;
      }
    }catch(error){
      console.error('无法检查本机风之谱服务。',error.message);
    }
  }
  console.error('风之谱启动失败。',error.message);
  process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{
  if(wsl)startController();
  console.log('Ocarina Link: '+address+'\nKeep this window open while using online MIDI or the local console.');
  if(openOnLaunch)openPage();
});
if(wsl){
  const close=()=>{
    clearInterval(controllerTimer);
    controllerRequest('close').catch(()=>{});
    server.close();
  };
  process.on('SIGINT',close);
  process.on('SIGTERM',close);
}
