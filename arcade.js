// Choo Choo Tracks: arcade mode.
// Levels with a goal: build track to a place, go around things, pick up people, deliver cargo.
// It reuses the builder's pieces and the train. While a level is open the free-build layout is put
// aside (hooks.stash) so it is never overwritten; it comes back when you leave the arcade.
window.chooArcade = function(G){
'use strict';
const {$, PI, LV, CARDEF, T, play, toast, confetti, tween, mat, B, CY, SP} = G;

// ---------- level data ----------
// route: pieces from the start station's open end, in order.
//   S straight, H short, L/R curves, Y, UP/DN ramps = pieces the player builds (the solution);
//   X:k = put piece X on by its connector k (Y:2 joins two tracks back into one), S*4 = four of them;
//   @place = a given station-like place; #S etc. = a given (locked) piece; >i.c = continue from item i, connector c.
// A buffer is added behind the start and after any place that ends a branch.
// obs: [kind, x, z, r] in table units (the start station runs from x 0 to 2 along z 0; +z is toward the viewer).
const CODE = {S:'straight', H:'short', L:'curveL', R:'curveR', Y:'Y', UP:'rampUp', DN:'rampDown'};
const PLACES = {
  start:{emo:'🚉'}, stop:{emo:'🚏'}, town:{emo:'🏘️'}, farm:{emo:'🐑'}, forest:{emo:'🌲'}, sawmill:{emo:'🪚'},
  mine:{emo:'⛏️'}, factory:{emo:'🏭'}, market:{emo:'🏪'},
};
const CARGO = {logs:{emo:'🪵', sound:'knock'}, coal:{emo:'🪨', sound:'rumble'}, animals:{emo:'🐑', sound:'baa'}};
const LEVELS = [
  {icon:'🏘️', route:'S S S @town', train:['diesel'], goals:[{reach:'town'}]},
  {icon:'↪️', route:'S R R S S @town', train:['steam','coach'], goals:[{reach:'town'}],
    obs:[['house',8,0],['house',10.5,-.5],['tree',7.5,-2.5]]},
  {icon:'💧', route:'S L L S R R S S R R S L L S @town', train:['diesel','coach'], goals:[{reach:'town'}],
    obs:[['pond',11.7,-1.5,3],['tree',11.7,-9.5]]},
  {icon:'🧍', route:'S @stop S S @town', train:['steam','coach'], goals:[{people:'town'}]},
  {icon:'🪵', route:'S @forest S R R S @sawmill', train:['diesel','logs'], goals:[{cargo:'logs', from:'forest', to:'sawmill'}]},
  {icon:'🪨', route:'S L R S R L S @town', counted:true, spare:{straight:1}, train:['bullet'], goals:[{reach:'town'}],
    obs:[['rock',8,0],['rock',9.4,.9],['rock',10.6,0],['tree',12.5,2.4],['tree',6,3]]},
  {icon:'🌉', route:'S S UP S DN S @town', counted:true, spare:{straight:1}, train:['steam','coach'], goals:[{reach:'town'}],
    extra:[{x:11, z:-5, out:PI/2, route:'#S #S #S #S #S'}]},
  // a passing loop: the Y splits to the town and the farm, a second Y joins them, and a given loop
  // brings the train round again, so it never has to back up. Pick the other arrow at the Y next time.
  {icon:'🔀', loop:true, route:'S #Y R S @town S R #Y:2 #R #R #S #R #R #S*9 #R #R #S #R #R >2.2 L S @farm S L',
    train:['diesel','caboose'], goals:[{reach:'town'}, {reach:'farm'}]},
  {icon:'⛏️', route:'S @mine S R R S S L L S @factory', counted:true, spare:{straight:1}, train:['diesel','coal'],
    goals:[{cargo:'coal', from:'mine', to:'factory'}], obs:[['rock',11.5,0],['rock',13,1.2],['tree',14.5,.2],['tree',8,9]]},
  {icon:'🚏', route:'S @stop R R S @stop R R S @stop S @town', counted:true, spare:{straight:1}, train:['steam','coach','coach'],
    goals:[{people:'town'}], obs:[['pond',3,5,1.6]]},
  {icon:'🐑', route:'S @farm S UP S DN S @market', counted:true, spare:{straight:1}, train:['steam','animals'],
    goals:[{cargo:'animals', from:'farm', to:'market'}], obs:[['pond',13,0,1.5],['pond',13,-3.2,1.5],['pond',13,3.2,1.5]]},
  {icon:'⭐', route:'S @stop S R R @forest S R R S @sawmill S @town', counted:true, spare:{straight:1}, train:['diesel','coach','logs'],
    goals:[{people:'town'}, {cargo:'logs', from:'forest', to:'sawmill'}], obs:[['house',6,5],['tree',3,4.5]]},
  // ---- harder levels: each one adds a new challenge on top of the last ----
  // 13: a two-storey bridge. The railway already climbs over a hump, so you must go up two levels to cross it.
  {icon:'⛰️', route:'S S UP UP S DN DN S @town', counted:true, spare:{straight:1}, train:['steam','coach'], goals:[{reach:'town'}],
    extra:[{x:15, z:-7, out:PI/2, route:'#S #UP #S #DN #S'}]},
  // 14: a maze with exactly the right pieces, none spare
  {icon:'🧩', route:'S R R S S L L S L L S S R R S @town', counted:true, spare:{}, train:['diesel','coach'], goals:[{reach:'town'}],
    obs:[['rock',8,0],['rock',10.5,0],['rock',13,0],['tree',6,-3],['tree',9,-3],['tree',12,-3],['tree',15,-3],['tree',18,-3],['pond',10.7,5,1.5]]},
  // 15: the sawmill comes before the forest, so build a loop and go round twice
  {icon:'🔄', loop:true, route:'S @sawmill R R R R S @forest S R R R R', counted:true, spare:{}, train:['diesel','logs'],
    goals:[{cargo:'logs', from:'forest', to:'sawmill'}], obs:[['pond',3,2.83,1.2]]},
  // 16: a passing loop: logs on one branch, sawmill on the other. Tap the other switch arrow on lap two.
  {icon:'🔀', loop:true, route:'S #Y R S @forest S R #Y:2 R R S R R #S*9 #R #R #S #R #R >2.2 L S @sawmill S L',
    counted:true, spare:{straight:1}, train:['diesel','logs'], goals:[{cargo:'logs', from:'forest', to:'sawmill'}]},
  // 17: two bridges (over a railway, then over a pond) with a corner between, exact pieces
  {icon:'🌉', route:'S UP S DN @stop R R UP S S DN L L S @town', counted:true, spare:{}, train:['diesel','coach'],
    goals:[{people:'town'}], extra:[{x:9, z:-5, out:PI/2, route:'#S*5'}], obs:[['pond',18.83,8.83,1.6],['tree',21,4]]},
  // 18: passing loop with people on the way back and coal across the switch
  {icon:'⛏️', loop:true, route:'S #Y R S @mine S R #Y:2 R R S R R #S*2 @stop #S*2 @town #S*3 R R S R R >2.2 L S @factory S L',
    counted:true, spare:{}, train:['diesel','coal','coach'], goals:[{cargo:'coal', from:'mine', to:'factory'}, {people:'town'}]},
  // 19: build the whole passing loop yourself: logs and sheep
  {icon:'🐑', loop:true, route:'S #Y R S @forest S R #Y:2 R R S R R S S @sawmill S S @market S S S R R S R R >2.2 L S @farm S L',
    counted:true, spare:{}, train:['diesel','logs','animals'],
    goals:[{cargo:'logs', from:'forest', to:'sawmill'}, {cargo:'animals', from:'farm', to:'market'}], obs:[['tree',4,4.6],['tree',13,4.8],['tree',23,4]]},
  // 20: grand final: the whole loop, two cargo jobs and a bridge over a railway
  {icon:'🏆', loop:true, route:'S #Y R S @forest S R #Y:2 R R S R R S @sawmill UP S DN @factory S R R S R R >2.2 L S @mine S L',
    counted:true, spare:{}, train:['diesel','logs','coal'],
    goals:[{cargo:'logs', from:'forest', to:'sawmill'}, {cargo:'coal', from:'mine', to:'factory'}],
    extra:[{x:9, z:4.66, out:PI/2, route:'#S*5'}], obs:[['tree',4,4.6],['pond',14,4.6,1.2],['tree',23,4]]},
];

function genLevel(L){
  const items = [], fixed = [], sol = [];
  const start = G.poseFor('station', 0, {x:0, z:0, out:0, lv:0}); start.place = 'start';
  items.push({P:start}); fixed.push(start);
  if(!L.loop) fixed.push(G.poseFor('buffer', 0, G.worldConn(start, 0)));
  let cur = G.worldConn(start, 1), branchLen = 0;
  const endBranch = () => { const last = items[items.length-1]; if(branchLen && last.P.place) fixed.push(G.poseFor('buffer', 0, G.worldConn(last.P, 1))); };
  const walk = (route, allFixed) => {
    const toks = route.split(/\s+/).flatMap(t=>{ const m = t.match(/^(.*)\*(\d+)$/); return m ? Array(+m[2]).fill(m[1]) : [t]; });
    for(const tk of toks){
      if(tk[0] === '>'){ endBranch(); const [i, c] = tk.slice(1).split('.').map(Number); cur = G.worldConn(items[i].P, c); branchLen = 0; continue; }
      let type, place = null, fix = allFixed;
      if(tk[0] === '@'){ type = 'station'; place = tk.slice(1); fix = true; }
      else if(tk[0] === '#'){ type = tk.slice(1); fix = true; }
      else type = tk;
      let k = 0; if(!place){ const [c, kk] = type.split(':'); type = CODE[c]; k = +kk || 0; }
      const P = G.poseFor(type, k, cur); if(place) P.place = place;
      items.push({P}); branchLen++;
      if(fix) fixed.push(P); else sol.push({type, k, end:cur});
      cur = G.worldConn(P, k === 0 ? 1 : 0);
    }
    endBranch();
  };
  walk(L.route, false);
  for(const e of L.extra || []){ cur = {x:e.x, z:e.z, out:e.out, lv:0}; branchLen = 0; walk(e.route, true); }
  return {fixed, sol};
}

// ---------- state & saving ----------
const ARC = {on:false, n:0, L:null, gen:null, left:null, stash:null, loading:false, magicUsed:false, won:false, run:null, figs:[],
  prog:Object.assign({stars:{}}, (()=>{ try{ return JSON.parse(localStorage.getItem('choo-tracks-v1')).arcade || {}; }catch(e){ return {}; } })())};
const hooks = G.hooks;
hooks.stash = () => ARC.on ? ARC.stash : null;
hooks.progress = () => ARC.prog;
hooks.startPiece = () => ARC.on ? G.pieces.find(P=>P.place === 'start') : null;
const placeOf = k => G.pieces.find(P=>P.place === k);
const centre = P => G.lw(P, {x:1, z:0, a:0});

// ---------- obstacles ----------
const obsGroup = new THREE.Group(); G.scene.add(obsGroup);
const rockGeo = new THREE.DodecahedronGeometry(.55), trunkGeo = new THREE.CylinderGeometry(.09,.12,.6,7), coneGeo = new THREE.ConeGeometry(.6,1.6,9);
function disc(x, z, r, h, pts){ const n = Math.ceil(r/.3); for(let i=-n;i<=n;i++) for(let j=-n;j<=n;j++){ const dx = i*r/n, dz = j*r/n; if(Math.hypot(dx,dz) <= r*1.05) pts.push({x:x+dx, z:z+dz, y0:0, y1:h}); } }
function addObstacle([kind, x, z, r], pts){
  const g = new THREE.Group(); g.position.set(x, 0, z);
  if(kind === 'pond'){
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .06, 40), mat('#4fb3ff', {roughness:.15, metalness:.1})); w.position.y = .03; w.receiveShadow = true; g.add(w);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, .14, 8, 40), mat('#e8d39a')); rim.rotation.x = PI/2; rim.position.y = .05; g.add(rim);
    for(let i=0;i<3;i++){ const lily = new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,.03,12), mat('#3aa64a')); lily.position.set(Math.cos(i*2.1)*r*.5, .07, Math.sin(i*2.1)*r*.5); g.add(lily); }
    disc(x, z, Math.max(.2, r-.1), .3, pts);
  } else if(kind === 'rock'){
    const m = new THREE.Mesh(rockGeo, mat('#9aa0a6', {roughness:.9})); m.position.y = .35; m.scale.set(1.1, .8, 1); m.rotation.set(.3, x*1.7, .2); m.castShadow = true; g.add(m);
    disc(x, z, .35, 1.2, pts);
  } else if(kind === 'tree'){
    const t = new THREE.Mesh(trunkGeo, mat('#7a5230')); t.position.y = .3; g.add(t);
    const c = new THREE.Mesh(coneGeo, mat('#2f8f3a')); c.position.y = 1.35; c.castShadow = true; g.add(c);
    disc(x, z, .3, 2.6, pts);
  } else if(kind === 'house'){
    const h = new THREE.Mesh(new THREE.BoxGeometry(1.5,1.1,1.3), mat('#ffe0b3')); h.position.y = .55; h.castShadow = true; g.add(h);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.15,.8,4), mat('#e63946')); roof.position.y = 1.5; roof.rotation.y = PI/4; roof.scale.set(1,1,.88); roof.castShadow = true; g.add(roof);
    B(g,.3,.5,.05,mat('#8d6e63'),0,.25,.66);
    disc(x, z, .7, 3, pts);
  }
  obsGroup.add(g);
}
function clearObstacles(){ while(obsGroup.children.length){ const c = obsGroup.children[0]; obsGroup.remove(c); G.disposeTree(c); } G.obstaclePts = []; }

// ---------- places (given stations with something beside them) ----------
const isDest = k => ARC.L && ARC.L.goals.some(g=>g.reach === k || g.people === k || g.to === k);
hooks.placeMesh = (P, g) => {
  const k = P.place;
  B(g,2,.3,.8,mat('#cfd8dc'),1,.15,-.95); B(g,2,.04,.12,mat('#ffc21a'),1,.32,-.6);
  if(k === 'start' || k === 'stop'){
    for(const x of [.3,1.7]) CY(g,.05,.05,1.1,mat('#8d6e63'),x,.87,-1.15,8);
    B(g,2.1,.08,1,mat(k === 'start' ? '#2a9df4' : '#e63946'),1,1.45,-1.05);
    if(k === 'stop') G.addPeople(P);
  } else if(k === 'town'){
    [[.35,'#fff4e0','#e63946',1],[1.1,'#d6eaff','#2a6fdb',1.3],[1.75,'#ffd6e0','#8e5a2b',.9]].forEach(([x,w,r,h])=>{
      B(g,.6,h,.6,mat(w),x,h/2,-1.75); const roof = new THREE.Mesh(new THREE.ConeGeometry(.48,.4,4), mat(r)); roof.position.set(x,h+.2,-1.75); roof.rotation.y = PI/4; roof.castShadow = true; g.add(roof);
    });
  } else if(k === 'farm'){
    B(g,1.2,.8,.8,mat('#c0392b'),.8,.4,-1.8); const roof = new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,1.24,12,1,false,0,PI), mat('#7f1d1d')); roof.rotation.set(0,0,PI/2); roof.rotation.order = 'ZYX'; roof.position.set(.8,.8,-1.8); g.add(roof);
    for(const x of [1.6,1.9]){ SP(g,.16,mat('#ffffff',{roughness:1}),x,.25,-1.55,1.3,1,1); SP(g,.07,mat('#2b2d35'),x+.18,.3,-1.55); }
  } else if(k === 'forest'){
    for(const [x,z,s] of [[.3,-1.8,1],[.9,-2.1,1.25],[1.5,-1.75,.9],[1.85,-2.2,1.1]]){ CY(g,.07,.09,.4,mat('#7a5230'),x,.2,z,6); const c = new THREE.Mesh(new THREE.ConeGeometry(.42*s,1.1*s,8), mat('#2f8f3a')); c.position.set(x,.4+.55*s,z); c.castShadow = true; g.add(c); }
    for(const [y,z] of [[.42,-1.4],[.42,-1.6],[.6,-1.5]]) G.CX(g,.09,.8,mat('#8b5a2b'),1,y,z,10);
  } else if(k === 'sawmill'){
    B(g,1.6,.7,.9,mat('#a0522d'),1,.35,-1.85); B(g,1.7,.08,1,mat('#5d3a1a'),1,.74,-1.85);
    const saw = new THREE.Mesh(new THREE.CylinderGeometry(.32,.32,.04,16), mat('#c0c0c0',{metalness:.7,roughness:.3})); saw.rotation.x = PI/2; saw.position.set(1.85,.5,-1.35); g.add(saw); P.spin = saw;
  } else if(k === 'mine'){
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1,16,10,0,2*PI,0,PI/2), mat('#8a8f98',{roughness:1})); hill.scale.set(1,.8,.7); hill.position.set(1,0,-2); hill.castShadow = true; g.add(hill);
    B(g,.6,.55,.1,mat('#2b2d35'),1,.28,-1.35); for(const x of [.62,1.38]) B(g,.1,.65,.12,mat('#8d6e63'),x,.33,-1.33);
    B(g,.7,.1,.12,mat('#8d6e63'),1,.66,-1.33);
  } else if(k === 'factory'){
    B(g,1.6,.9,.9,mat('#9aa5b1'),.9,.45,-1.85); CY(g,.16,.2,1.5,mat('#c0392b'),1.6,.75,-1.85,12);
    for(const x of [.4,.9,1.4]) B(g,.3,.25,.02,mat('#ffe066'),x,.6,-1.39); P.chimney = true;
  } else if(k === 'market'){
    ['#e63946','#2a9df4','#ffc21a'].forEach((c,i)=>{ const x = .35 + i*.65; B(g,.5,.35,.4,mat('#f4f1ea'),x,.18,-1.6);
      const um = new THREE.Mesh(new THREE.ConeGeometry(.4,.25,8), mat(c)); um.position.set(x,.75,-1.6); g.add(um); CY(g,.02,.02,.45,mat('#555'),x,.5,-1.6,6); });
  }
  if(isDest(k)){
    CY(g,.04,.04,1.6,mat('#eeeeee'),1.95,.8,-.55,8);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(.5,.32,.03), mat('#ff3b3b')); fl.position.set(2.2,1.42,-.55); g.add(fl); P.flag = fl;
  }
};
// buildings beside a place take room on the table, so track can't go through them
function placePts(P, pts){ for(const x of [.3,.8,1.3,1.8]) for(const z of [-1.6,-2.1]){ const w = G.lw(P, {x, z, a:0}); pts.push({x:w.x, z:w.z, y0:0, y1:2.4}); } }

// ---------- counted tray ----------
const trayBtns = () => [...document.querySelectorAll('#tray .pbtn')];
function setupTray(){
  ARC.left = null;
  for(const b of trayBtns()){ b.hidden = false; b.classList.remove('empty'); const c = b.querySelector('.cnt'); if(c) c.remove(); }
  if(!ARC.on) return;
  const magic = trayBtns().find(b=>b.classList.contains('magic'));
  if(magic) magic.hidden = !!ARC.L.counted;
  if(!ARC.L.counted) return;
  ARC.left = {};
  for(const s of ARC.gen.sol) ARC.left[s.type] = (ARC.left[s.type] || 0) + 1;
  for(const [t,n] of Object.entries(ARC.L.spare || {})) ARC.left[t] = (ARC.left[t] || 0) + n;
  for(const b of trayBtns()){
    if(b.classList.contains('magic')) continue;
    const t = b.getAttribute('aria-label');
    if(!(t in ARC.left)){ b.hidden = true; continue; }
    const c = document.createElement('span'); c.className = 'cnt'; b.appendChild(c);
  }
  renderCounts();
}
function renderCounts(){
  if(!ARC.left) return;
  for(const b of trayBtns()){
    const c = b.querySelector('.cnt'); if(!c) continue;
    const n = ARC.left[b.getAttribute('aria-label')] || 0; c.textContent = n; b.classList.toggle('empty', n <= 0);
  }
}
hooks.canAdd = type => !ARC.on || !ARC.left || (ARC.left[type] || 0) > 0;
hooks.added = P => { if(ARC.on && ARC.left && P.type in ARC.left){ ARC.left[P.type]--; renderCounts(); } };
hooks.removed = P => { if(!ARC.on || ARC.loading || P.locked) return; if(ARC.left && P.type in ARC.left){ ARC.left[P.type]++; renderCounts(); } };
hooks.magic = () => { if(ARC.on && ARC.L.counted) return false; if(ARC.on) ARC.magicUsed = true; return true; };

// ---------- entering, leaving, loading levels ----------
function enterArcade(){
  if(ARC.on) return;
  ARC.stash = {pieces:G.piecesData(), train:JSON.parse(JSON.stringify(G.trainCfg))};
  ARC.on = true; document.body.classList.add('arcade');
}
function putPieces(list){
  for(const P of list){ P.id = G.nextId; G.nextId = G.nextId + 1; G.pieces.push(P); G.pieceMap.set(P.id, P); }
  G.relink(); G.pieces.forEach(G.buildPieceMesh);
}
function wipe(){ ARC.loading = true; G.clearAll(); ARC.loading = false; clearFigs(); clearObstacles(); }
function exitArcade(){
  if(!ARC.on) return;
  G.setMode('build'); wipe();
  const st = ARC.stash;
  putPieces(st.pieces.map(p=>Object.assign({type:p.t, x:p.x, z:p.z, a:p.a, state:p.s || 0, lv:p.l || 0}, p.f ? {f:p.f} : {})));
  G.trainCfg = st.train;
  ARC.on = false; ARC.stash = null; ARC.L = null; document.body.classList.remove('arcade');
  setupTray(); G.history = []; G.active = G.openEnds()[0] || null; G.rebuildMarkers(); G.fit(); G.save();
}
function loadLevel(n){
  enterArcade();
  G.setMode('build'); wipe();
  ARC.n = n; ARC.L = LEVELS[n]; ARC.gen = genLevel(ARC.L); ARC.magicUsed = false; ARC.won = false;
  putPieces(ARC.gen.fixed.map(F=>Object.assign({}, F, {state:0, locked:true})));
  const pts = [];
  for(const o of ARC.L.obs || []) addObstacle(o, pts);
  for(const P of G.pieces) if(P.place) placePts(P, pts);
  G.obstaclePts = pts;
  G.trainCfg = ARC.L.train.map(t=>({type:t, color:CARDEF[t].color}));
  setupTray(); G.history = [];
  const st = placeOf('start'); G.active = {p:st.id, c:1}; ARC.allConn = false;
  G.rebuildMarkers(); G.fit(); renderBanner();
  $('arcMap').hidden = true; $('arcDone').hidden = true;
  play('fanfare');
}

// ---------- goals ----------
// Build: places light up when the track reaches them. Drive: the train does the jobs.
function connected(){
  const st = placeOf('start'), seen = new Set(); if(!st) return seen;
  const q = [st]; seen.add(st.id);
  while(q.length){ const P = q.shift(); for(const l of P.links || []) if(l && !seen.has(l.p)){ seen.add(l.p); q.push(G.pieceMap.get(l.p)); } }
  return seen;
}
const neededPlaces = () => G.pieces.filter(P=>P.place && P.place !== 'start');
hooks.changed = () => {
  if(!ARC.on || !ARC.L) return;
  const seen = connected(); let all = true;
  for(const P of neededPlaces()){
    const on = seen.has(P.id); if(!on) all = false;
    if(on && !P.wasConn){ play('chime'); bounce(P); }
    P.wasConn = on;
    if(P.flag) P.flag.material = mat(on ? '#3ddc84' : '#ff3b3b');
  }
  const was = ARC.allConn; ARC.allConn = all;
  if(all && !was && G.mode === 'build'){ setTimeout(()=>{ toast('🕹️'); confetti(30); }, 300); }
  document.querySelector('#tabs [data-mode=drive]').classList.toggle('pulse', all && G.mode === 'build');
  renderBanner();
};
function bounce(P){ if(!P.mesh) return; const m = P.mesh, y = m.userData.baseY || 0; tween(.5, t=>{ m.position.y = y + Math.sin(PI*t)*.5; }); }

const peopleTotal = () => G.pieces.filter(P=>P.place === 'stop').length * 3;
function goalDone(g, i){
  const r = ARC.run; if(!r) return false;
  if(g.reach) return r.reached.has(g.reach);
  if(g.people) return r.delivered >= peopleTotal();
  if(g.cargo) return !!r.dropped[i];
  return false;
}
function renderBanner(){
  const el = $('goals'); if(!ARC.on || !ARC.L){ el.innerHTML = ''; return; }
  const seen = connected(), linked = k => { const P = placeOf(k); return P && seen.has(P.id); };
  el.innerHTML = '';
  const add = (html, state) => { const d = document.createElement('div'); d.className = 'goal ' + state; d.innerHTML = html; el.appendChild(d); };
  ARC.L.goals.forEach((g,i)=>{
    const done = goalDone(g, i);
    if(g.reach) add(`<span>🚂</span><span>➜</span><span>${PLACES[g.reach].emo}</span>`, done ? 'done' : linked(g.reach) ? 'link' : '');
    else if(g.people){
      const n = ARC.run ? ARC.run.delivered : 0, tot = peopleTotal();
      add(`<span>🧍</span><b>${n}/${tot}</b><span>➜</span><span>${PLACES[g.people].emo}</span>`, done ? 'done' : G.pieces.filter(P=>P.place==='stop' || P.place===g.people).every(P=>seen.has(P.id)) ? 'link' : '');
    } else if(g.cargo){
      const got = ARC.run && ARC.run.loaded[i];
      add(`<span>${PLACES[g.from].emo}</span><span class="${got ? 'got' : ''}">${CARGO[g.cargo].emo}</span><span>➜</span><span>${PLACES[g.to].emo}</span>`, done ? 'done' : linked(g.from) && linked(g.to) ? 'link' : '');
    }
  });
}

// ---------- driving a level ----------
hooks.modeChanged = m => {
  if(!ARC.on) return;
  document.querySelector('#tabs [data-mode=drive]').classList.toggle('pulse', m === 'build' && ARC.allConn);
  if(m === 'drive'){
    ARC.run = {reached:new Set(), loaded:{}, dropped:{}, delivered:0}; ARC.won = false;
    G.paxCount = 0;
    const cargoTypes = new Set(ARC.L.goals.filter(g=>g.cargo).map(g=>g.cargo));
    for(const car of T.cars){ car.full = false; if(cargoTypes.has(car.type)) (car.g.userData.cargo || []).forEach(o=>{ o.visible = false; }); }
  } else { ARC.run = null; clearFigs(); }
  renderBanner();
};
function clearFigs(){ for(const f of ARC.figs){ if(f.parent) f.parent.remove(f); G.disposeTree(f); } ARC.figs = []; }
const carsNear = (P, d) => T.cars.filter(c=>{ const w = centre(P); return Math.hypot(c.g.position.x-w.x, c.g.position.z-w.z) < d; });
hooks.stopped = () => {
  if(!ARC.on || !ARC.run || ARC.won) return;
  const r = ARC.run;
  ARC.L.goals.forEach((g,i)=>{
    if(g.people){
      const P = placeOf(g.people), riders = G.paxCount - r.delivered;
      if(riders > 0 && carsNear(P, 2.4).length) unloadPeople(P, riders);
    }
    if(g.cargo){
      const from = placeOf(g.from), to = placeOf(g.to), wagons = T.cars.filter(c=>c.type === g.cargo);
      if(!r.loaded[i] && carsNear(from, 3).length){ r.loaded[i] = true; wagons.forEach(c=>showCargo(c, true)); play(CARGO[g.cargo].sound); setTimeout(()=>play('pop'), 200); toast(CARGO[g.cargo].emo); }
      else if(r.loaded[i] && !r.dropped[i] && carsNear(to, 3).length){ r.dropped[i] = true; wagons.forEach(c=>showCargo(c, false)); play('dingdong'); setTimeout(()=>play('cheer'), 400); setTimeout(()=>play('coin'), 700); confetti(30); }
    }
  });
  renderBanner(); checkWin();
};
function showCargo(car, on){
  const ms = car.g.userData.cargo || []; car.full = on;
  ms.forEach((o,k)=>{ if(on){ o.visible = true; o.scale.setScalar(.01); setTimeout(()=>tween(.3, t=>{ o.scale.setScalar(Math.max(.01,t)); }), k*60); } else tween(.3, t=>{ o.scale.setScalar(Math.max(.01,1-t)); if(t >= 1) o.visible = false; }); });
}
function unloadPeople(P, n){
  const r = ARC.run; r.delivered += n; G.paxCount = G.paxCount;   // refresh the counter
  play('dingdong'); setTimeout(()=>play('cheer'), 450);
  const car = carsNear(P, 2.4)[0], y = (P.lv || 0)*LV;
  for(let i=0;i<n;i++){
    const f = G.person(), from = car.g.position.clone(), slot = ARC.figs.filter(o=>o.userData.place === P.id).length;
    const to = G.lw(P, {x:.25 + (slot % 7)*.26, z:-.95 - Math.floor(slot/7)*.25, a:0});
    f.userData.place = P.id; G.scene.add(f); ARC.figs.push(f);
    f.position.set(from.x, from.y + .7, from.z); f.visible = false;
    setTimeout(()=>{ f.visible = true; tween(.6, t=>{ f.position.set(from.x + (to.x-from.x)*t, from.y + .7 + (y + .32 - from.y - .7)*t + Math.sin(PI*t)*1.1, from.z + (to.z-from.z)*t); }, ()=>{ play('hop'); play('coin'); }); }, i*300);
  }
}
hooks.driveTick = dt => {
  if(!ARC.on || !ARC.run) return;
  const loco = T.cars[0]; if(!loco) return;
  for(const g of ARC.L.goals) if(g.reach && !ARC.run.reached.has(g.reach)){
    const P = placeOf(g.reach), w = centre(P);
    if(Math.hypot(loco.g.position.x-w.x, loco.g.position.z-w.z) < 1.3){ ARC.run.reached.add(g.reach); play('dingdong'); bounce(P); renderBanner(); checkWin(); }
  }
  ARC.figs.forEach((f,i)=>{ f.rotation.y += dt*2; });
  for(const P of G.pieces) if(P.spin) P.spin.rotation.y += dt*8;
};
function checkWin(){
  if(ARC.won || !ARC.run || !ARC.L.goals.every((g,i)=>goalDone(g,i))) return;
  ARC.won = true;
  setTimeout(()=>{ T.throttle = 0; T.brake = true; G.updateLever(); }, 900);
  setTimeout(()=>{ play('fanfare'); confetti(90); }, 600);
  setTimeout(showDone, 2000);
}

// ---------- stars, finish screen, level map ----------
function starsNow(){
  const used = G.pieces.filter(P=>!P.locked).length, par = ARC.gen.sol.length;
  let s = used <= par ? 3 : used <= par + 4 ? 2 : 1;
  if(ARC.magicUsed) s = Math.min(s, 2);
  return s;
}
function showDone(){
  if(!ARC.on || G.mode !== 'drive') return;
  const s = starsNow(), best = ARC.prog.stars[ARC.n] || 0;
  if(s > best){ ARC.prog.stars[ARC.n] = s; G.save(); }
  const el = $('doneStars'); el.innerHTML = '';
  for(let i=0;i<3;i++){ const sp = document.createElement('span'); sp.textContent = '⭐'; sp.className = i < s ? 'on' : ''; sp.style.animationDelay = (.25 + i*.35) + 's'; el.appendChild(sp);
    if(i < s) setTimeout(()=>play('coin'), 250 + i*350); }
  $('dNext').hidden = ARC.n >= LEVELS.length - 1;
  $('arcDone').hidden = false; setTimeout(()=>play('cheer'), 1300);
}
function unlocked(i){ return i === 0 || (ARC.prog.stars[i-1] || 0) > 0; }
function showMap(){
  const el = $('lvGrid'); el.innerHTML = '';
  LEVELS.forEach((L,i)=>{
    const b = document.createElement('button'), st = ARC.prog.stars[i] || 0, open = unlocked(i);
    b.className = 'lv' + (open ? '' : ' locked') + (ARC.on && ARC.n === i ? ' cur' : '');
    b.innerHTML = `<b>${i+1}</b><i>${open ? L.icon : '🔒'}</i><span>${[0,1,2].map(k=>k < st ? '⭐' : '<em>⭐</em>').join('')}</span>`;
    b.addEventListener('click', ()=>{ if(!open){ play('boop'); return; } play('click'); loadLevel(i); });
    el.appendChild(b);
  });
  $('mapClose').hidden = !ARC.on;
  $('arcDone').hidden = true; $('arcMap').hidden = false;
}
const tapEl = (el, fn) => el.addEventListener('pointerdown', e=>{ e.preventDefault(); fn(e); });
tapEl($('bArc'), ()=>{ play('click'); showMap(); });
tapEl($('mapClose'), ()=>{ play('click'); $('arcMap').hidden = true; });
tapEl($('mapFree'), ()=>{ play('click'); $('arcMap').hidden = true; exitArcade(); });
tapEl($('bMap'), ()=>{ play('click'); showMap(); });
tapEl($('bRetry'), ()=>{ play('click'); loadLevel(ARC.n); });
tapEl($('dMap'), ()=>{ play('click'); showMap(); });
tapEl($('dRetry'), ()=>{ play('click'); loadLevel(ARC.n); });
tapEl($('dNext'), ()=>{ play('click'); loadLevel(Math.min(ARC.n + 1, LEVELS.length - 1)); });

// for testing in the browser console
window.__arcade = {ARC, LEVELS, genLevel, loadLevel, exitArcade, showMap, starsNow, connected, CODE};
};
