// 3D 화면: 렌더러, 구슬, 카메라, 이름표, 꽃가루
import * as THREE from 'three';
import { EffectComposer } from '../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/three/addons/postprocessing/ShaderPass.js';
import { DS, MAX_MARBLES, place } from './engine.js';
import { buildWorld } from './world.js';
import { glass, Grade } from './shaders.js';

export const hue = i => [(i * 137.5 + 8) % 360, 0.92, 0.4 + (i % 3) * 0.07];
export const css = i => { const [h, s, l] = hue(i); return `hsl(${h} ${s * 100}% ${l * 100}%)`; };
const V = () => new THREE.Vector3();

export function createView(canvas, overlay, calm) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.02;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, 0.3, 1500), pmrem = new THREE.PMREMGenerator(gl);
  const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#888', 1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 190 });
  scene.add(sun, sun.target, hemi);
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const fx = new EffectComposer(gl, target), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.55, 0.9);
  const rp = new RenderPass(scene, cam), grade = new ShaderPass(Grade); fx.addPass(rp); fx.addPass(bloom); fx.addPass(new OutputPass()); fx.addPass(grade);

  /* 구슬 */
  const mat = glass();
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 48, 32), mat, MAX_MARBLES);
  balls.setColorAt(0, new THREE.Color()); balls.castShadow = balls.receiveShadow = true; balls.frustumCulled = false; scene.add(balls);
  const spin = Array.from({ length: MAX_MARBLES }, () => new THREE.Quaternion()), was = Array.from({ length: MAX_MARBLES }, V), now3 = Array.from({ length: MAX_MARBLES }, V);

  /* 꽃가루 */
  const CN = 420, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.25, metalness: 0.85, envMapIntensity: 2 }), CN), bits = [];
  conf.visible = false; conf.frustumCulled = false; scene.add(conf);
  for (let i = 0; i < CN; i++) conf.setColorAt(i, new THREE.Color().set(['#f2cf8a', '#fff4dc', '#d9a24e', '#c8485c'][i % 4]));

  /* 시상대: 당첨 구슬을 따로 비추는 무대 */
  const hall = new THREE.Scene(), hcam = new THREE.PerspectiveCamera(34, 1, 0.1, 200), stage = new THREE.Group(); hall.add(stage); hall.fog = new THREE.Fog('#0b0609', 13, 42);
  const key1 = new THREE.SpotLight('#ffe2b8', 900, 60, 0.42, 0.7, 2), key2 = new THREE.DirectionalLight('#9fb4ff', 0.7); key1.position.set(5, 15, 9); key1.castShadow = true; key1.shadow.mapSize.set(1024, 1024); key1.shadow.bias = -0.0005; key2.position.set(-8, 5, -6); hall.add(key1, key1.target, key2);
  hall.add(new THREE.Mesh(new THREE.SphereGeometry(80, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float k=exp(-8.*(p.y-.06)*(p.y-.06))*smoothstep(1.,-1.,p.z)*smoothstep(-.02,.2,p.y);gl_FragColor=vec4(mix(vec3(.004,.003,.006),vec3(.10,.035,.045),k),1.);}' })));
  const glowMap = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), q = x.createRadialGradient(128, 128, 0, 128, 128, 128); q.addColorStop(0, '#ffd9a0ff'); q.addColorStop(0.4, '#ffb86040'); q.addColorStop(1, '#00000000'); x.fillStyle = q; x.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.32, transparent: true })); halo.scale.set(17, 12, 1); halo.position.set(0, 4.4, -5); hall.add(halo);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#0a070b', roughness: 0.3, transparent: true, opacity: 0.86, clearcoat: 0.6, envMapIntensity: 0.15 })); floor.receiveShadow = true; hall.add(floor);
  const gold = new THREE.MeshStandardMaterial({ color: '#e6b866', metalness: 1, roughness: 0.2, envMapIntensity: 2 }), lac = new THREE.MeshPhysicalMaterial({ color: '#1a1017', roughness: 0.2, clearcoat: 1 });
  let trophies = null, tops = [], held = [];
  function podium(list) {
    stage.traverse(o => o.geometry?.dispose()); stage.clear(); held = list.slice(0, 5); tops = [];
    const n = held.length, order = [0, 1, -1, 2, -2];
    trophies = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 72, 48), mat, n * 2); trophies.castShadow = true; trophies.frustumCulled = false; stage.add(trophies);
    held.forEach((m, i) => {
      const x = order[i] * 2.75 - (n === 2 ? 1.37 : n === 4 ? 1.37 : 0), h = 2.3 - i * 0.32, z = -Math.abs(order[i]) * 0.35;
      for (const f of [1, -1]) {
        const q = new THREE.Group(), add = (pts, mm) => { const o = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 72), mm); o.castShadow = o.receiveShadow = f > 0; q.add(o); };
        add([[1.25, 0], [1.25, 0.16], [1.12, 0.24]], gold); add([[1.12, 0.24], [0.94, 0.42], [0.86, h * 0.5], [0.94, h - 0.32]], lac); add([[0.9, h * 0.5 - 0.05], [0.93, h * 0.5], [0.9, h * 0.5 + 0.05]], gold); add([[0.94, h - 0.32], [1.12, h - 0.2], [1.16, h - 0.1], [1.1, h], [0.62, h], [0.5, h - 0.12], [0, h - 0.16]], gold);
        q.position.set(x, 0, z); q.scale.y = f; stage.add(q);
      }
      const [H, S, L] = hue(m.color), k = new THREE.Color().setHSL(H / 360, S, L); trophies.setColorAt(i, k); trophies.setColorAt(i + n, k); tops.push([x, h + 0.72, z]);
    });
    trophies.instanceColor.needsUpdate = true; party = 0; conf.visible = !calm; hall.add(conf); bits.length = 0;
    for (let i = 0; i < CN; i++) bits.push({ p: new THREE.Vector3((Math.random() - 0.5) * 16, 7 + Math.random() * 14, (Math.random() - 0.7) * 9), v: new THREE.Vector3(0, -1, 0), r: Math.random() * 6, f: 1 + Math.random() * 3, drift: 1 });
  }
  function hallFrame(now, dt) {
    const t = now / 1000, n = held.length, spread = Math.max(1, (n - 1) * 0.55), tall = w < h, d = (tall ? 15 : 10.5) + spread * (tall ? 5 : 1.6), a = calm ? 0 : Math.sin(t * 0.22) * 0.32;
    hcam.fov = 34; hcam.aspect = w / h; hcam.position.set(Math.sin(a) * d, 3.5, Math.cos(a) * d); hcam.lookAt(0, tall ? -0.4 : 1.2, 0); hcam.updateProjectionMatrix();
    tops.forEach(([x, y, z], i) => { q.setFromEuler(new THREE.Euler(0.35, t * 0.5 + i, 0.2)); trophies.setMatrixAt(i, m4.compose(a3.set(x, y, z), q, one.setScalar(0.92))); q.setFromEuler(new THREE.Euler(-0.35, t * 0.5 + i, -0.2)); trophies.setMatrixAt(i + n, m4.compose(a3.set(x, -y, z), q, one.setScalar(0.92))); });
    trophies.instanceMatrix.needsUpdate = true; hall.environment = scene.environment; hall.environmentIntensity = 0.5;
    g2.clearRect(0, 0, w, h); g2.textAlign = 'center'; g2.fillStyle = '#f3dcae'; const fs = Math.max(15, Math.min(30, w / 40)); g2.font = `700 ${fs}px "Gowun Batang",Batang,serif`;
    tops.forEach(([x, y, z], i) => { a3.set(x, y + 1.35, z).project(hcam); const s = held[i].name; g2.fillText(s.length > 9 ? s.slice(0, 8) + '…' : s, (a3.x + 1) * w / 2, (1 - a3.y) * h / 2); });
  }
  const a3 = V();
  let race, world, key = '', w = 1, h = 1, ratio = Math.min(2, devicePixelRatio || 1), level = 0, slow = 0, seen = 0;
  let glowNow = 0.2, camS = 8, eye = V(), look = V(), fresh = true, party = -1, shot = 'chase', mapDots = 0;
  let lead = 0; let auto = true; const g2 = overlay.getContext('2d'), tmp = [], a = V(), b = V(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V();
  const vec = (arr, i) => a.set(...arr[Math.max(0, Math.min(arr.length - 1, i))]).clone();

  function resize() {
    w = canvas.clientWidth || 1; h = canvas.clientHeight || 1;
    gl.setPixelRatio(ratio); gl.setSize(w, h, false); fx.setPixelRatio(ratio); fx.setSize(w, h);
    const d = Math.min(2, devicePixelRatio || 1); overlay.width = w * d; overlay.height = h * d; g2.setTransform(d, 0, 0, d, 0, 0);
    cam.aspect = w / h; cam.fov = w < h ? 72 : 56; cam.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();

  function setRace(r, seed) {
    race = r; const k = r.course.id + (r.course.id === 'orbit' ? seed : '');
    if (k !== key) {
      key = k; if (world) { scene.remove(world.group); world.dispose(); scene.environment?.dispose(); }
      world = buildWorld(r.course, r.course.id === 'orbit' ? seed : 7); scene.add(world.group);
      const t = world.theme; scene.fog = new THREE.Fog(t.fog, 40, t.far);
      sun.color.set(t.sun); sun.intensity = t.sunI; hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2]; glowNow = t.bloom;
      const es = new THREE.Scene(); es.add(world.sky.clone());
      for (const [x, y, z, s] of [[8, 12, 5, 6], [-10, 9, -6, 4]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.45, 2.2), side: THREE.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 0, 0); es.add(p); }
      scene.environment = pmrem.fromScene(es, 0.02, 0.1, 1000).texture; scene.environmentIntensity = 0.7;
    }
    balls.count = r.marbles.length;
    r.marbles.forEach((m, i) => { balls.setColorAt(i, new THREE.Color().setHSL(...[hue(m.color)[0] / 360, hue(m.color)[1], hue(m.color)[2]])); spin[i].setFromEuler(new THREE.Euler(i * 1.7, i * 2.3, 0)); was[i].set(...place(r.course, m.s, m.u, m.h + m.r, tmp)); });
    balls.instanceColor.needsUpdate = true; fresh = true; party = -1; conf.visible = false; scene.add(conf); camS = 8; rp.scene = scene; rp.camera = cam;
  }
  function celebrate() {
    party = 0; conf.visible = !calm;
    const c = race.course, s = c.finish + 1; bits.length = 0;
    for (let i = 0; i < CN; i++) { const side = i % 2 ? 1 : -1; place(c, s, side * 5, 5, tmp); bits.push({ p: new THREE.Vector3(...tmp), v: new THREE.Vector3((Math.random() - 0.5) * 9, 5 + Math.random() * 10, (Math.random() - 0.5) * 9), r: Math.random() * 6, f: 2 + Math.random() * 7 }); }
  }
  // 이번 화면에서 따라갈 구슬
  const hero = () => !race.live.length ? race.finished[race.finished.length - 1] : race.done ? race.winners[0]
    : race.mode === 'last' && race.live.length < Math.max(4, race.want + 3) ? race.live[0] : race.live[race.live.length - 1];

  function moveCam(mode, now, dt) {
    const c = race.course, wantEye = V(), wantLook = V(), last = c.P.length - 1; let next = 'chase', ease = 1 - Math.exp(-dt * 4.5);
    if (mode === 'preview') {
      const lap = calm ? 0.12 : ((now / 1000) % 60) / 60, s = 10 + lap * (c.finish - 20), i = Math.round(s / DS);
      place(c, s, Math.sin(now / 5200) * 7, 8.5, tmp); wantEye.set(...tmp); wantEye.y = Math.max(wantEye.y, c.P[i][1] + 6);
      wantLook.copy(vec(c.P, i + 44)); next = 'tour'; ease = 1 - Math.exp(-dt * 2);
      if (c.kind[i].loop) { ease *= 0.35; }
    } else {
      const m = hero(), pack = race.live[Math.max(0, race.live.length - 4)] || m;
      const aim = race.mode === 'last' && m === race.live[0] ? m.s : m.s - Math.min(6, Math.max(0, m.s - pack.s) * 0.5);
      camS += (aim - camS) * (1 - Math.exp(-dt * 5));
      const i = Math.min(last, Math.round(camS / DS)), loop = c.kind[i].loop;
      if (mode === 'ready') { const k = 1; place(c, 32, 4 * k, 5, tmp); wantEye.set(...tmp); wantLook.copy(vec(c.P, 36)); next = 'ready'; }
      else if (race.done || m.s > c.finish - 15) {
        next = 'finish'; const f = Math.round(c.finish / DS); place(c, c.finish + 13, 3.4, 3.6, tmp); wantEye.set(...tmp);
        wantLook.copy(vec(c.P, race.done ? f + 6 : Math.max(f - 20, Math.min(f, i))));
      } else if (loop) {
        next = 'loop'; let i0 = i, i1 = i; while (c.kind[i0 - 1]?.loop) i0--; while (c.kind[i1 + 1]?.loop) i1++;
        const p0 = vec(c.P, i0), ctr = V(); for (let k = i0; k <= i1; k += 4) ctr.add(vec(c.P, k)); ctr.divideScalar(Math.floor((i1 - i0) / 4) + 1);
        const f0 = vec(c.T, i0 - 4).setY(0).normalize(), side = new THREE.Vector3(f0.z, 0, -f0.x);
        wantEye.copy(ctr).addScaledVector(f0, -13).addScaledVector(side, -loop * 19); wantEye.y = p0.y + 9; wantLook.copy(ctr).lerp(vec(c.P, i), 0.45);
      } else if ([14, 6, 0, -8].some(o => c.kind[i + o] === 'gap') && !c.kind[i + 20]?.loop) {
        next = 'jump'; let g0 = i - 8; while (c.kind[g0] !== 'gap' && g0 < i + 15) g0++; while (c.kind[g0 - 1] === 'gap') g0--;
        const pm = vec(c.P, g0 + 14), sd = vec(c.B, g0); wantEye.copy(pm).addScaledVector(sd, 14).addScaledVector(vec(c.T, g0), 9); wantEye.y = pm.y + 4.5; wantLook.copy(vec(c.P, i + 3)); wantLook.y += 1;
      } else {
        const back = vec(c.P, i - 21), fwd = vec(c.P, i + 12), p = vec(c.P, i), dir = p.clone().sub(back).setY(0).normalize();
        wantEye.copy(p).addScaledVector(dir, -13); wantEye.y = p.y + 9; wantLook.copy(fwd).lerp(p, 0.35);
      }
    }
    if (next !== shot) { if (next === 'finish' || (shot === 'tour') !== (next === 'tour') || (next === 'chase' && shot === 'finish') || next === 'jump' || shot === 'jump') fresh = true; shot = next; }
    if (world.height) wantEye.y = Math.max(wantEye.y, world.height(wantEye.x, wantEye.z) + 2.2);
    if (fresh) { eye.copy(wantEye); look.copy(wantLook); fresh = false; } else { eye.lerp(wantEye, ease); look.lerp(wantLook, 1 - Math.exp(-dt * 6)); }
    const m0 = race.live[race.live.length - 1], ff = (w < h ? 70 : 54) + (mode === 'race' && shot === 'chase' && m0 && !calm ? Math.max(0, Math.min(9, (m0.vs - 9) * 0.9)) : 0); cam.fov += (ff - cam.fov) * Math.min(1, dt * 2); cam.updateProjectionMatrix();
    cam.position.copy(eye); cam.lookAt(look); world.sky.position.copy(eye);
    a.copy(look); if (mode !== 'preview' && shot !== 'finish') a.lerp(eye, 0.15);
    sun.target.position.copy(a); sun.position.copy(a).addScaledVector(world.sunDir, 90);
  }

  function labels(mode) {
    g2.clearRect(0, 0, w, h);
    if (mode === 'preview' && shot === 'tour' && camS < 0) return;
    const boxes = [], order = race.ranking(), show = order.length > 40 && mode !== 'ready' ? 14 : order.length, win = race.done ? new Set(race.winners) : null;
    const list = win ? [...race.winners, ...order.filter(m => !win.has(m))] : race.mode === 'last' && race.live.length < 12 ? order.slice().reverse() : order;
    g2.textAlign = 'center'; g2.lineJoin = 'round';
    list.slice(0, show).forEach((m, n) => {
      const i = race.marbles.indexOf(m); a.copy(now3[i]); const dist = a.distanceTo(cam.position); if (dist > 75) return;
      a.y += m.r * 1.5; a.project(cam); if (a.z > 1 || Math.abs(a.x) > 1.05 || Math.abs(a.y) > 1.05) return;
      const top = win ? win.has(m) : n === 0 && mode === 'race', size = Math.max(12, Math.min(20, 260 / dist)) + (top ? 4 : 0);
      const name = m.name.length > 10 ? m.name.slice(0, 9) + '…' : m.name; g2.font = `${size}px "Noto Sans KR","Malgun Gothic",sans-serif`; g2.font = "700 " + g2.font;
      const x = (a.x + 1) * w / 2, y = (1 - a.y) * h / 2 - 6, tw = g2.measureText(name).width + 8;
      if (boxes.some(o => Math.abs(o[0] - x) < (o[2] + tw) / 2 && Math.abs(o[1] - y) < size)) return; boxes.push([x, y, tw]);
      g2.lineWidth = 4; g2.strokeStyle = '#0d0a10c0'; g2.strokeText(name, x, y); g2.fillStyle = top ? '#ffdf9a' : '#fff'; g2.fillText(name, x, y);
      if (top) { g2.fillStyle = '#f2c56e'; g2.beginPath(); const Y = y - size - 4; g2.moveTo(x - 9, Y); g2.lineTo(x - 11, Y - 12); g2.lineTo(x - 4, Y - 6); g2.lineTo(x, Y - 15); g2.lineTo(x + 4, Y - 6); g2.lineTo(x + 11, Y - 12); g2.lineTo(x + 9, Y); g2.fill(); }
    });
    if (mode === 'preview') return;   // 아래는 진행 막대
    const x0 = w * 0.3, x1 = w > 700 ? w * 0.7 : w - 20, y = w > 700 ? 30 : 24, L = w > 700 ? x0 : 175, X = s => L + (x1 - L) * Math.min(1, s / race.course.finish);
    g2.lineCap = 'round'; g2.strokeStyle = '#e9c98a70'; g2.lineWidth = 2; g2.beginPath(); g2.moveTo(L, y); g2.lineTo(x1, y); g2.stroke();
    order.slice().reverse().forEach(m => { g2.fillStyle = css(m.color); g2.strokeStyle = '#fff'; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(X(m.s), y, 6, 0, 7); g2.fill(); g2.stroke(); });
  }

  function frame(now, dt, mode, ahead = 0) {
    if (!world) return;
    lead = ahead;
    const c = race.course;
    race.marbles.forEach((m, i) => {
      const p = now3[i].set(...place(c, m.s + m.vs * lead, m.u + m.vu * lead, m.h + m.r, tmp)), k = Math.max(0, Math.min(c.U.length - 1, Math.round(m.s / DS)));
      b.copy(p).sub(was[i]); const d = b.length();
      if (d > 0.0005 && d < 4) { a.set(...c.U[k]).cross(b).normalize(); q.setFromAxisAngle(a, d / m.r); spin[i].premultiply(q); }
      was[i].copy(p); balls.setMatrixAt(i, m4.compose(p, spin[i], one.setScalar(m.r)));
    });
    balls.instanceMatrix.needsUpdate = true;
    if (party >= 0) { party += dt; bits.forEach((o, i) => { if (o.drift) { if (o.p.y < 0) o.p.y += 18; } else { o.v.y -= 7 * dt; o.v.multiplyScalar(1 - 0.9 * dt); } o.p.addScaledVector(o.v, dt); q.setFromEuler(new THREE.Euler(o.r + party * o.f, o.r * 2 + party * o.f * 0.7, 0)); conf.setMatrixAt(i, m4.compose(o.p, q, one.setScalar(1))); }); conf.instanceMatrix.needsUpdate = true; }
    grade.uniforms.time.value = now % 1000 / 1000;
    if (mode === 'podium') { rp.scene = hall; rp.camera = hcam; bloom.strength = 0.3; hallFrame(now, dt); level < 3 ? fx.render() : gl.render(hall, hcam); return; }
    world.tick(mode === 'preview' ? now / 1000 : race.t, mode === 'race'); moveCam(mode, now, dt);
    bloom.strength = glowNow; if (level < 3) fx.render(); else gl.render(scene, cam);
    labels(mode);
    // 느린 기기에서는 화질을 단계적으로 낮춥니다.
    if (auto && ++seen > 40 && dt < 0.2) { slow = slow * 0.96 + dt * 0.04; if (slow > 0.027 && level < 5) { level++; seen = 0; slow = 0; if (level === 5) sun.castShadow = false; else ratio = Math.max(0.6, ratio * 0.75); resize(); } }
  }
  function quality(q) {
    auto = q === 'auto'; level = q === 'low' ? 3 : 0; ratio = q === 'low' ? 0.9 : Math.min(2, devicePixelRatio || 1); seen = slow = 0; sun.castShadow = true; resize();
  }
  return { setRace, frame, celebrate, podium, quality, get level() { return level; } };
}
