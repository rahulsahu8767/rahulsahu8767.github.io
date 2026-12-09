// PAINT BLAST: pals on paint rollers. Roll to paint the floor, SHOOT paint blobs (a hit freezes a rival), BOMB for a
// big splash. Paint ammo refills fastest on your own colour. Most floor covered after 75 s wins.
import { THREE, make3D, mat, mesh, BOX, CYL, toScreen } from "./scene3d.js";
import { cute } from "./cute.js";
import { withBots } from "./consts.js";

const HALF = 14, G = 56, CELL = (HALF * 2) / G, TIME = 75, TS = 1024;
let A, W, acts = [], blobs = [], grid, cvs, ctx, floorTex, dirty = false, obst = [], phase = "count", phT = 0, t = 0, clock = 0, hud = {}, cover = [], coverT = 0;

export function start(api) {
  A = api; acts = []; blobs = []; t = 0; clock = 0; phase = "count"; phT = 0;
  W = make3D(A.stage, { sky: ["#3b2b8f", "#7a5cff", "#ffb3e6"], fog: [0x8a6cff, 50, 120], shadow: 20 });
  const { scene } = W;
  // paintable floor (canvas texture + ownership grid)
  cvs = document.createElement("canvas"); cvs.width = cvs.height = TS; ctx = cvs.getContext("2d");
  ctx.fillStyle = "#e9e4f5"; ctx.fillRect(0, 0, TS, TS); ctx.strokeStyle = "#d6cfea"; ctx.lineWidth = 3;
  for (let i = 0; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(i * TS / 14, 0); ctx.lineTo(i * TS / 14, TS); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * TS / 14); ctx.lineTo(TS, i * TS / 14); ctx.stroke(); }
  floorTex = new THREE.CanvasTexture(cvs); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  grid = new Int8Array(G * G).fill(-1);
  const base = mesh(BOX, mat(0x4a3a9a), 0, -0.63, 0, HALF * 2 + 2, 1.2, HALF * 2 + 2); base.castShadow = false; scene.add(base);
  for (const [x, z, w, d] of [[0, -HALF - 0.4, HALF * 2 + 1.6, 0.8], [0, HALF + 0.4, HALF * 2 + 1.6, 0.8], [-HALF - 0.4, 0, 0.8, HALF * 2], [HALF + 0.4, 0, 0.8, HALF * 2]]) scene.add(mesh(BOX, mat(0xff7ad9, 0.4), x, 0.4, z, w, 0.8, d));
  // obstacles (symmetric): paint can towers + crates
  obst = [];
  const O = [[-6, -6, 2.4], [6, -6, 2.4], [-6, 6, 2.4], [6, 6, 2.4], [0, 0, 3.2], [-10, 0, 1.6], [10, 0, 1.6], [0, -10, 1.6], [0, 10, 1.6]];
  const cols = [0xff4757, 0x3d9bff, 0xffc41f, 0x33d17a, 0xa66bff];
  O.forEach(([x, z, s], i) => { obst.push({ x, z, h: s / 2 });
    if (i === 4) { const c = mesh(CYL, mat(0xffffff, 0.3), x, 1.2, z, s / 2, 2.4, s / 2); scene.add(c); scene.add(mesh(CYL, mat(cols[i % 5], 0.4), x, 2.5, z, s / 2 + 0.05, 0.3, s / 2 + 0.05)); }
    else scene.add(mesh(BOX, mat(cols[i % 5], 0.45), x, s * 0.45, z, s, s * 0.9, s)); });
  // pals
  const list = withBots(A.players(), Math.max(4, A.players().length));
  const spawns = [[-11, -11], [11, 11], [11, -11], [-11, 11], [0, -12], [0, 12], [-12, 0], [12, 0]];
  acts = list.map((o, i) => makeRoller(o.p, spawns[i % 8]));
  acts.forEach((a, i) => stamp(a.x, a.z, 2.2, i));
  hud.bar = el("div", ""); Object.assign(hud.bar.style, { position: "absolute", left: "50%", top: "62px", transform: "translateX(-50%)", width: "min(70vw,760px)", height: "22px", borderRadius: "12px", overflow: "hidden", display: "flex", background: "rgba(255,255,255,.25)", boxShadow: "0 4px 14px rgba(0,0,0,.25)" });
  hud.chips = el("div", "chips"); hud.chips.style.top = "96px"; hud.timer = el("div", "timer");
  A.uiAll({ ui: "stick", a: "SHOOT", b: "BOMB", title: "Paint Blast" });
  A.music("fun"); A.big("GET READY!", "#ffc41f");
}
function el(tag, cls) { const e = document.createElement(tag); e.className = cls; A.hud.appendChild(e); return e; }
function makeRoller(p, [x, z]) {
  const g = new THREE.Group(), c = new THREE.Color(p.color).getHex();
  const roller = mesh(CYL, mat(c, 0.3), 0, 0.35, 0.95, 0.35, 1.5, 0.35); roller.rotation.z = Math.PI / 2; g.add(roller);
  g.add(mesh(BOX, mat(0x333344), 0, 0.55, 0.55, 0.08, 0.08, 0.8));
  const tank = mesh(CYL, mat(0xffffff, 0.3), 0, 1.25, -0.55, 0.28, 0.6, 0.28); g.add(tank); const lvl = mesh(CYL, mat(c, 0.3), 0, 1.25, -0.55, 0.29, 0.6, 0.29); g.add(lvl);
  const drv = cute({ scene: g, rng: Math.random }, p.kind, { color: p.color, scale: 0.62 });
  W.scene.add(g);
  const tag = el("div", "tag"); tag.style.setProperty("--c", p.color); tag.textContent = p.emoji + " " + p.name;
  return { p, g, drv, roller, lvl, tag, x, z, vx: 0, vz: 0, yaw: Math.atan2(-x, -z), ammo: 100, stun: 0, cd: 0, bombCd: 0, idx: 0, ai: { tx: 0, tz: 0, t: 0 } };
}
const cellOf = (x, z) => [Math.floor((x + HALF) / CELL), Math.floor((z + HALF) / CELL)];
function stamp(x, z, r, owner) {
  const [cx, cz] = cellOf(x, z), n = Math.ceil(r / CELL);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const gx = cx + i, gz = cz + j; if (gx < 0 || gz < 0 || gx >= G || gz >= G) continue;
    const wx = -HALF + (gx + 0.5) * CELL, wz = -HALF + (gz + 0.5) * CELL; if ((wx - x) ** 2 + (wz - z) ** 2 <= r * r) grid[gz * G + gx] = owner; }
  const px = (x + HALF) / (HALF * 2) * TS, pz = (z + HALF) / (HALF * 2) * TS, pr = r / (HALF * 2) * TS;
  ctx.fillStyle = acts[owner] ? acts[owner].p.color : "#fff"; ctx.beginPath(); ctx.arc(px, pz, pr, 0, 7); ctx.fill();
  if (r > 1) for (let k = 0; k < 6; k++) { const a = Math.random() * 7, d = pr * (0.9 + Math.random() * 0.35); ctx.beginPath(); ctx.arc(px + Math.cos(a) * d, pz + Math.sin(a) * d, pr * (0.08 + Math.random() * 0.12), 0, 7); ctx.fill(); }
  dirty = true;
}
const ownerAt = (x, z) => { const [gx, gz] = cellOf(x, z); return gx < 0 || gz < 0 || gx >= G || gz >= G ? -2 : grid[gz * G + gx]; };
function bot(a, i) {
  a.ai.t -= 1 / 60;
  if (a.ai.t <= 0 || Math.hypot(a.ai.tx - a.x, a.ai.tz - a.z) < 1.2) {
    let best = null, bs = -1; for (let k = 0; k < 14; k++) { const tx = (Math.random() - 0.5) * (HALF * 2 - 3), tz = (Math.random() - 0.5) * (HALF * 2 - 3), o = ownerAt(tx, tz), d = Math.hypot(tx - a.x, tz - a.z);
      const s = (o === i ? 0 : o === -1 ? 2 : 3) - d * 0.08 + Math.random(); if (s > bs) { bs = s; best = [tx, tz]; } }
    a.ai.tx = best[0]; a.ai.tz = best[1]; a.ai.t = 2 + Math.random() * 2;
  }
  let dx = a.ai.tx - a.x, dz = a.ai.tz - a.z; const d = Math.hypot(dx, dz) || 1;
  const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
  const foe = acts.find((b) => b !== a && b.stun <= 0 && Math.hypot(b.x - a.x, b.z - a.z) < 8 && ((b.x - a.x) * fx + (b.z - a.z) * fz) / Math.hypot(b.x - a.x, b.z - a.z) > 0.85);
  const near = acts.filter((b) => b !== a && Math.hypot(b.x - a.x, b.z - a.z) < 2.6).length;
  return { x: dx / d, y: dz / d, a: foe && a.ammo > 30 && Math.random() < 0.15 ? 1 : 0, b: near && Math.random() < 0.05 ? 1 : 0 };
}
export function frame(dt) {
  clock += dt; phT += dt;
  if (phase === "count") { if (Math.floor(phT - dt) !== Math.floor(phT) && phT < 3) A.sfx.beep(false); if (phT >= 3) { phase = "play"; A.sfx.beep(true); A.big("PAINT!", "#ff7ad9"); } }
  if (phase === "play") {
    t += dt;
    if (TIME - t <= 10 && TIME - t + dt > 10) A.big("10 SECONDS!", "#ffc41f");
    acts.forEach((a, i) => control(a, i, dt));
    for (let i = blobs.length - 1; i >= 0; i--) { const b = blobs[i]; b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, 0.7 + Math.sin(b.life * 8) * 0.1, b.z);
      const hit = acts.find((a) => a !== b.own && Math.hypot(a.x - b.x, a.z - b.z) < 1);
      const wall = Math.abs(b.x) > HALF - 0.3 || Math.abs(b.z) > HALF - 0.3 || obst.some((o) => Math.abs(b.x - o.x) < o.h && Math.abs(b.z - o.z) < o.h);
      if (hit || wall || b.life <= 0) { stamp(b.x, b.z, hit ? 1.8 : 1.5, b.oi); W.emit(b.x, 0.6, b.z, 18, b.own.p.color, 5, 3, 0.5); A.sfx.splat(); W.scene.remove(b.m); blobs.splice(i, 1);
        if (hit && hit.stun <= 0) { hit.stun = 1.5; A.toast(`${b.own.p.emoji} ${b.own.p.name} splatted ${hit.p.name}!`); if (!hit.p.bot) A.buzz(hit.p, 200); } } }
    if (t >= TIME) { phase = "end"; phT = 0; calcCover(); const w = acts[cover.indexOf(Math.max(...cover))]; A.big(`${w.p.name.toUpperCase()} WINS!`, w.p.color); A.sfx.win(); }
  }
  if (phase === "end" && phT > 3) return finish();
  coverT -= dt; if (coverT <= 0) { coverT = 0.3; calcCover(); }
  if (dirty) { floorTex.needsUpdate = true; dirty = false; }
  for (const a of acts) {
    a.g.position.set(a.x, 0, a.z); let d = a.yaw - a.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); a.g.rotation.y += d * Math.min(1, dt * 12);
    a.roller.rotation.x += Math.hypot(a.vx, a.vz) * dt * 2; a.lvl.scale.y = 0.6 * Math.max(0.05, a.ammo / 100); a.lvl.position.y = 0.95 + 0.3 * Math.max(0.05, a.ammo / 100);
    a.drv.pose = a.stun > 0 ? "dizzy" : phase === "end" ? (cover[acts.indexOf(a)] === Math.max(...cover) ? "cheer" : "sad") : Math.hypot(a.vx, a.vz) > 1 ? "walk" : "idle"; a.drv.update(dt);
  }
  W.step(dt);
  W.cam.position.lerp(new THREE.Vector3(0, 27, 21), Math.min(1, dt * 2)); W.cam.lookAt(0, 0, 1.5); W.render();
  for (const a of acts) { const s = toScreen(W.cam, new THREE.Vector3(a.x, 2.2, a.z)); a.tag.style.left = s.x + "px"; a.tag.style.top = s.y + "px"; }
  const tot = G * G; hud.bar.innerHTML = acts.map((a, i) => `<div style="width:${cover[i] / tot * 100}%;background:${a.p.color}"></div>`).join("");
  hud.chips.innerHTML = acts.map((a, i) => `<div class="chip" style="--c:${a.p.color}">${a.p.emoji} ${a.p.name} · ${Math.round(cover[i] / tot * 100)}%</div>`).join("");
  hud.timer.textContent = phase === "count" ? `${Math.max(1, 3 - Math.floor(phT))}` : `⏱ ${Math.max(0, Math.ceil(TIME - t))}s`;
}
function control(a, i, dt) {
  a.cd -= dt; a.bombCd -= dt;
  if (a.stun > 0) { a.stun -= dt; a.vx *= 0.9; a.vz *= 0.9; return; }
  const inp = a.p.bot ? bot(a, i) : A.input(a.p); let ix = inp.x, iz = inp.y; const m = Math.hypot(ix, iz); if (m > 1) { ix /= m; iz /= m; }
  const own = ownerAt(a.x, a.z) === i, sp = own ? 8.5 : 6.8;
  a.vx += (ix * sp - a.vx) * Math.min(1, dt * 8); a.vz += (iz * sp - a.vz) * Math.min(1, dt * 8);
  if (m > 0.2) a.yaw = Math.atan2(ix, iz);
  let nx = a.x + a.vx * dt, nz = a.z + a.vz * dt; nx = Math.max(-HALF + 0.8, Math.min(HALF - 0.8, nx)); nz = Math.max(-HALF + 0.8, Math.min(HALF - 0.8, nz));
  for (const o of obst) { const dx = nx - o.x, dz = nz - o.z, h = o.h + 0.7; if (Math.abs(dx) < h && Math.abs(dz) < h) { if (h - Math.abs(dx) < h - Math.abs(dz)) nx = o.x + Math.sign(dx) * h; else nz = o.z + Math.sign(dz) * h; } }
  for (const b of acts) if (b !== a) { const dx = nx - b.x, dz = nz - b.z, d = Math.hypot(dx, dz); if (d < 1.4 && d > 0.01) { nx += dx / d * (1.4 - d) * 0.5; nz += dz / d * (1.4 - d) * 0.5; } }
  a.x = nx; a.z = nz;
  if (Math.hypot(a.vx, a.vz) > 0.5) { const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); a.idx++; if (a.idx % 2 === 0) stamp(a.x + fx * 0.9, a.z + fz * 0.9, 0.85, i); }
  a.ammo = Math.min(100, a.ammo + (own ? 30 : 8) * dt);
  if (inp.a && a.cd <= 0 && a.ammo >= 12) {
    a.cd = 0.28; a.ammo -= 12; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshStandardMaterial({ color: a.p.color, emissive: a.p.color, emissiveIntensity: 0.3 })); m2.castShadow = true; W.scene.add(m2);
    blobs.push({ x: a.x + fx * 1.2, z: a.z + fz * 1.2, vx: fx * 17, vz: fz * 17, life: 0.6, own: a, oi: i, m: m2 }); if (!a.p.bot) A.sfx.shoot();
  }
  if (inp.b && a.bombCd <= 0) {
    a.bombCd = 7; stamp(a.x, a.z, 3.3, i); W.emit(a.x, 0.8, a.z, 60, [a.p.color, "#ffffff"], 9, 5, 0.8); A.sfx.splat(); A.sfx.bump();
    for (const b of acts) if (b !== a && Math.hypot(b.x - a.x, b.z - a.z) < 2.8 && b.stun <= 0) { b.stun = 1; if (!b.p.bot) A.buzz(b.p, 150); }
    if (!a.p.bot) A.buzz(a.p, 80);
  }
}
function calcCover() { cover = acts.map(() => 0); for (let i = 0; i < grid.length; i++) if (grid[i] >= 0) cover[grid[i]]++; }
function finish() { calcCover(); const tot = G * G; A.done(acts.map((a, i) => ({ p: a.p, score: cover[i], label: Math.round(cover[i] / tot * 100) + "% painted" })).sort((x, y) => y.score - x.score)); }
export function stop() { if (W) W.dispose(); W = null; blobs = []; A.hud.innerHTML = ""; }
export function onJoin(p) { A.ui(p, { ui: "wait", msg: "Paint Blast in progress - you're in the next game!" }); }
export function onLeave(p) { const a = acts.find((q) => q.p === p); if (a) a.p = { ...p, bot: true, name: "Bot " + p.name }; }
