// TURBO PALS RALLY - kart racing on the big screen, phones are steering wheels (tilt) + pedals. 1-4 players + AI.
import * as THREE from "three";
import { cute } from "./cute.js";
import { host } from "./net.js";

const LAPS = 3, M = 800, W = 14, NCARS = 6;
const TRACKS = [
  { name: "Sunny Loop", seed: 7, R: 70, wob: 0.3, ground: "#7cc85a", speck: [60, 150, 40], sky: ["#5fb8ff", "#bfe6ff", "#fff1db"], fog: 0xcfeaff, deco: "tree" },
  { name: "Desert Dash", seed: 21, R: 82, wob: 0.36, ground: "#e8c27a", speck: [200, 150, 80], sky: ["#ff9f5f", "#ffd9a0", "#fff4e0"], fog: 0xffe2b8, deco: "cactus" },
  { name: "Snow Rush", seed: 5, R: 76, wob: 0.42, ground: "#eef6ff", speck: [190, 210, 235], sky: ["#7fbaff", "#d8ecff", "#ffffff"], fog: 0xe4f1ff, deco: "pine" },
];
const KINDS = ["chick", "kitty", "panda", "froggy", "fox", "bear"], COLORS = ["#ff4757", "#3d9bff", "#ffc41f", "#33d17a", "#a66bff", "#ff8a2b"];
const NAMES = { chick: "Chiku", kitty: "Mimi", panda: "Momo", froggy: "Toto", fox: "Foxy", bear: "Coco" };
const EMOJI = { chick: "🐥", kitty: "🐱", panda: "🐼", froggy: "🐸", fox: "🦊", bear: "🐻" };

// ------------------------------------------------------------------ sound
let AC = null, master = null, eng = null, engG = null, scr = null, scrG = null;
function unlock() {
  if (!AC) {
    AC = new AudioContext(); master = AC.createGain(); master.gain.value = 0.8; master.connect(AC.destination);
    eng = AC.createOscillator(); eng.type = "sawtooth"; const lp = AC.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; engG = AC.createGain(); engG.gain.value = 0;
    eng.connect(lp); lp.connect(engG); engG.connect(master); eng.start();
    const b = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), ch = b.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    scr = AC.createBufferSource(); scr.buffer = b; scr.loop = true; const bp = AC.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2400; bp.Q.value = 3; scrG = AC.createGain(); scrG.gain.value = 0;
    scr.connect(bp); bp.connect(scrG); scrG.connect(master); scr.start();
  }
  if (AC.state === "suspended") AC.resume();
}
function tone(f, d, type = "sine", g = 0.12, slide = 0, delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay, o = AC.createOscillator(), v = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, f + slide), t + d);
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(v); v.connect(master); o.start(t); o.stop(t + d + 0.02);
}
const SFX = {
  beep: (hi) => tone(hi ? 880 : 440, hi ? 0.6 : 0.25, "square", 0.08),
  bump: () => { tone(90, 0.15, "sine", 0.18, -40); tone(220, 0.06, "square", 0.04); },
  boost: () => tone(300, 0.5, "sawtooth", 0.06, 700),
  nitro: () => tone(200, 0.4, "sawtooth", 0.05, 500),
  lap: () => [784, 988].forEach((f, i) => tone(f, 0.15, "triangle", 0.1, 0, i * 0.1)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.7 : 0.16, "triangle", 0.12, 0, [0, 0.12, 0.24, 0.36, 0.5, 0.62][i])),
  join: () => { tone(660, 0.1, "triangle", 0.1); tone(990, 0.15, "triangle", 0.1, 0, 0.1); },
};

// ------------------------------------------------------------------ renderer + world
const R = new THREE.WebGLRenderer({ antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; document.getElementById("app").appendChild(R.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.5, 600);
const tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x6f8a55, 1.2));
const sun = new THREE.DirectionalLight(0xfff1dd, 2.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 }); sun.shadow.bias = -0.0005; scene.add(sun, sun.target);
const M_ = (c, r = 0.6, e = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...e });
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 18), SPH = new THREE.SphereGeometry(1, 16, 12);
const mesh = (g, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; return o; };

// particles
const PMAX = 1500, pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pVel = new Float32Array(PMAX * 3), pLife = new Float32Array(PMAX);
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
const dot = tex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const parts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.9, map: dot, vertexColors: true, transparent: true, depthWrite: false })); parts.frustumCulled = false; scene.add(parts);
let pN = 0; const tmpC = new THREE.Color();
function emit(x, y, z, n, col, spd = 2, up = 1, life = 0.7) { for (let k = 0; k < n; k++) { const i = pN++ % PMAX; tmpC.set(Array.isArray(col) ? col[k % col.length] : col); pPos.set([x, y, z], i * 3); pCol.set([tmpC.r, tmpC.g, tmpC.b], i * 3); pVel.set([(Math.random() - 0.5) * spd, Math.random() * up, (Math.random() - 0.5) * spd], i * 3); pLife[i] = life * (0.6 + Math.random() * 0.6); } }
function stepParts(dt) { for (let i = 0; i < PMAX; i++) { if (pLife[i] <= 0) { pPos[i * 3 + 1] = -99; continue; } pLife[i] -= dt; for (let a = 0; a < 3; a++) pPos[i * 3 + a] += pVel[i * 3 + a] * dt; } pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; }

// ------------------------------------------------------------------ track
let world = null, P = [], RT = [], TG = [], track = null, pads = [], bounds = null, ti = 0;
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function buildTrack(k) {
  ti = k; track = TRACKS[k]; if (world) scene.remove(world); world = new THREE.Group(); scene.add(world);
  const r = rng(track.seed), n = 11, pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + (r() - 0.5) * 0.25, rad = track.R * (1 + (r() - 0.5) * 2 * track.wob); pts.push(new THREE.Vector3(Math.cos(a) * rad * 1.3, 0, Math.sin(a) * rad)); }
  const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal"), sp = curve.getSpacedPoints(M);
  P = sp.slice(0, M); TG = []; RT = [];
  for (let i = 0; i < M; i++) { const t = P[(i + 1) % M].clone().sub(P[(i - 1 + M) % M]).normalize(); TG.push(t); RT.push(new THREE.Vector3(-t.z, 0, t.x)); }
  bounds = new THREE.Box3().setFromPoints(P);
  scene.background = tex(4, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); track.sky.forEach((c, i) => g.addColorStop(i / 2, c)); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  scene.fog = new THREE.Fog(track.fog, 120, 330);
  // ground
  const gt = tex(256, 256, (x, w, h) => { x.fillStyle = track.ground; x.fillRect(0, 0, w, h); const s = track.speck; for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(${s[0] + Math.random() * 40},${s[1] + Math.random() * 40},${s[2] + Math.random() * 40},.45)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 4); } });
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(60, 60);
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; world.add(gr);
  // road + curbs as ribbons
  const asphalt = tex(128, 256, (x, w, h) => { x.fillStyle = "#4a4d57"; x.fillRect(0, 0, w, h); for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},255,.05)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    x.fillStyle = "#fff"; x.fillRect(4, 0, 5, h); x.fillRect(w - 9, 0, 5, h); x.fillStyle = "#ffd23c"; x.fillRect(w / 2 - 3, 0, 6, h / 2); });
  asphalt.wrapT = THREE.RepeatWrapping;
  const curbT = tex(16, 64, (x, w, h) => { x.fillStyle = "#ff3b4e"; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h / 2); }); curbT.wrapT = THREE.RepeatWrapping;
  const ribbon = (a, b, y, mat, vs) => { const pos = [], uv = [], idx = []; let dist = 0;
    for (let i = 0; i <= M; i++) { const j = i % M; if (i) dist += P[j].distanceTo(P[i - 1]); const L = P[j].clone().addScaledVector(RT[j], a), Rr = P[j].clone().addScaledVector(RT[j], b);
      pos.push(L.x, y, L.z, Rr.x, y, Rr.z); uv.push(0, dist / vs, 1, dist / vs); if (i < M) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; world.add(m); };
  ribbon(-W / 2, W / 2, 0.05, new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.85, side: THREE.DoubleSide }), 12);
  ribbon(-W / 2 - 1.3, -W / 2, 0.08, new THREE.MeshStandardMaterial({ map: curbT, roughness: 0.6, side: THREE.DoubleSide }), 4);
  ribbon(W / 2, W / 2 + 1.3, 0.08, new THREE.MeshStandardMaterial({ map: curbT, roughness: 0.6, side: THREE.DoubleSide }), 4);
  // start line + arch
  const chk = tex(64, 16, (x) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#fff"; x.fillRect(i * 4, j * 4, 4, 4); } });
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(W, 2.2), new THREE.MeshStandardMaterial({ map: chk })); sl.rotation.x = -Math.PI / 2; sl.rotation.z = Math.atan2(TG[0].x, TG[0].z) + Math.PI / 2 * 0; sl.position.copy(P[0]).setY(0.1);
  sl.rotation.set(-Math.PI / 2, 0, -Math.atan2(TG[0].x, TG[0].z)); world.add(sl);
  const arch = new THREE.Group(); arch.position.copy(P[0]); arch.rotation.y = Math.atan2(TG[0].x, TG[0].z);
  for (const s of [-1, 1]) arch.add(mesh(CYL, M_(0xffffff), s * (W / 2 + 1.5), 4, 0, 0.5, 8, 0.5));
  const ban = new THREE.Mesh(new THREE.BoxGeometry(W + 4, 2.2, 0.5), [M_(0xff3b4e), M_(0xff3b4e), M_(0xff3b4e), M_(0xff3b4e),
    new THREE.MeshStandardMaterial({ map: tex(512, 80, (x, w, h) => { x.fillStyle = "#ff3b4e"; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; x.font = "bold 58px Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("TURBO PALS", w / 2, h / 2 + 3); }) }), M_(0xff3b4e)]);
  ban.position.y = 8.6; ban.castShadow = true; arch.add(ban); arch.children[2].material[5] = arch.children[2].material[4]; world.add(arch);
  // grandstand with crowd
  const crowd = tex(256, 64, (x, w, h) => { x.fillStyle = "#6a5acd"; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { x.fillStyle = ["#ff7aa2", "#ffd23c", "#4db5ff", "#7be07b", "#fff", "#ff9a3c"][i % 6]; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 3, 0, 7); x.fill(); } });
  const gs = new THREE.Group(); gs.position.copy(P[12]).addScaledVector(RT[12], W / 2 + 9); gs.rotation.y = Math.atan2(TG[12].x, TG[12].z) - Math.PI / 2;
  for (let s = 0; s < 4; s++) { const st = new THREE.Mesh(new THREE.BoxGeometry(24, 1.2, 2), [M_(0xdddddd), M_(0xdddddd), M_(0xdddddd), M_(0xdddddd), new THREE.MeshStandardMaterial({ map: crowd }), M_(0xdddddd)]); st.position.set(0, 0.6 + s * 1.2, s * 2); st.castShadow = true; gs.add(st); }
  world.add(gs);
  // boost pads
  const chev = tex(64, 64, (x, w, h) => { x.fillStyle = "#ffb000"; x.fillRect(0, 0, w, h); x.strokeStyle = "#fff"; x.lineWidth = 7; for (let k = 0; k < 2; k++) { x.beginPath(); x.moveTo(10, 44 - k * 22); x.lineTo(32, 26 - k * 22); x.lineTo(54, 44 - k * 22); x.stroke(); } });
  pads = [];
  for (const f of [0.22, 0.47, 0.71, 0.9]) { const i = Math.floor(M * f), off = (r() - 0.5) * 6, p = P[i].clone().addScaledVector(RT[i], off);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4), new THREE.MeshStandardMaterial({ map: chev, emissive: 0xff8800, emissiveIntensity: 0.6 })); m.rotation.set(-Math.PI / 2, 0, -Math.atan2(TG[i].x, TG[i].z) + Math.PI); m.position.copy(p).setY(0.12); world.add(m); pads.push({ p, m }); }
  // scenery
  const near = (x, z, d) => { for (let i = 0; i < M; i += 3) if ((P[i].x - x) ** 2 + (P[i].z - z) ** 2 < d * d) return true; return false; };
  const leaf = [M_(0x3fae4a), M_(0x56c25a), M_(0x2f9a45)], trunk = M_(0x8a5a30), cac = M_(0x4caf50), pine = M_(0x2f7d4a), snow = M_(0xffffff), rock = new THREE.MeshStandardMaterial({ color: 0xa8a39a, flatShading: true });
  let placed = 0;
  for (let t = 0; t < 2000 && placed < 230; t++) {
    const x = bounds.min.x - 60 + r() * (bounds.max.x - bounds.min.x + 120), z = bounds.min.z - 60 + r() * (bounds.max.z - bounds.min.z + 120);
    if (near(x, z, W / 2 + 5)) continue; placed++; const s = 0.8 + r() * 0.9, g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
    if (r() < 0.15) g.add(mesh(new THREE.DodecahedronGeometry(1.4, 0), rock, 0, 0.8, 0));
    else if (track.deco === "tree") { g.add(mesh(CYL, trunk, 0, 1.2, 0, 0.35, 2.4, 0.35)); g.add(mesh(SPH, leaf[t % 3], 0, 3.4, 0, 2, 2.1, 2)); }
    else if (track.deco === "cactus") { g.add(mesh(CYL, cac, 0, 2, 0, 0.5, 4, 0.5)); g.add(mesh(SPH, cac, 0, 4, 0, 0.5, 0.5, 0.5)); g.add(mesh(CYL, cac, 0.9, 2.4, 0, 0.35, 1.4, 0.35)); g.add(mesh(CYL, cac, -0.9, 2.9, 0, 0.35, 1.2, 0.35)); }
    else { g.add(mesh(CYL, trunk, 0, 0.6, 0, 0.3, 1.2, 0.3)); for (let q = 0; q < 3; q++) { g.add(mesh(new THREE.ConeGeometry(1, 1, 10), pine, 0, 1.8 + q * 1.1, 0, 2 - q * 0.5, 1.8, 2 - q * 0.5)); } g.add(mesh(new THREE.ConeGeometry(1, 1, 10), snow, 0, 4.3, 0, 0.6, 0.7, 0.6)); }
    world.add(g);
  }
  drawMapBase();
}

// ------------------------------------------------------------------ karts with cute drivers
function makeKart(k) {
  const g = new THREE.Group(), col = new THREE.Color(COLORS[k]).getHex(), body = M_(col, 0.35, { metalness: 0.2 }), dark = M_(0x222230, 0.6), white = M_(0xffffff, 0.4);
  g.add(mesh(BOX, body, 0, 0.6, 0, 2.2, 0.5, 3.7)); g.add(mesh(BOX, body, 0, 0.55, 2.0, 1.7, 0.35, 0.6)); g.add(mesh(BOX, dark, 0, 0.45, 2.35, 2.3, 0.25, 0.3));
  g.add(mesh(BOX, white, 0, 0.86, 0.9, 1.3, 0.04, 1.0)); g.add(mesh(BOX, dark, 0, 0.95, -0.6, 1.2, 0.5, 0.25));
  for (const s of [-1, 1]) g.add(mesh(BOX, dark, s * 0.6, 1.2, -1.75, 0.12, 0.6, 0.12)); g.add(mesh(BOX, body, 0, 1.5, -1.8, 2.3, 0.12, 0.7));
  for (const s of [-1, 1]) { const l = mesh(SPH, new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xfff0a0, emissiveIntensity: 0.8 }), s * 0.65, 0.62, 2.32, 0.18, 0.12, 0.05); g.add(l); }
  const wheels = [], steer = [];
  for (const [x, z] of [[-1.15, 1.3], [1.15, 1.3], [-1.15, -1.3], [1.15, -1.3]]) {
    const piv = new THREE.Group(); piv.position.set(x, 0.55, z); g.add(piv);
    const w = new THREE.Group(); piv.add(w); const t = mesh(CYL, dark, 0, 0, 0, 0.55, 0.55, 0.55); t.rotation.z = Math.PI / 2; w.add(t);
    const rim = mesh(CYL, white, 0, 0, 0, 0.28, 0.57, 0.28); rim.rotation.z = Math.PI / 2; w.add(rim); wheels.push(w); if (z > 0) steer.push(piv);
  }
  const drv = cute({ scene: g, rng: Math.random }, KINDS[k], { color: "#ffffff", scale: 0.95 }); drv.obj.position.set(0, 0.55, -0.35); drv.pose = "sit";
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 10), new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.9 })); flame.rotation.x = -Math.PI / 2; flame.position.set(0, 0.6, -2.6); flame.visible = false; g.add(flame);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); world.add(g);
  return { g, wheels, steer, drv, flame };
}

// ------------------------------------------------------------------ race state
let cars = [], phase = "menu", raceT = 0, countT = 0, finishOrder = [], clock = 0, endT = 0, bigT = 0;
const slots = [null, null, null, null], inputs = [0, 1, 2, 3].map(() => ({ s: 0, g: 0, b: 0, n: 0, t: 0 })), keys = new Set();
const humans = () => Math.max(1, slots.reduce((m, s, i) => (s ? i + 1 : m), 0));
function setupRace(k) {
  buildTrack(k); cars = []; finishOrder = []; raceT = 0;
  const nh = phase === "menu" ? 0 : humans();
  for (let j = 0; j < NCARS; j++) {
    const row = Math.floor(j / 2), idx = M - 10 - row * 11, lat = j % 2 ? 3.2 : -3.2, p = P[idx].clone().addScaledVector(RT[idx], lat);
    const kart = makeKart(j), h = Math.atan2(TG[idx].x, TG[idx].z);
    cars.push({ ...kart, k: j, human: j < nh ? j : -1, name: NAMES[KINDS[j]], x: p.x, z: p.z, h, v: 0, vx: 0, vz: 0, idx, lap: 0, prog: idx, lat, nitro: 0.3, boost: 0, nitroOn: false, drift: false, steerS: 0, done: false, time: 0, place: j + 1,
      ai: { skill: 0.9 + Math.random() * 0.08 + (j >= nh ? 0 : 0), lane: (Math.random() - 0.5) * 5, ph: Math.random() * 9 } });
  }
  placeCars(); hud();
}
function placeCars() { for (const c of cars) { c.g.position.set(c.x, 0, c.z); c.g.rotation.y = c.h; } }
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function aiInput(c, dt) {
  const look = Math.floor(9 + Math.abs(c.v) * 0.5), j = (c.idx + look) % M, lane = c.ai.lane + Math.sin(clock * 0.3 + c.ai.ph) * 2;
  const tx = P[j].x + RT[j].x * lane, tz = P[j].z + RT[j].z * lane, diff = wrapA(Math.atan2(tx - c.x, tz - c.z) - c.h);
  const a2 = wrapA(Math.atan2(TG[(c.idx + 40) % M].x, TG[(c.idx + 40) % M].z) - Math.atan2(TG[c.idx].x, TG[c.idx].z));
  let skill = c.ai.skill; const hs = cars.filter((h) => h.human >= 0); if (hs.length) { const best = Math.max(...hs.map((h) => h.prog)); if (c.prog > best + 60) skill -= 0.12; if (c.prog < best - 120) skill += 0.08; }
  c.ai.cur = skill;
  return { s: Math.max(-1, Math.min(1, -diff * 2.4)), g: 1, b: Math.abs(a2) > 0.9 && c.v > 26 * skill ? 1 : 0, n: Math.abs(a2) < 0.25 && c.nitro > 0.6 && Math.random() < 0.02 ? 1 : 0 };
}
function nearest(c) {
  let best = 1e9, bi = c.idx;
  for (let d = -25; d <= 25; d++) { const i = (c.idx + d + M) % M, dd = (P[i].x - c.x) ** 2 + (P[i].z - c.z) ** 2; if (dd < best) { best = dd; bi = i; } }
  if (best > 900) for (let i = 0; i < M; i += 2) { const dd = (P[i].x - c.x) ** 2 + (P[i].z - c.z) ** 2; if (dd < best) { best = dd; bi = i; } }
  if (c.idx > M * 0.8 && bi < M * 0.2) { c.lap++; onLap(c); } else if (c.idx < M * 0.2 && bi > M * 0.8) c.lap--;
  c.idx = bi; c.prog = c.lap * M + bi; c.lat = (c.x - P[bi].x) * RT[bi].x + (c.z - P[bi].z) * RT[bi].z;
}
function onLap(c) {
  if (phase !== "race" || c.done) return;
  if (c.lap > LAPS) { c.done = true; c.time = raceT; finishOrder.push(c); if (c.human >= 0) { buzz(c.human, 300); big(finishOrder.length === 1 ? `${c.name.toUpperCase()} WINS!` : `${c.name} finished ${ord(finishOrder.length)}!`, COLORS[c.k]); SFX.win(); } }
  else if (c.human >= 0) { SFX.lap(); if (c.lap === LAPS) big("FINAL LAP!", "#ffd23c"); else big(`LAP ${c.lap}/${LAPS}`, "#fff"); }
}
const ord = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
function respawn(c, idx) { const p = P[idx]; c.x = p.x; c.z = p.z; c.h = Math.atan2(TG[idx].x, TG[idx].z); c.v = 0; c.vx = c.vz = 0; c.idx = idx; c.prog = c.lap * M + idx; emit(c.x, 1, c.z, 30, ["#fff", "#ffd23c"], 6, 4); }

function physics(c, dt) {
  const inp = c.human >= 0 ? merged(c.human) : aiInput(c, dt), skill = c.human >= 0 ? 1 : c.ai.cur || c.ai.skill;
  if (phase !== "race" || c.done && c.human < 0 && false) { inp.g = phase === "race" ? inp.g : 0; }
  const frozen = phase === "count" || phase === "menuwait";
  const off = Math.abs(c.lat) > W / 2 + 1.2;
  let max = 36 * skill; if (off) max *= 0.5;
  if (c.boost > 0) { max += 18; c.boost -= dt; }
  c.drift = !!inp.b && Math.abs(inp.s) > 0.25 && c.v > 14 && !off;
  c.nitroOn = !!inp.n && c.nitro > 0.02;
  if (c.nitroOn) { max += 16; c.nitro = Math.max(0, c.nitro - dt * 0.4); }
  if (frozen) { c.v = 0; }
  else {
    if (inp.g || c.nitroOn) c.v += (c.nitroOn ? 34 : 22) * dt * (c.v < max ? 1 : 0);
    if (inp.b && !c.drift) { if (c.v > 1) c.v -= 38 * dt; else c.v = Math.max(-9, c.v - 14 * dt); }
    if (!inp.g && !inp.b && !c.nitroOn) c.v *= 1 - dt * 0.7;
    if (c.v > max) c.v -= (c.v - max) * dt * 2.5;
    if (c.drift) { c.v -= 3 * dt; c.nitro = Math.min(1, c.nitro + dt * 0.4); }
    c.nitro = Math.min(1, c.nitro + dt * 0.02);
  }
  c.steerS += (inp.s - c.steerS) * Math.min(1, dt * 10);
  const sp = Math.min(1, Math.abs(c.v) / 7), turn = c.steerS * (c.drift ? 2.5 : 1.75) * sp * (1 - Math.min(0.4, Math.abs(c.v) / 110));
  c.h -= turn * dt * Math.sign(c.v || 1);
  const fx = Math.sin(c.h), fz = Math.cos(c.h), grip = c.drift ? 1.6 : off ? 3 : 8, k = 1 - Math.exp(-grip * dt);
  c.vx += (fx * c.v - c.vx) * k; c.vz += (fz * c.v - c.vz) * k;
  c.x += c.vx * dt; c.z += c.vz * dt;
  nearest(c);
  if (Math.abs(c.lat) > W / 2 + 16 && !frozen) { respawn(c, (c.idx - 4 + M) % M); if (c.human >= 0) big("OOPS! Back on track", "#fff"); }
  for (const pd of pads) if ((pd.p.x - c.x) ** 2 + (pd.p.z - c.z) ** 2 < 6 && c.boost < 0.5) { c.boost = 1.3; if (c.human >= 0) { SFX.boost(); buzz(c.human, 60); } }
  // visuals
  const slip = Math.hypot(c.vx, c.vz) > 8 ? wrapA(Math.atan2(c.vx, c.vz) - c.h) : 0;
  c.g.position.set(c.x, off ? Math.abs(Math.sin(clock * 30)) * 0.06 : 0, c.z); c.g.rotation.y = c.h; c.g.rotation.z = -c.steerS * Math.min(1, c.v / 30) * 0.07;
  c.wheels.forEach((w) => (w.rotation.x += c.v * dt / 0.55)); c.steer.forEach((s) => (s.rotation.y = -c.steerS * 0.5));
  c.flame.visible = c.nitroOn || c.boost > 0; c.flame.scale.set(1, 0.7 + Math.random() * 0.6, 1); c.flame.material.color.set(c.nitroOn ? 0x66ccff : 0xffa030);
  if ((c.drift || Math.abs(slip) > 0.2) && Math.random() < 0.8) { const bx = c.x - fx * 1.6, bz = c.z - fz * 1.6; emit(bx, 0.4, bz, 2, track.deco === "cactus" ? "#e8d0a0" : "#ddd", 1.5, 1.2, 0.8); if (c.drift && c.nitro < 1 && Math.random() < 0.3) emit(bx, 0.5, bz, 1, ["#ffd23c", "#66ccff"][Math.floor(clock * 4) % 2], 2, 2, 0.4); }
  if (off && Math.abs(c.v) > 8 && Math.random() < 0.5) emit(c.x - fx * 1.5, 0.3, c.z - fz * 1.5, 1, track.ground, 2, 2, 0.6);
  if (c.nitroOn && Math.random() < 0.7) emit(c.x - fx * 2.6, 0.6, c.z - fz * 2.6, 2, ["#66ccff", "#ffffff"], 1, 0.5, 0.3);
  c.drv.pose = c.done && finishOrder[0] === c ? "cheer" : "sit"; c.drv.update(dt);
}
function collide() {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d > 0.01 && d < 2.6) { const nx = dx / d, nz = dz / d, o = (2.6 - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv < 0) { a.vx += nx * rv * 0.6; a.vz += nz * rv * 0.6; b.vx -= nx * rv * 0.6; b.vz -= nz * rv * 0.6; a.v *= 0.97; b.v *= 0.97;
        if (rv < -5) { emit((a.x + b.x) / 2, 1, (a.z + b.z) / 2, 12, ["#ffd23c", "#fff"], 5, 3, 0.4); if (a.human >= 0 || b.human >= 0) SFX.bump(); if (a.human >= 0) buzz(a.human, 70); if (b.human >= 0) buzz(b.human, 70); } } }
  }
}

// ------------------------------------------------------------------ inputs: phone (tilt) + keyboard
function merged(k) {
  const ph = inputs[k], fresh = performance.now() - ph.t < 1500;
  const kb = k === 0 ? { s: (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0), g: keys.has("ArrowUp"), b: keys.has("ArrowDown"), n: keys.has("ShiftRight") || keys.has("Slash") }
    : k === 1 ? { s: (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0), g: keys.has("KeyW"), b: keys.has("KeyS"), n: keys.has("ShiftLeft") || keys.has("KeyQ") } : { s: 0, g: 0, b: 0, n: 0 };
  if (!fresh) return kb;
  return { s: kb.s || ph.s, g: kb.g || ph.g, b: kb.b || ph.b, n: kb.n || ph.n };
}
addEventListener("keydown", (e) => { unlock(); if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault(); keys.add(e.code); if (e.code === "Enter" || e.code === "Space") go(); if (e.code === "Escape") menu(); });
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("pointerdown", unlock);

function buzz(k, ms) { const s = slots[k]; if (s) s.send({ t: "buzz", ms }); }
function tell(m) { slots.forEach((s) => s && s.send(m)); }
const ids = new Map();
host((peer, m) => {
  const k = ids.get(peer); if (k === undefined) return;
  if (m.t === "in") Object.assign(inputs[k], { s: +m.s || 0, g: m.g ? 1 : 0, b: m.b ? 1 : 0, n: m.n ? 1 : 0, t: performance.now() });
  if (m.t === "act" && m.a === "go") go();
}, (peer, send, meta) => {
  let k = slots.findIndex((s) => s && s.id === meta.id); if (k < 0) k = slots.findIndex((s) => !s);
  if (k < 0) { send({ t: "full" }); return; }
  slots[k] = { id: meta.id, send }; ids.set(peer, k);
  send({ t: "you", k, name: NAMES[KINDS[k]], emoji: EMOJI[KINDS[k]], color: COLORS[k] }); send({ t: "phase", p: phase });
  SFX.join(); toast(`${EMOJI[KINDS[k]]} ${NAMES[KINDS[k]]} joined the race!`); players();
}, (peer) => { const k = ids.get(peer); ids.delete(peer); if (k === undefined) return; toast(`${NAMES[KINDS[k]]} left`); slots[k] = null; players(); },
(code) => {
  const url = new URL("pad.html?r=" + code, location.href).href;
  document.querySelectorAll(".code").forEach((e) => (e.textContent = code));
  document.querySelectorAll(".url").forEach((e) => (e.textContent = url.replace(/^https?:\/\//, "")));
  const qr = qrcode(0, "M"); qr.addData(url); qr.make();
  document.querySelectorAll(".qr").forEach((e) => (e.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 1, scalable: true })));
});

// ------------------------------------------------------------------ flow + HUD
const $ = (id) => document.getElementById(id);
function show(p) { document.body.dataset.phase = p; }
function go() {
  unlock();
  if (phase === "menu") { phase = "count"; setupRace(ti); countT = 0; show("race"); tell({ t: "phase", p: "race" }); }
  else if (phase === "done") { phase = "count"; setupRace((ti + 1) % TRACKS.length); countT = 0; show("race"); tell({ t: "phase", p: "race" }); }
}
function menu() { phase = "menu"; setupRace(ti); show("menu"); tracksUI(); tell({ t: "phase", p: "menu" }); }
function tracksUI() { $("tracks").innerHTML = TRACKS.map((t, i) => `<button class="trk ${i === ti ? "on" : ""}" data-i="${i}">${["🌳", "🌵", "❄️"][i]} ${t.name}</button>`).join("");
  document.querySelectorAll(".trk").forEach((b) => (b.onclick = () => { ti = +b.dataset.i; setupRace(ti); tracksUI(); })); }
function players() {
  document.querySelectorAll(".players").forEach((e) => (e.innerHTML = slots.map((s, k) => s ? `<div class="pl" style="--c:${COLORS[k]}">${EMOJI[KINDS[k]]} ${NAMES[KINDS[k]]}</div>` : `<div class="pl empty">P${k + 1} · scan to join</div>`).join("")));
}
function big(s, c = "#fff") { const e = $("big"); e.textContent = s; e.style.color = c; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); bigT = clock; }
let toastT = 0; function toast(s) { const e = $("toast"); e.textContent = s; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 2200); }
function hud() {
  const order = [...cars].sort((a, b) => (b.done - a.done) || (a.done && b.done ? a.time - b.time : b.prog - a.prog));
  order.forEach((c, i) => (c.place = i + 1));
  $("board").innerHTML = order.map((c) => `<div class="row ${c.human >= 0 ? "me" : ""}" style="--c:${COLORS[c.k]}"><b>${c.place}</b> ${EMOJI[KINDS[c.k]]} ${c.name}${c.done ? " 🏁" : ""}</div>`).join("");
  $("me").innerHTML = cars.filter((c) => c.human >= 0).map((c) => `<div class="card mine" style="--c:${COLORS[c.k]}"><div class="pos">${ord(c.place)}</div><div>${EMOJI[KINDS[c.k]]} ${c.name}<br><small>LAP ${Math.max(1, Math.min(LAPS, c.lap))}/${LAPS} · ${Math.round(Math.abs(c.v) * 3.6)} km/h</small>
    <div class="bar"><i style="width:${c.nitro * 100}%"></i></div></div></div>`).join("");
}
// minimap
const mapC = $("map"), mx = mapC.getContext("2d"); let mapBase = null;
function mp(p) { const s = 170 / Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z); return [10 + (p.x - bounds.min.x) * s, 10 + (p.z - bounds.min.z) * s]; }
function drawMapBase() { const c = document.createElement("canvas"); c.width = c.height = 190; const x = c.getContext("2d"); x.lineJoin = "round"; x.strokeStyle = "rgba(255,255,255,.9)"; x.lineWidth = 9; x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(...mp(p)) : x.moveTo(...mp(p)))); x.closePath(); x.stroke(); x.strokeStyle = "#4a4d57"; x.lineWidth = 5; x.stroke(); mapBase = c; }
function drawMap() { mx.clearRect(0, 0, 190, 190); mx.drawImage(mapBase, 0, 0); for (const c of [...cars].reverse()) { const [x, y] = mp(c); mx.fillStyle = COLORS[c.k]; mx.strokeStyle = "#fff"; mx.lineWidth = c.human >= 0 ? 3 : 1.5; mx.beginPath(); mx.arc(x, y, c.human >= 0 ? 7 : 5, 0, 7); mx.fill(); mx.stroke(); } }

function camera(dt) {
  const hs = cars.filter((c) => c.human >= 0), k = 1 - Math.exp(-dt * 4);
  let pos, look;
  if (phase === "menu") { const c = cars[Math.floor(clock / 8) % cars.length], a = clock * 0.25; pos = new THREE.Vector3(c.x + Math.sin(a) * 14, 7, c.z + Math.cos(a) * 14); look = new THREE.Vector3(c.x, 1, c.z); }
  else if (hs.length === 1) { const c = hs[0], fx = Math.sin(c.h), fz = Math.cos(c.h), back = 10.5 + Math.abs(c.v) * 0.04;
    pos = new THREE.Vector3(c.x - fx * back, 5 + Math.abs(c.v) * 0.02, c.z - fz * back); look = new THREE.Vector3(c.x + fx * 6, 1.2, c.z + fz * 6);
    cam.fov += ((c.nitroOn || c.boost > 0 ? 78 : 62 + Math.abs(c.v) * 0.15) - cam.fov) * k; cam.updateProjectionMatrix(); }
  else { const ctr = new THREE.Vector3(); hs.forEach((c) => ctr.add(new THREE.Vector3(c.x, 0, c.z))); ctr.divideScalar(hs.length);
    let sp = 0; hs.forEach((a) => hs.forEach((b) => (sp = Math.max(sp, Math.hypot(a.x - b.x, a.z - b.z)))));
    const lead = hs.reduce((m, c) => (c.prog > m.prog ? c : m), hs[0]), fx = Math.sin(lead.h), fz = Math.cos(lead.h), hgt = Math.max(22, Math.min(70, sp * 0.85 + 18));
    pos = new THREE.Vector3(ctr.x - fx * hgt * 0.55, hgt, ctr.z - fz * hgt * 0.55); look = ctr.clone().addScaledVector(new THREE.Vector3(fx, 0, fz), 6);
    if (phase === "race") for (const c of hs) if (!c.done && lead.prog - c.prog > 110) { respawn(c, (lead.idx - 14 + M) % M); c.lap = lead.lap - (lead.idx < 14 ? 1 : 0); c.prog = c.lap * M + c.idx; big(`${c.name} catches up!`, COLORS[c.k]); }
    cam.fov += (62 - cam.fov) * k; cam.updateProjectionMatrix(); }
  cam.position.lerp(pos, k); cam.userData.look = (cam.userData.look || look.clone()).lerp(look, k); cam.lookAt(cam.userData.look);
  const t = cam.userData.look; sun.position.set(t.x + 30, 60, t.z + 20); sun.target.position.copy(t);
}

function resize() { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();
let last = performance.now(), hudT = 0, padT = 0;
function loop(now) {
  const DT = Math.max(0, Math.min(0.25, (now - last) / 1000)); last = now;
  const steps = Math.max(1, Math.ceil(DT / (1 / 60))), dt = DT / steps;
  for (let st = 0; st < steps; st++) sim(dt);
  stepParts(DT); camera(DT);
  frameRest(DT);
}
function sim(dt) {
  clock += dt;
  if (phase === "count") { const before = countT; countT += dt; for (const s of [0.5, 1.5, 2.5]) if (before < s && countT >= s) { SFX.beep(false); big(String(3 - Math.round(s - 0.5)), "#ffd23c"); }
    if (countT >= 3.5) { phase = "race"; SFX.beep(true); big("GO!", "#33d17a"); } }
  if (phase === "race") { raceT += dt; const hs = cars.filter((c) => c.human >= 0);
    if (hs.every((c) => c.done) || (finishOrder.length && raceT - finishOrder[0].time > 25)) end(); }
  for (const c of cars) physics(c, dt);
  collide();
}
function frameRest(dt) {
  // engine sound follows the first human (or is quiet in the menu)
  if (AC) { const c = cars.find((c) => c.human >= 0); engG.gain.value = c ? 0.035 : 0; if (c) eng.frequency.value = 55 + Math.abs(c.v) * 4.2 + (c.nitroOn ? 40 : 0); scrG.gain.value = cars.some((c) => c.human >= 0 && c.drift) ? 0.05 : 0; }
  hudT -= dt; if (hudT <= 0) { hudT = 0.15; hud(); drawMap(); }
  padT -= dt; if (padT <= 0) { padT = 0.5; cars.forEach((c) => c.human >= 0 && slots[c.human] && slots[c.human].send({ t: "hud", pos: ord(c.place), lap: `${Math.max(1, Math.min(LAPS, c.lap))}/${LAPS}`, n: +c.nitro.toFixed(2) })); }
  if (clock - bigT > 1.4) $("big").classList.remove("on");
  pads.forEach((p, i) => (p.m.material.emissiveIntensity = 0.4 + Math.sin(clock * 6 + i) * 0.3));
  R.render(scene, cam); requestAnimationFrame(loop);
}
function end() {
  if (phase !== "race") return; phase = "done";
  const order = [...cars].sort((a, b) => (b.done - a.done) || (a.done && b.done ? a.time - b.time : b.prog - a.prog));
  $("results").innerHTML = order.map((c, i) => `<div class="res ${c.human >= 0 ? "me" : ""}" style="--c:${COLORS[c.k]}"><b>${["🥇", "🥈", "🥉"][i] || ord(i + 1)}</b> ${EMOJI[KINDS[c.k]]} ${c.name} <span>${c.done ? c.time.toFixed(2) + "s" : "DNF"}</span></div>`).join("");
  $("nextBtn").textContent = `Next: ${TRACKS[(ti + 1) % TRACKS.length].name} ▶`;
  setTimeout(() => show("done"), 1200); tell({ t: "phase", p: "done" });
}
$("startBtn").onclick = () => go(); $("nextBtn").onclick = () => go(); $("againBtn").onclick = () => { phase = "count"; setupRace(ti); countT = 0; show("race"); tell({ t: "phase", p: "race" }); }; $("menuBtn").onclick = () => menu();
players(); menu(); requestAnimationFrame(loop);
window.TP = { go, get cars() { return cars; }, get phase() { return phase; }, inputs, keys };
