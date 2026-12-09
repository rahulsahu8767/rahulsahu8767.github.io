// RUNWAY STARS: a theme is revealed, everyone styles their pal on the phone (hair, top, bottom, accessory, colours),
// pals walk the runway one by one, then everyone rates the other looks with stars. 3 funny AI judges vote too.
import { THREE, make3D, mat, mesh, BOX, CYL, SPH, tex, toScreen } from "./scene3d.js";
import { cute } from "./cute.js";
import { withBots } from "./consts.js";

const PAL = ["#ff4757", "#ff8a2b", "#ffc41f", "#33d17a", "#20d3c2", "#3d9bff", "#a66bff", "#ff7ad9", "#ffffff", "#1d1530", "#c0c6d6", "#8a5a30"];
const CATS = [
  { id: "hair", name: "💇 Hair", items: ["Bald", "Bob", "Long", "Buns", "Ponytail", "Curly"] }, { id: "hairC", name: "Hair colour", colors: PAL },
  { id: "top", name: "👚 Top", items: ["Tee", "Hoodie", "Tank", "Fancy"] }, { id: "topC", name: "Top colour", colors: PAL },
  { id: "bot", name: "👗 Bottom", items: ["Skirt", "Pants", "Shorts", "Gown", "Tutu"] }, { id: "botC", name: "Bottom colour", colors: PAL },
  { id: "acc", name: "✨ Accessory", items: ["None", "Crown", "Bow", "Sunglasses", "Cap", "Flower", "Wings", "Headphones", "Scarf"] }, { id: "shoeC", name: "👟 Shoes", colors: PAL },
];
const THEMES = [
  { name: "Royal Ball 👑", tip: "Gowns, crowns, gold and purple", want: { bot: [3], acc: [1], top: [3] }, cols: [2, 6, 7] },
  { name: "Beach Day 🏖️", tip: "Shorts, tanks, sunglasses, sunny colours", want: { bot: [2], top: [2], acc: [3, 4] }, cols: [2, 4, 1] },
  { name: "Winter Wonderland ❄️", tip: "Cozy hoodies, scarves, icy blues and white", want: { top: [1], bot: [1], acc: [8, 7] }, cols: [8, 5, 10] },
  { name: "Rock Star 🎸", tip: "Dark looks, shades, headphones", want: { top: [2, 1], bot: [1], acc: [3, 7] }, cols: [9, 0, 6] },
  { name: "Fairy Garden 🧚", tip: "Tutus, wings, flowers, pink and green", want: { bot: [4, 0], acc: [6, 5] }, cols: [7, 3, 6] },
  { name: "Space Pop 🚀", tip: "Shiny fancy tops, silver and purple", want: { top: [3], bot: [0, 4], acc: [7, 3] }, cols: [6, 10, 4] },
  { name: "Sports Day ⚽", tip: "Tees, shorts, caps, team colours", want: { top: [0], bot: [2], acc: [4] }, cols: [0, 5, 8] },
];
const JUDGES = [{ name: "Judge Meow", emoji: "😼" }, { name: "Madame Moo", emoji: "🐮" }, { name: "DJ Quack", emoji: "🦆" }];
const ROUNDS = 3, DRESS = 60, VOTE = 25;
let A, W, models = [], round = 0, theme, phase, phT = 0, clock = 0, walkI = 0, hud = {}, spot, screenMat, themes = [];

let GRAD = null;
function toon(c) { if (!GRAD) { GRAD = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat); GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter; GRAD.needsUpdate = true; }
  return new THREE.MeshToonMaterial({ color: c, gradientMap: GRAD }); }
const T = (geo, c, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, toon(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m; };

export function start(api) {
  A = api; round = 0; clock = 0; models = [];
  themes = [...THEMES].sort(() => Math.random() - 0.5);
  W = make3D(A.stage, { sky: ["#140c2e", "#2a1550", "#4a1d5e"], fog: [0x1a0f3a, 20, 60], shadow: 14, fov: 42 });
  const { scene } = W;
  scene.children.filter((o) => o.isHemisphereLight).forEach((h) => (h.intensity = 0.55));
  // runway
  const rw = tex(64, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, "#ffffff"); g.addColorStop(0.08, "#f3e6ff"); g.addColorStop(0.92, "#f3e6ff"); g.addColorStop(1, "#ffffff"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "rgba(166,107,255,.25)"; for (let i = 0; i < 16; i++) x.fillRect(0, i * 32, w, 3); });
  scene.add(mesh(BOX, new THREE.MeshStandardMaterial({ map: rw, roughness: 0.15, metalness: 0.2 }), 0, 0.25, -4, 3.2, 0.5, 18));
  scene.add(mesh(BOX, mat(0x2a1a4a, 0.4), 0, 0.2, -16, 18, 0.4, 7));
  for (let z = -12.5; z <= 4.5; z += 1.2) for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: [0xff7ad9, 0x3d9bff, 0xffc41f][Math.abs(Math.round(z)) % 3] })); b.position.set(s * 1.65, 0.52, z); scene.add(b); }
  const floor = mesh(BOX, mat(0x120a26, 0.9), 0, -0.05, -6, 50, 0.1, 40); scene.add(floor);
  // audience (cute silhouettes) on both sides
  const aud = [0x3a2a6a, 0x4a3080, 0x5a3a90];
  const audM = aud.map((c) => mat(c)), crowd = new THREE.Group(); scene.add(crowd);
  for (let z = -11; z <= 4; z += 1.5) for (const s of [-1, 1]) for (let r = 0; r < 2; r++) { const x = s * (3.4 + r * 1.4); crowd.add(mesh(SPH, audM[(r + Math.abs(Math.round(z))) % 3], x, 0.9 + r * 0.4, z + (r % 2) * 0.4, 0.45, 0.6, 0.45)); crowd.add(mesh(SPH, audM[(r + 1) % 3], x, 1.65 + r * 0.4, z + (r % 2) * 0.4, 0.33, 0.33, 0.33)); }
  crowd.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  // back screen with the theme
  screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); const scr = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.5), screenMat); scr.position.set(0, 4.2, -18.9); scene.add(scr);
  spot = new THREE.SpotLight(0xffffff, 140, 30, 0.35, 0.5, 1.5); spot.position.set(0, 9, 4); spot.castShadow = false; scene.add(spot, spot.target);
  // contestants: phones + bots so there are at least 3 looks
  const list = withBots(A.players(), Math.max(3, A.players().length));
  models = list.map((o, i) => makeModel(o.p, i, list.length));
  hud.timer = el("div", "timer"); hud.info = el("div", ""); Object.assign(hud.info.style, { position: "absolute", left: "50%", bottom: "24px", transform: "translateX(-50%)", fontSize: "26px", fontWeight: 700, textAlign: "center", background: "rgba(25,18,60,.8)", borderRadius: "18px", padding: "10px 22px", maxWidth: "90vw" });
  hud.chips = el("div", "chips");
  A.music("runway"); newRound();
}
function el(tag, cls) { const e = document.createElement(tag); e.className = cls; A.hud.appendChild(e); return e; }
function setScreen(lines) {
  screenMat.map = tex(1024, 384, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#ff7ad9"); g.addColorStop(1, "#6a3cff"); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = "#fff"; x.textAlign = "center"; x.font = "bold 70px Arial"; x.fillText(lines[0], w / 2, 150); x.font = "bold 46px Arial"; x.fillText(lines[1] || "", w / 2, 250); });
  screenMat.needsUpdate = true;
}
function randLook(th) { const pick = (arr) => arr[Math.floor(Math.random() * arr.length)], r = (n) => Math.floor(Math.random() * n), good = Math.random() < 0.6;
  return { hair: 1 + r(5), hairC: r(12), top: good && th.want.top ? pick(th.want.top) : r(4), topC: good ? pick(th.cols) : r(12), bot: good && th.want.bot ? pick(th.want.bot) : r(5), botC: good ? pick(th.cols) : r(12), acc: good && th.want.acc ? pick(th.want.acc) : r(9), shoeC: r(12) }; }
function makeModel(p, i, n) {
  const a = cute({ scene: W.scene, rng: Math.random }, p.kind, { color: "#ffffff", scale: 1 });
  a.obj.children.forEach((c) => { if (c.geometry && c.geometry.type === "TorusGeometry") c.visible = false; }); a.body.children.forEach((c) => { if (c.geometry && c.geometry.type === "TorusGeometry") c.visible = false; });
  const tag = el("div", "tag"); tag.style.setProperty("--c", p.color); tag.textContent = p.emoji + " " + p.name;
  const m = { p, a, tag, look: { hair: 1, hairC: 11, top: 0, topC: 8, bot: 0, botC: 5, acc: 0, shoeC: 8 }, ready: false, fit: null, votes: {}, pts: 0, last: 0 };
  wear(m); return m;
}
function wear(m) {
  const a = m.a, o = m.look;
  if (m.fit) { m.fit.forEach((g) => g.parent && g.parent.remove(g)); }
  const gb = new THREE.Group(), gh = new THREE.Group(), gl = new THREE.Group(), ga = [new THREE.Group(), new THREE.Group()]; a.body.add(gb); a.head.add(gh); a.obj.add(gl); a.arms[0].add(ga[0]); a.arms[1].add(ga[1]); m.fit = [gb, gh, gl, ...ga];
  const hc = PAL[o.hairC], tc = PAL[o.topC], bc = PAL[o.botC];
  // top
  const torso = (rt, rb, h, y) => gb.add(T(new THREE.CylinderGeometry(rt, rb, h, 28), tc, 0, y, 0));
  if (o.top === 2) { torso(0.47, 0.53, 0.36, 0.64); for (const s of [-1, 1]) gb.add(T(BOX, tc, s * 0.2, 0.9, 0.18, 0.07, 0.22, 0.05)); }
  else { torso(0.46, 0.54, 0.44, 0.65); ga.forEach((g, k) => g.add(T(SPH, tc, (k ? 1 : -1) * 0.05, -0.08, 0, 0.17, o.top === 1 ? 0.26 : 0.18, 0.17))); }
  if (o.top === 1) { const hood = T(new THREE.TorusGeometry(0.3, 0.11, 10, 24), tc, 0, 0.98, -0.28); hood.rotation.x = 0.4; gb.add(hood); gb.add(T(BOX, "#ffffff", 0.08, 0.8, 0.5, 0.03, 0.18, 0.03)); gb.add(T(BOX, "#ffffff", -0.08, 0.8, 0.5, 0.03, 0.18, 0.03)); }
  if (o.top === 3) { for (const s of [-1, 1]) gb.add(T(SPH, tc, s * 0.44, 0.86, 0, 0.2, 0.2, 0.2)); gb.add(T(new THREE.OctahedronGeometry(0.09), "#ffffff", 0, 0.72, 0.5)); }
  // bottom
  if (o.bot === 0) gb.add(T(new THREE.CylinderGeometry(0.52, 0.74, 0.34, 28), bc, 0, 0.3, 0));
  if (o.bot === 1) { gb.add(T(new THREE.CylinderGeometry(0.54, 0.5, 0.36, 28), bc, 0, 0.3, 0)); }
  if (o.bot === 2) gb.add(T(new THREE.CylinderGeometry(0.55, 0.57, 0.22, 28), bc, 0, 0.38, 0));
  if (o.bot === 3) { gb.add(T(new THREE.CylinderGeometry(0.5, 0.98, 0.95, 32), bc, 0, 0.22, 0)); gb.add(T(new THREE.TorusGeometry(0.98, 0.04, 8, 40), "#ffffff", 0, -0.25, 0)); gb.children[gb.children.length - 1].rotation.x = Math.PI / 2; }
  if (o.bot === 4) for (let q = 0; q < 3; q++) gb.add(T(new THREE.CylinderGeometry(0.5, 0.9 - q * 0.06, 0.09, 28), q % 2 ? "#ffffff" : bc, 0, 0.42 - q * 0.07, 0));
  if (o.bot === 1) for (const s of [-1, 1]) gl.add(T(CYL, bc, s * 0.2, 0.13, 0.02, 0.15, 0.12, 0.15));
  a.feet.forEach((f) => f.material.color.set(PAL[o.shoeC]));
  // hair
  if (o.hair > 0) {
    const cap = T(new THREE.SphereGeometry(0.54, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), hc, 0, 0.02, -0.04); cap.rotation.x = -0.35; gh.add(cap);
    if (o.hair === 1 || o.hair === 2) gh.add(T(SPH, hc, 0, -0.04, -0.12, 0.56, 0.52, 0.47));
    if (o.hair === 2) gh.add(T(new THREE.CapsuleGeometry(0.28, 0.5, 6, 12), hc, 0, -0.45, -0.25, 1.5, 1, 0.7));
    if (o.hair === 3) for (const s of [-1, 1]) gh.add(T(SPH, hc, s * 0.33, 0.43, -0.08, 0.2, 0.2, 0.2));
    if (o.hair === 4) { const pt = T(new THREE.CapsuleGeometry(0.13, 0.45, 6, 10), hc, 0, 0.05, -0.62); pt.rotation.x = 0.6; gh.add(pt); gh.add(T(SPH, "#ff7ad9", 0, 0.25, -0.5, 0.08, 0.08, 0.08)); }
    if (o.hair === 5) for (let q = 0; q < 12; q++) { const ang = q / 12 * Math.PI * 2; gh.add(T(SPH, hc, Math.cos(ang) * 0.45, 0.15 + Math.sin(q * 2.1) * 0.15, Math.sin(ang) * 0.4 - 0.12, 0.17, 0.17, 0.17)); }
  }
  // accessory
  const ac = o.acc;
  if (ac === 1) { const cr = new THREE.Group(); cr.position.y = 0.5; cr.add(T(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 20, 1, true), "#ffc41f", 0, 0, 0)); for (let q = 0; q < 5; q++) { const ang = q / 5 * Math.PI * 2; cr.add(T(new THREE.ConeGeometry(0.06, 0.16, 8), "#ffc41f", Math.cos(ang) * 0.22, 0.12, Math.sin(ang) * 0.22)); cr.add(T(SPH, ["#ff4757", "#3d9bff", "#33d17a"][q % 3], Math.cos(ang) * 0.24, 0, Math.sin(ang) * 0.24, 0.035, 0.035, 0.035)); } gh.add(cr); }
  if (ac === 2) { const bw = new THREE.Group(); bw.position.set(0.28, 0.42, 0.08); bw.rotation.z = -0.4; for (const s of [-1, 1]) { const c = T(new THREE.ConeGeometry(0.11, 0.2, 12), tc === bc ? "#ff7ad9" : bc, s * 0.11, 0, 0); c.rotation.z = s * Math.PI / 2; bw.add(c); } bw.add(T(SPH, "#ffffff", 0, 0, 0, 0.05, 0.05, 0.05)); gh.add(bw); }
  if (ac === 3) { for (const s of [-1, 1]) { const l = T(CYL, "#1d1530", s * 0.19, 0.07, 0.46, 0.12, 0.03, 0.1); l.rotation.x = Math.PI / 2; gh.add(l); } gh.add(T(BOX, "#1d1530", 0, 0.09, 0.47, 0.16, 0.03, 0.03)); }
  if (ac === 4) { gh.add(T(new THREE.SphereGeometry(0.53, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), tc, 0, 0.12, -0.02)); const br = T(CYL, tc, 0, 0.14, 0.42, 0.26, 0.03, 0.2); gh.add(br); }
  if (ac === 5) { const f = new THREE.Group(); f.position.set(-0.33, 0.36, 0.18); for (let q = 0; q < 5; q++) { const ang = q / 5 * Math.PI * 2; f.add(T(SPH, "#ff7ad9", Math.cos(ang) * 0.08, Math.sin(ang) * 0.08, 0, 0.065, 0.065, 0.04)); } f.add(T(SPH, "#ffc41f", 0, 0, 0.02, 0.05, 0.05, 0.05)); gh.add(f); }
  if (ac === 6) { const wm = new THREE.MeshToonMaterial({ color: 0xffe0fb, gradientMap: GRAD, transparent: true, opacity: 0.85, side: THREE.DoubleSide }); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), wm); w.scale.set(1, 1.5, 1); w.position.set(s * 0.38, 0.9, -0.45); w.rotation.set(0, s * 0.6, s * -0.5); gb.add(w); } }
  if (ac === 7) { const band = T(new THREE.TorusGeometry(0.55, 0.045, 8, 30, Math.PI), "#1d1530", 0, 0.02, 0); gh.add(band); for (const s of [-1, 1]) { const c = T(CYL, tc, s * 0.54, 0.02, 0, 0.13, 0.12, 0.13); c.rotation.z = Math.PI / 2; gh.add(c); } }
  if (ac === 8) { const sc = T(new THREE.TorusGeometry(0.36, 0.1, 10, 24), bc, 0, 0.93, 0); sc.rotation.x = Math.PI / 2; gb.add(sc); gb.add(T(BOX, bc, 0.18, 0.72, 0.36, 0.14, 0.35, 0.06)); }
}
function layout() { const n = models.length; models.forEach((m, i) => { m.home = new THREE.Vector3((i - (n - 1) / 2) * Math.min(2.2, 12 / n), 0.5, 2.5); m.a.obj.position.copy(m.home); m.a.obj.rotation.y = 0; m.a.obj.visible = true; }); }
function newRound() {
  round++; theme = themes[(round - 1) % themes.length]; phase = "intro"; phT = 0; layout();
  models.forEach((m) => { m.ready = !!m.p.bot; m.votes = {}; if (m.p.bot) { m.look = randLook(theme); wear(m); } });
  setScreen([theme.name, theme.tip]); A.big(theme.name, "#ff7ad9"); A.sfx.power(); phones().forEach(dressUI);
}
function phones() { return models.filter((m) => !m.p.bot && !m.p.local); }
function dressUI(m) { A.ui(m.p, { ui: "dress", theme: theme.name, tip: theme.tip, cats: CATS, pick: m.look }); }
export function onMsg(p, msg) {
  const m = models.find((q) => q.p === p); if (!m) return;
  if (msg.t === "dress" && (phase === "dress" || phase === "intro")) { m.look = { ...m.look, ...msg.o }; wear(m); m.a.land(0.6); A.sfx.tick(); }
  if (msg.t === "ready" && (phase === "dress" || phase === "intro")) { m.ready = true; A.toast(`${p.emoji} ${p.name} is ready!`); A.sfx.good(); }
  if (msg.t === "vote" && phase === "vote") { for (const [k, s] of Object.entries(msg.r || {})) { const t = models.find((q) => String(q.p.k) === k); if (t && t !== m) t.votes[p.k] = Math.max(1, Math.min(5, +s)); } if (msg.done) { m.voted = true; A.ui(p, { ui: "wait", msg: "Votes sent! Watch the scores 🌟" }); } }
}
function judge(m) { const o = m.look, w = theme.want; let s = 1.6;
  for (const k of ["top", "bot", "acc"]) if (w[k] && w[k].includes(o[k])) s += 0.9;
  for (const k of ["topC", "botC", "hairC"]) if (theme.cols.includes(o[k])) s += 0.35;
  if (o.hair > 0) s += 0.2; if (o.acc > 0) s += 0.2;
  return JUDGES.map(() => Math.max(1, Math.min(5, Math.round(s + (Math.random() - 0.5) * 1.4)))); }
const stars = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
export function frame(dt) {
  clock += dt; phT += dt; const cam = W.cam;
  let camPos = new THREE.Vector3(0, 3.2, 10.5), look = new THREE.Vector3(0, 1.2, 1);
  if (phase === "intro" && phT > 3) { phase = "dress"; phT = 0; A.big("DRESS UP!", "#ffc41f"); }
  if (phase === "dress") {
    const left = Math.max(0, Math.ceil(DRESS - phT)); hud.timer.textContent = `👗 ${left}s`;
    hud.info.innerHTML = `Theme: <b style="color:#ff7ad9">${theme.name}</b> · style your pal on your phone!<br><small>${models.filter((m) => m.ready).length}/${models.length} ready</small>`;
    models.forEach((m) => { m.a.obj.rotation.y = Math.sin(clock * 0.8 + m.p.k) * 0.6; m.a.pose = m.ready ? "cheer" : "idle"; });
    if (phT > DRESS || models.every((m) => m.ready)) { phase = "walk"; phT = 0; walkI = 0; A.uiAll({ ui: "wait", msg: "💃 Runway time! Watch the big screen" }); A.big("RUNWAY TIME!", "#ff7ad9"); models.forEach((m) => (m.a.obj.visible = false)); }
  }
  if (phase === "walk") {
    const m = models[walkI], dur = 5.2, k = phT / dur;
    hud.timer.textContent = `💃 ${walkI + 1}/${models.length}`; hud.info.innerHTML = `${m.p.emoji} <b style="color:${m.p.color}">${m.p.name}</b> on the runway`;
    m.a.obj.visible = true;
    const z = k < 0.6 ? -11 + (k / 0.6) * 13 : 2; m.a.obj.position.set(0, 0.5, z);
    m.a.pose = k < 0.6 ? "walk" : "cheer"; m.a.obj.rotation.y = k < 0.6 ? 0 : (k - 0.6) / 0.4 * Math.PI * 2;
    if (Math.random() < 0.25) { const s = Math.random() < 0.5 ? -1 : 1; W.emit(s * (3.5 + Math.random() * 2), 1.5 + Math.random(), z + (Math.random() - 0.5) * 4, 3, "#ffffff", 0.5, 0.5, 0.15, 0); if (Math.random() < 0.3) A.sfx.flash(); }
    spot.target.position.copy(m.a.obj.position); spot.position.set(0, 9, z + 5);
    camPos = new THREE.Vector3(2.4, 2.4, z + 5.5); look = new THREE.Vector3(0, 1.3, z);
    if (phT > dur) { m.a.obj.visible = false; walkI++; phT = 0; if (walkI >= models.length) { phase = "vote"; phT = 0; layout(); models.forEach((q) => (q.voted = !!q.p.bot));
      phones().forEach((q) => { const items = models.filter((t) => t !== q).map((t) => ({ k: t.p.k, name: t.p.name, emoji: t.p.emoji, color: t.p.color })); A.ui(q.p, items.length ? { ui: "vote", items } : { ui: "wait", msg: "Judges are scoring…" }); });
      A.big("VOTE NOW! ⭐", "#ffc41f"); } }
  }
  if (phase === "vote") {
    hud.timer.textContent = `⭐ ${Math.max(0, Math.ceil(VOTE - phT))}s`; hud.info.innerHTML = `Rate every look on your phone! <small>(${models.filter((m) => m.voted).length}/${models.length} voted)</small>`;
    models.forEach((m) => { m.a.pose = "idle"; m.a.obj.rotation.y = Math.sin(clock + m.p.k) * 0.3; });
    if (phT > VOTE || models.every((m) => m.voted)) {
      phase = "score"; phT = 0;
      // bots vote kindly-random for others
      models.filter((m) => m.p.bot).forEach((b) => models.forEach((t) => t !== b && (t.votes[b.p.k] = 2 + Math.floor(Math.random() * 4))));
      models.forEach((m) => { m.judges = judge(m); const all = [...Object.values(m.votes), ...m.judges]; m.avg = all.reduce((s, v) => s + v, 0) / all.length; m.last = Math.round(m.avg * 20); m.pts += m.last; });
      const best = models.reduce((a, b) => (b.avg > a.avg ? b : a), models[0]);
      A.big(`⭐ ${best.p.name.toUpperCase()} ⭐`, best.p.color); A.sfx.win();
      hud.info.innerHTML = models.slice().sort((a, b) => b.avg - a.avg).map((m) => `<div style="display:flex;gap:12px;justify-content:space-between;font-size:20px"><span>${m.p.emoji} ${m.p.name}</span><span style="color:#ffc41f">${stars(m.avg)}</span><span>${m.judges.map((j, i) => JUDGES[i].emoji + j).join(" ")}</span><b>+${m.last}</b></div>`).join("");
      models.forEach((m) => !m.p.bot && A.ui(m.p, { ui: "wait", msg: `You got ${m.avg.toFixed(1)} ⭐ (+${m.last})` }));
    }
  }
  if (phase === "score") { hud.timer.textContent = `Round ${round}/${ROUNDS}`; models.forEach((m) => { m.a.pose = m.avg === Math.max(...models.map((q) => q.avg)) ? "cheer" : "idle"; }); if (phT > 7) { if (round >= ROUNDS) return finish(); newRound(); } }
  if (phase === "intro") hud.timer.textContent = `Round ${round}/${ROUNDS}`;
  if (phase !== "walk") { spot.position.set(Math.sin(clock) * 4, 9, 6); spot.target.position.set(Math.sin(clock * 0.7) * 3, 0.5, 2.5); }
  for (const m of models) { m.a.update(dt); const s = toScreen(cam, m.a.obj.position.clone().add(new THREE.Vector3(0, 2.4, 0))); m.tag.style.left = s.x + "px"; m.tag.style.top = s.y + "px"; m.tag.style.display = m.a.obj.visible && phase !== "walk" ? "" : "none"; m.tag.textContent = `${m.p.emoji} ${m.p.name}${phase === "dress" && m.ready ? " ✔" : ""}`; }
  hud.chips.innerHTML = models.map((m) => `<div class="chip" style="--c:${m.p.color}">${m.p.emoji} ${m.p.name} · ${m.pts}</div>`).join("");
  cam.position.lerp(camPos, Math.min(1, dt * 3)); cam.userData.l = (cam.userData.l || look.clone()).lerp(look, Math.min(1, dt * 3)); cam.lookAt(cam.userData.l);
  W.step(dt); W.render();
}
function finish() { A.done(models.slice().sort((a, b) => b.pts - a.pts).map((m) => ({ p: m.p, score: m.pts, label: `${m.pts} pts` }))); }
export function stop() { if (W) W.dispose(); W = null; A.hud.innerHTML = ""; }
export function onJoin(p) { A.ui(p, { ui: "wait", msg: "Runway Stars in progress - you're in the next game!" }); }
export function onLeave(p) { const m = models.find((q) => q.p === p); if (m) { m.p = { ...p, bot: true }; m.ready = true; m.voted = true; } }
