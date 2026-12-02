/* SPDX-License-Identifier: MIT */
(function(ns){
  'use strict';
  const digital={
    Numpad6:[0,3],Numpad2:[0,2],Numpad8:[0,1],Numpad4:[0,0],
    KeyQ:[2,6],KeyE:[0,6],Digit1:[2,7],Digit3:[0,7],
    KeyT:[2,1],KeyF:[2,3],KeyG:[2,0],KeyH:[2,2],
    KeyC:[1,5],KeyP:[1,1],KeyM:[1,0],Home:[1,4],
    Equal:[1,1],Minus:[1,0],KeyR:[1,3],KeyV:[1,2]
  };
  const axes=[['KeyA','KeyD'],['KeyS','KeyW'],['ArrowLeft','ArrowRight'],['ArrowDown','ArrowUp']];
  const center=[2159,1916,2070,2013],positive=[1466,1583,1414,1510],negative=[1517,1465,1522,1531];
  const mapped=new Set([...Object.keys(digital),...axes.flat()]);
  function keyboardFrame(held){
    const buttons=[0,0,0];
    for(const key of held){
      const item=digital[key];
      if(item)buttons[item[0]]|=1<<item[1];
    }
    const sticks=axes.map(([low,high],i)=>{
      const direction=Number(held.has(high))-Number(held.has(low));
      const diagonal=Number(held.has(axes[i^1][1]))-Number(held.has(axes[i^1][0]));
      const span=direction>0?positive[i]:negative[i];
      return center[i]+Math.round(direction*span/(diagonal?Math.SQRT2:1));
    });
    return {buttons,sticks};
  }
  function createKeyboard(toggle,status,send){
    const held=new Set();
    let active=false,available=false,pairing=false,pending=false,dirty=false;
    async function flush(){
      if(pending||!dirty)return;
      dirty=false;
      pending=true;
      try{await send(keyboardFrame(held));}
      catch(e){
        if(available){
          held.clear();
          update(false);
          status.textContent=e.message;
        }
      }finally{
        pending=false;
        if(dirty)flush();
      }
    }
    function change(){dirty=true;flush();}
    function release(){
      if(!held.size)return;
      held.clear();
      change();
    }
    function update(enabled){
      active=enabled;
      toggle.setAttribute('aria-pressed',String(active));
      toggle.textContent=active?'停用键盘':'启用键盘';
      status.textContent=active
        ? (available?'键盘已接管模拟手柄。':pairing?'键盘已启用，请在主机打开「更改握法／顺序」。':'键盘已启用，等待手柄连接或演奏结束。')
        : '键盘已停用。';
      if(!active)release();
    }
    const editing=node=>node instanceof Element&&!!node.closest('input,textarea,select,[contenteditable]');
    toggle.onclick=()=>update(!active);
    update(false);
    document.addEventListener('keydown',event=>{
      if(!active||!available||editing(event.target)||event.ctrlKey||event.metaKey||event.altKey||!mapped.has(event.code))return;
      event.preventDefault();
      if(!held.has(event.code)){held.add(event.code);change();}
    });
    document.addEventListener('keyup',event=>{
      if(held.delete(event.code)){event.preventDefault();change();}
    });
    document.addEventListener('focusin',event=>{if(editing(event.target))release();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
    window.addEventListener('blur',release);
    window.addEventListener('pagehide',release);
    setInterval(()=>{if(held.size)change();},100);
    return {
      setAvailable(value,canPair){
        if(value===available&&canPair===pairing)return;
        available=value;
        pairing=canPair;
        if(!available)release();
        update(active);
      }
    };
  }
  Object.assign(ns,{keyboardFrame,createKeyboard});
})(typeof module==='object'?module.exports:window.Ocarina);
