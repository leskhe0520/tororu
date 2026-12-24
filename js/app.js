import { W, L, R, STEP, COURSES, Race, slideX, parseNames, drawEntries } from './engine.js';
import { loadComments } from './youtube.js';

const $ = id => document.getElementById(id);
const cv = $('view'), g = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
// 명단 추리기에는 암호학적 난수를 씁니다.
const secure = () => newSeed() / 4294967296;
const paint = i => `hsl(${(i * 137.5 + 8) % 360} 85% ${62 + (i % 3) * 7}%)`;

let race, last, running = false, speed = 1, cam = 0, start = 0, prev = 0, acc = 0, previewSeed = newSeed();

/* ---------- 입력 ---------- */
$('courses').innerHTML = COURSES.map((c, i) =>
  `<label><input type="radio" name="course" value="${c.id}" ${i ? '' : 'checked'}><span>${c.name}<small>${c.note}</small></span></label>`).join('');
let saved = null;
try { saved = sessionStorage.getItem('tororu.names'); } catch {}
$('names').value = saved ?? '하늘\n바다\n구름\n노을\n이슬\n바람\n햇살\n별빛';
const pick = name => $('setup').elements[name].value;
const count = () => Math.min(20, Math.max(1, Math.floor(+$('winners').value) || 1));

function refresh() {
  const people = parseNames($('names').value), marbles = people.reduce((a, p) => a + p.tickets, 0);
  $('total').textContent = `${people.length}명` + (marbles > people.length ? `, 구슬 ${marbles}개` : '');
  try { sessionStorage.setItem('tororu.names', $('names').value); } catch {}
  if (!running) race = new Race(drawEntries(people, 1, secure).entries, { course: pick('course'), seed: previewSeed });
}
$('names').oninput = refresh;
$('courses').onchange = () => { cam = 0; refresh(); };
const setCount = v => { $('winners').value = Math.min(20, Math.max(1, v)); };
$('less').onclick = () => setCount(count() - 1);
$('more').onclick = () => setCount(count() + 1);
$('winners').onchange = () => setCount(count());
$('clear').onclick = () => { $('names').value = ''; refresh(); $('names').focus(); };
$('dedupe').onclick = () => {
  const seen = new Set();
  $('names').value = parseNames($('names').value).filter(p => !seen.has(p.name) && seen.add(p.name))
    .map(p => p.tickets > 1 ? `${p.name}*${p.tickets}` : p.name).join('\n');
  refresh();
};

/* ---------- 경주 진행 ---------- */
$('setup').onsubmit = e => { e.preventDefault(); begin(); };
function begin() {
  const people = parseNames($('names').value), winners = count();
  const err = people.length < 2 ? '참가자를 두 명 이상 적어 주세요.'
    : winners >= people.length ? `당첨 인원은 참가자(${people.length}명)보다 적어야 합니다.` : '';
  $('error').textContent = err;
  if (err) return;
  const { entries, total } = drawEntries(people, winners, secure);
  launch({ people, entries, total, opt: { course: pick('course'), seed: newSeed(), winners, mode: pick('mode') } });
}
function launch(setup) {
  last = setup;
  race = new Race(setup.entries, setup.opt);
  running = true; cam = 0; acc = 0; start = performance.now(); nextRank = 0; heard = 0;
  document.body.classList.add('racing');
  $('setup').inert = true;
  $('skip').focus({ preventScroll: true });
  if ($('sound').checked) audio();
}
function reset() {
  running = false;
  document.body.classList.remove('racing');
  $('setup').inert = false; $('count').textContent = '';
  previewSeed = newSeed(); cam = 0; refresh();
}
$('speed').onclick = () => { speed = speed === 3 ? 1 : speed + 1; $('speed').textContent = speed + '배속'; };
$('stop').onclick = reset;
$('skip').onclick = () => { start = -1e9; race.runToEnd(); };

function finish() {
  running = false;
  const w = race.winners, lastMode = race.mode === 'last';
  $('resTitle').textContent = lastMode ? '꼴찌로 당첨!' : '당첨!';
  $('winList').className = w.length > 5 ? 'many' : '';
  $('winList').replaceChildren(...w.map(m => {
    const li = document.createElement('li'), i = document.createElement('i');
    i.style.background = paint(m.color); li.append(i, m.name); return li;
  }));
  const n = last.people.length;
  $('resNote').textContent = `${n}명 중 ${w.length}명, ${race.course.name}` + (last.total > last.entries.length ? `. 구슬 ${last.total}개 중 ${last.entries.length}개를 무작위로 골라 출발했습니다.` : '');
  $('without').hidden = n - w.length < 2;
  $('copy').textContent = '결과 복사';
  $('result').showModal(); $('close').focus();
  if ($('sound').checked) [523, 659, 784, 1047].forEach((f, i) => tone(f, .25, i * .12));
}
$('copy').onclick = async () => {
  const text = `또르르 추첨 결과\n${race.winners.map((m, i) => `${i + 1}. ${m.name}`).join('\n')}\n(${$('resNote').textContent})`;
  try { await navigator.clipboard.writeText(text); $('copy').textContent = '복사했습니다'; }
  catch { $('copy').textContent = '복사하지 못했습니다'; }
};
$('close').onclick = () => $('result').close();
let keep = false;
$('result').onclose = () => { if (!keep) reset(); keep = false; };
$('replay').onclick = () => { keep = true; $('result').close(); launch(last); };
$('without').onclick = () => {
  const out = new Set(race.winners.map(m => m.id));
  $('names').value = last.people.filter(p => !out.has(p.id)).map(p => p.tickets > 1 ? `${p.name}*${p.tickets}` : p.name).join('\n');
  setCount(Math.min(count(), last.people.length - out.size - 1));
  keep = true; $('result').close(); reset(); begin();
};

/* ---------- 소리 ---------- */
let ac, heard = 0, lastTick = 0;
function audio() { try { ac ??= new AudioContext(); ac.resume(); } catch {} }
function tone(f, len, delay = 0, vol = .12) {
  if (!ac) return;
  const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + delay;
  o.type = 'triangle'; o.frequency.value = f;
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(v).connect(ac.destination); o.start(t); o.stop(t + len);
}

/* ---------- 그리기 ---------- */
let vw = 0, vh = 0, nextRank = 0;
new ResizeObserver(() => {
  const d = Math.min(2, devicePixelRatio || 1);
  vw = cv.clientWidth; vh = cv.clientHeight; cv.width = vw * d; cv.height = vh * d; g.setTransform(d, 0, 0, d, 0, 0);
}).observe(cv);
const line = (x1, y1, x2, y2, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

function draw(now) {
  const c = race.course, s = Math.min(vw / W, 1.35), high = vh / s, t = running ? race.t : now / 1000;
  if (running) {
    const focus = race.mode === 'last' && race.live.length < Math.max(4, race.want + 3)
      ? race.live[0] : race.live[race.live.length - 1];
    if (focus) cam += (Math.min(c.length - high, Math.max(0, focus.y - high * .55)) - cam) * .07;
  } else if (!$('result').open) cam = calm ? 0 : Math.max(0, c.length - high) * (.5 - .5 * Math.cos(Math.max(0, now - 1500) / 14000));
  g.fillStyle = '#0b3b40'; g.fillRect(0, 0, vw, vh);
  g.save(); g.translate((vw - W * s) / 2, 0); g.scale(s, s); g.translate(0, -cam);
  const top = cam - 60, bot = cam + high + 60, see = (a, b = a) => b > top && a < bot;
  g.fillStyle = '#125059'; g.fillRect(L, top, R - L, high + 120);
  g.lineCap = 'round';
  for (let y = Math.ceil(top / 200) * 200; y < bot; y += 200) if (y > 330 && y < c.finish) {
    g.fillStyle = '#ffffff30'; g.font = '700 13px "Noto Sans KR",sans-serif'; g.textAlign = 'right';
    g.fillText(`${Math.round((c.finish - y) / 10)}m`, R - 12, y);
  }
  for (const f of c.fans) if (see(f.y1, f.y2)) {
    const on = t % (f.on + f.off) < f.on;
    g.fillStyle = on ? '#9fe8e055' : '#9fe8e014'; g.fillRect(f.x1, f.y1, f.x2 - f.x1, f.y2 - f.y1);
    for (let i = 0; i < 9; i++) {
      const y = f.y2 - ((i * 34 + (on ? t * 260 : 0)) % (f.y2 - f.y1)), x = f.x1 + 25 + (i * 67) % 145;
      line(x, y, x, y + (on ? 24 : 5), 3, on ? '#e8fffb' : '#e8fffb50');
    }
  }
  for (const o of c.segs) if (see(Math.min(o.y1, o.y2), Math.max(o.y1, o.y2))) line(o.x1, o.y1, o.x2, o.y2, 10, '#ffd23f');
  for (const p of c.pegs) if (see(p.y)) { disc(p.x, p.y, p.r, p.r > 20 ? '#f0405a' : '#fff8dc'); if (p.r > 20) disc(p.x, p.y, p.r * .55, '#fff8dc'); }
  for (const o of c.slides) if (see(o.y)) { const x = slideX(o, t); line(L + 8, o.y, R - 8, o.y, 2, '#ffffff30'); line(x - o.half, o.y, x + o.half, o.y, 10, '#ff8b3d'); }
  for (const o of c.spins) if (see(o.y - 80, o.y + 80)) {
    for (let k = 0; k < o.arms; k++) {
      const a = o.w * t + k * Math.PI / o.arms, x = Math.cos(a) * o.len, y = Math.sin(a) * o.len;
      line(o.x - x, o.y - y, o.x + x, o.y + y, 10, '#ff8b3d');
    }
    disc(o.x, o.y, 9, '#08292d');
  }
  if (see(c.finish)) {
    for (let i = 0; i < 24; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#08292d'; g.fillRect(L + i * 23, c.finish + j * 14, 23, 14); }
    g.fillStyle = '#fff'; g.font = '34px Jua,sans-serif'; g.textAlign = 'center'; g.fillText('도착', 300, c.finish + 74);
  }
  const order = race.live, few = order.length <= 30;
  order.forEach((m, i) => {
    if (!see(m.y)) return;
    disc(m.x, m.y, m.r, paint(m.color));
    g.save(); g.translate(m.x, m.y); g.rotate(m.rot); g.strokeStyle = '#ffffffc0'; g.lineWidth = m.r * .32;
    g.beginPath(); g.arc(0, m.r * .9, m.r * .95, -2.5, -.64); g.stroke(); g.restore();
    disc(m.x - m.r * .35, m.y - m.r * .4, m.r * .2, '#fff');
    if (few || i >= order.length - 10) {
      const name = m.name.length > 10 ? m.name.slice(0, 9) + '…' : m.name;
      g.font = `700 ${Math.max(14, 12 / s)}px "Noto Sans KR",sans-serif`; g.textAlign = 'center'; g.lineWidth = 4; g.lineJoin = 'round';
      g.strokeStyle = '#08292d'; g.strokeText(name, m.x, m.y - m.r - 6); g.fillStyle = '#fff'; g.fillText(name, m.x, m.y - m.r - 6);
    }
  });
  g.restore();
}
function showRank() {
  const r = race.ranking(), win = new Set(race.winners.map(m => m.id));
  const list = race.mode === 'last' ? r.slice(-8).map((m, i) => [r.length - Math.min(8, r.length) + i + 1, m]) : r.slice(0, 8).map((m, i) => [i + 1, m]);
  $('rank').replaceChildren(...list.map(([n, m]) => {
    const li = document.createElement('li'), dot = document.createElement('i'), s = document.createElement('span');
    dot.style.background = paint(m.color); s.textContent = m.name; if (win.has(m.id)) li.className = 'in';
    li.append(n, dot, s); return li;
  }));
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - prev) / 1000); prev = now;
  if (running) {
    const wait = 3 - (now - start) / 1000;
    $('count').textContent = wait > 0 ? Math.ceil(wait) : wait > -.6 && !race.done ? '출발!' : '';
    if (wait <= 0) {
      acc += dt * speed;
      while (acc >= STEP && !race.done) { race.step(); acc -= STEP; }
      if (ac && $('sound').checked && race.hits > heard && now - lastTick > 55) { tone(500 + Math.random() * 700, .05, 0, .04); lastTick = now; }
      heard = race.hits;
    }
    if (now > nextRank || race.done) { showRank(); nextRank = now + 150; }
  }
  draw(now);
  if (running && race.done) finish();
}

/* ---------- 유튜브 ---------- */
$('openYt').onclick = () => { $('ytMsg').textContent = ''; $('yt').showModal(); };
$('ytClose').onclick = () => $('yt').close();
$('ytForm').onsubmit = async e => {
  e.preventDefault(); $('ytLoad').disabled = true;
  try {
    const names = await loadComments({
      url: $('ytUrl').value, key: $('ytKey').value.trim(), word: $('ytWord').value.trim(), once: $('ytOnce').checked,
      progress: n => { $('ytMsg').textContent = `댓글 ${n}개를 읽었습니다…`; },
    });
    if (names.length) { $('names').value = names.join('\n'); refresh(); $('yt').close(); }
    else $('ytMsg').textContent = '조건에 맞는 댓글이 없습니다.';
  } catch (err) { $('ytMsg').textContent = err.message; }
  $('ytLoad').disabled = false;
};

refresh();
requestAnimationFrame(frame);
