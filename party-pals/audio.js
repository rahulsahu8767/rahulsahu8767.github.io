// Tiny synth: every sound in Party Pals is generated, no audio files.
let AC = null, master = null, mus = null;
export function unlock() { if (!AC) { AC = new AudioContext(); master = AC.createGain(); master.gain.value = 0.85; master.connect(AC.destination); } if (AC.state === "suspended") AC.resume(); }
export function tone(f, d, type = "sine", g = 0.12, slide = 0, delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay, o = AC.createOscillator(), v = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, f + slide), t + d);
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(v); v.connect(master); o.start(t); o.stop(t + d + 0.02);
}
export function noise(d, g = 0.2, freq = 900, delay = 0) {
  if (!AC) return; const t = AC.currentTime + delay, b = AC.createBuffer(1, Math.max(1, AC.sampleRate * d), AC.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), v = AC.createGain(); s.buffer = b; f.type = "lowpass"; f.frequency.value = freq; v.gain.value = g;
  s.connect(f); f.connect(v); v.connect(master); s.start(t);
}
const arp = (ns, d = 0.07, type = "triangle", g = 0.1) => ns.forEach((f, i) => tone(f, 0.18, type, g, 0, i * d));
export const SFX = {
  join: () => arp([660, 990]), tick: () => tone(1200, 0.04, "square", 0.04), beep: (hi) => tone(hi ? 880 : 440, hi ? 0.5 : 0.2, "square", 0.07),
  bump: () => { tone(110, 0.15, "sine", 0.18, -50); noise(0.06, 0.08, 600); }, dash: () => tone(260, 0.2, "sawtooth", 0.06, 400),
  splash: () => { noise(0.5, 0.3, 1300); tone(280, 0.25, "sine", 0.07, -180, 0.05); }, power: () => arp([523, 784, 1047, 1319], 0.05),
  splat: () => { noise(0.18, 0.18, 2200); tone(180, 0.1, "sine", 0.08, -80); }, shoot: () => tone(520, 0.1, "square", 0.04, -300),
  good: () => arp([784, 988, 1319]), bad: () => tone(200, 0.3, "sawtooth", 0.06, -80), flash: () => noise(0.05, 0.12, 6000),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.7 : 0.16, "triangle", 0.12, 0, [0, 0.12, 0.24, 0.36, 0.5, 0.62][i])),
  whoosh: () => noise(0.35, 0.08, 1800),
};
// light background music: a few chords + a random pentatonic melody
const PENT = [0, 2, 4, 7, 9], PROG = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];
export function music(style = "fun") {
  if (mus) clearInterval(mus); mus = null; if (!style) return;
  const bpm = { fun: 132, chill: 96, runway: 118, tense: 150 }[style] || 120, step = 60 / bpm / 2, base = style === "runway" ? 220 : 262; let n = 0;
  mus = setInterval(() => {
    if (!AC) return; const ch = PROG[Math.floor(n / 16) % 4];
    if (n % 4 === 0) tone(base / 2 * 2 ** (ch[0] / 12), step * 3, style === "runway" ? "square" : "sine", style === "runway" ? 0.02 : 0.035);
    if (style === "runway" && n % 2 === 0) noise(0.05, n % 4 === 0 ? 0.07 : 0.03, n % 4 === 0 ? 300 : 7000);
    if (Math.random() < (style === "chill" ? 0.35 : 0.55)) tone(base * 2 ** ((PENT[Math.floor(Math.random() * 5)] + ch[0] + 12 * (Math.random() < 0.3)) / 12), step * 1.5, "triangle", 0.02);
    n++;
  }, step * 1000);
}
