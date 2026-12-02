/* SPDX-License-Identifier: MIT */
(function(root) {
  const bitmidiIds = {
  "zelda-ocarina-of-time-zeldas-lullaby-mid": 112988,
  "zelda-ocarina-of-time-sarias-song-mid": 112981,
  "zelda-ocarina-of-time-suns-song-mid": 112985,
  "the-legend-of-zelda-ocarina-of-time-song-of-time-mid": 101407,
  "the-legend-of-zelda-ocarina-of-time-song-of-storms-mid": 101406,
  "the-legend-of-zelda-ocarina-of-time-minuet-of-forest-mid": 101394,
  "zelda-ocarina-of-time-bolero-of-fire-mid": 112963,
  "zelda-ocarina-of-time-serenade-of-water-mid": 112982,
  "zelda-ocarina-of-time-nocturne-of-shadow-mid": 112979,
  "zelda-ocarina-of-time-requiem-of-spirit-mid": 112980,
  "the-legend-of-zelda-ocarina-of-time-prelude-of-light-mid": 101399,
  "super-mario-bros-1-overworld-theme-mid": 98189,
  "super-mario-64-diredire-docks-mid": 98129,
  "super-mario-world-overworld-mid": 98358,
  "kirbys-dream-land-green-greens-mid": 66291,
  "brinstar-mid": 20004,
  "legend-of-zelda-overworld-mid": 68140,
  "donkey-kong-country-aquatic-ambience-mid": 40751,
  "animal-crossing-wild-world-main-gate-mid": 6871,
  "pokemon-redblueyellow-intro-1-mid": 85746,
  "pokemon-x-and-y-calem-and-serena-mid": 85811,
  };
  const knownSongs = [
    ['伊波娜之歌','Epona’s Song Lon Lon Ranch yibona 伊波那','牧场','epona'],
    ['塞尔达的摇篮曲',"Zelda's Lullaby Zeldas Lullaby",'王家','zelda-ocarina-of-time-zeldas-lullaby-mid',1],
    ['莎莉亚之歌','Saria’s Song Lost Woods','森林','zelda-ocarina-of-time-sarias-song-mid'],
    ['太阳之歌',"Sun's Song Suns Song",'短编曲','zelda-ocarina-of-time-suns-song-mid'],
    ['时间之歌','Song of Time','时光','the-legend-of-zelda-ocarina-of-time-song-of-time-mid'],
    ['风暴之歌','Song of Storms','风雨','the-legend-of-zelda-ocarina-of-time-song-of-storms-mid'],
    ['森林小步舞曲','Minuet of Forest','传送','the-legend-of-zelda-ocarina-of-time-minuet-of-forest-mid'],
    ['火焰波莱罗','Bolero of Fire','传送','zelda-ocarina-of-time-bolero-of-fire-mid'],
    ['水之小夜曲','Serenade of Water','传送','zelda-ocarina-of-time-serenade-of-water-mid'],
    ['暗影夜曲','Nocturne of Shadow','传送','zelda-ocarina-of-time-nocturne-of-shadow-mid'],
    ['灵魂安魂曲','Requiem of Spirit','传送','zelda-ocarina-of-time-requiem-of-spirit-mid'],
    ['光之序曲','Prelude of Light','传送','the-legend-of-zelda-ocarina-of-time-prelude-of-light-mid']
  ];
  const nintendoSongs = [
    ['地上关卡','Super Mario Bros. Overworld 马里奥','超级马里奥兄弟','super-mario-bros-1-overworld-theme-mid'],
    ['水下码头','Dire Dire Docks 马里奥','超级马里奥 64','super-mario-64-diredire-docks-mid',1],
    ['地上主题','Super Mario World Overworld 马里奥','超级马里奥世界','super-mario-world-overworld-mid'],
    ['绿意草原','Green Greens Kirby 卡比','星之卡比','kirbys-dream-land-green-greens-mid'],
    ['布林斯塔','Brinstar Metroid 密特罗德','银河战士','brinstar-mid',1],
    ['海拉鲁地上主题','Overworld Zelda 塞尔达','塞尔达传说','legend-of-zelda-overworld-mid'],
    ['水下氛围','Aquatic Ambience Donkey Kong','大金刚国度','donkey-kong-country-aquatic-ambience-mid'],
    ['村口','Main Gate Animal Crossing','动物森友会：狂野世界','animal-crossing-wild-world-main-gate-mid'],
    ['开场主题','Intro Pokémon Pokemon Red Blue Yellow','宝可梦 红／蓝／黄','pokemon-redblueyellow-intro-1-mid'],
    ['卡勒姆与莎莉娜','Calem and Serena Pokémon Pokemon','宝可梦 X／Y','pokemon-x-and-y-calem-and-serena-mid']
  ];
  // Reviewed physical track/channel pairs; these do not depend on note-off order.
  const leads={
    epona:[2,1],
    'zelda-ocarina-of-time-zeldas-lullaby-mid':[4,1],
    'zelda-ocarina-of-time-sarias-song-mid':[2,2,true,69],
    'zelda-ocarina-of-time-suns-song-mid':[3,1,true,74],
    'the-legend-of-zelda-ocarina-of-time-song-of-time-mid':[3,1,true,62],
    'the-legend-of-zelda-ocarina-of-time-song-of-storms-mid':[3,1,true,62],
    'the-legend-of-zelda-ocarina-of-time-minuet-of-forest-mid':[2,1,true,74],
    'zelda-ocarina-of-time-bolero-of-fire-mid':[2,1,true,74],
    'zelda-ocarina-of-time-serenade-of-water-mid':[2,1,true,74],
    'zelda-ocarina-of-time-nocturne-of-shadow-mid':[2,1,true,74],
    'zelda-ocarina-of-time-requiem-of-spirit-mid':[2,1,true,74],
    'the-legend-of-zelda-ocarina-of-time-prelude-of-light-mid':[2,1,true,69],
    'super-mario-bros-1-overworld-theme-mid':[2,1],
    'super-mario-64-diredire-docks-mid':[3,2,true],
    'super-mario-world-overworld-mid':[2,1,true],
    'kirbys-dream-land-green-greens-mid':[2,1,true,69],
    'brinstar-mid':[3,2],
    'legend-of-zelda-overworld-mid':[1,1],
    'donkey-kong-country-aquatic-ambience-mid':[2,1,true],
    'animal-crossing-wild-world-main-gate-mid':[2,1,true],
    'pokemon-redblueyellow-intro-1-mid':[2,1,true,67],
    'pokemon-x-and-y-calem-and-serena-mid':[2,1,true,67]
  };
  const entries = (rows,category) => rows.map(([title,alias,group,slug,track=0])=>{
    if(slug==='epona') return {title,alias,group,category,track,localKey:slug,
      lead:leads[slug],
      source:'Zelda Dungeon',sourcePage:'https://www.zeldadungeon.net/wiki/Ocarina_of_Time_Midis',
      opening:[86,83,81,86,83,81]};
    return {title,alias,group,category,track,lead:leads[slug],source:'BitMidi',
      sourcePage:'https://bitmidi.com/'+slug,
      midiUrl:'https://bitmidi.com/uploads/'+bitmidiIds[slug]+'.mid'};
  });
  root.OCARINA_CATALOG=[
    ...entries(knownSongs,'game'),
    ...entries(nintendoSongs,'nintendo')
  ];
})(window);
