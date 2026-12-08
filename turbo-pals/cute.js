// Cute kawaii animals built from simple shapes (all original, no outside models): chick, penguin, kitty, froggy,
// piglet, bunny, panda, bear, duck, fox. Toon shading, big shiny eyes, blush cheeks, blinking, and procedural moves:
// idle, walk, run, sit, jump, cheer, sad, dizzy, out (falls over). Use: const a = cute(S, "chick", { name, color });
// then every frame a.pose = "walk"; a.update(dt, speed). Move/rotate a.obj yourself (position = feet on the ground).
import * as THREE from "three";

let GRAD = null;
function toon(color, emissive = 0) {
  if (!GRAD) {
    const d = new Uint8Array([90, 170, 255]);
    GRAD = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter; GRAD.needsUpdate = true;
  }
  const m = new THREE.MeshToonMaterial({ color, gradientMap: GRAD });
  if (emissive) { m.emissive = new THREE.Color(color); m.emissiveIntensity = emissive; }
  return m;
}
const SPH = new THREE.SphereGeometry(1, 28, 20);
function ball(mat, r, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(SPH, mat); m.scale.set(r * sx, r * sy, r * sz); m.position.set(x, y, z); m.castShadow = true; return m;
}
function cone(mat, r, h, x, y, z, rx = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; return m;
}

export const KINDS = {
  chick: { name: "Chiku", body: 0xffd93b, belly: 0xfff2a8, feet: 0xff9a2e, beak: 0xff8a1e },
  penguin: { name: "Pingu", body: 0x2c3e66, belly: 0xffffff, feet: 0xff9a2e, beak: 0xff9a2e },
  kitty: { name: "Mimi", body: 0xffb562, belly: 0xfff0dc, feet: 0xffb562, nose: 0xff7aa2 },
  froggy: { name: "Toto", body: 0x7bd85a, belly: 0xd9f7b0, feet: 0x5fc040 },
  piglet: { name: "Pinky", body: 0xffa9c4, belly: 0xffd0df, feet: 0xff8fb3, nose: 0xff86ab },
  bunny: { name: "Bunbun", body: 0xfaf7ff, belly: 0xffffff, feet: 0xf0e8ff, nose: 0xff7aa2 },
  panda: { name: "Momo", body: 0xffffff, belly: 0xffffff, feet: 0x222222, dark: 0x222222 },
  bear: { name: "Coco", body: 0xa8703f, belly: 0xe8c39a, feet: 0x8a5a30, nose: 0x3a2414 },
  duck: { name: "Dodo", body: 0xffffff, belly: 0xffffff, feet: 0xff9a2e, beak: 0xffa21e },
  fox: { name: "Foxy", body: 0xff8a3c, belly: 0xffffff, feet: 0x3a2a24, nose: 0x2a1a14 },
};
export const ALL_KINDS = Object.keys(KINDS);

export function cute(S, kind, { name = null, color = "#ffffff", scale = 1 } = {}) {
  const K = KINDS[kind], obj = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  obj.add(body); body.add(head);
  const mBody = toon(K.body), mBelly = toon(K.belly), mFeet = toon(K.feet), mDark = toon(0x1b1b28), mWhite = toon(0xffffff, 0.3);
  const mCheek = new THREE.MeshBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.75 });
  // body + belly
  body.add(ball(mBody, 0.5, 0, 0.55, 0, 1, 0.92, 0.95));
  body.add(ball(mBelly, 0.36, 0, 0.5, 0.2, 1, 1, 0.7));
  // head (big = cute)
  head.position.set(0, 1.18, 0);
  head.add(ball(kind === "penguin" ? toon(K.body) : mBody, 0.5, 0, 0, 0, 1.05, 0.95, 0.95));
  if (kind === "penguin") head.add(ball(mBelly, 0.4, 0, -0.04, 0.16, 1, 0.85, 0.75));
  if (kind === "fox") head.add(ball(mBelly, 0.3, 0, -0.14, 0.26, 1.1, 0.7, 0.7));
  if (kind === "bear") head.add(ball(mBelly, 0.2, 0, -0.1, 0.4, 1.2, 0.85, 0.7));
  // eyes (with shine) - eyes kept on a group so they can blink
  const eyes = new THREE.Group(); head.add(eyes);
  const ey = kind === "froggy" ? 0.38 : 0.06, ex = kind === "froggy" ? 0.24 : 0.19, ez = kind === "froggy" ? 0.18 : 0.42;
  for (const s of [-1, 1]) {
    if (kind === "froggy") head.add(ball(mBody, 0.17, s * ex, ey - 0.02, ez - 0.06));
    if (kind === "panda") head.add(ball(mDark, 0.13, s * ex, ey - 0.02, ez - 0.05, 1, 1.25, 0.6));
    const e = ball(kind === "froggy" ? mWhite : mDark, kind === "froggy" ? 0.12 : 0.085, s * ex, ey, ez, 1, 1.15, 0.6); eyes.add(e);
    if (kind === "froggy") eyes.add(ball(mDark, 0.065, s * ex, ey, ez + 0.07, 1, 1.1, 0.6));
    eyes.add(ball(mWhite, 0.03, s * ex + 0.03, ey + 0.04, ez + (kind === "froggy" ? 0.12 : 0.06)));
    head.add(ball(mCheek, 0.07, s * 0.3, -0.12, 0.38, 1.2, 0.7, 0.4));
  }
  // faces
  if (K.beak) head.add(cone(toon(K.beak), 0.09, 0.2, 0, -0.08, 0.5, Math.PI / 2));
  if (kind === "duck") { head.children[head.children.length - 1].scale.set(1.6, 1, 0.6); }
  if (K.nose && kind !== "piglet") head.add(ball(toon(K.nose), 0.05, 0, -0.08, kind === "bear" ? 0.56 : kind === "fox" ? 0.5 : 0.47, 1.3, 0.9, 0.8));
  if (kind === "piglet") { const sn = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 20), toon(K.nose)); sn.rotation.x = Math.PI / 2; sn.position.set(0, -0.1, 0.48); head.add(sn);
    for (const s of [-1, 1]) head.add(ball(toon(0xc0507a), 0.025, s * 0.045, -0.1, 0.53)); }
  if (kind === "froggy") { const sm = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 20, Math.PI), mDark); sm.rotation.z = Math.PI; sm.position.set(0, -0.08, 0.45); head.add(sm); }
  // ears / tufts
  if (kind === "kitty" || kind === "fox") for (const s of [-1, 1]) { head.add(cone(mBody, 0.15, 0.3, s * 0.3, 0.4, 0, 0, -s * 0.35));
    head.add(cone(toon(kind === "fox" ? 0x3a2a24 : 0xffc6d6), 0.08, 0.16, s * 0.3, 0.42, 0.06, 0, -s * 0.35)); }
  if (kind === "bunny") for (const s of [-1, 1]) { const e = ball(mBody, 0.12, s * 0.17, 0.6, 0, 0.9, 3, 0.7); e.rotation.z = -s * 0.15; head.add(e);
    const ei = ball(toon(0xffc6d6), 0.07, s * 0.17, 0.6, 0.05, 0.9, 2.8, 0.5); ei.rotation.z = -s * 0.15; head.add(ei); }
  if (kind === "bear" || kind === "panda") for (const s of [-1, 1]) head.add(ball(kind === "panda" ? mDark : mBody, 0.14, s * 0.36, 0.38, -0.02, 1, 1, 0.7));
  if (kind === "piglet") for (const s of [-1, 1]) head.add(cone(mBody, 0.12, 0.2, s * 0.3, 0.42, 0.05, 0.4, -s * 0.5));
  if (kind === "chick" || kind === "duck") for (const k of [-1, 0, 1]) head.add(ball(mBody, 0.06, k * 0.05, 0.5, 0, 0.6, 1.6, 0.6));
  // arms / wings
  const arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.46, 0.7, 0); body.add(p);
    const a = ball(kind === "panda" ? mDark : mBody, 0.14, s * 0.06, -0.12, 0, (kind === "penguin" || kind === "chick" || kind === "duck") ? 0.6 : 0.9, 1.3, 0.9); p.add(a); return p; });
  // feet (stay on the ground, not on the bobbing body)
  const feet = [-1, 1].map((s) => { const f = ball(mFeet, 0.13, s * 0.2, 0.08, 0.06, 1, 0.6, 1.4); obj.add(f); return f; });
  // tails
  if (kind === "kitty" || kind === "fox") { const tl = ball(mBody, 0.12, 0, 0.45, -0.55, 0.9, 0.9, 2.2); tl.rotation.x = 0.7; body.add(tl);
    if (kind === "fox") body.add(ball(mBelly, 0.08, 0, 0.66, -0.75)); }
  if (kind === "bunny" || kind === "bear" || kind === "panda") body.add(ball(kind === "panda" ? mDark : mBody, 0.12, 0, 0.45, -0.48));
  if (kind === "piglet") { const tl = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16, Math.PI * 1.6), mBody); tl.position.set(0, 0.55, -0.5); body.add(tl); }
  // a coloured scarf so teams/players are easy to tell apart
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 10, 28), toon(new THREE.Color(color).getHex(), 0.15));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.86; body.add(scarf);
  obj.scale.setScalar(scale); S.scene.add(obj);

  const a = { kind, name: name || K.name, color, obj, body, head, arms, feet, eyes, pose: "idle", phase: S.rng() * 6, blink: 1 + S.rng() * 3,
    squash: 0, out: false, t: 0, lean: 0, fat: 1 };
  a.land = (k = 1) => { a.squash = Math.max(a.squash, k); };
  a.update = (dt, speed = 0) => {
    a.t += dt; const p = a.pose;
    const rate = p === "run" ? 16 : p === "walk" ? 10 : p === "cheer" ? 12 : 3;
    a.phase += dt * rate;
    const s = Math.sin(a.phase), c = Math.cos(a.phase);
    let bob = 0, roll = 0, pitch = 0, armL = 0.2, armR = 0.2, fz = [0, 0], fy = [0, 0], by = 0;
    if (p === "walk" || p === "run") {
      const k = p === "run" ? 1.4 : 1;
      bob = Math.abs(s) * 0.1 * k; roll = s * 0.12 * k; pitch = p === "run" ? 0.25 : 0.08;
      armL = 0.3 + s * 0.8 * k; armR = 0.3 - s * 0.8 * k; fz = [s * 0.18 * k, -s * 0.18 * k]; fy = [Math.max(0, s) * 0.1, Math.max(0, -s) * 0.1];
    } else if (p === "idle") { bob = Math.sin(a.t * 3) * 0.02; roll = Math.sin(a.t * 1.3) * 0.04; armL = armR = 0.25 + Math.sin(a.t * 3) * 0.08; }
    else if (p === "sit") { by = -0.28; fz = [0.28, 0.28]; fy = [0.22, 0.22]; armL = armR = 0.5; bob = Math.sin(a.t * 3) * 0.015; }
    else if (p === "cheer") { bob = Math.abs(s) * 0.25; armL = armR = 2.6 + s * 0.4; roll = s * 0.08; }
    else if (p === "sad") { pitch = 0.35; armL = armR = 0.05; bob = 0; roll = Math.sin(a.t * 2) * 0.03; }
    else if (p === "dizzy") { roll = Math.sin(a.t * 9) * 0.3; pitch = Math.cos(a.t * 9) * 0.15; armL = armR = 1.2; }
    else if (p === "jump") { armL = armR = 2.2; fy = [0.08, 0.08]; }
    else if (p === "push") { pitch = 0.35; armL = armR = 1.5; fz = [s * 0.18, -s * 0.18]; bob = Math.abs(s) * 0.05; }
    else if (p === "eat") { bob = Math.abs(Math.sin(a.t * 14)) * 0.04; armL = armR = 1.3 + Math.sin(a.t * 14) * 0.3; pitch = 0.15; }
    if (p === "out") { a.lean = Math.min(Math.PI / 2, a.lean + dt * 5); } else a.lean = Math.max(0, a.lean - dt * 5);
    a.squash = Math.max(0, a.squash - dt * 5);
    const q = a.squash * 0.3;
    a.body.position.y = bob + by; a.body.rotation.set(pitch - a.lean, 0, roll);
    a.body.scale.set((1 + q) * a.fat, 1 - q, (1 + q) * a.fat);
    a.arms[0].rotation.z = -armL; a.arms[1].rotation.z = armR;
    a.feet.forEach((f, i) => { f.position.z = 0.06 + fz[i]; f.position.y = 0.08 + fy[i]; });
    a.head.rotation.z = p === "dizzy" ? Math.sin(a.t * 6) * 0.3 : 0;
    a.blink -= dt; const bl = a.blink < 0.12 && a.blink > 0; if (a.blink <= 0) a.blink = 2 + S.rng() * 3;
    a.eyes.scale.y = bl || p === "out" ? 0.15 : p === "cheer" ? 0.6 : 1;
  };
  a.update(0);
  return a;
}

// walk an actor toward a point on the ground (x/z), turning to face it; returns the distance left
export function walkTo(a, x, z, speed, dt) {
  const dx = x - a.obj.position.x, dz = z - a.obj.position.z, L = Math.hypot(dx, dz);
  if (L < 0.03) return 0;
  const st = Math.min(L, speed * dt);
  a.obj.position.x += dx / L * st; a.obj.position.z += dz / L * st;
  face(a, Math.atan2(dx, dz), 0.25);
  return L - st;
}
export function face(a, yaw, k = 0.2) { let d = yaw - a.obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); a.obj.rotation.y += d * k; }

