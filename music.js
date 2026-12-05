(() => {
  "use strict";
  const build = document.querySelector('meta[name="tideline-build"]').content;
  const tracks = new Map();
  let audio, master, motorGain, motorLow, motorHigh, active = null;
  let pending = -1;
  let rotationPaused = false;
  let latest = {screen:0,station:0,volume:.72,speed:0,car:false};
  let lastGain=-1, lastMotor=-1;
  const AudioSystem = window.AudioContext || window.webkitAudioContext;

  function initialize() {
    try {
      audio = new AudioSystem();
      master = audio.createGain();
      master.gain.value = 0;
      master.connect(audio.destination);
      motorGain = audio.createGain();
      motorGain.gain.value = 0;
      motorGain.connect(audio.destination);
      motorLow = audio.createOscillator();
      motorHigh = audio.createOscillator();
      motorLow.type="sine";
      motorHigh.type="triangle";
      const quiet = audio.createGain();
      quiet.gain.value = .24;
      motorLow.connect(motorGain);
      motorHigh.connect(quiet).connect(motorGain);
      motorLow.start();motorHigh.start();
    } catch (_) { audio = undefined; }
  }

  function track(station) {
    if (!tracks.has(station)) {
      const url = new URL(`radio-${station}.mp3`,document.baseURI);
      url.searchParams.set("v",build);
      tracks.set(station,fetch(url).then(r=>{
        if (!r.ok) throw new Error(`radio ${r.status}`);
        return r.arrayBuffer();
      }).then(buffer=>audio.decodeAudioData(buffer)).catch(error=>{
        tracks.delete(station);
        throw error;
      }));
    }
    return tracks.get(station);
  }

  function select(station) {
    if (!audio || audio.state!=="running" || active?.station===station || pending===station) return;
    pending=station;
    if (station===3) return;
    track(station).then(buffer=>{
      if (latest.station!==station || pending!==station) return;
      const source=audio.createBufferSource();
      const level=audio.createGain();
      source.buffer=buffer;source.loop=true;
      source.connect(level).connect(master);
      level.gain.value=0;
      level.gain.setTargetAtTime(1,audio.currentTime,.12);
      source.start();
      if(active){
        active.level.gain.setTargetAtTime(0,audio.currentTime,.095);
        active.source.stop(audio.currentTime+.55);
      }
      active={station, source, level};
      pending=-1;
    }).catch(()=>{
      // A later gesture can retry a failed download.
      window.addEventListener("pointerup",()=>{pending=-1;unlock();},{once:true});
    });
  }

  function mix(state) {
    latest=state;
    if (!audio || audio.state!=="running") return;
    const station=state.station;
    select(station);
    if (document.hidden || rotationPaused) {
      audio.suspend().catch(()=>{});
      return;
    }
    const play=state.screen===1, background=state.screen===0;
    const volume=station===3 ? 0 : state.volume*(background?.59:play?state.car?.55:.36:.19);
    if(Math.abs(lastGain-volume)>.002){
      master.gain.setTargetAtTime(volume,audio.currentTime,.075);
      lastGain=volume;
    }
    const power=play&&state.car?state.volume*(.040+Math.min(155,state.speed)*.00025):0;
    if(Math.abs(lastMotor-power)>.001){
      motorGain.gain.setTargetAtTime(power,audio.currentTime,.095);
      lastMotor=power;
    }
    if(power>0){
      const pitch=42+state.speed*.41;
      motorLow.frequency.setTargetAtTime(pitch,audio.currentTime,.13);
      motorHigh.frequency.setTargetAtTime(pitch*2.02,audio.currentTime,.13);
    }
  }

  function unlock(){
    if (!AudioSystem || rotationPaused) return;
    if (!audio) initialize();
    if (audio && audio.state!=="running") audio.resume().then(()=>mix(latest)).catch(()=>{});
    else mix(latest);
  }
  window.addEventListener("pointerup",unlock,{capture:true});
  window.addEventListener("keydown",unlock,{capture:true});
  document.addEventListener("visibilitychange",()=>{
    if (!audio) return;
    if(document.hidden || rotationPaused) audio.suspend().catch(()=>{});
    else audio.resume().then(()=>mix(latest)).catch(()=>{});
  });
  globalThis.TidelineMusic={mix,setSuspended(value){
    rotationPaused=value;
    if(!audio)return;
    if(value || document.hidden)audio.suspend().catch(()=>{});
    else audio.resume().then(()=>mix(latest)).catch(()=>{});
  }};
})();
