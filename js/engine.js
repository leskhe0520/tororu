// 또르르 추첨 - 트랙과 구슬 물리 (화면과 분리되어 있어 Node에서도 실행됩니다)
// 구슬은 트랙 좌표로 움직입니다. s: 따라간 거리, u: 좌우 위치, h: 바닥에서 뜬 높이.
export const STEP = 1 / 240, MAX_MARBLES = 100, DS = 0.5;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(list, rand) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- 트랙 조각 ---------- */
// road(길이, 회전각, 기울기, 반폭)을 이어 붙이고, 그 위에 장애물을 놓습니다.
const parts = {
  bend(t, dir = 1) { t.road(34, dir * 1.15, 0.24); },
  ess(t, dir = 1) { t.road(26, dir * 0.95, 0.24); t.road(30, -dir * 1.15, 0.24); t.road(10, 0, 0.2); },
  helix(t, dir = 1) { t.road(100, dir * Math.PI * 2, 0.23, 4.2); t.road(8, 0, 0.2); },
  pins(t) {
    const s = t.s; t.road(30, 0, 0.25);
    for (let i = 0; i < 7; i++) for (let u = i % 2 ? -4 : -3; u <= 4.1; u += 2) t.post(s + 4 + i * 3.4, u, 0.27, 0.5, 'pin');
  },
  bumpers(t) {
    const s = t.s; t.road(26, 0, 0.23);
    [[4, -2.6], [4, 2.6], [9.5, 0], [15, -3], [15, 3], [20.5, 0]].forEach(([d, u]) => t.post(s + d, u, 0.85, 1.15, 'bumper'));
  },
  mills(t) {
    const s = t.s; t.road(32, 0, 0.25);
    t.o.bars.push({ s: s + 6, u: -2.5, len: 2.1, w: 2.1 }, { s: s + 6, u: 2.5, len: 2.1, w: -2.1 },
      { s: s + 15, u: 0, len: 3.1, w: 1.7 }, { s: s + 24, u: -2.5, len: 2.1, w: -2.5 }, { s: s + 24, u: 2.5, len: 2.1, w: 2.5 });
  },
  gates(t) {
    const s = t.s; t.road(30, 0, 0.25);
    for (let i = 0; i < 4; i++) t.o.gates.push({ s: s + 5 + i * 6.5, half: 1.7, amp: 2.9, w: 1.7 + i * 0.25, ph: i * 1.9 });
  },
  hammers(t) {
    const s = t.s; t.road(32, 0, 0.25);
    for (let i = 0; i < 4; i++) t.o.hams.push({ s: s + 5 + i * 7, r: 0.95, amp: 4, w: 2 + (i % 2) * 0.4, ph: i * 1.6 });
  },
  islands(t) {
    const s = t.s; t.road(34, 0, 0.24);
    t.o.isles.push({ s1: s + 4, s2: s + 13, u: 0 }, { s1: s + 17, s2: s + 28, u: -1.9 }, { s1: s + 17, s2: s + 28, u: 1.9 });
    t.o.pads.push({ s1: s + 21, s2: s + 24, u1: -1.4, u2: 1.4 });
  },
  // 벽이 양쪽에서 번갈아 뻗어 나와 지그재그로 돌아 내려갑니다.
  fins(t) {
    const s = t.s; t.road(36, 0, 0.27);
    for (let i = 0; i < 5; i++) { const d = i % 2 ? 1 : -1; t.o.isles.push({ s1: s + 3 + i * 6.3, s2: s + 7.6 + i * 6.3, u: d * 4.8, u2: d * 0.7 }); }
  },
  // 빙글빙글 도는 원판이 구슬을 옆으로 실어 나릅니다.
  discs(t) {
    const s = t.s; t.road(33, 0, 0.25);
    [[8, 2.4], [16.5, -2.6], [25, 2.8]].forEach(([d, w]) => { t.o.discs.push({ s: s + d, u: 0, r: 4, w }); t.post(s + d, 0, 0.45, 0.6, 'hub'); });
  },
  wind(t) {
    const s = t.s; t.road(26, 0, 0.27, 4.2);
    t.o.winds.push({ s1: s + 5, s2: s + 21, on: 1.2, off: 1.8 });
  },
  jump(t) {
    const s = t.s; t.road(12, 0, 0.3); t.road(5, 0, -0.18, 4.4);
    t.o.pads.push({ s1: s + 3, s2: s + 9, u1: -4.4, u2: 4.4 });
    t.road(4, 0, 0.12, 4.4, 'gap'); t.road(8, 0, 0.62, 4.8, 'gap'); t.road(16, 0, 0.3, 5);
  },
  loop(t, dir = 1) {
    const s = t.s; t.road(14, 0, 0.34, 3.2); t.road(6, 0, 0, 2.7);
    t.o.pads.push({ s1: s + 6, s2: s + 15, u1: -2.7, u2: 2.7 });
    t.road(52, dir, 0, 2.7, 'loop'); t.road(12, 0, 0.12, 4);
  },
};
export const COURSES = [
  { id: 'dune', name: '노을 사막', note: '점프와 지그재그 돌담', plan: ['ess', 'pins', 'jump', 'bend-', 'fins', 'bend', 'jump', 'bumpers'] },
  { id: 'market', name: '달밤 야시장', note: '풍차, 회전 원판, 움직이는 문', plan: ['mills', 'ess-', 'gates', 'bend', 'discs', 'bend-', 'islands', 'bend', 'gates'] },
  { id: 'lava', name: '용암 협곡', note: '좌우로 휘두르는 쇠망치', plan: ['ess', 'hammers', 'loop', 'bend-', 'fins', 'jump', 'bend', 'hammers', 'bumpers'] },
  { id: 'cloud', name: '구름 정원', note: '긴 나선 내리막과 맞바람', plan: ['pins', 'helix', 'wind', 'ess-', 'discs', 'jump', 'bumpers'] },
  { id: 'orbit', name: '별빛 정거장', note: '할 때마다 새로 조립되는 코스', plan: null },
];
function randomPlan(rand) {
  const flow = shuffle(['loop', 'jump', 'ess', 'bend', 'helix'], rand).slice(0, 4);
  const play = shuffle(['pins', 'bumpers', 'mills', 'gates', 'hammers', 'islands', 'wind', 'fins', 'discs'], rand).slice(0, 5);
  const turns = shuffle(['', '-', '', '-'], rand);
  return play.flatMap((p, i) => i < 4 ? [p, flow[i] + (/jump/.test(flow[i]) ? '' : turns[i])] : [p]);
}

export function buildCourse(id, seed = 1) {
  const def = COURSES.find(c => c.id === id) || COURSES[0];
  const k = [], sl = [], hw = [], kind = [];
  const t = {
    s: 0, o: { posts: [], bars: [], gates: [], hams: [], isles: [], pads: [], winds: [], discs: [] },
    road(len, turn, slope, half = 5, type = '') {
      const n = Math.round(len / DS);
      for (let i = 0; i < n; i++) {
        k.push(type === 'loop' ? 0 : turn / len); sl.push(slope); hw.push(half);
        kind.push(type === 'loop' ? { loop: turn, f: (i + 0.5) / n, n } : type);
      }
      t.s += n * DS;
    },
    post(s, u, r, e, type) { t.o.posts.push({ s, u, r, e, type }); },
  };
  t.road(24, 0, 0.16); t.road(8, 0, 0.3);
  const plan = def.plan || randomPlan(rng(seed ^ 0x51ab));
  for (const p of plan) { parts[p.replace('-', '')](t, p.endsWith('-') ? -1 : 1); if (!/ess|bend|helix/.test(p)) t.road(5, 0, 0.22); }
  t.road(14, 0, 0.24);
  const finish = t.s;
  t.road(20, 0, 0.1); t.road(16, 0, 0);
  const smooth = (a, r) => { for (let p = 0; p < 2; p++) { const b = a.slice(); for (let i = 0; i < a.length; i++) { let v = 0, c = 0; for (let j = Math.max(0, i - r); j <= Math.min(a.length - 1, i + r); j++) { v += b[j]; c++; } a[i] = v / c; } } };
  smooth(k, 6); smooth(sl, 3); smooth(hw, 5);
  // 중심선을 적분해 위치(p)와 방향(t: 앞, n: 위, b: 오른쪽)을 만듭니다.
  const N = k.length, P = [], T = [], U = [], B = [];
  let x = 0, y = 0, z = 0, yaw = 0, phi = 0;
  for (let i = 0; i < N; i++) {
    P.push([x, y, z]);
    yaw += k[i] * DS;
    const q = kind[i], f = [Math.sin(yaw), 0, Math.cos(yaw)], r = [f[2], 0, -f[0]];
    let side = 0;
    if (q.loop) { phi += 2 * Math.PI / q.n * (1 - 0.45 * Math.cos(2 * Math.PI * q.f)); side = q.loop * 7.6 / q.n * (1 - Math.cos(2 * Math.PI * q.f)); }
    else phi = 0;
    const a = phi - Math.asin(sl[i]), c = Math.cos(a) * DS, e = Math.sin(a) * DS;
    x += f[0] * c + r[0] * side; y += e; z += f[2] * c + r[2] * side;
    const bank = Math.max(-0.55, Math.min(0.55, k[i] * 11)), up = [-Math.sin(a) * f[0], Math.cos(a), -Math.sin(a) * f[2]];
    U.push(up.map((v, j) => v * Math.cos(bank) + r[j] * Math.sin(bank)));
  }
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(a => a / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i < N; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)];
    T.push(norm(b.map((v, j) => v - a[j])));
    B.push(norm(cross(U[i], T[i]))); U[i] = cross(T[i], B[i]);
  }
  const c = { id: def.id, name: def.name, finish, length: N * DS, k, sl, hw, kind, P, T, U, B, ...t.o, buckets: new Map() };
  const put = (o, a, b, type) => { for (let i = Math.floor((a - 1) / 4); i <= Math.floor((b + 1) / 4); i++) { if (!c.buckets.has(i)) c.buckets.set(i, []); c.buckets.get(i).push([type, o]); } };
  c.posts.forEach(o => put(o, o.s - o.r, o.s + o.r, 0));
  c.bars.forEach(o => put(o, o.s - o.len, o.s + o.len, 1));
  c.gates.forEach(o => put(o, o.s, o.s, 2));
  c.hams.forEach(o => put(o, o.s - o.r, o.s + o.r, 3));
  c.isles.forEach(o => put(o, o.s1, o.s2, 4));
  c.pads.forEach(o => put(o, o.s1, o.s2, 5));
  c.discs.forEach(o => put(o, o.s - o.r, o.s + o.r, 7));
  c.winds.forEach(o => put(o, o.s1, o.s2, 6));
  return c;
}
export const swing = (o, t) => Math.sin(o.w * t + o.ph) * o.amp;
// 트랙 좌표를 3차원 위치로 바꿉니다. 바닥은 가운데가 살짝 낮은 홈통 모양입니다.
export function place(c, s, u, h, out) {
  const f = Math.max(0, Math.min(c.P.length - 1.001, s / DS)), i = Math.floor(f), g = f - i, j = i + 1;
  const up = h + dish(u);
  for (let a = 0; a < 3; a++)
    out[a] = (c.P[i][a] + c.B[i][a] * u + c.U[i][a] * up) * (1 - g) + (c.P[j][a] + c.B[j][a] * u + c.U[j][a] * up) * g;
  return out;
}
export const dish = u => u * u * 0.022;

/* ---------- 경주 ---------- */
// entries: [{id, name}] 구슬 하나당 한 항목. 같은 id는 같은 참가자입니다.
export class Race {
  constructor(entries, { course = 'dune', seed = 1, winners = 1, mode = 'first' } = {}) {
    this.seed = seed; this.rand = rng(seed); this.mode = mode;
    this.want = Math.min(winners, new Set(entries.map(e => e.id)).size);
    this.course = buildCourse(course, seed);
    this.t = 0; this.done = false; this.finished = []; this.winners = []; this.hits = 0;
    const n = entries.length, r = n > 60 ? 0.34 : n > 25 ? 0.4 : 0.48, gap = r * 2 + 0.12;
    const cols = Math.min(n, Math.floor(9 / gap));
    // 출발 자리를 무작위로 섞으므로 이름을 적은 순서는 결과에 영향을 주지 않습니다.
    this.marbles = shuffle(entries, this.rand).map((e, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols);
      return {
        id: e.id, name: e.name, color: e.color ?? 0, r, s: 19 - row * gap, u: (i % cols - (inRow - 1) / 2) * gap + (this.rand() - 0.5) * 0.04,
        h: 0, vs: 0, vu: (this.rand() - 0.5) * 0.6, vh: 0, best: -1, bestT: 0, kicks: 0, ghost: 0, out: false,
      };
    });
    this.live = this.marbles.slice();   // 아직 도착하지 않은 구슬 (뒤에서 앞 순서)
    this.all = this.marbles.slice();
  }
  hit(m, ps, pu, rad, e, ws = 0, wu = 0) {
    let ds = m.s - ps, du = m.u - pu;
    const min = m.r + rad, d2 = ds * ds + du * du;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2) || 0.001;
    ds /= d; du /= d;
    m.s = ps + ds * min; m.u = pu + du * min;
    // 장애물 뒤에 균형을 잡고 멈추지 않도록 옆으로 아주 살짝 흔듭니다.
    if (Math.abs(m.vs) < 1.5) m.vu += (this.rand() - 0.5) * 1.6;
    const vn = (m.vs - ws) * ds + (m.vu - wu) * du;
    if (vn >= 0) return;
    if (vn < -3) { this.hits++; if (m.h < 0.01) m.vh = Math.min(3.2, -vn * 0.25); }
    const k = -(1 + (vn < -0.8 ? e : 0)) * vn;
    m.vs += ds * k; m.vu += du * k;
  }
  hitSeg(m, s1, u1, s2, u2, rad, e, ws = 0, wu = 0, spin = 0, cs = 0, cu = 0) {
    const es = s2 - s1, eu = u2 - u1;
    let q = ((m.s - s1) * es + (m.u - u1) * eu) / (es * es + eu * eu);
    q = q < 0 ? 0 : q > 1 ? 1 : q;
    const ps = s1 + es * q, pu = u1 + eu * q;
    this.hit(m, ps, pu, rad, e, ws - spin * (pu - cu), wu + spin * (ps - cs));
  }
  step() {
    const c = this.course, dt = STEP, t = (this.t += dt), all = this.all, n = all.length;
    for (let i = 0; i < n; i++) {
      const m = all[i], q = Math.max(0, Math.min(c.k.length - 1, Math.floor(m.s / DS))), kind = c.kind[q];
      // 뒤처진 구슬일수록 바람을 덜 받아 조금 빨라집니다. 자리는 무작위라 누구에게나 같은 조건입니다.
      const chase = m.out ? 1 : 1.12 - 0.16 * i / Math.max(1, n - 1);
      m.vs += (27 * c.sl[q] * chase - m.vs * (m.out ? 1.5 : 0.42)) * dt;
      m.vu += (-c.k[q] * m.vs * m.vs * 0.32 - m.u * 1.1 - m.vu * 0.5) * dt;
      if (kind && m.vs < 11 && !m.out) m.vs += 60 * dt;
      const v = Math.hypot(m.vs, m.vu);
      if (v > 24) { m.vs *= 24 / v; m.vu *= 24 / v; }
      m.s += m.vs * dt; m.u += m.vu * dt;
      if (m.h > 0 || m.vh > 0) { m.vh -= 16 * dt; m.h += m.vh * dt; if (m.h <= 0) { m.h = 0; m.vh = m.vh < -1.5 ? -m.vh * 0.35 : 0; } }
      // 끼임 방지: 오래 못 나아가면 툭 쳐 주고, 그래도 안 되면 잠깐 통과시킵니다.
      if (m.out) continue;
      if (m.s > m.best + 0.6) { m.best = m.s; m.bestT = t; }
      else if (t - m.bestT > 2.2) {
        m.bestT = t; m.kicks++;
        m.vu = (this.rand() - 0.5) * 12; m.vs = -1 - this.rand() * 3; m.vh = 3;
        if (m.kicks % 3 === 0) m.ghost = t + 0.7;
      }
    }
    all.sort((a, b) => a.s - b.s);
    for (let i = 0; i < n; i++) {
      const a = all[i];
      for (let j = i + 1; j < n && all[j].s - a.s < a.r * 2; j++) {
        const b = all[j], ds = b.s - a.s, du = b.u - a.u, d2 = ds * ds + du * du, min = a.r + b.r;
        if (d2 >= min * min || Math.abs(a.h - b.h) > min) continue;
        const d = Math.sqrt(d2) || 0.001, ns = ds / d, nu = du / d, p = (min - d) / 2;
        a.s -= ns * p; a.u -= nu * p; b.s += ns * p; b.u += nu * p;
        const vn = (b.vs - a.vs) * ns + (b.vu - a.vu) * nu;
        if (vn < 0) { const k = vn * 0.8; a.vs += ns * k; a.vu += nu * k; b.vs -= ns * k; b.vu -= nu * k; if (vn < -3) this.hits++; }
      }
    }
    for (const m of all) {
      if (m.ghost < t && m.h < 1) for (const [type, o] of c.buckets.get(Math.floor(m.s / 4)) || []) {
        if (type === 0) this.hit(m, o.s, o.u, o.r, o.e);
        else if (type === 1) {
          for (let k = 0; k < 2; k++) {
            const a = o.w * t + k * Math.PI / 2, as = Math.cos(a) * o.len, au = Math.sin(a) * o.len;
            this.hitSeg(m, o.s - as, o.u - au, o.s + as, o.u + au, 0.2, 0.3, 0, 0, o.w, o.s, o.u);
          }
        } else if (type === 2) { const u = swing(o, t); this.hitSeg(m, o.s, u - o.half, o.s, u + o.half, 0.3, 0.3, 0, Math.cos(o.w * t + o.ph) * o.amp * o.w); }
        else if (type === 3) this.hit(m, o.s, swing(o, t), o.r, 0.5, 0, Math.cos(o.w * t + o.ph) * o.amp * o.w);
        else if (type === 4) this.hitSeg(m, o.s1, o.u, o.s2, o.u2 ?? o.u, 0.3, 0.4);
        else if (type === 7) { const ds = m.s - o.s, du = m.u - o.u; if (ds * ds + du * du < o.r * o.r) { m.vs -= o.w * du * 2.2 * dt; m.vu += o.w * ds * 2.2 * dt; } }
        else if (type === 5) { if (m.s > o.s1 && m.s < o.s2 && m.u > o.u1 && m.u < o.u2) m.vs += 22 * dt; }
        else if (m.s > o.s1 && m.s < o.s2 && t % (o.on + o.off) < o.on) m.vs -= 15 * dt;
      }
      const q = Math.max(0, Math.min(c.hw.length - 1, Math.floor(m.s / DS))), lim = c.hw[q] - m.r;
      if (m.u > lim) { m.u = lim; if (m.vu > 0) m.vu *= -0.45; }
      if (m.u < -lim) { m.u = -lim; if (m.vu < 0) m.vu *= -0.45; }
      if (m.s < 1) { m.s = 1; m.vs = Math.abs(m.vs); }
      if (m.s > c.length - 2) { m.s = c.length - 2; m.vs = 0; }
    }
    // 같은 순간에 들어온 구슬은 더 깊이 들어간 쪽이 먼저입니다.
    for (let i = n - 1; i >= 0; i--) {
      const m = all[i];
      if (m.out || m.s < c.finish) continue;
      m.out = true; this.finished.push(m);
      this.live = all.filter(a => !a.out);
      if (!this.done) this.judge();
    }
    this.live = all.filter(a => !a.out);
  }
  judge() {
    const uniq = list => { const s = new Set(); return list.filter(m => !s.has(m.id) && s.add(m.id)); };
    const res = uniq(this.mode === 'last' ? this.live.slice().sort((a, b) => a.s - b.s) : this.finished);
    if (this.mode === 'last' ? res.length <= this.want : res.length >= this.want) {
      this.winners = res; this.done = true;
    } else if (this.mode !== 'last') this.winners = res;
  }
  ranking() { return this.finished.concat(this.live.slice().sort((a, b) => b.s - a.s)); }
  runToEnd(limit = 240) { while (!this.done && this.t < limit) this.step(); return this.done; }
}

/* ---------- 명단 ---------- */
export function parseNames(text) {
  const people = [];
  for (const raw of text.split(/[\n,]/)) {
    let name = raw.trim(), tickets = 1;
    const m = name.match(/^(.*\S)\s*\*\s*(\d{1,3})$/);
    if (m) { name = m[1]; tickets = Math.min(50, Math.max(1, +m[2])); }
    if (name) people.push({ id: people.length, name: name.slice(0, 40), tickets });
  }
  return people;
}
// 구슬이 100개를 넘으면 전체에서 균등하게 섞어 100개만 출발시킵니다.
export function drawEntries(people, winners, rand) {
  const all = [];
  people.forEach((p, i) => { for (let k = 0; k < p.tickets; k++) all.push({ id: p.id, name: p.name, color: i }); });
  if (all.length <= MAX_MARBLES) return { entries: all, total: all.length };
  const mixed = shuffle(all, rand), entries = mixed.slice(0, MAX_MARBLES), ids = new Set(entries.map(e => e.id));
  for (let i = MAX_MARBLES; ids.size < winners && i < mixed.length; i++) {
    if (ids.has(mixed[i].id)) continue;
    const seen = new Set();
    const dup = entries.findIndex(e => seen.has(e.id) || !seen.add(e.id));
    entries[dup] = mixed[i]; ids.add(mixed[i].id);
  }
  return { entries, total: all.length };
}
