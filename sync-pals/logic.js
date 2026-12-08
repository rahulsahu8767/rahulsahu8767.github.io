// Pocket Pals - pure puzzle rules (shared by the game and the level solver). No DOM, no three.js.
// Map chars:  # rock   . grass   _ water (push a crate in = bridge)   I ice (you slide)   P pressure plate
//             D gate (open while ALL plates are pressed by a crate or a pal)   G portal (opens when all stars are taken)
//             S spawn   * star   B crate   K crate on ice   (space) = nothing
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export function parse(lv) {
  const rows = lv.map, h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const T = new Array(w * h).fill("void"), boxes = [], stars = [], spawns = [], plates = [], doors = [];
  const goals = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[y][x] || " ", i = y * w + x;
    T[i] = { "#": "wall", ".": "floor", _: "water", I: "ice", P: "plate", D: "door", G: "goal", S: "floor", "*": "floor", B: "floor", K: "ice", " ": "void" }[c] || "void";
    if (c === "B" || c === "K") boxes.push(i);
    if (c === "*") stars.push(i);
    if (c === "S") spawns.push(i);
    if (c === "P") plates.push(i);
    if (c === "D") doors.push(i);
    if (c === "G") goals.push(i);
  }
  return { ...lv, w, h, T, boxes, stars, spawns, plates, doors, goals, goal: -1 };
}

// first free walkable tiles near the spawns, for 1-4 pals
export function newState(L, n = L.spawns.length) {
  const S = { players: [], boxes: L.boxes.slice(), stars: new Set(L.stars), filled: new Set(), moves: 0, won: false };
  const taken = new Set(L.boxes), q = L.spawns.slice(), seen = new Set(q);
  while (S.players.length < n && q.length) {
    const i = q.shift();
    if ((L.T[i] === "floor" || L.T[i] === "plate") && !taken.has(i) && !L.stars.includes(i)) { S.players.push(i); taken.add(i); }
    for (const [dx, dy] of Object.values(DIRS)) {
      const x = (i % L.w) + dx, y = Math.floor(i / L.w) + dy, j = y * L.w + x;
      if (x >= 0 && y >= 0 && x < L.w && y < L.h && !seen.has(j)) { seen.add(j); q.push(j); }
    }
  }
  return S;
}

export const clone = (S) => ({ players: S.players.slice(), boxes: S.boxes.slice(), stars: new Set(S.stars), filled: new Set(S.filled), moves: S.moves, won: S.won });

export function pressed(L, S, i) { return S.boxes.includes(i) || S.players.includes(i); }
export function gateOpen(L, S) { return L.plates.length > 0 && L.plates.every((i) => pressed(L, S, i)); }
export function doorOpen(L, S, i) { return gateOpen(L, S) || S.players.includes(i); }
const ground = (L, S, i) => { const t = L.T[i]; return t === "floor" || t === "plate" || t === "ice" || t === "goal" || (t === "water" && S.filled.has(i)); };

function nb(L, i, d) {
  const [dx, dy] = DIRS[d], x = (i % L.w) + dx, y = Math.floor(i / L.w) + dy;
  return x < 0 || y < 0 || x >= L.w || y >= L.h ? -1 : y * L.w + x;
}
function canWalk(L, S, i) {
  if (i < 0 || S.players.includes(i) || S.boxes.includes(i)) return false;
  return ground(L, S, i) || (L.T[i] === "door" && gateOpen(L, S));
}
function canBox(L, S, i) {
  if (i < 0 || S.players.includes(i) || S.boxes.includes(i) || S.stars.has(i) || L.goals.includes(i)) return false;
  const t = L.T[i];
  return t === "floor" || t === "plate" || t === "ice" || t === "water";
}

// move pal p one step. Mutates S. Returns null if nothing happens, else an animation/event record.
export function move(L, S, p, d) {
  if (S.won) return null;
  const from = S.players[p], n = nb(L, from, d);
  if (n < 0) return null;
  const r = { p, from, path: [], box: null, stars: [], fill: -1, slide: false, win: false, gate: gateOpen(L, S) };
  const bi = S.boxes.indexOf(n);
  if (bi >= 0) {
    // push a crate; it keeps sliding while it sits on ice; it sinks into water and becomes a bridge
    let at = n, path = [];
    for (;;) {
      const nx = nb(L, at, d);
      if (!canBox(L, S, nx)) break;
      at = nx; path.push(at);
      if (L.T[at] === "water" && !S.filled.has(at)) { S.filled.add(at); r.fill = at; break; }
      if (L.T[at] !== "ice") break;
    }
    if (!path.length) return null;
    r.box = { id: bi, from: n, path };
    if (r.fill >= 0) S.boxes[bi] = -1 - at; // sunk crate = bridge: stored as -1-tile, keeps array ids stable
    else S.boxes[bi] = at;
    S.players[p] = n; r.path.push(n);
  } else {
    if (L.T[n] === "door" && !gateOpen(L, S)) return null;
    if (!canWalk(L, S, n)) return null;
    let at = n; r.path.push(at);
    S.players[p] = at;
    if (S.stars.delete(at)) r.stars.push(at);
    while (L.T[at] === "ice") {
      const nx = nb(L, at, d);
      if (!canWalk(L, S, nx)) break;
      at = nx; r.path.push(at); S.players[p] = at; r.slide = true;
      if (S.stars.delete(at)) r.stars.push(at);
    }
  }
  return r;
}
export const solved = (L, S) => S.stars.size === 0 && L.goals.every((g) => S.players.includes(g));
// SYNC MOVE: every pal steps the same way at once. Front-most pals move first so a line of pals moves together.
export function moveAll(L, S, d) {
  if (S.won) return null;
  const [dx, dy] = DIRS[d], ord = S.players.map((i, p) => p).sort((a, b) => {
    const pa = S.players[a], pb = S.players[b];
    return ((pb % L.w) * dx + Math.floor(pb / L.w) * dy) - ((pa % L.w) * dx + Math.floor(pa / L.w) * dy); });
  const rs = []; for (const p of ord) { const r = move(L, S, p, d); if (r) rs.push(r); }
  if (!rs.length) return null;
  S.moves++; if (solved(L, S)) { S.won = true; rs.win = true; }
  return rs;
}
