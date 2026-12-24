// 또르르 추첨 - 물리 엔진과 코스 (화면과 분리되어 있어 Node에서도 실행됩니다)
export const W = 600, L = 24, R = 576, STEP = 1 / 240, MAX_MARBLES = 100;
const G = 460, VMAX = 520, WALL = 5;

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

/* ---------- 코스 조각: 각 함수는 y에서 시작해 다음 y를 돌려줍니다 ---------- */
const seg = (c, x1, y1, x2, y2, e = 0.35) => c.segs.push({ x1, y1, x2, y2, e });
const peg = (c, x, y, r = 8, e = 0.55) => c.pegs.push({ x, y, r, e });
const spin = (c, x, y, len, w, arms = 2) => c.spins.push({ x, y, len, w, arms });

const parts = {
  pins(c, y, rows = 8) {
    for (let i = 0; i < rows; i++)
      for (let x = L + (i % 2 ? 34 : 68); x < R - 20; x += 69) peg(c, x, y + 40 + i * 58);
    return y + rows * 58 + 50;
  },
  slopes(c, y, n = 5) {
    for (let i = 0; i < n; i++) {
      const top = y + 30 + i * 135;
      if (i % 2) seg(c, R, top, L + 92, top + 88);
      else seg(c, L, top, R - 92, top + 88);
    }
    return y + n * 135 + 50;
  },
  mills(c, y, rows = 3) {
    for (let i = 0; i < rows; i++) {
      const yy = y + 100 + i * 175, w = 2 + i * 0.35;
      if (i % 2) { spin(c, 205, yy, 74, w); spin(c, 395, yy, 74, -w); }
      else { spin(c, 110, yy, 62, w); spin(c, 300, yy, 74, -w); spin(c, 490, yy, 62, w); }
    }
    return y + rows * 175 + 50;
  },
  funnel(c, y) {
    seg(c, L, y + 30, 238, y + 175); seg(c, R, y + 30, 362, y + 175);
    spin(c, 300, y + 285, 66, 3, 2);
    return y + 400;
  },
  bumpers(c, y) {
    [[150, 60], [450, 60], [300, 150], [120, 240], [480, 240], [300, 330]]
      .forEach(([x, d]) => peg(c, x, y + 40 + d, 32, 1.25));
    return y + 430;
  },
  sliders(c, y, n = 3) {
    for (let i = 0; i < n; i++)
      c.slides.push({ x: 300, y: y + 70 + i * 120, half: 105, amp: 165, w: 1.5 + i * 0.3, ph: i * 2.1 });
    return y + n * 120 + 60;
  },
  chimney(c, y) {
    seg(c, L, y + 20, 200, y + 130); seg(c, R, y + 20, 400, y + 130);
    seg(c, 200, y + 130, 200, y + 430); seg(c, 400, y + 130, 400, y + 430);
    c.fans.push({ x1: 205, x2: 395, y1: y + 130, y2: y + 430, on: 1.3, off: 1.9 });
    return y + 480;
  },
  split(c, y) {
    seg(c, 300, y + 30, 150, y + 140); seg(c, 300, y + 30, 450, y + 140);
    seg(c, L, y + 175, 215, y + 270); seg(c, R, y + 175, 385, y + 270);
    peg(c, 300, y + 250, 22, 1.1);
    return y + 340;
  },
};

export const COURSES = [
  { id: 'pins', name: '콩콩 핀밭', note: '촘촘한 핀 사이로 튀는 기본 코스', plan: [['pins', 9], ['bumpers'], ['funnel'], ['pins', 8], ['split'], ['mills', 2], ['pins', 6], ['funnel']] },
  { id: 'mills', name: '빙글 풍차', note: '도는 날개가 순위를 휘젓습니다', plan: [['mills', 3], ['split'], ['pins', 5], ['mills', 4], ['funnel'], ['bumpers'], ['mills', 3], ['split']] },
  { id: 'slopes', name: '갈지자 비탈', note: '길게 줄지어 구르는 추격전', plan: [['slopes', 4], ['sliders', 3], ['bumpers'], ['slopes', 3], ['split']] },
  { id: 'wind', name: '바람 굴뚝', note: '선두가 바람에 다시 떠오릅니다', plan: [['pins', 5], ['chimney'], ['bumpers'], ['sliders', 3], ['chimney'], ['mills', 2], ['pins', 5], ['chimney']] },
  { id: 'mix', name: '뒤죽박죽', note: '할 때마다 새로 조립되는 코스', plan: null },
];

export function buildCourse(id, seed = 1) {
  const def = COURSES.find(c => c.id === id) || COURSES[0];
  const c = { id: def.id, name: def.name, segs: [], pegs: [], spins: [], slides: [], fans: [] };
  const plan = def.plan || shuffle(Object.keys(parts), rng(seed ^ 0x51ab)).slice(0, 6).map(k => [k]);
  let y = 330;
  for (const [k, n] of plan) y = parts[k](c, y, n);
  c.finish = y + 90;
  c.length = c.finish + 260;
  seg(c, L, -900, L, c.length); seg(c, R, -900, R, c.length);
  c.buckets = new Map();
  const put = (o, a, b) => {
    for (let i = Math.floor((a - 30) / 100); i <= Math.floor((b + 30) / 100); i++) {
      if (!c.buckets.has(i)) c.buckets.set(i, []);
      c.buckets.get(i).push(o);
    }
  };
  for (const s of c.segs) put(s, Math.min(s.y1, s.y2), Math.max(s.y1, s.y2));
  for (const p of c.pegs) put(p, p.y - p.r, p.y + p.r);
  return c;
}

/* ---------- 경주 ---------- */
// entries: [{id, name}] 구슬 하나당 한 항목. 같은 id는 같은 참가자입니다.
export class Race {
  constructor(entries, { course = 'pins', seed = 1, winners = 1, mode = 'first' } = {}) {
    this.seed = seed; this.rand = rng(seed); this.mode = mode;
    this.want = Math.min(winners, new Set(entries.map(e => e.id)).size);
    this.course = buildCourse(course, seed);
    this.t = 0; this.done = false; this.finished = []; this.winners = []; this.hits = 0;
    const n = entries.length, r = n > 60 ? 9.5 : n > 25 ? 11 : 13;
    const cols = Math.min(n, Math.floor((R - L - 30) / (r * 2 + 4)));
    // 출발 자리를 무작위로 섞으므로 이름을 적은 순서는 결과에 영향을 주지 않습니다.
    this.marbles = shuffle(entries, this.rand).map((e, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols);
      return {
        id: e.id, name: e.name, color: e.color ?? 0, r,
        x: 300 + (i % cols - (inRow - 1) / 2) * (r * 2 + 4) + (this.rand() - 0.5) * 2,
        y: 280 - row * (r * 2 + 4), vx: (this.rand() - 0.5) * 60, vy: 0,
        rot: 0, best: -1e9, bestT: 0, kicks: 0, ghost: 0, out: false,
      };
    });
    this.live = this.marbles.slice();
  }
  hit(m, px, py, rad, e, sx = 0, sy = 0) {
    let dx = m.x - px, dy = m.y - py;
    const min = m.r + rad, d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2) || 0.001;
    dx /= d; dy /= d;
    m.x = px + dx * min; m.y = py + dy * min;
    const rvx = m.vx - sx, rvy = m.vy - sy, vn = rvx * dx + rvy * dy;
    if (vn >= 0) return;
    if (vn < -140) this.hits++;
    const vt = -rvx * dy + rvy * dx, k = -(1 + (vn < -40 ? e : 0)) * vn;
    m.vx += dx * k + dy * vt * 0.004; m.vy += dy * k - dx * vt * 0.004;
  }
  hitSeg(m, s, sx, sy, w = 0, cx = 0, cy = 0) {
    const ex = s.x2 - s.x1, ey = s.y2 - s.y1;
    let u = ((m.x - s.x1) * ex + (m.y - s.y1) * ey) / (ex * ex + ey * ey);
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const px = s.x1 + ex * u, py = s.y1 + ey * u;
    this.hit(m, px, py, WALL, s.e, sx - w * (py - cy), sy + w * (px - cx));
  }
  step() {
    if (this.done) return;
    const c = this.course, dt = STEP, t = (this.t += dt), live = this.live;
    for (const m of live) {
      m.vy += G * dt;
      for (const f of c.fans)
        if (m.x > f.x1 && m.x < f.x2 && m.y > f.y1 && m.y < f.y2 && t % (f.on + f.off) < f.on) m.vy -= 900 * dt;
      m.vx *= 0.9995; m.vy *= 0.9995;
      const v = Math.hypot(m.vx, m.vy);
      if (v > VMAX) { m.vx *= VMAX / v; m.vy *= VMAX / v; }
      m.x += m.vx * dt; m.y += m.vy * dt; m.rot += m.vx * dt / m.r;
      // 끼임 방지: 오래 못 내려가면 툭 쳐 주고, 그래도 안 되면 잠깐 통과시킵니다.
      if (m.y > m.best + 14) { m.best = m.y; m.bestT = t; }
      else if (t - m.bestT > 3) {
        m.bestT = t; m.kicks++;
        m.vx = (this.rand() - 0.5) * 520; m.vy = -160 - this.rand() * 160;
        if (m.kicks % 3 === 0) m.ghost = t + 0.4;
      }
    }
    live.sort((a, b) => a.y - b.y);
    for (let i = 0; i < live.length; i++) {
      const a = live[i];
      for (let j = i + 1; j < live.length && live[j].y - a.y < a.r * 2; j++) {
        const b = live[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, min = a.r + b.r;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.001, nx = dx / d, ny = dy / d, p = (min - d) / 2;
        a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) { const k = vn * 0.8; a.vx += nx * k; a.vy += ny * k; b.vx -= nx * k; b.vy -= ny * k; }
      }
    }
    for (const m of live) {
      if (m.ghost < t) {
        for (const o of c.buckets.get(Math.floor(m.y / 100)) || [])
          o.r ? this.hit(m, o.x, o.y, o.r, o.e) : this.hitSeg(m, o, 0, 0);
        for (const s of c.spins) {
          if (Math.abs(m.y - s.y) > s.len + 20 || Math.abs(m.x - s.x) > s.len + 20) continue;
          for (let k = 0; k < s.arms; k++) {
            const a = s.w * t + k * Math.PI / s.arms, ax = Math.cos(a) * s.len, ay = Math.sin(a) * s.len;
            this.hitSeg(m, { x1: s.x - ax, y1: s.y - ay, x2: s.x + ax, y2: s.y + ay, e: 0.3 }, 0, 0, s.w, s.x, s.y);
          }
        }
        for (const s of c.slides) {
          if (Math.abs(m.y - s.y) > 24) continue;
          const x = slideX(s, t);
          this.hitSeg(m, { x1: x - s.half, y1: s.y, x2: x + s.half, y2: s.y, e: 0.3 }, Math.cos(s.w * t + s.ph) * s.amp * s.w, 0);
        }
      }
      if (m.x < L + m.r + WALL) { m.x = L + m.r + WALL; m.vx = Math.abs(m.vx) * 0.5; }
      if (m.x > R - m.r - WALL) { m.x = R - m.r - WALL; m.vx = -Math.abs(m.vx) * 0.5; }
    }
    // 같은 순간에 들어온 구슬은 더 깊이 들어간 쪽이 먼저입니다.
    for (let i = live.length - 1; i >= 0 && !this.done; i--) {
      const m = live[i];
      if (m.y < c.finish) continue;
      m.out = true; m.time = t; this.finished.push(m); live.splice(i, 1);
      this.judge();
    }
  }
  judge() {
    const uniq = list => { const s = new Set(); return list.filter(m => !s.has(m.id) && s.add(m.id)); };
    const res = uniq(this.mode === 'last' ? this.live.slice().sort((a, b) => a.y - b.y) : this.finished);
    if (this.mode === 'last' ? res.length <= this.want : res.length >= this.want) {
      this.winners = res; this.done = true;
    } else if (this.mode !== 'last') this.winners = res;
  }
  ranking() { return this.finished.concat(this.live.slice().sort((a, b) => b.y - a.y)); }
  runToEnd(limit = 240) { while (!this.done && this.t < limit) this.step(); return this.done; }
}
export const slideX = (s, t) => s.x + Math.sin(s.w * t + s.ph) * s.amp;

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
