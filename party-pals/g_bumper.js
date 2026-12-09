// BUMPER BRAWL: cute pals in bumper tubs on a shrinking floating island. Joystick to roll, DASH to ram, BLOCK to turn
// into a heavy rock for a moment. Power-ups: MEGA (huge + heavy) and TURBO (fast). Last pal on the island wins the round.
import { THREE, make3D, mat, mesh, CYL, SPH, tex, toScreen } from "./scene3d.js";
import { cute } from "./cute.js";
import { withBots } from "./consts.js";

const ROUNDS = 3, R0 = 11, RMIN = 4.3;
let A, W, acts = [], R = R0, round = 0, phase = "count", phT = 0, roundT = 0, pups = [], pupT = 0, plat, ring, sea, tags = [], hud = {}, clock = 0;

export function start(api) {
  A = api; acts = []; pups = []; round = 0; clock = 0;
  W = make3D(A.stage, { sky: ["#6fc0ff", "#c9ecff", "#ffe9f5"], fog: [0xd4ecff, 45, 120], shadow: 16 });
  const { scene } = W;
  sea = new THREE.Mesh(new THREE.PlaneGeometry(300, 300, 50, 50).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3fb6f0, roughness: 0.25, flatShading: true }));
  sea.position.y = -3.2; scene.add(sea); sea.userData.y0 = sea.geometry.attributes.position.array.slice();
  plat = new THREE.Group(); scene.add(plat);
  const grass = tex(256, 256, (x, w, h) => { x.fillStyle = "#8fd16a"; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(60,${140 + Math.random() * 60},50,.35)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 5); }
    x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 6; x.beginPath(); x.arc(128, 128, 60, 0, 7); x.stroke(); x.beginPath(); x.arc(128, 128, 8, 0, 7); x.stroke(); });
  plat.add(mesh(CYL, new THREE.MeshStandardMaterial({ map: grass, roughness: 0.9 }), 0, -0.25, 0, 1, 0.5, 1));
  const rock = mesh(new THREE.ConeGeometry(1, 1, 24), mat(0xa0703f, 1), 0, -2.1, 0, 0.98, 3.2, 0.98); rock.rotation.x = Math.PI; plat.add(rock);
  ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 72), new THREE.MeshBasicMaterial({ color: 0xff4757, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; scene.add(ring);
  // little islands with palm trees around
  for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + 0.3, r = 26 + Math.random() * 8, g = new THREE.Group(); g.position.set(Math.cos(a) * r, -2.6, Math.sin(a) * r - 6);
    g.add(mesh(SPH, mat(0xf2d79b, 1), 0, 0, 0, 3, 1, 3)); g.add(mesh(CYL, mat(0x9a6a3a), 0, 2.2, 0, 0.18, 4, 0.18)); for (let q = 0; q < 5; q++) { const l = mesh(SPH, mat(0x3fae4a), Math.cos(q * 1.26) * 1, 4.2, Math.sin(q * 1.26) * 1, 1.4, 0.25, 0.6); l.rotation.y = -q * 1.26; g.add(l); } scene.add(g); }
  // players + bots (at least 4 on the island)
  const list = withBots(A.players(), Math.max(4, A.players().length));
  acts = list.map((o, i) => makeBumper(o.p, i, list.length));
  hud.chips = el("div", "chips"); hud.timer = el("div", "timer");
  A.uiAll({ ui: "stick", a: "DASH", b: "BLOCK", title: "Bumper Brawl" });
  A.music("tense"); newRound();
}
function el(tag, cls) { const e = document.createElement(tag); e.className = cls; A.hud.appendChild(e); return e; }
function makeBumper(p, i) {
  const g = new THREE.Group(), c = new THREE.Color(p.color).getHex();
  g.add(mesh(CYL, mat(0x2a2a3a, 0.5), 0, 0.25, 0, 0.95, 0.4, 0.95));
  g.add(mesh(new THREE.TorusGeometry(0.85, 0.3, 14, 32), mat(c, 0.35, { metalness: 0.1 }), 0, 0.42, 0, 1, 1, 1)); g.children[1].rotation.x = Math.PI / 2;
  const drv = cute({ scene: g, rng: Math.random }, p.kind, { color: p.color, scale: 0.6 }); drv.obj.position.y = 0.2; drv.pose = "sit";
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 14), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.35, emissive: 0x3d9bff, emissiveIntensity: 0.4 }));
  shield.position.y = 0.6; shield.visible = false; g.add(shield);
  W.scene.add(g);
  const tag = el("div", "tag"); tag.style.setProperty("--c", p.color); tag.textContent = p.emoji + " " + p.name;
  return { p, g, drv, shield, tag, x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0, alive: true, dashCd: 0, dashT: 0, blockT: 0, blockCd: 0, big: 0, fast: 0, last: null, lastT: -9, score: 0, ko: 0, ai: { t: 0, wob: Math.random() * 9 } };
}
function newRound() {
  round++; R = R0; roundT = 0; pupT = 4; phase = "count"; phT = 0;
  pups.forEach((u) => W.scene.remove(u.m)); pups = [];
  const n = acts.length; acts.forEach((a, i) => { const ang = i / n * Math.PI * 2 + round; a.x = Math.cos(ang) * 6.5; a.z = Math.sin(ang) * 6.5; a.vx = a.vz = a.y = a.vy = 0; a.alive = true; a.big = a.fast = a.blockT = 0; a.g.visible = true; a.g.scale.setScalar(1); a.drv.pose = "sit"; });
  A.big(`ROUND ${round}`, "#ffc41f");
}
const mass = (a) => (a.big > 0 ? 2.6 : 1) * (a.blockT > 0 ? 5 : 1);
function bot(a) {
  const live = acts.filter((b) => b !== a && b.alive); if (!live.length) return { x: 0, y: 0, a: 0, b: 0 };
  let t = live.reduce((m, b) => (Math.hypot(b.x - a.x, b.z - a.z) < Math.hypot(m.x - a.x, m.z - a.z) ? b : m), live[0]);
  const pu = pups.find((u) => Math.hypot(u.x - a.x, u.z - a.z) < 6); let tx = pu ? pu.x : t.x, tz = pu ? pu.z : t.z;
  const dc = Math.hypot(a.x, a.z); let dx = tx - a.x, dz = tz - a.z;
  if (dc > R - 2.4) { dx = -a.x * 2 + dx * 0.3; dz = -a.z * 2 + dz * 0.3; }
  const d = Math.hypot(dx, dz) || 1; a.ai.wob += 0.02;
  const dt = Math.hypot(t.x - a.x, t.z - a.z), toward = ((t.x - a.x) * a.vx + (t.z - a.z) * a.vz) / (dt * (Math.hypot(a.vx, a.vz) || 1));
  const tDash = t.dashT > 0 && dt < 3.5;
  return { x: dx / d + Math.sin(a.ai.wob) * 0.2, y: dz / d + Math.cos(a.ai.wob) * 0.2, a: dt < 4 && toward > 0.6 && dc < R - 1.5 && Math.random() < 0.08 ? 1 : 0, b: tDash && Math.random() < 0.3 ? 1 : 0 };
}
export function frame(dt) {
  clock += dt; phT += dt;
  if (phase === "count") { const n = 3 - Math.floor(phT); if (Math.floor(phT - dt) !== Math.floor(phT) && n > 0) { A.sfx.beep(false); } if (phT >= 3) { phase = "play"; A.sfx.beep(true); A.big("FIGHT!", "#ff4757"); } }
  if (phase === "play") {
    roundT += dt; R = Math.max(RMIN, R0 - Math.max(0, roundT - 10) * 0.16);
    pupT -= dt; if (pupT <= 0 && pups.length < 2) { pupT = 6 + Math.random() * 3; spawnPup(); }
    for (const a of acts) if (a.alive) control(a, dt);
    collide();
    for (const a of acts) if (a.alive && Math.hypot(a.x, a.z) > R + 0.25) knockOut(a);
    const live = acts.filter((a) => a.alive);
    if (live.length <= 1 || roundT > 75) {
      const win = live.length ? live.reduce((m, a) => (Math.hypot(a.x, a.z) < Math.hypot(m.x, m.z) ? a : m), live[0]) : null;
      if (win) { win.score += 3; A.big(`${win.p.name.toUpperCase()} WINS!`, win.p.color); A.sfx.win(); if (!win.p.bot) A.buzz(win.p, 300); }
      phase = "end"; phT = 0;
    }
  }
  if (phase === "end" && phT > 3.5) { if (round >= ROUNDS) return finish(); newRound(); }
  // falling + visuals
  for (const a of acts) {
    if (!a.alive && a.g.visible) { a.vy -= 25 * dt; a.y += a.vy * dt; a.x += a.vx * dt * 0.5; a.z += a.vz * dt * 0.5; a.g.rotation.z += dt * 4;
      if (a.y < -3 && !a.splashed) { a.splashed = true; W.emit(a.x, -3, a.z, 40, ["#ffffff", "#9fdcff"], 5, 7, 1, 12); A.sfx.splash(); } if (a.y < -8) a.g.visible = false; }
    a.g.position.set(a.x, a.y, a.z); const sp = Math.hypot(a.vx, a.vz);
    if (a.alive) { a.g.rotation.z = 0; if (sp > 0.5) { const yaw = Math.atan2(a.vx, a.vz); let d = yaw - a.drv.obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); a.drv.obj.rotation.y += d * Math.min(1, dt * 10); } }
    a.g.scale.setScalar(THREE.MathUtils.lerp(a.g.scale.x, a.big > 0 ? 1.45 : 1, dt * 6));
    a.shield.visible = a.blockT > 0; a.drv.pose = !a.alive ? "dizzy" : phase === "end" && a.alive ? "cheer" : a.dashT > 0 ? "push" : "sit"; a.drv.update(dt);
    if (a.fast > 0 && Math.random() < 0.5) W.emit(a.x, 0.3, a.z, 1, "#ffc41f", 1, 1, 0.4, 0);
  }
  for (const u of pups) { u.m.rotation.y += dt * 2; u.m.position.y = 0.9 + Math.sin(clock * 3) * 0.15; }
  plat.scale.set(R, 1, R); ring.scale.set(R, R, 1); ring.material.opacity = roundT > 10 && phase === "play" ? 0.35 + Math.abs(Math.sin(clock * 5)) * 0.5 : 0.25;
  const arr = sea.geometry.attributes.position.array, y0 = sea.userData.y0; for (let i = 0; i < arr.length; i += 3) arr[i + 1] = Math.sin(y0[i] * 0.3 + clock) * 0.25 + Math.cos(y0[i + 2] * 0.35 + clock * 0.8) * 0.2; sea.geometry.attributes.position.needsUpdate = true;
  W.step(dt);
  const k = Math.min(1, dt * 2), cy = R * 1.35 + 7, cz = R * 1.15 + 7;
  W.cam.position.lerp(new THREE.Vector3(Math.sin(clock * 0.2) * 2, cy, cz), k); W.cam.lookAt(0, -0.5, 0.6);
  W.render();
  // HUD
  for (const a of acts) { const s = toScreen(W.cam, new THREE.Vector3(a.x, a.y + 2.2 * a.g.scale.x, a.z)); a.tag.style.left = s.x + "px"; a.tag.style.top = s.y + "px"; a.tag.style.display = a.g.visible ? "" : "none"; }
  hud.chips.innerHTML = acts.map((a) => `<div class="chip ${a.alive ? "" : "out"}" style="--c:${a.p.color}">${a.p.emoji} ${a.p.name} · ${a.score}</div>`).join("");
  hud.timer.textContent = phase === "count" ? `Round ${round}/${ROUNDS} · ${Math.max(1, 3 - Math.floor(phT))}` : `Round ${round}/${ROUNDS} · ${Math.max(0, Math.ceil(75 - roundT))}s`;
}
function control(a, dt) {
  const inp = a.p.bot ? bot(a) : A.input(a.p);
  let ix = inp.x, iz = inp.y; const m = Math.hypot(ix, iz); if (m > 1) { ix /= m; iz /= m; }
  a.dashCd -= dt; a.dashT -= dt; a.blockCd -= dt; a.blockT -= dt; a.big -= dt; a.fast -= dt;
  const acc = 30 * (a.fast > 0 ? 1.6 : 1);
  if (a.blockT <= 0) { a.vx += ix * acc * dt; a.vz += iz * acc * dt; }
  if (inp.a && a.dashCd <= 0 && a.blockT <= 0) {
    let dx = ix, dz = iz; if (Math.hypot(dx, dz) < 0.2) { const v = Math.hypot(a.vx, a.vz) || 1; dx = a.vx / v; dz = a.vz / v; }
    const d = Math.hypot(dx, dz) || 1; a.vx += dx / d * 17; a.vz += dz / d * 17; a.dashCd = 1.1; a.dashT = 0.3;
    if (!a.p.bot) { A.sfx.dash(); A.buzz(a.p, 30); } W.emit(a.x, 0.4, a.z, 14, [a.p.color, "#ffffff"], 4, 2, 0.5, 2);
  }
  if (inp.b && a.blockCd <= 0) { a.blockT = 1.1; a.blockCd = 3; }
  const drag = a.blockT > 0 ? 9 : 1.3; a.vx *= 1 - Math.min(1, drag * dt); a.vz *= 1 - Math.min(1, drag * dt);
  const sp = Math.hypot(a.vx, a.vz), cap = a.dashT > 0 ? 24 : 13 * (a.fast > 0 ? 1.4 : 1); if (sp > cap) { a.vx *= cap / sp; a.vz *= cap / sp; }
  a.x += a.vx * dt; a.z += a.vz * dt;
  for (let i = pups.length - 1; i >= 0; i--) { const u = pups[i]; if (Math.hypot(u.x - a.x, u.z - a.z) < 1.4) { W.scene.remove(u.m); pups.splice(i, 1);
    if (u.kind === "MEGA") a.big = 6; else a.fast = 6; A.sfx.power(); A.big(`${a.p.name}: ${u.kind}!`, a.p.color); W.emit(a.x, 1, a.z, 30, [u.col, "#fff"], 5, 4); } }
}
function collide() {
  for (let i = 0; i < acts.length; i++) for (let j = i + 1; j < acts.length; j++) {
    const a = acts[i], b = acts[j]; if (!a.alive || !b.alive) continue;
    const ra = a.big > 0 ? 1.45 : 1, rb = b.big > 0 ? 1.45 : 1, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = 1.15 * (ra + rb);
    if (d >= min || d < 0.001) continue;
    const nx = dx / d, nz = dz / d, ma = mass(a), mb = mass(b), o = min - d;
    a.x -= nx * o * mb / (ma + mb); a.z -= nz * o * mb / (ma + mb); b.x += nx * o * ma / (ma + mb); b.z += nz * o * ma / (ma + mb);
    const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv > 0) continue;
    const e = 1.25 + (a.dashT > 0 || b.dashT > 0 ? 0.5 : 0), jimp = -(1 + e) * rv / (1 / ma + 1 / mb);
    a.vx -= jimp / ma * nx; a.vz -= jimp / ma * nz; b.vx += jimp / mb * nx; b.vz += jimp / mb * nz;
    a.last = b; a.lastT = clock; b.last = a; b.lastT = clock;
    if (-rv > 4) { W.emit((a.x + b.x) / 2, 0.8, (a.z + b.z) / 2, 16, ["#ffc41f", "#ffffff"], 6, 4, 0.5); A.sfx.bump(); [a, b].forEach((q) => !q.p.bot && A.buzz(q.p, 60)); }
  }
}
function knockOut(a) {
  a.alive = false; a.vy = 4; a.splashed = false;
  if (a.last && clock - a.lastT < 3 && a.last.alive) { a.last.score += 1; a.last.ko++; A.toast(`${a.last.p.emoji} ${a.last.p.name} knocked out ${a.p.name}! +1`); }
  else A.toast(`${a.p.emoji} ${a.p.name} fell off!`);
  if (!a.p.bot) A.buzz(a.p, 250);
}
function spawnPup() {
  const kind = Math.random() < 0.5 ? "MEGA" : "TURBO", col = kind === "MEGA" ? 0xff7ad9 : 0xffc41f, ang = Math.random() * 7, r = Math.random() * (R - 2.5);
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.2 })); m.castShadow = true;
  const u = { kind, col, x: Math.cos(ang) * r, z: Math.sin(ang) * r, m }; m.position.set(u.x, 0.9, u.z); W.scene.add(m); pups.push(u);
}
function finish() {
  const rows = [...acts].sort((a, b) => b.score - a.score).map((a) => ({ p: a.p, score: a.score, label: `${a.score} pts · ${a.ko} KO` }));
  A.done(rows);
}
export function stop() { if (W) W.dispose(); W = null; A.hud.innerHTML = ""; }
export function onJoin(p) { A.ui(p, { ui: "wait", msg: "Bumper Brawl in progress - you're in the next game!" }); }
export function onLeave(p) { const a = acts.find((q) => q.p === p); if (a) { a.p = { ...p, bot: true, name: "Bot " + p.name }; } }
