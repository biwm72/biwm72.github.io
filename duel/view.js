// Duel District: everything you see. The arenas have their light baked in (Blender),
// so a whole arena is two draw calls and phones stay cool.
import * as T from "./three.module.min.js";
const C = DuelCore, V = (x, y, z) => new T.Vector3(x, z, y), get = (f, k) => fetch(new URL(f, import.meta.url)).then(r => { if (!r.ok) throw new Error(f + " " + r.status); return r[k](); });      // the game counts z upwards, three.js counts y upwards
const LOOK = [
  { sky: [0xe9eef4, 0xfaf8f5], fog: [0xf2f0ee, .012], up: [1.05, 1.08, 1.15], down: [.62, .6, .58], sun: [1.15, 1.02, .88], dir: [.55, .72, -.42] },
  { sky: [0xa9a3c4, 0xffc7a0], fog: [0xe9c3b4, .016], up: [.72, .68, .82], down: [.5, .42, .42], sun: [1.5, .92, .62], dir: [.82, .45, .30] },
  { sky: [0x181614, 0x181614], fog: [0x1d1917, .03], up: [.95, .86, .78], down: [.3, .27, .25], sun: [.35, .32, .3], dir: [.1, 1, .1] }
];
const LIGHT = 4;                                                         // the brightest value saved in the light maps

/* ---------- Materials ---------- */
const OUT = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
const fogU = { fogC: { value: new T.Color() }, fogD: { value: 0 } };
function baked(map) {
  return new T.ShaderMaterial({ uniforms: { ...fogU, map: { value: map } }, defines: map ? { MAPPED: 1 } : {}, vertexColors: true,
    vertexShader: "varying vec3 c; varying vec2 u; varying float d; void main(){ c=color.rgb; u=uv; vec4 p=modelViewMatrix*vec4(position,1.); d=-p.z; gl_Position=projectionMatrix*p; }",
    fragmentShader: `uniform vec3 fogC; uniform float fogD; uniform sampler2D map; varying vec3 c; varying vec2 u; varying float d; void main(){
      #ifdef MAPPED
      vec3 l=texture2D(map,u).rgb; vec3 o=c*c*l*l*${LIGHT}.;
      #else
      vec3 o=c*c*${LIGHT}.;
      #endif
      float f=exp(-fogD*fogD*d*d); gl_FragColor=vec4(mix(fogC,o,f),1.);${OUT}}` });
}
const world = { up: { value: new T.Vector3() }, down: { value: new T.Vector3() }, sun: { value: new T.Vector3() }, dir: { value: new T.Vector3() } };
const solid = (tint = new T.Vector3(1, 1, 1)) => new T.ShaderMaterial({ uniforms: { ...fogU, ...world, tint: { value: tint }, heat: { value: 0 } }, vertexColors: true,
  vertexShader: "varying vec3 c,n; varying float d,r; void main(){ c=color.rgb; n=normalize(mat3(modelMatrix)*normal); vec4 p=modelViewMatrix*vec4(position,1.); d=-p.z; r=1.-abs(dot(normalize(normalMatrix*normal),normalize(p.xyz))); gl_Position=projectionMatrix*p; }",
  fragmentShader: `uniform vec3 fogC,up,down,sun,dir,tint; uniform float fogD,heat; varying vec3 c,n; varying float d,r; void main(){ vec3 m=normalize(n); vec3 l=mix(down,up,m.y*.5+.5)*.8+sun*max(0.,dot(m,dir))*.75; vec3 o=(c*c+.11*r*r*r)*l*tint+heat*vec3(.9,.18,.1); float f=exp(-fogD*fogD*d*d); gl_FragColor=vec4(mix(fogC,o,f),1.);${OUT}}` });
const glow = c => new T.MeshBasicMaterial({ color: c, toneMapped: false });

/* ---------- Loading ---------- */
let models;
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer;                       // the shapes are numbers packed into text
async function loadModels() {
  const { head, data } = await get("models.json", "json"), b = bytes(data); models = {};
  for (const [k, h] of Object.entries(head)) {
    let o = h.at; const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Int16Array(b, o, h.n * 4), 4, true)); o += h.n * 8;
    g.setAttribute("normal", new T.BufferAttribute(new Int8Array(b, o, h.n * 4), 4, true)); o += h.n * 4; g.setAttribute("color", new T.BufferAttribute(new Uint8Array(b, o, h.n * 4), 4, true)); o += h.n * 4; g.setIndex(new T.BufferAttribute(new Uint16Array(b, o, h.i), 1));
    g.userData.s = h.s; models[k] = g;
  }
}
// The numbers are stored small, so each piece is made full size again here
const unpack = () => { for (const g of Object.values(models)) { const p = g.attributes.position, a = new Float32Array(p.count * 3), s = g.userData.s; for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = p.array[i * 4 + k] / 32767 * s; g.setAttribute("position", new T.BufferAttribute(a, 3)); } };
const arenas = [];
async function loadArena(i) {
  if (arenas[i]) return arenas[i];
  const [file, map] = await Promise.all([get(`map${i}.json`, "json"), new T.TextureLoader().loadAsync(new URL(`map${i}.webp`, import.meta.url).href)]);
  map.flipY = false; map.colorSpace = T.NoColorSpace; map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter; map.anisotropy = 4;
  const h = file.head, b = bytes(file.data), group = new T.Group(); let o = 0;
  const read = (K, c, s) => { const a = new K(b, o, c * s); o += a.byteLength; o += -o & 3; return a; };
  const big = new T.BufferGeometry(); big.setAttribute("position", new T.BufferAttribute(read(Float32Array, h.n, 3), 3)); big.setAttribute("uv", new T.BufferAttribute(read(Float32Array, h.n, 2), 2)); big.setAttribute("color", new T.BufferAttribute(read(Uint8Array, h.n, 4), 4, true)); big.setIndex(new T.BufferAttribute(read(Uint32Array, h.i, 1), 1));
  const det = new T.BufferGeometry(); det.setAttribute("position", new T.BufferAttribute(read(Float32Array, h.dn, 3), 3)); det.setAttribute("color", new T.BufferAttribute(read(Uint8Array, h.dn, 4), 4, true)); det.setIndex(new T.BufferAttribute(read(Uint32Array, h.di, 1), 1));
  const probe = read(Uint8Array, h.w * h.h, 3), a = new T.Mesh(big, baked(map)), d = new T.Mesh(det, baked(null)); a.frustumCulled = d.frustumCulled = false; a.matrixAutoUpdate = d.matrixAutoUpdate = false; group.add(a, d);
  return arenas[i] = { group, probe, w: h.w, h: h.h, map };
}

/* ---------- The robot ---------- */
class Robot {
  constructor(scene) {
    this.tint = new T.Vector3(1, 1, 1); this.mat = solid(this.tint); this.eyeMat = glow(0xff5a48); this.root = new T.Group(); this.body = new T.Group(); this.root.add(this.body); scene.add(this.root);
    const add = (n, to, x, y, z, mat = this.mat) => { const m = new T.Mesh(models[n], mat); m.position.set(x, y, z); to.add(m); return m; };
    this.torso = add("torso", this.body, 0, .54, 0); this.arms = add("arms", this.body, 0, .8, 0); this.head = add("head", this.body, 0, .88, 0); this.eye = add("eye", this.head, 0, 0, 0, this.eyeMat);
    this.guns = [0, 1, 2].map(i => add("gun" + i, this.arms, .17, -.02, 0)); this.flash = flare(.34); this.flash.position.set(.68, .01, 0); this.arms.add(this.flash);
    this.legs = [-1, 1].map(s => { const t = add("thigh", this.body, 0, .5, s * .06), k = add("shin", t, 0, -.225, 0); return { t, k, s }; });
    this.shadow = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blot(), transparent: true, depthWrite: false, opacity: .5, fog: false })); scene.add(this.shadow); this.phase = 0; this.lift = 0; this.bits = null;
  }
  set(q, dt, tint, gunOn = true) {
    if (this.bits) return; this.root.visible = true; this.root.position.set(q.x, q.z, q.y); this.root.rotation.y = -q.yaw; this.tint.lerp(tint, Math.min(1, dt * 6));
    const go = q.moving && !q.air ? 1 : 0; this.lift += (go - this.lift) * Math.min(1, dt * 10); this.phase += dt * (q.walk || q.aim ? 7 : 12.5) * (go || .2); const a = this.lift, w = Math.sin(this.phase);
    this.body.position.y = Math.abs(Math.cos(this.phase)) * .018 * a; this.torso.rotation.set(0, w * .07 * a, -.04 - .06 * a); this.arms.rotation.z = q.pitch * .95; this.head.rotation.z = q.pitch * .6; this.head.position.x = .0;
    for (const l of this.legs) { const p = Math.sin(this.phase + (l.s > 0 ? Math.PI : 0)); l.t.rotation.z = q.air ? .55 + l.s * .25 : p * .62 * a; l.k.rotation.z = q.air ? -.9 : -Math.max(0, -Math.cos(this.phase + (l.s > 0 ? Math.PI : 0))) * .95 * a - .03; }
    this.guns.forEach((m, i) => { m.visible = gunOn && i === q.gun; }); this.arms.rotation.y = q.reload > 0 ? Math.sin(q.reload * 7) * .12 : 0; if (q.reload > 0) this.arms.rotation.z -= .45;
    this.mat.uniforms.heat.value = q.hurt > 0 ? q.hurt * .95 : 0; this.flash.visible = q.flash > 0; this.flash.rotation.x = this.phase * 9; this.flash.position.x = [.68, .62, .88][q.gun];
    const floor = C.under(q.x, q.y, .1); this.shadow.visible = true; this.shadow.position.set(q.x, floor + .012, q.y); const s = .82 - Math.min(.4, (q.z - floor) * .5); this.shadow.scale.set(s, 1, s);
  }
  smash(scene, q, from) {                                                // it falls apart into its pieces
    if (this.bits) return; this.mat.uniforms.heat.value = 0; this.flash.visible = false; this.shadow.visible = false; this.root.updateMatrixWorld(true); this.bits = [];
    for (const m of [this.head, this.torso, this.arms, ...this.legs.flatMap(l => [l.k, l.t])]) { const home = m.parent, at = [m.position.clone(), m.quaternion.clone()]; scene.attach(m); const r = () => Math.random() - .5; this.bits.push({ m, home, at, v: new T.Vector3(Math.cos(from) * -1.6 + r() * 2.4, 1.6 + Math.random() * 2.2, Math.sin(from) * -1.6 + r() * 2.4), w: new T.Vector3(r() * 12, r() * 12, r() * 12) }); }
  }
  fall(dt) { for (const b of this.bits || []) { const p = b.m.position; b.v.y -= 9 * dt; const nx = p.x + b.v.x * dt, nz = p.z + b.v.z * dt; if (C.tall(nx, p.z) > p.y) b.v.x *= -.4; else p.x = nx; if (C.tall(p.x, nz) > p.y) b.v.z *= -.4; else p.z = nz; p.y += b.v.y * dt; const f = C.tall(p.x, p.z) + .06; if (p.y < f) { p.y = f; b.v.y = Math.abs(b.v.y) > .6 ? b.v.y * -.35 : 0; b.v.x *= .7; b.v.z *= .7; b.w.multiplyScalar(.6); } b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt; } }
  mend() { if (!this.bits) return; for (const b of this.bits.reverse()) { b.home.add(b.m); b.m.position.copy(b.at[0]); b.m.quaternion.copy(b.at[1]); b.m.scale.set(1, 1, 1); } this.bits = null; }
}

/* ---------- Small pictures drawn here ---------- */
const draw = (n, f) => { const c = document.createElement("canvas"); c.width = c.height = n; f(c.getContext("2d"), n); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
let blotT, flareT;
function blot() { return blotT ||= draw(64, (g, n) => { const r = g.createRadialGradient(32, 32, 3, 32, 32, 31); r.addColorStop(0, "rgba(10,8,8,.9)"); r.addColorStop(1, "rgba(10,8,8,0)"); g.fillStyle = r; g.fillRect(0, 0, n, n); }); }
function flare(size) {
  flareT ||= draw(128, (g, n) => { g.translate(64, 64); const r = g.createRadialGradient(0, 0, 2, 0, 0, 60); r.addColorStop(0, "#fff"); r.addColorStop(.22, "#fff0c4"); r.addColorStop(.5, "rgba(255,150,70,.5)"); r.addColorStop(1, "rgba(255,90,40,0)"); g.fillStyle = r; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, d = i % 2 ? 20 : 46 + (i * 37 % 17); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill(); });
  const m = new T.MeshBasicMaterial({ map: flareT, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false }), o = new T.Group(); o.add(new T.Mesh(new T.PlaneGeometry(size, size).rotateY(Math.PI / 2), m), new T.Mesh(new T.PlaneGeometry(size * 1.3, size * .7), m)); o.visible = false; return o;
}

/* ---------- The view ---------- */
export class View {
  async load(canvas, i) {
    this.r = new T.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: "high-performance", alpha: false }); this.r.toneMapping = T.NeutralToneMapping; this.r.toneMappingExposure = 1; this.r.autoClear = false;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(70, 1, .03, 90); this.cam.rotation.order = "YXZ"; this.hand = new T.Scene(); this.hcam = new T.PerspectiveCamera(52, 1, .01, 5); this.top = Math.min(devicePixelRatio || 1, 2); this.ratio = this.top; this.slow = 0; this.fov = 70;
    if (!models) { await loadModels(); unpack(); }
    this.robot = new Robot(this.scene); const M = this.handMat = solid(this.handTint = new T.Vector3(1, 1, 1));
    // your own paws and blaster
    this.grip = new T.Group(); this.hand.add(this.grip); this.guns = [0, 1, 2].map(k => { const m = new T.Mesh(models["gun" + k], M); this.grip.add(m); return m; }); this.pawR = new T.Mesh(models.paw, M); this.pawL = new T.Mesh(models.paw, M); this.grip.add(this.pawR, this.pawL); this.grip.rotation.order = "YXZ"; this.flash = flare(.26); this.grip.add(this.flash);
    this.tuna = [0, 1].map(() => { const g = new T.Group(), m = new T.Mesh(models.tuna, solid(new T.Vector3(1, 1, 1))); g.add(m); g.position.y = .3; this.scene.add(g); return g; });
    // chips, marks and the lines bullets leave
    const box = new T.BoxGeometry(1, 1, 1); this.chips = new T.InstancedMesh(box, glow(0xffffff), 90); this.chips.frustumCulled = false; this.chip = Array.from({ length: 90 }, () => ({ t: 0, p: new T.Vector3(), v: new T.Vector3(), s: 0 })); this.chipAt = 0; this.scene.add(this.chips); for (let k = 0; k < 90; k++) this.chips.setColorAt(k, new T.Color(0x2b2928));
    this.marks = new T.InstancedMesh(new T.PlaneGeometry(.085, .085), new T.MeshBasicMaterial({ map: blot(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 80); this.marks.frustumCulled = false; this.markAt = 0; this.scene.add(this.marks);
    this.lines = Array.from({ length: 22 }, () => { const m = new T.Mesh(box, new T.MeshBasicMaterial({ transparent: true, color: 0xffffff, toneMapped: false })); m.visible = false; m.userData.t = 0; this.scene.add(m); return m; }); this.lineAt = 0;
    this.sky = new T.Mesh(new T.SphereGeometry(80, 24, 12), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() } }, vertexShader: "varying float h; void main(){ h=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: `uniform vec3 a,b; varying float h; void main(){ gl_FragColor=vec4(mix(b,a,smoothstep(-.05,.55,h)),1.);${OUT}}` })); this.scene.add(this.sky);
    this.kick = 0; this.sway = [0, 0]; this.bob = 0; this.swap = 0; this.dip = 0; this.died = 0; this.m4 = new T.Matrix4(); this.clearMarks(); await this.arena(i); this.resize(); return this;
  }
  async arena(i) {
    const a = await loadArena(i); if (this.now) this.scene.remove(this.now.group); this.now = a; this.scene.add(a.group); this.map = i; const L = LOOK[i]; C.use(i);
    fogU.fogC.value.setHex(L.fog[0]); fogU.fogD.value = L.fog[1]; world.up.value.fromArray(L.up); world.down.value.fromArray(L.down); world.sun.value.fromArray(L.sun); world.dir.value.fromArray(L.dir).normalize(); this.sky.material.uniforms.a.value.setHex(L.sky[0]); this.sky.material.uniforms.b.value.setHex(L.sky[1]);
    C.MAPS[i].kits.forEach(([x, y], k) => this.tuna[k].position.set(x, .3, y)); this.clearMarks();
  }
  clearMarks() { for (let k = 0; k < 80; k++) this.marks.setMatrixAt(k, this.m4.makeScale(0, 0, 0)); this.marks.instanceMatrix.needsUpdate = true; for (const c of this.chip) c.t = 0; }
  light(x, y, out) { const a = this.now, i = (Math.min(a.h - 1, Math.max(0, Math.floor(y))) * a.w + Math.min(a.w - 1, Math.max(0, Math.floor(x)))) * 3; return out.set((a.probe[i] / 255) ** 2 * 2, (a.probe[i + 1] / 255) ** 2 * 2, (a.probe[i + 2] / 255) ** 2 * 2); }
  resize() { const c = this.r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.cam.aspect = this.hcam.aspect = w / h; this.base = w > h ? 62 : 80; this.hcam.fov = w > h ? 50 : 64; this.hcam.updateProjectionMatrix(); this.wide = w > h; }
  pace(ms) { this.slow = this.slow * .95 + ms * .05; this.wait = (this.wait || 0) + 1; if (this.wait > 70 && this.slow > 21 && this.ratio > .65) { this.ratio = Math.max(.65, this.ratio * .84); this.wait = 0; this.slow = 16; this.resize(); } }      // a slow device gets a slightly softer picture instead of lag

  tip() { const g = this.grip; g.updateMatrixWorld(true); const v = new T.Vector3([.5, .44, .71][this.gun || 0], .03, 0).applyMatrix4(g.matrixWorld); v.applyMatrix4(this.cam.matrixWorld); return v; }
  shot(p, mine) {                                                        // lines, marks and chips for everything that was just fired
    const from = mine ? this.tip() : this.robot.flash.getWorldPosition(new T.Vector3());
    for (const [x, y, z, nx, ny, nz, kind] of p.shots) {
      const to = V(x, y, z), n = V(nx, ny, nz), l = this.lines[this.lineAt = (this.lineAt + 1) % this.lines.length], d = from.distanceTo(to);
      if (d > .4) { l.position.copy(from).lerp(to, .5); l.lookAt(to); l.scale.set(mine ? .008 : .012, mine ? .008 : .012, d * .94); l.visible = true; l.userData.t = .07; l.material.color.setHex(mine ? 0xfff3dc : 0xff6a50); }
      if (kind === 3 || this.map === 1 && z > 1.05 && (x < 1.02 || y < 1.02 || x > this.now.w - 1.02 || y > this.now.h - 1.02)) continue;
      if (kind === 0) { const q = new T.Object3D(); q.position.copy(to).addScaledVector(n, .006); q.lookAt(to.clone().add(n)); q.updateMatrix(); this.marks.setMatrixAt(this.markAt = (this.markAt + 1) % 80, q.matrix); this.marks.instanceMatrix.needsUpdate = true; }
      if (!kind || mine) this.burst(to, n, kind ? 5 : p.gun === 1 ? 2 : 4, kind ? 0xe0503c : this.map === 2 ? 0x6b615d : 0xb9b1ad, kind ? 1.5 : 1);
    }
    if (mine) { const g = C.GUNS[p.gun]; this.kick = Math.min(1.5, this.kick + g.kick); this.flash.visible = true; this.flash.userData.t = .045; this.flash.rotation.x = Math.random() * 6; }
  }
  burst(at, n, count, color, power = 1) { const c = new T.Color(color); for (let i = 0; i < count; i++) { const k = this.chipAt = (this.chipAt + 1) % 90, q = this.chip[k]; q.t = q.max = .35 + Math.random() * .3; q.p.copy(at); q.v.set(n.x + Math.random() - .5, n.y + Math.random() * .9, n.z + Math.random() - .5).multiplyScalar((1 + Math.random() * 1.4) * power); q.s = .012 + Math.random() * .016; this.chips.setColorAt(k, c); } this.chips.instanceColor.needsUpdate = true; }

  render(dt, p, q, m, look) {                                            // p is you, q is the other one
    const c = this.cam, alive = p.hp > 0, g = C.GUNS[p.gun], aim = p.aim && alive && !p.swap; this.gun = p.gun; this.t = (this.t || 0) + dt;
    this.died = alive ? 0 : Math.min(1, this.died + dt * 2.2); this.dip += ((p.air ? 1 : 0) - this.dip) * Math.min(1, dt * 9); this.kick *= Math.pow(.0009, dt);
    this.bob += dt * (p.moving && !p.air ? (p.walk || aim ? 6 : 10.5) : 0); const step = p.moving && !p.air ? 1 : 0; this.stepping = (this.stepping || 0) + (step - (this.stepping || 0)) * Math.min(1, dt * 8);
    const fov = this.base * (aim ? p.gun === 2 ? .3 : .78 : 1); this.fov += (fov - this.fov) * Math.min(1, dt * 14); c.fov = this.fov; c.updateProjectionMatrix();
    c.position.set(p.x, p.z + C.EYE + Math.abs(Math.sin(this.bob)) * .016 * this.stepping - this.died * .68, p.y); c.rotation.set(look.pitch + this.kick * .012, -look.yaw - Math.PI / 2, this.died * .9); this.sky.position.copy(c.position); c.updateMatrixWorld(true);
    const tint = this.tmp ||= new T.Vector3();
    if (q.hp > 0) { this.robot.mend(); this.robot.set(q, dt, this.light(q.x, q.y, tint)); } else { this.robot.smash(this.scene, q, q.from || 0); this.robot.fall(dt); }
    this.tuna.forEach((o, k) => { o.visible = m.kits[k] === 0; o.rotation.y = this.t * 1.3 + k; o.position.y = .28 + Math.sin(this.t * 2 + k) * .03; });
    for (const l of this.lines) if (l.visible) { l.userData.t -= dt; l.material.opacity = Math.max(0, l.userData.t / .07) * .85; if (l.userData.t <= 0) l.visible = false; }
    const o = this.obj ||= new T.Object3D(); this.chip.forEach((b, k) => { if (b.t > 0) { b.t -= dt; b.v.y -= 7 * dt; b.p.addScaledVector(b.v, dt); const f = C.tall(b.p.x, b.p.z); if (b.p.y < f + .01 && b.v.y < 0) { b.p.y = f + .01; b.v.y *= -.3; b.v.x *= .5; b.v.z *= .5; } o.position.copy(b.p); o.rotation.set(b.t * 9, b.t * 7, 0); o.scale.setScalar(b.s * Math.min(1, b.t / b.max * 2)); } else o.scale.setScalar(0); o.updateMatrix(); this.chips.setMatrixAt(k, o.matrix); }); this.chips.instanceMatrix.needsUpdate = true;
    // the paws
    this.r.clear(); this.r.render(this.scene, c); const scope = aim && p.gun === 2 && this.fov < this.base * .5;
    if (alive && !scope) {
      this.guns.forEach((x, k) => { x.visible = k === p.gun; }); this.light(p.x, p.y, tint); this.handTint.lerp(tint, Math.min(1, dt * 6));
      this.sway[0] += (look.dx * .5 - this.sway[0]) * Math.min(1, dt * 12); this.sway[1] += (look.dy * .5 - this.sway[1]) * Math.min(1, dt * 12); const z = this.zoom = (this.zoom || 0) + ((aim ? 1 : 0) - (this.zoom || 0)) * Math.min(1, dt * 13), down = p.swap > 0 ? Math.sin(Math.min(1, p.swap / .32) * Math.PI) : 0, r = p.reload > 0 ? 1 - p.reload / g.reload : 0, turn = Math.sin(Math.min(1, r * 1.15) * Math.PI);
      const s = this.stepping, b = this.bob, side = this.wide ? .2 : .125, G = this.grip; G.position.set(side * (1 - z) + Math.sin(b) * .008 * s * (1 - z * .7) + this.sway[0] * .06, (-.185 + z * [.054, .07, .06][p.gun]) - Math.abs(Math.cos(b)) * .009 * s - this.dip * .02 - down * .25 - turn * .07 + this.sway[1] * .05, -.46 + z * .06 + this.kick * .06);
      G.rotation.set(0, Math.PI / 2 + .03 * (1 - z) - this.sway[0] * .25, this.kick * .1 + turn * .3 - down * .8 + this.sway[1] * .2); G.rotateX(turn * -.45 + this.sway[0] * .35);
      const A = View.PAWS[p.gun]; this.pawR.position.set(...A[0]); this.pawR.rotation.set(...A[1]); const far = turn * .16; this.pawL.position.set(A[2][0] - far * .9, A[2][1] - far, A[2][2]); this.pawL.rotation.set(...A[3]);
      const f = this.flash; if (f.visible) { f.userData.t -= dt; f.position.set([.52, .47, .74][p.gun], .035, 0); if (f.userData.t <= 0) f.visible = false; }
      this.r.clearDepth(); this.r.render(this.hand, this.hcam);
    } else this.flash.visible = false;
    return scope;
  }
}
// where the paws hold each blaster: right paw and its turn, left paw and its turn
View.PAWS = [
  [[-.02, -.05, .03], [0, .2, 0], [.25, -.02, -.045], [.9, .9, .5]],
  [[-.02, -.05, .03], [0, .2, 0], [.25, -.03, -.052], [.9, .9, .5]],
  [[-.02, -.05, .03], [0, .2, 0], [.24, -.028, -.042], [.9, .9, .5]]
];
