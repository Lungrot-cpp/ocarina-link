/* SPDX-License-Identifier: MIT */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), m=window.Ocarina;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const local=/^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  const wsl=local&&document.body.hasAttribute('data-wsl-controller');
  const packedCatalog=window.OCARINA_PACKED_CATALOG;
  const wireless=m.createWireless?.();
  const device=wsl||!!wireless||location.hostname==='192.168.4.1'||(local&&new URLSearchParams(location.search).has('device'));
  let keyboard, recordBusy=false, connectionBusy=false;
  const sample=window.OCARINA_LIBRARY.find(song=>song.category==='nintendo');
  const storageKey='ocarina-link.v1';
  let saved=[], seq=null, audio=null, previewAnimation=0, midi=null, isPreview=false, busy=false, board=null, pollBusy=false, stopQueued=false, operation=0, tab='game', searchVersion=0, loadVersion=0;
  let stepIndex=0;
  let fitCatalogTiming=false;
  let selectedCatalogVoice=null;
  let scorePlan=null, deviceScore=null, scoreNotes=[], scoreIndex=-1, cursorX=null;
  try {const x=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(x))saved=x.filter(s=>s&&typeof s.title==='string'&&typeof s.score==='string');} catch {}
  function message(str,bad=false){$('message').textContent=str;$('message').classList.toggle('error',bad);}
  function sync(){
    $('preview').disabled=!$('score').value.trim()||isPreview||busy||!!board?.playing;
    $('previewGame').disabled=!seq||isPreview||busy||!!board?.playing;
    const freePlayUnsupported=$('freePlay').checked&&!board?.freePlay;
    $('play').disabled=!seq||!board?.usb||!!board?.playing||!!board?.setupBusy||isPreview||busy||!$('arm').checked||freePlayUnsupported;
    $('freePlay').disabled=busy||!!board?.playing;
    $('freePlayHint').textContent=wsl?'先在陶笛画面测试。演奏结束或停止后，手柄会松开 ZR。':freePlayUnsupported?'这个模式需要 v0.3 固件。':'先在陶笛画面测试。演奏结束或停止后，板子会松开 ZR。';
    $('readyLink').hidden=!device||$('arm').checked;
    let handoffReason='';
    if(!board?.usb||!board?.handoff)handoffReason=wireless?'请先连接 ESP32 串口，等待固件就绪。':'请先连接设备。';
    else if(board.setupBusy)handoffReason='上一项按键动作正在结束，请稍等。';
    else if(board.playing||busy)handoffReason='请先停止当前演奏。';
    else if(isPreview)handoffReason='请先停止试听，再操作手柄。';
    for(const b of document.querySelectorAll('[data-handoff]')){
      b.disabled=!!handoffReason;
      b.title=handoffReason;
    }
    if(keyboard){
      $('keyboardTest').disabled=!!handoffReason;
      keyboard.setAvailable(!handoffReason,!!board?.pairing);
      if(board?.radioError)$('keyboardStatus').textContent=board.radioError;
    }
    if(wsl){
      const connection=$('controllerToggle');
      connection.disabled=connectionBusy||!!board?.connectionBusy;
      connection.textContent=board?.connectionBusy?'正在断开手柄…':
        board?.connectionEnabled&&!board?.radioError?'断开手柄':'开启手柄连接';
      const record=$('recordToggle'), status=$('recordStatus');
      const recording=!!board?.recording;
      record.disabled=recordBusy||(!recording&&!board?.usb);
      record.setAttribute('aria-pressed',String(recording));
      record.textContent=recording?'停止定时录像':'每 28 秒录像';
      status.hidden=!recording&&!board?.recordingError;
      status.textContent=board?.recordingError||(
        recording?'约 '+Math.ceil(board.recordingNext/1000)+' 秒后触发 · 已触发 '+board.recordingCount+' 次':'');
    }
    if(wireless){
      let hint=handoffReason||'串口已就绪，可以点「加入 · L＋R」。';
      if(!board?.usb){
        if(!wireless.portOpen())hint='点击「连接 ESP32 串口」，选择开发板对应的端口，例如 COM9。';
        else if(board?.waitingMs>6000)hint='串口已打开，但尚未收到无线固件回应。请松开 BOOT，短按一次 RST／EN，等待 2 秒。仍无回应时，断开串口后重新选择开发板端口。';
        else hint='串口已打开，正在等待无线固件启动…';
      }
      $('wirelessHint').textContent=hint;
    }
  }
  function clearResult(){seq=null;$('result').replaceChildren();showStep(0);sync();}
  function load(s){
    loadVersion++;
    if(isPreview)stopPreview();
    $('title').value=s.title;$('score').value=s.score;$('bpm').value=s.bpm||100;
    $('shift').value=s.alias?.startsWith('诊断')?'0':String(s.shift??'auto');
    $('policy').value=s.policy||'strict';$('gap').value=s.gap||42;
    $('midiOptions').hidden=true;
    $('sourceLabel').textContent=s.category==='practice'?s.group:s.category==='game'?(s.group==='自创'?'自定义模板':'游戏触发短句'):'自由乐谱';
    compile();
    library();
  }
  function snapshot(){
    return {title:$('title').value.trim()||'我的演奏',score:$('score').value,bpm:+$('bpm').value,
      shift:$('shift').value,policy:$('policy').value,gap:+$('gap').value};
  }
  function persist(){try{localStorage.setItem(storageKey,JSON.stringify(saved));return true;}catch{message('无法写入本地存储，请导出文件。',true);return false;}}
  function seriesOf(song){
    if(song.series)return song.series;
    const group=song.group||'';
    for(const [pattern,series] of [
      [/马里奥/,'马里奥'],[/动物森友会/,'动物森友会'],[/宝可梦/,'宝可梦'],[/星之卡比/,'星之卡比'],
      [/塞尔达/,'塞尔达'],[/银河战士/,'银河战士'],[/大金刚/,'大金刚'],[/民谣/,'俄罗斯方块']
    ])if(pattern.test(group))return series;
    return song.category==='game'?'塞尔达':'其他';
  }
  function gameOf(song){
    return song.category==='game'&&song.group!=='时之笛：场景配乐'?'时之笛：陶笛曲':(song.group||'未分类');
  }
  function setFilter(select,values,placeholder){
    const previous=select.value;
    const choices=[...new Set(values)].sort((a,b)=>a.localeCompare(b,'zh'));
    select.replaceChildren(new Option(placeholder,''),...choices.map(value=>new Option(value,value)));
    if(choices.includes(previous))select.value=previous;
  }
  function library(){
    if(tab==='online')return;
    const q=$('search').value.trim().toLowerCase(), part=document.createDocumentFragment();
    const builtIn=window.OCARINA_LIBRARY.filter(s=>tab==='local'?!s.category:s.category===tab);
    const online=window.OCARINA_CATALOG.filter(song=>song.category===tab);
    const all=[...online,...builtIn];
    const catalogTab=tab==='game'||tab==='nintendo';
    if(catalogTab){
      setFilter($('series'),all.map(seriesOf),'全部系列');
      const narrowed=all.filter(s=>!$('series').value||seriesOf(s)===$('series').value);
      setFilter($('gameFilter'),narrowed.map(gameOf),'全部游戏与分类');
    }
    const matches=s=>(s.title+' '+(s.alias||'')+' '+gameOf(s)+' '+seriesOf(s)).toLowerCase().includes(q)&&
      (!catalogTab||((!$('series').value||seriesOf(s)===$('series').value)&&(!$('gameFilter').value||gameOf(s)===$('gameFilter').value)));
    const matchedOnline=online.filter(matches);
    let displayed=0;
    for(const song of matchedOnline){
      const row=document.createElement('div');row.className='song';
      const button=document.createElement('button');button.type='button';button.textContent=song.title;
      const group=document.createElement('small');
      group.textContent=gameOf(song);
      button.append(group);button.onclick=()=>loadCatalog(song,button);row.append(button);
      const source=document.createElement('a');
      source.href=song.sourcePage;source.target='_blank';source.rel='noopener noreferrer';
      source.textContent='来源';source.setAttribute('aria-label',song.title+' 的 MIDI 来源');row.append(source);
      const phrase=builtIn.find(s=>s.title===song.title);
      if(phrase){
        const trigger=document.createElement('button');trigger.type='button';trigger.textContent='触发谱';
        trigger.setAttribute('aria-label',song.title+' 的触发谱');trigger.onclick=()=>load(phrase);row.append(trigger);
      }
      part.append(row);
      displayed++;
    }
    const offline=builtIn.filter(s=>!online.some(song=>song.title===s.title));
    const lists=tab==='local'?[[saved,true],[offline,false]]:[[offline,false]];
    for(const [items,local] of lists){
      items.forEach((s,i)=>{
        if(!matches(s))return;
        const row=document.createElement('div');row.className='song'+($('title').value===s.title?' active':'');
        const b=document.createElement('button');b.type='button';b.textContent=s.title;
        const span=document.createElement('small');span.textContent=local?'收藏':(s.group||s.alias);
        b.append(span);b.onclick=()=>load(s);row.append(b);
        if(local){
          const del=document.createElement('button');del.type='button';del.textContent='移除';del.setAttribute('aria-label','移除收藏 '+s.title);
          del.onclick=()=>{saved.splice(i,1);persist();library();};row.append(del);
        }
        part.append(row);
        displayed++;
      });
    }
    $('library').replaceChildren(part);
    if(catalogTab){
      const packed=matchedOnline.filter(song=>packedCatalog?.[song.sourcePage]).length;
      const details=[packed?packed+' 首内置曲目':'',matchedOnline.length>packed?(matchedOnline.length-packed)+' 首来源曲目':''].filter(Boolean);
      $('catalogCount').textContent='显示 '+displayed+' 个条目'+(details.length?'（'+details.join('，')+'）':'');
    }
    if(!$('library').childElementCount)$('library').textContent='没有匹配的曲谱。试试别名或在线 MIDI。';
  }
  function changeTab(value){
    tab=value; searchVersion++;
    $('series').value='';$('gameFilter').value='';
    document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===value)));
    $('library').hidden=value==='online';$('remote').hidden=value!=='online';
    $('gameHint').hidden=value!=='game';
    $('nintendoHint').hidden=value!=='nintendo';
    $('catalogFilters').hidden=$('catalogCount').hidden=value!=='game'&&value!=='nintendo';
    $('searchOnline').hidden=$('onlineHint').hidden=$('onlineProviderRow').hidden=$('onlineStatus').hidden=value!=='online';
    $('onlineHint').textContent='支持中文曲名与歌手。点结果载入，来源显示在曲名下方。';
    if(value==='online')$('remote').textContent='试试 周杰伦 晴天、陈奕迅、Hotel California。';
    else library();
  }
  function table(names,rows,target){
    const t=document.createElement('table'), thead=t.createTHead().insertRow(), body=t.createTBody();
    names.forEach(x=>{const th=document.createElement('th');th.scope='col';th.textContent=x;thead.append(th);});
    rows.forEach(row=>{const tr=body.insertRow();row.forEach(x=>tr.insertCell().textContent=x);});
    target.replaceChildren(t);
  }
  function exportText(){
    const s=snapshot();return '; Ocarina Link '+JSON.stringify({...s,score:undefined})+'\n'+s.score+'\n';
  }
  function importText(txt,name){
    const meta=/^; Ocarina Link (.+)\r?\n/.exec(txt);
    if(meta){
      const obj=JSON.parse(meta[1]);
      load({...obj,score:txt.slice(meta[0].length)});
    } else load({title:name,score:txt,bpm:+$('bpm').value});
  }
  function transferLink(){
    const link=$('openDevice');
    if(!device){
      const txt=exportText();
      link.href='http://192.168.4.1/'+(txt.length<1350?'#score='+encodeURIComponent(txt):'');
      link.textContent=txt.length<1350?'把当前谱带到 ESP32 ↗':'打开 ESP32；长谱请先导出 ↗';
    }
  }
  function showStep(index, follow=false){
    stepIndex=index;
    const rows=seq?.rows;
    const row=rows?.[index];
    $('stepBack').disabled=!row||index===0;
    $('stepNext').disabled=!row||index===rows.length-1;
    $('stepCurrent').textContent=row
      ? (index+1)+' / '+rows.length+' · '+(row.n===null?'休止':m.pitch(row.n)+' · '+row.label)+' · '+row.ms+' ms'
      : '请先更新按键谱';
    if(follow&&row)$('result').querySelector('tbody')?.rows[index]?.scrollIntoView({block:'nearest'});
  }
  function compile(){
    if(isPreview)stopPreview();
    $('nowPlaying').textContent=snapshot().title;
    try{
      const s=snapshot();
      const stream=wsl;
      seq=m.compile(m.parse(s.score,{stream}),{...s,stream});
      table(['#','游戏发声音高','手柄动作','时长'],seq.rows.map((r,i)=>[i+1,r.n===null?'—':m.pitch(r.n),r.label,r.ms+' ms']),$('result'));
      showStep(0);
      const shift=(seq.shift>0?'+':'')+seq.shift;
      message(seq.rows.length+' 项 · '+(seq.ms/1000).toFixed(1)+' 秒 · 移调 '+shift+' 半音'+(seq.folded?' · '+seq.folded+' 音改变八度':'')+(seq.rounded?' · '+seq.rounded+' 音缩短松键间隔':'')+'。');
    }catch(e){clearResult();message(e.message+'。仍可尝试试听原调。',true);}
    renderCurrentScore();
    transferLink();sync();
  }
  function stopPreview(keepPosition=false){
    if(audio){audio.close().catch(()=>{});audio=null;}
    cancelAnimationFrame(previewAnimation);
    isPreview=false;
    if(!keepPosition&&!board?.playing)seekScore(0,false);
    sync();
  }
  function rawPlan(){
    const s=snapshot();
    if(!Number.isFinite(s.bpm)||s.bpm<30||s.bpm>300)throw Error('速度需在 30–300 BPM。');
    const rows=[];let ms=0;
    const limit=wsl?Infinity:300000;
    for(const x of m.parse(s.score,{stream:wsl})){
      if(ms>=limit)break;
      const span=Math.min(x.beats*60000/s.bpm,limit-ms);
      rows.push({n:x.note,start:ms,ms:span,attack:Math.max(1,span*.88)});
      ms+=span;
    }
    return {rows,ms};
  }
  function renderCurrentScore(){
    if(seq){renderScore(seq);return;}
    try{renderScore(rawPlan());}catch{renderScore(null);}
  }
  function renderScore(plan){
    scorePlan=plan;
    const rows=plan?.rows||[];
    const pitches=rows.filter(row=>row.n!==null).map(row=>row.n).sort((a,b)=>a-b);
    const center=pitches[Math.floor(pitches.length/2)]??74;
    const track=document.createDocumentFragment();
    let left=0;
    scoreNotes=rows.map(row=>{
      const width=Math.round(Math.max(44,Math.min(220,row.ms*.059)));
      const note=document.createElement('div');
      note.className='score-note';
      note.style.width=width+'px';
      const name=document.createElement('span');
      name.textContent=row.n===null?'休止':m.pitch(row.n);
      note.title=name.textContent+(row.key?' · '+row.label:'')+' · '+Math.round(row.ms)+' ms';
      if(row.n===null)note.classList.add('rest');
      else {
        const bar=document.createElement('i');
        const pitchY=Math.max(18,Math.min(102,60-(row.n-center)*4.2));
        note.style.setProperty('--pitch-y',pitchY+'px');
        bar.style.width=Math.max(6,(width-16)*Math.min(1,row.attack/row.ms))+'px';
        bar.setAttribute('aria-hidden','true');
        note.append(bar);
      }
      note.append(name);
      track.append(note);
      const item={note,left,width,start:row.start,ms:row.ms};
      left+=width;
      return item;
    });
    $('scoreTrack').replaceChildren(track);
    scoreIndex=-1;
    seekScore(0,false);
  }
  function formatTime(ms){
    const seconds=Math.floor(ms/1000);
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }
  function positionPlayhead(){
    const staff=$('staff'), line=$('playhead');
    const x=cursorX===null?-1:cursorX-staff.scrollLeft;
    line.hidden=x<0||x>=staff.clientWidth;
    if(!line.hidden)line.style.transform='translateX('+x+'px)';
  }
  function seekScore(elapsed,playing){
    const total=scorePlan?.ms||0;
    const time=Math.max(0,Math.min(elapsed,total));
    const staff=$('staff');
    let index=-1;
    if(playing&&scoreNotes.length){
      let start=0,end=scoreNotes.length-1;
      while(start<end){
        const mid=Math.ceil((start+end)/2);
        if(scoreNotes[mid].start<=time)start=mid;
        else end=mid-1;
      }
      index=start;
    }
    const changed=index!==scoreIndex;
    if(changed){
      scoreNotes[scoreIndex]?.note.classList.remove('active');
      scoreNotes[index]?.note.classList.add('active');
      scoreIndex=index;
    }
    if(index>=0){
      const item=scoreNotes[index];
      cursorX=item.left+Math.min(1,(time-item.start)/item.ms)*item.width;
      if($('followScore').checked&&(!reducedMotion.matches||changed))staff.scrollLeft=cursorX-staff.clientWidth*.20;
    }else{
      cursorX=null;
      if(time===0)staff.scrollLeft=0;
    }
    positionPlayhead();
    $('progress').value=total?time*100/total:0;
    const clock=formatTime(time)+' / '+formatTime(total);
    if($('scoreClock').textContent!==clock)$('scoreClock').textContent=clock;
  }
  async function preview(useGamePitch=false){
    let handle;
    try{
      const plan=useGamePitch?seq:rawPlan();
      if(!plan)return;
      message(useGamePitch?'试听 Switch 转谱的音高。':'正在试听所选旋律的原调。');
      const ctx=new (window.AudioContext||window.webkitAudioContext)();
      audio=ctx;handle=ctx;isPreview=true;sync();
      await ctx.resume();if(audio!==ctx)return;
      renderScore(plan);
      const blow=m.ocarinaVoice(ctx);
      const at=ctx.currentTime+.12;
      for(const r of plan.rows)if(r.n!==null)blow(r.n,at+r.start/1000,r.attack/1000);
      function tick(){
        const elapsed=(ctx.currentTime-at)*1000;
        seekScore(elapsed,elapsed>=0&&elapsed<plan.ms);
        if(elapsed>=plan.ms+420){
          stopPreview(true);
          message('试听结束。');
        }else previewAnimation=requestAnimationFrame(tick);
      }
      previewAnimation=requestAnimationFrame(tick);
    }catch(e){if(audio===handle)stopPreview();message(e.message,true);}
  }
  const api=async(path,body)=>{
    if(wireless)return wireless.request(path,body);
    const opts=body===undefined?{}:{method:'POST',headers:{'Content-Type':'text/plain','X-Ocarina-Protocol':'1'},body};
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),2500);
    try {
      const r=await fetch('/api/'+path,{...opts,cache:'no-store',signal:controller.signal});
      if(!r.ok)throw Error(await r.text());
      return await r.json();
    } finally {clearTimeout(timeout);}
  };
  function applyStatus(s){
    if(s.device!=='ocarina-link'||s.protocol!==1)throw Error('固件协议不匹配');
    const was=board?.playing;board=s;
    if(!s.usb)$('arm').checked=false;
    $('connection').textContent=wsl
      ? (s.playing?'Switch 2 · 正在演奏':s.usb?'Switch 2 · 手柄已连接':s.connectionBusy?'WSL · 正在断开手柄':s.radioError?'WSL · 手柄启动失败':!s.connectionEnabled?'WSL · 手柄连接已关闭':s.pairing?'WSL · 手柄可被发现':'WSL · 正在准备连接')
      : wireless
      ? (s.playing?'ESP32 · 正在吹奏':s.bluetooth?'ESP32 · 蓝牙已连接':s.usb?'ESP32 · 串口就绪':wireless.portOpen()?'ESP32 · 等待固件':'ESP32 · 等待串口')
      : (!s.usb?'ESP32 · 等待底座':s.playing?'ESP32 · 正在吹奏':'ESP32 · USB 已连接');
    if(wireless)$('connectWireless').textContent=wireless.portOpen()?'断开 ESP32 串口':'连接 ESP32 串口';
    if(!isPreview&&deviceScore&&scorePlan===deviceScore){
      if(s.playing)seekScore(s.elapsed,true);
      else if(was)seekScore(0,false);
    }
    if(!s.playing)deviceScore=null;
    if(s.playbackError)message(s.playbackError,true);
    else if(was&&!s.playing)message(s.usb?'演奏已结束或停止。':wsl?'手柄已断开，已停止。':'USB 已断开，已停止。',!s.usb);
    sync();
  }
  async function poll(){
    if(pollBusy||busy||connectionBusy)return;
    pollBusy=true;const revision=operation;
    try{const s=await api('status');if(revision===operation&&!busy)applyStatus(s);}
    catch{if(revision===operation&&!busy){
      board=null;deviceScore=null;$('arm').checked=false;$('connection').textContent=wsl?'WSL · 未响应':'ESP32 · 未响应';
      if(!isPreview&&cursorX!==null)seekScore(0,false);
      sync();
    }}
    finally{pollBusy=false;}
  }
  async function play(){
    if($('play').disabled)return;
    busy=true;operation++;sync();
    try{
      const plan=seq;
      const freePlay=$('freePlay').checked;
      const payload=wsl
        ? JSON.stringify({frames:plan.frames.map(({mask,hat,ly,ms})=>[mask,hat,ly,ms]),freePlay})
        : btoa(String.fromCharCode(...m.encode(plan.frames,{freePlay})));
      const state=await api('play',payload);
      deviceScore=plan;
      if(seq===plan)renderScore(plan);
      applyStatus(state);message(wsl?'电脑正在向 Switch 2 发送按键谱。':'板子正在演奏；节拍由 ESP32 驱动。');
    }catch(e){message('发送失败：'+e.message,true);}
    finally{busy=false;sync();if(stopQueued){stopQueued=false;await stop();}}
  }
  async function stop(){
    if(isPreview){
      stopPreview();
      message('试听已停止。');
      return;
    }
    stopPreview();
    if(device&&busy){stopQueued=true;return;}
    if(device&&!busy){
      busy=true;operation++;sync();
      try{applyStatus(await api('stop',''));message('已停止，手柄回中。');}
      catch(e){message('停止请求未确认：'+e.message,true);}
      finally{busy=false;stopQueued=false;sync();}
    }
  }
  async function toggleRecording(){
    const button=$('recordToggle');
    if(button.disabled)return;
    recordBusy=true;sync();
    let error;
    try{applyStatus(await api('record',board?.recording?'stop':'start'));}
    catch(e){error=e.message;}
    finally{recordBusy=false;sync();}
    if(error){
      $('recordStatus').hidden=false;
      $('recordStatus').textContent=error;
    }
  }
  async function toggleConnection(){
    if($('controllerToggle').disabled)return;
    connectionBusy=true;operation++;sync();
    try{
      applyStatus(await api('connection',board?.connectionEnabled&&!board?.radioError?'off':'on'));
    }catch(e){
      $('keyboardStatus').textContent=e.message;
    }finally{
      connectionBusy=false;sync();
    }
  }
  async function handoff(action){
    if(!board?.usb||!board?.handoff||busy||board.setupBusy||board.playing)return;
    if(['join','home','back','ocarina'].includes(action))$('arm').checked=false;
    busy=true;operation++;sync();
    const s=$(wsl?'keyboardStatus':'handoffStatus');
    try{
      applyStatus(await api('handoff',action));
      s.textContent=({join:'已发送 L＋R。等主机显示 ESP32 在第 1 位再确认。',confirm:'已发送 A。以主机屏幕为准。',back:'已发送 B。',home:'已发送 HOME。',up:'已发送十字键上。',down:'已发送十字键下。',left:'已发送十字键左。',right:'已发送十字键右。',ocarina:'已发送十字键左。看到陶笛画面再试音。',test:'已发送一个低音。听见后，可勾选确认并演奏。'})[action];
      s.classList.remove('error');
    }catch(e){s.textContent='未确认发送：'+e.message;s.classList.add('error');}
    finally{busy=false;sync();if(stopQueued){stopQueued=false;await stop();}}
  }
  function chooseTrack(){
    const index=+$('track').value;
    const useLead=selectedCatalogVoice?.index===index;
    const upper=useLead&&selectedCatalogVoice.upper;
    const minimum=useLead?selectedCatalogVoice.minimum:0;
    const s=m.melody(midi,index,{preserveTempo:fitCatalogTiming,upper,minimum});
    applyMelody(s,fitCatalogTiming);
  }
  function applyMelody(s,fitTiming){
    if(isPreview)stopPreview();
    let adjusted=0;
    if(fitTiming){
      const shortest=68*s.bpm/60000;
      for(let i=0;i<s.notes.length;i++){
        const note=s.notes[i];
        if(note.note===null||note.beats>=shortest)continue;
        const added=shortest-note.beats;
        note.beats=shortest;
        const rest=s.notes[i+1];
        if(rest?.note===null)rest.beats=Math.max(0,rest.beats-added);
        adjusted++;
      }
    }
    const editable=s.notes.filter(event=>event.beats>0).flatMap(event=>{
      const parts=Math.ceil(event.beats/64);
      const beats=Math.max(.00098,event.beats/parts);
      return Array.from({length:parts},()=>({note:event.note,beats}));
    });
    $('score').value=m.asText(editable);$('bpm').value=s.bpm;
    compile();
    if(seq&&(s.skipped||s.tempos>1)){
      message($('message').textContent+' MIDI：'+(s.skipped?'同起点和弦保留最高音；':'')+(s.tempos>1?(fitTiming?'已把变速换算到各音时值。':'本次使用固定 BPM。'):''));
    }
    if(seq&&adjusted)message($('message').textContent+' 延长了 '+adjusted+' 个短音，以便手柄触发。');
    if(!wsl&&editable.length>2048)message('完整音轨有 '+editable.length+' 项，已保留在编辑框。单次最多解析 2,048 项，请分段演奏。',true);
  }
  function loadMidi(bytes,name,source='本地 MIDI',{track=0,fit=false,lead,sequence=false,opening}={}){
    const loaded=sequence?m.readSequence(bytes):m.readMidi(bytes);
    let index=track<loaded.tracks.length?track:0;
    let voice=null;
    if(lead){
      const [trackNumber,channel,upper=false,minimum=0]=lead;
      index=loaded.tracks.findIndex(part=>part.track===trackNumber&&part.channel===channel);
      if(index<0)throw Error('来源文件的音轨已变更，找不到核对过的旋律声道。');
      voice={index,upper,minimum};
    }
    if(opening){
      const first=m.melody(loaded,index).notes.filter(item=>item.note!==null).slice(0,opening.length);
      if(first.length!==opening.length||first.some((item,i)=>item.note!==opening[i])){
        throw Error('来源的旋律开头与校对记录不符。');
      }
    }
    midi=loaded;selectedCatalogVoice=voice;$('title').value=name;
    fitCatalogTiming=fit;
    $('sourceLabel').textContent=source;$('shift').value=opening?'0':'auto';
    if(fit)$('policy').value='fold';
    $('track').replaceChildren(...midi.tracks.map((t,i)=>new Option((voice?.index===i?(voice.upper?'主旋律 · 提取高声部 · ':'主旋律 · '):'')+t.label,i)));
    $('track').value=String(index);
    $('midiOptions').hidden=false;chooseTrack();
  }
  async function loadCatalog(song,button){
    const request=++loadVersion;
    button.disabled=true;
    message('正在载入 '+song.title+'…');
    try{
      const part=packedCatalog?.[song.sourcePage];
      if(part&&!local){
        $('title').value=song.title;
        $('sourceLabel').textContent=song.source+' · 内置旋律';
        $('shift').value=song.opening?'0':'auto';
        $('policy').value='fold';
        $('midiOptions').hidden=true;
        applyMelody({...part,notes:part.notes.map(([note,beats])=>({note,beats}))},true);
        return;
      }
      if(!local&&(song.localKey||song.sequenceId))throw Error('当前页面可从曲目右侧的来源下载后导入。');
      const url=song.sequenceId?'/catalog/sequence?id='+song.sequenceId:
        song.localKey?'/catalog/zelda/'+song.localKey:song.midiUrl;
      const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error('曲谱来源暂时不可用。');
      const bytes=await response.arrayBuffer();
      if(request!==loadVersion)return;
      if(bytes.byteLength>2*1024*1024)throw Error('MIDI 超过 2 MB。');
      loadMidi(bytes,song.title,song.source+' · 社区曲谱',{
        track:song.track,fit:true,lead:song.lead,sequence:!!song.sequenceId,opening:song.opening
      });
    }catch(e){
      if(request===loadVersion)message('载入失败。请检查网络，或从曲目旁的来源页获取 MIDI。'+e.message,true);
    }finally{button.disabled=false;}
  }
  async function remote(){
    const q=$('search').value.trim();
    if(!q){$('search').focus();return;}
    const list=$('remote'), stamp=++searchVersion;
    list.hidden=false;list.textContent='正在搜索…';
    $('onlineStatus').textContent='';
    try{
      const {results,warnings}=await m.searchMidi(q,$('onlineProvider').value);
      if(stamp!==searchVersion)return;
      list.replaceChildren();
      $('onlineStatus').textContent=results.length+' 个结果'+(warnings.length?' · '+warnings.join('。'):'');
      if(!results.length)list.textContent='没有找到匹配曲目。可尝试只输入曲名或歌手名。';
      for(const r of results){
        const line=document.createElement('div');line.className='song';
        const b=document.createElement('button');b.textContent=r.subtitle?r.title+' · '+r.subtitle:r.title;
        const source=document.createElement('small');source.textContent=r.source;b.append(source);
        const a=document.createElement('a');a.href=r.page;
        a.target='_blank';a.rel='noopener noreferrer';a.textContent='出处 ↗';
        b.onclick=async()=>{
          b.disabled=true;const version=++loadVersion;
          const label=b.textContent;b.textContent='载入中…';
          try{
            const file=await fetch(r.midi,{signal:AbortSignal.timeout(12000)});
            if(file.status===429)throw Error(r.source+' 暂时限流，请稍后再载入。');
            if(!file.ok)throw Error('MIDI 下载失败，请打开出处。');
            if(Number(file.headers.get('Content-Length'))>2*1024*1024)throw Error('MIDI 超过 2 MB。');
            const bytes=await file.arrayBuffer();
            if(version!==loadVersion)return;
            loadMidi(bytes,r.title,r.source+' MIDI',{fit:true,lead:r.lead});b.textContent='✓ 已载入 · '+r.title;
          }catch(e){if(version===loadVersion)message(e.message,true);b.textContent=label;}finally{b.disabled=false;if(version!==loadVersion)b.textContent=label;}
        };
        line.append(b,a);list.append(line);
      }
    }catch(e){if(stamp===searchVersion)list.textContent=e.message;}
  }
  $('file').onchange=async()=>{
    const f=$('file').files[0];$('file').value='';if(!f)return;
    const version=++loadVersion;
    try{
      if(f.size>2*1024*1024)throw Error('文件需小于或等于 2 MB。');
      const name=f.name.replace(/\.[^.]+$/,'');
      if(!/\.(mid|midi)$/i.test(f.name)){const txt=await f.text();if(version===loadVersion)importText(txt,name);return;}
      const bytes=await f.arrayBuffer();if(version===loadVersion)loadMidi(bytes,name);
    }catch(e){message(e.message,true);}
  };
  for(let i=-24;i<=24;i++)if(i!==0)$('shift').add(new Option((i>0?'+':'')+i+' 半音',i));
  $('track').onchange=chooseTrack;$('search').oninput=library;
  $('series').onchange=()=>{$('gameFilter').value='';library();};
  $('gameFilter').onchange=library;
  $('searchForm').onsubmit=e=>{e.preventDefault();if(tab==='online')remote();};
  $('onlineProvider').onchange=()=>{searchVersion++;if($('search').value.trim())remote();};
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>changeTab(b.dataset.tab));
  document.querySelectorAll('[data-handoff]').forEach(b=>b.onclick=()=>handoff(b.dataset.handoff));
  document.querySelectorAll('a[href="#handoff"]').forEach(a=>a.addEventListener('click',()=>$('handoff').open=true));
  if(location.hash==='#handoff')$('handoff').open=true;
  $('arm').onchange=sync;
  $('freePlay').onchange=sync;
  $('stepBack').onclick=()=>showStep(stepIndex-1,true);
  $('stepNext').onclick=()=>showStep(stepIndex+1,true);
  $('compile').onclick=compile;
  $('preview').onclick=()=>preview(false);
  $('previewGame').onclick=()=>preview(true);
  $('play').onclick=play;$('stop').onclick=stop;
  $('staff').addEventListener('scroll',positionPlayhead,{passive:true});
  window.addEventListener('resize',positionPlayhead);
  for(const k of ['title','score','bpm','shift','policy','gap'])$(k).oninput=()=>{
    if(k!=='title'){
      if(isPreview)stopPreview();
      clearResult();renderCurrentScore();
      message('谱面有变更。可直接试听；发送前请更新按键谱。');
    }
    if(k==='title')$('nowPlaying').textContent=snapshot().title;
    transferLink();
  };
  $('save').onclick=()=>{
    const s=snapshot();
    try{m.parse(s.score,{stream:wsl});saved=[s,...saved.filter(x=>x.title!==s.title)].slice(0,50);if(persist()){library();message('已收藏到这个浏览器。');}}
    catch(e){message(e.message,true);}
  };
  $('export').onclick=()=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([exportText()],{type:'text/plain;charset=utf-8'}));
    a.download=(snapshot().title.replace(/[<>:"/\\|?*]/g,'_')||'ocarina')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  table(['标称发声音高','推荐动作','其他指法'],[...m.chart].map(([n,cs])=>[m.pitch(n),cs[0].label,cs.slice(1).map(x=>x.label).join('；')||'—']),$('chart'));
  if(packedCatalog){
    $('gameHint').firstChild.textContent='点击曲名载入。曲目旁的「触发谱」用来触发游戏内的歌曲。';
    $('nintendoHint').textContent='点击曲名载入，也可收藏到当前浏览器。';
  }
  if(wsl){
    $('handoff').hidden=true;
    $('keyboardController').hidden=false;
    if(location.hash==='#keyboardController')requestAnimationFrame(()=>$('keyboardController').scrollIntoView());
    $('keyboardController').append($('armRow'));
    $('armRow').lastChild.textContent='我已确认模拟手柄是 1P，游戏在陶笛演奏画面';
    for(const link of document.querySelectorAll('[data-controller-link],#readyLink')){
      link.href='#keyboardController';
      if(link.id!=='readyLink')link.textContent='键盘手柄';
    }
    $('keyboardTest').onclick=()=>handoff('test');
    $('recordToggle').onclick=toggleRecording;
    $('controllerToggle').onclick=toggleConnection;
    keyboard=m.createKeyboard($('keyboardToggle'),$('keyboardStatus'),frame=>api('input',JSON.stringify(frame)));
  }
  changeTab('game');load(sample);
  if(location.hash.startsWith('#score=')){try{importText(decodeURIComponent(location.hash.slice(7)),'分享的曲谱');}catch(e){message(e.message,true);}}
  if(local&&!device){
    $('bridgeDevice').hidden=false;
    $('bridgeDevice').onclick=()=>{try{sessionStorage.setItem('ocarina.passing',exportText());}catch{}};
  }
  if(wireless){
    const button=$('connectWireless');
    button.onclick=async()=>{
      button.disabled=true;
      try{
        if(wireless.portOpen())await wireless.close();
        else await wireless.connect();
        await poll();
      }catch(e){
        if(e.name!=='NotFoundError')message('串口连接失败。'+e.message,true);
      }finally{button.disabled=false;}
    };
    window.addEventListener('pagehide',()=>wireless.close());
  }
  if(device){
    $('openDevice').hidden=true;$('armRow').hidden=false;$('freePlayRow').hidden=false;
    if(local){
      try{
        const draft=sessionStorage.getItem('ocarina.passing');sessionStorage.removeItem('ocarina.passing');
        if(draft)importText(draft,'当前乐谱');
      }catch{}
    }
    if(!wsl&&!location.hash)$('handoff').open=true;
    poll();setInterval(poll,550);
  }
})();
