// Pocket Pals: Island Puzzles - the big-screen game. Phones join by QR and become controllers (see pad.html).
import * as THREE from "three";
import { cute } from "./cute.js";
import { LEVELS, PAR } from "./levels.js";
import { parse, newState, clone, moveAll, gateOpen, pressed, solved } from "./logic.js";
import { host } from "./net.js";

// ------------------------------------------------------------------ sound (all synthesized, no files)
let AC = null, master = null, musicOn = true, musicT = 0, beat = 0;
function unlock() { if (!AC) { AC = new AudioContext(); master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination); } if (AC.state === "suspended") AC.resume(); }
function tone(f, d, type = "sine", g = 0.12, slide = 0, delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay, o = AC.createOscillator(), v = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, f + slide), t + d);
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(v); v.connect(master); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, g = 0.2, freq = 900, delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay, b = AC.createBuffer(1, AC.sampleRate * d, AC.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), v = AC.createGain(); s.buffer = b; f.type = "lowpass"; f.frequency.value = freq; v.gain.value = g;
  s.connect(f); f.connect(v); v.connect(master); s.start(t);
}
const SFX = {
  step: () => tone(480 + Math.random() * 80, 0.05, "triangle", 0.035),
  bump: () => tone(120, 0.08, "sine", 0.08),
  push: () => { tone(150, 0.12, "square", 0.05, -50); noise(0.08, 0.06, 500); },
  slide: () => tone(700, 0.25, "sine", 0.035, 500),
  splash: () => { noise(0.45, 0.3, 1200); tone(300, 0.2, "sine", 0.06, -200, 0.05); },
  star: () => [988, 1319, 1760].forEach((f, i) => tone(f, 0.16, "triangle", 0.1, 0, i * 0.06)),
  gate: (open) => { tone(open ? 392 : 523, 0.14, "square", 0.045); tone(open ? 523 : 392, 0.18, "square", 0.045, 0, 0.1); },
  portal: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, "sine", 0.07, 0, i * 0.07)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.6 : 0.16, "triangle", 0.12, 0, [0, 0.12, 0.24, 0.36, 0.5, 0.62][i])),
  join: () => { tone(660, 0.1, "triangle", 0.1); tone(990, 0.15, "triangle", 0.1, 0, 0.1); },
  undo: () => tone(700, 0.1, "sine", 0.06, -350),
};
const SCALE = [0, 2, 4, 7, 9], CHORDS = [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]];
function music(dt) {
  if (!AC || !musicOn) return; musicT -= dt; if (musicT > 0) return; musicT = 0.3;
  const ch = CHORDS[Math.floor(beat / 8) % 4], base = 262;
  if (beat % 4 === 0) tone(base / 2 * 2 ** (ch[0] / 12), 0.5, "sine", 0.035);
  if (Math.random() < 0.55) { const n = SCALE[Math.floor(Math.random() * 5)] + 12 * (Math.random() < 0.3); tone(base * 2 ** ((n + ch[0]) / 12), 0.22, "triangle", 0.022); }
  beat++;
}

// ------------------------------------------------------------------ renderer, scene, sky, sea
const app = document.getElementById("app");
const R = new THREE.WebGLRenderer({ antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; app.appendChild(R.domElement);
const scene = new THREE.Scene();
const tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
scene.background = tex(4, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#5fb8ff"); g.addColorStop(0.55, "#bfe6ff"); g.addColorStop(1, "#fff1db"); x.fillStyle = g; x.fillRect(0, 0, w, h); });
scene.fog = new THREE.Fog(0xcfeaff, 28, 70);
const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xe8f6ff, 0x6f9a55, 1.25));
const sun = new THREE.DirectionalLight(0xfff3dd, 2.0); sun.position.set(5, 12, 7); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const seaGeo = new THREE.PlaneGeometry(120, 120, 60, 60); seaGeo.rotateX(-Math.PI / 2);
const sea = new THREE.Mesh(seaGeo, new THREE.MeshStandardMaterial({ color: 0x48c2ee, roughness: 0.25, metalness: 0.1, flatShading: true }));
sea.position.y = -1.5; sea.receiveShadow = true; scene.add(sea);
const seaY = seaGeo.attributes.position.array.slice();
const clouds = new THREE.Group(); scene.add(clouds);
const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
for (let k = 0; k < 9; k++) { const c = new THREE.Group(); for (let q = 0; q < 4; q++) { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), white); s.scale.setScalar(0.9 + Math.random() * 0.9); s.position.set(q * 1.2 - 1.8, Math.random() * 0.5, Math.random() * 0.6); c.add(s); }
  const a = k / 9 * Math.PI * 2; c.position.set(Math.cos(a) * (22 + Math.random() * 8), 4 + Math.random() * 5, Math.sin(a) * (22 + Math.random() * 8) - 8); c.userData.v = 0.2 + Math.random() * 0.3; clouds.add(c); }

// ------------------------------------------------------------------ particles
const PMAX = 900, pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pVel = new Float32Array(PMAX * 3), pLife = new Float32Array(PMAX), pG = new Float32Array(PMAX);
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
const dot = tex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "#fff"); g.addColorStop(0.5, "rgba(255,255,255,0.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const parts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.2, map: dot, vertexColors: true, transparent: true, depthWrite: false }));
parts.frustumCulled = false; scene.add(parts); let pNext = 0;
function emit(p, n, color, spd = 2, up = 2, life = 0.8, grav = 6) {
  const cs = Array.isArray(color) ? color : [color];
  for (let k = 0; k < n; k++) { const i = pNext++ % PMAX, c = new THREE.Color(cs[k % cs.length]);
    pPos.set([p.x, p.y, p.z], i * 3); pCol.set([c.r, c.g, c.b], i * 3);
    pVel.set([(Math.random() - 0.5) * spd, Math.random() * up, (Math.random() - 0.5) * spd], i * 3); pLife[i] = life * (0.6 + Math.random() * 0.6); pG[i] = grav; }
}
function stepParts(dt) {
  for (let i = 0; i < PMAX; i++) { if (pLife[i] <= 0) { pPos[i * 3 + 1] = -99; continue; }
    pLife[i] -= dt; pVel[i * 3 + 1] -= pG[i] * dt; for (let a = 0; a < 3; a++) pPos[i * 3 + a] += pVel[i * 3 + a] * dt; }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
}

// ------------------------------------------------------------------ materials + props
const M = (c, r = 0.75, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
const MAT = {
  grass: [M(0x93d66b), M(0x86ca60)], ice: M(0xc8f2ff, 0.08, { metalness: 0.15 }), dirt: M(0xb07a4a, 0.95), rock2: M(0x8b5e3c, 1),
  water: new THREE.MeshStandardMaterial({ color: 0x3fb6f0, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 }),
  trunk: M(0x8a5a30), leaf: [M(0x4fb84a), M(0x5cc85a), M(0x3fa84a)], stone: new THREE.MeshStandardMaterial({ color: 0xa3abbd, roughness: 0.9, flatShading: true }),
  post: M(0x9a6bff, 0.5), bar: M(0xffb84d, 0.5), plate: M(0xff6b8b, 0.4), plateRim: M(0xffffff, 0.5),
  star: new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0xb07800, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.3 }),
  ring: new THREE.MeshStandardMaterial({ color: 0x9a9aaa, emissive: 0x000000, roughness: 0.4, metalness: 0.2 }),
};
const FLOWER = [0xff7aa2, 0xffffff, 0xffd23c, 0xc58bff];
const wood = tex(128, 128, (x, w, h) => { x.fillStyle = "#d39552"; x.fillRect(0, 0, w, h); x.strokeStyle = "#a8682f"; x.lineWidth = 4;
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(0, i * 32); x.lineTo(w, i * 32); x.stroke(); }
  x.lineWidth = 12; x.strokeStyle = "#8a5226"; x.strokeRect(6, 6, w - 12, h - 12); x.beginPath(); x.moveTo(12, 12); x.lineTo(w - 12, h - 12); x.stroke(); });
const crateMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.8 });
const swirl = tex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, "#ffffff"); g.addColorStop(0.4, "#b98bff"); g.addColorStop(1, "#4db5ff"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = "rgba(255,255,255,0.7)"; x.lineWidth = 5; for (let k = 0; k < 4; k++) { x.beginPath(); for (let a = 0; a < 7; a += 0.1) { const r = a * 8; x.lineTo(64 + Math.cos(a + k * 1.57) * r, 64 + Math.sin(a + k * 1.57) * r); } x.stroke(); } });
const starShape = (() => { const s = new THREE.Shape(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.14 : 0.32, a = k / 10 * Math.PI * 2 + Math.PI / 2; k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return s; })();
const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 }); starGeo.center();
const BOX = new THREE.BoxGeometry(1, 1, 1);
const mesh = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = shadow; m.receiveShadow = true; return m; };
const SPH = new THREE.SphereGeometry(1, 16, 12), CYL = new THREE.CylinderGeometry(1, 1, 1, 16);

// ------------------------------------------------------------------ game state
const KINDS = ["chick", "kitty", "panda", "froggy"], COLORS = ["#ff5a6e", "#4db5ff", "#ffd23c", "#7be07b"];
const EMOJI = { chick: "🐥", kitty: "🐱", panda: "🐼", froggy: "🐸" };
const NAMES = { chick: "Chiku", kitty: "Mimi", panda: "Momo", froggy: "Toto" };
let world = null, L = null, st = null, hist = [], lv = 0, phase = "menu", pals = [], crates = [], stars = new Map(), plates = new Map(), doors = new Map(), waters = [], portals = [];
let center = new THREE.Vector3(), camPos = new THREE.Vector3(0, 10, 10), camLook = new THREE.Vector3(), timers = [], clock = 0, winAt = 0, wasGate = false, wasPortal = false;
const slots = [null, null, null, null];           // phone players: {id, send}
const best = JSON.parse(localStorage.getItem("sp_best") || "{}");
const palCount = () => Math.max(1, slots.reduce((m, s, i) => (s ? i + 1 : m), 0));
const at = (i) => new THREE.Vector3((i % L.w) - center.x, 0, Math.floor(i / L.w) - center.z);
const later = (d, fn) => timers.push({ t: clock + d, fn });

function build(idx) {
  if (world) scene.remove(world);
  world = new THREE.Group(); scene.add(world);
  lv = idx; L = parse(LEVELS[idx]); st = newState(L); hist = []; timers = [];
  center.set((L.w - 1) / 2, 0, (L.h - 1) / 2);
  crates = []; stars = new Map(); plates = new Map(); doors = new Map(); waters = []; portals = [];
  const T = (x, y) => (x < 0 || y < 0 || x >= L.w || y >= L.h ? "void" : L.T[y * L.w + x]);
  for (let i = 0; i < L.T.length; i++) {
    const t = L.T[i]; if (t === "void") continue;
    const x = i % L.w, y = Math.floor(i / L.w), p = at(i), hsh = (x * 7349 + y * 1931 + idx * 31) % 97;
    if (t === "water") {
      world.add(mesh(BOX, MAT.dirt, p.x, -0.95, p.z, 1, 1.1, 1, false));
      const w = mesh(BOX, MAT.water, p.x, -0.3, p.z, 1, 0.12, 1, false); w.castShadow = false; world.add(w); waters.push({ m: w, i });
      continue;
    }
    world.add(mesh(BOX, MAT.dirt, p.x, -0.62, p.z, 1, 1.0, 1, false));
    world.add(mesh(BOX, t === "ice" ? MAT.ice : MAT.grass[(x + y) % 2], p.x, -0.07, p.z, 1, 0.14, 1, false));
    if (t === "wall") {
      const edge = ["void", "water"].includes(T(x - 1, y)) || ["void", "water"].includes(T(x + 1, y)) || ["void", "water"].includes(T(x, y - 1)) || ["void", "water"].includes(T(x, y + 1)) || x === 0 || y === 0 || x === L.w - 1 || y === L.h - 1;
      const kind = y >= L.h - 2 ? (hsh % 3 === 0 ? "rock" : "bush") : edge ? (hsh % 3 === 0 ? "bush" : "tree") : (hsh % 2 ? "rock" : "bush");
      if (kind === "tree") { world.add(mesh(CYL, MAT.trunk, p.x, 0.3, p.z, 0.1, 0.6, 0.1)); world.add(mesh(SPH, MAT.leaf[hsh % 3], p.x, 0.85, p.z, 0.42, 0.48, 0.42)); world.add(mesh(SPH, MAT.leaf[(hsh + 1) % 3], p.x + 0.12, 1.15, p.z + 0.05, 0.28, 0.3, 0.28)); }
      else if (kind === "rock") { const r = mesh(new THREE.DodecahedronGeometry(0.42, 0), MAT.stone, p.x, 0.3, p.z, 1, 0.85, 1); r.rotation.set(hsh, hsh * 2, 0); world.add(r); }
      else for (let q = 0; q < 3; q++) world.add(mesh(SPH, MAT.leaf[(hsh + q) % 3], p.x + (q - 1) * 0.22, 0.25 + (q % 2) * 0.08, p.z + (q % 2 ? -0.1 : 0.12), 0.27, 0.27, 0.27));
    }
    if (t === "floor" && hsh % 9 === 0 && !L.boxes.includes(i) && !L.stars.includes(i)) for (let q = 0; q < 3; q++)
      world.add(mesh(SPH, new THREE.MeshStandardMaterial({ color: FLOWER[(hsh + q) % 4], roughness: 0.6 }), p.x + (Math.random() - 0.5) * 0.7, 0.05, p.z + (Math.random() - 0.5) * 0.7, 0.06, 0.06, 0.06, false));
    if (t === "plate") { const g = new THREE.Group(); g.position.copy(p); g.add(mesh(CYL, MAT.plateRim, 0, 0.03, 0, 0.42, 0.06, 0.42)); const top = mesh(CYL, MAT.plate.clone(), 0, 0.09, 0, 0.34, 0.08, 0.34); g.add(top); world.add(g); plates.set(i, top); }
    if (t === "door") {
      const g = new THREE.Group(); g.position.copy(p); const side = ["wall"].includes(T(x, y - 1)) && ["wall"].includes(T(x, y + 1)) && !(T(x - 1, y) === "wall"); if (side) g.rotation.y = Math.PI / 2;
      for (const s of [-1, 1]) g.add(mesh(CYL, MAT.post, s * 0.44, 0.5, 0, 0.08, 1.0, 0.08));
      const bars = new THREE.Group(); for (let q = 0; q < 4; q++) bars.add(mesh(BOX, MAT.bar, -0.3 + q * 0.2, 0.42, 0, 0.09, 0.8, 0.09)); bars.add(mesh(BOX, MAT.bar, 0, 0.62, 0, 0.82, 0.1, 0.1)); bars.add(mesh(BOX, MAT.bar, 0, 0.25, 0, 0.82, 0.1, 0.1));
      g.add(bars); world.add(g); doors.set(i, bars);
    }
    if (t === "goal") {
      const g = new THREE.Group(); g.position.copy(p); g.add(mesh(CYL, MAT.stone, 0, 0.05, 0, 0.45, 0.1, 0.45));
      const ring = mesh(new THREE.TorusGeometry(0.38, 0.07, 12, 40), MAT.ring.clone(), 0, 0.55, 0); g.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.33, 32), new THREE.MeshBasicMaterial({ map: swirl, transparent: true, opacity: 0.2, side: THREE.DoubleSide })); disc.position.y = 0.55; g.add(disc);
      world.add(g); portals.push({ g, ring, disc, i });
    }
  }
  for (const i of L.stars) { const s = mesh(starGeo, MAT.star, at(i).x, 0.5, at(i).z); world.add(s); stars.set(i, s); }
  L.boxes.forEach((i) => { const c = mesh(BOX, crateMat, at(i).x, 0.39, at(i).z, 0.78, 0.78, 0.78); world.add(c); crates.push({ m: c, q: [] }); });
  pals = st.players.map((i, k) => {
    const a = cute({ scene: world, rng: Math.random }, KINDS[k], { color: COLORS[k], scale: 0.56 });
    a.obj.position.copy(at(i)); a.obj.rotation.y = 0; return { a, q: [], buf: null, k };
  });
  wasGate = gateOpen(L, st); wasPortal = false;
  fitCamera(true); hud();
}

function fitCamera(snap) {
  const asp = innerWidth / innerHeight, el = 0.98, vf = THREE.MathUtils.degToRad(cam.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * asp);
  const dW = (L.w * 0.56 + 0.6) / Math.tan(hf / 2), dD = (L.h * 0.62 * Math.sin(el) + 1.4) / Math.tan(vf / 2);
  const d = Math.max(dW, dD) * 1.03;
  camLook.set(0, 0, 0.35); camPos.set(0, Math.sin(el) * d, Math.cos(el) * d + 0.35);
  if (snap) { cam.position.copy(camPos); cam.lookAt(camLook); }
  sun.position.set(5, 12, 7); sun.target.position.set(0, 0, 0);
}

// sync visuals instantly to the logic state (after undo / restart)
function snap() {
  timers = [];
  st.players.forEach((i, k) => { const p = pals[k]; if (!p) return; p.q = []; p.buf = null; p.a.obj.position.copy(at(i)); p.a.pose = "idle"; });
  st.boxes.forEach((b, k) => { const c = crates[k]; c.q = []; if (b >= 0) c.m.position.set(at(b).x, 0.39, at(b).z); else { const w = -1 - b; c.m.position.set(at(w).x, -0.39, at(w).z); } });
  for (const [i, s] of stars) { s.visible = st.stars.has(i); s.scale.setScalar(1); }
  wasGate = gateOpen(L, st); wasPortal = st.stars.size === 0;
}

// ------------------------------------------------------------------ moves
const YAW = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
let gbuf = null;
const DSPLIT = { 1: [["up", "down", "left", "right"]], 2: [["up", "down"], ["left", "right"]], 3: [["up"], ["down"], ["left", "right"]], 4: [["up"], ["down"], ["left"], ["right"]] };
const ARW = { up: "↑", down: "↓", left: "←", right: "→" };
function dirsOf(k) { const act = slots.map((s, i) => (s ? i : -1)).filter((i) => i >= 0), j = act.indexOf(k); return j < 0 ? [] : DSPLIT[act.length][j]; }
function sendDirs() { slots.forEach((s, k) => s && s.send({ t: "dirs", dirs: dirsOf(k) })); players(); }
function tryMove(k, d) {
  if (phase !== "play") return;
  if (k >= 0 && !dirsOf(k).includes(d)) { buzz(k, 80); return; }
  if (pals.some((p) => p.q.length)) { gbuf = [k, d]; return; }
  const T = clone(st), rs = moveAll(L, T, d);
  pals.forEach((p) => (p.yaw = YAW[d]));
  if (!rs) { SFX.bump(); pals.forEach((p) => p.a.land(0.5)); if (k >= 0) buzz(k, 25); return; }
  const before = st; hist.push(st); st = T;
  const STEP = 0.14, SL = 0.08; let tEnd = 0;
  rs.forEach((r, n0) => {
    const p = pals[r.p];
    r.path.forEach((i, n) => { const slide = n > 0; p.q.push({ to: at(i), d: slide ? SL : STEP, pose: slide ? "jump" : "walk", sfx: n === 0 ? (r.box ? "push" : n0 === 0 ? "step" : null) : null }); });
    if (r.slide) SFX.slide();
    if (r.box) {
      const c = crates[r.box.id];
      r.box.path.forEach((i, n) => c.q.push({ to: new THREE.Vector3(at(i).x, 0.39, at(i).z), d: n === 0 ? STEP : SL }));
      if (r.fill >= 0) { const w = at(r.fill); c.q.push({ to: new THREE.Vector3(w.x, -0.39, w.z), d: 0.35, splash: true }); }
    }
    r.stars.forEach((i) => { const n = r.path.indexOf(i); later(STEP + Math.max(0, n) * SL, () => grabStar(i, r.p)); });
    tEnd = Math.max(tEnd, STEP + (r.path.length - 1) * SL);
  });
  pals.forEach((p, j) => { if (!rs.some((r) => r.p === j)) p.a.land(0.45); });
  hud();
  if (rs.win) later(tEnd + 0.15, () => win());
  else if (L.goals.some((g) => T.players.includes(g) && !before.players.includes(g))) later(tEnd, () => SFX.star());
}
function grabStar(i, k) {
  const s = stars.get(i); if (!s) return; SFX.star(); buzz(k, 40);
  emit(s.position, 30, [0xffd23c, 0xffffff, 0xffa23c], 3, 3, 0.9, 5); s.userData.pop = 1;
  hud();
}
function undo() { if (phase !== "play" || !hist.length) return; st = hist.pop(); snap(); SFX.undo(); hud(); }
function restart() { if (phase !== "play" && phase !== "win") return; build(lv); phase = "play"; show("play"); SFX.undo(); }
function win() {
  phase = "win"; winAt = clock; SFX.win(); buzzAll(200);
  const crowns = st.moves <= PAR[lv] ? 3 : st.moves <= Math.ceil(PAR[lv] * 1.5) ? 2 : 1;
  best[lv] = Math.max(best[lv] || 0, crowns); localStorage.setItem("sp_best", JSON.stringify(best));
  document.getElementById("winCrowns").innerHTML = [0, 1, 2].map((c) => `<span class="${c < crowns ? "on" : ""}">★</span>`).join("");
  document.getElementById("winText").textContent = `${st.moves} moves · par ${PAR[lv]}`;
  document.getElementById("winTitle").textContent = lv === LEVELS.length - 1 ? "ALL ISLANDS CLEAR!" : "ISLAND CLEAR!";
  document.getElementById("nextBtn").textContent = lv === LEVELS.length - 1 ? "Back to menu" : "Next island ▶";
  setTimeout(() => show("win"), 700); tell({ t: "phase", p: "win" });
}
function next() {
  if (phase === "win") { if (lv === LEVELS.length - 1) return menu(); build(lv + 1); phase = "play"; show("play"); tell({ t: "phase", p: "play" }); }
  else if (phase === "menu") start(firstOpen());
}
const firstOpen = () => { for (let i = 0; i < LEVELS.length; i++) if (!best[i]) return i; return 0; };
function start(i) { unlock(); build(i); phase = "play"; show("play"); tell({ t: "phase", p: "play" }); }
function menu() { phase = "menu"; build(firstOpen()); show("menu"); levelGrid(); tell({ t: "phase", p: "menu" }); }

// ------------------------------------------------------------------ phones
const ids = new Map();   // peer -> slot
function buzz(k, ms) { const s = slots[k]; if (s) s.send({ t: "buzz", ms }); }
function buzzAll(ms) { slots.forEach((s, k) => s && buzz(k, ms)); }
function tell(m) { slots.forEach((s) => s && s.send(m)); }
host((peer, m) => {
  const k = ids.get(peer); if (k === undefined) return;
  if (m.t === "mv") tryMove(k, m.d);
  if (m.t === "act") { if (m.a === "undo") undo(); if (m.a === "reset") restart(); if (m.a === "go") next(); if (m.a === "menu" && phase !== "menu") menu(); }
}, (peer, send, meta) => {
  let k = slots.findIndex((s) => s && s.id === meta.id);
  if (k < 0) k = slots.findIndex((s) => !s);
  if (k < 0) { send({ t: "full" }); return; }
  slots[k] = { id: meta.id, send }; ids.set(peer, k);
  send({ t: "you", k, kind: KINDS[k], name: NAMES[KINDS[k]], emoji: EMOJI[KINDS[k]], color: COLORS[k] }); send({ t: "phase", p: phase });
  SFX.join(); toast(`${EMOJI[KINDS[k]]} ${NAMES[KINDS[k]]} joined!`);
  sendDirs();
}, (peer) => {
  const k = ids.get(peer); ids.delete(peer); if (k === undefined) return;
  toast(`${NAMES[KINDS[k]]} left`); slots[k] = null; sendDirs();
}, (code) => {
  const url = new URL("pad.html?r=" + code, location.href).href;
  document.querySelectorAll(".code").forEach((e) => (e.textContent = code));
  document.querySelectorAll(".url").forEach((e) => (e.textContent = url.replace(/^https?:\/\//, "")));
  const qr = qrcode(0, "M"); qr.addData(url); qr.make();
  document.querySelectorAll(".qr").forEach((e) => (e.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 1, scalable: true })));
});

// ------------------------------------------------------------------ keyboard (pal 1 = arrows, pal 2 = WASD)
const KEYS = { ArrowUp: [0, "up"], ArrowDown: [0, "down"], ArrowLeft: [0, "left"], ArrowRight: [0, "right"], KeyW: [1, "up"], KeyS: [1, "down"], KeyA: [1, "left"], KeyD: [1, "right"] };
addEventListener("keydown", (e) => {
  unlock();
  if (KEYS[e.code]) { e.preventDefault(); tryMove(-1, KEYS[e.code][1]); }
  else if (e.code === "KeyZ" || e.code === "Backspace") undo();
  else if (e.code === "KeyR") restart();
  else if (e.code === "Enter" || e.code === "Space") next();
  else if (e.code === "Escape") menu();
  else if (e.code === "KeyM") { musicOn = !musicOn; toast(musicOn ? "Music on" : "Music off"); }
});
addEventListener("pointerdown", unlock);

// ------------------------------------------------------------------ HUD (HTML overlay)
const $ = (id) => document.getElementById(id);
function show(p) { document.body.dataset.phase = p; }
function hud() {
  if (!L) return;
  $("lvNum").textContent = `ISLAND ${lv + 1}/${LEVELS.length}`; $("lvName").textContent = LEVELS[lv].name; $("hint").textContent = LEVELS[lv].hint;
  $("starCount").textContent = `${L.goals.filter((g) => st.players.includes(g)).length}/${L.goals.length}`; $("moves").textContent = st.moves; $("par").textContent = PAR[lv];
}
function players() {
  const html = slots.map((s, k) => s ? `<div class="pl" style="--c:${COLORS[k]}">${EMOJI[KINDS[k]]} ${NAMES[KINDS[k]]} <b style="float:right">${dirsOf(k).map((d) => ARW[d]).join(" ")}</b></div>` : `<div class="pl empty">P${k + 1} · scan to join</div>`).join("");
  document.querySelectorAll(".players").forEach((e) => (e.innerHTML = html));
}
function levelGrid() {
  const open = firstOpen();
  $("levels").innerHTML = LEVELS.map((l, i) => { const ok = i <= Math.max(open, ...Object.keys(best).map((k) => +k + 1));
    return `<button class="lvl ${ok ? "" : "lock"}" data-i="${i}" ${ok ? "" : "disabled"}><b>${i + 1}</b><small>${l.name}</small><i>${best[i] ? "★".repeat(best[i]) + "☆".repeat(3 - best[i]) : ok ? "☆☆☆" : "🔒"}</i></button>`; }).join("");
  document.querySelectorAll(".lvl:not(.lock)").forEach((b) => (b.onclick = () => start(+b.dataset.i)));
}
let toastT = 0;
function toast(s) { const e = $("toast"); e.textContent = s; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 2200); }
$("playBtn").onclick = () => start(firstOpen());
$("nextBtn").onclick = () => next();
$("againBtn").onclick = () => restart();
$("menuBtn").onclick = () => menu();
$("undoBtn").onclick = () => undo();
$("resetBtn").onclick = () => restart();

// ------------------------------------------------------------------ main loop
function resize() { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); if (L) fitCamera(false); }
addEventListener("resize", resize); resize();
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  for (let i = timers.length - 1; i >= 0; i--) if (clock >= timers[i].t) { const f = timers[i].fn; timers.splice(i, 1); f(); }
  // pals: walk their queued path tiles
  for (const p of pals) {
    if (p.yaw !== undefined) { let d = p.yaw - p.a.obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.a.obj.rotation.y += d * Math.min(1, dt * 18); }
    const s = p.q[0];
    if (s) {
      if (!s.from) { s.from = p.a.obj.position.clone(); s.t = 0; if (s.sfx) SFX[s.sfx](); }
      s.t += dt; const k = Math.min(1, s.t / s.d), e = k * k * (3 - 2 * k);
      p.a.obj.position.lerpVectors(s.from, s.to, e); p.a.obj.position.y = s.pose === "walk" ? Math.sin(k * Math.PI) * 0.12 : 0;
      p.a.pose = s.pose;
      if (s.pose === "jump" && Math.random() < 0.5) emit(p.a.obj.position.clone().add(new THREE.Vector3(0, 0.05, 0)), 1, 0xffffff, 0.6, 0.6, 0.4, 2);
      if (k >= 1) { p.q.shift(); if (!p.q.length) { p.a.land(0.6); p.a.pose = "idle"; } }
    } else if (phase === "win") p.a.pose = "cheer";
    else if (phase === "play" && st && L.goals.includes(st.players[p.k])) p.a.pose = "sit";
    else p.a.pose = "idle";
    p.a.update(dt);
  }
  for (const c of crates) {
    const s = c.q[0]; if (!s) continue;
    if (!s.from) { s.from = c.m.position.clone(); s.t = 0; }
    s.t += dt; const k = Math.min(1, s.t / s.d); c.m.position.lerpVectors(s.from, s.to, s.splash ? k * k : k * k * (3 - 2 * k));
    if (k >= 1) { c.q.shift(); if (s.splash) { SFX.splash(); emit(s.to.clone().setY(0.1), 45, [0xffffff, 0x8fdcff, 0x3fb6f0], 3, 4, 0.9, 9); } }
  }
  if (st && L) {
    const g = gateOpen(L, st);
    if (g !== wasGate) { SFX.gate(g); wasGate = g; if (g) toast("Gate open!"); }
    for (const [i, bars] of doors) { const open = g || st.players.includes(i); bars.position.y += ((open ? -0.95 : 0) - bars.position.y) * Math.min(1, dt * 10); }
    for (const [i, top] of plates) { const on = pressed(L, st, i); top.position.y += ((on ? 0.045 : 0.09) - top.position.y) * Math.min(1, dt * 14); top.material.color.setHex(on ? 0x5be37a : 0xff6b8b); top.material.emissive.setHex(on ? 0x1f8a3a : 0x000000); }
    for (const [i, s] of stars) {
      if (s.userData.pop) { s.userData.pop += dt * 3; s.position.y = 0.5 + s.userData.pop * 0.6; s.scale.setScalar(Math.max(0.01, 1.4 - s.userData.pop * 0.5)); s.rotation.y += dt * 20; if (s.userData.pop > 2.6) { s.visible = false; s.userData.pop = 0; s.position.y = 0.5; } }
      else { s.rotation.y = clock * 2 + i; s.position.y = 0.5 + Math.sin(clock * 3 + i) * 0.06; }
    }
    for (const pt of portals) {
      const on = st.players.includes(pt.i);
      pt.ring.material.color.setHSL(on ? (clock * 0.4) % 1 : 0.75, on ? 0.9 : 0.5, on ? 0.6 : 0.7); pt.ring.material.emissive.setHSL((clock * 0.4) % 1, 0.9, on ? 0.3 : 0.08);
      pt.disc.material.opacity = on ? 0.95 : 0.55; pt.disc.rotation.z -= dt * (on ? 5 : 1); pt.g.rotation.y = Math.sin(clock + pt.i) * 0.15;
      if (on && Math.random() < 0.25) emit(pt.g.position.clone().setY(0.55 + Math.random() * 0.3), 1, [0xffffff, 0xc58bff, 0x9fd8ff], 0.8, 1.2, 0.8, -0.5);
    }
    for (const w of waters) w.m.position.y = -0.3 + Math.sin(clock * 2 + w.i) * 0.025;
  }
  if (phase === "win" && clock - winAt < 2.5 && Math.random() < 0.6) { const p = pals[Math.floor(Math.random() * pals.length)]; emit(p.a.obj.position.clone().setY(1.2), 6, [0xff5a6e, 0x4db5ff, 0xffd23c, 0x7be07b, 0xc58bff], 4, 5, 1.2, 6); }
  // sea waves + clouds
  const a = seaGeo.attributes.position.array; for (let i = 0; i < a.length; i += 3) a[i + 1] = Math.sin(seaY[i] * 0.4 + clock * 1.2) * 0.12 + Math.cos(seaY[i + 2] * 0.5 + clock) * 0.1; seaGeo.attributes.position.needsUpdate = true;
  for (const c of clouds.children) { c.position.x += c.userData.v * dt; if (c.position.x > 34) c.position.x = -34; }
  if (gbuf && !pals.some((p) => p.q.length)) { const b = gbuf; gbuf = null; tryMove(b[0], b[1]); }
  stepParts(dt); music(dt);
  // camera: gentle drift in play, slow orbit on the menu
  if (phase === "menu") { const r = Math.hypot(camPos.y, camPos.z), ang = clock * 0.15; cam.position.lerp(new THREE.Vector3(Math.sin(ang) * r * 0.55, camPos.y * 0.85, Math.cos(ang) * r * 0.75), 0.03); }
  else cam.position.lerp(new THREE.Vector3(camPos.x + Math.sin(clock * 0.4) * 0.25, camPos.y, camPos.z), 0.06);
  cam.lookAt(camLook);
  R.render(scene, cam);
  requestAnimationFrame(loop);
}
players(); menu(); requestAnimationFrame(loop);
window.PP = { tryMove, undo, restart, start, next, get st() { return st; }, get phase() { return phase; } };
