// Shared player looks for every Party Pals game.
export const KINDS = ["chick", "kitty", "panda", "froggy", "piglet", "bunny", "fox", "bear"];
export const COLORS = ["#ff4757", "#3d9bff", "#ffc41f", "#33d17a", "#ff7ad9", "#a66bff", "#ff8a2b", "#20d3c2"];
export const NAMES = { chick: "Chiku", kitty: "Mimi", panda: "Momo", froggy: "Toto", piglet: "Pinky", bunny: "Bunbun", fox: "Foxy", bear: "Coco" };
export const EMOJI = { chick: "🐥", kitty: "🐱", panda: "🐼", froggy: "🐸", piglet: "🐷", bunny: "🐰", fox: "🦊", bear: "🐻" };
// bots fill empty seats in arena games
export function withBots(players, n) {
  const list = players.map((p) => ({ p })), used = new Set(players.map((p) => p.kind));
  for (let k = 0; list.length < n && k < KINDS.length; k++) {
    const kind = KINDS[(k + 3) % KINDS.length]; if (used.has(kind)) continue; used.add(kind);
    const ci = KINDS.indexOf(kind);
    list.push({ p: { k: 100 + k, bot: true, kind, name: "Bot " + NAMES[kind], emoji: EMOJI[kind], color: COLORS[ci], send() {}, inp: {} }, bot: true });
  }
  return list;
}
