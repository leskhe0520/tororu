// 코스별 배경과 트랙 모형. 모든 모양과 무늬는 코드로 직접 그립니다.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { DS, place, dish, rng } from './engine.js';

const C = h => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();

export const THEMES = {
  dune: { top: '#3c4f9a', mid: '#ff9e6b', low: '#ffd9a0', fog: '#f4b187', far: 330, sun: '#ffd2a0', sunI: 3.4, dir: [-60, 38, 50], hemi: ['#ffc9a8', '#a8543a', 1.1], floor: ['#f7e3c0', '#e9c795', 'plank'], rail: '#c8452f', post: '#2b8c86', move: '#ffc33d', glow: 0, bloom: 0.12, ground: ['#d9743f', '#efa463', '#b9502f'] },
  market: { top: '#070b2a', mid: '#2a2466', low: '#7a3f7d', fog: '#231f55', far: 260, sun: '#a9b8ff', sunI: 1.7, dir: [50, 60, -30], hemi: ['#98a0f5', '#6a4080', 1.7], floor: ['#8a6fb5', '#6f579c', 'tile'], rail: '#ffb648', post: '#ff5f7e', move: '#49e0c5', glow: 1, bloom: 0.5, stars: 1, ground: ['#5a4a80', '#6e5a92', '#463a6c'] },
  lava: { top: '#160b12', mid: '#5a1a1c', low: '#ff6a2a', fog: '#4a1a18', far: 240, sun: '#ffb58a', sunI: 2.4, dir: [40, 55, 40], hemi: ['#ff9a70', '#ff4a10', 0.9], floor: ['#6d6470', '#59515e', 'hex'], rail: '#ff7a2a', post: '#58d3ff', move: '#e8e4ee', glow: 0.8, bloom: 0.5, ground: ['#2f262c', '#453338', '#1d171c'] },
  cloud: { top: '#1f66d6', mid: '#5db4f5', low: '#a9dcfb', fog: '#a5d6f8', far: 460, sun: '#ffe9bd', sunI: 2.5, dir: [50, 62, -40], hemi: ['#cfe6ff', '#8f8ad0', 0.9], floor: ['#ffe9c9', '#ffc9d3', 'plank'], rail: '#f0557f', post: '#5f4bd8', move: '#ffae1a', glow: 0, bloom: 0.06 },
  orbit: { top: '#03040d', mid: '#0c1030', low: '#26205a', fog: '#0b0d28', far: 420, sun: '#dfe8ff', sunI: 2.6, dir: [60, 60, 20], hemi: ['#8fa4ff', '#5a2a8a', 0.9], floor: ['#39427a', '#2d3566', 'hex'], rail: '#5cf0ff', post: '#ff5cc8', move: '#c6ff4d', glow: 1.2, bloom: 0.6, stars: 2.2 },
};

/* ---------- 도구 ---------- */
function paint(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// 색을 입힌 조각들을 하나의 도형으로 합칩니다: [도형, 색, [x,y,z], [rx,ry,rz], 크기]
function kit(list) {
  return mergeGeometries(list.map(([geo, col, p = [0, 0, 0], r = [0, 0, 0], s = 1]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), n = g.attributes.position.count, c = C(col), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
    return g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), Array.isArray(s) ? V(...s) : V(s, s, s)));
  }));
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n),
  ball = (r, n = 12) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n),
  ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d), tor = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 40, arc);
function rough(geo, amt, rand) {   // 꼭짓점을 흔들어 바위처럼 만듭니다
  const p = geo.attributes.position, seen = {};
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join();
    const f = seen[k] ??= 1 + (rand() - 0.5) * amt; p.setXYZ(i, p.getX(i) * f, p.getY(i) * (1 + (f - 1) * 0.4), p.getZ(i) * f);
  }
  return geo;
}
const solid = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true, ...o });
const lit = (col, i = 2.2) => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: i, roughness: 0.4 });

export function buildWorld(course, seed) {
  const th = THEMES[course.id], rand = rng(seed ^ 0x77), g = new THREE.Group(), ticks = [], c = course;
  const put = (geo, mat, spots, { cast = true, receive = true } = {}) => {
    if (!spots.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, spots.length);
    spots.forEach(([x, y, z, ry = 0, s = 1, rx = 0], i) => m.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, 0)), Array.isArray(s) ? V(...s) : V(s, s, s))));
    m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false; g.add(m); return m;
  };

  /* ----- 하늘 ----- */
  const sunDir = V(...th.dir).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: C(th.top) }, b: { value: C(th.mid) }, d: { value: C(th.low) }, s: { value: sunDir }, sc: { value: C(th.sun) }, st: { value: th.stars || 0 } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 a,b,d,s,sc;uniform float st;varying vec3 p;
      float h(vec3 v){return fract(sin(dot(v,vec3(12.9,78.2,37.7)))*43758.5);}
      void main(){vec3 n=normalize(p);float y=n.y;vec3 c=mix(d,b,smoothstep(-.12,.22,y));c=mix(c,a,smoothstep(.12,.75,y));
      float k=max(dot(n,s),0.);c+=sc*(pow(k,900.)*3.+pow(k,24.)*.28);
      if(st>0.){vec3 q=n*150.;vec3 f=floor(q);float r=h(f);float e=length(fract(q)-.5);c+=st*step(.992,r)*smoothstep(.45,.05,e)*smoothstep(-.25,.35,y+st*.2)*(.4+.8*h(f+3.));}
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }`,
  }));
  g.add(sky);

  /* ----- 트랙 ----- */
  const N = c.P.length, at = (i, u, h) => [0, 1, 2].map(a => c.P[i][a] + c.B[i][a] * u + c.U[i][a] * h);
  // f(i) → 단면의 점 [u,h] 목록. 구간을 띠 모양 면으로 잇습니다.
  function strip(f, i0, i1, mat, vscale = 0.125, holes = true) {
    const pos = [], uv = [], idx = []; let n = 0;
    for (let i = i0; i <= i1; i++) {
      const pts = f(i); n = pts.length;
      pts.forEach(([u, h], j) => { pos.push(...at(i, u, h)); uv.push(j / (n - 1), i * DS * vscale); });
    }
    for (let i = i0; i < i1; i++) {
      if (holes && c.kind[i] === 'gap') continue;
      for (let j = 0; j < n - 1; j++) { const a = (i - i0) * n + j; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m;
  }
  const [f1, f2, pattern] = th.floor;
  const tex = paint(512, 512, (x, w) => {
    x.fillStyle = f1; x.fillRect(0, 0, w, w);
    if (pattern === 'plank') for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? f2 : f1; x.fillRect(0, i * 64, w, 64); x.fillStyle = '#00000022'; x.fillRect(0, i * 64, w, 3);
      x.strokeStyle = '#0000000d'; for (let k = 0; k < 5; k++) { x.beginPath(); x.moveTo(0, i * 64 + 10 + k * 11); x.bezierCurveTo(150, i * 64 + rand() * 60, 350, i * 64 + rand() * 60, w, i * 64 + 10 + k * 11); x.stroke(); }
    } else if (pattern === 'tile') for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      x.fillStyle = (i + j) % 2 ? f2 : f1; x.fillRect(i * 64, j * 64, 64, 64); x.fillStyle = '#ffffff12'; x.fillRect(i * 64 + 3, j * 64 + 3, 58, 4); x.strokeStyle = '#00000030'; x.lineWidth = 3; x.strokeRect(i * 64, j * 64, 64, 64);
    } else { x.strokeStyle = '#00000045'; x.lineWidth = 5; for (let j = -1; j < 7; j++) for (let i = -1; i < 7; i++) { const X = i * 85.33 + (j % 2 ? 42.7 : 0), Y = j * 85.33; x.fillStyle = (i * 3 + j) % 4 ? f1 : f2; x.beginPath(); for (let k = 0; k < 6; k++) x.lineTo(X + 48 * Math.sin(k * Math.PI / 3), Y + 55 * Math.cos(k * Math.PI / 3)); x.closePath(); x.fill(); x.stroke(); } }
    x.fillStyle = '#ffffff55'; x.fillRect(18, 0, 7, w); x.fillRect(w - 25, 0, 7, w);
  });
  const floorMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide });
  strip(i => Array.from({ length: 13 }, (_, j) => { const u = c.hw[i] * (j / 6 - 1); return [u, dish(u)]; }), 0, N - 1, floorMat);
  const railMat = new THREE.MeshPhysicalMaterial({ color: th.rail, emissive: th.rail, emissiveIntensity: th.glow * 0.45, roughness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide });
  const body = new THREE.MeshStandardMaterial({ color: C(th.floor[1]).multiplyScalar(0.55), roughness: 0.6, side: THREE.DoubleSide });
  for (const d of [-1, 1]) {
    strip(i => { const w = c.hw[i], y = dish(w); return [[w, y - 0.1], [w, y + 0.45], [w + 0.05, y + 0.6], [w + 0.17, y + 0.68], [w + 0.33, y + 0.68], [w + 0.45, y + 0.6], [w + 0.5, y + 0.45], [w + 0.5, y - 0.15]].map(([a, b]) => [a * d, b]); }, 0, N - 1, railMat);
    strip(i => { const w = c.hw[i], y = dish(w); return [[(w + 0.5) * d, y - 0.15], [(w - 1.2) * d, -0.75]]; }, 0, N - 1, body);
  }
  strip(i => [[-c.hw[i] + 1.2, -0.75], [c.hw[i] - 1.2, -0.75]], 0, N - 1, body);

  /* ----- 땅 ----- */
  const near = []; for (let i = 0; i < N; i += 6) near.push(c.P[i]);
  const flat = (x, z) => { let m = 1e9; for (const p of near) m = Math.min(m, (p[0] - x) ** 2 + (p[2] - z) ** 2); return Math.sqrt(m); };
  const wave = (x, z) => Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.038) + 0.5 * Math.sin(x * 0.11 + z * 0.09) + 0.25 * Math.sin(z * 0.23 - x * 0.17);
  function ground(x, z) {
    let sw = 0, sy = 0, cap = 1e9, md = 1e9;
    for (const p of near) {
      const d2 = (p[0] - x) ** 2 + (p[2] - z) ** 2, w = 1 / (d2 * d2 + 200), d = Math.sqrt(d2);
      sw += w; sy += w * p[1]; if (d < md) md = d; cap = Math.min(cap, p[1] - 3.2 + Math.max(0, d - 8) * 0.8);
    }
    const hill = Math.max(0, md - 16);
    const extra = c.id === 'lava' ? -Math.min(16, Math.max(0, md - 7) * 1.1) + Math.max(0, md - 45) * 0.5 : c.id === 'market' ? 0 : Math.min(26, hill * 0.22);
    return Math.min(cap, sy / sw - 6 + extra + wave(x, z) * (c.id === 'market' ? 0.6 : 2 + Math.min(6, hill * 0.08)));
  }
  const bb = new THREE.Box3().setFromPoints(near.map(p => V(...p))), mid = bb.getCenter(V(0, 0, 0)), size = bb.getSize(V(0, 0, 0));
  let height = null;
  if (th.ground) {
    height = ground;
    const X = size.x + 260, Z = size.z + 260, nx = Math.min(130, Math.round(X / 4)), nz = Math.min(190, Math.round(Z / 4));
    let geo = new THREE.PlaneGeometry(X, Z, nx, nz).rotateX(-Math.PI / 2).translate(mid.x, 0, mid.z);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
    geo = geo.toNonIndexed(); const q = geo.attributes.position, col = new Float32Array(q.count * 3), G = th.ground.map(C), k = C('#000');
    for (let i = 0; i < q.count; i += 3) {
      const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3, st = Math.sin(y * 0.9) * 0.5 + 0.5;
      const e1 = V(q.getX(i + 1) - q.getX(i), q.getY(i + 1) - q.getY(i), q.getZ(i + 1) - q.getZ(i)), e2 = V(q.getX(i + 2) - q.getX(i), q.getY(i + 2) - q.getY(i), q.getZ(i + 2) - q.getZ(i));
      const ny = Math.abs(e1.cross(e2).normalize().y);
      k.copy(G[0]).lerp(G[1], st * 0.7).lerp(G[2], ny < 0.82 ? 0.75 : 0).multiplyScalar(0.94 + rand() * 0.12);
      for (let j = 0; j < 3; j++) k.toArray(col, (i + j) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, solid({ roughness: 0.95 })); m.receiveShadow = true; g.add(m);
  }
  // 트랙에서 dmin~dmax 떨어진 자리에 n개를 뿌립니다.
  const scatter = (n, dmin, dmax, fn) => {
    const out = [];
    for (let k = 0; k < n * 8 && out.length < n; k++) {
      const p = near[Math.floor(rand() * near.length)], a = rand() * 6.283, d = dmin + rand() * (dmax - dmin), x = p[0] + Math.cos(a) * d, z = p[2] + Math.sin(a) * d;
      if (flat(x, z) < dmin) continue;
      out.push(fn(x, height ? height(x, z) : p[1], z, d));
    }
    return out;
  };
  const S = (a, b) => a + rand() * (b - a), turn = () => rand() * 6.283;
  // 받침 기둥
  if (height) {
    const legs = [];
    for (let i = 10; i < N; i += 22) {
      if (c.kind[i].loop || c.kind[i] === 'gap') continue;
      const p = at(i, 0, -0.7), y = height(p[0], p[2]) - 1;
      if (near.some(q => q[1] < p[1] - 5 && (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2 < 49)) continue;
      legs.push([p[0], (p[1] + y) / 2, p[2], 0, [1, p[1] - y, 1]]);
    }
    put(cyl(0.38, 0.55, 1, 10), new THREE.MeshStandardMaterial({ color: C(th.rail).multiplyScalar(0.55), roughness: 0.6 }), legs);
  }
  DECOR[c.id]({ g, c, th, put, scatter, S, turn, rand, height, at, N, near, mid, size, bb, ticks });

  /* ----- 장애물 ----- */
  const base = s => { const i = Math.min(N - 1, Math.round(s / DS)); return new THREE.Matrix4().makeBasis(V(...c.B[i]), V(...c.U[i]), V(...c.T[i])); };
  const spot = (o, s, u, h) => { const p = place(c, s, u, h, []); o.position.set(...p); o.quaternion.setFromRotationMatrix(base(s)); g.add(o); o.traverse(m => { m.castShadow = m.receiveShadow = true; }); return o; };
  const mesh = (geo, mat) => new THREE.Mesh(geo, mat);
  const gloss = (col, e = 0.35) => new THREE.MeshPhysicalMaterial({ color: col, emissive: col, emissiveIntensity: th.glow * e, roughness: 0.25, clearcoat: 1 });
  const mPost = gloss(th.post), mMove = gloss(th.move), white = new THREE.MeshPhysicalMaterial({ color: '#fff6ea', roughness: 0.3, clearcoat: 1 }), dark = new THREE.MeshStandardMaterial({ color: '#2a2833', roughness: 0.4, metalness: 0.5 });
  const pinG = cyl(0.27, 0.27, 1.3, 16), capG = ball(0.34, 16);
  for (const o of c.posts) {
    const q = new THREE.Group();
    if (o.type === 'pin') { const a = mesh(pinG, white), b = mesh(capG, mPost); a.position.y = 0.6; b.position.y = 1.3; q.add(a, b); }
    else { const a = mesh(cyl(o.r, o.r * 1.08, 0.7, 28), white), b = mesh(new THREE.SphereGeometry(o.r * 1.02, 28, 14, 0, 6.3, 0, 1.4), mPost), r = mesh(tor(o.r * 1.03, 0.1).rotateX(Math.PI / 2), mPost); a.position.y = 0.35; b.position.y = 0.6; b.scale.y = 0.6; r.position.y = 0.45; q.add(a, b, r); }
    spot(q, o.s, o.u, 0);
  }
  for (const o of c.bars) {
    const q = new THREE.Group(), r = new THREE.Group();
    for (let k = 0; k < 2; k++) {
      const a = mesh(new THREE.CapsuleGeometry(0.2, o.len * 2, 6, 14).rotateX(Math.PI / 2), mMove), w = mesh(box(0.08, 0.55, o.len * 1.7), white);
      a.rotation.y = w.rotation.y = k * Math.PI / 2; w.position.y = 0.3; r.add(a, w);
    }
    r.position.y = 0.42; const p = mesh(cyl(0.34, 0.45, 1.3, 18), dark), t = mesh(ball(0.36, 16), mPost); p.position.y = 0.6; t.position.y = 1.3; q.add(r, p, t);
    spot(q, o.s, o.u, 0); ticks.push(t => { r.rotation.y = o.w * t; });
  }
  for (const o of c.gates) {
    const q = new THREE.Group(), b = mesh(new THREE.CapsuleGeometry(0.3, o.half * 2, 6, 14).rotateZ(Math.PI / 2), mMove), p = mesh(box(o.half * 2, 0.9, 0.22), white);
    b.position.y = 0.45; p.position.y = 0.85; q.add(b, p); for (let i = -2; i <= 2; i++) { const s = mesh(box(0.28, 0.92, 0.25), mPost); s.position.set(i * o.half * 0.45, 0.85, 0); q.add(s); }
    const h = new THREE.Group(); h.add(q); spot(h, o.s, 0, 0);
    ticks.push(t => { const u = Math.sin(o.w * t + o.ph) * o.amp; q.position.set(u, dish(u), 0); });
  }
  for (const o of c.hams) {
    const q = new THREE.Group(), w = c.hw[Math.round(o.s / DS)] + 0.9, H = 6.4;
    for (const d of [-1, 1]) { const l = mesh(cyl(0.22, 0.3, H + 1, 12), mPost); l.position.set(d * w, H / 2, 0); q.add(l); }
    const top = mesh(cyl(0.26, 0.26, w * 2 + 0.8, 12).rotateZ(Math.PI / 2), mPost); top.position.y = H; q.add(top);
    const arm = new THREE.Group(), rod = mesh(cyl(0.11, 0.11, H - 1, 8), dark), head = mesh(ball(o.r, 26), mMove), ring = mesh(tor(o.r * 1.01, 0.09), white);
    rod.position.y = -(H - 1) / 2; head.position.y = ring.position.y = -(H - 1); arm.add(rod, head, ring); arm.position.y = H; q.add(arm);
    spot(q, o.s, 0, 0); ticks.push(t => { const u = Math.sin(o.w * t + o.ph) * o.amp; arm.rotation.z = Math.asin(Math.min(0.95, Math.abs(u) / (H - 1))) * Math.sign(u); });
  }
  for (const o of c.isles) for (let s = o.s1; s <= o.s2 + 0.01; s += 0.75) {
    const q = mesh(cyl(0.3, 0.34, 0.95, 14), Math.round((s - o.s1) / 0.75) % 2 ? white : mMove); q.geometry.translate(0, 0.42, 0); q.scale.z = 1.3; spot(q, s, o.u, 0);
  }
  const arrows = (col, back) => paint(256, 256, x => { x.clearRect(0, 0, 256, 256); x.strokeStyle = col; x.lineWidth = 34; x.lineJoin = 'round'; for (const y of [40, 168]) { x.beginPath(); x.moveTo(40, y + (back ? 60 : 0)); x.lineTo(128, y + (back ? 0 : 60)); x.lineTo(216, y + (back ? 60 : 0)); x.stroke(); } });
  const patch = (s1, s2, u1, u2, col, back) => {
    const map = arrows(col, !back), mat = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = strip(i => { const w = c.hw[i] - 0.1, a = Math.max(-w, u1), b = Math.min(w, u2); return Array.from({ length: 9 }, (_, j) => { const u = a + (b - a) * j / 8; return [u, dish(u) + 0.03]; }); }, Math.round(s1 / DS), Math.round(s2 / DS), mat, 0.25, false);
    m.castShadow = false; return [map, mat];
  };
  for (const o of c.pads) { const [map] = patch(o.s1, o.s2, o.u1, o.u2, '#ffe14d', false); ticks.push(t => { map.offset.y = -t * 1.6; }); }
  for (const o of c.winds) {
    const [map, mat] = patch(o.s1, o.s2, -9, 9, '#ffffff', true), q = new THREE.Group(), fans = [];
    for (const d of [-1, 1]) { const f = new THREE.Group(); for (let k = 0; k < 5; k++) { const b = mesh(box(0.55, 1.5, 0.08), white); b.geometry.translate(0, 0.85, 0); b.rotation.set(0, 0, k * 1.2566); f.add(b); } const r = mesh(tor(1.75, 0.18), mPost), h = mesh(ball(0.3), mPost); f.position.set(d * 2.3, 4.6, 0); r.position.copy(f.position); h.position.copy(f.position); q.add(f, r, h); fans.push(f); }
    for (const d of [-1, 1]) { const l = mesh(cyl(0.2, 0.26, 5.4, 10), mPost); l.position.set(d * 5.2, 2.4, 0); q.add(l); }
    const b = mesh(cyl(0.18, 0.18, 10.6, 10).rotateZ(Math.PI / 2), mPost); b.position.y = 2.75; q.add(b);
    spot(q, o.s2 + 1, 0, 0);
    ticks.push(t => { const on = t % (o.on + o.off) < o.on; mat.opacity = on ? 0.75 : 0.12; map.offset.y = t * 1.8; fans.forEach(f => { f.rotation.z += on ? 0.5 : 0.04; }); });
  }

  /* ----- 출발문, 결승문 ----- */
  const label = (text, bg, fg) => paint(1024, 192, x => { x.fillStyle = bg; x.fillRect(0, 0, 1024, 192); x.fillStyle = fg; x.font = '130px Jua,"Noto Sans KR","Malgun Gothic",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 104); });
  const arch = (s, text, bg, fg) => {
    const q = new THREE.Group(), w = c.hw[Math.round(s / DS)] + 1;
    for (const d of [-1, 1]) { const l = mesh(cyl(0.45, 0.6, 7.4, 20), white), k = mesh(ball(0.75, 20), mMove); l.position.set(d * w, 3, 0); k.position.set(d * w, 7, 0); q.add(l, k); for (let j = 0; j < 3; j++) { const r = mesh(cyl(0.6, 0.62, 0.5, 20), mPost); r.position.set(d * w, 0.8 + j * 2.1, 0); q.add(r); } }
    const m = new THREE.MeshStandardMaterial({ map: label(text, bg, fg), roughness: 0.5, emissive: '#fff', emissiveMap: label(text, bg, fg), emissiveIntensity: 0.25 });
    const b = mesh(box(w * 2 - 0.6, 2, 0.4), [mPost, mPost, mPost, mPost, m, m]); b.position.y = 6; q.add(b); return spot(q, s, 0, 0);
  };
  arch(22, '출발', '#fff6ea', '#201a2c'); arch(c.finish, '도착', '#d9213f', '#ffffff');
  const chk = paint(256, 64, x => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#15131c'; x.fillRect(i * 16, j * 16, 16, 16); } });
  const fi = Math.round(c.finish / DS), cm = strip(i => Array.from({ length: 9 }, (_, j) => { const u = c.hw[i] * (j / 4 - 1); return [u, dish(u) + 0.02]; }), fi, fi + 4, new THREE.MeshStandardMaterial({ map: chk, roughness: 0.4, side: THREE.DoubleSide }), 0.5, false); cm.castShadow = false;
  const bar = mesh(box(c.hw[40] * 2, 0.7, 0.2), mMove), pivot = new THREE.Group(); bar.position.y = 0.6; pivot.add(bar); spot(pivot, 20, 0, 0);
  ticks.push((t, open) => { bar.position.y += ((open ? -1.6 : 0.6) - bar.position.y) * 0.2; });
  const end = mesh(box(c.hw[N - 1] * 2 + 1, 1.6, 0.5), mMove); spot(end, c.length - 1, 0, 0.5);

  return { group: g, sky, theme: th, sunDir, height, tick: (t, open) => ticks.forEach(f => f(t, open)), dispose() { g.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }); }); } };
}

/* ---------- 배경 소품 ---------- */
const DECOR = {
  dune({ put, scatter, S, turn, rand, near, g, ticks }) {
    const green = '#3f8f62', cap = (r, h) => new THREE.CapsuleGeometry(r, h, 5, 9);
    const cactus = kit([[cap(0.55, 3.6), green, [0, 2.2, 0]], [cap(0.32, 1), green, [1.2, 2.6, 0]], [cap(0.3, 0.7), green, [0.7, 2.1, 0], [0, 0, 1.57]], [cap(0.3, 0.8), green, [-1.1, 3.2, 0]], [cap(0.28, 0.6), green, [-0.6, 2.8, 0], [0, 0, 1.57]], [ball(0.28, 8), '#ff5f8a', [0, 4.6, 0]], [ball(0.2, 8), '#ff5f8a', [1.2, 3.5, 0]]]);
    put(cactus, solid({ flatShading: false }), scatter(90, 9, 60, (x, y, z) => [x, y - 0.3, z, turn(), S(0.7, 1.7)]));
    const layers = ['#a8422b', '#d96f3f', '#b84d30', '#eb9355', '#c25a36', '#f0a868'].map((col, i) => [rough(cyl(8.6 - i * 0.55, 9.2 - i * 0.55, 4, 11), 0.16, rand), col, [0, 2 + i * 3.9, 0], [0, i * 0.35, 0]]);
    put(kit(layers), solid(), scatter(34, 34, 110, (x, y, z) => [x, y - 4, z, turn(), [S(0.8, 2.2), S(0.7, 1.9), S(0.8, 2.2)]]));
    put(kit([[rough(ico(1, 1), 0.5, rand), '#c8683d']]), solid(), scatter(170, 7.5, 60, (x, y, z) => [x, y, z, turn(), [S(0.5, 2.4), S(0.4, 1.6), S(0.5, 2.2)]]));
    put(kit([...Array(7)].map((_, i) => [cone(0.12, 1.5, 4), '#d8b45a', [Math.cos(i) * 0.3, 0.6, Math.sin(i) * 0.3], [Math.sin(i) * 0.5, 0, -Math.cos(i) * 0.5]])), solid(), scatter(220, 7, 45, (x, y, z) => [x, y, z, turn(), S(0.7, 1.6)]), { cast: false });
    const gore = []; for (let i = 0; i < 12; i++) gore.push([new THREE.SphereGeometry(4, 4, 16, i * Math.PI / 6, Math.PI / 6), ['#fff3dc', '#e6404a', '#ffc33d'][i % 3], [0, 9, 0], [0, 0, 0], [1, 1.12, 1]]);
    const balloon = kit([...gore, [cyl(1.6, 0.8, 1.6, 12), '#e6404a', [0, 4.6, 0]], [box(1.4, 1.1, 1.4), '#8a5a34', [0, 1.4, 0]], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [cyl(0.04, 0.04, 2.6, 4), '#5a3a22', [a * 0.65, 3, b * 0.65]])]);
    const bs = scatter(9, 26, 60, (x, y, z) => [x, y + S(20, 42), z, turn(), S(0.9, 1.5)]), m = put(balloon, solid({ flatShading: false }), bs);
    ticks.push(t => { bs.forEach((b, i) => m.setMatrixAt(i, M.compose(V(b[0], b[1] + Math.sin(t * 0.4 + i) * 1.4, b[2]), Q.setFromEuler(E.set(0, b[3] + t * 0.03, 0)), V(b[4], b[4], b[4])))); m.instanceMatrix.needsUpdate = true; });
  },
  market({ put, scatter, S, turn, rand, c, at, N, g, near, height, ticks }) {
    const kinds = [['#e0455f', '#fff0d8'], ['#2fa89a', '#fff0d8'], ['#f0a030', '#7a2f5a']];
    for (const [a, b] of kinds) {
      const p = [[box(4.4, 1.1, 1.6), '#7a4a34', [0, 0.55, 0.6]], [box(4.6, 0.14, 1.9), '#c98a55', [0, 1.15, 0.6]], [box(4.4, 3, 0.15), '#43305a', [0, 1.7, -1.3]]];
      for (const x of [-2.1, 2.1]) for (const z of [-1.2, 1.3]) p.push([cyl(0.09, 0.09, 3.3, 6), '#5a3a30', [x, 1.6, z]]);
      for (let i = 0; i < 8; i++) { p.push([box(0.6, 0.12, 3.6), i % 2 ? a : b, [-2.1 + i * 0.6, 3.5, 0.2], [0.24, 0, 0]], [cyl(0.3, 0.3, 0.12, 12), i % 2 ? a : b, [-2.1 + i * 0.6, 3.05, 1.95], [1.57, 0, 0]]); }
      for (let i = 0; i < 9; i++) p.push([ball(0.23, 8), ['#ff8a3d', '#ffd23f', '#f0405a'][i % 3], [-1.8 + i * 0.45, 1.4, 0.5 + (i % 2) * 0.4]]);
      put(kit(p), solid(), scatter(26, 9, 30, (x, y, z) => [x, y, z, turn(), S(1.1, 1.5)]));
    }
    const wins = []; for (const [x, z, r] of [[-1.3, 2.53, 0], [1.3, 2.53, 0], [2.53, 0, 1.57], [-2.53, 0, 1.57]]) wins.push([x, z, r]);
    const houses = scatter(80, 19, 85, (x, y, z) => [x, y - 0.3, z, Math.round(turn() / 1.57) * 1.57 + S(-0.15, 0.15), [S(1, 1.7), S(1, 2.2), S(1, 1.7)]]);
    put(kit([[box(5, 4, 5), '#54457e', [0, 2, 0]], [new THREE.ConeGeometry(4.9, 2.4, 4, 1).rotateY(Math.PI / 4), '#2f6f86', [0, 5.2, 0]], [box(7.1, 0.22, 7.1), '#24566c', [0, 4.05, 0]], [box(5.2, 0.35, 5.2), '#3a2f5c', [0, 0.17, 0]]]), solid(), houses);
    put(kit(wins.map(([x, z, r]) => [box(1, 1.2, 0.08), '#ffffff', [x, 2.2, z], [0, r, 0]])).deleteAttribute('color'), lit('#ffc766', 1.5), houses, { cast: false });
    // 트랙을 따라 늘어선 등과 등줄
    const poles = [], lamps = [[], [], []], wire = [];
    for (let i = 8, k = 0; i < N - 8; i += 16, k++) {
      if (c.kind[i].loop) continue;
      for (const d of [-1, 1]) { const p = at(i, d * (c.hw[i] + 1), 0); poles.push([p[0], p[1] + 2.6, p[2]]); lamps[k % 3].push([p[0], p[1] + 5.6, p[2]]); }
      if (k % 3 === 0) for (let j = 1; j < 9; j++) { const u = (j / 4.5 - 1) * (c.hw[i] + 1), p = at(i, u, 0); lamps[j % 3].push([p[0], at(i, 0, 0)[1] + 11 - Math.sin(j / 9 * Math.PI) * 0.9, p[2], 0, 0.5]); }
    }
    put(cyl(0.08, 0.12, 6, 6), new THREE.MeshStandardMaterial({ color: '#4a2f3a' }), poles);
    ['#ff6a4a', '#ffc04a', '#ff5f9a'].forEach((col, i) => { lamps[i].push(...scatter(45, 9, 60, (x, y, z) => [x, y + S(6, 26), z, 0, S(0.8, 1.6)])); put(ball(0.4, 20).scale(1, 1.2, 1), lit(col, 0.95), lamps[i], { cast: false }); });
    const moon = new THREE.Mesh(ball(26, 32), new THREE.MeshBasicMaterial({ color: '#fff2cf', fog: false })); moon.position.set(near[near.length - 1][0] + 190, 90, near[near.length - 1][2] + 330); g.add(moon);
  },
  lava({ put, scatter, S, turn, rand, g, mid, size, bb, near, ticks }) {
    const t = paint(512, 512, x => {
      x.fillStyle = '#ff5a10'; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 260; i++) { const X = rand() * 512, Y = rand() * 512, r = 12 + rand() * 42; for (const a of [-512, 0, 512]) for (const b of [-512, 0, 512]) { const q = x.createRadialGradient(X + a, Y + b, 0, X + a, Y + b, r); const dk = i % 3; q.addColorStop(0, dk ? '#4a0e06c0' : '#ffd84aff'); q.addColorStop(1, dk ? '#4a0e0600' : '#ffb02000'); x.fillStyle = q; x.fillRect(X + a - r, Y + b - r, r * 2, r * 2); } }
    });
    // 용암 면은 트랙의 내리막을 따라 기울어 있습니다.
    const a = near[0], b = near[near.length - 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L, sl = (b[1] - a[1]) / L;
    const geo = new THREE.PlaneGeometry(size.x + 260, size.z + 260, 50, 80).rotateX(-Math.PI / 2).translate(mid.x, 0, mid.z), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, a[1] + ((p.getX(i) - a[0]) * dx + (p.getZ(i) - a[2]) * dz) * sl - 19);
    t.repeat.set(9, 15); g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, color: '#ffb890' }))); ticks.push(k => t.offset.set(Math.sin(k * 0.1) * 0.05, k * 0.02));
    put(kit([[rough(cone(3, 15, 7), 0.4, rand), '#3a2d33', [0, 6, 0]], [rough(cone(1.8, 9, 6), 0.4, rand), '#4b3a40', [2.6, 3, 0.8], [0, 0, -0.16]], [rough(cone(1.5, 7, 6), 0.4, rand), '#2b2127', [-2, 2.4, 1.4], [0.1, 0, 0.2]]]), solid(), scatter(120, 13, 80, (x, y, z) => [x, y - 2, z, turn(), S(0.7, 2.6)]));
    put(kit([[rough(ico(1, 1), 0.5, rand), '#4a3a40']]), solid(), scatter(160, 8, 50, (x, y, z) => [x, y, z, turn(), S(0.6, 2.6)]));
    const cr = kit([[new THREE.OctahedronGeometry(1), '#fff', [0, 1.6, 0], [0, 0, 0], [0.5, 2, 0.5]], [new THREE.OctahedronGeometry(1), '#fff', [0.8, 1, 0.2], [0, 0, -0.5], [0.35, 1.3, 0.35]], [new THREE.OctahedronGeometry(1), '#fff', [-0.6, 0.9, 0.4], [0.3, 0, 0.5], [0.3, 1.1, 0.3]]]); cr.deleteAttribute('color');
    put(cr, new THREE.MeshPhysicalMaterial({ color: '#58d3ff', emissive: '#1c8fd0', emissiveIntensity: 1.1, roughness: 0.1, clearcoat: 1, flatShading: true }), scatter(60, 8, 26, (x, y, z) => [x, y - 0.2, z, turn(), S(0.8, 1.8)]));
    const n = 500, pos = new Float32Array(n * 3), src = scatter(n, 6, 40, (x, y, z) => [x, y, z, S(0, 30), S(1.5, 4)]), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#ffb050', size: 0.35, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false; g.add(pts);
    ticks.push(k => { src.forEach((s, i) => { const h = (s[3] + k * s[4]) % 30; pos[i * 3] = s[0] + Math.sin(k + i) * 0.8; pos[i * 3 + 1] = s[1] - 6 + h; pos[i * 3 + 2] = s[2] + Math.cos(k * 0.8 + i) * 0.8; }); pg.attributes.position.needsUpdate = true; });
  },
  cloud({ put, scatter, S, turn, rand, g, near, ticks }) {
    const puff = kit([[ico(3, 3), '#fff'], [ico(2.3, 3), '#fff', [3, -0.3, 0.4]], [ico(2, 3), '#fff', [-2.9, -0.4, 0.2]], [ico(1.7, 3), '#fff', [1.3, 0.3, 2]], [ico(1.4, 3), '#fff', [-1.4, 1.4, -0.6]], [ico(1.3, 3), '#fff', [5, -0.8, 0]], [ico(1.2, 3), '#fff', [-4.7, -0.8, 0]]]);
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#9fc4f5', emissiveIntensity: 0.25, roughness: 1 });
    // 트랙 위나 바로 옆을 가리는 구름은 뺍니다.
    const clear = ([x, y, z, , k]) => near.every(p => Math.hypot(p[0] - x, p[2] - z) > 9 + k[0] * 6 || y + k[1] * 4 < p[1] - 7);
    put(puff, white, [...scatter(240, 14, 100, (x, y, z) => [x, y + S(-30, 10), z, turn(), [S(0.8, 2.4), S(0.7, 1.5), S(0.8, 2.2)]]), ...scatter(260, 0, 130, (x, y, z) => [x, y - S(28, 46), z, turn(), [S(2.2, 4.4), S(1.4, 2.2), S(2.2, 4.4)]])].filter(clear), { cast: false, receive: false });
    const rock = '#a58bc4', isle = scatter(46, 19, 66, (x, y, z) => [x, y + S(-13, 1), z, turn(), S(0.8, 1.9)]);
    const tree = (x, z, s, a) => [[cyl(0.22 * s, 0.34 * s, 2.4 * s, 7), '#8a5a48', [x, 1.9 * s, z]], [rough(ico(1.5 * s, 2), 0.2, rand), a, [x, 3.8 * s, z]], [rough(ico(1.1 * s, 2), 0.2, rand), '#ffc2d6', [x + 1.1 * s, 3.3 * s, z + 0.4]], [rough(ico(1 * s, 2), 0.2, rand), a, [x - 1 * s, 3.2 * s, z - 0.3]]];
    put(kit([[rough(cyl(5, 4.3, 1.2, 14), 0.12, rand), '#7ccf78', [0, 0.4, 0]], [rough(cone(4.5, 8, 11), 0.35, rand), rock, [0, -4.1, 0], [Math.PI, 0, 0]], [rough(cone(2, 5, 8), 0.35, rand), '#8d74b0', [2, -2.6, 0.6], [Math.PI, 0, 0.1]], ...tree(-1.6, 0.6, 1.25, '#ff9cbd'), ...tree(2, -1.4, 0.85, '#ffb0cb'), [box(1.8, 1.4, 1.6), '#fff4e0', [1.6, 1.6, 1.8]], [new THREE.ConeGeometry(1.6, 1.3, 4).rotateY(Math.PI / 4), '#e8604f', [1.6, 2.9, 1.8]], [box(0.45, 0.8, 0.06), '#7a4a3a', [1.6, 1.4, 2.62]]]), solid(), isle);
    const cols = ['#ff6b7d', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa'], arcs = kit(cols.map((k, i) => [new THREE.TorusGeometry(46 - i * 1.7, 0.9, 8, 60, Math.PI), k]));
    put(arcs, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }), [0.3, 0.62, 0.97].map(f => { const p = near[Math.floor(f * (near.length - 1))]; return [p[0], p[1] - 22, p[2] + 60, S(-0.3, 0.3)]; }), { cast: false, receive: false });
  },
  orbit({ put, scatter, S, turn, rand, g, c, at, N, near, mid, ticks }) {
    const pal = [['#ff8a5c', '#ffd08a'], ['#5cc8ff', '#c9f0ff'], ['#b07cff', '#ffc4f2'], ['#5cf0a8', '#e6ffd0'], ['#ffd45c', '#ff7a5c']];
    pal.forEach(([a, b], i) => {
      const r = S(12, 30), p = near[Math.floor((i + 0.5) / 5 * near.length)], d = i % 2 ? 1 : -1, m = new THREE.Mesh(ball(r, 48), new THREE.MeshStandardMaterial({ roughness: 0.8, fog: false, map: paint(256, 256, x => { for (let y = 0; y < 256; y += 2) { x.fillStyle = '#' + C(a).lerp(C(b), 0.5 + 0.5 * Math.sin(y * 0.09 + Math.sin(y * 0.031) * 4)).getHexString(); x.fillRect(0, y, 256, 2); } x.globalAlpha = 0.3; for (let k = 0; k < 14; k++) { x.fillStyle = b; x.beginPath(); x.ellipse(rand() * 256, rand() * 256, 6 + rand() * 20, 2 + rand() * 5, 0, 0, 7); x.fill(); } }) }));
      m.position.set(p[0] + d * S(75, 130), p[1] + S(-35, 30), p[2] + S(-20, 60)); m.rotation.z = 0.4; g.add(m); ticks.push(t => { m.rotation.y = t * 0.05; });
      if (i % 2 === 0) { const q = new THREE.Mesh(new THREE.RingGeometry(r * 1.35, r * 2.1, 90), new THREE.MeshBasicMaterial({ color: b, transparent: true, opacity: 0.45, side: THREE.DoubleSide, fog: false })); q.position.copy(m.position); q.rotation.set(1.25, 0.3, 0); g.add(q); }
    });
    put(kit([[rough(ico(1.6, 1), 0.6, rand), '#6b6488']]), solid(), scatter(240, 12, 90, (x, y, z) => [x, y + S(-30, 26), z, turn(), S(0.4, 2.8), turn()]));
    const mod = [[cyl(2, 2, 7, 20), '#e8ecff', [0, 0, 0], [0, 0, 1.57]], [cyl(2.1, 2.1, 0.6, 20), '#ff5cc8', [2, 0, 0], [0, 0, 1.57]], [cyl(2.1, 2.1, 0.6, 20), '#5cf0ff', [-2, 0, 0], [0, 0, 1.57]], [ball(2, 18), '#c4ccf0', [3.5, 0, 0]], [ball(2, 18), '#c4ccf0', [-3.5, 0, 0]], [cyl(0.15, 0.15, 13, 6), '#9aa4d0', [0, 0, 0], [1.57, 0, 0]]];
    for (const z of [-7, 7]) for (let i = -1; i <= 1; i++) mod.push([box(3, 0.12, 4), i ? '#2f55c8' : '#3d6be8', [i * 3.15, 0, z]]);
    put(kit(mod), solid({ flatShading: false, roughness: 0.35, metalness: 0.2 }), scatter(16, 30, 60, (x, y, z) => [x, y + S(-12, 16), z, turn(), S(0.9, 1.7), S(-0.4, 0.4)]));
    // 트랙이 통과하는 빛의 고리
    const cols = ['#5cf0ff', '#ff5cc8', '#c6ff4d'].map(k => lit(k, 1.8)), geo = tor(7.4, 0.13); let k = 0;
    for (let i = 70; i < N - 60; i += 44) { if (c.kind[i].loop) continue; const m = new THREE.Mesh(geo, cols[k++ % 3]); m.position.set(...at(i, 0, 1.2)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(...c.B[i]), V(...c.U[i]), V(...c.T[i]))); g.add(m); }
  },
};
