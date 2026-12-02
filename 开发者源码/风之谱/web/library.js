/* SPDX-License-Identifier: MIT
 * Traditional/public-domain themes, transcribed here as single melodies; timing is illustrative.
 */
// The twelve fixed in-game input phrases. Durations are arranged for this player.
const questSongs=[
  ['伊波娜之歌','Epona’s Song Eponas Song 爱波娜 艾波娜','牧场','D6:0.5 B5:0.5 A5:2 | D6:0.5 B5:0.5 A5:2',98],
  ['塞尔达的摇篮曲','Zelda’s Lullaby Zeldas Lullaby 塞尔达摇篮曲','王家','B5 D6 A5:2 | B5 D6 A5:2',105],
  ['莎莉亚之歌','Saria’s Song Sarias Song Lost Woods 萨莉亚 迷失森林','森林','F5:0.5 A5:0.5 B5:1.5 | F5:0.5 A5:0.5 B5:1.5',112],
  ['太阳之歌','Sun’s Song Suns Song','日夜','A5:0.5 F5:0.5 D6:1.5 | A5:0.5 F5:0.5 D6:1.5',108],
  ['时间之歌','Song of Time 时之歌','时光','A5:1.5 D5:0.5 F5:2 | A5:1.5 D5:0.5 F5:2',98],
  ['风暴之歌','Song of Storms 暴风雨之歌','风雨','D5:0.5 F5:0.5 D6:2 | D5:0.5 F5:0.5 D6:2',106],
  ['森林小步舞曲','Minuet of Forest','传送','D5 D6 B5 A5 | B5 A5:2',100],
  ['火焰波莱罗','Bolero of Fire 火之波莱罗','传送','F5:0.5 D5:0.5 F5:0.5 D5:0.5 | A5 F5 A5 F5:2',110],
  ['水之小夜曲','Serenade of Water','传送','D5 F5 A5:1.5 A5:0.5 B5:2',94],
  ['暗影夜曲','Nocturne of Shadow 暗之夜曲','传送','B5:1.5 A5:0.5 A5 D5 | B5 A5 F5:2',92],
  ['灵魂安魂曲','Requiem of Spirit 魂之安魂曲','传送','D5:1.5 F5:0.5 D5 A5 | F5 D5:2',96],
  ['光之序曲','Prelude of Light 光之前奏曲','传送','D6 A5 D6 A5 | B5 D6:2',108]
].map(([title,alias,group,score,bpm])=>({title,alias,group,score,bpm,category:'game',shift:'0'}));
window.OCARINA_LIBRARY=[
  ...questSongs,
  {title:'货郎之歌 · Tetris A 型旋律',alias:'Korobeiniki Korobushka 俄罗斯方块',group:'传统民谣',category:'nintendo',bpm:136,score:'E5 B4 C5 D5 C5:0.5 B4:0.5 | A4 A4 C5 E5 D5:0.5 C5:0.5 | B4:1.5 C5:0.5 D5 E5 | C5 A4 A4 R | R:0.5 D5:1.5 F5 A5 G5:0.5 F5:0.5 | E5:1.5 C5:0.5 E5 D5:0.5 C5:0.5 | B4 B4 C5 D5 E5 | C5 A4 A4 R | E5:2 C5:2 | D5:2 B4:2 | C5:2 A4:2 | G#4:2 B4:2 | E5:2 C5:2 | D5:2 B4:2 | C5 E5 A5:2 | G#5:2 R:2'},
  {title:'稻草人之歌 · 自定义',alias:'Scarecrow’s Song Scarecrow Song',group:'自创',category:'game',shift:'0',bpm:96,score:'; 示例：改成你教给稻草人的八个音，不是固定曲目。\nD5 F5 A5 B5 | B5 A5 F5 D5'},
  {title:'小星星',alias:'Twinkle Twinkle · Ah vous dirai-je maman',bpm:104,score:'C4 C4 G4 G4 A4 A4 G4:2 | F4 F4 E4 E4 D4 D4 C4:2 | G4 G4 F4 F4 E4 E4 D4:2 | G4 G4 F4 F4 E4 E4 D4:2 | C4 C4 G4 G4 A4 A4 G4:2 | F4 F4 E4 E4 D4 D4 C4:2'},
  {title:'两只老虎',alias:'Frère Jacques · Are You Sleeping',bpm:116,score:'C4 D4 E4 C4 | C4 D4 E4 C4 | E4 F4 G4:2 | E4 F4 G4:2 | G4:1/2 A4:1/2 G4:1/2 F4:1/2 E4 C4 | G4:1/2 A4:1/2 G4:1/2 F4:1/2 E4 C4 | C4 G3 C4:2 | C4 G3 C4:2'},
  {title:'欢乐颂',alias:'Ode to Joy · Beethoven',bpm:106,score:'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2'},
  {title:'友谊地久天长',alias:'Auld Lang Syne',bpm:100,score:'G4 | C5:1.5 C5:0.5 C5 E5 | D5:1.5 C5:0.5 D5 E5 | C5:1.5 C5:0.5 E5 G5 | A5:3 A5 | G5:1.5 E5:0.5 E5 C5 | D5:1.5 C5:0.5 D5 E5 | C5:1.5 A4:0.5 A4 G4 | C5:4'},
  {title:'祝你生日快乐',alias:'Happy Birthday · Good Morning to All',bpm:105,score:'G4:0.5 G4:0.5 | A4 G4 C5 | B4:2 G4:0.5 G4:0.5 | A4 G4 D5 | C5:2 G4:0.5 G4:0.5 | G5 E5 C5 | B4 A4 F5:0.5 F5:0.5 | E5 C5 D5 | C5:3'},
  {title:'玛丽有只小羊羔',alias:'Mary Had a Little Lamb',bpm:112,score:'E4 D4 C4 D4 | E4 E4 E4:2 | D4 D4 D4:2 | E4 G4 G4:2 | E4 D4 C4 D4 | E4 E4 E4 E4 | D4 D4 E4 D4 | C4:4'},
  {title:'铃儿响叮当',alias:'Jingle Bells · chorus',bpm:122,score:'E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4 D4 | E4:4 | F4 F4 F4 F4 | F4 E4 E4 E4:0.5 E4:0.5 | E4 D4 D4 E4 | D4:2 G4:2 | E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4 D4 | E4:4 | F4 F4 F4 F4 | F4 E4 E4 E4:0.5 E4:0.5 | G4 G4 F4 D4 | C4:4'},
  {title:'奇异恩典',alias:'Amazing Grace',bpm:92,score:'G4 | C5:2 E5:0.5 C5:0.5 | E5:2 D5 | C5:2 A4 | G4:2 G4 | C5:2 E5:0.5 C5:0.5 | E5:2 D5 | G5:3 E5 | G5:2 E5:0.5 C5:0.5 | E5:2 C5 | A4:2 G4 | G4:2 G4 | C5:2 E5:0.5 C5:0.5 | E5:2 D5 | C5:3'},
  {title:'划船歌',alias:'Row Row Row Your Boat',bpm:96,score:'C4 C4 C4:0.66 D4:0.34 E4 | E4:0.66 D4:0.34 E4:0.66 F4:0.34 G4:2 | C5:1/3 C5:1/3 C5:1/3 G4:1/3 G4:1/3 G4:1/3 E4:1/3 E4:1/3 E4:1/3 C4:1/3 C4:1/3 C4:1/3 | G4:0.66 F4:0.34 E4:0.66 D4:0.34 C4:2'},
  {title:'逐音校验谱',alias:'诊断 · Chromatic Check · 19 notes',bpm:72,score:'B4 C5 C#5 D5 D#5 E5 F5 F#5 G5 G#5 A5 A#5 B5 C6 C#6 D6 D#6 E6 F6'}
];
