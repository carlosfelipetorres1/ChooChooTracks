(function(){
'use strict';
const $ = id => document.getElementById(id);
const rand = (a,b) => a + Math.random()*(b-a);
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const pick = a => a[(Math.random()*a.length)|0];
const PI = Math.PI, Q = PI/4;
const normA = a => ((a + PI) % (2*PI) + 2*PI) % (2*PI) - PI;
function shade(hex, amt){
  const n = parseInt(hex.slice(1),16), rgb = [n>>16,(n>>8)&255,n&255];
  return '#' + rgb.map(v=>Math.round(amt<0 ? v*(1+amt) : v+(255-v)*amt)).map(v=>v.toString(16).padStart(2,'0')).join('');
}

// ---------- saved state ----------
const KEY = 'choo-tracks-v1';
let saved = {};
try{ saved = JSON.parse(localStorage.getItem(KEY)) || {}; }catch(e){}
let muted = !!saved.muted;
// Arcade mode (arcade.js) plugs in here. While a level is open, the free-build layout is kept aside
// (hooks.stash) so saving never overwrites it with the level's track.
const hooks = {};
const piecesData = () => pieces.map(P=>Object.assign({t:P.type, x:+P.x.toFixed(4), z:+P.z.toFixed(4), a:+P.a.toFixed(5), s:P.state}, P.f ? {f:P.f.map(n=>+n.toFixed(5))} : {}, P.lv ? {l:P.lv} : {}));
function save(){
  const st = hooks.stash ? hooks.stash() : null;
  try{ localStorage.setItem(KEY, JSON.stringify({
    v: 2, pieces: st ? st.pieces : piecesData(), train: st ? st.train : trainCfg, muted,
    arcade: hooks.progress ? hooks.progress() : saved.arcade })); }catch(e){}
}

// ---------- sound (synthesised, no files) ----------
let actx = null, master = null, noiseBuf = null;
function unlockAudio(){
  try{
    if(!actx){
      const AC = window.AudioContext || window.webkitAudioContext; if(!AC) return;
      actx = new AC(); master = actx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(actx.destination);
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      const d = noiseBuf.getChannelData(0); for(let i=0;i<d.length;i++) d[i] = Math.random()*2-1;
    }
    if(actx.state === 'suspended') actx.resume();
  }catch(e){}
}
['pointerdown','touchend','click'].forEach(ev=>window.addEventListener(ev, unlockAudio, {capture:true, passive:true}));
function env(g,t,a,d,peak){ g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(peak,t+a); g.gain.exponentialRampToValueAtTime(0.0001,t+a+d); }
function tone({f=440,f2=null,type='sine',dur=.2,vol=.3,at=0,attack=.01,filter=null,vib=0}){
  if(!actx) return; const t = actx.currentTime + at;
  const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f,t);
  if(f2) o.frequency.exponentialRampToValueAtTime(f2, t+attack+dur);
  const g = actx.createGain(); env(g,t,attack,dur,vol);
  if(vib){ const l=actx.createOscillator(), lg=actx.createGain(); l.frequency.value=vib; lg.gain.value=f*.03; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t+attack+dur+.05); }
  if(filter){ const fl=actx.createBiquadFilter(); fl.type='lowpass'; fl.frequency.value=filter; o.connect(fl); fl.connect(g); } else o.connect(g);
  g.connect(master); o.start(t); o.stop(t+attack+dur+.05);
}
function noise({dur=.1,vol=.2,type='bandpass',freq=1000,f2=null,q=1,at=0}){
  if(!actx) return; const t = actx.currentTime + at;
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const fl = actx.createBiquadFilter(); fl.type=type; fl.frequency.setValueAtTime(freq,t); if(f2) fl.frequency.exponentialRampToValueAtTime(f2,t+dur); fl.Q.value=q;
  const g = actx.createGain(); env(g,t,.005,dur,vol); s.connect(fl); fl.connect(g); g.connect(master); s.start(t); s.stop(t+dur+.05);
}
const SFX = {
  clack(){ tone({f:900,f2:300,dur:.06,vol:.25,type:'triangle'}); noise({dur:.05,vol:.25,freq:1800,q:2}); tone({f:220,f2:120,dur:.12,vol:.2,at:.03}); },
  click(){ tone({f:1500,dur:.03,vol:.15,type:'square',filter:3000}); tone({f:900,dur:.04,vol:.12,type:'square',at:.05,filter:3000}); },
  boop(){ tone({f:300,f2:200,dur:.18,vol:.18}); },
  pop(){ tone({f:500,f2:1400,dur:.08,vol:.25}); noise({dur:.05,vol:.12,freq:3000}); },
  ding(){ tone({f:1320,dur:.6,vol:.2}); tone({f:1980,dur:.5,vol:.08}); },
  chime(){ [523,659,784,1047,1319].forEach((f,i)=>tone({f,dur:.4,vol:.14,at:i*.08,type:'triangle'})); },
  fanfare(){ [523,659,784,1047,784,1047].forEach((f,i)=>tone({f,dur:i===5?.7:.18,vol:.17,at:i*.13,type:'triangle'})); },
  whistle(){ [587,740,880].forEach(f=>tone({f,type:'triangle',dur:.9,vol:.12,attack:.05,vib:6,filter:2600})); noise({dur:.9,vol:.05,freq:2500,q:.7}); },
  horn(){ [311,370,466].forEach(f=>tone({f,type:'sawtooth',dur:.8,vol:.07,attack:.03,filter:1500})); },
  ehorn(){ [659,880,659].forEach((f,i)=>tone({f,type:'triangle',dur:.2,vol:.15,at:i*.2})); },
  chuff(v){ noise({dur:.12,vol:.04+.05*v,freq:650,q:.7}); },
  tick(){ noise({dur:.03,vol:.06,freq:3000,q:3}); noise({dur:.03,vol:.05,freq:2600,q:3,at:.09}); },
  bump(){ tone({f:120,f2:60,dur:.2,vol:.3,type:'square',filter:500}); noise({dur:.15,vol:.2,type:'lowpass',freq:600}); },
  hop(){ tone({f:300,f2:900,dur:.15,vol:.15}); },
  // little cartoon voices (a buzzy tone shaped by vowel filters)
  yay(at=0, p=1){ voice({f:330*p, f2:520*p, dur:.32, at, vowel:[[750,6],[1250,8]], vol:.16}); },
  hello(at=0, p=1){ voice({f:380*p, f2:340*p, dur:.14, at, vowel:[[500,6],[1800,8]], vol:.14}); voice({f:420*p, f2:300*p, dur:.26, at:at+.17, vowel:[[450,6],[850,8]], vol:.15}); },
  cheer(){ for(let i=0;i<4;i++) SFX.yay(i*.11 + rand(0,.05), rand(.85,1.35)); [0,.12,.25,.37,.5].forEach(t=>noise({dur:.04,vol:.12,freq:2200,q:1.5,at:.25+t})); },
  baa(){ voice({f:290, f2:250, dur:.55, vowel:[[700,5],[1150,7]], vol:.17, vib:9}); },
  dingdong(){ tone({f:784,dur:.7,vol:.18,type:'triangle'}); tone({f:622,dur:.9,vol:.18,type:'triangle',at:.42}); },
  bell(){ for(let i=0;i<3;i++){ tone({f:1660,dur:.2,vol:.1,at:i*.16}); tone({f:2490,dur:.15,vol:.05,at:i*.16}); } },
  slosh(){ noise({dur:.45,vol:.18,type:'lowpass',freq:300,f2:1400,q:4}); noise({dur:.35,vol:.12,type:'lowpass',freq:1200,f2:250,q:4,at:.3}); },
  knock(){ [0,.13,.26].forEach(t=>{ tone({f:180,f2:110,dur:.1,vol:.25,type:'triangle',at:t}); noise({dur:.04,vol:.12,freq:900,q:2,at:t}); }); },
  rumble(){ noise({dur:.8,vol:.25,type:'lowpass',freq:180,q:1}); [0,.1,.2,.3].forEach(t=>noise({dur:.06,vol:.1,freq:500,q:3,at:t})); },
  beep(){ tone({f:520,dur:.12,vol:.14,type:'square',filter:1800}); tone({f:520,dur:.16,vol:.14,type:'square',filter:1800,at:.2}); },
  clunk(){ tone({f:140,f2:80,dur:.15,vol:.3,type:'square',filter:700}); noise({dur:.08,vol:.25,freq:1200,q:1.5}); noise({dur:.05,vol:.15,freq:2500,q:3,at:.07}); },
  squeal(){ tone({f:2900,f2:2300,dur:.7,vol:.05,type:'sawtooth',filter:4000,vib:14}); tone({f:3300,f2:2700,dur:.6,vol:.03,type:'square',filter:4500,vib:11}); },
  whoosh(){ noise({dur:.7,vol:.22,freq:300,f2:2600,q:.8}); },
  splash(){ noise({dur:.35,vol:.2,freq:3000,f2:600,q:.7}); [0,.06,.12].forEach(t=>tone({f:rand(900,1600),f2:300,dur:.06,vol:.08,at:t})); },
  tweet(){ const b = rand(2600,3600); for(let i=0;i<3;i++) tone({f:b, f2:b*1.4, dur:.05, vol:.04, at:i*.09}); },
  coin(){ tone({f:988,dur:.08,vol:.13,type:'square',filter:4000}); tone({f:1319,dur:.3,vol:.13,type:'square',filter:4000,at:.08}); },
  joint(v=0, hollow=false){   // the "ta-tak" of wheels over a rail joint
    const f = hollow ? 420 : 1400, gap = clamp(.25/(.4+v*3), .05, .25);
    noise({dur:.04,vol:.05+.08*v,freq:f,q:2}); noise({dur:.04,vol:.05+.08*v,freq:f*.85,q:2,at:gap});
    if(hollow){ tone({f:150,f2:110,dur:.08,vol:.08+.08*v,type:'triangle'}); tone({f:150,f2:110,dur:.08,vol:.08+.08*v,type:'triangle',at:gap}); }
  },
  pick(){ tone({f:600,f2:900,dur:.07,vol:.14,type:'triangle'}); },
  snap(){ tone({f:1200,dur:.03,vol:.1,type:'square',filter:3000}); },
  up(){ [392,494,587,784].forEach((f,i)=>tone({f,dur:.18,vol:.1,at:i*.07,type:'triangle'})); },
  down(){ [784,587,494,392].forEach((f,i)=>tone({f,dur:.18,vol:.1,at:i*.07,type:'triangle'})); },
};
function voice({f, f2, dur, at=0, vowel, vol=.15, vib=0}){
  if(!actx) return; const t = actx.currentTime + at;
  const o = actx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t+dur);
  if(vib){ const l = actx.createOscillator(), lg = actx.createGain(); l.frequency.value = vib; lg.gain.value = f*.06; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t+dur+.1); }
  const g = actx.createGain(); env(g, t, .03, dur, vol); g.connect(master);
  for(const [ff, q] of vowel){ const b = actx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = q; o.connect(b); b.connect(g); }
  o.start(t); o.stop(t+dur+.1);
}
function play(n, ...a){ try{ SFX[n] && SFX[n](...a); }catch(e){} }

// engine sound that follows the train's speed while driving
const engine = {
  on:false,
  start(kind){
    if(!actx || this.on) return; this.on = true; this.kind = kind;
    const n = this.n = actx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    this.rf = actx.createBiquadFilter(); this.rf.type = 'lowpass'; this.rf.frequency.value = 200;
    this.rg = actx.createGain(); this.rg.gain.value = 0; n.connect(this.rf); this.rf.connect(this.rg); this.rg.connect(master);
    const w = this.w = actx.createBufferSource(); w.buffer = noiseBuf; w.loop = true;
    this.wf = actx.createBiquadFilter(); this.wf.type = 'highpass'; this.wf.frequency.value = 1500;
    this.wg = actx.createGain(); this.wg.gain.value = 0; w.connect(this.wf); this.wf.connect(this.wg); this.wg.connect(master);
    this.o = actx.createOscillator(); this.o.type = kind === 'bullet' ? 'sine' : 'sawtooth'; this.o.frequency.value = 50;
    this.of = actx.createBiquadFilter(); this.of.type = 'lowpass'; this.of.frequency.value = kind === 'bullet' ? 3000 : 320;
    this.og = actx.createGain(); this.og.gain.value = 0; this.o.connect(this.of); this.of.connect(this.og); this.og.connect(master);
    n.start(); w.start(); this.o.start();
  },
  update(v, accel){
    if(!this.on) return; const t = actx.currentTime, k = .08;
    this.rf.frequency.setTargetAtTime(180 + 700*v, t, k);
    this.rg.gain.setTargetAtTime(v > .005 ? .04 + .14*v : 0, t, k);
    this.wg.gain.setTargetAtTime(.07*v*v, t, k);
    if(this.kind === 'diesel'){ this.o.frequency.setTargetAtTime(42 + 70*v + (accel ? 12 : 0), t, k); this.og.gain.setTargetAtTime(.05 + .05*v + (accel ? .03 : 0), t, k); }
    else if(this.kind === 'bullet'){ this.o.frequency.setTargetAtTime(220 + 1100*v, t, k); this.og.gain.setTargetAtTime(v > .005 ? .02 + .03*v : 0, t, k); }
  },
  stop(){
    if(!this.on) return; this.on = false;
    for(const s of [this.n, this.w, this.o]) try{ s.stop(); s.disconnect(); }catch(e){}
    for(const g of [this.rg, this.wg, this.og]) try{ g.disconnect(); }catch(e){}
  },
};

// ---------- three.js world ----------
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
const cv = renderer.domElement;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd8efff, 60, 160);
const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a8a5a, 0.55));
const sun = new THREE.DirectionalLight(0xfff2dc, 0.75);
sun.castShadow = true; sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera, {left:-24,right:24,top:24,bottom:-24,near:1,far:120});
sun.shadow.bias = -0.0005;
scene.add(sun); scene.add(sun.target);
function sunAt(x,z){ sun.position.set(x+14,32,z+10); sun.target.position.set(x,0,z); }

const groundTex = (()=>{
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#7cc25a'; g.fillRect(0,0,256,256);
  for(let i=0;i<1600;i++){ g.fillStyle = `rgba(${Math.random()<.5?'255,255,255':'40,90,30'},${rand(.04,.12)})`; g.fillRect(Math.random()*256, Math.random()*256, rand(1,3), rand(1,3)); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60,60); return t;
})();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400,400), new THREE.MeshStandardMaterial({map:groundTex, roughness:1}));
ground.rotation.x = -PI/2; ground.receiveShadow = true; scene.add(ground);

const trackGroup = new THREE.Group(), markerGroup = new THREE.Group(), decorGroup = new THREE.Group(), trainGroup = new THREE.Group();
scene.add(trackGroup, markerGroup, decorGroup, trainGroup);

const matCache = {};
function mat(c, o={}){ const k = c + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial(Object.assign({color:c, roughness:.55, metalness:.05}, o))); }
function disposeTree(g){ g.traverse(o=>{ if(o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); }
const shared = g => { g.userData.shared = true; return g; };

// ---------- track pieces ----------
// Units: a straight is 2 long and curves are 45°. Like IKEA/BRIO sets, the curve radius is chosen so a
// 45° curve moves exactly one straight forward (radius 2·√2): switch branches end level with each other,
// sidings come back parallel at a fixed spacing, and loops made of matching pieces always close.
// Any leftover gap is filled by a "bendy" piece (see bridges below).
// Heading 0 points along +x; positive angles turn toward +z (a right turn seen from above).
const S = 2, SH = 1, R = 2*Math.SQRT2, TH = 0.14, TW = 1.0, GAP = 0.12;
// Elevated track: pieces sit on levels 0..MAXLV. A level is LV high, enough for a train to pass underneath.
const LV = 1.6, MAXLV = 3, CLR = 1.35;
const smooth = t => t*t*(3-2*t);
const pathY = (p, t) => p.h1 === undefined ? 0 : (p.h0 + (p.h1-p.h0)*smooth(clamp(t/p.len,0,1)))*LV;
function line(x0,z0,a0,len,a,b){ return {kind:'line', x0,z0,a0,len,a,b}; }
function arc(x0,z0,a0,s,a,b,r=R){ return {kind:'arc', x0,z0,a0,s,r,len:r*Q,a,b}; }
function sampleLocal(p, t){
  if(p.kind === 'line') return {x:p.x0+Math.cos(p.a0)*t, z:p.z0+Math.sin(p.a0)*t, a:p.a0, y:pathY(p,t)};
  if(p.kind === 'bez'){
    const tb = p.tbl; t = clamp(t, 0, p.len); let lo = 0, hi = tb.length-1;
    while(hi-lo > 1){ const m = (lo+hi)>>1; if(tb[m].s < t) lo = m; else hi = m; }
    const A = tb[lo], B = tb[hi], f = B.s-A.s > 1e-9 ? (t-A.s)/(B.s-A.s) : 0;
    return {x:A.x+(B.x-A.x)*f, z:A.z+(B.z-A.z)*f, a:A.a+normA(B.a-A.a)*f, y:0};
  }
  const r = p.r, f = t/r, lx = r*Math.sin(f), lz = p.s*r*(1-Math.cos(f)), c = Math.cos(p.a0), s = Math.sin(p.a0);
  return {x:p.x0+lx*c-lz*s, z:p.z0+lx*s+lz*c, a:p.a0+p.s*f, y:0};
}
const C = (x,z,out,h=0) => ({x,z,out,h});
const C0 = C(0,0,PI);
function makeDEF(r){
  const end = s => ({x:r*Math.sin(Q), z:s*r*(1-Math.cos(Q)), a:s*Q}), EL = end(-1), ER = end(1);
  return {
    straight:{conns:[C0, C(S,0,0)], paths:[line(0,0,0,S,0,1)]},
    short:   {conns:[C0, C(SH,0,0)], paths:[line(0,0,0,SH,0,1)]},
    curveL:  {conns:[C0, C(EL.x,EL.z,EL.a)], paths:[arc(0,0,0,-1,0,1,r)]},
    curveR:  {conns:[C0, C(ER.x,ER.z,ER.a)], paths:[arc(0,0,0,1,0,1,r)]},
    Y:       {conns:[C0, C(EL.x,EL.z,EL.a), C(ER.x,ER.z,ER.a)], paths:[arc(0,0,0,-1,0,1,r), arc(0,0,0,1,0,2,r)]},
    switchL: {conns:[C0, C(S,0,0), C(EL.x,EL.z,EL.a)], paths:[line(0,0,0,S,0,1), arc(0,0,0,-1,0,2,r)]},
    switchR: {conns:[C0, C(S,0,0), C(ER.x,ER.z,ER.a)], paths:[line(0,0,0,S,0,1), arc(0,0,0,1,0,2,r)]},
    cross:   {conns:[C0, C(2,0,0), C(1,-1,-PI/2), C(1,1,PI/2)], paths:[line(0,0,0,2,0,1), line(1,-1,PI/2,2,2,3)]},
    station: {conns:[C0, C(S,0,0)], paths:[line(0,0,0,S,0,1)], deco:'station'},
    tunnel:  {conns:[C0, C(S,0,0)], paths:[line(0,0,0,S,0,1)], deco:'tunnel'},
    bridge:  {conns:[C0, C(S,0,0)], paths:[line(0,0,0,S,0,1)], deco:'bridge'},
    buffer:  {conns:[C0], paths:[line(0,0,0,.7,0,-1)], deco:'buffer'},
    rampUp:  {conns:[C0, C(2*S,0,0,1)], paths:[Object.assign(line(0,0,0,2*S,0,1),{h0:0,h1:1})], ramp:1},
    rampDown:{conns:[C0, C(2*S,0,0,-1)], paths:[Object.assign(line(0,0,0,2*S,0,1),{h0:0,h1:-1})], ramp:-1},
  };
}
const DEF = makeDEF(R);
const TRAY = [
  ['straight',''],['short',''],['curveL',''],['curveR',''],['Y',''],['switchL',''],['switchR',''],
  ['cross',''],['rampUp','⬆️'],['rampDown','⬇️'],['station','🚉'],['tunnel','⛰️'],['bridge','🌊'],['buffer','🛑'],
];

// bendy piece: a smooth curve from its start to any end point/heading (in its own frame)
function bezPath(ex, ez, ea){
  const d = Math.hypot(ex,ez), h = d*.42;
  const p1x = h, p1z = 0, p2x = ex-Math.cos(ea)*h, p2z = ez-Math.sin(ea)*h;
  const N = 96, tbl = []; let s = 0, px = 0, pz = 0;
  for(let i=0;i<=N;i++){
    const t = i/N, m = 1-t;
    const x = 3*m*m*t*p1x + 3*m*t*t*p2x + t*t*t*ex, z = 3*m*m*t*p1z + 3*m*t*t*p2z + t*t*t*ez;
    const dx = 3*m*m*p1x + 6*m*t*(p2x-p1x) + 3*t*t*(ex-p2x), dz = 3*m*m*p1z + 6*m*t*(p2z-p1z) + 3*t*t*(ez-p2z);
    if(i) s += Math.hypot(x-px, z-pz);
    tbl.push({s, x, z, a:Math.atan2(dz,dx)}); px = x; pz = z;
  }
  return {kind:'bez', tbl, len:s, a:0, b:1};
}
function tightestRadius(p){
  let r = 1e9;
  for(let i=1;i<p.tbl.length;i++){ const A = p.tbl[i-1], B = p.tbl[i], da = Math.abs(normA(B.a-A.a)); if(da > 1e-6) r = Math.min(r, (B.s-A.s)/da); }
  return r;
}
function flexDef(f){ const [ex,ez,ea] = f; return {conns:[C0, C(ex,ez,ea)], paths:[bezPath(ex,ez,ea)], flex:true}; }
const defOf = P => P.type === 'flex' ? (P._def || (P._def = flexDef(P.f))) : DEF[P.type];

let pieces = [], pieceMap = new Map(), nextId = 1, active = null, history = [], eraseMode = false;
const lw = (P,l) => { const c=Math.cos(P.a), s=Math.sin(P.a); return {x:P.x+l.x*c-l.z*s, z:P.z+l.x*s+l.z*c, a:P.a+l.a, y:(P.lv||0)*LV + (l.y||0)}; };
function worldConn(P,k){ const cn = defOf(P).conns[k]; const w = lw(P,{x:cn.x,z:cn.z,a:0}); const lv = (P.lv||0) + (cn.h||0); return {x:w.x, z:w.z, out:normA(P.a+cn.out), lv, y:lv*LV}; }
const switchPaths = P => defOf(P).paths.filter(p=>p.a===0);
const isSwitch = P => switchPaths(P).length > 1;

function relink(){
  const all = [];
  for(const P of pieces){ P.links = defOf(P).conns.map(()=>null); defOf(P).conns.forEach((_,k)=>all.push({P,k,w:worldConn(P,k)})); }
  for(let i=0;i<all.length;i++) for(let j=i+1;j<all.length;j++){
    const A = all[i], B = all[j];
    if(A.P === B.P || A.P.links[A.k] || B.P.links[B.k]) continue;
    if(A.w.lv === B.w.lv && Math.hypot(A.w.x-B.w.x, A.w.z-B.w.z) < .3 && Math.abs(normA(A.w.out - B.w.out - PI)) < .3){
      A.P.links[A.k] = {p:B.P.id, c:B.k}; B.P.links[B.k] = {p:A.P.id, c:A.k};
    }
  }
  refreshPillars();
}
const countLinks = () => pieces.reduce((n,P)=>n + P.links.filter(Boolean).length, 0) / 2;

// Where an elevated piece stands on the ground: under each raised end, and halfway up a ramp.
function pillarSpots(P){
  const D = defOf(P), out = [];
  D.conns.forEach(cn=>{ const y = ((P.lv||0) + (cn.h||0))*LV; if(y > .3) out.push({x:cn.x, z:cn.z, y}); });
  if(D.ramp){ const p = D.paths[0], m = sampleLocal(p, p.len/2), y = (P.lv||0)*LV + m.y; if(y > .3) out.push({x:m.x, z:m.z, y}); }
  return out;
}
// Each sample is a little column of space: track points reserve room for a train above them,
// (pillars are drawn under raised track but never block anything, see pillarFree)
function samplePiece(P, trimEnds){
  const pts = [], ends = defOf(P).conns.map((_,k)=>worldConn(P,k));
  for(const path of defOf(P).paths){
    const n = Math.max(2, Math.ceil(path.len/.25));
    for(let i=0;i<=n;i++){
      const w = lw(P, sampleLocal(path, path.len*i/n));
      if(!trimEnds || ends.every(c=>Math.hypot(c.x-w.x, c.z-w.z) > .45)) pts.push({x:w.x, z:w.z, y0:w.y, y1:w.y+CLR});
    }
  }
  return pts;
}
// Pillars never block track: a pillar steps aside when a lower track runs where it would stand,
// so any track can go under a bridge as long as there is room for the train.
function pillarFree(P, sp){
  const w = lw(P, {x:sp.x, z:sp.z, a:0});
  for(const O of pieces){
    if(O === P) continue;
    if(!O._pts) O._pts = samplePiece(O, true);
    for(const b of O._pts) if(b.y0 < sp.y-.3 && Math.hypot(b.x-w.x, b.z-w.z) < .75) return false;
  }
  return true;
}
const standingPillars = P => pillarSpots(P).filter(sp=>pillarFree(P, sp));
function refreshPillars(){
  for(const P of pieces){
    if(!P.mesh || !P.pillarG) continue;
    const key = standingPillars(P).map(sp=>sp.x.toFixed(2)+','+sp.z.toFixed(2)).join('|');
    if(key !== P._pkey) buildPillars(P);
  }
}
const near = (a,b) => Math.hypot(a.x-b.x, a.z-b.z) < .78 && !(a.pillar && b.pillar) && a.y0 < b.y1-.1 && b.y0 < a.y1-.1;
const levelsOK = P => defOf(P).conns.every(cn=>{ const l = (P.lv||0) + (cn.h||0); return l >= 0 && l <= MAXLV; }) && !((P.lv||0) > 0 && ['tunnel','bridge'].includes(P.type));
let obstaclePts = [];   // columns of space taken by rocks, ponds, houses (arcade levels)
function overlaps(P){
  const mine = samplePiece(P, true);
  for(const a of mine) for(const b of obstaclePts) if(near(a,b)) return true;
  for(const O of pieces){
    if(!O._pts) O._pts = samplePiece(O, true);
    for(const a of mine) for(const b of O._pts) if(near(a,b)) return true;
  }
  return false;
}
function poseFor(type, k, end){
  const cn = DEF[type].conns[k], a = normA(end.out + PI - cn.out), c = Math.cos(a), s = Math.sin(a);
  return {type, a, x:end.x-(cn.x*c-cn.z*s), z:end.z-(cn.x*s+cn.z*c), state:0, lv:(end.lv||0)-(cn.h||0)};
}
function openEnds(){ const r=[]; for(const P of pieces) P.links.forEach((l,k)=>{ if(!l) r.push({p:P.id,c:k}); }); return r; }
function validEnd(e){ const P = e && pieceMap.get(e.p); return !!(P && !P.links[e.c]); }
function nearestOpen(x,z){
  let best=null, bd=1e9;
  for(const e of openEnds()){ const w = worldConn(pieceMap.get(e.p), e.c); const d = Math.hypot(w.x-x, w.z-z); if(d<bd){ bd=d; best=e; } }
  return best;
}

function addPiece(type, k=0, force=false, silent=false, firstAt=null){
  if(hooks.canAdd && !hooks.canAdd(type)){ if(!silent){ play('boop'); const tr = $('tray'); tr.classList.remove('nope'); void tr.offsetWidth; tr.classList.add('nope'); } return false; }
  let P;
  if(!pieces.length || firstAt) P = poseFor(type, k, firstAt || {x:0,z:0,out:0,lv:0});
  else { if(!validEnd(active)) return false; P = poseFor(type, k, worldConn(pieceMap.get(active.p), active.c)); }
  if(!levelsOK(P) || (!force && pieces.length && overlaps(P))){ if(!silent){ ghost(P); play('boop'); } return false; }
  P.id = nextId++;
  const end = active, before = countLinks();
  pieces.push(P); pieceMap.set(P.id, P); relink();
  if(hooks.added) hooks.added(P);
  const closed = pieces.length > 1 && countLinks() - before > 1;
  history.push({id:P.id, end, k, type, at:firstAt});
  const opens = DEF[type].conns.map((_,i)=>i).filter(i=>i!==k && !P.links[i]);
  active = opens.length ? {p:P.id, c:opens[0]} : nearestOpen(P.x, P.z);
  buildPieceMesh(P);
  if(!silent){
    rebuildMarkers(); save(); play('clack');
    if(DEF[type].ramp) setTimeout(()=>play(DEF[type].ramp > 0 ? 'up' : 'down'), 120);
    dropIn(P.mesh, 1.4, .28);
    if(closed){ setTimeout(()=>{ play('chime'); toast('🎉'); confetti(40); }, 150); }
    // like the wiggle in real wooden track: a small leftover gap next to the new piece closes by itself
    else { const b = findBridge(2.2, 1.0, P.id); if(b && placeBridge(b, true)) setTimeout(()=>{ play('chime'); toast('🎉'); confetti(40); }, 150); }
  }
  return true;
}

// ---------- bridging gaps with a bendy piece ----------
// Looks at every pair of open ends A→B and fits a smooth curve that leaves A and arrives at B.
// Rejects curves that are too tight for the train, go backwards, or would cross other track.
function findBridge(maxDist, maxTurn, mustTouch){
  const opens = openEnds(); let best = null;
  for(const A of opens) for(const Bn of opens){
    if(A.p === Bn.p && A.c === Bn.c) continue;
    if(mustTouch && A.p !== mustTouch && Bn.p !== mustTouch) continue;
    const wa = worldConn(pieceMap.get(A.p), A.c), wb = worldConn(pieceMap.get(Bn.p), Bn.c);
    const dx = wb.x-wa.x, dz = wb.z-wa.z, d = Math.hypot(dx,dz);
    if(wa.lv !== wb.lv || d < .05 || d > maxDist) continue;
    const c = Math.cos(wa.out), s = Math.sin(wa.out);
    const ex = dx*c + dz*s, ez = -dx*s + dz*c, ea = normA(wb.out + PI - wa.out);
    if(ex < .2 || Math.abs(ea) > maxTurn) continue;
    const path = bezPath(ex, ez, ea);
    if(tightestRadius(path) < 1.5) continue;
    const isActive = active && A.p === active.p && A.c === active.c;
    const score = path.len + Math.abs(ea) + (isActive ? 0 : 1.5);
    if(best && score >= best.score) continue;
    const P = {type:'flex', f:[ex,ez,ea], x:wa.x, z:wa.z, a:wa.out, state:0, lv:wa.lv};
    if(overlaps(P)) continue;
    best = {A, P, score};
  }
  return best;
}
function placeBridge(b, auto){
  const P = b.P; P.id = nextId++;
  pieces.push(P); pieceMap.set(P.id, P); relink();
  history.push({id:P.id, end:b.A, k:0, type:'flex', auto});
  active = openEnds()[0] ? nearestOpen(P.x, P.z) : null;
  buildPieceMesh(P); rebuildMarkers(); save();
  dropIn(P.mesh, 1.2, .4);
  return true;
}
// ---------- 🪄 finish the track ----------
// Searches for a short run of ordinary pieces (straights and curves, up to 6) from an open end to
// another open end. If the last few plain pieces make that impossible (for example one straight too
// many on one side of a loop), it also tries rebuilding up to 4 of them. A bendy piece is only used
// for a small leftover gap. Cheapest plan wins: fewer pieces removed, fewer pieces added, no bendy piece.
const FILL = ['straight','curveL','curveR','short'];
const REBUILDABLE = new Set(['straight','short','curveL','curveR','flex']);
function pointGrid(skip){
  const g = new Map(), key = (x,z) => Math.floor(x) + ',' + Math.floor(z);
  const add = pts => { for(const p of pts){ const k = key(p.x,p.z); (g.get(k) || g.set(k,[]).get(k)).push(p); } };
  for(const P of pieces){ if(skip.has(P.id)) continue; if(!P._pts) P._pts = samplePiece(P, true); add(P._pts); }
  add(obstaclePts);
  return { hit(pts){ for(const a of pts){ const cx = Math.floor(a.x), cz = Math.floor(a.z);
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){ const l = g.get((cx+i)+','+(cz+j)); if(l) for(const b of l) if(near(a,b)) return true; } } return false; } };
}
function searchFrom(start, removed, bound){
  const skip = new Set(removed.map(P=>P.id)), grid = pointGrid(skip);
  const w0 = worldConn(pieceMap.get(start.p), start.c);
  const targets = openEnds().filter(e=>!(e.p===start.p && e.c===start.c) && !skip.has(e.p)).map(e=>({e, w:worldConn(pieceMap.get(e.p), e.c)}));
  if(!targets.length) return null;
  const base = removed.length*1.6, seq = [];
  let best = null;
  const limit = () => best ? best.cost : bound;
  const seqHit = (pts, skipLast) => { const n = seq.length - (skipLast ? 1 : 0); for(let i=0;i<n;i++) for(const a of pts) for(const b of seq[i].pts) if(near(a,b)) return true; return false; };
  const consider = (cost, flex) => { if(cost < limit()) best = {cost, flex, seq:seq.map(s=>s.type), removed, start}; };
  function tryClose(w, depth){
    for(const t of targets){
      if(t.w.lv !== w.lv) continue;
      const dx = t.w.x-w.x, dz = t.w.z-w.z, d = Math.hypot(dx,dz);
      if(d < .3 && Math.abs(normA(w.out - t.w.out - PI)) < .3){ consider(base + depth, null); continue; }
      if(d > 3.2 || base + depth + 1.5 >= limit()) continue;
      const c = Math.cos(w.out), s = Math.sin(w.out), ex = dx*c + dz*s, ez = -dx*s + dz*c, ea = normA(t.w.out + PI - w.out);
      if(ex < .2 || Math.abs(ea) > 1.0) continue;
      const F = {type:'flex', f:[ex,ez,ea], x:w.x, z:w.z, a:w.out, state:0, lv:w.lv};
      if(tightestRadius(defOf(F).paths[0]) < 1.5) continue;
      const pts = samplePiece(F, true); if(grid.hit(pts) || seqHit(pts, true)) continue;
      consider(base + depth + 1.5 + d*.3, F);
    }
  }
  function dfs(w, depth, maxD){
    tryClose(w, depth);
    if(depth === maxD || base + depth + 1 >= limit()) return;
    let nd = 1e9; for(const t of targets) nd = Math.min(nd, Math.hypot(t.w.x-w.x, t.w.z-w.z));
    if(nd > (maxD-depth)*2 + 3.2) return;
    for(const type of FILL){
      const P = poseFor(type, 0, w); if(!levelsOK(P)) continue;
      const pts = samplePiece(P, true);
      if(grid.hit(pts) || seqHit(pts, true)) continue;
      seq.push({type, pts}); dfs(worldConn(P,1), depth+1, maxD); seq.pop();
    }
  }
  for(let m=0; m<=6 && !best; m++) dfs(w0, 0, m);
  return best;
}
function planCompletion(){
  const starts = [];
  if(validEnd(active)) starts.push(active);
  for(const e of openEnds()) if(!starts.some(s=>s.p===e.p && s.c===e.c)) starts.push(e);
  let best = null;
  for(const st of starts.slice(0,6)){
    const chain = []; let end = st;
    for(let k=0;k<=4;k++){
      const res = searchFrom(end, chain.slice(), best ? best.cost : 1e9);
      if(res && (!best || res.cost < best.cost)) best = res;
      const P = pieceMap.get(end.p);
      if(!P || P.locked || !REBUILDABLE.has(P.type) || defOf(P).conns.length !== 2) break;
      const L = P.links[1-end.c]; if(!L) break;
      chain.push(P); end = {p:L.p, c:L.c};
    }
  }
  return best;
}
function magicConnect(){
  if(hooks.magic && !hooks.magic()){ play('boop'); return false; }
  const plan = planCompletion();
  if(!plan){ play('boop'); const tr = $('tray'); tr.classList.remove('nope'); void tr.offsetWidth; tr.classList.add('nope'); return false; }
  const removed = plan.removed.map(P=>({type:P.type, x:P.x, z:P.z, a:P.a, state:P.state, f:P.f, lv:P.lv||0}));
  for(const P of plan.removed){ history = history.filter(h=>h.id!==P.id); removePiece(P, true); }
  active = plan.start; const ids = [];
  for(const type of plan.seq){ addPiece(type, 0, true, true); history.pop(); ids.push(nextId-1); }
  if(plan.flex){ const F = plan.flex; F.id = nextId++; F._pts = null; pieces.push(F); pieceMap.set(F.id, F); relink(); buildPieceMesh(F); ids.push(F.id); }
  history.push({magic:true, ids, removed, end:plan.start});
  active = openEnds()[0] ? nearestOpen(w0of(plan.start).x, w0of(plan.start).z) : null;
  rebuildMarkers(); save();
  ids.forEach((id,i)=>{ const m = pieceMap.get(id).mesh; m.position.y = m.userData.baseY + 3; dropIn(m, 3, .3 + i*.09); });
  play('chime'); toast('🪄'); setTimeout(()=>confetti(40), 300);
  return true;
}
const w0of = e => { const P = pieceMap.get(e.p); return P ? worldConn(P, e.c) : {x:0, z:0}; };
function removePiece(P, silent){
  if(hooks.removed) hooks.removed(P);
  if(P.mesh){ trackGroup.remove(P.mesh); disposeTree(P.mesh); }
  pieces = pieces.filter(x=>x!==P); pieceMap.delete(P.id);
  pieces.forEach(O=>{ O._pts = null; }); relink();
  if(!silent){ rebuildMarkers(); save(); }
}
function undo(){
  const h = history.pop();
  if(!h){ play('boop'); return; }
  if(h.magic){   // take the magic pieces away and put back whatever it rebuilt
    for(const id of h.ids){ const P = pieceMap.get(id); if(P) removePiece(P, true); }
    for(const d of h.removed){ const P = {type:d.type, x:d.x, z:d.z, a:d.a, state:d.state, lv:d.lv, id:nextId++}; if(d.f) P.f = d.f; pieces.push(P); pieceMap.set(P.id, P); }
    relink(); pieces.forEach(P=>{ if(!P.mesh) buildPieceMesh(P); });
    active = validEnd(h.end) ? h.end : (openEnds()[0] || null);
    rebuildMarkers(); save(); play('pop'); return;
  }
  const P = pieceMap.get(h.id); if(!P){ undo(); return; }
  removePiece(P, true);
  active = validEnd(h.end) ? h.end : (pieces.length ? nearestOpen(P.x,P.z) : null);
  if(h.auto){ undo(); return; }   // an automatic bendy piece goes away together with the piece that made it
  rebuildMarkers(); save(); play('pop');
}
function turnLast(){
  const h = history[history.length-1], P = h && pieceMap.get(h.id);
  if(P && h.auto){ removePiece(P, true); history.pop(); active = h.end; turnLast(); return; }
  if(!P || h.type === 'flex' || h.magic){ play('boop'); return; }
  const n = DEF[h.type].conns.length;
  removePiece(P, true); history.pop();
  if(h.at){   // a piece standing on its own spins on the spot, 45° at a time
    for(let i=1;i<=8;i++){
      active = h.end;
      if(addPiece(h.type, h.k, i===8, true, {...h.at, out:h.at.out + Q*i})){ history[history.length-1].end = h.end; rebuildMarkers(); save(); play('clack'); return; }
    }
    return;
  }
  for(let i=1;i<=n;i++){
    active = h.end; const k = (h.k + i) % n;
    if(addPiece(h.type, k, i===n, true)){ rebuildMarkers(); save(); play('clack'); return; }
  }
}
function erase(P){
  if(P.locked){ play('boop'); if(P.mesh) tween(.35, t=>{ P.mesh.position.x = P.x + Math.sin(t*30)*.08*(1-t); }); return; }
  history = history.filter(h=>h.id!==P.id);
  const pos = {x:P.x, z:P.z};
  removePiece(P, true);
  if(!validEnd(active)) active = pieces.length ? nearestOpen(pos.x,pos.z) : null;
  rebuildMarkers(); save(); play('pop');
}
function clearAll(){
  for(const P of pieces.slice()) removePiece(P, true);
  pieces = []; pieceMap.clear(); active = null; history = []; nextId = 1;
}
function toggleSwitch(P){
  const n = switchPaths(P).length; P.state = (P.state+1) % n; updateArrow(P); play('click'); save();
  chooserKey = '';
}

// ---------- track meshes ----------
function ribbonGeo(path, off, w, y0, y1, sides){
  const n = Math.max(2, Math.ceil(path.len/.15)), L = [], Rt = [];
  for(let i=0;i<=n;i++){
    const s = sampleLocal(path, path.len*i/n), nx = -Math.sin(s.a), nz = Math.cos(s.a), cx = s.x+nx*off, cz = s.z+nz*off;
    L.push([cx-nx*w/2, cz-nz*w/2, s.y]); Rt.push([cx+nx*w/2, cz+nz*w/2, s.y]);
  }
  const p = [], v = (q,y)=>p.push(q[0],y+q[2],q[1]);
  for(let i=0;i<n;i++){
    v(L[i],y1); v(Rt[i],y1); v(L[i+1],y1); v(Rt[i],y1); v(Rt[i+1],y1); v(L[i+1],y1);
    if(sides){
      v(L[i],y0); v(L[i],y1); v(L[i+1],y0); v(L[i],y1); v(L[i+1],y1); v(L[i+1],y0);
      v(Rt[i],y0); v(Rt[i+1],y0); v(Rt[i],y1); v(Rt[i],y1); v(Rt[i+1],y0); v(Rt[i+1],y1);
    }
  }
  if(sides) for(const i of [0,n]){ v(L[i],y0); v(Rt[i],y0); v(L[i],y1); v(Rt[i],y0); v(Rt[i],y1); v(L[i],y1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p,3)); g.computeVertexNormals(); return g;
}
const woodM = new THREE.MeshStandardMaterial({color:'#e9c08a', roughness:.75, side:THREE.DoubleSide});
const woodM2 = new THREE.MeshStandardMaterial({color:'#e4b97f', roughness:.75, side:THREE.DoubleSide});
const grooveM = new THREE.MeshStandardMaterial({color:'#8b5a2b', roughness:.9});
const arrowM = new THREE.MeshBasicMaterial({color:'#ffc21a', side:THREE.DoubleSide});
const ghostM = new THREE.MeshBasicMaterial({color:'#ff3b3b', transparent:true, opacity:.6, depthWrite:false});
const arrowGeo = shared((()=>{ const s = new THREE.Shape(); s.moveTo(.5,0); s.lineTo(0,.36); s.lineTo(0,.14); s.lineTo(-.42,.14); s.lineTo(-.42,-.14); s.lineTo(0,-.14); s.lineTo(0,-.36); s.lineTo(.5,0); const g = new THREE.ShapeGeometry(s); g.rotateX(-PI/2); return g; })());

function trackMesh(paths, g){
  paths.forEach((path,i)=>{
    const wm = new THREE.Mesh(ribbonGeo(path,0,TW,0,TH+i*.002,true), i ? woodM2 : woodM); wm.receiveShadow = true; g.add(wm);
    for(const o of [-.24,.24]) g.add(new THREE.Mesh(ribbonGeo(path,o,.09,0,TH+.008,false), grooveM));
  });
}
// raised track: a thicker deck, red side rails, and stacked wooden blocks down to the ground
const deckM = new THREE.MeshStandardMaterial({color:'#c98f55', roughness:.8, side:THREE.DoubleSide});
const railM = new THREE.MeshStandardMaterial({color:'#e63946', roughness:.5});
const blockMs = ['#f4c542','#2a9df4','#e63946','#2ecc71'].map(c=>new THREE.MeshStandardMaterial({color:c, roughness:.6}));
const blockGeo = shared(new THREE.BoxGeometry(.5,1,.5));
function elevatedMesh(P, g){
  const D = defOf(P), raised = (P.lv||0) > 0 || D.ramp;
  if(!raised) return;
  for(const path of D.paths.filter(p=>p.len>.01)){
    g.add(new THREE.Mesh(ribbonGeo(path,0,TW+.12,-.24,0,true), deckM));
    for(const o of [-.6,.6]){ const r = new THREE.Mesh(ribbonGeo(path,o,.07,-.05,.3,true), railM); r.castShadow = true; g.add(r); }
  }
  P.pillarG = new THREE.Group(); g.add(P.pillarG);
  buildPillars(P);
}
function buildPillars(P){
  const pg = P.pillarG; while(pg.children.length) pg.remove(pg.children[0]);
  const base = -(P.lv||0)*LV, spots = standingPillars(P);
  P._pkey = spots.map(sp=>sp.x.toFixed(2)+','+sp.z.toFixed(2)).join('|');
  for(const sp of spots){
    const top = sp.y - .24, n = Math.max(1, Math.round(top/.42)), hh = top/n;
    for(let i=0;i<n;i++){
      const b = new THREE.Mesh(blockGeo, blockMs[i % blockMs.length]); b.scale.set(1, hh-.02, 1);
      b.position.set(sp.x, base + hh*(i+.5), sp.z); b.rotation.y = i%2 ? .12 : -.08; b.castShadow = true; b.receiveShadow = true;
      b.userData.pick = {kind:'piece', id:P.id}; pg.add(b);
    }
  }
}
function dropIn(m, h, dur){ const b = m.userData.baseY || 0; m.position.y = b + h; tween(dur, t=>{ m.position.y = b + (1-t)*(1-t)*h; }); }
function B(g,w,h,d,m,x,y,z){ const o = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), m); o.position.set(x,y,z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; }
function CX(g,r,len,m,x,y,z,seg=18){ const o = new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,seg), m); o.rotation.z = PI/2; o.position.set(x,y,z); o.castShadow = true; g.add(o); return o; }
function CY(g,r1,r2,h,m,x,y,z,seg=16){ const o = new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,seg), m); o.position.set(x,y,z); o.castShadow = true; g.add(o); return o; }
function SP(g,r,m,x,y,z,sx=1,sy=1,sz=1){ const o = new THREE.Mesh(new THREE.SphereGeometry(r,14,10), m); o.position.set(x,y,z); o.scale.set(sx,sy,sz); o.castShadow = true; g.add(o); return o; }

function person(){
  const g = new THREE.Group();
  CY(g,.09,.12,.32,mat(pick(['#e63946','#2a9df4','#2ecc71','#ff8c2b','#7b5cff','#ff6fb5'])),0,.16,0,12);
  SP(g,.09,mat(pick(['#f2c9a0','#d9a066','#8d5524'])),0,.4,0);
  return g;
}
function addPeople(P){
  P.people = [];
  for(const x of [.5,1,1.5]){ const f = person(); f.position.set(x,.32,-.95); P.mesh.add(f); P.people.push(f); }
}
function decoMesh(P, g){
  const d = defOf(P).deco;
  if(d === 'station' && P.place && hooks.placeMesh){ hooks.placeMesh(P, g); }
  else if(d === 'station'){
    B(g,2,.32,.8,mat('#cfd8dc'),1,.16,-.95);
    B(g,2,.04,.12,mat('#ffc21a'),1,.33,-.6);
    for(const x of [.3,1.7]) CY(g,.05,.05,1.1,mat('#8d6e63'),x,.87,-1.15,8);
    B(g,2.1,.08,1,mat('#e63946'),1,1.45,-1.05);
    B(g,.7,.3,.06,mat('#2c3e50'),1,1.15,-1.5);
    addPeople(P);
  } else if(d === 'tunnel'){
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(.84,.84,2,22,1,true,0,PI), mat('#8a8f98',{side:THREE.DoubleSide,roughness:.9}));
    arch.geometry.rotateZ(PI/2); arch.position.set(1,0,0); arch.castShadow = true; g.add(arch);
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1.3,20,12,0,2*PI,0,PI/2), mat('#5fae4a',{roughness:1}));
    hill.scale.set(.82,.95,1.05); hill.position.set(1,0,0); hill.castShadow = true; g.add(hill);
    for(const x of [0,2]){ const ring = new THREE.Mesh(new THREE.TorusGeometry(.86,.09,8,22,PI), mat('#6b6f78')); ring.rotation.y = PI/2; ring.position.set(x,0,0); g.add(ring); }
    for(const [x,z] of [[.7,-.6],[1.3,.5]]){ CY(g,.04,.05,.2,mat('#7a5230'),x,1.15,z,6); const c=new THREE.Mesh(new THREE.ConeGeometry(.22,.5,8),mat('#2f8f3a')); c.position.set(x,1.45,z); c.castShadow=true; g.add(c); }
  } else if(d === 'bridge'){
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1.5,8), mat('#4fb3ff',{roughness:.15,metalness:.1}));
    water.rotation.x = -PI/2; water.position.set(1,.012,0); g.add(water);
    for(const z of [-.6,.6]){
      B(g,2,.06,.06,mat('#a0522d'),1,.5,z);
      for(const x of [.15,1,1.85]) B(g,.07,.36,.07,mat('#a0522d'),x,.32,z);
    }
  } else if(d === 'buffer'){
    B(g,.16,.32,.9,mat('#e63946'),.64,.3,0);
    for(const z of [-.25,.25]) CX(g,.08,.12,mat('#2b2d35'),.52,.32,z,12);
  }
}
function updateArrow(P){
  if(!P.arrow) return;
  const cands = switchPaths(P), path = cands[P.state % cands.length];
  const l = sampleLocal(path, Math.min(1.35, path.len*.65));
  P.arrow.position.set(l.x, TH+.32, l.z); P.arrow.rotation.y = -l.a; P.arrow.userData.y0 = TH+.32;
}
function buildPieceMesh(P){
  if(P.mesh){ trackGroup.remove(P.mesh); disposeTree(P.mesh); }
  const g = new THREE.Group();
  trackMesh(defOf(P).paths.filter(p=>p.len>.01), g);
  P.mesh = g; P.people = null;
  decoMesh(P, g); elevatedMesh(P, g);
  if(isSwitch(P)){ P.arrow = new THREE.Mesh(arrowGeo, arrowM); g.add(P.arrow); updateArrow(P); }
  g.userData.baseY = (P.lv||0)*LV;
  g.position.set(P.x, g.userData.baseY, P.z); g.rotation.y = -P.a;
  g.traverse(o=>{ o.userData.pick = {kind:'piece', id:P.id}; });
  trackGroup.add(g);
}
function ghost(P){
  const g = new THREE.Group();
  for(const path of defOf(P).paths) g.add(new THREE.Mesh(ribbonGeo(path,0,TW,0,TH+.06,false), ghostM));
  g.position.set(P.x,(P.lv||0)*LV,P.z); g.rotation.y = -P.a; scene.add(g);
  tween(.6, t=>{ g.position.x = P.x + Math.sin(t*40)*.1*(1-t); ghostM.opacity = .6*(1-t); }, ()=>{ scene.remove(g); disposeTree(g); });
  const tr = $('tray'); tr.classList.remove('nope'); void tr.offsetWidth; tr.classList.add('nope');
}

// open-end markers
const mkRing = shared(new THREE.CircleGeometry(.42,28)); mkRing.rotateX(-PI/2);
const mkCone = shared(new THREE.ConeGeometry(.2,.42,14)); mkCone.rotateZ(-PI/2);
const mkM = { ringA:new THREE.MeshBasicMaterial({color:'#ffc21a',transparent:true,opacity:.92,depthWrite:false}),
  ring:new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.55,depthWrite:false}),
  coneA:new THREE.MeshBasicMaterial({color:'#ff7a1a'}), cone:new THREE.MeshBasicMaterial({color:'#7f8a93'}) };
function marker(w, isActive, end){
  const g = new THREE.Group();
  const r = new THREE.Mesh(mkRing, isActive ? mkM.ringA : mkM.ring); r.position.y = TH+.03; g.add(r);
  const c = new THREE.Mesh(mkCone, isActive ? mkM.coneA : mkM.cone); c.position.set(.05,TH+.26,0); g.add(c);
  g.position.set(w.x+Math.cos(w.out)*.6, w.y||0, w.z+Math.sin(w.out)*.6); g.rotation.y = -w.out;
  g.userData.active = isActive;
  g.traverse(o=>{ o.userData.pick = {kind:'marker', end}; });
  return g;
}
function rebuildMarkers(){
  while(markerGroup.children.length) markerGroup.remove(markerGroup.children[0]);
  if(!pieces.length){ markerGroup.add(marker({x:-.6,z:0,out:0}, true, null)); return; }
  if(!validEnd(active)) active = openEnds()[0] || null;
  for(const e of openEnds()){
    const isA = active && active.p===e.p && active.c===e.c;
    markerGroup.add(marker(worldConn(pieceMap.get(e.p), e.c), isA, e));
  }
  if(hooks.changed) hooks.changed();
}

// ---------- ready-made tracks ----------
const R4 = Array(4).fill({t:'curveR'}), R2 = R4.slice(0,2), ST = n => Array(n).fill({t:'straight'});
const TEMPLATES = {
  loop: [{t:'straight'},{t:'straight'},...R4,{t:'straight'},{t:'straight'},...R4],
  siding: [{t:'switchL'},{t:'straight'},...R4,{t:'straight'},{t:'straight'},...R4,
           {at:[0,2]},{t:'curveR'},{t:'station'},{t:'straight'},{t:'buffer'}],
  bigy: [{t:'buffer',k:0},{at:[0,0]},{t:'straight'},{t:'straight'},{t:'Y'},{t:'curveR'},{t:'station'},{t:'straight'},{t:'buffer'},
         {at:[3,2]},{t:'curveL'},{t:'tunnel'},{t:'bridge'},{t:'straight'},{t:'buffer'}],
  // a spiral that goes round twice and passes under its own bridge
  hill: [{t:'station'},{t:'straight'},{t:'straight'},...R2,...ST(4),...R2,...ST(7),...R2,{t:'straight'},{t:'short'},...R2,
         {t:'rampUp'},{t:'straight'},{t:'rampDown'},...R2,...R2,{t:'straight'},...R2,{t:'straight'},{t:'straight'},{t:'short'},...R2],
  empty: [],
};
function runTemplate(name){
  clearAll(); const ids = [];
  for(const s of TEMPLATES[name]){
    if(s.at){ active = {p:ids[s.at[0]], c:s.at[1]}; continue; }
    addPiece(s.t, s.k||0, true, true); ids.push(nextId-1);
  }
  history = []; active = openEnds()[0] || null;
  rebuildMarkers(); save(); fit();
}

// ---------- train cars (built from boxes and cylinders, RC Rampage style) ----------
const DK = () => mat('#2b2d35',{roughness:.6}), GLASS = () => mat('#9fd8ff',{roughness:.15,metalness:.3});
const GOLD = () => mat('#f4c542',{roughness:.3,metalness:.6}), MAG = () => mat('#d62828');
function G(len){ const g = new THREE.Group(); g.userData = {wheels:[], len}; return g; }
function wheelSet(g,x,r,m){
  for(const z of [-.29,.29]){
    const w = new THREE.Group(); w.position.set(x,TH+r,z);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r,r,.07,18), m); t.rotation.x = PI/2; t.castShadow = true; w.add(t);
    const sp = new THREE.Mesh(new THREE.BoxGeometry(r*1.7,.05,.08), GOLD()); w.add(sp);
    g.add(w); g.userData.wheels.push({w,r});
  }
}
function base(g,len){
  B(g,len-.1,.08,.5,DK(),0,TH+.22,0);
  CX(g,.055,.08,MAG(),len/2,TH+.26,0,10); CX(g,.055,.08,MAG(),-len/2,TH+.26,0,10);
}
const BUILD = {
  steam(c){ const g=G(1.5), m=mat(c), y=TH; base(g,1.5);
    CX(g,.24,.92,m,.2,y+.56,0); CX(g,.26,.07,DK(),.67,y+.56,0);
    for(const x of [-.05,.4]) CX(g,.255,.04,GOLD(),x,y+.56,0);
    B(g,.52,.62,.62,m,-.46,y+.6,0); B(g,.66,.07,.72,DK(),-.46,y+.95,0); B(g,.26,.2,.64,GLASS(),-.4,y+.72,0);
    CY(g,.075,.1,.3,DK(),.5,y+.9,0); CY(g,.14,.09,.08,DK(),.5,y+1.07,0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.12,14,10,0,2*PI,0,PI/2), GOLD()); dome.position.set(.12,y+.78,0); g.add(dome);
    const cc = B(g,.14,.16,.5,MAG(),.75,y+.14,0); cc.rotation.z = .7;
    CX(g,.07,.08,GOLD(),.71,y+.84,0);
    wheelSet(g,-.4,.18,MAG()); wheelSet(g,.02,.18,MAG()); wheelSet(g,.45,.11,DK());
    for(const z of [-.34,.34]) B(g,.5,.03,.02,mat('#c0c0c0',{metalness:.7,roughness:.3}),-.19,y+.18,z);
    const ch = new THREE.Object3D(); ch.position.set(.5,y+1.15,0); g.add(ch); g.userData.chimney = ch; g.userData.horn = 'whistle';
    return g; },
  diesel(c){ const g=G(1.6), m=mat(c), y=TH; base(g,1.6);
    B(g,1.0,.44,.5,m,-.22,y+.5,0); B(g,.42,.64,.62,m,.52,y+.6,0); B(g,.46,.06,.68,DK(),.52,y+.95,0);
    B(g,.06,.22,.5,GLASS(),.735,y+.72,0); B(g,.3,.2,.635,GLASS(),.5,y+.72,0);
    B(g,1.52,.07,.64,mat('#ffc21a'),0,y+.34,0);
    for(const x of [-.6,-.36,.32,.56]) wheelSet(g,x,.11,DK());
    CY(g,.03,.05,.12,GOLD(),.42,y+1.03,.12,8); CY(g,.03,.05,.12,GOLD(),.42,y+1.03,-.12,8);
    for(const z of [-.18,.18]) CX(g,.05,.04,mat('#fff6b0',{emissive:'#fff6b0',emissiveIntensity:.6}),.75,y+.45,z,10);
    g.userData.horn = 'horn'; return g; },
  bullet(c){ const g=G(1.8), m=mat(c), w=mat('#f5f7fb',{roughness:.3}), y=TH; base(g,1.8);
    B(g,1.25,.52,.6,w,-.27,y+.56,0);
    SP(g,.3,w,.34,y+.53,0,1.9,.87,1);
    B(g,1.25,.1,.62,m,-.27,y+.42,0); B(g,1.1,.14,.62,DK(),-.3,y+.67,0);
    SP(g,.18,DK(),.52,y+.66,0,1.4,.55,1.25);
    B(g,.04,.2,.04,DK(),-.45,y+.92,0); B(g,.4,.03,.3,DK(),-.45,y+1.02,0);
    for(const x of [-.66,-.44,.2,.42]) wheelSet(g,x,.11,DK());
    g.userData.horn = 'ehorn'; return g; },
  coach(c){ const g=G(1.3), m=mat(c), y=TH; base(g,1.3);
    B(g,1.2,.5,.58,m,0,y+.53,0); for(const x of [-.4,-.13,.14,.41]) B(g,.18,.17,.595,GLASS(),x,y+.62,0);
    B(g,1.26,.08,.64,mat('#e8e8e8'),0,y+.82,0); B(g,1.21,.05,.59,mat('#ffffff'),0,y+.42,0);
    wheelSet(g,-.37,.12,DK()); wheelSet(g,.37,.12,DK()); return g; },
  box(c){ const g=G(1.2), m=mat(c), y=TH; base(g,1.2);
    B(g,1.12,.6,.6,m,0,y+.58,0); B(g,.36,.46,.62,mat(shade(c,-.3)),0,y+.56,0); B(g,1.18,.06,.66,DK(),0,y+.91,0);
    wheelSet(g,-.33,.12,DK()); wheelSet(g,.33,.12,DK()); return g; },
  tank(c){ const g=G(1.2), m=mat(c), y=TH; base(g,1.2);
    B(g,1.12,.06,.56,DK(),0,y+.3,0); CX(g,.27,1.0,m,0,y+.6,0,20);
    for(const x of [-.5,.5]) SP(g,.27,m,x,y+.6,0,.25,1,1);
    CY(g,.08,.1,.14,m,0,y+.92,0); wheelSet(g,-.33,.12,DK()); wheelSet(g,.33,.12,DK()); return g; },
  logs(c){ const g=G(1.2), m=mat(c), y=TH; base(g,1.2);
    B(g,1.12,.07,.58,m,0,y+.3,0);
    g.userData.cargo = [];
    for(const [z,yy] of [[-.15,.43],[.15,.43],[0,.62]]){ g.userData.cargo.push(CX(g,.12,1.0,mat('#8b5a2b'),0,y+yy,z,12), CX(g,.095,1.03,mat('#e2b07a'),0,y+yy,z,12)); }
    for(const x of [-.5,.5]) for(const z of [-.3,.3]) CY(g,.025,.025,.5,DK(),x,y+.55,z,6);
    wheelSet(g,-.33,.12,DK()); wheelSet(g,.33,.12,DK()); return g; },
  coal(c){ const g=G(1.1), m=mat(c), y=TH; base(g,1.1);
    B(g,1.0,.08,.56,DK(),0,y+.3,0);
    for(const z of [-.28,.28]) B(g,1.0,.34,.04,m,0,y+.5,z); for(const x of [-.5,.5]) B(g,.04,.34,.56,m,x,y+.5,0);
    const lump = new THREE.DodecahedronGeometry(.11); g.userData.cargo = [];
    for(const [x,z] of [[-.3,-.1],[-.1,.12],[.1,-.12],[.3,.1],[0,0],[-.32,.15],[.32,-.15]]){ const o=new THREE.Mesh(lump,mat('#1d1d22')); o.position.set(x,y+.62,z); g.add(o); g.userData.cargo.push(o); }
    wheelSet(g,-.3,.12,DK()); wheelSet(g,.3,.12,DK()); return g; },
  animals(c){ const g=G(1.2), m=mat(c), y=TH; base(g,1.2);
    B(g,1.12,.06,.56,m,0,y+.3,0);
    for(const yy of [.42,.56,.7]){ for(const z of [-.28,.28]) B(g,1.12,.07,.03,m,0,y+yy,z); for(const x of [-.55,.55]) B(g,.03,.07,.56,m,x,y+yy,0); }
    g.userData.cargo = [];
    for(const x of [-.28,.28]){ g.userData.cargo.push(SP(g,.16,mat('#ffffff',{roughness:1}),x,y+.5,0,1.35,1,1), SP(g,.08,DK(),x+.24,y+.58,0)); }
    wheelSet(g,-.33,.12,DK()); wheelSet(g,.33,.12,DK()); return g; },
  carrier(c){ const g=G(1.3), m=mat(c), y=TH; base(g,1.3);
    B(g,1.22,.06,.56,m,0,y+.3,0);
    for(const [x,col] of [[-.3,'#e63946'],[.32,'#2a9df4']]){ B(g,.44,.13,.3,mat(col),x,y+.42,0); B(g,.22,.1,.26,GLASS(),x-.02,y+.53,0); }
    wheelSet(g,-.37,.12,DK()); wheelSet(g,.37,.12,DK()); return g; },
  container(c){ const g=G(1.3), m=mat(c), y=TH; base(g,1.3);
    B(g,1.22,.06,.56,DK(),0,y+.3,0); B(g,1.16,.5,.56,m,0,y+.6,0);
    for(let x=-.45;x<=.46;x+=.15) B(g,.03,.5,.58,mat(shade(c,-.25)),x,y+.6,0);
    wheelSet(g,-.37,.12,DK()); wheelSet(g,.37,.12,DK()); return g; },
  caboose(c){ const g=G(1.05), m=mat(c), y=TH; base(g,1.05);
    B(g,.9,.5,.58,m,0,y+.53,0); B(g,.96,.05,.64,DK(),0,y+.8,0);
    B(g,.4,.2,.42,m,-.08,y+.92,0); B(g,.46,.04,.48,DK(),-.08,y+1.04,0); B(g,.3,.1,.43,GLASS(),-.08,y+.93,0);
    for(const x of [-.25,.25]) B(g,.16,.15,.59,GLASS(),x,y+.6,0);
    CY(g,.03,.03,.2,DK(),.25,y+.92,0,6);
    wheelSet(g,-.28,.12,DK()); wheelSet(g,.28,.12,DK()); return g; },
};
const CARDEF = {
  steam:{loco:true,len:1.5,color:'#e63946',name:'Steam'}, diesel:{loco:true,len:1.6,color:'#ff8c2b',name:'Diesel'},
  bullet:{loco:true,len:1.8,color:'#2a9df4',name:'Bullet'},
  coach:{len:1.3,color:'#2a9df4',name:'Coach'}, box:{len:1.2,color:'#a0522d',name:'Box car'}, tank:{len:1.2,color:'#9aa5b1',name:'Tanker'},
  logs:{len:1.2,color:'#6b8e23',name:'Logs'}, coal:{len:1.1,color:'#5a5f6b',name:'Coal'}, animals:{len:1.2,color:'#e9a23b',name:'Sheep'},
  carrier:{len:1.3,color:'#7f8c8d',name:'Car carrier'}, container:{len:1.3,color:'#16a085',name:'Container'}, caboose:{len:1.05,color:'#c0392b',name:'Caboose'},
};
const MAX_CARS = 7;
function buildCar(type, color){ const g = BUILD[type](color || CARDEF[type].color); g.userData.len = CARDEF[type].len; return g; }
let trainCfg = (Array.isArray(saved.train) ? saved.train : []).filter(c=>c && CARDEF[c.type]);
if(!trainCfg.length || !CARDEF[trainCfg[0].type].loco) trainCfg = [{type:'steam',color:'#e63946'},{type:'coach',color:'#2a9df4'},{type:'animals',color:'#e9a23b'},{type:'caboose',color:'#c0392b'}];
const trainLength = cfg => cfg.reduce((s,c)=>s+CARDEF[c.type].len,0) + GAP*(cfg.length-1);

// ---------- camera rig ----------
const rig = {tx:0, tz:0, dist:22, pitch:1.05};
function applyRig(){
  const h = rig.dist*Math.sin(rig.pitch), g = rig.dist*Math.cos(rig.pitch);
  cam.position.set(rig.tx, h, rig.tz + g); cam.lookAt(rig.tx, 0, rig.tz);
}
function allPoints(){ return pieces.flatMap(P=>samplePiece(P,false)); }
function fit(){
  const pts = allPoints();
  if(!pts.length){ rig.tx = 0; rig.tz = 0; rig.dist = 16; return; }
  let a=1e9,b=-1e9,c=1e9,d=-1e9; for(const p of pts){ a=Math.min(a,p.x); b=Math.max(b,p.x); c=Math.min(c,p.z); d=Math.max(d,p.z); }
  const w = b-a+3, h = d-c+3, t = Math.tan(cam.fov*PI/360);
  rig.tx = (a+b)/2; rig.tz = (c+d)/2 + h*.06;
  rig.dist = clamp(Math.max(w/(2*t*cam.aspect), h/(2*t)*1.1)*1.15 + 2, 8, 90);
}
function panBy(dx,dy){
  const wpp = 2*rig.dist*Math.tan(cam.fov*PI/360)/innerHeight;
  rig.tx -= dx*wpp; rig.tz -= dy*wpp/Math.sin(rig.pitch);
}
function zoomBy(f){
  if(mode === 'drive' && camMode !== 'top') chaseD = clamp(chaseD*f, 2.5, 12);
  else rig.dist = clamp(rig.dist*f, 6, 90);
}

// ---------- picking & gestures ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pickAt(x,y,groups){
  const r = cv.getBoundingClientRect();
  ndc.set((x-r.left)/r.width*2-1, -((y-r.top)/r.height)*2+1); ray.setFromCamera(ndc, cam);
  for(const h of ray.intersectObjects(groups, true)) if(h.object.userData.pick) return h.object.userData.pick;
  return null;
}
const ptrs = new Map(); let moved = false, downAt = null, pinch0 = null;
const pinchInfo = () => { const [a,b] = [...ptrs.values()]; return {d:Math.max(20,Math.hypot(a.x-b.x,a.y-b.y)), x:(a.x+b.x)/2, y:(a.y+b.y)/2}; };
cv.addEventListener('pointerdown', e=>{
  try{ cv.setPointerCapture(e.pointerId); }catch(_){}
  ptrs.set(e.pointerId, {x:e.clientX, y:e.clientY});
  if(ptrs.size === 1){ moved = false; downAt = {x:e.clientX, y:e.clientY, t:performance.now()}; }
  if(ptrs.size === 2){ moved = true; pinch0 = pinchInfo(); }
});
cv.addEventListener('pointermove', e=>{
  const p = ptrs.get(e.pointerId); if(!p) return;
  const dx = e.clientX-p.x, dy = e.clientY-p.y; p.x = e.clientX; p.y = e.clientY;
  if(ptrs.size === 1){
    if(Math.hypot(e.clientX-downAt.x, e.clientY-downAt.y) > 10) moved = true;
    if(moved && mode === 'build') panBy(dx,dy);
  } else if(ptrs.size === 2 && pinch0){
    const pi = pinchInfo(); zoomBy(pinch0.d/pi.d); if(mode === 'build') panBy(pi.x-pinch0.x, pi.y-pinch0.y); pinch0 = pi;
  }
});
function ptrUp(e){
  if(!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
  if(ptrs.size === 0 && !moved && downAt && performance.now()-downAt.t < 700) onTap(e.clientX, e.clientY);
  if(ptrs.size < 2) pinch0 = null;
}
cv.addEventListener('pointerup', ptrUp);
cv.addEventListener('pointercancel', e=>{ ptrs.delete(e.pointerId); pinch0 = null; });
cv.addEventListener('wheel', e=>{ e.preventDefault(); zoomBy(Math.exp(e.deltaY*.0015)); }, {passive:false});
function onTap(x,y){
  if(mode === 'build'){
    const m = pickAt(x,y,[markerGroup]);
    if(m && m.kind === 'marker'){ if(m.end){ active = m.end; rebuildMarkers(); play('click'); } return; }
    const p = pickAt(x,y,[trackGroup]); if(!p) return;
    const P = pieceMap.get(p.id); if(!P) return;
    if(eraseMode) erase(P); else if(isSwitch(P)) toggleSwitch(P); else pokePiece(P);
  } else if(mode === 'drive'){
    const t = pickAt(x,y,[trainGroup]); if(t){ carSound(t.i || 0); return; }
    const p = pickAt(x,y,[trackGroup]); const P = p && pieceMap.get(p.id);
    if(P && isSwitch(P)) toggleSwitch(P); else if(P) pokePiece(P);
  }
}

// ---------- the train on the track ----------
// The train occupies a chain of path segments (tail first). Moving forward grows the chain at the head
// and trims the tail; moving backward does the opposite. Facing switches use their current setting.
const T = {segs:[], headS:0, total:0, speed:0, throttle:0, len:0, cars:[], blocked:0, brake:false, joints:0};
const MAXS = 10;   // top speed; the lever is gentle near the middle and fast at the ends
const pathOf = seg => defOf(pieceMap.get(seg.p)).paths[seg.i];
function candEnter(P,c){ return defOf(P).paths.map((pa,i)=>pa.a===c?{p:P.id,i,d:1}:pa.b===c?{p:P.id,i,d:-1}:null).filter(Boolean); }
function candExit(P,c){ return defOf(P).paths.map((pa,i)=>pa.b===c?{p:P.id,i,d:1}:pa.a===c?{p:P.id,i,d:-1}:null).filter(Boolean); }
const choose = (P,l) => l.length > 1 ? l[P.state % l.length] : l[0];
function withLen(seg){ if(seg) seg.len = pathOf(seg).len; return seg; }
function nextSeg(seg){
  const P = pieceMap.get(seg.p), path = pathOf(seg), c = seg.d>0 ? path.b : path.a;
  if(c < 0) return null; const L = P.links[c]; if(!L) return null;
  const P2 = pieceMap.get(L.p), l = candEnter(P2, L.c); return l.length ? withLen({...choose(P2,l)}) : null;
}
function prevSeg(seg){
  const P = pieceMap.get(seg.p), path = pathOf(seg), c = seg.d>0 ? path.a : path.b;
  if(c < 0) return null; const L = P.links[c]; if(!L) return null;
  const P2 = pieceMap.get(L.p), l = candExit(P2, L.c); return l.length ? withLen({...choose(P2,l)}) : null;
}
function poseOnSeg(seg,u){
  const P = pieceMap.get(seg.p), path = pathOf(seg);
  const w = lw(P, sampleLocal(path, seg.d>0 ? u : path.len-u)); if(seg.d < 0) w.a += PI; w.pid = seg.p; return w;
}
function poseAt(s){
  s = clamp(s, 0, T.total); let acc = 0;
  for(const seg of T.segs){ if(s <= acc+seg.len) return poseOnSeg(seg, s-acc); acc += seg.len; }
  const l = T.segs[T.segs.length-1]; return poseOnSeg(l, l.len);
}
function extendBack(){
  while(T.headS - T.len < 0){ const p = prevSeg(T.segs[0]); if(!p) return false; T.segs.unshift(p); T.headS += p.len; T.total += p.len; T.joints++; }
  return true;
}
function moveBy(dl){
  let blocked = false;
  if(dl > 0){
    T.headS += dl;
    while(T.headS > T.total){ const n = nextSeg(T.segs[T.segs.length-1]); if(!n){ T.headS = T.total; blocked = true; break; } T.segs.push(n); T.total += n.len; T.joints++; }
    while(T.segs.length > 1 && T.segs[0].len < T.headS - T.len - .5){ const f = T.segs.shift(); T.headS -= f.len; T.total -= f.len; }
  } else if(dl < 0){
    T.headS += dl;
    if(!extendBack()){ T.headS = Math.max(T.headS, T.len); blocked = true; }
    while(T.segs.length > 1 && T.total - T.segs[T.segs.length-1].len > T.headS + .5){ const l = T.segs.pop(); T.total -= l.len; }
  }
  return blocked;
}
function initChain(){
  const start = (hooks.startPiece && hooks.startPiece()) || pieces.find(P=>P.type==='station') || pieces.find(P=>defOf(P).paths[0].len > .9) || pieces[0];
  // face whichever way has more track ahead, so the first push doesn't hit a buffer
  const room = seg => { let d = 0, s = seg; for(let k=0;k<20 && s && d<12;k++){ d += s.len; s = nextSeg(s); } return d; };
  const fwd = withLen({p:start.id, i:0, d:1}), back = withLen({p:start.id, i:0, d:-1});
  const rf = room(fwd), rb = room(back); T.segs = [rb > rf && rf < 12 ? back : fwd]; T.total = T.segs[0].len; T.headS = T.total;
  if(!extendBack()) moveBy(T.len - T.headS + .01);
}
function buildTrainMeshes(){
  while(trainGroup.children.length){ const c = trainGroup.children[0]; trainGroup.remove(c); disposeTree(c); }
  T.cars = trainCfg.map((c,i)=>{ const g = buildCar(c.type, c.color); g.traverse(o=>{ o.userData.pick = {kind:'train', i}; }); trainGroup.add(g); return {g, len:CARDEF[c.type].len, type:c.type}; });
  T.len = trainLength(trainCfg);
}
function placeCars(ds){
  let off = 0;
  for(const car of T.cars){
    const c = T.headS - off - car.len/2, b = car.len/2 - .3;
    const f = poseAt(c+b), r = poseAt(c-b);
    const h = (Math.abs(f.x-r.x) + Math.abs(f.z-r.z) > 1e-4) ? Math.atan2(f.z-r.z, f.x-r.x) : f.a;
    car.g.position.set((f.x+r.x)/2, (f.y+r.y)/2, (f.z+r.z)/2); car.g.rotation.y = -h;
    car.g.rotation.z = Math.atan2(f.y-r.y, Math.max(.05, Math.hypot(f.x-r.x, f.z-r.z)));
    car.heading = h; car.pid = poseAt(c).pid;
    for(const w of car.g.userData.wheels) w.w.rotation.z -= ds / w.r;
    off += car.len + GAP;
  }
}
// every wagon makes its own noise when tapped
const CAR_SOUND = {coach:'yay', animals:'baa', tank:'slosh', logs:'knock', coal:'rumble', carrier:'beep', container:'clunk', box:'clunk', caboose:'bell'};
const LOCO_SOUND = {steam:'whistle', diesel:'horn', bullet:'ehorn'};
function carSound(i){
  const car = T.cars[i]; if(!car) return;
  if(i === 0){ honk(); return; }
  play(CAR_SOUND[car.type] || 'clunk');
  const g = car.g, y0 = g.position.y; tween(.3, t=>{ g.position.y = y0 + Math.sin(PI*t)*.25; });
}
function pokePiece(P){
  if(P.people && P.people.length){ P.wave = 1.2; play('yay', 0, rand(.9,1.3)); if(mode !== 'drive') P.people.forEach(f=>tween(.4, t=>{ f.position.y = .32 + Math.sin(PI*t)*.3; })); }
  else if(P.type === 'tunnel') play('whoosh');
  else if(P.type === 'bridge') play('splash');
  else if(P.type === 'buffer') play('clunk');
}
function honk(){
  const loco = T.cars[0]; play(loco ? loco.g.userData.horn || 'horn' : 'horn');
  if(loco && loco.g.userData.chimney) for(let i=0;i<8;i++) setTimeout(()=>puff(true), i*70);
}

// upcoming facing switch in the direction of travel
function upcomingSwitch(dir){
  if(!T.segs.length) return null;
  let seg, dist;
  if(dir > 0){ seg = T.segs[T.segs.length-1]; dist = T.total - T.headS; }
  else { seg = T.segs[0]; dist = T.headS - T.len; }
  for(let k=0; k<20 && dist < 7 + Math.abs(T.speed)*1.2; k++){
    const P = pieceMap.get(seg.p), path = pathOf(seg);
    const c = dir>0 ? (seg.d>0 ? path.b : path.a) : (seg.d>0 ? path.a : path.b);
    if(c < 0) return null; const L = P.links[c]; if(!L) return null;
    const P2 = pieceMap.get(L.p), l = dir>0 ? candEnter(P2,L.c) : candExit(P2,L.c);
    if(!l.length) return null;
    if(l.length > 1) return {P:P2, cands:l};
    seg = withLen({...l[0]}); dist += seg.len;
  }
  return null;
}
let chooserKey = '';
function updateChooser(){
  const dir = T.speed > .05 ? 1 : T.speed < -.05 ? -1 : (T.throttle < 0 ? -1 : 1);
  const up = upcomingSwitch(dir), el = $('chooser');
  const key = up ? up.P.id + ':' + up.P.state + ':' + dir : '';
  if(key === chooserKey) return; chooserKey = key;
  if(!up){ el.hidden = true; return; }
  el.hidden = false; el.innerHTML = '';
  up.cands.forEach((cd,i)=>{
    const s = withLen({...cd}), a0 = poseOnSeg(s,0).a, a1 = poseOnSeg(s,s.len).a, d = normA(a1-a0);
    const b = document.createElement('button');
    b.textContent = d < -.2 ? '⬅' : d > .2 ? '➡' : '⬆';
    if(i === up.P.state % up.cands.length) b.className = 'on';
    b.addEventListener('pointerdown', e=>{ e.preventDefault(); up.P.state = i; updateArrow(up.P); play('click'); save(); chooserKey = ''; });
    el.appendChild(b);
  });
}

// smoke
const smokeGeo = shared(new THREE.SphereGeometry(.13,8,6));
const smoke = [];
for(let i=0;i<46;i++){ const m = new THREE.Mesh(smokeGeo, new THREE.MeshLambertMaterial({color:'#ffffff',transparent:true,opacity:0,depthWrite:false})); m.visible = false; scene.add(m); smoke.push({m,life:0,max:1,vy:0}); }
let smokeIdx = 0; const tmpV = new THREE.Vector3();
function puff(big){
  const loco = T.cars[0]; if(!loco || !loco.g.userData.chimney) return;
  loco.g.userData.chimney.getWorldPosition(tmpV);
  const s = smoke[smokeIdx++ % smoke.length];
  s.m.position.copy(tmpV); s.m.position.x += rand(-.05,.05); s.m.position.z += rand(-.05,.05);
  s.life = 0; s.max = big ? 1.6 : 1.1; s.vy = big ? rand(1.2,1.8) : rand(.6,.9); s.big = big; s.m.visible = true;
}
function updateSmoke(dt){
  for(const s of smoke){ if(!s.m.visible) continue;
    s.life += dt; if(s.life >= s.max){ s.m.visible = false; continue; }
    const k = s.life/s.max; s.m.position.y += s.vy*dt; const sc = (s.big?1.6:1) * (1 + k*2.4); s.m.scale.set(sc,sc,sc); s.m.material.opacity = .75*(1-k);
  }
}

// stations: people hop on when the train stops there
let paxCount = 0, stopT = 0, boardedHere = false;
const hoppers = [];
function stationStep(dt){
  for(const P of pieces){
    if(!P.people || P.people.length || P.place) continue;
    P.paxCD = (P.paxCD || 0) - dt;
    if(P.paxCD <= 0 && !T.cars.some(c=>c.pid===P.id)) addPeopleBack(P);
  }
  // waiting people wave and call out when the train comes close
  const loco = T.cars[0];
  if(loco) for(const P of pieces){
    if(!P.people || !P.people.length) continue;
    const d = Math.hypot(P.x+Math.cos(P.a)-loco.g.position.x, P.z+Math.sin(P.a)-loco.g.position.z);
    if(d < 6 && !P.greeted){ P.greeted = true; P.wave = 1.6; play('hello', 0, rand(.9,1.2)); setTimeout(()=>play('hello', 0, rand(1.1,1.4)), 260); }
    if(d > 9) P.greeted = false;
    if(P.wave > 0){ P.wave -= dt; P.people.forEach((f,i)=>{ f.position.y = .32 + Math.abs(Math.sin(time*9 + i*1.3))*.18*Math.min(1,P.wave); }); }
  }
  if(Math.abs(T.speed) < .05) stopT += dt; else { stopT = 0; boardedHere = false; }
  if(stopT > .4 && !boardedHere){
    boardedHere = true;
    if(hooks.stopped) hooks.stopped();
    for(const car of T.cars){
      const P = pieceMap.get(car.pid);
      if(!P || !P.people || !P.people.length) continue;
      play('dingdong'); setTimeout(()=>play('cheer'), 450);
      P.people.forEach((f,i)=>{
        scene.attach(f);
        hoppers.push({f, from:f.position.clone(), car, t:-i*.35});
      });
      P.people = []; P.paxCD = 9;
      break;
    }
  }
  for(let i=hoppers.length-1;i>=0;i--){
    const h = hoppers[i]; h.t += dt/.6; if(h.t < 0) continue;
    const t = Math.min(1,h.t), to = h.car.g.position;
    h.f.position.set(h.from.x+(to.x-h.from.x)*t, h.from.y+(to.y+.75-h.from.y)*t + Math.sin(PI*t)*1.1, h.from.z+(to.z-h.from.z)*t);
    if(h.t >= 1){
      scene.remove(h.f); disposeTree(h.f); hoppers.splice(i,1); paxCount++; $('paxN').textContent = paxCount;
      const px = $('pax'); px.classList.remove('bump'); void px.offsetWidth; px.classList.add('bump'); play('hop'); play('coin');
    }
  }
}
function addPeopleBack(P){
  if(!P.mesh) return;
  P.people = [];
  for(const x of [.5,1,1.5]){ const f = person(); f.position.set(x,.32,-.95); f.traverse(o=>{ o.userData.pick = {kind:'piece', id:P.id}; }); P.mesh.add(f); P.people.push(f); }
}

// trees and houses around the track (drive mode)
function seeded(seed){ let s = seed>>>0 || 1; return ()=>{ s ^= s<<13; s ^= s>>>17; s ^= s<<5; return ((s>>>0)%100000)/100000; }; }
const treeGeo = {trunk:shared(new THREE.CylinderGeometry(.08,.11,.5,7)), cone:shared(new THREE.ConeGeometry(.55,1.3,9)), ball:shared(new THREE.SphereGeometry(.6,12,9)),
  house:shared(new THREE.BoxGeometry(1.2,.9,1)), roof:shared(new THREE.ConeGeometry(.95,.6,4)), bush:shared(new THREE.SphereGeometry(.35,10,8))};
function scatterDecor(){
  while(decorGroup.children.length) decorGroup.remove(decorGroup.children[0]);
  const pts = allPoints(); if(!pts.length) return;
  let a=1e9,b=-1e9,c=1e9,d=-1e9; for(const p of pts){ a=Math.min(a,p.x); b=Math.max(b,p.x); c=Math.min(c,p.z); d=Math.max(d,p.z); }
  a -= 8; b += 8; c -= 8; d += 8;
  const rnd = seeded(pieces.length*7919 + Math.round(a*13 + d*17));
  const n = Math.min(110, Math.round((b-a)*(d-c)/7));
  for(let i=0;i<n*3 && decorGroup.children.length<n;i++){
    const x = a + rnd()*(b-a), z = c + rnd()*(d-c);
    if(pts.some(p=>Math.hypot(p.x-x,p.z-z) < 1.9)) continue;
    const g = new THREE.Group(), kind = rnd();
    if(kind < .45){ const t=new THREE.Mesh(treeGeo.trunk,mat('#7a5230')); t.position.y=.25; g.add(t); const k=new THREE.Mesh(treeGeo.cone,mat(rnd()<.5?'#2f8f3a':'#3aa64a')); k.position.y=1.05; g.add(k); }
    else if(kind < .75){ const t=new THREE.Mesh(treeGeo.trunk,mat('#7a5230')); t.position.y=.25; g.add(t); const k=new THREE.Mesh(treeGeo.ball,mat(rnd()<.5?'#4cb050':'#7cc84a')); k.position.y=.95; g.add(k); }
    else if(kind < .88){ const h=new THREE.Mesh(treeGeo.house,mat(pick(['#fff4e0','#ffe0b3','#d6eaff','#ffd6e0']))); h.position.y=.45; g.add(h); const r=new THREE.Mesh(treeGeo.roof,mat(pick(['#e63946','#2a6fdb','#8e5a2b']))); r.position.y=1.2; r.rotation.y=PI/4; r.scale.set(1,1,.82); g.add(r); }
    else { const k=new THREE.Mesh(treeGeo.bush,mat('#5cb85c')); k.position.y=.25; g.add(k); }
    g.position.set(x,0,z); g.rotation.y = rnd()*PI*2; const sc = .8 + rnd()*.5; g.scale.set(sc,sc,sc);
    g.traverse(o=>{ if(o.isMesh){ o.castShadow = true; } });
    decorGroup.add(g);
  }
}

// ---------- drive ----------
let camMode = 'chase', chaseD = 4.6, distAcc = 0, chuffAcc = 0, puffAcc = 0, shake = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tp = new THREE.Vector3(), tl = new THREE.Vector3();
function driveCam(dt, snap){
  const L = T.cars[0]; if(!L) return;
  const p = L.g.position, fx = Math.cos(L.heading), fz = Math.sin(L.heading), k = snap ? 1 : 1 - Math.exp(-dt*(3 + Math.abs(T.speed)*.5));
  if(camMode === 'top'){
    rig.tx += (p.x-rig.tx)*k; rig.tz += (p.z-rig.tz)*k; applyRig();
  } else {
    if(camMode === 'chase'){ tp.set(p.x-fx*chaseD*.75, p.y+chaseD*1.05+1.2, p.z-fz*chaseD*.75); tl.set(p.x+fx*2.2, p.y+.4, p.z+fz*2.2); }
    else { tp.set(p.x-fx*.2, p.y+TH+1.25, p.z-fz*.2); tl.set(p.x+fx*6, p.y+.6, p.z+fz*6); }
    const kk = camMode === 'cab' ? (snap ? 1 : 1 - Math.exp(-dt*10)) : k;
    camPos.lerp(tp, kk); camLook.lerp(tl, kk);
    if(snap){ camPos.copy(tp); camLook.copy(tl); }
    cam.position.copy(camPos);
    if(shake > 0){ cam.position.x += rand(-1,1)*shake*.15; cam.position.y += rand(-1,1)*shake*.15; }
    cam.lookAt(camLook);
  }
  sunAt(p.x, p.z);
}
const leverSpeed = t => Math.sign(t) * Math.pow(Math.abs(t), 1.6) * MAXS;
let birdT = 4, lastLocoPid = null;
function driveStep(dt){
  let tgt = leverSpeed(T.throttle);
  if(T.blocked && Math.sign(tgt) !== T.blocked) T.blocked = 0;
  if(T.blocked) tgt = 0;
  const slowing = Math.abs(tgt) < Math.abs(T.speed) || (Math.sign(tgt) !== Math.sign(T.speed) && Math.abs(T.speed) > .01);
  const rate = slowing ? (T.brake ? 9 : 3.2) : 1.6 + Math.abs(T.speed)*.25;
  T.speed += clamp(tgt - T.speed, -rate*dt, rate*dt);
  if(Math.abs(T.speed) < .002 && tgt === 0){ T.speed = 0; T.brake = false; }
  const ds = T.speed*dt;
  if(ds !== 0 && moveBy(ds)){
    if(Math.abs(T.speed) > .25){ play('bump'); shake = Math.min(.9, .3 + Math.abs(T.speed)*.06); }
    T.blocked = Math.sign(T.speed); T.speed = 0;
  }
  placeCars(ds);
  shake = Math.max(0, shake - dt);
  const v = Math.abs(T.speed)/MAXS;
  if(T.joints){ T.joints = 0; const P = pieceMap.get(T.cars[0] && T.cars[0].pid); play('joint', v, !!(P && ((P.lv||0) > 0 || P.type === 'bridge' || defOf(P).ramp))); }
  engine.update(v, Math.abs(tgt) > Math.abs(T.speed) + .3);
  const loco = T.cars[0];
  if(loco && loco.pid !== lastLocoPid){
    const P = pieceMap.get(loco.pid);
    if(P && P.type === 'tunnel' && Math.abs(T.speed) > .3) play('whoosh');
    lastLocoPid = loco.pid;
  }
  if((birdT -= dt) <= 0){ birdT = rand(3,8); play('tweet'); }
  if(loco && loco.g.userData.chimney){
    chuffAcc += Math.abs(ds); if(chuffAcc > .55){ chuffAcc = 0; play('chuff', v); puff(false); }
    puffAcc += dt; if(v < .02 && puffAcc > .9){ puffAcc = 0; puff(false); }
  }
  updateSmoke(dt);
  stationStep(dt);
  updateChooser();
  if(hooks.driveTick) hooks.driveTick(dt);
  driveCam(dt, false);
}

// throttle lever
const lever = $('lever'), knob = $('knob');
let leverId = null;
function updateLever(){
  const half = (lever.clientHeight - 100)/2;
  knob.style.transform = `translateY(${-T.throttle*half}px)`;
  const a = Math.abs(T.throttle), n = a > .8 ? 3 : a > .45 ? 2 : 1;
  knob.textContent = T.throttle > 0 ? '▶'.repeat(n) : T.throttle < 0 ? '◀'.repeat(n) : '0';
  knob.style.background = a > .8 ? '#ff5a3c' : a > .45 ? '#ff9f1a' : '';
  lever.classList.toggle('fwd', T.throttle > 0); lever.classList.toggle('rev', T.throttle < 0);
}
function leverFromY(y){
  const r = lever.getBoundingClientRect(), half = (r.height - 100)/2;
  let t = clamp((r.top + r.height/2 - y)/half, -1, 1); if(Math.abs(t) < .14) t = 0;
  const notch = x => Math.sign(x) * (Math.abs(x) > .8 ? 3 : Math.abs(x) > .45 ? 2 : Math.abs(x) > 0 ? 1 : 0);
  if(notch(t) !== notch(T.throttle)) play('click');
  T.throttle = t; T.brake = false; updateLever();
}
lever.addEventListener('pointerdown', e=>{ e.preventDefault(); leverId = e.pointerId; try{ lever.setPointerCapture(e.pointerId); }catch(_){} leverFromY(e.clientY); });
lever.addEventListener('pointermove', e=>{ if(e.pointerId === leverId) leverFromY(e.clientY); });
lever.addEventListener('pointerup', e=>{ if(e.pointerId === leverId) leverId = null; });
lever.addEventListener('pointercancel', ()=>{ leverId = null; });
function tap(el, fn){ el.addEventListener('pointerdown', e=>{ e.preventDefault(); fn(e); }); }
tap($('bStop'), ()=>{ T.throttle = 0; T.brake = true; updateLever(); play(Math.abs(T.speed) > 1 ? 'squeal' : 'boop'); });
tap($('bHorn'), ()=>honk());
tap($('bCam'), ()=>{ camMode = camMode === 'chase' ? 'cab' : camMode === 'cab' ? 'top' : 'chase'; if(camMode === 'top'){ rig.dist = 16; } play('click'); driveCam(0, true); });

// ---------- build HUD ----------
function pieceSVG(type){
  const sc = 30, segs = DEF[type].paths.map(p=>{ const a=[]; for(let i=0;i<=24;i++) a.push(sampleLocal(p,p.len*i/24)); return a; });
  const all = segs.flat(); let a=1e9,b=-1e9,c=1e9,d=-1e9; for(const s of all){ a=Math.min(a,s.x); b=Math.max(b,s.x); c=Math.min(c,s.z); d=Math.max(d,s.z); }
  const ox = 50-(a+b)/2*sc, oz = 50-(c+d)/2*sc;
  const pt = (x,z) => `${(ox+x*sc).toFixed(1)},${(oz+z*sc).toFixed(1)}`;
  const poly = (s,off) => s.map(q=>pt(q.x-Math.sin(q.a)*off, q.z+Math.cos(q.a)*off)).join(' ');
  let out = '';
  segs.forEach(s=>{ out += `<polyline points="${poly(s,0)}" fill="none" stroke="#9b6a35" stroke-width="${TW*sc+5}"/>`; });
  segs.forEach(s=>{ out += `<polyline points="${poly(s,0)}" fill="none" stroke="#e9c08a" stroke-width="${TW*sc}"/>`; });
  segs.forEach(s=>{ for(const o of [-.24,.24]) out += `<polyline points="${poly(s,o)}" fill="none" stroke="#8b5a2b" stroke-width="${(.1*sc).toFixed(1)}"/>`; });
  if(type === 'buffer') out += `<rect x="${(ox+.58*sc).toFixed(1)}" y="${(oz-.45*sc).toFixed(1)}" width="${.18*sc}" height="${.9*sc}" rx="2" fill="#e63946"/>`;
  return `<svg viewBox="0 0 100 100">${out}</svg>`;
}
TRAY.forEach(([type,emo])=>{
  const b = document.createElement('button'); b.className = 'pbtn'; b.setAttribute('aria-label', type);
  b.innerHTML = pieceSVG(type) + (emo ? `<em>${emo}</em>` : '');
  b.addEventListener('pointerdown', e=>{ e.preventDefault(); dragStart(b, type, e); });
  b.addEventListener('pointermove', e=>dragMove(e));
  b.addEventListener('pointerup', e=>dragEnd(e));
  b.addEventListener('pointercancel', e=>dragEnd(e, true));
  $('tray').appendChild(b);
});
function tapPiece(b, type){
  if(eraseMode) setErase(false);
  if(pieces.length && !validEnd(active)){ play('boop'); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; }
  addPiece(type);
}

// ---------- drag a piece from the tray ----------
// A tap still adds the piece to the yellow end. Dragging shows the piece under the finger; near an open
// end it snaps on (green = fits, red = doesn't), and dropped on empty ground it starts a new bit of track.
let drag = null;
const dragEl = document.createElement('div'); dragEl.id = 'dragPiece'; dragEl.hidden = true; document.body.appendChild(dragEl);
const okM = new THREE.MeshBasicMaterial({color:'#3ddc84', transparent:true, opacity:.55, depthWrite:false});
const badM = new THREE.MeshBasicMaterial({color:'#ff3b3b', transparent:true, opacity:.55, depthWrite:false});
const groundPlane = new THREE.Plane(new THREE.Vector3(0,1,0), 0), hitV = new THREE.Vector3(), projV = new THREE.Vector3();
function dragStart(b, type, e){
  drag = {b, type, id:e.pointerId, x0:e.clientX, y0:e.clientY, on:false, key:null, ghost:null};
  try{ b.setPointerCapture(e.pointerId); }catch(_){}
}
function clearDragGhost(){ if(drag && drag.ghost){ scene.remove(drag.ghost); disposeTree(drag.ghost); drag.ghost = null; } }
function groundAt(x, y){
  const r = cv.getBoundingClientRect();
  ndc.set((x-r.left)/r.width*2-1, -((y-r.top)/r.height)*2+1); ray.setFromCamera(ndc, cam);
  return ray.ray.intersectPlane(groundPlane, hitV) ? {x:hitV.x, z:hitV.z} : null;
}
function dragTarget(x, y){
  if(y > $('tray').getBoundingClientRect().top - 10) return null;    // still over the tray
  let best = null, bd = 110;
  for(const e of openEnds()){
    const w = worldConn(pieceMap.get(e.p), e.c);
    projV.set(w.x + Math.cos(w.out)*.6, w.y, w.z + Math.sin(w.out)*.6).project(cam);
    const sx = (projV.x+1)/2*innerWidth, sy = (1-projV.y)/2*innerHeight, d = Math.hypot(sx-x, sy-y);
    if(d < bd){ bd = d; best = {end:e, w}; }
  }
  if(best){ const P = poseFor(drag.type, 0, best.w); return {key:best.end.p+':'+best.end.c, end:best.end, P, ok:levelsOK(P) && !overlaps(P)}; }
  const g = groundAt(x, y); if(!g) return null;
  const at = {x:Math.round(g.x*2)/2, z:Math.round(g.z*2)/2, out:0, lv:0}, P = poseFor(drag.type, 0, at);
  return {key:at.x+','+at.z, at, P, ok:levelsOK(P) && !overlaps(P)};
}
function dragMove(e){
  if(!drag || e.pointerId !== drag.id) return;
  const x = e.clientX, y = e.clientY;
  if(!drag.on){
    if(Math.hypot(x-drag.x0, y-drag.y0) < 14) return;
    drag.on = true; if(eraseMode) setErase(false);
    dragEl.innerHTML = pieceSVG(drag.type); dragEl.hidden = false; play('pick');
  }
  const fy = y - 50;   // aim a little above the finger so the piece isn't hidden under it
  dragEl.style.left = x + 'px'; dragEl.style.top = fy + 'px';
  const t = dragTarget(x, fy);
  drag.target = t;
  dragEl.classList.toggle('snapped', !!t);
  const key = t ? t.key + (t.ok ? '+' : '-') : null;
  if(key === drag.key) return;
  drag.key = key; clearDragGhost();
  if(!t) return;
  if(t.end) play('snap');
  const g = new THREE.Group();
  for(const path of defOf(t.P).paths) g.add(new THREE.Mesh(ribbonGeo(path,0,TW,0,TH+.08,false), t.ok ? okM : badM));
  g.position.set(t.P.x, (t.P.lv||0)*LV + .03, t.P.z); g.rotation.y = -t.P.a; scene.add(g); drag.ghost = g;
}
function dragEnd(e, cancelled){
  if(!drag || e.pointerId !== drag.id) return;
  const d = drag; clearDragGhost(); dragEl.hidden = true; dragEl.classList.remove('snapped'); drag = null;
  if(cancelled) return;
  if(!d.on){ tapPiece(d.b, d.type); return; }
  const t = d.target;
  if(!t){ play('boop'); return; }
  if(!t.ok){ ghost(t.P); play('boop'); return; }
  if(t.end){ active = t.end; addPiece(d.type); }
  else addPiece(d.type, 0, false, false, t.at);
}
{ // magic: join the yellow end to the best nearby open end with a bendy piece
  const b = document.createElement('button'); b.className = 'pbtn magic'; b.setAttribute('aria-label', 'magic connect');
  b.innerHTML = '<span>🪄</span>';
  tap(b, ()=>{ if(eraseMode) setErase(false); magicConnect(); });
  $('tray').appendChild(b);
}
function setErase(on){ eraseMode = on; $('bErase').classList.toggle('on', on); }
tap($('bUndo'), ()=>undo());
tap($('bTurn'), ()=>turnLast());
tap($('bErase'), ()=>{ setErase(!eraseMode); play('click'); });
tap($('bTpl'), ()=>{ $('tpl').hidden = !$('tpl').hidden; play('click'); });
document.querySelectorAll('#tpl [data-tpl]').forEach(b=>tap(b, ()=>{ $('tpl').hidden = true; runTemplate(b.dataset.tpl); play('fanfare'); }));
let clearArmed = 0;
tap($('bClear'), ()=>{
  if(performance.now() - clearArmed < 2500){ clearAll(); rebuildMarkers(); save(); fit(); play('pop'); $('bClear').classList.remove('warn'); clearArmed = 0; return; }
  clearArmed = performance.now(); $('bClear').classList.add('warn'); play('boop');
  setTimeout(()=>{ if(performance.now() - clearArmed >= 2400) $('bClear').classList.remove('warn'); }, 2500);
});
tap($('bZoomIn'), ()=>{ zoomBy(.8); play('snap'); });
tap($('bZoomOut'), ()=>{ zoomBy(1.25); play('snap'); });
tap($('bFit'), ()=>{ fit(); play('click'); });
function setMuteIcon(){ $('mute').textContent = muted ? '🔇' : '🔊'; }
tap($('mute'), ()=>{ muted = !muted; if(master) master.gain.value = muted ? 0 : .9; setMuteIcon(); save(); });

// ---------- train yard (garage) ----------
const pCv = $('previewCv');
const pR = new THREE.WebGLRenderer({canvas:pCv, antialias:true, alpha:true, preserveDrawingBuffer:true});
pR.setClearColor(0x000000,0); pR.shadowMap.enabled = true; pR.shadowMap.type = THREE.PCFSoftShadowMap;
const pScene = new THREE.Scene();
pScene.add(new THREE.HemisphereLight(0xe6eeff, 0x3a3540, .8));
{ const key = new THREE.DirectionalLight(0xffe6c8, 1.1); key.position.set(3,6,4); key.castShadow = true; key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:.5,far:30}); pScene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb0ff, .8); rim.position.set(-4,3,-5); pScene.add(rim); }
const tt = new THREE.Group(); pScene.add(tt);
const ttDisc = new THREE.Mesh(new THREE.CylinderGeometry(1,1.06,.07,64), mat('#2a2e37',{roughness:.55,metalness:.4})); ttDisc.position.y = -.035; ttDisc.receiveShadow = true; tt.add(ttDisc);
const ttRing = new THREE.Mesh(new THREE.TorusGeometry(1.01,.015,6,96), new THREE.MeshBasicMaterial({color:'#ffc21a'})); ttRing.rotation.x = PI/2; ttRing.position.y = .002; tt.add(ttRing);
const pCam = new THREE.PerspectiveCamera(30, 16/10, .1, 100);
let pTrain = null, pAngle = .55, pDrag = null, pFit = 3, gSel = 0, pSize = '';
function rebuildPreview(){
  if(pTrain){ tt.remove(pTrain); disposeTree(pTrain); }
  pTrain = new THREE.Group();
  const L = trainLength(trainCfg);
  trackMesh([line(-L/2-.5,0,0,L+1,0,1)], pTrain);
  let off = 0;
  trainCfg.forEach((c,i)=>{ const g = buildCar(c.type, c.color), len = CARDEF[c.type].len; g.position.x = L/2 - off - len/2; g.userData.idx = i; pTrain.add(g); off += len + GAP; });
  pTrain.traverse(o=>{ if(o.isMesh) o.castShadow = true; });
  tt.add(pTrain);
  const r = L/2 + .8; ttDisc.scale.set(r,1,r); ttRing.scale.set(r,r,1); pFit = r;
}
function sizePreview(){
  const w = pCv.clientWidth, h = pCv.clientHeight; if(!w || !h) return;
  const key = w + 'x' + h; if(key === pSize) return; pSize = key;
  pR.setPixelRatio(Math.min(window.devicePixelRatio||1, 2)); pR.setSize(w, h, false); pCam.aspect = w/h; pCam.updateProjectionMatrix();
}
const thumbCache = {};
function thumb(type, color){
  const k = type + (color || ''); if(thumbCache[k]) return thumbCache[k];
  tt.visible = false; const g = buildCar(type, color); g.traverse(o=>{ if(o.isMesh) o.castShadow = true; }); pScene.add(g);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,.04,40), mat('#2a2e37',{roughness:.55,metalness:.4})); floor.position.y = -.02; floor.receiveShadow = true; pScene.add(floor);
  pR.setPixelRatio(1); pR.setSize(240,180,false); pCam.aspect = 240/180; pCam.updateProjectionMatrix();
  const len = CARDEF[type].len, d = len*1.2 + 1.3;
  pCam.position.set(d*.72, d*.5, d*.95); pCam.lookAt(0,.45,0);
  pR.render(pScene, pCam);
  let url = ''; try{ url = pCv.toDataURL('image/png'); }catch(e){}
  pScene.remove(g); disposeTree(g); pScene.remove(floor); floor.geometry.dispose(); tt.visible = true; pSize = '';
  return (thumbCache[k] = url);
}
const PAINTS = ['#e63946','#ff8c2b','#ffc21a','#2ecc71','#16a085','#2a9df4','#7b5cff','#ff6fb5','#f4f1ea','#5a5f6b'];
function renderStrip(){
  const el = $('strip'); el.innerHTML = '';
  trainCfg.forEach((c,i)=>{
    const b = document.createElement('button'); b.className = 'slot' + (i===gSel ? ' sel' : '');
    b.innerHTML = `<img alt="" src="${thumb(c.type,c.color)}">` + (i>0 && i===gSel ? '<span class="x">✕</span>' : '');
    b.addEventListener('click', e=>{
      if(e.target.closest('.x')){ trainCfg.splice(i,1); gSel = Math.min(gSel, trainCfg.length-1); play('pop'); garageChanged(); return; }
      gSel = i; play('click'); renderStrip(); renderPaints();
    });
    el.appendChild(b);
  });
  for(let i=trainCfg.length;i<MAX_CARS;i++){ const s = document.createElement('div'); s.className = 'slot empty'; s.textContent = '+'; el.appendChild(s); }
}
function renderPaints(){
  const el = $('paints'); el.innerHTML = '';
  const cur = trainCfg[gSel] && trainCfg[gSel].color;
  PAINTS.forEach(c=>{
    const b = document.createElement('button'); b.className = 'sw' + (c===cur ? ' on' : ''); b.style.background = c; b.setAttribute('aria-label','Paint');
    b.addEventListener('click', ()=>{ trainCfg[gSel].color = c; play('splash'); garageChanged(); });
    el.appendChild(b);
  });
}
function renderCards(){
  for(const [id,loco] of [['cardsLoco',true],['cardsWagon',false]]){
    const el = $(id); el.innerHTML = '';
    Object.keys(CARDEF).filter(t=>!!CARDEF[t].loco === loco).forEach(t=>{
      const b = document.createElement('button'); b.className = 'card';
      b.innerHTML = `<img alt="" src="${thumb(t)}"><b>${CARDEF[t].name}</b>`;
      b.addEventListener('click', ()=>{
        if(loco){ trainCfg[0] = {type:t, color:CARDEF[t].color}; gSel = 0; }
        else {
          if(trainCfg.length >= MAX_CARS){ play('boop'); const s = $('strip'); s.classList.remove('nope'); void s.offsetWidth; s.classList.add('nope'); return; }
          trainCfg.push({type:t, color:CARDEF[t].color}); gSel = trainCfg.length-1;
        }
        if(loco) play(LOCO_SOUND[t] || 'clack'); else { play('clunk'); setTimeout(()=>play(CAR_SOUND[t] || 'pop'), 180); }
        garageChanged();
      });
      el.appendChild(b);
    });
  }
}
function garageChanged(){ save(); rebuildPreview(); renderStrip(); renderPaints(); }
pCv.addEventListener('pointerdown', e=>{ pDrag = {x:e.clientX, a:pAngle}; try{ pCv.setPointerCapture(e.pointerId); }catch(_){} });
pCv.addEventListener('pointermove', e=>{ if(pDrag) pAngle = pDrag.a + (e.clientX - pDrag.x)*.012; });
pCv.addEventListener('pointerup', ()=>{ pDrag = null; });
pCv.addEventListener('pointercancel', ()=>{ pDrag = null; });
$('gDrive').addEventListener('click', ()=>setMode('drive'));
function renderGarage(dt, now){
  sizePreview();
  if(!pDrag) pAngle += dt*.25;
  tt.rotation.y = pAngle;
  if(pTrain) pTrain.children.forEach(c=>{ if(c.userData.idx !== undefined) c.position.y = c.userData.idx === gSel ? Math.abs(Math.sin(now*.005))*.07 : 0; });
  const d = pFit*2.05 + 1.4;
  pCam.position.set(d*.55, d*.42, d*.78); pCam.lookAt(0,.25,0);
  pR.render(pScene, pCam);
}

// ---------- modes ----------
let mode = 'build';
function setMode(m){
  if(m === 'drive' && !pieces.length){ toast('🛤️ ?'); play('boop'); m = 'build'; }
  mode = m;
  document.querySelectorAll('#tabs [data-mode]').forEach(b=>b.classList.toggle('on', b.dataset.mode === m));
  $('buildHud').hidden = m !== 'build'; $('driveHud').hidden = m !== 'drive'; $('garage').hidden = m !== 'garage';
  $('tpl').hidden = true;
  markerGroup.visible = m === 'build';
  if(m !== 'drive'){
    engine.stop();
    while(trainGroup.children.length){ const c = trainGroup.children[0]; trainGroup.remove(c); disposeTree(c); }
    T.cars = []; for(const s of smoke) s.m.visible = false;
    while(decorGroup.children.length) decorGroup.remove(decorGroup.children[0]);
    for(const h of hoppers){ scene.remove(h.f); } hoppers.length = 0;
    pieces.forEach(P=>{ if(P.people && !P.people.length) addPeopleBack(P); });
  }
  if(m === 'build'){ cam.fov = 42; cam.updateProjectionMatrix(); rig.pitch = 1.05; }
  if(m === 'garage'){ gSel = Math.min(gSel, trainCfg.length-1); renderCards(); renderStrip(); renderPaints(); rebuildPreview(); pSize = ''; }
  if(m === 'drive'){
    buildTrainMeshes(); initChain(); scatterDecor();
    T.speed = 0; T.throttle = 0; T.blocked = 0; T.brake = false; updateLever(); chooserKey = '';
    placeCars(0); camMode = 'chase'; driveCam(0, true); setTimeout(()=>{ if(mode === 'drive') honk(); }, 300);
    engine.stop(); engine.start(trainCfg[0].type); lastLocoPid = null;
    stopT = 0; boardedHere = false;
  }
  if(hooks.modeChanged) hooks.modeChanged(m);
}
document.querySelectorAll('#tabs [data-mode]').forEach(b=>tap(b, ()=>{ if(b.dataset.mode !== mode){ play('click'); setMode(b.dataset.mode); } }));

// ---------- little helpers ----------
const tweens = [];
function tween(dur, fn, done){ tweens.push({t:0, dur, fn, done}); }
function toast(txt){ const t = $('toast'); t.textContent = txt; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); }
function confetti(n=60){
  const cols = ['#ff4d4d','#ffc21a','#4cd964','#4da6ff','#c86bfa','#ff8fc8'];
  for(let i=0;i<n;i++){
    const c = document.createElement('div'); c.className = 'confetti';
    c.style.cssText = `left:${rand(0,100)}vw;background:${pick(cols)};--d:${rand(1.6,3)}s;--x:${rand(-120,120)}px;--r:${rand(-720,720)}deg;animation-delay:${rand(0,.4)}s`;
    $('fx').appendChild(c); setTimeout(()=>c.remove(), 3600);
  }
}

// ---------- main loop ----------
function resize(){
  renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth/innerHeight; cam.updateProjectionMatrix();
  if(mode === 'drive') updateLever();
}
addEventListener('resize', resize);
document.addEventListener('gesturestart', e=>e.preventDefault());
let last = performance.now(), time = 0;
function loop(now){ requestAnimationFrame(loop); frame(now); }
function frame(now){
  const dt = Math.min(.05, Math.max(0, (now-last)/1000)); last = now; time += dt;
  for(let i=tweens.length-1;i>=0;i--){ const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t/w.dur); w.fn(k); if(k >= 1){ tweens.splice(i,1); w.done && w.done(); } }
  if(mode === 'garage'){ renderGarage(dt, now); return; }
  if(mode === 'build'){
    for(const m of markerGroup.children) if(m.userData.active){ const s = 1 + .16*Math.sin(time*6); m.scale.set(s,s,s); }
    applyRig(); sunAt(rig.tx, rig.tz);
  } else if(mode === 'drive') driveStep(dt);
  for(const P of pieces) if(P.arrow){ P.arrow.position.y = TH + .32 + Math.sin(time*4)*.06; }
  renderer.render(scene, cam);
}

// Layouts saved before the curve size changed (radius 3) are rebuilt piece by piece: keep how the
// pieces were joined, then lay them out again with the new sizes so they still connect.
function migrateOldSizes(list){
  const OLD = makeDEF(3);
  const old = list.map(p=>({type:p.t, x:p.x, z:p.z, a:p.a, state:p.s||0}));
  const oc = (P,k) => { const cn = OLD[P.type].conns[k], c = Math.cos(P.a), s = Math.sin(P.a); return {x:P.x+cn.x*c-cn.z*s, z:P.z+cn.x*s+cn.z*c, out:normA(P.a+cn.out)}; };
  const links = old.map(P=>OLD[P.type].conns.map(()=>null));
  old.forEach((A,i)=>OLD[A.type].conns.forEach((_,k)=>old.forEach((B,j)=>{ if(j<=i) return; OLD[B.type].conns.forEach((_,m)=>{
    if(links[i][k] || links[j][m]) return; const wa = oc(A,k), wb = oc(B,m);
    if(Math.hypot(wa.x-wb.x, wa.z-wb.z) < .3 && Math.abs(normA(wa.out-wb.out-PI)) < .3){ links[i][k] = [j,m]; links[j][m] = [i,k]; }
  }); })));
  const placed = new Array(old.length);
  const put = (i, P) => { P.id = nextId++; P.state = old[i].state; placed[i] = P; pieces.push(P); pieceMap.set(P.id, P); };
  for(let r=0;r<old.length;r++){
    if(placed[r]) continue;
    put(r, {type:old[r].type, x:old[r].x, z:old[r].z, a:old[r].a});
    const queue = [r];
    while(queue.length){
      const i = queue.shift();
      links[i].forEach((l,k)=>{ if(!l || placed[l[0]]) return; put(l[0], poseFor(old[l[0]].type, l[1], worldConn(placed[i], k))); queue.push(l[0]); });
    }
  }
}

// ---------- boot ----------
function load(){
  const list = Array.isArray(saved.pieces) ? saved.pieces.filter(p=>p && (DEF[p.t] || (p.t === 'flex' && Array.isArray(p.f)))) : null;
  if(list && list.length){
    if(saved.v !== 2) migrateOldSizes(list);
    else for(const p of list){ const P = {type:p.t, x:p.x, z:p.z, a:p.a, state:p.s||0, lv:p.l||0, id:nextId++}; if(p.f) P.f = p.f; pieces.push(P); pieceMap.set(P.id, P); }
    relink(); save(); pieces.forEach(buildPieceMesh); active = openEnds()[0] || null; rebuildMarkers(); fit();
  } else if(Array.isArray(saved.pieces)){ rebuildMarkers(); fit(); }
  else runTemplate('siding');
}
setMuteIcon(); resize(); load(); setMode('build');
requestAnimationFrame(t=>{ last = t; requestAnimationFrame(loop); });
// debug handle for testing in a browser console
window.__choo = {hooks, fit, T, cam, rig, SFX, engine, pieces:()=>pieces, setMode, runTemplate, addPiece, pieceMap, magicConnect, openEnds, undo, findBridge, worldConn, bezPath, tightestRadius, overlaps, setActive:e=>{ active = e; rebuildMarkers(); }, step:(n=1,dt=1/30)=>{ for(let i=0;i<n;i++){ const now = last + dt*1000; frame(now); } }};
// Arcade mode lives in arcade.js (loaded first). It gets this small window into the game.
if(window.chooArcade) window.chooArcade({
  hooks, $, PI, Q, rand, pick, clamp, LV, DEF, CARDEF, T, scene, B, CY, CX, SP, mat, person, addPeople, tween, toast, confetti, play,
  poseFor, worldConn, lw, near, relink, buildPieceMesh, clearAll, rebuildMarkers, openEnds, fit, setMode, save, piecesData,
  removePiece, addPiece, updateLever, disposeTree, magicConnect,
  get pieces(){ return pieces; }, get pieceMap(){ return pieceMap; }, get mode(){ return mode; },
  get nextId(){ return nextId; }, set nextId(v){ nextId = v; },
  get active(){ return active; }, set active(v){ active = v; },
  set history(v){ history = v; },
  get trainCfg(){ return trainCfg; }, set trainCfg(v){ trainCfg = v; },
  get paxCount(){ return paxCount; }, set paxCount(v){ paxCount = v; $('paxN').textContent = v; },
  set obstaclePts(v){ obstaclePts = v; },
});
})();
