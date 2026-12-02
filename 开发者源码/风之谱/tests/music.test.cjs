/* SPDX-License-Identifier: MIT */
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const m=require('../web/music.js'), midi=require('../web/midi.js');
test('all 19 semitones, 45 physical combinations, and five direct note keys',()=>{
  assert.equal(m.chart.size,19);
  assert.equal([...m.chart.values()].flat().length,45);
  for(const [n,which] of m.chart){
    assert.ok(which.length>0);
    for(const c of which){
      const base=m.bases.find(b=>(1<<b[2])===c.mask);
      assert.equal(base[0]+2*c.stick+c.pad,n);
      assert.equal(c.hat,[4,15,0][c.pad+1]);assert.equal(c.ly,[255,128,0][c.stick+1]);
    }
  }
  assert.deepEqual(m.bases.map(b=>m.chart.get(b[0])[0].label),['L','R','A','Y','X']);
  assert.deepEqual(m.chart.get(71).map(c=>[c.mask,c.hat,c.ly]),[[16,4,255]]);
  assert.deepEqual(m.chart.get(89).map(c=>[c.mask,c.hat,c.ly]),[[8,0,0]]);
  assert.deepEqual(m.bases.map(b=>b[0]),[74,77,81,83,86]);
});
test('parse accidentals, rests, durations and syntax errors',()=>{
  assert.deepEqual(m.parse('B#3:1/2 | Db4 R:2 ; comment\nF♯4'),[
    {note:60,beats:.5},{note:61,beats:1},{note:null,beats:2},{note:66,beats:1}]);
  for(const input of ['R','H4','A4:1/0','A4:0','C-2','D4:1/4096'])assert.throws(()=>m.parse(input));
});
test('shift preserves intervals; wide excerpts fail or fold explicitly',()=>{
  assert.ok(m.compile(m.parse('C-1 D-1')).shift>0);
  const {rows}=m.compile(m.parse('F5 A5'));
  assert.equal(rows[1].n-rows[0].n,4);
  assert.throws(()=>m.compile(m.parse('C3 C6')),/18/);
  assert.ok(m.compile(m.parse('C3 C6'),{policy:'fold'}).folded>0);
  assert.throws(()=>m.compile(m.parse('D4:1/8'),{bpm:300}),/64/);
});
test('wire format, consecutive identical notes release, and total duration',()=>{
  const p=m.compile(m.parse('D5 D5 R:1/2 D#5:1/2'),{shift:'0',bpm:120,gap:42});
  const b=Buffer.from(m.encode(p.frames));
  assert.equal(b.toString('ascii',0,4),'OCR1');assert.equal(b.readUInt16LE(4),7);
  assert.deepEqual([...b.subarray(8,16)],[202,1,16,0,15,128,0,0]);
  assert.equal(p.frames[1].mask,0);assert.equal(p.frames.at(-1).mask,0);
  assert.equal(p.frames.reduce((acc,f)=>acc+f.ms,0),1500);
  const long=m.compile(m.parse('R:40 D4'),{bpm:30});
  assert.deepEqual(long.frames.slice(0,2).map(f=>f.ms),[60000,20000]);
});
test('automatic octave fitting leaves an in-range key alone and maintains pitch classes',()=>{
  const original=m.parse('C6 C4 D4 E4 A5 C6');
  const {rows,shift}=m.compile(original,{policy:'fold'});
  assert.equal(shift,0);
  assert.deepEqual(rows.map(r=>r.n%12),original.map(r=>r.note%12));
  assert.deepEqual(m.compile(m.parse('G5 A5 A#5')).rows.map(r=>r.n),[79,81,82]);
  assert.equal(m.compile(m.parse('D4 F4 A4')).shift,12);
});
test('upper voice does not let later bass onsets cut off a held melody',()=>{
  const model={ppq:480,tempos:[],tracks:[{events:[
    {start:0,end:960,note:81},{start:240,end:480,note:46},
    {start:480,end:960,note:47},{start:960,end:1440,note:83}
  ]}]};
  assert.deepEqual(midi.melody(model,0,{upper:true}).notes,[{note:81,beats:2},{note:83,beats:1}]);
});
test('the included scores compile, including the entire chromatic test',()=>{
  const context={window:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../web/library.js'),'utf8'),context);
  for(const s of context.window.OCARINA_LIBRARY){
    assert.ok(m.compile(m.parse(s.score),{bpm:s.bpm}).frames.length);
  }
  const game=context.window.OCARINA_LIBRARY.filter(s=>s.category==='game');
  assert.equal(game.length,13);
  assert.deepEqual(Array.from(game.slice(0,12),s=>m.compile(m.parse(s.score),s).rows.map(r=>r.key).join('')),[
    'XYAXYA','YXAYXA','RAYRAY','ARXARX','ALRALR','LRXLRX','LXYAYA','RLRLARAR','LRAAY','YAALYAR','LRLARL','XAXAYX'
  ]);
});
test('SMF format 0: tempo, running status, top chord note, percussion ignored',()=>{
  const track=Buffer.from('00ff510307a120 00903e40 004140 83603e00 004100 00992470 83602400 00904564 83604500 00ff2f00'.replaceAll(' ',''),'hex');
  const length=Buffer.alloc(4);length.writeUInt32BE(track.length);
  const file=Buffer.concat([Buffer.from('4d546864000000060000000101e04d54726b','hex'),length,track]);
  const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
  const parsed=midi.readMidi(ab(file)), song=midi.melody(parsed,0);
  assert.equal(parsed.tracks.length,1);assert.equal(song.bpm,120);assert.equal(song.skipped,1);
  assert.deepEqual(song.notes,[{note:65,beats:1},{note:null,beats:1},{note:69,beats:1}]);
  assert.throws(()=>midi.readMidi(ab(file.subarray(0,-1))),/截断/);
});
