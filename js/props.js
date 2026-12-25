// 코스마다 다른 장애물과 받침 구조물. 충돌 크기는 engine.js 값에 맞춥니다.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, V2 = (x, y) => new THREE.Vector2(x, y);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n = 28) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, n = 28) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)),
  ring = (r, t, n = 48) => new THREE.TorusGeometry(r, t, 10, n).rotateX(PI / 2), lathe = (p, n = 36) => new THREE.LatheGeometry(p.map(q => V2(...q)), n);
// 부품 [도형, 재질, 위치, 회전, 크기]를 재질별로 합쳐 묶음 하나로 만듭니다.
function make(list) {
  const by = new Map();
  for (const [geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of list) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()); g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    if (!by.has(mat)) by.set(mat, []); by.get(mat).push(g);
  }
  const parts = [...by].map(([m, gs]) => [mergeGeometries(gs), m]);
  return () => { const q = new THREE.Group(); for (const [g, m] of parts) q.add(new THREE.Mesh(g, m)); return q; };
}
const around = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / n * PI * 2, i)).flat();

export function makeProps(id, m) {
  const { wood, stone, metal, accent, glow, dark } = m;
  const T = {
    // 사막: 돌을 쌓은 이정표, 가죽북, 청동 해, 목재 들보
    dune: {
      pin: [[cyl(0.36, 0.38, 0.2, 9), stone, [0, 0.1, 0]], [cyl(0.27, 0.3, 0.34, 8), stone, [0.01, 0.37, 0], [0, 0.4, 0.03]], [ring(0.29, 0.045), metal, [0, 0.56, 0]], [cyl(0.24, 0.27, 0.32, 8), stone, [-0.01, 0.74, 0], [0, 0.9, -0.03]], [ring(0.25, 0.04), metal, [0, 0.92, 0]], [new THREE.OctahedronGeometry(0.27, 1), accent, [0, 1.17, 0], [0, 0, 0], [1, 1.25, 1]]],
      bumper: r => [[lathe([[r * 0.8, 0], [r * 1.02, 0.18], [r * 1.06, 0.42], [r * 0.98, 0.72]]), wood], [cyl(r * 0.95, r * 0.98, 0.06, 40), stone, [0, 0.75, 0]], [ring(r, 0.075), metal, [0, 0.73, 0]], [ring(r * 0.9, 0.06), metal, [0, 0.08, 0]], ...around(12, a => [[cyl(0.022, 0.022, 0.72, 5), stone, [Math.cos(a) * r * 1.06, 0.4, Math.sin(a) * r * 1.06], [Math.sin(a + 1.57) * 0.25, 0, -Math.cos(a + 1.57) * 0.25]], [ball(0.05, 8), metal, [Math.cos(a) * r, 0.8, Math.sin(a) * r]]]), [ring(r * 0.5, 0.035), accent, [0, 0.79, 0]], [ball(0.17), accent, [0, 0.79, 0], [0, 0, 0], [1, 0.5, 1]]],
      hub: [[cyl(0.4, 0.5, 0.3, 10), stone, [0, 0.15, 0]], [cyl(0.24, 0.3, 1.1), wood, [0, 0.7, 0]], [ring(0.3, 0.06), metal, [0, 1.1, 0]], [ball(0.3), metal, [0, 1.32, 0]], ...around(8, a => [[new THREE.ConeGeometry(0.07, 0.3, 6), metal, [Math.cos(a) * 0.38, 1.32, Math.sin(a) * 0.38], [0, -a, -PI / 2]]])],
      head: r => [[ball(r, 40), metal], [ring(r * 1.0, 0.09), wood], ...around(10, a => [[ball(0.1, 10), accent, [Math.cos(a) * r, 0, Math.sin(a) * r]]]), [cyl(0.2, 0.3, 0.3), wood, [0, r + 0.05, 0]]],
      post: [[cyl(0.3, 0.33, 0.14, 8), stone, [0, 0.07, 0]], [cyl(0.2, 0.24, 0.72, 10), wood, [0, 0.48, 0]], [ring(0.24, 0.04, 20), metal, [0, 0.7, 0]]], rail: [[box(0.3, 0.16, 0.8), wood, [0, 0.92, 0]], [box(0.1, 0.14, 0.8), metal, [0, 0.42, 0]]],
    },
    // 야시장: 석등, 큰북, 범종, 난간
    market: {
      pin: [[cyl(0.36, 0.4, 0.14, 8), stone, [0, 0.07, 0]], [cyl(0.15, 0.22, 0.44, 8), stone, [0, 0.36, 0]], [cyl(0.33, 0.22, 0.14, 8), stone, [0, 0.64, 0]], [cyl(0.2, 0.2, 0.3, 8), glow, [0, 0.86, 0]], ...around(4, a => [[box(0.06, 0.32, 0.06), wood, [Math.cos(a) * 0.2, 0.86, Math.sin(a) * 0.2]]]), [new THREE.ConeGeometry(0.44, 0.24, 8), dark, [0, 1.13, 0]], [ball(0.09, 14), metal, [0, 1.29, 0]]],
      bumper: r => [[lathe([[r * 0.88, 0], [r * 1.05, 0.2], [r * 1.09, 0.42], [r * 1.05, 0.62], [r * 0.94, 0.84]]), accent], [cyl(r * 0.9, r * 0.93, 0.05, 40), stone, [0, 0.86, 0]], ...around(18, a => [[ball(0.055, 8), metal, [Math.cos(a) * r * 0.97, 0.79, Math.sin(a) * r * 0.97]], [ball(0.055, 8), metal, [Math.cos(a) * r * 0.97, 0.08, Math.sin(a) * r * 0.97]]]), ...around(3, a => [[new THREE.SphereGeometry(r * 0.24, 20, 8, 0, 6.3, 0, 0.5), [accent, metal, dark][Math.round(a / 2.09)], [Math.cos(a) * r * 0.28, 0.76, Math.sin(a) * r * 0.28]]]), [ring(r * 1.1, 0.05), metal, [0, 0.42, 0]]],
      hub: [[cyl(0.42, 0.48, 0.3, 8), stone, [0, 0.15, 0]], [cyl(0.24, 0.26, 0.9), accent, [0, 0.7, 0]], [cyl(0.24, 0.24, 0.34, 8), glow, [0, 1.25, 0]], [new THREE.ConeGeometry(0.58, 0.32, 8), dark, [0, 1.56, 0]], [ball(0.11, 14), metal, [0, 1.78, 0]]],
      head: r => [[lathe([[r * 0.98, -r], [r * 1.0, -r * 0.82], [r * 0.93, -r * 0.4], [r * 0.85, r * 0.3], [r * 0.62, r * 0.75], [0, r * 0.95]]), metal], [ring(r * 0.96, 0.05), accent, [0, -r * 0.72, 0]], [ring(r * 0.86, 0.04), accent, [0, r * 0.3, 0]], ...around(12, a => [[ball(0.06, 8), metal, [Math.cos(a) * r * 0.9, r * 0.05, Math.sin(a) * r * 0.9]]]), [ball(0.24), dark, [0, -r * 0.9, 0]], [new THREE.TorusGeometry(0.18, 0.06, 8, 20), metal, [0, r + 0.08, 0]]],
      post: [[box(0.26, 0.9, 0.26), accent, [0, 0.45, 0]], [box(0.34, 0.08, 0.34), metal, [0, 0.92, 0]], [ball(0.13, 16), metal, [0, 1.06, 0]]], rail: [[box(0.13, 0.13, 0.8), accent, [0, 0.76, 0]], [box(0.13, 0.13, 0.8), accent, [0, 0.3, 0]], [box(0.05, 0.34, 0.05), metal, [0, 0.53, 0.2]], [box(0.05, 0.34, 0.05), metal, [0, 0.53, -0.2]]],
    },
    // 용암: 주상절리 말뚝, 화로, 강철추, 사슬
    lava: {
      pin: [[cyl(0.34, 0.4, 0.34, 6), stone, [0, 0.17, 0]], [cyl(0.25, 0.3, 0.78, 6), stone, [0, 0.66, 0], [0, 0.3, 0]], [cyl(0.262, 0.262, 0.06, 6), glow, [0, 0.62, 0], [0, 0.3, 0]], [cyl(0.32, 0.27, 0.14, 6), metal, [0, 1.1, 0]], [new THREE.OctahedronGeometry(0.2), glow, [0, 1.3, 0]]],
      bumper: r => [[cyl(r, r * 1.1, 0.3, 12), metal, [0, 0.15, 0]], [cyl(r * 0.95, r * 0.95, 0.16, 32), glow, [0, 0.38, 0]], ...around(12, a => [[box(0.12, 0.3, 0.2), dark, [Math.cos(a) * r * 0.95, 0.4, Math.sin(a) * r * 0.95], [0, -a, 0]]]), [lathe([[r * 1.04, 0.48], [r * 1.08, 0.6], [r * 0.9, 0.78], [r * 0.4, 0.84]]), metal], [cyl(r * 0.42, r * 0.42, 0.05), glow, [0, 0.82, 0]], ...around(6, a => [[ball(0.08, 10), dark, [Math.cos(a) * r * 0.72, 0.84, Math.sin(a) * r * 0.72]]])],
      hub: [[cyl(0.42, 0.52, 0.32, 6), dark, [0, 0.16, 0]], [cyl(0.26, 0.3, 0.9, 12), metal, [0, 0.75, 0]], [cyl(0.4, 0.4, 0.2, 24), dark, [0, 1.2, 0]], ...around(10, a => [[box(0.14, 0.2, 0.14), dark, [Math.cos(a) * 0.43, 1.2, Math.sin(a) * 0.43], [0, -a, 0]]]), [cyl(0.2, 0.2, 0.08), glow, [0, 1.33, 0]]],
      head: r => [[ball(r * 0.96, 36), dark], [ring(r * 0.98, 0.1), metal], [new THREE.TorusGeometry(r * 0.98, 0.1, 10, 48), metal], ...[[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].map(([x, y, z]) => [new THREE.SphereGeometry(r * 0.35, 20, 12), glow, [x * r * 0.7, y * r * 0.7, z * r * 0.7]]), [cyl(0.2, 0.28, 0.3, 12), metal, [0, r, 0]]],
      post: [[cyl(0.26, 0.32, 0.16, 6), metal, [0, 0.08, 0]], [cyl(0.17, 0.22, 0.75, 6), dark, [0, 0.5, 0]], [ring(0.23, 0.04, 20), glow, [0, 0.72, 0]], [ball(0.2, 18), metal, [0, 0.96, 0]]], rail: [0, 1, 2, 3].map(i => [new THREE.TorusGeometry(0.12, 0.035, 8, 18), metal, [0, 0.6 - Math.sin((i + 0.5) / 4 * PI) * 0.1, -0.3 + i * 0.2], [i % 2 ? 0 : PI / 2, PI / 2, 0]]),
    },
    // 구름 정원: 난간 기둥, 분수대, 혼천의, 회랑 난간
    cloud: {
      pin: [[lathe([[0.36, 0], [0.36, 0.1], [0.28, 0.16], [0.15, 0.24], [0.27, 0.46], [0.24, 0.66], [0.13, 0.86], [0.24, 0.95], [0.29, 1.02], [0.29, 1.1]]), stone], [ring(0.16, 0.035), metal, [0, 0.26, 0]], [ring(0.15, 0.035), metal, [0, 0.86, 0]], [ball(0.25), metal, [0, 1.3, 0]]],
      bumper: r => [[lathe([[r * 1.08, 0], [r * 1.08, 0.12], [r * 0.9, 0.2], [r * 0.96, 0.5], [r * 1.1, 0.62], [r * 1.08, 0.72], [r * 0.96, 0.7]], 56), stone], [cyl(r * 0.97, r * 0.97, 0.03, 48), accent, [0, 0.64, 0]], [ring(r * 1.09, 0.035), metal, [0, 0.66, 0]], [lathe([[0.2, 0.6], [0.12, 0.7], [0.12, 0.92], [r * 0.46, 1.02], [r * 0.46, 1.08], [0, 1.06]]), stone], [ball(0.16), metal, [0, 1.2, 0]], ...around(10, a => [[cyl(0.045, 0.045, 0.32, 8), metal, [Math.cos(a) * r * 0.96, 0.36, Math.sin(a) * r * 0.96]]])],
      hub: [[lathe([[0.5, 0], [0.5, 0.12], [0.3, 0.28], [0.22, 0.9], [0.34, 1.05], [0, 1.1]]), stone], [ring(0.32, 0.04), metal, [0, 1.06, 0]], ...around(6, a => [[ball(0.22, 16), metal, [Math.cos(a) * 0.22, 1.2, Math.sin(a) * 0.22], [0, -a, 0.7], [0.35, 1.1, 0.7]]]), [ball(0.17), accent, [0, 1.36, 0]]],
      head: r => [[ball(r * 0.56, 36), accent], [new THREE.TorusGeometry(r, 0.07, 12, 64), metal], [new THREE.TorusGeometry(r, 0.07, 12, 64), metal, [0, 0, 0], [0, PI / 2, 0]], [new THREE.TorusGeometry(r, 0.09, 12, 64), metal, [0, 0, 0], [PI / 2, 0, 0]], [new THREE.TorusGeometry(r * 0.86, 0.045, 12, 64), metal, [0, 0, 0], [0.9, 0.5, 0]], [ball(0.16), metal, [0, r, 0]], [ball(0.12), metal, [0, -r, 0]]],
      post: [[box(0.32, 0.12, 0.4), stone, [0, 0.06, 0]], [lathe([[0.13, 0.1], [0.2, 0.3], [0.1, 0.5], [0.14, 0.76]], 20), stone]], rail: [[box(0.36, 0.14, 0.8), stone, [0, 0.84, 0]], [box(0.2, 0.05, 0.8), metal, [0, 0.93, 0]]],
    },
    // 정거장: 동력 기둥, 원자로, 위성추, 차단벽
    orbit: {
      pin: [[cyl(0.32, 0.38, 0.18, 8), metal, [0, 0.09, 0]], [cyl(0.2, 0.24, 1), dark, [0, 0.6, 0]], ...[0.4, 0.62, 0.84].map(y => [ring(0.22, 0.035, 28), glow, [0, y, 0]]), ...around(3, a => [[box(0.05, 0.9, 0.1), metal, [Math.cos(a) * 0.25, 0.6, Math.sin(a) * 0.25], [0, -a, 0]]]), [cyl(0.2, 0.31, 0.16, 8), metal, [0, 1.16, 0]], [ball(0.14, 18), glow, [0, 1.28, 0]]],
      bumper: r => [[cyl(r * 1.02, r * 1.1, 0.24, 8), metal, [0, 0.12, 0]], [cyl(r * 0.92, r * 0.92, 0.3, 40), glow, [0, 0.38, 0]], ...around(8, a => [[box(0.2, 0.34, 0.26), dark, [Math.cos(a) * r * 0.94, 0.4, Math.sin(a) * r * 0.94], [0, -a, 0]]]), [lathe([[r * 1.06, 0.56], [r * 1.04, 0.7], [r * 0.8, 0.82], [r * 0.5, 0.86]], 8), metal], [new THREE.SphereGeometry(r * 0.5, 28, 12, 0, 6.3, 0, PI / 2), accent, [0, 0.8, 0], [0, 0, 0], [1, 0.6, 1]], [ring(r * 0.55, 0.03), glow, [0, 0.86, 0]]],
      hub: [[cyl(0.42, 0.5, 0.24, 8), metal, [0, 0.12, 0]], [cyl(0.24, 0.28, 0.95), dark, [0, 0.7, 0]], [ring(0.29, 0.04), glow, [0, 1.1, 0]], [new THREE.SphereGeometry(0.4, 28, 12, 0, 6.3, 0, PI / 2), metal, [0, 1.16, 0], [0, 0, 0], [1, 0.7, 1]], [cyl(0.03, 0.03, 0.5, 6), metal, [0, 1.6, 0]], [ball(0.07, 12), glow, [0, 1.86, 0]]],
      head: r => [[ball(r * 0.97, 40), metal], [ring(r * 0.99, 0.06, 64), glow], [new THREE.TorusGeometry(r * 0.985, 0.035, 8, 64), dark], [new THREE.TorusGeometry(r * 0.985, 0.035, 8, 64), dark, [0, 0, 0], [0, PI / 2, 0]], ...around(6, a => [[cyl(0.15, 0.15, 0.1, 16), dark, [Math.cos(a) * r * 0.82, r * 0.5, Math.sin(a) * r * 0.82], [0, -a, -1.05]]]), [cyl(0.18, 0.26, 0.3, 12), dark, [0, r, 0]]],
      post: [[box(0.34, 0.2, 0.34), metal, [0, 0.1, 0]], [box(0.18, 0.8, 0.24), dark, [0, 0.55, 0]], [box(0.26, 0.1, 0.3), metal, [0, 0.98, 0]]], rail: [[box(0.05, 0.1, 0.8), glow, [0, 0.72, 0]], [box(0.05, 0.1, 0.8), glow, [0, 0.42, 0]], [box(0.12, 0.05, 0.8), metal, [0, 0.57, 0]]],
    },
  }[id];
  const pat = { dune: [wood, stone], market: [wood, accent], lava: [dark, stone], cloud: [stone, accent], orbit: [metal, dark] }[id];
  return {
    pin: make(T.pin), bumper: make(T.bumper(0.85)), hub: make(T.hub), head: make(T.head(0.95)), post: make(T.post), rail: make(T.rail),
    // 풍차 날개: 심봉에 결을 댄 판과 끝 장식
    blades: len => make([0, PI / 2].flatMap(a => [[new THREE.CapsuleGeometry(0.17, len * 2, 6, 16).rotateX(PI / 2), metal, [0, 0, 0], [0, a, 0]], ...[-1, 1].flatMap(d => { const p = (z, x = 0) => [Math.sin(a) * z * d + Math.cos(a) * x, 0.3, Math.cos(a) * z * d - Math.sin(a) * x]; return [[box(0.07, 0.4, len * 0.62), pat[0], p(len * 0.6), [0, a, 0]], [box(0.1, 0.06, len * 0.66), metal, [p(len * 0.6)[0], 0.52, p(len * 0.6)[2]], [0, a, 0]], ...[0.32, 0.6, 0.88].map(k => [box(0.12, 0.46, 0.07), metal, p(len * k), [0, a, 0]]), [ball(0.24, 20), accent, [p(len)[0], 0.02, p(len)[2]]]]; })])),
    // 좌우로 움직이는 문: 기단, 칸막이판, 양끝 기둥
    gate: half => make([[box(half * 2, 0.26, 0.5), metal, [0, 0.2, 0]], [box(half * 2, 0.1, 0.36), metal, [0, 1.22, 0]], ...[-2, -1, 0, 1, 2].map(i => [box(half * 0.34, 0.82, 0.1), i % 2 ? pat[1] : pat[0], [i * half * 0.4, 0.74, 0]]), ...[-1.5, -0.5, 0.5, 1.5].map(i => [box(0.07, 0.86, 0.2), metal, [i * half * 0.4, 0.74, 0]]), [box(half * 1.9, 0.05, 0.14), glow, [0, 1.13, 0]], ...[-1, 1].flatMap(d => [[cyl(0.2, 0.26, 1.3, 20), pat[1], [d * half, 0.65, 0]], [ring(0.24, 0.04, 24), metal, [d * half, 1.05, 0]], [ball(0.24, 20), accent, [d * half, 1.42, 0]]])]),
    // 추를 매다는 틀: 이중 기둥, 가새, 도르래
    frame: (w, H) => make([...[-1, 1].flatMap(d => [...[-0.6, 0.6].map(z => [cyl(0.13, 0.17, H + 1.1, 14), pat[0], [d * w, H / 2 - 0.1, z * 0.75], [z * 0.09, 0, 0]]), ...[0.5, 2.2, 3.9, 5.4].map(y => [box(0.16, 0.14, 1.1 - y * 0.06), metal, [d * w, y, 0]]), ...[1.35, 3.05, 4.65].map((y, i) => [cyl(0.05, 0.05, 1.8, 8), metal, [d * w, y, 0], [i % 2 ? 0.52 : -0.52, 0, 0]]), [box(0.62, 0.34, 1.1), stone, [d * w, 0, 0]], [cyl(0.055, 0.055, 2, 8), metal, [d * (w - 0.75), H - 0.75, 0], [0, 0, d * 0.8]], [ball(0.24, 18), accent, [d * w, H + 0.52, 0]]]), [box(w * 2 + 0.9, 0.3, 0.3), pat[0], [0, H + 0.18, 0]], [box(w * 2 + 0.5, 0.07, 0.44), metal, [0, H + 0.36, 0]], [cyl(0.3, 0.3, 0.5, 24), metal, [0, H, 0], [PI / 2, 0, 0]]]),
    // 회전 원판
    disc: r => make([[cyl(r, r, 0.05, 72), pat[0], [0, 0, 0]], [ring(r, 0.05, 96), metal, [0, 0.03, 0]], [ring(r * 0.62, 0.03, 72), glow, [0, 0.025, 0]], ...around(12, (a, i) => [[box(r * 0.9, 0.05, i % 3 ? 0.05 : 0.13), i % 3 ? metal : accent, [Math.cos(a) * r * 0.52, 0.02, Math.sin(a) * r * 0.52], [0, -a, 0]]])]),
  };
}
