(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const root = $("game"), canvas = $("canvas");
  const build = document.querySelector('meta[name="tideline-build"]').content;
  let ready = false, frame = { screen: -1, car: false };
  let sprint = false;
  try { sprint = localStorage.getItem("tideline.touchSprint") === "on"; } catch (_) {}
  const coarsePointer=matchMedia("(pointer: coarse)");
  const finePointer=matchMedia("(pointer: fine)");
  const landscape=matchMedia("(orientation: landscape)");
  const mobileDevice=navigator.userAgentData?.mobile===true ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
  let touch=false, rotationBlocked=false, resetGestures=()=>{};
  let menuSignature = "";
  const controls = {
    KeyW:87, KeyA:65, KeyS:83, KeyD:68, ShiftLeft:340, ShiftRight:344, Space:32,
    KeyE:69, KeyF:70, KeyV:86, KeyR:82, KeyB:66, KeyL:76, KeyM:77, KeyJ:74,
    KeyH:72, KeyC:67, KeyT:84, KeyN:78, KeyQ:81, Digit1:49, Digit2:50, Numpad1:49,
    Numpad2:50, Tab:258, Escape:256, Enter:257, NumpadEnter:257, ArrowUp:265, ArrowDown:264,
    Minus:45, Equal:61, NumpadSubtract:333, NumpadAdd:334
  };
  const key = (code, down) => ready && !rotationBlocked && Module._TLKey(code, down ? 1 : 0);
  const tap = (code) => { key(code, true); key(code, false); };
  const assign = (id, value) => { const n = $(id); if (n.textContent !== value) n.textContent = value; };
  const menu = $("menu");
  const menuOptions = {
    2: [[256,"继续"],[72,"操作与音量"],[82,"道路救援"],[66,"换电台"],[84,"保存并返回标题"],[78,"从头开始"]],
    3: [[77,"返回"],[32,"全域 / 附近"],[265,"上一场"],[264,"下一场"],[257,"开始或取消导航"],[-1,"清除标记"]],
    4: [[258,"返回"],[49,"主线档案"],[50,"明信片"],[265,"上一张"],[264,"下一张"],[257,"导航"]],
    5: [[256,"返回"]],
    6: [[256,"保留进度"],[257,"确认重新开始"]]
  };
  function pointerLock() {
    if (touch || rotationBlocked || document.pointerLockElement === canvas || !canvas.requestPointerLock) return;
    try { const pending = canvas.requestPointerLock(); if (pending?.catch) pending.catch(() => {}); } catch (_) {}
  }
  function setTouch(value) {
    touch = value;
    root.classList.toggle("touch", touch);
    root.dataset.input=touch?"touch":"keyboard";
    if (ready) Module._TLTouch(touch ? 1 : 0);
    if (touch && document.pointerLockElement) document.exitPointerLock?.();
  }
  function buildMenu(screen) {
    const signature = String(screen);
    if (signature === menuSignature) return;
    menuSignature = signature;
    menu.replaceChildren();
    for (const [code,label] of menuOptions[screen] || []) {
      const item = document.createElement("button");
      item.textContent = label;
      if (code < 0) {
        item.addEventListener("click", () => Module._TLMap(0,0,0,0,0,2));
      } else if (code === 82) {
        item.addEventListener("click", () => {
          tap(256);
          requestAnimationFrame(() => requestAnimationFrame(() => tap(82)));
        });
      } else item.dataset.key = String(code);
      menu.append(item);
    }
  }
  function haltInput() {
    if (ready) Module._TLResetInput();
    resetGestures();
    $("knob").style.transform = "translate(-50%,-50%)";
    for (const el of document.querySelectorAll(".held")) el.classList.remove("held");
  }
  function adaptDevice(){
    const deviceTouch=mobileDevice||(coarsePointer.matches&&!finePointer.matches);
    if(root.dataset.input===undefined||touch!==deviceTouch){
      haltInput();
      setTouch(deviceTouch);
    }
    const blocked=!landscape.matches;
    root.dataset.direction=blocked?"portrait":"landscape";
    if(blocked===rotationBlocked && $("rotate-screen").hidden===!blocked) return;
    rotationBlocked=blocked;
    if(ready)Module._TLRotation(blocked?1:0);
    $("play-surface").inert=blocked;
    $("rotate-screen").hidden=!blocked;
    globalThis.TidelineMusic?.setSuspended(blocked);
    if(blocked){
      haltInput();
      if(ready && frame.screen===1)Module._TLSaveNow();
      if(document.pointerLockElement)document.exitPointerLock?.();
      assign("rotate-instruction",touch
        ?"将设备转为横向，游戏会自动继续。"
        :"将浏览器窗口调成横向，游戏会自动继续。");
      $("rotate-screen").focus({preventScroll:true});
    }else if(!touch && ready)canvas.focus({preventScroll:true});
  }
  function startDisplay(){
    if(rotationBlocked)return;
    if(document.fullscreenElement===root||document.webkitFullscreenElement===root){
      pointerLock();
      return;
    }
    if(document.fullscreenEnabled && root.requestFullscreen){
      try {
        root.requestFullscreen({navigationUI:"hide"}).then(pointerLock).catch(pointerLock);
        return;
      } catch (_) {}
    }else if(document.webkitFullscreenEnabled && root.webkitRequestFullscreen){
      try {root.webkitRequestFullscreen();return;}catch (_) {}
    }
    pointerLock();
  }
  function fullscreenChanged(){
    root.dataset.fullscreen=(document.fullscreenElement===root||document.webkitFullscreenElement===root)?"active":"window";
    adaptDevice();
  }
  function updateSprint() {
    $("sprint").setAttribute("aria-pressed",String(sprint));
    assign("sprint",sprint ? "跑步开" : "跑步关");
    if (ready) Module._TLSprint(sprint ? 1 : 0);
  }
  const status = (value) => {
    const changed = value.screen !== frame.screen;
    frame = value;
    globalThis.TidelineMusic?.mix(value);
    if (changed) {
      root.dataset.screen = value.screen;
      if (value.screen !== 1) {
        if (document.pointerLockElement === canvas) document.exitPointerLock?.();
        haltInput();
      }
      buildMenu(value.screen);
    }
    if (!touch && !rotationBlocked && changed && value.screen === 0) canvas.focus({preventScroll: true});
    assign("play", value.saved ? "继续上次进度" : "进入潮湾");
    assign("volume-value",`${Math.round(value.volume*100)}%`);
    if (value.screen !== 1) return;
    const type = value.activity & 3;
    const activity = (value.activity >> 2) & 3;
    assign("chapter", activity === 1 ? "社区委托" : activity === 2 ? "公路计时" : activity === 3 ? "自由探索" : `主线 ${value.chapter} / ${value.chapters}`);
    assign("mission-title", value.title);
    assign("objective", value.objective);
    assign("district", value.district);
    assign("speed", value.car ? `${value.speed} km/h` : "");
    assign("distance", value.distance < 0 ? "" : value.distance >= 1000 ? `${(value.distance / 1000).toFixed(2)} km` : `${value.distance} m`);
    assign("hint", value.hint.replace(/按 E/g, "点「互动」"));
    assign("dialogue", value.dialogue);
    assign("vehicle", value.car ? "下车" : "上车");
    assign("brake", value.car ? "手刹" : "跳跃");
    assign("view", value.first ? "第三人称" : "第一人称");
    $("sprint").hidden = value.car;
    $("collect").hidden = !(value.activity & 16);
    $("choice-one").hidden = !type;
    $("choice-two").hidden = !type;
    assign("choice-one", type === 1 ? "降频" : "选 1");
    assign("choice-two", type === 1 ? "升频" : "选 2");
    const taskMeter = $("task-meter");
    taskMeter.hidden = value.meter < 0;
    taskMeter.value = Math.max(0, value.meter);
    assign("meter-label", value.meterLabel.replace(/按 E/g, "点互动"));
    $("toast").hidden = !value.toast;
    assign("toast", value.toast);
  };
  function failed(note) {
    ready = false;
    $("boot").hidden = false;
    $("retry").hidden = false;
    $("load-meter").hidden = true;
    assign("loading", note);
    root.dataset.screen = "loading";
  }
  function boot(ok) {
    if (!ok) return failed("游戏需要支持 WebGL 2 的浏览器。");
    ready = true;
    $("boot").hidden = true;
    root.dataset.screen = "0";
    setTouch(touch);
    Module._TLRotation(rotationBlocked?1:0);
    updateSprint();
  }
  globalThis.Tideline = {
    boot, status,
    saved: () => { $("store-alert").hidden = true; },
    storageError: () => { $("store-alert").hidden = false; }
  };
  globalThis.Module = {
    canvas,
    locateFile(name) {
      const asset = new URL(name,document.baseURI);
      asset.searchParams.set("v",build);
      return asset.href;
    },
    printErr: (err) => { console.warn(err); },
    onAbort: () => failed("游戏资源未能载入，请重新加载页面。"),
    setStatus(message) {
      if (ready || !message) return;
      const count = message.match(/\((\d+)\s*\/\s*(\d+)\)/);
      if (count && +count[2]) $("load-meter").value = +count[1] / +count[2];
      assign("loading", count ? "正在下载游戏与普通话对白…" : "正在初始化 3D 世界…");
    },
    monitorRunDependencies(left) {
      this.totalDependencies = Math.max(this.totalDependencies || 0, left);
      if (left > 0) this.setStatus(`加载 (${this.totalDependencies-left}/${this.totalDependencies})`);
    }
  };
  const canRender = document.createElement("canvas").getContext("webgl2");
  if (!canRender) failed("游戏需要支持 WebGL 2 的浏览器。");
  else canRender.getExtension("WEBGL_lose_context")?.loseContext();
  adaptDevice();
  for(const query of [coarsePointer,finePointer,landscape])query.addEventListener("change",adaptDevice);
  screen.orientation?.addEventListener?.("change",adaptDevice);
  window.addEventListener("orientationchange",adaptDevice);
  window.addEventListener("resize",adaptDevice);
  document.addEventListener("fullscreenchange",fullscreenChanged);
  document.addEventListener("webkitfullscreenchange",fullscreenChanged);
  document.querySelector('script[src^="tideline.js"]')?.addEventListener("error",() => {
    failed("游戏程序未能下载。重新载入可以重试。");
  });
  $("retry").onclick = () => location.reload();
  $("sprint").onclick = () => {
    sprint=!sprint;
    try { localStorage.setItem("tideline.touchSprint",sprint ? "on" : "off"); } catch (_) {}
    updateSprint();
  };
  window.addEventListener("keydown", (event) => {
    if (!ready || rotationBlocked || event.metaKey || event.altKey || event.ctrlKey) return;
    const code = controls[event.code];
    if (!code) return;
    if (event.target.closest?.("button") && (event.code === "Enter" || event.code === "Space")) return;
    event.preventDefault();
    if ((event.code==="Enter"||event.code==="NumpadEnter") && frame.screen===0 && !event.repeat)startDisplay();
    key(code, true);
  }, { capture: true });
  window.addEventListener("keyup", (event) => {
    const code = controls[event.code];
    if (code) key(code, false);
  }, { capture: true });
  window.addEventListener("blur", haltInput);
  document.addEventListener("visibilitychange", () => { if (document.hidden) {
    haltInput();
    if (ready) Module._TLSaveNow();
    if (frame.screen === 1) tap(256);
  }});
  window.addEventListener("pagehide", () => { if (ready) Module._TLSaveNow(); });
  canvas.addEventListener("webglcontextlost", () => failed("3D 图形连接已断开。重新载入可继续上次进度。"));
  canvas.addEventListener("click", (e) => {
    if (!ready || rotationBlocked || touch) return;
    if (frame.screen === 1) pointerLock();
    if (frame.screen === 0) {
      const b=canvas.getBoundingClientRect();
      const x=(e.clientX-b.left)*1440/b.width,y=(e.clientY-b.top)*810/b.height;
      if(x>=70&&x<=413&&y>=575&&y<=639){startDisplay();tap(257);}
    }
  });
  document.addEventListener("mousemove", (e) => {
    if (ready && !rotationBlocked && !touch && frame.screen === 1 && (document.pointerLockElement===canvas || (e.buttons&1))) {
      Module._TLLook(e.movementX, e.movementY);
    }
  });
  document.addEventListener("pointerlockchange", () => {
    if (ready && !rotationBlocked && !touch && frame.screen === 1 && !document.pointerLockElement) tap(256);
  });
  root.addEventListener("contextmenu", (e) => { if (e.target !== canvas || frame.screen !== 3) e.preventDefault(); });

  root.addEventListener("click", (e) => {
    const target = e.target.closest("button[data-key]");
    if (!target || target.dataset.hold || !ready || rotationBlocked) return;
    if(target.id==="play" && frame.screen===0)startDisplay();
    tap(Number(target.dataset.key));
  });
  root.addEventListener("pointerdown", (e) => {
    const target=e.target.closest("button[data-hold]");
    if (!target || !ready || rotationBlocked) return;
    e.preventDefault();target.setPointerCapture(e.pointerId);
    target.classList.add("held");key(Number(target.dataset.hold),true);
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"]){
    root.addEventListener(type,(e)=>{
      const target=e.target.closest("button[data-hold]");
      if(!target||!ready)return;
      target.classList.remove("held");key(Number(target.dataset.hold),false);
    });
  }
  const pad = $("stick"), knob = $("knob");
  let joystick = null;
  function stickMove(e) {
    const b = pad.getBoundingClientRect(), radius = b.width * .44;
    let x = (e.clientX-b.left-b.width/2)/radius,y = (e.clientY-b.top-b.height/2)/radius;
    const norm = Math.max(1,Math.hypot(x,y));
    x/=norm;y/=norm;
    let strength = Math.hypot(x,y);
    if(strength<.10){x=0;y=0;}
    // Driving needs a little steering dead zone while the finger holds forward.
    if(frame.car&&Math.abs(x)<.13)x=0;
    knob.style.transform = `translate(calc(-50% + ${x*radius*.72}px),calc(-50% + ${y*radius*.72}px))`;
    Module._TLStick(x,-y);
  }
  pad.addEventListener("pointerdown",(e)=>{
    if(joystick!==null||!ready||rotationBlocked)return;
    joystick = e.pointerId;pad.setPointerCapture(e.pointerId);stickMove(e);
  });
  pad.addEventListener("pointermove",(e)=>{if(e.pointerId===joystick)stickMove(e);});
  for(const type of ["pointerup","pointercancel","lostpointercapture"]){
    pad.addEventListener(type,(e)=>{
      if(e.pointerId!==joystick)return;joystick=null;
      knob.style.transform="translate(-50%,-50%)";Module._TLStick(0,0);
    });
  }
  const look=$("look");
  let drag=null;
  look.addEventListener("pointerdown",(e)=>{
    if(drag||!ready||rotationBlocked)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};look.setPointerCapture(e.pointerId);
  });
  look.addEventListener("pointermove",(e)=>{
    if(!drag||drag.id!==e.pointerId)return;
    const sensitivity=canvas.getBoundingClientRect().width < 600 ? 2.35 : 1.55;
    Module._TLLook((e.clientX-drag.x)*sensitivity,(e.clientY-drag.y)*sensitivity);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])
    look.addEventListener(type,(e)=>{if(drag?.id===e.pointerId)drag=null;});

  const map=$("map-gesture"), fingers=new Map();
  const onCanvas=(x,y)=>{
    const b=canvas.getBoundingClientRect();return [(x-b.left)*1440/b.width,(y-b.top)*810/b.height];
  };
  let tapMap=false,lastGap=0;
  map.addEventListener("pointerdown",(e)=>{
    if(!ready||rotationBlocked)return;
    map.setPointerCapture(e.pointerId);fingers.set(e.pointerId,onCanvas(e.clientX,e.clientY));
    if(fingers.size===1)tapMap=true;
    if(fingers.size===2){tapMap=false;const [a,b]=[...fingers.values()];lastGap=Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));}
  });
  map.addEventListener("pointermove",(e)=>{
    if(!fingers.has(e.pointerId))return;
    const [x,y]=onCanvas(e.clientX,e.clientY),[oldX,oldY]=fingers.get(e.pointerId);
    fingers.set(e.pointerId,[x,y]);
    if(fingers.size===1){
      if(Math.hypot(x-oldX,y-oldY)>3)tapMap=false;
      if(!tapMap)Module._TLMap(x,y,x-oldX,y-oldY,0,0);
    }else if(fingers.size===2){
      const [a,b]=[...fingers.values()],gap=Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));
      Module._TLMap((a[0]+b[0])/2,(a[1]+b[1])/2,0,0,Math.log(gap/lastGap)/Math.log(1/.78),0);
      lastGap=gap;
    }
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])
    map.addEventListener(type,(e)=>{
      if(!fingers.has(e.pointerId))return;
      const [x,y]=fingers.get(e.pointerId);fingers.delete(e.pointerId);
      if(!fingers.size&&tapMap&&type==="pointerup")Module._TLMap(x,y,0,0,0,1);
      if(!fingers.size)tapMap=false;
    });
  resetGestures=()=>{
    if(joystick!==null && pad.hasPointerCapture(joystick))pad.releasePointerCapture(joystick);
    if(drag && look.hasPointerCapture(drag.id))look.releasePointerCapture(drag.id);
    for(const id of fingers.keys())if(map.hasPointerCapture(id))map.releasePointerCapture(id);
    joystick=null;drag=null;fingers.clear();tapMap=false;
  };
})();
