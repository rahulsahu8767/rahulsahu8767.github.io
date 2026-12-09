// PARTY PALS hub: one room, one QR. Phones join once, the host picks a game, phones turn into the right controller.
import { host } from "./net.js";
import { unlock, SFX, music } from "./audio.js";
import * as bumper from "./g_bumper.js";
import * as paint from "./g_paint.js";
import * as runway from "./g_runway.js";
import * as doodle from "./g_doodle.js";

const GAMES = [
  { id: "bumper", mod: bumper, name: "Bumper Brawl", emoji: "💥", desc: "Bump everyone off the shrinking island. Dash, block, grab power-ups. Last pal standing wins!", min: 0, pad: "Joystick + DASH / BLOCK" },
  { id: "paint", mod: paint, name: "Paint Blast", emoji: "🎨", desc: "Roll and shoot paint. Cover the most floor in 75 seconds. Splat rivals to freeze them!", min: 0, pad: "Joystick + SHOOT / BOMB" },
  { id: "runway", mod: runway, name: "Runway Stars", emoji: "👗", desc: "Dress your pal for the theme on your phone, walk the runway, then everyone rates the looks!", min: 1, pad: "Dress-up + star voting" },
  { id: "doodle", mod: doodle, name: "Doodle Dash", emoji: "✏️", desc: "Draw the secret word on your phone. Friends race to guess it. Fast guesses score big!", min: 2, pad: "Draw + type guesses" },
];
import { KINDS, COLORS, NAMES, EMOJI } from "./consts.js";
const $ = (id) => document.getElementById(id);
const slots = new Array(8).fill(null), byPeer = new Map(), keys = new Set();
const local = { k: 0, local: true, name: "You", kind: "chick", emoji: "🐥", color: COLORS[0], send() {}, inp: { x: 0, y: 0, a: 0, b: 0 } };
let cur = null, curDef = null, phase = "menu", last = performance.now(), sel = 0;

function mkPlayer(k, id, send) { const kind = KINDS[k]; return { k, id, send, kind, name: NAMES[kind], emoji: EMOJI[kind], color: COLORS[k], inp: { x: 0, y: 0, a: 0, b: 0, t: 0 }, ui: null, on: true }; }
const phones = () => slots.filter(Boolean);
export const api = {
  players: () => (phones().length ? phones() : [local]),
  phones,
  input(p) {
    const kb = p.k === 0 ? { x: (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0), y: (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0),
      a: keys.has("Space") || keys.has("KeyJ") ? 1 : 0, b: keys.has("KeyK") || keys.has("ShiftLeft") ? 1 : 0 } : { x: 0, y: 0, a: 0, b: 0 };
    const i = p.inp || {}, fresh = performance.now() - (i.t || 0) < 1500;
    if (!fresh || (kb.x || kb.y || kb.a || kb.b)) return kb;
    return { x: i.x || 0, y: i.y || 0, a: i.a || 0, b: i.b || 0 };
  },
  ui(p, spec) { p.ui = spec; p.send({ t: "ui", ...spec }); },
  uiAll(f) { phones().forEach((p) => api.ui(p, typeof f === "function" ? f(p) : f)); },
  send: (p, m) => p.send(m), sendAll: (m) => phones().forEach((p) => p.send(m)), buzz: (p, ms) => p.send({ t: "buzz", ms }),
  stage: $("stage"), hud: $("hud"), sfx: SFX, music,
  toast(s) { const e = $("toast"); e.textContent = s; e.classList.add("on"); clearTimeout(api._tt); api._tt = setTimeout(() => e.classList.remove("on"), 2300); },
  big(s, c = "#fff") { const e = $("big"); e.textContent = s; e.style.color = c; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); },
  done(rows) { // rows: [{p, score, label}] best first
    stopGame(); phase = "results"; SFX.win(); music("chill");
    $("resTitle").textContent = `${curDef.emoji} ${curDef.name} - Results`;
    $("resRows").innerHTML = rows.map((r, i) => `<div class="res" style="--c:${r.p.color}"><b>${["🥇", "🥈", "🥉"][i] || i + 1 + "."}</b> ${r.p.emoji} ${r.p.name}<span>${r.label ?? r.score}</span></div>`).join("");
    rows.forEach((r, i) => !r.p.bot && api.ui(r.p, { ui: "wait", msg: i === 0 ? "🏆 YOU WON!" : `You finished #${i + 1}`, go: "Back to menu" }));
    show("results");
  },
};

// ------------------------------------------------------------------ games
function startGame(i) {
  const g = GAMES[i]; unlock();
  if (phones().length < g.min) { api.toast(g.min === 1 ? "This game needs at least 1 phone. Scan the QR!" : `This game needs ${g.min}+ phones. Scan the QR!`); SFX.bad(); return; }
  curDef = g; cur = g.mod; phase = "game"; show("game"); $("hud").innerHTML = "";
  cur.start(api);
}
function stopGame() { if (cur) { try { cur.stop(); } catch (e) { console.error(e); } } cur = null; $("hud").innerHTML = ""; $("stage").innerHTML = ""; }
function menu() { if (cur) stopGame(); phase = "menu"; show("menu"); music("chill"); renderMenu(); api.uiAll((p) => menuUI(p)); }
const leader = () => phones()[0];
const menuUI = (p) => ({ ui: "menu", leader: p === leader(), games: GAMES.map((g) => ({ id: g.id, name: g.name, emoji: g.emoji, pad: g.pad })) });
function renderMenu() {
  $("cards").innerHTML = GAMES.map((g, i) => `<button class="gcard ${i === sel ? "sel" : ""}" data-i="${i}"><div class="ge">${g.emoji}</div><div class="gn">${g.name}</div><div class="gd">${g.desc}</div><div class="gp">📱 ${g.pad}${g.min ? ` · ${g.min}+ phones` : " · bots fill empty seats"}</div></button>`).join("")
    + `<a class="gcard" href="../turbo-pals/"><div class="ge">🏎️</div><div class="gn">Turbo Pals Rally</div><div class="gd">Kart racing with tilt steering, drifts and nitro (opens its own room).</div><div class="gp">📱 Steering wheel</div></a>`;
  document.querySelectorAll(".gcard[data-i]").forEach((b) => (b.onclick = () => startGame(+b.dataset.i)));
}
function show(p) { document.body.dataset.phase = p; }
function players() {
  const html = slots.map((p, k) => (p ? `<div class="pl" style="--c:${p.color}">${p.emoji} ${p.name}${p === leader() ? " 👑" : ""}</div>` : "")).join("") || `<div class="pl empty">No phones yet - scan the QR (up to 8)</div>`;
  document.querySelectorAll(".players").forEach((e) => (e.innerHTML = html));
}

// ------------------------------------------------------------------ phones
host((peer, m) => {
  const p = byPeer.get(peer); if (!p) return;
  if (m.t === "in") { Object.assign(p.inp, { x: +m.x || 0, y: +m.y || 0, a: m.a ? 1 : 0, b: m.b ? 1 : 0, t: performance.now() }); return; }
  if (m.t === "pick" && phase === "menu" && p === leader()) { const i = GAMES.findIndex((g) => g.id === m.id); if (i >= 0) startGame(i); return; }
  if (m.t === "act" && m.a === "go") { if (phase === "results") menu(); return; }
  if (m.t === "act" && m.a === "menu" && p === leader()) { menu(); return; }
  if (cur && cur.onMsg) cur.onMsg(p, m);
}, (peer, send, meta) => {
  let k = slots.findIndex((s) => s && s.id === meta.id); if (k < 0) k = slots.findIndex((s) => !s);
  if (k < 0) { send({ t: "full" }); return; }
  const p = slots[k] && slots[k].id === meta.id ? Object.assign(slots[k], { send, on: true }) : (slots[k] = mkPlayer(k, meta.id, send));
  byPeer.set(peer, p);
  send({ t: "you", k, name: p.name, emoji: p.emoji, color: p.color });
  SFX.join(); api.toast(`${p.emoji} ${p.name} joined!`); players();
  if (phase === "menu") api.uiAll((q) => menuUI(q));
  else if (phase === "results") api.ui(p, { ui: "wait", msg: "Results on the big screen", go: "Back to menu" });
  else if (cur && cur.onJoin) cur.onJoin(p); else api.ui(p, { ui: "wait", msg: "Game in progress - you join the next one!" });
}, (peer) => {
  const p = byPeer.get(peer); byPeer.delete(peer); if (!p) return;
  slots[p.k] = null; api.toast(`${p.name} left`); players();
  if (cur && cur.onLeave) cur.onLeave(p);
  if (phase === "menu") api.uiAll((q) => menuUI(q));
}, (code) => {
  const url = new URL("pad.html?r=" + code, location.href).href;
  document.querySelectorAll(".code").forEach((e) => (e.textContent = code));
  document.querySelectorAll(".url").forEach((e) => (e.textContent = url.replace(/^https?:\/\//, "")));
  const qr = qrcode(0, "M"); qr.addData(url); qr.make();
  document.querySelectorAll(".qr").forEach((e) => (e.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 1, scalable: true })));
});

addEventListener("keydown", (e) => {
  unlock(); keys.add(e.code); if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (phase === "menu") { if (e.code === "ArrowRight") sel = (sel + 1) % GAMES.length; if (e.code === "ArrowLeft") sel = (sel + GAMES.length - 1) % GAMES.length; if (e.code === "Enter") startGame(sel); renderMenu(); }
  else if (e.code === "Escape") menu();
  else if (phase === "results" && e.code === "Enter") menu();
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("pointerdown", unlock);
$("backBtn").onclick = () => menu(); $("resBtn").onclick = () => menu();
function loop(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  if (cur && cur.frame) { try { cur.frame(dt); } catch (e) { console.error(e); } }
  requestAnimationFrame(loop);
}
players(); menu(); requestAnimationFrame(loop);
window.PARTY = { startGame, menu, api, get phase() { return phase; } };
