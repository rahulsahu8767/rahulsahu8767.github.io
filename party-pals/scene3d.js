// Shared 3D setup for the arena games: renderer, sky, lights, particles, helpers.
import * as THREE from "three";
export { THREE };
export const tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
export const mat = (c, r = 0.6, e = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...e });
export const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 24), SPH = new THREE.SphereGeometry(1, 20, 14);
export function mesh(g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; return o; }

export function make3D(stage, { sky = ["#5fb8ff", "#bfe6ff", "#fff1db"], fog = [0xcfeaff, 40, 120], shadow = 22, fov = 45 } = {}) {
  const R = new THREE.WebGLRenderer({ antialias: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping;
  stage.appendChild(R.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(fov, 1, 0.1, 400);
  scene.background = tex(4, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); sky.forEach((c, i) => g.addColorStop(i / (sky.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  if (fog) scene.fog = new THREE.Fog(...fog);
  scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x6f8a55, 1.2));
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.0); sun.position.set(8, 20, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, near: 1, far: 80 }); sun.shadow.bias = -0.0006; scene.add(sun);
  // particles
  const N = 1500, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), grav = new Float32Array(N);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const dot = tex(64, 64, (x) => { const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "#fff"); gr.addColorStop(0.5, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); });
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, map: dot, vertexColors: true, transparent: true, depthWrite: false })); pts.frustumCulled = false; scene.add(pts);
  let pn = 0; const tc = new THREE.Color();
  function emit(x, y, z, n, c, spd = 3, up = 3, lf = 0.8, gv = 8) { for (let k = 0; k < n; k++) { const i = pn++ % N; tc.set(Array.isArray(c) ? c[k % c.length] : c); pos.set([x, y, z], i * 3); col.set([tc.r, tc.g, tc.b], i * 3);
    vel.set([(Math.random() - 0.5) * spd, Math.random() * up, (Math.random() - 0.5) * spd], i * 3); life[i] = lf * (0.6 + Math.random() * 0.6); grav[i] = gv; } }
  function step(dt) { for (let i = 0; i < N; i++) { if (life[i] <= 0) { pos[i * 3 + 1] = -99; continue; } life[i] -= dt; vel[i * 3 + 1] -= grav[i] * dt; for (let a = 0; a < 3; a++) pos[i * 3 + a] += vel[i * 3 + a] * dt; }
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; }
  const resize = () => { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
  addEventListener("resize", resize); resize();
  return { THREE, R, scene, cam, sun, emit, step, render: () => R.render(scene, cam),
    dispose() { removeEventListener("resize", resize); R.dispose(); R.domElement.remove(); scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); } };
}
// world point -> screen px (for name tags)
export function toScreen(cam, v) { const p = v.clone().project(cam); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, vis: p.z < 1 }; }
