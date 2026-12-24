import { STEP, COURSES, Race, parseNames, drawEntries } from './engine.js';
import { createView, css as paint } from './view.js';
import { loadComments } from './youtube.js';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
// 명단 추리기에는 암호학적 난수를 씁니다.
const secure = () => newSeed() / 4294967296;

let view = null;
try { view = createView($('view'), $('labels'), calm); }
catch { $('noGl').hidden = false; }
let race, last, running = false, speed = 1, start = 0, prev = 0, acc = 0, previewSeed = newSeed();

/* ---------- 입력 ---------- */
$('courses').innerHTML = COURSES.map((c, i) =>
  `<label><input type="radio" name="course" value="${c.id}" ${i ? '' : 'checked'}><span><img src="assets/${c.id}.jpg" alt="" width="480" height="270"><b>${c.name}</b><small>${c.note}</small></span></label>`).join('');
let saved = null;
try { saved = sessionStorage.getItem('tororu.names'); } catch {}
$('names').value = saved ?? '하늘\n바다\n구름\n노을\n이슬\n바람\n햇살\n별빛';
const pick = name => $('setup').elements[name].value;
const count = () => Math.min(20, Math.max(1, Math.floor(+$('winners').value) || 1));

function refresh() {
  const people = parseNames($('names').value), marbles = people.reduce((a, p) => a + p.tickets, 0);
  $('total').textContent = `${people.length}명` + (marbles > people.length ? `, 구슬 ${marbles}개` : '');
  try { sessionStorage.setItem('tororu.names', $('names').value); } catch {}
  if (running) return;
  race = new Race(drawEntries(people, 1, secure).entries, { course: pick('course'), seed: previewSeed });
  view?.setRace(race, previewSeed);
}
$('names').oninput = refresh;
$('courses').onchange = refresh;
$('quality').onchange = () => view?.quality($('quality').value);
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
  view?.setRace(race, setup.opt.seed);
  running = true; doneAt = 0; acc = 0; start = performance.now(); nextRank = 0; heard = 0;
  document.body.classList.add('racing'); $('veil').classList.remove('on');
  $('setup').inert = true;
  $('skip').focus({ preventScroll: true });
  if ($('sound').checked) audio();
}
function reset() {
  running = false;
  document.body.classList.remove('racing');
  $('setup').inert = false; $('count').textContent = '';
  previewSeed = newSeed(); refresh();
}
$('speed').onclick = () => { speed = speed === 3 ? 1 : speed + 1; $('speed').textContent = speed + '배속'; };
$('stop').onclick = reset;
$('skip').onclick = () => { start = -1e9; race.runToEnd(); if (!doneAt) { doneAt = -1e9; } };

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
  document.body.classList.add('podium'); $('result').showModal(); $('close').focus();
}
$('copy').onclick = async () => {
  const text = `또르르 추첨 결과\n${race.winners.map((m, i) => `${i + 1}. ${m.name}`).join('\n')}\n(${$('resNote').textContent})`;
  try { await navigator.clipboard.writeText(text); $('copy').textContent = '복사했습니다'; }
  catch { $('copy').textContent = '복사하지 못했습니다'; }
};
$('close').onclick = () => $('result').close();
let keep = false;
$('result').onclose = () => { document.body.classList.remove('podium'); if (!keep) reset(); keep = false; };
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
let bus;
function tone(f, len, delay = 0, vol = .12) {   // 유리 울림: 배음 셋에 짧은 잔향
  if (!ac) return;
  if (!bus) {
    bus = ac.createGain(); const wet = ac.createConvolver(), n = ac.sampleRate * 1.4, buf = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.5; }
    wet.buffer = buf; const g = ac.createGain(); g.gain.value = .35; bus.connect(ac.destination); bus.connect(wet).connect(g).connect(ac.destination);
  }
  const t = ac.currentTime + delay;
  [[1, 1], [2.76, .45], [5.4, .18]].forEach(([k, a]) => { const o = ac.createOscillator(), v = ac.createGain(); o.frequency.value = f * k; v.gain.setValueAtTime(vol * a, t); v.gain.exponentialRampToValueAtTime(.0004, t + len * (1.6 - k * .2)); o.connect(v).connect(bus); o.start(t); o.stop(t + len * 1.6); });
}

let nextRank = 0, doneAt = 0;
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
  let mode = 'preview';
  if (running) {
    const wait = 3 - (now - start) / 1000;
    mode = wait > 0 ? 'ready' : 'race';
    const text = wait > 0 ? String(Math.ceil(wait)) : wait > -.7 && !race.done ? '출발!' : '';
    if ($('count').textContent !== text) $('count').textContent = text;
    if (wait <= 0) {
      // 당첨이 갈리는 순간에는 잠깐 느리게 보여 줍니다. 물리 계산 자체는 같습니다.
      const rest = race.course.finish - (race.mode === 'last' ? race.live[0]?.s : race.live[race.live.length - 1]?.s);
      const slow = !calm && !race.done && rest < 7 && (race.mode === 'last' ? race.live.length <= race.want + 2 : race.winners.length < race.want) ? .4 : 1;
      acc += dt * speed * slow;
      while (acc >= STEP) { race.step(); acc -= STEP; }
      if (ac && $('sound').checked && race.hits > heard && now - lastTick > 55) { tone(1500 + Math.random() * 1700, .13, 0, .02); lastTick = now; }
      heard = race.hits;
    }
    if (now > nextRank) { showRank(); nextRank = now + 150; }
    if (race.done && doneAt <= 0) { const quick = doneAt < 0; doneAt = now + (quick ? 300 : 2200); view?.celebrate(); showRank(); if ($('sound').checked) [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 1.3, i * .13, .08)); }
    if (race.done && now > doneAt - 450) $('veil').classList.add('on');
    if (race.done && now > doneAt) { view?.podium(race.winners); finish(); mode = view ? 'podium' : 'race'; setTimeout(() => $('veil').classList.remove('on'), 60); }
  } else if ($('result').open) mode = 'podium';
  if (document.visibilityState === 'visible') view?.frame(now, dt, mode, running && mode === 'race' ? acc : 0);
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

// 글꼴이 준비된 뒤 그려야 트랙의 글자가 제 모양으로 나옵니다.
await Promise.race([document.fonts?.load('700 40px "Gowun Batang"', '출발도착').catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
refresh();
$('loading').remove();
requestAnimationFrame(frame);
if (location.hash === '#debug') globalThis.tororu = { get race() { return race; }, get view() { return view; } };
