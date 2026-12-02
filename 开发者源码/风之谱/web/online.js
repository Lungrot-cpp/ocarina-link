/* SPDX-License-Identifier: MIT */
(() => {
  const cache=new Map();
  const variants={'倫':'伦','傑':'杰','說':'说','愛':'爱','風':'风','發':'发','龍':'龙','單':'单','長':'长','島':'岛','鐵':'铁','開':'开','紅':'红','塵':'尘','棧':'栈','會':'会','約':'约','淺':'浅','見':'见','聽':'听','媽媽':'妈妈','樂':'乐','陳':'陈','奕':'奕','軒':'轩','張':'张','學':'学','孫':'孙','蕭':'萧','憶':'忆','氣':'气','東':'东','時':'时','間':'间','陰':'阴','陽':'阳','過':'过'};
  const aliases=[
    ['jay chou','周杰伦'],['zhou jie lun','周杰伦'],['zhoujielun','周杰伦'],['周董','周杰伦'],
    ['qing tian','晴天'],['qingtian','晴天'],['jj lin','林俊杰'],['eason chan','陈奕迅'],
    ['mayday','五月天'],['jolin tsai','蔡依林'],['stefanie sun','孙燕姿']
  ];
  function normalize(value){
    let text=value.normalize('NFKC').toLowerCase().replace(/[\u3400-\u9fff]/g,c=>variants[c]||c);
    for(const [alias,replacement] of aliases)text=text.replaceAll(alias,replacement);
    return text.replace(/[^a-z0-9\u3400-\u9fff]+/g,'');
  }
  function pop909(query){
    const key=normalize(query);
    return window.OCARINA_POP909.filter(([,title,artist])=>
      normalize(title+artist).includes(key)||normalize(artist+title).includes(key)).map(([id,title,artist,track,channel])=>({
        title,subtitle:artist,source:'POP909',lead:[track,channel],
        midi:'https://raw.githubusercontent.com/music-x-lab/POP909-Dataset/d83e6edba6872a704f5d3b8b32f5cb540088dae6/POP909/'+id+'/'+id+'.mid',
        page:'https://github.com/music-x-lab/POP909-Dataset/tree/d83e6edba6872a704f5d3b8b32f5cb540088dae6/POP909/'+id
      }));
  }
  async function json(url){
    const response=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(10000)});
    if(response.status===429)throw Error('请求较多，请稍后重试');
    if(!response.ok)throw Error('HTTP '+response.status);
    return response.json();
  }
  async function bitmidi(query){
    const data=await json('https://bitmidi.com/api/midi/search?'+new URLSearchParams({q:query,pageSize:'25'}));
    if(!Array.isArray(data.result?.results))throw Error('曲库响应格式已变化');
    return data.result.results.filter(r=>typeof r.name==='string'&&Number.isSafeInteger(r.id)&&r.id>0&&
      typeof r.slug==='string'&&/^[a-z0-9-]+$/.test(r.slug)).map(r=>({
        title:r.name.replace(/\.midi?$/i,''),source:'BitMidi',
        midi:'https://bitmidi.com/uploads/'+r.id+'.mid',page:'https://bitmidi.com/'+r.slug
      }));
  }
  async function commons(query){
    const data=await json('https://commons.wikimedia.org/w/api.php?'+new URLSearchParams({
      origin:'*',action:'query',generator:'search',gsrsearch:query+' filemime:"audio/midi"',
      gsrnamespace:'6',gsrlimit:'25',prop:'imageinfo',iiprop:'url|mime|size',format:'json',formatversion:'2'
    }));
    if(data.error)throw Error(data.error.info||'曲库暂时不可用');
    return (data.query?.pages||[]).filter(r=>
      r.imageinfo?.[0]?.mime==='audio/midi'&&r.imageinfo[0].size<=2097152&&
      new URL(r.imageinfo[0].url).hostname==='upload.wikimedia.org').map(r=>({
        title:r.title.replace(/^File:/,'').replace(/\.mid$/i,''),source:'Wikimedia',
        midi:r.imageinfo[0].url,page:r.imageinfo[0].descriptionurl
      }));
  }
  const sources={POP909:pop909,BitMidi:bitmidi,Wikimedia:commons};
  async function search(query,provider='all'){
    const key=provider+' '+query.trim().toLowerCase();
    if(cache.has(key))return cache.get(key);
    const chosen=provider==='all'?Object.keys(sources):[provider];
    const settled=await Promise.allSettled(chosen.map(source=>Promise.resolve().then(()=>sources[source](query))));
    const results=[],warnings=[];
    settled.forEach((result,i)=>{
      if(result.status==='fulfilled')results.push(...result.value);
      else warnings.push(chosen[i]+' · '+result.reason.message);
    });
    const response={results,warnings};
    if(!warnings.length){
      if(cache.size>=30)cache.delete(cache.keys().next().value);
      cache.set(key,response);
    }
    return response;
  }
  window.Ocarina.searchMidi=search;
})();
