import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { AudioEngine } from './audio.js';

// ---------------------------------------------------------------- helpers --
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rng = s => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// --------------------------------------------------------------- renderer --
let W = innerWidth, H = innerHeight;
const UPX = { value: (window.devicePixelRatio || 1) * H };
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04050a);
scene.fog = new THREE.Fog(0x04050a, 18, 52);

const cam = new THREE.PerspectiveCamera(48, W / H, 0.05, 160);
cam.position.set(0, 8.5, 15.5);

const hemi = new THREE.HemisphereLight(0xffe6f0, 0x101424, 0.35); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff0e6, 0.6); key.position.set(8, 15, 7); scene.add(key);
const rim = new THREE.DirectionalLight(0xff9cc6, 0.4); rim.position.set(-8, 6, -9); scene.add(rim);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.68, 0.48, 0.45);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const controls = new OrbitControls(cam, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 5;
controls.maxDistance = 26;
controls.maxPolarAngle = Math.PI * 0.47;

// ------------------------------------------------------ procedural sakura --
const U = { uGrow: { value: 0.3 }, uWood: { value: 0 }, uBloom: { value: 0 }, uTime: { value: 0 } };
const treeGroup = new THREE.Group();
scene.add(treeGroup);

const BR = [], TIPS = [];
let SMAX = 0;
const TR = rng(1717);
function grow(p, d, len, rad, depth, s0) {
  const steps = depth < 2 ? 8 : depth < 5 ? 5 : 3, pts = [p.clone()], ss_ = [s0];
  let cur = p.clone(), dir = d.clone();
  for (let i = 1; i <= steps; i++) {
    const wig = depth < 2 ? 0.14 : 0.28;
    dir.add(V((TR() - 0.5) * wig, (TR() - 0.5) * wig, (TR() - 0.5) * wig));
    if (depth < 2) dir.add(V(Math.sin(i * 0.8 + depth) * 0.15, 0.05, Math.cos(i * 0.6) * 0.1));
    else if (depth < 6) dir.add(V(dir.x, 0, dir.z).normalize().multiplyScalar(0.06)).add(V(0, 0.03, 0));
    else dir.add(V(0, -0.03, 0));
    dir.normalize();
    cur = cur.clone().add(dir.clone().multiplyScalar(len / steps));
    pts.push(cur); ss_.push(s0 + len * i / steps);
  }
  const s1 = s0 + len; SMAX = Math.max(SMAX, s1);
  BR.push({ pts, ss: ss_, r0: rad, r1: rad * 0.68, depth });
  if (depth >= 7 || rad < 0.01) { TIPS.push({ p: cur, s: s1, depth }); return; }
  const n = depth === 0 ? 3 : depth < 3 ? 3 : TR() < 0.35 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const axis = V(TR() - 0.5, TR() - 0.5, TR() - 0.5).cross(dir).normalize();
    const ang = (depth === 0 ? 0.55 : 0.44) + TR() * 0.4;
    const nd = dir.clone().applyAxisAngle(axis, ang).applyAxisAngle(dir, i * 2.1 + TR());
    if (depth < 4) nd.y = Math.max(nd.y, 0.12);
    nd.normalize();
    grow(cur, nd, len * (0.7 + TR() * 0.11), rad * (0.6 + TR() * 0.08), depth + 1, s1);
  }
}
grow(V(0, 0.1, 0), V(0.06, 1, 0.04).normalize(), 1.5, 0.35, 0, 0);
const norm = s => s / SMAX;

{
  const pos = [], aS = [], aD = [];
  for (const b of BR) for (let i = 1; i < b.pts.length; i++) {
    const a = b.pts[i - 1], c = b.pts[i];
    pos.push(a.x, a.y, a.z, c.x, c.y, c.z);
    aS.push(norm(b.ss[i - 1]), norm(b.ss[i]));
    aD.push(b.depth, b.depth);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
  g.setAttribute('aD', new THREE.Float32BufferAttribute(aD, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aS; attribute float aD; varying float vS; varying float vD; void main(){ vS=aS; vD=aD; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uGrow; uniform float uWood; varying float vS; varying float vD;
    void main(){
      if(vS > uGrow) discard;
      float front = smoothstep(.08, 0., uGrow - vS);
      vec3 glow = vec3(.42, 1., .6) * (.45 + 1.2 * front);
      float wood = step(vS, uWood);
      vec3 bark = vec3(.16, .1, .08);
      float a = mix(.45, 1., front) * (vD > 5. ? .55 : .9);
      gl_FragColor = vec4(mix(glow, bark, wood), mix(a, vD > 4. ? .75 : 0., wood));
    }`
  });
  treeGroup.add(new THREE.LineSegments(g, m));
}

// Bark texture
const barkTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), r = rng(7);
  x.fillStyle = '#3b2a22'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    x.strokeStyle = `rgba(${r() < 0.5 ? '20,12,10' : '95,70,58'},${0.25 + r() * 0.4})`;
    x.lineWidth = 1 + r() * 2;
    const xx = r() * 256; x.beginPath(); x.moveTo(xx, r() * 256); x.lineTo(xx + (r() - 0.5) * 8, r() * 256); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

const barkM = new THREE.MeshStandardMaterial({ map: barkTex, color: 0xb59a8a, roughness: 0.9 });
barkM.onBeforeCompile = sh => {
  sh.uniforms.uWood = U.uWood;
  sh.vertexShader = 'attribute float aS; varying float vS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
  sh.fragmentShader = 'uniform float uWood; varying float vS;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\nif (vS > uWood) discard;');
};
for (const b of BR) if (b.depth <= 4) {
  const curve = new THREE.CatmullRomCurve3(b.pts), seg = b.pts.length * 3, rs = b.depth < 2 ? 9 : 6;
  const g = new THREE.TubeGeometry(curve, seg, 1, rs, false);
  const p = g.attributes.position, aS = new Float32Array(p.count), np = g.attributes.normal;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, r = lerp(b.r0, b.r1, u), c = curve.getPointAt(u);
    for (let j = 0; j <= rs; j++) {
      const k = i * (rs + 1) + j;
      p.setXYZ(k, c.x + np.getX(k) * r, c.y + np.getY(k) * r, c.z + np.getZ(k) * r);
      aS[k] = norm(lerp(b.ss[0], b.ss[b.ss.length - 1], u));
    }
  }
  g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  g.computeVertexNormals();
  treeGroup.add(new THREE.Mesh(g, barkM));
}

// Blossoms
const flowerTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.translate(32, 32);
  for (let i = 0; i < 5; i++) {
    x.save(); x.rotate(i * Math.PI * 2 / 5);
    const g = x.createLinearGradient(0, 0, 0, -28);
    g.addColorStop(0, '#cfcfcf'); g.addColorStop(0.5, '#f4f4f4'); g.addColorStop(1, '#fff');
    x.fillStyle = g; x.beginPath(); x.moveTo(0, -2);
    x.bezierCurveTo(-13, -10, -11, -27, -3, -29); x.lineTo(0, -25); x.lineTo(3, -29);
    x.bezierCurveTo(11, -27, 13, -10, 0, -2); x.fill(); x.restore();
  }
  x.fillStyle = '#ffe08a'; x.beginPath(); x.arc(0, 0, 4, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

const PINKS = ['#ff4f8b', '#ff6f9f', '#ff8fb5', '#ffa6c4', '#ffbcd3', '#ffd2e1'].map(h => new THREE.Color(h));
const BLOS = [];
for (const tp of TIPS) {
  const n = tp.depth >= 6 ? 3 : 2;
  for (let i = 0; i < n; i++) BLOS.push([tp.p.x + (TR() - 0.5) * 0.36, tp.p.y + (TR() - 0.35) * 0.25, tp.p.z + (TR() - 0.5) * 0.36, norm(tp.s), TR()]);
}
{
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(BLOS.length * 3), aS = new Float32Array(BLOS.length), aR = new Float32Array(BLOS.length), aC = new Float32Array(BLOS.length * 3);
  BLOS.forEach((b, i) => {
    pos[i * 3] = b[0]; pos[i * 3 + 1] = b[1]; pos[i * 3 + 2] = b[2];
    aS[i] = b[3]; aR[i] = b[4];
    const c = PINKS[Math.floor(TR() * PINKS.length)];
    aC[i * 3] = c.r; aC[i * 3 + 1] = c.g; aC[i * 3 + 2] = c.b;
  });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  g.setAttribute('aR', new THREE.BufferAttribute(aR, 1));
  g.setAttribute('aC', new THREE.BufferAttribute(aC, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uTex: { value: flowerTex }, uPx: UPX }, transparent: true, depthWrite: false,
    vertexShader: `attribute float aS; attribute float aR; attribute vec3 aC; varying vec3 vC; uniform float uBloom; uniform float uTime; uniform float uPx; varying float vA; varying float vRot;
    void main(){
      float open = smoothstep(aS*.65 + aR*.25, aS*.65 + aR*.25 + .1, uBloom);
      vA = open; vC = aC;
      vec3 p = position + vec3(sin(uTime*1.3+aR*30.)*.025, 0., cos(uTime*1.1+aR*20.)*.025);
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = min((.15 + aR*.09) * open * uPx * .55 / -mv.z, 28. * uPx / 596.);
      vRot = aR * 6.283 + uTime * .22;
    }`,
    fragmentShader: `uniform sampler2D uTex; varying float vA; varying float vRot; varying vec3 vC;
    void main(){
      if(vA < .01) discard;
      vec2 c = gl_PointCoord - .5;
      float s = sin(vRot), co = cos(vRot); c = mat2(co,-s,s,co) * c;
      vec4 t = texture2D(uTex, c + .5); if(t.a < .05) discard;
      gl_FragColor = vec4(t.rgb * vC * 1.1, t.a * vA);
    }`
  });
  treeGroup.add(new THREE.Points(g, m));
}

// ------------------------------------------------ falling sakura petals --
const petalTex = (() => {
  const c = document.createElement('canvas'); c.width = 32; c.height = 48;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 48, 0, 0);
  g.addColorStop(0, '#ff8fb5'); g.addColorStop(1, '#fff0f6');
  x.fillStyle = g;
  x.beginPath(); x.moveTo(16, 46); x.bezierCurveTo(-4, 30, 2, 4, 16, 4); x.bezierCurveTo(30, 4, 36, 30, 16, 46); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

const NP = 520;
const petals = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.16, 0.22),
  new THREE.MeshBasicMaterial({ map: petalTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: 0xffd6e6, opacity: 0.9 }),
  NP
);
petals.frustumCulled = false;
scene.add(petals);
const PR = rng(9001);
const PD = Array.from({ length: NP }, () => ({
  pos: V((PR() - 0.5) * 26, PR() * 12, (PR() - 0.5) * 24),
  vel: V(0, -(0.6 + PR() * 0.6), 0),
  sw: 0.5 + PR() * 0.7,
  ph: PR() * 6.28,
  sc: 0.6 + PR() * 0.8,
  rx: PR() * 3, ry: PR() * 3
}));
const dummy = new THREE.Object3D();

// ------------------------------------------------------------------ player --
const player = {
  group: new THREE.Group(),
  pos: V(0, 0.5, 6),
  vel: V(0, 0, 0),
  radius: 0.45,
  grounded: false
};
{
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.36, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7dff9e, emissiveIntensity: 0.9, roughness: 0.15, flatShading: true })
  );
  body.scale.set(0.85, 1.35, 0.85);
  body.position.y = 0.55;
  player.group.add(body);
  player.body = body;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.49, 32),
    new THREE.MeshBasicMaterial({ color: 0x7dff9e, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  player.group.add(ring);

  const l = new THREE.PointLight(0x7dff9e, 2.2, 6.5);
  l.position.y = 0.9;
  player.group.add(l);
  scene.add(player.group);
}

// ----------------------------------------------------- level state & objs --
const levelGroup = new THREE.Group();
scene.add(levelGroup);

let platforms = [];
let pushables = [];
let plates = [];
let chimes = [];
let lanterns = [];
let windZones = [];   // { x, y, z, w, h, d, fx, fy, fz, streams[] }
let levelIndex = 0;
let levelCleared = false;
let started = false;
let storyTimer = null;
const targetTree = { grow: 0.35, wood: 0, bloom: 0 };
const curTree = { grow: 0.35, wood: 0, bloom: 0 };

function clearLevel() {
  while (levelGroup.children.length) levelGroup.remove(levelGroup.children[0]);
  platforms = []; pushables = []; plates = []; chimes = []; lanterns = []; windZones = [];
  levelCleared = false;
}

function addPlatform(x, y, z, w, h, d, color = 0x111728, wireColor = 0x5ef2ff, move = null) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.15 }));
  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: wireColor, transparent: true, opacity: 0.45 })
  );
  mesh.add(wire);
  mesh.position.set(x, y - h / 2, z);
  levelGroup.add(mesh);
  const p = { mesh, baseX: x, baseY: y, baseZ: z, x, y, z, w, h, d, move, prevX: x, prevY: y, prevZ: z };
  platforms.push(p);
  return p;
}

function addPushable(x, y, z, type = 'sphere', color = 0x5ef2ff) {
  const radius = type === 'sphere' ? 0.55 : 0.6;
  const geo = type === 'sphere'
    ? new THREE.IcosahedronGeometry(radius, 1)
    : new THREE.BoxGeometry(radius * 1.8, radius * 1.6, radius * 1.8);
  const mat = new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.2, flatShading: true
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y + radius, z);
  const light = new THREE.PointLight(color, 1.4, 4.5);
  mesh.add(light);
  levelGroup.add(mesh);
  const obj = { mesh, pos: V(x, y + radius, z), vel: V(0, 0, 0), radius, type, mass: type === 'sphere' ? 1.0 : 1.7, home: V(x, y + radius, z) };
  pushables.push(obj);
  return obj;
}

function addPlate(x, y, z, color = 0xff9ec4, accept = 'any') {
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.12, 24),
    new THREE.MeshStandardMaterial({ color: 0x1c2236, emissive: color, emissiveIntensity: 0.2, roughness: 0.6 })
  );
  ring.position.set(x, y + 0.06, z);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.02, 32),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.07;
  ring.add(halo);
  levelGroup.add(ring);
  const p = { mesh: ring, halo, x, y, z, radius: 1.0, active: false, color, accept };
  plates.push(p);
  return p;
}

function addChime(x, y, z, color = 0xffe08a) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.2, flatShading: true })
  );
  body.scale.set(0.7, 1.6, 0.7);
  g.add(body);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.035, 8, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45 })
  );
  g.add(ring);
  const light = new THREE.PointLight(color, 0.6, 5);
  g.add(light);
  g.position.set(x, y, z);
  levelGroup.add(g);
  const c = { group: g, body, ring, light, pos: V(x, y, z), lit: false, phase: chimes.length * 1.4 };
  chimes.push(c);
  return c;
}

function addLantern(x, y, z, color = 0x7dff9e) {
  const g = new THREE.Group();
  const orb = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.38, 0),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, flatShading: true })
  );
  g.add(orb);
  const light = new THREE.PointLight(color, 0.8, 6);
  g.add(light);
  g.position.set(x, y, z);
  levelGroup.add(g);
  const l = { group: g, orb, light, pos: V(x, y, z), lit: false, phase: lanterns.length * 1.1 };
  lanterns.push(l);
  return l;
}

// Visible wind zone that pushes player, runestones, and falling petals
function addWindZone(x, y, z, w, h, d, fx, fy, fz, color = 0x7dffef) {
  const g = new THREE.Group();
  const boxGeo = new THREE.BoxGeometry(w, h, d);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(boxGeo),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.16 })
  );
  g.add(edges);

  const dir = V(fx, fy, fz).normalize();
  const streamGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.8, 6);
  streamGeo.rotateZ(Math.PI / 2);
  const streams = [];
  const WR = rng(Math.floor((x + 50) * 13 + (z + 50) * 29));
  for (let i = 0; i < 16; i++) {
    const sm = new THREE.Mesh(
      streamGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const local = V((WR() - 0.5) * w, (WR() - 0.5) * h, (WR() - 0.5) * d);
    sm.position.copy(local);
    sm.quaternion.setFromUnitVectors(V(1, 0, 0), dir);
    g.add(sm);
    streams.push({ mesh: sm, phase: WR() });
  }
  g.position.set(x, y, z);
  levelGroup.add(g);
  windZones.push({ x, y, z, w, h, d, fx, fy, fz, dir, streams });
}

function getWindAt(pos) {
  let wx = 0, wy = 0, wz = 0;
  for (const w of windZones) {
    if (
      Math.abs(pos.x - w.x) <= w.w / 2 &&
      Math.abs(pos.y - w.y) <= w.h / 2 &&
      Math.abs(pos.z - w.z) <= w.d / 2
    ) {
      wx += w.fx; wy += w.fy; wz += w.fz;
    }
  }
  return { x: wx, y: wy, z: wz };
}

// ------------------------------------------------------------ level defs --
const LEVELS = [
  {
    name: 'LEVEL 1 · THE AWAKENING GLADE',
    story: 'Roll the cyan Runestone into the pink Altar Socket, then leap across the stepping pillars to wake the Sky Lantern.',
    treePos: V(0, 0, -5.5),
    spawn: V(0, 0.2, 6.2),
    target: { grow: 0.45, wood: 0.1, bloom: 0.15 },
    clearText: 'The first roots drink light again. A floating bridge hums in the distance.',
    build() {
      addPlatform(0, 0, 1.5, 13, 1.2, 13, 0x0f1526, 0x5ef2ff);
      addPlatform(0, 0, -6.5, 7, 1.4, 6, 0x101829, 0x7dff9e);
      addPlatform(5.8, 1.0, 2.5, 2.4, 0.5, 2.4, 0x151e34, 0x7dff9e);
      addPlatform(6.0, 2.1, -0.5, 2.4, 0.5, 2.4, 0x151e34, 0x7dff9e);
      addPlatform(4.5, 3.1, -3.2, 2.8, 0.5, 2.8, 0x1a243d, 0xffe08a);

      addPushable(-2.8, 0, 3.5, 'sphere', 0x5ef2ff);
      addPlate(2.8, 0, -1.8, 0xff9ec4, 'sphere');
      addLantern(4.5, 4.3, -3.2, 0xffe08a);
    },
    objectives() {
      return [
        { label: 'Roll Runestone into Altar', done: plates[0]?.active },
        { label: 'Leap to ignite Sky Lantern', done: lanterns[0]?.lit }
      ];
    }
  },
  {
    name: 'LEVEL 2 · THE HANGING GARDEN',
    story: 'Push both heavy Resonance Blocks onto their plates to raise the hidden bridge, then ring the chime across the gap.',
    treePos: V(0, 0, -7.2),
    spawn: V(0, 0.2, 6.2),
    target: { grow: 0.85, wood: 0.55, bloom: 0.4 },
    clearText: 'Warm bark weaves over cold wireframe. The canopy waits for a song.',
    build() {
      addPlatform(0, 0, 3.0, 14, 1.2, 9.5, 0x12182a, 0x7dff9e);
      const bridge = addPlatform(0, -2.5, -3.4, 4.0, 0.6, 5.2, 0x1e2540, 0xff9ec4);
      bridge.riseTarget = -2.5;
      addPlatform(0, 0, -8.0, 8.5, 1.4, 6.5, 0x131b2e, 0xff9ec4);

      addPushable(-3.5, 0, 3.5, 'block', 0xc084ff);
      addPushable(3.5, 0, 3.5, 'block', 0x5ef2ff);
      addPlate(-4.5, 0, -0.5, 0xc084ff, 'block');
      addPlate(4.5, 0, -0.5, 0x5ef2ff, 'block');
      addChime(0, 1.35, -9.2, 0xffe08a);
    },
    update(dt) {
      const both = plates.every(p => p.active);
      const bridge = platforms[1];
      if (bridge) {
        const dest = both ? 0.0 : -2.5;
        bridge.y = lerp(bridge.y, dest, dt * 2.5);
        bridge.mesh.position.y = bridge.y - bridge.h / 2;
      }
    },
    objectives() {
      const pressed = plates.filter(p => p.active).length;
      return [
        { label: `Weigh down plates (${pressed}/2)`, done: pressed === 2 },
        { label: 'Cross bridge & ring Chime', done: chimes[0]?.lit }
      ];
    }
  },
  {
    name: 'LEVEL 3 · THE QUIET SPIRE',
    story: 'Drift across the moving stone, roll the sphere onto the central altar, and ring all 3 Harmonic Chimes.',
    treePos: V(0, 0, -1.5),
    spawn: V(0, 0.2, 7.8),
    target: { grow: 1.05, wood: 1.05, bloom: 0.78 },
    clearText: 'The blossoms sing in full color. One last windy terrace lies beyond the clouds.',
    build() {
      addPlatform(0, 0, 1.5, 14, 1.2, 14, 0x141628, 0xff9ec4);
      addPlatform(-9.2, 0.8, 1.5, 3.2, 0.6, 3.2, 0x1c213b, 0x5ef2ff, { axis: 'z', amp: 3.4, spd: 0.9 });
      addPlatform(9.2, 0.8, 1.5, 3.2, 0.6, 3.2, 0x1c213b, 0xffe08a, { axis: 'z', amp: 3.4, spd: -0.9 });
      addPlatform(0, 1.4, -7.8, 3.6, 0.6, 3.6, 0x1f223d, 0xff9ec4);

      addPushable(-2.5, 0, 4.8, 'sphere', 0xff9ec4);
      addPlate(0, 0, 4.2, 0xff9ec4, 'sphere');

      addChime(-9.2, 2.2, 1.5, 0x5ef2ff);
      addChime(9.2, 2.2, 1.5, 0xffe08a);
      addChime(0, 2.8, -7.8, 0xff9ec4);
    },
    objectives() {
      const lit = chimes.filter(c => c.lit).length;
      return [
        { label: 'Roll Sphere to Center Altar', done: plates[0]?.active },
        { label: `Ring Harmonic Chimes (${lit}/3)`, done: lit === 3 }
      ];
    }
  },
  {
    name: 'LEVEL 4 · THE WINDWARD TERRACE',
    story: 'Ride the glowing wind currents! Guide the Runestone through the crosswind onto the North Altar, then wake the Sky Lanterns and Final Chime.',
    treePos: V(0, 0, -9.8),
    spawn: V(-4.2, 0.2, 6.2),
    target: { grow: 1.1, wood: 1.1, bloom: 1.15 },
    clearText: 'The Windward Terrace blooms in eternal spring. Petals ride the currents—stay as long as you wish.',
    build() {
      // Main terrace
      addPlatform(0, 0, 3.5, 13, 1.2, 9.5, 0x12172a, 0x7dffef);
      // North wind corridor
      addPlatform(0, 0, -4.5, 9, 1.2, 6.8, 0x161a30, 0xff9ec4);
      // Elevated side islands reachable via wind jump
      addPlatform(-8.2, 1.2, -4.0, 3.2, 0.6, 3.2, 0x1b213b, 0xffe08a);
      addPlatform(8.2, 1.2, -4.0, 3.2, 0.6, 3.2, 0x1b213b, 0x5ef2ff);

      // Crosswind pushing right (+X) across center of terrace
      addWindZone(0, 1.5, 2.2, 11.5, 3.0, 3.6, 9.5, 0, 0, 0x7dffef);
      // Gentle north tailwind (-Z) helping roll the sphere into the altar
      addWindZone(0, 1.5, -2.5, 4.5, 3.0, 6.5, 0, 0, -8.5, 0xff9ec4);

      addPushable(-4.0, 0, 4.8, 'sphere', 0x7dffef);
      addPlate(0, 0, -6.2, 0xff9ec4, 'sphere');

      addLantern(-8.2, 2.5, -4.0, 0xffe08a);
      addLantern(8.2, 2.5, -4.0, 0x5ef2ff);
      addChime(0, 1.6, -8.6, 0xff9ec4);
    },
    objectives() {
      const litL = lanterns.filter(l => l.lit).length;
      return [
        { label: 'Guide Runestone through wind', done: plates[0]?.active },
        { label: `Ignite Sky Lanterns (${litL}/2)`, done: litL === 2 },
        { label: 'Ring the Final Chime', done: chimes[0]?.lit }
      ];
    }
  }
];

function showStory(text, sub = '') {
  const el = document.getElementById('story');
  el.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
  el.classList.add('show');
  clearTimeout(storyTimer);
  storyTimer = setTimeout(() => el.classList.remove('show'), 8000);
}

function updateObjectivesUI() {
  const lvl = LEVELS[levelIndex];
  document.getElementById('level-badge').textContent = lvl.name;
  const ul = document.getElementById('objectives');
  const objs = lvl.objectives();
  ul.innerHTML = objs.map(o => `<li class="${o.done ? 'done' : ''}">${o.label}</li>`).join('');
  return objs;
}

function loadLevel(idx) {
  levelIndex = idx;
  clearLevel();
  const lvl = LEVELS[idx];
  lvl.build();
  treeGroup.position.copy(lvl.treePos);
  player.pos.copy(lvl.spawn);
  player.vel.set(0, 0, 0);
  targetTree.grow = lvl.target.grow;
  targetTree.wood = lvl.target.wood;
  targetTree.bloom = lvl.target.bloom;
  AudioEngine.setHarmony(Math.min(5, idx + 1));
  updateObjectivesUI();
  showStory(lvl.story, lvl.name);
}

// ---------------------------------------------------------------- controls --
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' && started && player.grounded) {
    player.vel.y = 8.4;
    player.grounded = false;
    AudioEngine.playJump();
  }
  if (e.key === 'm' || e.key === 'M') {
    AudioEngine.init();
    document.getElementById('mute-btn').textContent = AudioEngine.toggleMute() ? '♪ Sound: OFF' : '♪ Sound: ON';
  }
  if (e.key === 'r' || e.key === 'R') loadLevel(levelIndex);
});
addEventListener('keyup', e => { keys[e.code] = false; });

document.getElementById('mute-btn').addEventListener('click', () => {
  AudioEngine.init();
  document.getElementById('mute-btn').textContent = AudioEngine.toggleMute() ? '♪ Sound: OFF' : '♪ Sound: ON';
});
document.getElementById('reset-lvl-btn').addEventListener('click', () => loadLevel(levelIndex));
document.getElementById('play-btn').addEventListener('click', () => {
  AudioEngine.init();
  started = true;
  document.getElementById('start-overlay').classList.add('hidden');
  loadLevel(0);
});
document.getElementById('next-btn').addEventListener('click', () => {
  document.getElementById('next-overlay').classList.add('hidden');
  const next = (levelIndex + 1) % LEVELS.length;
  loadLevel(next);
});

addEventListener('resize', () => {
  W = innerWidth; H = innerHeight;
  cam.aspect = W / H; cam.updateProjectionMatrix();
  renderer.setSize(W, H); composer.setSize(W, H);
  UPX.value = renderer.getPixelRatio() * H;
});

// ------------------------------------------------------------ physics loop --
let last = performance.now();
const moveDir = V(0, 0, 0), camFwd = V(0, 0, 0), camRight = V(0, 0, 0);

function collideWithPlatforms(objPos, objVel, rad) {
  let grounded = false;
  for (const p of platforms) {
    const minX = p.x - p.w / 2 - rad * 0.7;
    const maxX = p.x + p.w / 2 + rad * 0.7;
    const minZ = p.z - p.d / 2 - rad * 0.7;
    const maxZ = p.z + p.d / 2 + rad * 0.7;
    if (objPos.x > minX && objPos.x < maxX && objPos.z > minZ && objPos.z < maxZ) {
      if (objPos.y - rad <= p.y && objPos.y - rad >= p.y - 1.1 && objVel.y <= 0) {
        objPos.y = p.y + rad;
        objVel.y = 0;
        grounded = true;
        objPos.x += p.x - p.prevX;
        objPos.z += p.z - p.prevZ;
      }
    }
  }
  return grounded;
}

function step(now) {
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;
  const t = now * 0.001;
  U.uTime.value = t;

  // Update moving platforms
  for (const p of platforms) {
    p.prevX = p.x; p.prevY = p.y; p.prevZ = p.z;
    if (p.move) {
      const off = Math.sin(t * p.move.spd) * p.move.amp;
      if (p.move.axis === 'z') p.z = p.baseZ + off;
      else p.x = p.baseX + off;
      p.mesh.position.set(p.x, p.y - p.h / 2, p.z);
    }
  }
  if (LEVELS[levelIndex].update) LEVELS[levelIndex].update(dt, t);

  // Animate wind ribbons
  for (const w of windZones) {
    for (const s of w.streams) {
      const flow = ((t * 1.6 + s.phase) % 1) - 0.5;
      if (Math.abs(w.dir.x) > Math.abs(w.dir.z)) s.mesh.position.x = flow * w.w;
      else s.mesh.position.z = flow * w.d;
      s.mesh.material.opacity = Math.sin((flow + 0.5) * Math.PI) * 0.55;
    }
  }

  if (started) {
    moveDir.set(0, 0, 0);
    cam.getWorldDirection(camFwd); camFwd.y = 0; camFwd.normalize();
    camRight.crossVectors(camFwd, THREE.Object3D.DEFAULT_UP).normalize();
    if (keys.KeyW || keys.ArrowUp) moveDir.add(camFwd);
    if (keys.KeyS || keys.ArrowDown) moveDir.sub(camFwd);
    if (keys.KeyD || keys.ArrowRight) moveDir.add(camRight);
    if (keys.KeyA || keys.ArrowLeft) moveDir.sub(camRight);

    if (moveDir.lengthSq() > 0) {
      moveDir.normalize();
      player.vel.x = lerp(player.vel.x, moveDir.x * 6.5, dt * 10);
      player.vel.z = lerp(player.vel.z, moveDir.z * 6.5, dt * 10);
    } else {
      player.vel.x *= Math.pow(0.001, dt);
      player.vel.z *= Math.pow(0.001, dt);
    }

    // Gentle wind push on player
    const pw = getWindAt(player.pos);
    player.vel.x += pw.x * 0.45 * dt;
    player.vel.z += pw.z * 0.45 * dt;

    player.vel.y -= 20 * dt;
    player.pos.addScaledVector(player.vel, dt);
    player.grounded = collideWithPlatforms(player.pos, player.vel, player.radius);
    if (player.pos.y < -8) {
      player.pos.copy(LEVELS[levelIndex].spawn);
      player.vel.set(0, 0, 0);
    }
  }

  player.group.position.set(player.pos.x, player.pos.y - player.radius, player.pos.z);
  player.body.rotation.y = t * 1.2;

  // Physics for pushable spheres & blocks (including wind!)
  for (const b of pushables) {
    const dx = b.pos.x - player.pos.x, dz = b.pos.z - player.pos.z;
    const dy = Math.abs(b.pos.y - player.pos.y);
    const dist = Math.hypot(dx, dz);
    const minDist = b.radius + player.radius;
    if (dist < minDist && dist > 0.001 && dy < 1.0) {
      const nx = dx / dist, nz = dz / dist;
      const overlap = minDist - dist;
      b.pos.x += nx * overlap * 0.7;
      b.pos.z += nz * overlap * 0.7;
      const pushStr = (b.type === 'sphere' ? 4.8 : 2.6) / b.mass;
      b.vel.x += nx * pushStr;
      b.vel.z += nz * pushStr;
      if (Math.random() < 0.15) AudioEngine.playBump();
    }

    const bw = getWindAt(b.pos);
    const windMul = b.type === 'sphere' ? 1.0 : 0.3;
    b.vel.x += bw.x * windMul * dt;
    b.vel.z += bw.z * windMul * dt;

    b.vel.y -= 18 * dt;
    b.pos.addScaledVector(b.vel, dt);
    b.vel.x *= Math.pow(b.type === 'sphere' ? 0.22 : 0.02, dt);
    b.vel.z *= Math.pow(b.type === 'sphere' ? 0.22 : 0.02, dt);
    collideWithPlatforms(b.pos, b.vel, b.radius);

    if (b.pos.y < -8) {
      b.pos.copy(b.home);
      b.vel.set(0, 0, 0);
    }
    b.mesh.position.copy(b.pos);
    if (b.type === 'sphere') {
      b.mesh.rotation.x += b.vel.z * dt * 1.5;
      b.mesh.rotation.z -= b.vel.x * dt * 1.5;
    }
  }

  // Falling sakura petals reacting to wind zones
  const petalVis = clamp(curTree.bloom + 0.15, 0, 1);
  for (let i = 0; i < NP; i++) {
    const p = PD[i];
    const pw = getWindAt(p.pos);
    p.pos.x += (Math.sin(t * 0.9 + p.ph) * p.sw + pw.x * 0.65 + 0.35) * dt;
    p.pos.z += (Math.cos(t * 0.7 + p.ph) * p.sw * 0.7 + pw.z * 0.65) * dt;
    p.pos.y += p.vel.y * dt;

    if (p.pos.y < -2 || p.pos.x > 16 || p.pos.x < -16 || p.pos.z > 15 || p.pos.z < -16) {
      p.pos.set((Math.random() - 0.5) * 26, 9 + Math.random() * 5, (Math.random() - 0.5) * 24);
    }

    dummy.position.copy(p.pos);
    dummy.rotation.set(p.rx + t * 1.8, p.ry + t * 1.3, t * 1.1 + p.ph);
    dummy.scale.setScalar(p.sc * petalVis);
    dummy.updateMatrix();
    petals.setMatrixAt(i, dummy.matrix);
  }
  petals.instanceMatrix.needsUpdate = true;

  // Check pressure plates
  let anyChanged = false;
  for (const pl of plates) {
    const was = pl.active;
    pl.active = pushables.some(b => {
      const okType = pl.accept === 'any' || b.type === pl.accept;
      return okType && Math.hypot(b.pos.x - pl.x, b.pos.z - pl.z) < pl.radius && Math.abs(b.pos.y - pl.y) < 1.2;
    });
    if (pl.active && !was) { AudioEngine.playPlate(); anyChanged = true; }
    if (!pl.active && was) anyChanged = true;
    pl.mesh.material.emissiveIntensity = pl.active ? 1.4 : 0.2;
    pl.halo.scale.setScalar(pl.active ? 1.15 : 1 + Math.sin(t * 2.5) * 0.06);
  }

  // Check chimes
  for (const c of chimes) {
    c.body.rotation.y = t * (c.lit ? 2.2 : 0.7) + c.phase;
    c.ring.rotation.x = t * 0.8 + c.phase;
    if (!c.lit && player.pos.distanceTo(c.pos) < 1.25) {
      c.lit = true;
      c.body.material.emissiveIntensity = 1.6;
      c.light.intensity = 2.6;
      AudioEngine.playChime(chimes.indexOf(c));
      anyChanged = true;
    }
  }

  // Check lanterns
  for (const l of lanterns) {
    l.orb.rotation.y = t * 1.0 + l.phase;
    l.group.position.y = l.pos.y + Math.sin(t * 2.0 + l.phase) * 0.12;
    if (!l.lit && player.pos.distanceTo(l.pos) < 1.25) {
      l.lit = true;
      l.orb.material.emissiveIntensity = 1.8;
      l.light.intensity = 3.0;
      AudioEngine.playChime(3);
      anyChanged = true;
    }
  }

  if (anyChanged || started) {
    const objs = updateObjectivesUI();
    if (started && !levelCleared && objs.every(o => o.done)) {
      levelCleared = true;
      AudioEngine.playVictory();
      targetTree.bloom = Math.min(1.15, targetTree.bloom + 0.4);
      setTimeout(() => {
        const isLast = levelIndex === LEVELS.length - 1;
        document.getElementById('next-title').textContent = isLast ? 'SANCTUARY RESTORED' : 'ISLE RESTORED';
        document.getElementById('next-desc').textContent = LEVELS[levelIndex].clearText;
        document.getElementById('next-btn').textContent = isLast ? 'PLAY AGAIN' : 'NEXT ISLAND';
        document.getElementById('next-overlay').classList.remove('hidden');
      }, 900);
    }
  }

  // Smooth tree restoration
  curTree.grow = lerp(curTree.grow, targetTree.grow, dt * 1.4);
  curTree.wood = lerp(curTree.wood, targetTree.wood, dt * 1.2);
  curTree.bloom = lerp(curTree.bloom, targetTree.bloom, dt * 1.1);
  U.uGrow.value = curTree.grow;
  U.uWood.value = curTree.wood;
  U.uBloom.value = curTree.bloom;

  hemi.intensity = lerp(0.35, 1.15, curTree.wood);
  key.intensity = lerp(0.6, 2.0, curTree.wood);

  controls.target.lerp(V(player.pos.x, player.pos.y + 0.8, player.pos.z), 0.08);
  controls.update();
  composer.render();
  requestAnimationFrame(step);
}

loadLevel(0);
requestAnimationFrame(step);