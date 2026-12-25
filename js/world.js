// 코스별 배경과 트랙 모형. 모든 모양과 무늬는 코드로 직접 그립니다.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { DS, place, dish, rng } from './engine.js';
import { makeProps } from './props.js';
import { rich, skyMat, lavaMat, softCloud } from './shaders.js';

const PI2 = Math.PI / 2;
const C = h => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();

export const THEMES = {
  dune: { top: '#24427f', mid: '#e58a5c', low: '#ffd3a0', fog: '#eab08a', far: 380, cirrus: 0.75, sun: '#ffc68a', sunI: 4.2, dir: [-60, 30, 52], hemi: ['#ffc6a4', '#8a4630', 0.75], floor: 'walnut', rail: '#e2b468', railR: 0.2, led: '#ffd9a0', ledI: 0.5, post: '#1f6f6a', move: '#e2b468', bloom: 0.16, ground: ['#bd7a50', '#d2a273', '#8a4f36'], strata: 0.55 },
  market: { top: '#04071c', mid: '#1b1a4a', low: '#5a2f62', fog: '#1d1a42', far: 260, cirrus: 0.2, sun: '#b4c2ff', sunI: 1.9, dir: [50, 60, -30], hemi: ['#98a2f0', '#7a4a70', 1.5], floor: 'lacquer', rail: '#e8b85c', railR: 0.18, led: '#ffb45a', ledI: 2.2, post: '#c42c3a', move: '#e8b85c', bloom: 0.42, stars: 1, ground: ['#332c4a', '#443a5c', '#211b34'] },
  lava: { top: '#0b0608', mid: '#33100f', low: '#c23d12', fog: '#35110e', far: 250, sun: '#ffb68c', sunI: 2.6, dir: [40, 55, 40], hemi: ['#d98a70', '#ff3c08', 0.75], floor: 'obsidian', rail: '#c97b4a', railR: 0.25, led: '#ff6a1e', ledI: 2.6, post: '#d8d2cc', move: '#c97b4a', bloom: 0.46, ground: ['#231b1e', '#3a2c2e', '#120d0f'] },
  cloud: { top: '#1a57b8', mid: '#4f97dc', low: '#8dc0ea', fog: '#9cc6ea', far: 480, cirrus: 0.6, sun: '#ffe0b0', sunI: 3.1, dir: [50, 46, -40], hemi: ['#cfe2ff', '#b0a0c8', 0.75], floor: 'marble', rail: '#f3ae62', railR: 0.3, led: '#fff0d8', ledI: 0.5, post: '#2b4a8f', move: '#f3ae62', bloom: 0.13 },
  orbit: { top: '#010208', mid: '#050716', low: '#0c0e28', fog: '#070818', far: 460, sun: '#e6ecff', sunI: 1.9, dir: [60, 50, 20], hemi: ['#8a9cff', '#4a2a80', 0.6], floor: 'titanium', rail: '#c9d2e4', railR: 0.22, led: '#58dcff', ledI: 3, post: '#e24a9e', move: '#c9d2e4', bloom: 0.5, stars: 2.2, nebula: 1 },
};

/* ---------- 도구 ---------- */
function paint(w, h, fn, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 12; return t;
}
function kit(list) {   // 색을 입힌 조각을 하나로 합칩니다: [도형, 색, 위치, 회전, 크기]
  return mergeGeometries(list.map(([geo, col, p = [0, 0, 0], r = [0, 0, 0], s = 1]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), n = g.attributes.position.count, c = C(col), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
    return g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), Array.isArray(s) ? V(...s) : V(s, s, s)));
  }));
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n),
  ball = (r, n = 24) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), cone = (r, h, n = 16) => new THREE.ConeGeometry(r, h, n, 6),
  ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d), tor = (r, t, arc = Math.PI * 2, n = 72) => new THREE.TorusGeometry(r, t, 14, n, arc),
  lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
const bumpy = (x, y, z) => Math.sin(x * 1.7 + 1.1) * Math.sin(y * 1.9 + 2.3) * Math.sin(z * 1.6 + 0.7) + 0.5 * Math.sin(x * 3.7 + y * 2.9) * Math.sin(z * 4.1 + 1.3) + 0.25 * Math.sin(x * 8.1 + 2) * Math.sin(y * 7.3 + z * 8.7);
function rock(geo, amt, seed = 0, f = 1, sy = 0.5) {   // 매끈하게 이어진 바위 표면
  geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo = mergeVertices(geo, 1e-3);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amt * bumpy(x * f + seed, y * f * 0.8, z * f - seed); p.setXYZ(i, x * k, y * (1 + (k - 1) * sy), z * k); }
  geo.computeVertexNormals(); return geo;
}
const stone = (o = {}, r = {}) => rich(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, ...o }), { scale: 0.7, amt: 0.4, bump: 0.3, ...r });
const fine = (o = {}) => rich(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, clearcoat: 0.3, ...o }), { scale: 1.6, amt: 0.14, bump: 0.02 });
const metal = (col, r = 0.22) => new THREE.MeshStandardMaterial({ color: col, metalness: 1, roughness: r, envMapIntensity: 1.5 });
const lit = (col, i = 2.2) => new THREE.MeshStandardMaterial({ color: '#000', emissive: col, emissiveIntensity: i });

/* ---------- 바닥 재질: 색, 높이, 거칠기·금속, 발광을 한꺼번에 그립니다 ---------- */
function surface(kind, rand) {
  const S = 1024, mk = f => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = f; x.fillRect(0, 0, S, S); return x; };
  const col = mk('#000'), hgt = mk('#808080'), orm = mk('rgb(255,120,0)'), glo = mk('#000'), g = v => `rgb(${v},${v},${v})`;
  const put = (pts, c, h, r, m, e) => [[col, c], [hgt, g(h)], [orm, `rgb(255,${r},${m})`], [glo, e || '#000']].forEach(([x, f]) => { x.fillStyle = f; x.beginPath(); pts.forEach(p => x.lineTo(...p)); x.closePath(); x.fill(); });
  const bar = (x, y, w, h, ...a) => put([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...a);
  const shade = (c, k) => '#' + C(c).multiplyScalar(k).getHexString(), GOLD = ['#e6b96a', 150, 60, 255];
  const veins = (n, color, w, reach) => { for (let k = 0; k < n; k++) { let X = rand() * S, Y = rand() * S, a = rand() * 6.28; const p = [[X, Y]]; for (let i = 0; i < reach; i++) { a += (rand() - 0.5) * 0.9; X += Math.cos(a) * 26; Y += Math.sin(a) * 26; p.push([X, Y]); } col.strokeStyle = color; col.lineWidth = w * (0.4 + rand()); for (const o of [-S, 0, S]) { col.beginPath(); p.forEach(([a, b]) => col.lineTo(a, b + o)); col.stroke(); } } };
  if (kind === 'walnut') {
    for (let i = 0; i < 8; i++) for (let j = -2; j < 17; j++) { const d = i % 2 ? 64 : -64, x = i * 128, y = j * 64 + (i % 2 ? 0 : 64), k = 0.72 + rand() * 0.55; put([[x, y], [x + 128, y + d], [x + 128, y + d + 64], [x, y + 64]], '#000', 90, 90, 0); put([[x + 2, y + 2], [x + 126, y + d + 2], [x + 126, y + d + 62], [x + 2, y + 62]], shade('#7a4a2c', ((j + 16) % 16) % 3 === 0 ? k * 1.25 : k), 140, 95 + rand() * 40, 0); }
    col.lineWidth = 1; for (let k = 0; k < 2600; k++) { const i = Math.floor(rand() * 8), d = i % 2 ? 0.5 : -0.5, x = i * 128 + rand() * 70, y = rand() * S, l = 20 + rand() * 50; col.strokeStyle = rand() < 0.6 ? '#2a120840' : '#e8b07a20'; col.beginPath(); col.moveTo(x, y); col.lineTo(x + l, y + l * d); col.stroke(); }
  } else if (kind === 'lacquer') {
    bar(0, 0, S, S, '#120d16', 128, 40, 0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * 256 + 128, y = j * 256 + 128, dia = (r, ...a) => put([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], ...a); bar(i * 256, j * 256, 256, 256, (i + j) % 2 ? '#1a1220' : '#2a0d16', 128, 38, 0); dia(118, ...GOLD); dia(113, '#170f1c', 126, 36, 0); dia(66, ...GOLD); dia(62, '#6e1420', 126, 40, 0); dia(18, ...GOLD); for (const [a, b] of [[0, 0], [256, 0], [0, 256], [256, 256]]) { const X = i * 256 + a, Y = j * 256 + b; put([[X, Y - 22], [X + 22, Y], [X, Y + 22], [X - 22, Y]], ...GOLD); } }
  } else if (kind === 'obsidian') {
    bar(0, 0, S, S, '#1a0805', 60, 160, 0, '#ff5a14');
    const w = S / 6, h = S / 8; for (let j = -1; j < 9; j++) for (let i = -1; i < 7; i++) { const X = i * w + (j % 2 ? w / 2 : 0), Y = j * h, k = 0.7 + ((i + 6) % 6 * 5 + (j + 8) % 8 * 3) % 7 / 9, hex = (r, ...a) => put([...Array(6)].map((_, n) => [X + r * w * Math.sin(n * Math.PI / 3) * 0.577 * 1, Y + r * h * 0.667 * Math.cos(n * Math.PI / 3)]), ...a); hex(0.965, shade('#2b2429', k * 0.7), 110, 70, 0); hex(0.88, shade('#2b2429', k), 150, 40 + k * 30, 0); }
    veins(26, '#5a484e30', 2, 8);
  } else if (kind === 'marble') {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) bar(i * 512, j * 512, 512, 512, (i + j) % 2 ? '#e9ddd2' : '#f6f1ea', 135, 34, 0);
    for (let k = 0; k < 60; k++) { const x = rand() * S, y = rand() * S, r = 60 + rand() * 160; for (const o of [-S, 0, S]) { const q = col.createRadialGradient(x, y + o, 0, x, y + o, r); q.addColorStop(0, rand() < 0.5 ? '#b9a9a81c' : '#ffffff38'); q.addColorStop(1, '#ffffff00'); col.fillStyle = q; col.fillRect(x - r, y + o - r, r * 2, r * 2); } }
    veins(16, '#8f7f8638', 7, 34); veins(40, '#6f626a55', 1.6, 26); veins(9, '#c99a5a90', 1.8, 30);
    for (const p of [0, 512]) { bar(p - 4, 0, 8, S, ...GOLD); bar(0, p - 4, S, 8, ...GOLD); } bar(S - 4, 0, 4, S, ...GOLD);
    for (const x of [0, 512, 1024]) for (const y of [0, 512, 1024]) { const d = (r, ...a) => put([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], ...a); d(58, ...GOLD); d(50, '#27406f', 130, 36, 0); d(16, ...GOLD); }
  } else {
    bar(0, 0, S, S, '#0c0f18', 70, 120, 200);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) { const k = 0.8 + rand() * 0.35, o = i % 2 ? 64 : 0; for (const w of j === 7 && o ? [-S, 0] : [0]) { bar(i * 256 + 3, j * 128 + 3 + o + w, 250, 122, shade('#4b5468', k), 145, 135 + rand() * 40, 190); if ((i * 3 + j) % 5 === 0) bar(i * 256 + 96, j * 128 + 60 + o + w, 64, 6, '#0a2030', 100, 90, 0, '#58dcff'); for (const [a, b] of [[14, 14], [240, 14], [14, 112], [240, 112]]) bar(i * 256 + a - 3, j * 128 + b + o + w - 3, 6, 6, '#1c2130', 90, 110, 240); } }
    col.globalAlpha = 0.05; for (let k = 0; k < 1800; k++) { col.fillStyle = rand() < 0.5 ? '#fff' : '#000'; col.fillRect(rand() * S, rand() * S, 40 + rand() * 160, 1); } col.globalAlpha = 1;
  }
  const trim = kind === 'titanium' ? ['#c9d2e4', 160, 60, 255] : kind === 'obsidian' ? ['#c97b4a', 160, 70, 255] : GOLD;
  for (const x of [34, S - 46]) bar(x, 0, 12, S, ...trim);
  for (const d of [0, 1]) { const q = col.createLinearGradient(d ? S : 0, 0, d ? S - 150 : 150, 0); q.addColorStop(0, '#000000a0'); q.addColorStop(1, '#00000000'); col.fillStyle = q; col.fillRect(d ? S - 150 : 0, 0, 150, S); }
  // 높이 그림에서 법선 그림을 계산합니다.
  const H = hgt.getImageData(0, 0, S, S).data, out = hgt.createImageData(S, S), at = (x, y) => H[(((y + S) % S) * S + ((x + S) % S)) * 4];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) / 40, dy = (at(x, y - 1) - at(x, y + 1)) / 40, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4; out.data[i] = 127 + 127 * dx / l; out.data[i + 1] = 127 - 127 * dy / l; out.data[i + 2] = 127 + 127 / l; out.data[i + 3] = 255; }
  hgt.putImageData(out, 0, 0);
  const tx = (x, srgb) => { const t = new THREE.CanvasTexture(x.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 12; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }, o = tx(orm);
  return new THREE.MeshPhysicalMaterial({ map: tx(col, true), normalMap: tx(hgt), normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: o, metalnessMap: o, metalness: 1, roughness: 1, emissive: '#fff', emissiveMap: tx(glo, true), emissiveIntensity: kind === 'obsidian' ? 0.55 : 2.2, clearcoat: kind === 'titanium' ? 0.15 : 0.7, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
}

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
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), skyMat(th, sunDir)); ticks.push(t => { sky.material.uniforms.time.value = t; });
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
  strip(i => Array.from({ length: 17 }, (_, j) => { const u = c.hw[i] * (j / 8 - 1); return [u, dish(u)]; }), 0, N - 1, surface(th.floor, rand));
  const railMat = metal(th.rail, th.railR); if (c.id === 'cloud') railMat.metalness = 0.72; railMat.side = THREE.DoubleSide;
  const body = new THREE.MeshPhysicalMaterial({ color: th.floor === 'marble' ? '#e6dcd2' : '#1c1a22', roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide }), led = lit(th.led, th.ledI); led.side = THREE.DoubleSide;
  for (const d of [-1, 1]) {
    // 둥근 금속 난간과 그 아래 조명 띠
    strip(i => { const w = c.hw[i] + 0.24, y = dish(w) + 0.56; return Array.from({ length: 13 }, (_, k) => { const a = k / 12 * Math.PI * 2; return [(w + Math.cos(a) * 0.2) * d, y + Math.sin(a) * 0.17]; }); }, 0, N - 1, railMat);
    strip(i => { const w = c.hw[i], y = dish(w); return [[w, y - 0.1], [w + 0.02, y + 0.16]].map(([a, b]) => [a * d, b]); }, 0, N - 1, railMat);
    strip(i => { const w = c.hw[i], y = dish(w); return [[w + 0.02, y + 0.16], [w + 0.03, y + 0.27]].map(([a, b]) => [a * d, b]); }, 0, N - 1, led).castShadow = false;
    strip(i => { const w = c.hw[i], y = dish(w); return [[w + 0.03, y + 0.27], [w + 0.08, y + 0.46]].map(([a, b]) => [a * d, b]); }, 0, N - 1, body);
    strip(i => { const w = c.hw[i], y = dish(w); return [[w + 0.4, y + 0.5], [w + 0.46, y + 0.1], [w + 0.4, y - 0.25], [w - 0.4, -0.55], [w - 1.4, -0.85]].map(([a, b]) => [a * d, b]); }, 0, N - 1, body);
    strip(i => { const w = c.hw[i], y = dish(w); return [[w + 0.47, y + 0.02], [w + 0.45, y - 0.08]].map(([a, b]) => [a * d, b]); }, 0, N - 1, led).castShadow = false;
  }
  strip(i => [[-c.hw[i] + 1.4, -0.85], [c.hw[i] - 1.4, -0.85]], 0, N - 1, body);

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
    const X = size.x + 300, Z = size.z + 300, nx = Math.min(170, Math.round(X / 3)), nz = Math.min(230, Math.round(Z / 3));
    const geo = new THREE.PlaneGeometry(X, Z, nx, nz).rotateX(-Math.PI / 2).translate(mid.x, 0, mid.z), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const n = geo.attributes.normal, col = new Float32Array(p.count * 3), G = th.ground.map(C), k = C('#000');
    for (let i = 0; i < p.count; i++) { k.copy(G[0]).lerp(G[1], 0.5 + 0.5 * bumpy(p.getX(i) * 0.05, 1, p.getZ(i) * 0.05)).lerp(G[2], Math.max(0, Math.min(1, (0.93 - n.getY(i)) * 5))); k.toArray(col, i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, stone({ roughness: c.id === 'market' ? 0.42 : 0.95 }, { scale: 0.45, amt: 0.38, bump: c.id === 'market' ? 0.12 : 0.4 })); m.receiveShadow = true; g.add(m);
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
  /* ----- 받침 구조물 ----- */
  const SM = {
    dune: { col: rich(new THREE.MeshStandardMaterial({ color: '#7a4a2c', roughness: 0.75 }), { scale: 2, amt: 0.3, bump: 0.05 }), pier: rich(new THREE.MeshStandardMaterial({ color: '#c99468', roughness: 0.9 }), { scale: 1.2, amt: 0.3, bump: 0.15 }), n: 10 },
    market: { col: new THREE.MeshPhysicalMaterial({ color: '#8f1f28', roughness: 0.35, clearcoat: 0.6 }), pier: rich(new THREE.MeshStandardMaterial({ color: '#7d778c', roughness: 0.85 }), { scale: 1.2, amt: 0.25, bump: 0.1 }), n: 20 },
    lava: { col: new THREE.MeshStandardMaterial({ color: '#4a4246', roughness: 0.4, metalness: 0.8 }), pier: rich(new THREE.MeshStandardMaterial({ color: '#40343a', roughness: 0.7 }), { scale: 1, amt: 0.35, bump: 0.2 }), n: 6 },
    cloud: { col: new THREE.MeshPhysicalMaterial({ color: '#f1e9dc', roughness: 0.3, clearcoat: 0.6 }), pier: rich(new THREE.MeshStandardMaterial({ color: '#b7a79c', roughness: 0.85 }), { scale: 1, amt: 0.3, bump: 0.2 }), n: 24 },
    orbit: { col: metal('#8f9ab2', 0.35), pier: new THREE.MeshStandardMaterial({ color: '#2a3040', roughness: 0.4, metalness: 0.7 }), n: 8 },
  }[c.id];
  const beams = { a: [], b: [], m: [] }, blocks = [], feet = [], lampsU = [], Y = V(0, 1, 0);
  const beam = (k, p, q, r) => { const d = V(q[0] - p[0], q[1] - p[1], q[2] - p[2]), L = d.length(); if (L > 0.05) beams[k].push(new THREE.Matrix4().compose(V((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), V(r, L, r))); };
  const frameAt = (i, u, h, sc) => new THREE.Matrix4().makeBasis(V(...c.B[i]), V(...c.U[i]), V(...c.T[i])).setPosition(...at(i, u, h)).scale(V(...sc));
  const mix = (p, q, t) => p.map((v, k) => v + (q[k] - v) * t);
  // 트랙 밑: 가로 갈비대와 세로 보
  for (let i = 3; i < N - 2; i += 4) {
    if (c.kind[i] === 'gap') continue; const w = c.hw[i];
    blocks.push(frameAt(i, 0, -1.0, [w * 1.7, 0.26, 0.3])); for (const d of [-1, 1]) beam('m', at(i, d * w * 0.84, -1.0), at(i, d * (w + 0.2), -0.32), 0.07);
    const j = Math.min(N - 1, i + 4); if (c.kind[j] !== 'gap') for (const d of [-0.5, 0.5]) beam('b', at(i, d * w, -1.16), at(j, d * c.hw[j], -1.16), 0.11);
    if (i % 12 === 3 && !c.kind[i].loop) lampsU.push(at(i, 0, -1.22));
  }
  // 땅까지 내려가는 교각: 두 기둥, 가로대, 엇갈린 가새, 돌 받침. 땅이 없는 코스는 매달린 받침으로 마무리합니다.
  for (let i = 9; i < N - 3; i += 16) {
    if (c.kind[i].loop || c.kind[i] === 'gap') continue;
    const w = c.hw[i] * 0.72, top = [-1, 1].map(d => at(i, d * w, -1.05)), mid0 = at(i, 0, -1.05);
    if (!height) {
// 교각 사이를 잇는 아치 회랑과 세로 살, 아치가 만나는 곳의 장식 추
      const deep = 3.4, ok = j => j < N - 2 && c.kind[j] !== 'gap' && !c.kind[j].loop;
      const tips = [-1, 1].map(d => at(i, d * w, -1.05 - deep)); tips.forEach((p, e) => { beam('a', top[e], p, 0.2); feet.push([p[0], p[1] + 0.1, p[2], 0, 0.62]); });
      beam('b', tips[0], tips[1], 0.12); beam('m', top[0], tips[1], 0.07); beam('m', top[1], tips[0], 0.07);
      if ([...Array(17)].every((_, j) => ok(i + j))) for (const d of [-1, 1]) for (let j = 0; j < 16; j++) {
        const y = t => -1.12 - (deep - 0.35) * Math.abs(t / 8 - 1) ** 2.6, W = q => c.hw[q] * 0.72 * d; beam('a', at(i + j, W(i + j), y(j)), at(i + j + 1, W(i + j + 1), y(j + 1)), 0.16);
        if (j && j % 2 === 0) { if (y(j) < -1.35) beam('m', at(i + j, W(i + j), -1.05), at(i + j, W(i + j), y(j)), 0.06); }
        if (c.id === 'orbit' && j % 4 === 0) beam('m', at(i + j, W(i + j), -1.05), at(i + j + 2, W(i + j + 2), y(j + 2)), 0.05);
      }
      continue;
    }
    const foot = [-1, 1].map((d, e) => { const p = at(i, d * (w + 0.7), 0); return [p[0], height(p[0], p[2]), p[2]]; }), H = Math.min(top[0][1] - foot[0][1], top[1][1] - foot[1][1]);
    if (H < 0.8 || near.some(q => q[1] < mid0[1] - 4 && (q[0] - mid0[0]) ** 2 + (q[2] - mid0[2]) ** 2 < 90)) continue;
    top.forEach((p, e) => { beam('a', p, [foot[e][0], foot[e][1] - 0.6, foot[e][2]], 0.3); feet.push([foot[e][0], foot[e][1] - 0.3, foot[e][2], Math.atan2(c.T[i][0], c.T[i][2]), 1]); });
    const n = Math.max(1, Math.round(H / 3.2)); for (let e = 0; e < n; e++) { const t0 = e / n + 0.06, t1 = (e + 1) / n - 0.02; beam('m', mix(top[0], foot[0], t0), mix(top[1], foot[1], t1), 0.09); beam('m', mix(top[1], foot[1], t0), mix(top[0], foot[0], t1), 0.09); beam('b', mix(top[0], foot[0], t0), mix(top[1], foot[1], t0), 0.15); }
    // 기둥 머리의 버팀대: 트랙을 앞뒤로 받쳐 아치처럼 보입니다
    for (const s of [-1, 1]) { const j = i + s * 5; if (j < 1 || j >= N || c.kind[j] === 'gap' || c.kind[j].loop) continue; top.forEach((p, e) => { const a = mix(p, foot[e], Math.min(0.6, 2.4 / H)), b = at(j, (e ? 1 : -1) * w, -1.05), m = mix(a, b, 0.5); m[1] -= 0.12; beam('b', a, m, 0.14); beam('b', m, b, 0.14); }); }
  }
  const field = (geo, mat, list) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); };
  const unit = new THREE.CylinderGeometry(1, 1, 1, SM.n, 1);
  field(unit, SM.col, beams.a); field(unit, SM.col, beams.b); field(new THREE.CylinderGeometry(1, 1, 1, 10), railMat, beams.m); field(box(1, 1, 1), SM.col, blocks);
  if (height) { put(kit([[box(1.7, 0.5, 1.7), '#fff', [0, 0.1, 0]], [box(1.3, 0.45, 1.3), '#fff', [0, 0.55, 0]], [box(0.95, 0.4, 0.95), '#fff', [0, 0.95, 0]]]).deleteAttribute('color'), SM.pier, feet); put(kit([[tor(0.4, 0.07).rotateX(PI2), '#fff', [0, 1.22, 0]]]).deleteAttribute('color'), railMat, feet); }
  else { put(kit([[lathe([[0, -1.3], [0.12, -1.1], [0.42, -0.6], [0.62, -0.1], [0.5, 0.2], [0.24, 0.35]]), '#fff']]).deleteAttribute('color'), c.id === 'cloud' ? railMat : SM.pier, feet); put(c.id === 'cloud' ? ball(0.28) : cyl(0.34, 0.2, 0.25), c.id === 'cloud' ? railMat : led, feet.map(([x, y, z]) => [x, y - (c.id === 'cloud' ? 1.45 : 1.2), z]), { cast: false }); }
  put(ball(0.16, 14), lit(th.led, Math.max(1.2, th.ledI)), lampsU, { cast: false });
  DECOR[c.id]({ g, c, th, put, scatter, S, turn, rand, height, at, N, near, mid, size, bb, ticks });

  /* ----- 장애물 ----- */
  const base = s => { const i = Math.min(N - 1, Math.round(s / DS)); return new THREE.Matrix4().makeBasis(V(...c.B[i]), V(...c.U[i]), V(...c.T[i])); };
  const spot = (o, s, u, h) => { const p = place(c, s, u, h, []); o.position.set(...p); o.quaternion.setFromRotationMatrix(base(s)); g.add(o); o.traverse(m => { m.castShadow = m.receiveShadow = true; }); return o; };
  const mesh = (geo, mat) => new THREE.Mesh(geo, mat);
  const lacq = col => new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 });
  const mPost = lacq(th.post), mMove = metal(th.move, c.id === 'cloud' ? 0.3 : 0.2), mGlow = lit(th.led, Math.max(1.4, th.ledI)), white = new THREE.MeshPhysicalMaterial({ color: '#f4ece0', roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.05 }), dark = new THREE.MeshStandardMaterial({ color: '#24222b', roughness: 0.3, metalness: 0.8 });
  if (c.id === 'cloud') mMove.metalness = 0.72;
  const K = makeProps(c.id, {
    metal: mMove, glow: mGlow, dark,
    accent: mPost, wood: c.id === 'market' || c.id === 'dune' ? rich(new THREE.MeshPhysicalMaterial({ color: c.id === 'dune' ? '#7d4a2b' : '#5a2a22', roughness: 0.5, clearcoat: 0.4 }), { scale: 2.5, amt: 0.3, bump: 0.03 }) : dark,
    stone: c.id === 'cloud' ? white : c.id === 'orbit' ? metal('#aab4c8', 0.3) : rich(new THREE.MeshStandardMaterial({ color: { dune: '#d8ab7c', market: '#b9b2c4', lava: '#4a3c42' }[c.id], roughness: 0.7 }), { scale: 2.5, amt: 0.25, bump: 0.05 }),
  });
  const memo = {}, once = (k, f) => (memo[k] ??= f())();
  for (const o of c.posts) spot(o.type === 'pin' ? K.pin() : o.type === 'hub' ? K.hub() : K.bumper(), o.s, o.u, 0);
  for (const o of c.discs) {
    // 가운데가 낮은 바닥에 맞춰 원판도 살짝 오목하게 휘어 있습니다.
    const q = new THREE.Group(), r = once('disc', () => K.disc(o.r)); r.traverse(m => { if (m.geometry && !m.geometry.userData.bent) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (p.getX(i) ** 2 + p.getZ(i) ** 2) * 0.02 + 0.05); m.geometry.userData.bent = 1; m.geometry.computeVertexNormals(); } });
    q.add(r); spot(q, o.s, o.u, 0); ticks.push(t => { r.rotation.y = o.w * t; });
  }
  for (const o of c.bars) {
    const q = new THREE.Group(), r = once('b' + o.len, () => K.blades(o.len)); r.position.y = 0.42; q.add(r, K.hub());
    spot(q, o.s, o.u, 0); ticks.push(t => { r.rotation.y = o.w * t; });
  }
  for (const o of c.gates) {
    const q = once('g' + o.half, () => K.gate(o.half)), h = new THREE.Group(); h.add(q); spot(h, o.s, 0, 0);
    ticks.push(t => { const u = Math.sin(o.w * t + o.ph) * o.amp; q.position.set(u, dish(u), 0); });
  }
  for (const o of c.hams) {
    const w = c.hw[Math.round(o.s / DS)] + 1.1, H = 6.4, q = once('f' + w.toFixed(1), () => K.frame(w, H)), arm = new THREE.Group(), head = K.head();
    for (const x of [-0.09, 0.09]) { const rod = mesh(cyl(0.045, 0.045, H - 2, 8), mMove); rod.position.set(x, -(H - 2) / 2, 0); arm.add(rod); }
    head.position.y = -(H - 1); arm.add(head); arm.position.y = H; q.add(arm);
    spot(q, o.s, 0, 0); ticks.push(t => { const u = Math.sin(o.w * t + o.ph) * o.amp; arm.rotation.z = Math.asin(Math.min(0.95, Math.abs(u) / (H - 1))) * Math.sign(u); });
  }
  for (const o of c.isles) {
    const u2 = o.u2 ?? o.u, L = Math.hypot(o.s2 - o.s1, u2 - o.u), n = Math.max(1, Math.round(L / 0.8)), yaw = Math.atan2(u2 - o.u, o.s2 - o.s1);
    for (let e = 0; e <= n; e++) {
      const at1 = t => [o.s1 + (o.s2 - o.s1) * t, o.u + (u2 - o.u) * t], add = (part, [s, u]) => { const h = new THREE.Group(), q = part(); q.rotation.y = yaw; h.add(q); spot(h, s, u, 0); return q; };
      if (e % 2 === 0 || e === n) add(K.post, at1(e / n));
      if (e < n) add(K.rail, at1((e + 0.5) / n)).scale.z = L / n / 0.8;
    }
  }
  const arrows = (col, back) => paint(256, 256, x => { x.clearRect(0, 0, 256, 256); x.strokeStyle = col; x.lineWidth = 34; x.lineJoin = 'round'; for (const y of [40, 168]) { x.beginPath(); x.moveTo(40, y + (back ? 60 : 0)); x.lineTo(128, y + (back ? 0 : 60)); x.lineTo(216, y + (back ? 60 : 0)); x.stroke(); } });
  const patch = (s1, s2, u1, u2, col, back) => {
    const map = arrows(col, !back), mat = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = strip(i => { const w = c.hw[i] - 0.1, a = Math.max(-w, u1), b = Math.min(w, u2); return Array.from({ length: 9 }, (_, j) => { const u = a + (b - a) * j / 8; return [u, dish(u) + 0.03]; }); }, Math.round(s1 / DS), Math.round(s2 / DS), mat, 0.25, false);
    m.castShadow = false; return [map, mat];
  };
  for (const o of c.pads) { const [map] = patch(o.s1, o.s2, o.u1, o.u2, th.led, false); ticks.push(t => { map.offset.y = -t * 1.6; }); }
  for (const o of c.winds) {
    const [map, mat] = patch(o.s1, o.s2, -9, 9, '#ffffff', true), q = new THREE.Group(), fans = [];
    for (const d of [-1, 1]) { const f = new THREE.Group(); for (let k = 0; k < 5; k++) { const b = mesh(box(0.55, 1.5, 0.08), white); b.geometry.translate(0, 0.85, 0); b.rotation.set(0, 0, k * 1.2566); f.add(b); } const r = mesh(tor(1.75, 0.18), mPost), h = mesh(ball(0.3), mPost); f.position.set(d * 2.3, 4.6, 0); r.position.copy(f.position); h.position.copy(f.position); q.add(f, r, h); fans.push(f); }
    for (const d of [-1, 1]) { const l = mesh(cyl(0.2, 0.26, 5.4, 10), mPost); l.position.set(d * 5.2, 2.4, 0); q.add(l); }
    const b = mesh(cyl(0.18, 0.18, 10.6, 10).rotateZ(Math.PI / 2), mPost); b.position.y = 2.75; q.add(b);
    spot(q, o.s2 + 1, 0, 0);
    ticks.push(t => { const on = t % (o.on + o.off) < o.on; mat.opacity = on ? 0.75 : 0.12; map.offset.y = t * 1.8; fans.forEach(f => { f.rotation.z += on ? 0.5 : 0.04; }); });
  }

  /* ----- 출발문, 결승문 ----- */
  const label = (text, bg, fg) => paint(1024, 192, x => { x.fillStyle = bg; x.fillRect(0, 0, 1024, 192); x.fillStyle = fg; x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(22, 22, 980, 148); x.font = '700 104px "Gowun Batang","Noto Serif KR",Batang,serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 104); });
  const arch = (s, text, bg, fg) => {
    const q = new THREE.Group(), w = c.hw[Math.round(s / DS)] + 1;
    const col = lathe([[0.85, -1], [0.85, 0.3], [0.7, 0.5], [0.5, 0.7], [0.42, 3.4], [0.4, 6.6], [0.6, 6.9], [0.75, 7.2], [0.75, 7.4], [0, 7.4]], 40);
    for (const d of [-1, 1]) { const l = mesh(col, white), k = mesh(ball(0.55, 36), mMove); l.position.set(d * w, 0, 0); k.position.set(d * w, 7.95, 0); q.add(l, k); for (const [y, r] of [[0.62, 0.62], [6.75, 0.52], [3.4, 0.45]]) { const t = mesh(tor(r, 0.07).rotateX(Math.PI / 2), mMove); t.position.set(d * w, y, 0); q.add(t); } }
    for (const y of [4.95, 7.05]) { const t = mesh(cyl(0.09, 0.09, w * 2 - 0.6).rotateZ(Math.PI / 2), mMove); t.position.y = y; q.add(t); }
    const m = new THREE.MeshStandardMaterial({ map: label(text, bg, fg), roughness: 0.5, emissive: '#fff', emissiveMap: label(text, bg, fg), emissiveIntensity: 0.5 });
    const b = mesh(box(w * 2 - 0.6, 2, 0.4), [mPost, mPost, mPost, mPost, m, m]); b.position.y = 6; q.add(b); return spot(q, s, 0, 0);
  };
  arch(22, '출 발', '#14111a', '#eccb8c'); arch(c.finish, '도 착', '#5d0f1c', '#f6dca6');
  const chk = paint(256, 64, x => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#15131c'; x.fillRect(i * 16, j * 16, 16, 16); } });
  const fi = Math.round(c.finish / DS), cm = strip(i => Array.from({ length: 9 }, (_, j) => { const u = c.hw[i] * (j / 4 - 1); return [u, dish(u) + 0.02]; }), fi, fi + 4, new THREE.MeshStandardMaterial({ map: chk, roughness: 0.4, side: THREE.DoubleSide }), 0.5, false); cm.castShadow = false;
  const bar = mesh(box(c.hw[40] * 2, 0.7, 0.2), mMove), pivot = new THREE.Group(); bar.position.y = 0.6; pivot.add(bar); spot(pivot, 20, 0, 0);
  ticks.push((t, open) => { bar.position.y += ((open ? -1.6 : 0.6) - bar.position.y) * 0.2; });
  const end = mesh(box(c.hw[N - 1] * 2 + 1, 1.6, 0.5), mMove); spot(end, c.length - 1, 0, 0.5);

  return { group: g, mats: { white, gold: mMove, dark, glow: mGlow }, sky, theme: th, sunDir, height, tick: (t, open) => ticks.forEach(f => f(t, open)), dispose() { g.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => { for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) m[k]?.dispose(); m.dispose(); }); }); } };
}

/* ---------- 배경 소품 ---------- */
// 구름 덩어리 하나를 여러 조각으로: [x,y,z,크기,회전,밝기]
const puffs = (list, n, S) => list.flatMap(([x, y, z, k]) => Array.from({ length: n }, () => { const a = S(0, 6.28), r = Math.sqrt(S(0, 1)) * k, h = S(-0.18, 0.42) * k * (1 - r / k * 0.7); return [x + Math.cos(a) * r * 1.5, y + h, z + Math.sin(a) * r, k * S(0.45, 0.8), S(0, 6.28), 0.45 + h / k * 1.1]; }));
// 처마 끝이 들린 기와지붕
function roof(w, d, h, lift = 0.55) {
  const pos = [], idx = [], U = 28, T = 8; let base = 0;
  for (let f = 0; f < 4; f++) {
    const long = f % 2 === 0, W = (long ? w : d) / 2, D = (long ? d : w) / 2, ridge = long ? Math.max(0, W - D) : 0, reach = long ? 0 : Math.max(0, D - W);
    for (let j = 0; j <= T; j++) for (let i = 0; i <= U; i++) {
      const v = j / T, u = i / U * 2 - 1, half = W * (1 - v) + ridge * v, x = u * half, z = D * (1 - v) + reach * v, y = h * Math.pow(v, 1.45) + lift * Math.pow(Math.abs(u), 3) * (1 - v) ** 2 + (i % 2 ? 0.07 : 0) * (1 - v * 0.4), a = f * Math.PI / 2;
      pos.push(x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a));
    }
    for (let j = 0; j < T; j++) for (let i = 0; i < U; i++) { const a = base + j * (U + 1) + i, b = a + U + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    base += (U + 1) * (T + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const DECOR = {
  dune({ put, scatter, S, turn, g, ticks, th }) {
    const rib = (r, h) => { const q = new THREE.CapsuleGeometry(r, h, 10, 48), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.1 * Math.cos(a * 12); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } q.computeVertexNormals(); return q; }, G = '#5b7f4c';
    const elbow = (d, y) => [new THREE.TorusGeometry(0.62, 0.27, 12, 14, Math.PI / 2), G, [d * 0.55, y + 0.62, 0], [0, 0, d > 0 ? -Math.PI / 2 : Math.PI]];
    put(kit([[rib(0.5, 4), G, [0, 2.3, 0]], [rib(0.3, 1.3), G, [1.17, 3.3, 0]], elbow(1, 1.9), [rib(0.27, 0.9), G, [-1.17, 3.7, 0]], elbow(-1, 2.6), ...[0, 1, 2, 3, 4].map(i => [ball(0.13, 10), '#f2a6b8', [Math.cos(i * 1.25) * 0.27, 4.72, Math.sin(i * 1.25) * 0.27]])]), stone({ roughness: 0.7 }, { scale: 3, amt: 0.18, bump: 0.02 }), scatter(80, 9, 60, (x, y, z) => [x, y - 0.3, z, turn(), S(0.7, 1.5)]));
    // 층층이 깎인 암석 기둥
    const mesa = k => { const pts = [[0, 26], [5.2, 26], [6, 25.3], [6.1, 21], [6.9, 20.4], [6.8, 15.5], [7.9, 14.6], [7.8, 9], [9.4, 7.6], [10.6, 4], [13.5, 0.8], [17, -3]], fine = []; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 5; j++) fine.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * j / 5, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * j / 5]); fine.push(pts[pts.length - 1]); return kit([[rock(lathe(fine.reverse(), 72), 0.15, k * 5, 0.32, 0.12), '#bb7350']]); };
    for (let k = 0; k < 3; k++) put(mesa(k), stone({}, { scale: 0.35, amt: 0.4, bump: 0.7, strata: th.strata }), scatter(12, 40, 125, (x, y, z) => [x, y - 3, z, turn(), [S(0.7, 1.7), S(0.7, 1.7), S(0.7, 1.7)]]));
    for (let k = 0; k < 2; k++) put(kit([[rock(ico(1, 5), 0.3, k * 7, 1.5), '#a9694a']]), stone({}, { scale: 0.8, bump: 0.35, strata: 1.1 }), scatter(80, 8, 60, (x, y, z) => [x, y, z, turn(), [S(0.5, 2.8), S(0.4, 1.7), S(0.5, 2.4)]]));
    const blades = []; for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.35 + (i % 4) * 0.12; blades.push([new THREE.ConeGeometry(0.035, 1 + (i % 3) * 0.3, 4), i % 2 ? '#d9b878' : '#b8935a', [Math.cos(a) * r * 0.6, 0.45, Math.sin(a) * r * 0.6], [Math.sin(a) * r, 0, -Math.cos(a) * r]]); }
    put(kit(blades), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), scatter(320, 7, 45, (x, y, z) => [x, y, z, turn(), S(0.7, 1.5)]), { cast: false });
    const gore = []; for (let i = 0; i < 16; i++) { const q = new THREE.SphereGeometry(4, 8, 28, i * Math.PI / 8, Math.PI / 8), p = q.attributes.position; for (let j = 0; j < p.count; j++) { const y = p.getY(j), k = y < 0 ? 1 - 0.42 * (y / 4) ** 2 : 1; p.setXYZ(j, p.getX(j) * k, y * (y < 0 ? 1.35 : 1), p.getZ(j) * k); } q.computeVertexNormals(); gore.push([q, ['#f4e6cc', '#8f1f2c', '#e0ad5c', '#8f1f2c'][i % 4], [0, 10, 0]]); }
    const bs = scatter(9, 32, 75, (x, y, z) => [x, y + S(24, 46), z, turn(), S(1, 1.6)]);
    const bm = put(kit([...gore, [tor(1.5, 0.08), '#e0ad5c', [0, 5, 0], [1.57, 0, 0]], [lathe([[0.55, 1], [0.75, 1.1], [0.85, 2], [0.9, 2.05]]), '#6b4128'], ...[0, 1, 2, 3].map(i => [cyl(0.025, 0.025, 3.1, 5), '#d8c8a8', [Math.cos(i * 1.57) * 1.12, 3.5, Math.sin(i * 1.57) * 1.12], [Math.sin(i * 1.57) * 0.2, 0, -Math.cos(i * 1.57) * 0.2]])]), fine({ roughness: 0.5, side: THREE.DoubleSide }), bs);
    ticks.push(t => { bs.forEach((b, i) => bm.setMatrixAt(i, M.compose(V(b[0], b[1] + Math.sin(t * 0.4 + i) * 1.4, b[2]), Q.setFromEuler(E.set(0, b[3] + t * 0.03, 0)), V(b[4], b[4], b[4])))); bm.instanceMatrix.needsUpdate = true; });
    g.add(softCloud(puffs(scatter(26, 45, 130, (x, y, z) => [x, y + S(0, 5), z, S(9, 18)]), 5, S), '#ffd6ac', '#e09a70', th.fog, th.far, 0.28));
  },
  market({ put, scatter, S, turn, c, at, N, g, near, ticks, th }) {
    const wood = '#5a2e26', dark = '#2c1a20', kinds = [['#8f1f30', '#e9d9b8'], ['#1f5a5c', '#e9d9b8'], ['#33305e', '#d9a654']];
    const wm = fine({ roughness: 0.55 });
    for (const [a, b] of kinds) {
      const p = [[box(4.4, 0.9, 1.7), wood, [0, 0.5, 0.6]], [box(4.7, 0.1, 2), '#a8703c', [0, 1.02, 0.6]], [box(4.4, 2.6, 0.1), dark, [0, 1.7, -1.3]], [box(4.5, 0.05, 0.05), '#d9a654', [0, 0.9, 1.47]]];
      for (const x of [-2.15, 2.15]) for (const z of [-1.25, 1.45]) p.push([cyl(0.08, 0.1, 3.4, 12), wood, [x, 1.65, z]]);
      for (let i = 0; i < 9; i++) { const X = -2.2 + i * 0.55, k = i % 2 ? a : b; p.push([box(0.55, 0.05, 1.9), k, [X, 3.62, -0.55], [0.13, 0, 0]], [box(0.55, 0.05, 1.7), k, [X, 3.22, 1.13], [0.36, 0, 0]], [cyl(0.275, 0.275, 0.04, 20), k, [X, 2.93, 1.93], [Math.PI / 2, 0, 0]]); }
      for (let i = 0; i < 26; i++) p.push([ball(0.15, 12), ['#d8622a', '#d9a02a', '#a81f30', '#7a9a3a'][Math.floor(i / 7)], [-1.95 + Math.floor(i / 7) * 1.15 + (i % 3) * 0.29, 1.16 + (i % 7 > 4 ? 0.2 : 0), 0.35 + (i % 7 % 3) * 0.28]]);
      const spots = scatter(20, 10, 30, (x, y, z) => [x, y, z, turn(), S(1.1, 1.4)]); put(kit(p), wm, spots); put(kit([[ball(0.2, 16), '#fff', [-1.3, 2.5, 1.2], [0, 0, 0], [1, 1.25, 1]], [ball(0.2, 16), '#fff', [1.3, 2.5, 1.2], [0, 0, 0], [1, 1.25, 1]]]).deleteAttribute('color'), lit('#ffb45a', 2.4), spots, { cast: false });
    }
    const house = [[box(6.4, 0.7, 5.2), '#6a6478', [0, 0.2, 0]], [box(5.2, 2.7, 4), '#c9b79c', [0, 1.9, 0]], [box(5.9, 0.28, 4.7), wood, [0, 3.35, 0]], [roof(8, 6.8, 2.3), '#2b3648', [0, 3.35, 0]], [roof(7.7, 6.5, 0.05, 0.5), wood, [0, 3.28, 0]], [cyl(0.17, 0.17, 1.7, 12), '#3a475c', [0, 5.68, 0], [0, 0, 1.57]]];
    for (const x of [-2.6, -0.9, 0.9, 2.6]) for (const z of [-2, 2]) house.push([cyl(0.14, 0.14, 2.9, 12), wood, [x, 1.9, z]]);
    const pane = [], sash = [[1.75, 2.03, 0], [-1.75, 2.03, 0], [0, 2.03, 0], [1.75, -2.03, 0], [-1.75, -2.03, 0], [2.63, 0, 1.57], [-2.63, 0, 1.57]];
    for (const [x, z, r] of sash) { pane.push([box(1.25, 1.7, 0.04), '#fff', [x, 1.75, z], [0, r, 0]]); for (let i = -2; i <= 2; i++) { const o = i * 0.25, X = r ? x + Math.sign(x) * 0.04 : x + o, Z = r ? z + o : z + Math.sign(z) * 0.04; house.push([box(0.05, 1.7, 0.05), wood, [X, 1.75, Z]]); if (i % 2 === 0) house.push([r ? box(0.05, 0.05, 1.25) : box(1.25, 0.05, 0.05), wood, [r ? X : x, 1.75 + i * 0.35, r ? z : Z]]); } }
    const hs = scatter(62, 21, 85, (x, y, z) => [x, y - 0.2, z, Math.round(turn() / 1.57) * 1.57 + S(-0.2, 0.2), S(1.1, 1.9)]);
    put(kit(house), wm, hs); put(kit(pane).deleteAttribute('color'), lit('#ffb866', 1.5), hs, { cast: false });
    // 한지 등: 살이 있는 몸통과 금속 마개
    const body = lathe([...Array(25)].map((_, i) => { const v = i / 24, y = (v - 0.5) * 1.1; return [0.22 + 0.25 * Math.sin(v * Math.PI) + (i % 3 === 1 ? 0.018 : 0), y]; }), 24), caps = kit([[cyl(0.2, 0.24, 0.12), '#fff', [0, 0.6, 0]], [cyl(0.24, 0.2, 0.12), '#fff', [0, -0.6, 0]], [cyl(0.012, 0.012, 0.6, 5), '#fff', [0, -0.95, 0]], [cyl(0.05, 0.02, 0.3, 8), '#fff', [0, -1.15, 0]]]).deleteAttribute('color');
    const poles = [], lamps = [[], [], []];
    for (let i = 8, k = 0; i < N - 8; i += 18, k++) {
      if (c.kind[i].loop) continue;
      for (const d of [-1, 1]) { const p = at(i, d * (c.hw[i] + 1.3), 0); poles.push([p[0], p[1] + 1.9, p[2]]); lamps[k % 3].push([p[0], p[1] + 4.4, p[2], 0, 0.85]); }
      if (k % 3 === 0) for (let j = 1; j < 10; j++) { const p = at(i, (j / 5 - 1) * (c.hw[i] + 1), 0); lamps[j % 3].push([p[0], at(i, 0, 0)[1] + 11 - Math.sin(j / 10 * Math.PI) * 1.1, p[2], 0, 0.6]); }
    }
    put(cyl(0.05, 0.09, 4, 12), metal('#8a6a3a', 0.4), poles);
    ['#ff4a24', '#ff9a3a', '#ffc46a'].forEach((k, i) => { lamps[i].push(...scatter(50, 11, 70, (x, y, z) => [x, y + S(9, 34), z, 0, S(0.8, 1.7)])); put(body, lit(k, 1.25), lamps[i], { cast: false }); put(caps, metal('#c99a4a', 0.35), lamps[i], { cast: false }); });
    const e = near[near.length - 1], moon = new THREE.Mesh(ball(30, 64), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;float h(vec3 q){return sin(q.x*7.+sin(q.y*5.)*2.)*sin(q.y*6.+q.z*4.)*sin(q.z*7.+1.);}void main(){float n=h(p)+.5*h(p*2.3)+.25*h(p*5.);gl_FragColor=vec4(mix(vec3(1.5,1.32,1.),vec3(.85,.76,.66),smoothstep(-.1,.7,n)),1.);\n#include <colorspace_fragment>\n}` })); moon.position.set(e[0] + 170, e[1] + 170, e[2] + 420); g.add(moon);
    g.add(softCloud(puffs(scatter(36, 24, 110, (x, y, z) => [x, y + 1, z, S(8, 15)]), 5, S), '#8a78c0', '#3a3068', th.fog, th.far, 0.22));
  },
  lava({ put, scatter, S, turn, g, mid, size, near, ticks, th }) {
    const a = near[0], b = near[near.length - 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L, sl = (b[1] - a[1]) / L;
    const geo = new THREE.PlaneGeometry(size.x + 420, size.z + 420, 50, 80).rotateX(-Math.PI / 2).translate(mid.x, 0, mid.z), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, a[1] + ((p.getX(i) - a[0]) * dx + (p.getZ(i) - a[2]) * dz) * sl - 19);
    const lm = lavaMat(th.fog, th.far); g.add(new THREE.Mesh(geo, lm)); ticks.push(t => { lm.uniforms.time.value = t; });
    // 주상절리: 육각 돌기둥 무리
    const hexes = []; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = i * 1.75 + (j % 2 ? 0.87 : 0), z = j * 1.52, r = Math.hypot(x, z); if (r > 5.4) continue; const h = 13 - r * 1.9 + Math.sin(i * 7.3 + j * 3.1) * 2; hexes.push([new THREE.CylinderGeometry(0.93, 0.98, h, 6), Math.abs(i * 3 + j) % 3 ? '#3a3033' : '#4a3d3f', [x, h / 2 - 2, z]], [new THREE.CylinderGeometry(0.8, 0.93, 0.16, 6), '#5d4c4c', [x, h - 1.92, z]]); }
    put(kit(hexes), stone({ roughness: 0.6 }, { scale: 0.7, amt: 0.4, bump: 0.25, rim: '.10,.02,.0' }), scatter(64, 15, 80, (x, y, z) => [x, y - 2, z, turn(), [S(0.8, 1.5), S(0.7, 2.3), S(0.8, 1.5)]]));
    for (let k = 0; k < 2; k++) put(kit([[rock(ico(1, 5), 0.36, 3 + k * 6, 1.6), '#40343a']]), stone({ roughness: 0.55 }, { bump: 0.4, rim: '.12,.025,.0' }), scatter(90, 8, 60, (x, y, z) => [x, y, z, turn(), S(0.6, 3)]));
    const prism = (r, h) => new THREE.CylinderGeometry(r, r * 0.9, h, 6, 1).toNonIndexed(), tip = (r, h) => new THREE.ConeGeometry(r, h, 6).toNonIndexed(), cr = [];
    for (const [x, z, h, r, rx, rz] of [[0, 0, 2.6, 0.42, 0, 0.05], [0.6, 0.2, 1.7, 0.3, 0.1, -0.45], [-0.5, 0.35, 1.4, 0.26, 0.3, 0.5], [0.1, -0.5, 1.2, 0.24, -0.5, 0], [-0.4, -0.35, 0.9, 0.2, -0.4, 0.5]]) { const m = mergeGeometries([prism(r, h).translate(0, h / 2, 0), tip(r, r * 1.7).translate(0, h + r * 0.85, 0)]); m.computeVertexNormals(); cr.push([m, '#fff', [x, 0, z], [rx, 0, rz]]); }
    put(kit(cr).deleteAttribute('color'), new THREE.MeshPhysicalMaterial({ color: '#ffb27a', emissive: '#d8400c', emissiveIntensity: 0.7, roughness: 0.08, clearcoat: 1, metalness: 0.1 }), scatter(50, 8.5, 28, (x, y, z) => [x, y - 0.2, z, turn(), S(0.8, 1.7)]));
    const n = 500, pos = new Float32Array(n * 3), src = scatter(n, 6, 40, (x, y, z) => [x, y, z, S(0, 30), S(1.5, 4)]), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = paint(64, 64, x => { const q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.3, '#ffb060'); q.addColorStop(1, '#00000000'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); });
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: dot, color: '#ffb060', size: 0.42, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false; g.add(pts);
    ticks.push(k => { src.forEach((s, i) => { const h = (s[3] + k * s[4]) % 30; pos[i * 3] = s[0] + Math.sin(k + i) * 0.8; pos[i * 3 + 1] = s[1] - 6 + h; pos[i * 3 + 2] = s[2] + Math.cos(k * 0.8 + i) * 0.8; }); pg.attributes.position.needsUpdate = true; });
    g.add(softCloud(puffs(scatter(34, 30, 120, (x, y, z) => [x, y + S(4, 34), z, S(9, 20)]), 6, S), '#4a2420', '#8a2c10', th.fog, th.far, 0.4));
  },
  cloud({ put, scatter, S, turn, g, near, ticks, th }) {
    const clear = ([x, y, z, k]) => near.every(p => Math.hypot(p[0] - x, p[2] - z) > 9 + k * 2 || y + k < p[1] - 6);
    g.add(softCloud([...puffs(scatter(60, 26, 120, (x, y, z) => [x, y + S(-34, 16), z, S(6, 13)]).filter(clear), 9, S), ...puffs(scatter(80, 0, 150, (x, y, z) => [x, y - S(32, 48), z, S(16, 28)]).filter(clear), 4, S)], '#fff6ea', '#7f9fd4', th.fog, th.far, 0.9));
    const isle = scatter(38, 21, 70, (x, y, z) => [x, y + S(-14, 0), z, turn(), S(0.8, 1.8)]), half = Math.ceil(isle.length / 2);
    const crown = (x, y, z, s) => [[rock(cyl(0.16 * s, 0.34 * s, 3 * s, 16), 0.12, x), '#6a4a3e', [x, y + 1.3 * s, z]], ...[...Array(13)].map((_, i) => { const a = i * 2.4, r = i ? 0.55 + (i % 4) * 0.27 : 0; return [rock(ico(0.72 * s, 4), 0.2, i * 3 + x, 3.4), ['#e79ab2', '#f2b6c6', '#d97f9d', '#f8cdd6'][i % 4], [x + Math.cos(a) * r * s, y + (3.2 + Math.sin(i * 1.7) * 0.45 + (i ? 0 : 0.6)) * s, z + Math.sin(a) * r * s]]; })];
    const under = k => [[rock(lathe([[0, -11], [0.7, -9.6], [1.5, -7.4], [2.9, -5], [4, -2.6], [4.9, -0.8], [5.3, 0.1], [5, 0.5], [3.4, 0.72], [0, 0.85]].flatMap((p, i, A) => A[i + 1] ? [0, 1, 2].map(t => [p[0] + (A[i + 1][0] - p[0]) * t / 3, p[1] + (A[i + 1][1] - p[1]) * t / 3]) : [p]), 64), 0.13, k, 0.7, 0.3), '#b7a79c'], [rock(lathe([[5.32, 0.12], [5.2, 0.55], [4.4, 0.85], [2, 1.02], [0, 1.06]], 64), 0.1, k, 0.7, 0.2), '#7f9a58']];
    const ivory = '#f1e9dc', gold = '#d9a860', temple = [[cyl(2.5, 2.7, 0.22, 48), ivory, [0, 1.1, 0]], [cyl(2.2, 2.4, 0.22, 48), ivory, [0, 1.3, 0]], [cyl(2.2, 2.2, 0.3, 48), ivory, [0, 4.35, 0]], [tor(2.2, 0.07), gold, [0, 4.55, 0], [1.57, 0, 0]], [new THREE.SphereGeometry(1.95, 48, 20, 0, 6.3, 0, 1.57), gold, [0, 4.5, 0]], [ball(0.18, 16), gold, [0, 6.6, 0]]]; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; temple.push([lathe([[0.24, 0], [0.24, 0.1], [0.17, 0.18], [0.15, 1.5], [0.14, 2.6], [0.22, 2.75], [0.24, 2.85]], 18), ivory, [Math.cos(a) * 1.85, 1.38, Math.sin(a) * 1.85]]); }
    put(kit([...under(2), ...crown(-1.6, 0.9, 0.6, 1.2), ...crown(1.9, 0.9, -1.3, 0.9), ...crown(1.3, 0.9, 2.2, 0.6)]), stone({ roughness: 0.75 }, { scale: 1.3, amt: 0.3, bump: 0.12 }), isle.slice(0, half));
    put(kit([...under(9), ...temple, ...crown(3.4, 0.7, 1.4, 0.6), ...crown(-3.3, 0.7, -1.4, 0.65)]), stone({ roughness: 0.5 }, { scale: 1.3, amt: 0.2, bump: 0.08 }), isle.slice(half));
    // 떠다니는 꽃잎
    const n = 260, src = scatter(n, 2, 26, (x, y, z) => [x, y, z, S(0, 20), S(0.6, 1.5)]), pm = put(new THREE.PlaneGeometry(0.2, 0.14), new THREE.MeshStandardMaterial({ color: '#f6b6c8', side: THREE.DoubleSide, roughness: 0.6 }), src, { cast: false });
    ticks.push(t => { src.forEach((s, i) => { const h = (s[3] + t * s[4]) % 20; pm.setMatrixAt(i, M.compose(V(s[0] + Math.sin(t * 0.5 + i) * 1.6, s[1] + 12 - h, s[2] + Math.cos(t * 0.4 + i) * 1.6), Q.setFromEuler(E.set(t * s[4] + i, t + i * 2, 0)), V(1, 1, 1))); }); pm.instanceMatrix.needsUpdate = true; });
  },
  orbit({ put, scatter, S, turn, rand, g, c, at, N, near, ticks, th }) {
    const pal = [['#8a4a2c', '#e8b98a', '#ffb070'], ['#143a6a', '#8fc4ea', '#7fc8ff'], ['#4a2a60', '#d9a0c0', '#e0a0ff'], ['#30504a', '#c8d8b8', '#a0ffd8'], ['#7a5a30', '#f0d8a0', '#ffe0a0']], sun = V(...th.dir).normalize();
    pal.forEach(([a, b, e], i) => {
      const r = S(16, 38), p = near[Math.floor((i + 0.5) / 5 * near.length)], d = i % 2 ? 1 : -1, pos = V(p[0] + d * S(95, 160), p[1] + S(-40, 34), p[2] + S(-20, 60)), U = { a: { value: C(a) }, b: { value: C(b) }, e: { value: C(e) }, s: { value: sun }, t: { value: 0 }, k: { value: i } };
      const vs = 'varying vec3 o,n,v;void main(){o=normalize(position);n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}';
      const NO = `float h1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.1+9.;a*=.5;}return s;}`;
      const m = new THREE.Mesh(ball(r, 72), new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: `uniform vec3 a,b,e,s;uniform float t,k;varying vec3 o,n,v;${NO}void main(){float w=fb(o*2.5+k*5.);float f=mod(k,2.)<.5?fb(vec3(w*1.4,o.y*9.+w*2.,k)):fb(o*3.+w*1.6+k);vec3 c=mix(a,b,smoothstep(.25,.72,f));float l=max(dot(n,s),0.);float rim=pow(1.-max(dot(n,v),0.),3.);c=c*(l*1.5+.015)+e*rim*(l*1.6+.06);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }));
      m.position.copy(pos); m.rotation.z = 0.4; g.add(m); ticks.push(t => { m.rotation.y = t * 0.03; });
      if (i % 2 === 0) { const q = new THREE.Mesh(new THREE.RingGeometry(r * 1.35, r * 2.2, 128, 1), new THREE.MeshBasicMaterial({ map: paint(512, 512, x => { for (let k = 0; k < 256; k++) { x.strokeStyle = b; x.globalAlpha = 0.15 + 0.75 * Math.abs(Math.sin(k * 0.09) * Math.sin(k * 0.23 + 1)) * (rand() * 0.4 + 0.6); x.lineWidth = 1.3; x.beginPath(); x.arc(256, 256, k, 0, 7); x.stroke(); } }), transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false, color: '#b0b0b0' })); q.position.copy(pos); q.rotation.set(1.3, 0.3, 0); g.add(q); }
    });
    for (let k = 0; k < 3; k++) put(kit([[rock(ico(1.5, 6), 0.3, k * 9 + 2, 1.3, 0.9), '#6d6668']]), stone({ roughness: 0.92 }, { scale: 1, amt: 0.5, bump: 0.5 }), scatter(70, 14, 100, (x, y, z) => [x, y + S(-30, 26), z, turn(), S(0.4, 3), turn()]));
    const hull = '#d8dce6', dk = '#3a4050', gd = '#c79a4e', R = Math.PI / 2, mod = [[lathe([[0, -4.6], [0.8, -4.5], [1.2, -4], [1.9, -3.4], [2, -3], [2, 3], [1.9, 3.4], [1.2, 4], [0.8, 4.5], [0, 4.6]], 48), hull, [0, 0, 0], [0, 0, R]], [cyl(0.12, 0.12, 15, 12), dk, [0, 0, 0], [R, 0, 0]], [new THREE.SphereGeometry(1.4, 32, 12, 0, 6.3, 0, 1.3), dk, [0, 3.6, 0], [Math.PI, 0, 0]], [cyl(0.06, 0.06, 2, 8), hull, [0, 2.6, 0]]];
    for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) mod.push([tor(2.03, 0.06, undefined, 48), x ? dk : gd, [x, 0, 0], [0, R, 0]]); for (let i = 0; i < 16; i++) mod.push([box(0.5 + (i % 3) * 0.3, 0.12, 0.3 + (i % 2) * 0.3), i % 4 ? dk : gd, [-2 + (i % 4) * 1.35, Math.cos(i * 0.9) * 2.02, Math.sin(i * 0.9) * 2.02], [i * 0.9, 0, 0]]);
    for (const z of [-7, 7]) for (let i = -3; i <= 3; i++) { if (!i) continue; mod.push([box(1.5, 0.05, 4), '#16264e', [i * 1.62, 0, z]], [box(1.56, 0.03, 0.05), gd, [i * 1.62, 0.02, z]], [box(0.04, 0.07, 4.06), gd, [i * 1.62 + 0.79, 0, z]]); }
    const st = scatter(14, 32, 64, (x, y, z) => [x, y + S(-12, 16), z, turn(), S(1, 1.9), S(-0.4, 0.4)]); put(kit(mod), fine({ roughness: 0.3, metalness: 0.55 }), st);
    put(kit([...Array(10)].map((_, i) => [box(0.24, 0.14, 0.05), '#fff', [-2.2 + (i % 5) * 1.05, 0.5, i < 5 ? 1.95 : -1.95]])).deleteAttribute('color'), lit('#ffe0a8', 2.5), st, { cast: false });
    // 트랙이 통과하는 관문 고리: 금속 테에 가는 빛줄
    const hoop = tor(7.4, 0.2, undefined, 120), line = tor(7.16, 0.045, undefined, 120), mt = metal('#aab4c8', 0.25), cols = ['#58dcff', '#ffb45a'].map(k => lit(k, 3)); let k = 0;
    for (let i = 70; i < N - 60; i += 50) { if (c.kind[i].loop) continue; const q = new THREE.Group(); q.add(new THREE.Mesh(hoop, mt), new THREE.Mesh(line, cols[k++ % 2])); for (let j = 0; j < 8; j++) { const b = new THREE.Mesh(box(0.8, 0.55, 0.7), mt), a = j * Math.PI / 4 + 0.39; b.position.set(Math.cos(a) * 7.5, Math.sin(a) * 7.5, 0); b.rotation.z = a; q.add(b); } q.position.set(...at(i, 0, 1.2)); q.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(...c.B[i]), V(...c.U[i]), V(...c.T[i]))); g.add(q); }
  },
};
