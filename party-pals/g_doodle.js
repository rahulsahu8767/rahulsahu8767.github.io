// DOODLE DASH: one player draws a secret word on their phone (live on the big screen), everyone else types guesses.
// Faster guesses = more points; the artist earns points for every correct guess. Letters are hinted as time runs.
const WORDS = ("cat dog fish bird rabbit panda lion elephant giraffe snake turtle frog bee butterfly spider octopus whale penguin owl unicorn dragon " +
  "pizza burger icecream cake donut banana apple cherry watermelon carrot popcorn cookie sandwich noodles egg cupcake lollipop " +
  "house castle tent bridge tower rocket airplane car bus bicycle train boat ship helicopter tractor submarine " +
  "sun moon star cloud rain rainbow snowman volcano mountain island tree flower cactus mushroom leaf fire lightning " +
  "phone laptop camera guitar piano drum robot crown glasses umbrella balloon kite clock key lamp chair bed door ladder " +
  "football cricket basketball trophy medal skateboard swing slide pool beach tshirt shoe hat sock dress backpack " +
  "ghost alien mermaid pirate ninja wizard superhero princess king queen angel monster zombie vampire " +
  "heart smile sleep dance swim jump fly sneeze laugh cry music party gift candle").split(" ");
const CHOOSE = 12, DRAW = 75;
let A, root, board, bx, feed, side, top, phase, phT = 0, order = [], turn = -1, drawer = null, word = "", hint = [], guessed = new Set(), scores = new Map(), asp = 0.75, choices = [], feedL = [];

export function start(api) {
  A = api; phase = "idle"; turn = -1; scores = new Map(); feedL = [];
  root = document.createElement("div"); Object.assign(root.style, { position: "absolute", inset: "0", background: "radial-gradient(circle at 15% 20%,#ffd36e55 0,transparent 30%),radial-gradient(circle at 85% 80%,#7ad9ff55 0,transparent 35%),#fff6e9", display: "flex", gap: "18px", padding: "84px 18px 18px", boxSizing: "border-box" });
  A.stage.appendChild(root);
  const wrap = document.createElement("div"); Object.assign(wrap.style, { flex: "1", display: "flex", alignItems: "center", justifyContent: "center", minWidth: 0 });
  board = document.createElement("canvas"); Object.assign(board.style, { background: "#fff", borderRadius: "22px", boxShadow: "0 10px 0 #e8d5b5, 0 14px 40px rgba(0,0,0,.15)", border: "6px solid #2a2070" });
  wrap.appendChild(board); root.appendChild(wrap); bx = board.getContext("2d");
  side = document.createElement("div"); Object.assign(side.style, { width: "320px", display: "flex", flexDirection: "column", gap: "12px", color: "#2a2070" }); root.appendChild(side);
  side.innerHTML = `<div style="background:#2a2070;color:#fff;border-radius:18px;padding:12px"><b style="font-size:20px">🏆 Scores</b><div id="dsc"></div></div><div style="background:#fff;border-radius:18px;padding:12px;flex:1;overflow:hidden;box-shadow:0 6px 0 #e8d5b5"><b>💬 Guesses</b><div id="dfeed" style="display:flex;flex-direction:column;gap:4px;margin-top:6px;font-size:16px"></div></div>`;
  top = document.createElement("div"); Object.assign(top.style, { position: "absolute", left: "18px", right: "18px", top: "14px", display: "flex", gap: "14px", alignItems: "center", justifyContent: "center" });
  A.hud.appendChild(top);
  A.api = A; A.music("chill");
  const ps = A.players().filter((p) => !p.local); ps.forEach((p) => scores.set(p, 0));
  order = [...ps].sort(() => Math.random() - 0.5); if (order.length <= 3) order = [...order, ...order];
  sizeBoard(); addEventListener("resize", sizeBoard); nextTurn();
}
function sizeBoard() { const wrapW = innerWidth - 380, wrapH = innerHeight - 110; let w = wrapW, h = w / asp; if (h > wrapH) { h = wrapH; w = h * asp; } board.width = w * 2; board.height = h * 2; board.style.width = w + "px"; board.style.height = h + "px"; redraw(); }
let strokes = [];
function redraw() { bx.fillStyle = "#fff"; bx.fillRect(0, 0, board.width, board.height); for (const s of strokes) drawStroke(s); }
function drawStroke(s) { bx.strokeStyle = s.c; bx.lineWidth = s.w * board.width; bx.lineCap = bx.lineJoin = "round"; bx.beginPath(); bx.moveTo(s.s[0] * board.width, s.s[1] * board.height); for (let i = 2; i < s.s.length; i += 2) bx.lineTo(s.s[i] * board.width, s.s[i + 1] * board.height); bx.stroke(); }
function nextTurn() {
  turn++; strokes = []; redraw(); guessed = new Set();
  const live = order.filter((p) => scores.has(p));
  if (turn >= order.length || live.length < 2) return finish();
  drawer = order[turn]; if (!scores.has(drawer)) return nextTurn();
  choices = [...WORDS].sort(() => Math.random() - 0.5).slice(0, 3);
  phase = "choose"; phT = 0; word = "";
  A.ui(drawer, { ui: "choose", words: choices });
  A.phones().filter((p) => p !== drawer).forEach((p) => A.ui(p, { ui: "wait", msg: `${drawer.emoji} ${drawer.name} is picking a word…` }));
  A.big(`${drawer.name} draws!`, drawer.color); A.sfx.power(); post(`✏️ ${drawer.name} is the artist`, drawer.color);
}
function beginDraw(i) {
  word = choices[i] || choices[0]; hint = word.split("").map(() => false); phase = "draw"; phT = 0;
  A.ui(drawer, { ui: "draw", word: word.toUpperCase() });
  A.phones().filter((p) => p !== drawer).forEach((p) => A.ui(p, { ui: "guess", hint: hintText() }));
}
const hintText = () => word.split("").map((c, i) => (hint[i] ? c.toUpperCase() : "_")).join(" ");
const norm = (s) => s.toLowerCase().replace(/[^a-z]/g, "");
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
function post(html, color = "#2a2070") { feedL.unshift(`<div style="color:${color};font-weight:700">${html}</div>`); feedL = feedL.slice(0, 14); const f = document.getElementById("dfeed"); if (f) f.innerHTML = feedL.join(""); }
export function onMsg(p, m) {
  if (m.t === "word" && phase === "choose" && p === drawer) beginDraw(m.i);
  if (p === drawer && phase === "draw") {
    if (m.t === "asp" && m.r > 0.3 && m.r < 3) { asp = m.r; sizeBoard(); }
    if (m.t === "st" && Array.isArray(m.s)) { const s = { c: String(m.c).slice(0, 9), w: Math.min(0.05, +m.w || 0.01), s: m.s.slice(0, 2000).map(Number) }; strokes.push(s); drawStroke(s); }
    if (m.t === "clr") { strokes = []; redraw(); }
  }
  if (m.t === "guess" && phase === "draw" && p !== drawer && !guessed.has(p) && scores.has(p)) {
    const g = norm(String(m.text).slice(0, 40)), w = norm(word);
    if (g === w) {
      guessed.add(p); const pts = 100 + Math.round((DRAW - phT) * 2); scores.set(p, scores.get(p) + pts); scores.set(drawer, scores.get(drawer) + 50);
      A.send(p, { t: "gres", ok: true, msg: `✔ Correct! +${pts}` }); A.buzz(p, 150); A.sfx.good(); post(`🎉 ${p.name} guessed it! +${pts}`, "#1f9d55"); A.toast(`${p.emoji} ${p.name} got it!`);
      const need = A.phones().filter((q) => q !== drawer && scores.has(q)).length; if (guessed.size >= need) endTurn();
    } else if (w.length > 3 && lev(g, w) === 1) { A.send(p, { t: "gres", close: true, msg: `"${m.text}" is SO close!` }); post(`${p.name}: so close! 🔥`, "#d97706"); }
    else { A.send(p, { t: "gres", msg: `✘ ${m.text}` }); post(`${p.name}: ${escapeHtml(String(m.text).slice(0, 24))}`); }
  }
}
const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function endTurn() { phase = "reveal"; phT = 0; A.big(word.toUpperCase(), "#ff4757"); post(`The word was <b>${word.toUpperCase()}</b>`, "#ff4757"); A.uiAll({ ui: "wait", msg: `The word was ${word.toUpperCase()}` }); if (!guessed.size) A.sfx.bad(); else A.sfx.win(); }
export function frame(dt) {
  phT += dt;
  if (phase === "choose" && phT > CHOOSE) beginDraw(Math.floor(Math.random() * 3));
  if (phase === "draw") {
    const t = DRAW - phT, L = word.length;
    for (const at of [0.45, 0.7]) if (phT / DRAW > at && hint.filter(Boolean).length < Math.floor(L * at * 0.5)) { const hidden = hint.map((h, i) => (h ? -1 : i)).filter((i) => i >= 0); hint[hidden[Math.floor(Math.random() * hidden.length)]] = true; A.phones().filter((p) => p !== drawer && !guessed.has(p)).forEach((p) => A.ui(p, { ui: "guess", hint: hintText() })); A.sfx.tick(); }
    if (t <= 0) endTurn();
  }
  if (phase === "reveal" && phT > 4) nextTurn();
  const dname = drawer ? `${drawer.emoji} <b style="color:${drawer.color}">${drawer.name}</b>` : "";
  const mid = phase === "draw" ? `<span style="letter-spacing:8px;font-size:34px">${hintText()}</span> <small>(${word.length})</small>` : phase === "choose" ? `${dname} is choosing a word…` : phase === "reveal" ? `It was <b style="color:#ff4757">${word.toUpperCase()}</b>` : "";
  top.innerHTML = `<div class="card" style="font-size:20px">${dname} ${phase === "draw" ? "is drawing" : ""}</div><div class="card" style="font-size:24px;font-weight:700">${mid}</div><div class="card" style="font-size:28px;font-weight:700">⏱ ${phase === "draw" ? Math.ceil(DRAW - phT) : phase === "choose" ? Math.ceil(CHOOSE - phT) : "-"}</div>`;
  const sc = document.getElementById("dsc"); if (sc) sc.innerHTML = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([p, s]) => `<div style="display:flex;justify-content:space-between;font-size:18px;margin-top:4px"><span>${p.emoji} ${p.name}${p === drawer ? " ✏️" : guessed.has(p) ? " ✔" : ""}</span><b>${s}</b></div>`).join("");
}
function finish() { A.done([...scores.entries()].sort((a, b) => b[1] - a[1]).map(([p, s]) => ({ p, score: s, label: `${s} pts` }))); }
export function stop() { removeEventListener("resize", sizeBoard); A.hud.innerHTML = ""; phase = "idle"; }
export function onJoin(p) { scores.set(p, 0); order.push(p); A.ui(p, phase === "draw" ? { ui: "guess", hint: hintText() } : { ui: "wait", msg: "Joining Doodle Dash…" }); }
export function onLeave(p) { scores.delete(p); if (p === drawer && (phase === "draw" || phase === "choose")) endTurn(); }
