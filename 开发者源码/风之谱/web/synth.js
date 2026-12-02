/* SPDX-License-Identifier: MIT */
(function(ns) {
  ns.ocarinaVoice=(ctx)=>{
    const harmonics=new Float32Array([0,1,.094,.038,.012,.004]);
    const wave=ctx.createPeriodicWave(new Float32Array(harmonics.length),harmonics);
    let seed=68531;
    function random(){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/2147483648-1;
    }
    const breathBuffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.51),ctx.sampleRate);
    const breathData=breathBuffer.getChannelData(0);
    for(let i=0;i<breathData.length;i++)breathData[i]=random();

    const tone=ctx.createBiquadFilter();
    tone.type='lowpass';
    tone.frequency.value=4800;
    tone.Q.value=.45;
    const room=ctx.createConvolver(), wet=ctx.createGain();
    const impulse=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*.34),ctx.sampleRate);
    for(let channel=0;channel<2;channel++){
      const data=impulse.getChannelData(channel);
      const onset=Math.round(ctx.sampleRate*(channel===0?.014:.019));
      let reflection=0;
      for(let i=onset;i<data.length;i++){
        reflection=.72*reflection+.28*random();
        data[i]=.042*reflection*Math.exp(-6*(i-onset)/(data.length-onset));
      }
    }
    room.normalize=false;
    room.buffer=impulse;
    wet.gain.value=.22;
    tone.connect(ctx.destination);
    tone.connect(room).connect(wet).connect(ctx.destination);

    return (note,from,length)=>{
      const to=from+length,frequency=440*2**((note-69)/12);
      const attack=Math.min(.039,length*.48), release=.07;
      const volume=.32*Math.min(1,(900/frequency)**.24);
      const osc=ctx.createOscillator(), envelope=ctx.createGain();
      osc.setPeriodicWave(wave);
      osc.frequency.value=frequency;
      osc.detune.setValueAtTime(-7,from);
      osc.detune.linearRampToValueAtTime(0,from+Math.min(.043,length*.55));
      envelope.gain.setValueAtTime(0,from);
      envelope.gain.linearRampToValueAtTime(volume,from+attack);
      envelope.gain.linearRampToValueAtTime(volume*.79,to);
      envelope.gain.exponentialRampToValueAtTime(.0002,to+release);
      osc.connect(envelope).connect(tone);
      osc.start(from);
      osc.stop(to+release+.004);
      if(length>.32){
        const vibrato=ctx.createOscillator(), depth=ctx.createGain();
        vibrato.frequency.value=4.65;
        depth.gain.setValueAtTime(0,from);
        depth.gain.setValueAtTime(0,from+.15);
        depth.gain.linearRampToValueAtTime(4.7,from+Math.min(.40,length*.9));
        vibrato.connect(depth).connect(osc.detune);
        vibrato.start(from);
        vibrato.stop(to+release+.004);
      }

      const breath=ctx.createBufferSource(), band=ctx.createBiquadFilter(), air=ctx.createGain();
      breath.buffer=breathBuffer;
      breath.loop=true;
      band.type='bandpass';
      band.frequency.value=Math.min(2900,680+frequency*1.22);
      band.Q.value=.68;
      air.gain.setValueAtTime(0,from);
      air.gain.linearRampToValueAtTime(volume*.112,from+attack*.53);
      air.gain.linearRampToValueAtTime(volume*.037,from+Math.min(.095,length*.78));
      air.gain.linearRampToValueAtTime(0,to+.06);
      breath.connect(band).connect(air).connect(tone);
      breath.start(from,(random()+1)*.24);
      breath.stop(to+.062);
    };
  };
})(window.Ocarina);
