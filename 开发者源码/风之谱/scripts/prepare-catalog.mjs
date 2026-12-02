// SPDX-License-Identifier: MIT
import {readFile,writeFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {setTimeout as delay} from 'node:timers/promises';
import midi from '../web/midi.js';
import sequence from '../web/sequence.js';

const output=process.argv[2];
if(!output)throw Error('Usage: node scripts/prepare-catalog.mjs <output.json>');
const window={OCARINA_CATALOG:[]};
for(const file of ['catalog.js','catalog-expansion.js']){
  runInNewContext(await readFile(new URL('../web/'+file,import.meta.url),'utf8'),{window});
}
const manifest=window.OCARINA_CATALOG;
let prepared={};
try{prepared=JSON.parse(await readFile(output,'utf8'));}
catch(error){if(error.code!=='ENOENT')throw error;}

async function melodyFor(song){
  const address=song.sequenceId?
    'https://onlinesequencer.net/app/api/get_proto.php?v=2&id='+song.sequenceId+'&r=2':
    song.localKey==='epona'?'https://www.zeldadungeon.net/Zelda05/Midis/Eponas-Song.mid':song.midiUrl;
  for(let attempt=0;attempt<3;attempt++){
    try{
      const response=await fetch(address,{signal:AbortSignal.timeout(9000)});
      if(!response.ok)throw Error('HTTP '+response.status);
      const bytes=await response.arrayBuffer();
      const parsed=(song.sequenceId?sequence.readSequence:midi.readMidi)(bytes);
      const [track,channel,upper,minimum]=song.lead||[];
      const index=song.lead?parsed.tracks.findIndex(t=>t.track===track&&t.channel===channel):song.track||0;
      if(index<0||!parsed.tracks[index])throw Error('Catalog voice missing');
      const part=midi.melody(parsed,index,{preserveTempo:true,upper,minimum});
      const notes=part.notes.map(({note,beats})=>[note,Number(beats.toPrecision(10))]);
      if(!notes.length)throw Error('Catalog voice is empty');
      if(song.opening){
        const pitches=notes.filter(([note])=>note!==null).map(([note])=>note);
        if(song.opening.some((note,i)=>pitches[i]!==note))throw Error('Expected opening has changed');
      }
      return {bpm:part.bpm,skipped:part.skipped,tempos:part.tempos,notes};
    }catch(error){
      if(attempt===2)throw error;
      await delay(1100*(attempt+1));
    }
  }
}

// Use independent queues so a slow provider does not delay the others.
const direct=manifest.filter(song=>!song.sequenceId);
const queues=[manifest.filter(song=>song.sequenceId)];
for(let i=0;i<4;i++)queues.push(direct.filter((_,index)=>index%4===i));
await Promise.all(queues.map(async songs=>{
  for(const song of songs){
    if(prepared[song.sourcePage])continue;
    try{prepared[song.sourcePage]=await melodyFor(song);}
    catch(error){console.warn(song.title+' · '+error.message);}
    if(song.sequenceId)await delay(230);
  }
}));
const ordered=Object.fromEntries(manifest.flatMap(song=>
  prepared[song.sourcePage]?[[song.sourcePage,prepared[song.sourcePage]]]:[]
));
await writeFile(output,JSON.stringify(ordered));
const covered=manifest.filter(song=>ordered[song.sourcePage]);
console.log(covered.length+' / '+manifest.length+' catalog entries prepared.');
if(covered.length!==manifest.length)process.exitCode=1;
