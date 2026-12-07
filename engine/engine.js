// 스토리 지도 엔진 — 지도(data/maps) + 인물(data/characters.json) + 회차 대본(data/episodes)을 읽어 재생한다.
// 회차는 주소 해시로 고른다: index.html#sg-01 (기본 sg-01)
{
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg', svg = $('map');
const el = (t, a = {}, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };

let M, CH, EP, IDX = [];             // 지도, 인물, 회차, 회차 목록(data/episodes/index.json)
// 녹화 모드(?rec=1): 탭 없이 저절로 재생. "reel":true 비트만 보여 주고 나머지는 즉시 실행(FAST). ?rec=all 이면 전부.
const REC = new URLSearchParams(location.search).get('rec'); let FAST = false;
const cells = {}, cellXY = {}, cellState = {}, tokens = [], fires = {};
let vb = { cx: 328, cy: 297, w: 660 }, camAnim = null, clipN = 0;
let fxg, tkg;

// ---------- 지도 ----------
function drawMap() {
  el('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: '#c3cfca' });
  el('path', { d: M.land, fill: '#d9ccb0', stroke: '#a89878', 'stroke-width': .6 });
  el('path', { d: M.outer, fill: '#e2d6bb', stroke: '#b3a283', 'stroke-width': .5 });
  const gc = el('g'), base = CH.sides.han.land;
  M.cmd.forEach(c => { const p = el('path', { d: c.d, class: 'cell' }, gc); p.style.fill = base;
    const t = document.createElementNS(NS, 'title'); t.textContent = c.n; p.appendChild(t);
    cells[c.id] = p; cellXY[c.id] = [c.x, c.y]; cellState[c.id] = 'han'; });
  M.rivers.forEach(r => el('path', { d: r.d, class: 'riv', 'stroke-width': r.w * .8 }));
  M.zhou.forEach(z => el('path', { d: z.d, class: 'zhou' }));
  const zl = el('g'); M.zhou.forEach(z => { const t = el('text', { x: z.x, y: z.y, class: 'zl' }, zl); t.textContent = z.n; });
  fxg = el('g'); const cityg = el('g'); tkg = el('g');
  ['luoyang'].forEach(k => { const p = M.places[k]; if (!p) return; const g = el('g', { class: 'city' }, cityg);
    el('circle', { cx: p.xy[0], cy: p.xy[1], r: 3.5 }, g); const t = el('text', { x: p.xy[0] + 6, y: p.xy[1] + 3.5 }, g); t.textContent = p.n; });
}

// ---------- 좌표 ----------
function pos(a) {
  if (Array.isArray(a)) return a;
  if (typeof a === 'string') { const p = M.places[a]; if (!p) throw new Error('장소 없음: ' + a); return p.xy; }
  if (a.tok) { const t = TK(a.tok); return [t.x + (a.dx || 0), t.y + (a.dy || 0)]; }
  if (a.place) { const p = pos(a.place); return [p[0] + (a.dx || 0), p[1] + (a.dy || 0)]; }
  throw new Error('좌표 해석 실패');
}

// ---------- 카메라 ----------
function applyVB() {
  const r = svg.getBoundingClientRect(), h = vb.w * r.height / Math.max(1, r.width);
  svg.setAttribute('viewBox', `${vb.cx - vb.w / 2} ${vb.cy - h / 2} ${vb.w} ${h}`);
  const s = 1.05 * vb.w / Math.max(1, r.width); tokens.forEach(t => t.redraw(s));
}
function cam(cx, cy, w, ms = 1000) {
  const f = { ...vb }, t0 = performance.now(); cancelAnimationFrame(camAnim);
  return new Promise(res => { const st = t => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    vb = { cx: f.cx + (cx - f.cx) * e, cy: f.cy + (cy - f.cy) * e, w: f.w + (w - f.w) * e }; applyVB();
    if (k < 1) camAnim = requestAnimationFrame(st); else res(); }; camAnim = requestAnimationFrame(st); });
}

// ---------- 땅 ----------
const near = (p, r) => Object.keys(cellXY).filter(id => Math.hypot(cellXY[id][0] - p[0], cellXY[id][1] - p[1]) < r);
function paint(ids, f, origin) {
  const col = CH.sides[f].land;
  ids.forEach(id => { if (cellState[id] === f) return; cellState[id] = f;
    const d = origin ? Math.hypot(cellXY[id][0] - origin[0], cellXY[id][1] - origin[1]) * 9 : 0;
    cells[id].style.transitionDelay = d + 'ms'; cells[id].style.fill = col; });
  setTimeout(bar, 400);
}
function bar() {                     // 두 세력의 땅 비율. 둘 다 아닌 땅은 가운데 회색 칸
  const [a, b] = EP.bar, v = Object.values(cellState), pc = f => Math.round(v.filter(x => x === f).length / v.length * 100);
  const p = pc(a), q = b === 'han' ? 100 - p : pc(b), A = CH.sides[a], B = CH.sides[b];
  const set = (id, w, side, txt, col) => { const e = $(id); e.style.width = w + '%'; e.style.padding = w ? '' : '0'; e.style.background = side ? side.land : ''; e.style.color = col; e.textContent = txt; };
  set('b1', p, A, p > 8 ? `${A.n} ${p}%` : '', '#3a2600');
  set('b3', 100 - p - q, null, '', '');
  set('b2', q, B, q > 8 ? `${B.n} ${q}%` : '', '#3a2108');
}

// ---------- 장수 말 ----------
const TK = id => { const t = tokens.find(t => t.id === id); if (!t) throw new Error('말 없음: ' + id); return t; };
const IMG = k => `portraits/${k}.webp`;
function token({ id, char, at, pips = 0, size = 1, name }) {
  const c = CH.chars[char], side = CH.sides[c.side], ring = side.ring;
  const g = el('g', { class: 'tk' }, tkg), inner = el('g', { class: 'fall' }, g);
  const [x, y] = pos(at); const T = { id, char, g, inner, x, y, size, scale: 1 };
  el('ellipse', { cx: 0, cy: 19, rx: 15, ry: 4.5, fill: 'rgba(30,20,10,.35)' }, inner);
  el('path', { d: 'M-11,12 L11,12 L9,19 L-9,19Z', fill: '#5b4a38' }, inner);
  const rc = el('circle', { r: 17, fill: ring, stroke: '#fff', 'stroke-width': 1.5 }, inner); T.ring = ring;
  if (c.img) { const cid = 'c' + (clipN++); const cp = el('clipPath', { id: cid }, inner); el('circle', { r: 14.5 }, cp);
    el('image', { href: IMG(c.img), x: -14.5, y: -14.5, width: 29, height: 29, 'clip-path': `url(#${cid})`, preserveAspectRatio: 'xMidYMid slice' }, inner); }
  else { el('circle', { r: 14.5, fill: '#f3e9d6' }, inner); const t = el('text', { y: 6, 'text-anchor': 'middle', style: 'font:900 16px "Noto Serif KR",serif', fill: ring }, inner); t.textContent = c.ch; T.chT = t; }
  const nm = el('text', { class: 'nm', y: 31, stroke: ring }, inner); nm.textContent = name || c.n; T.nm = nm;
  T.setSide = f => { const r = CH.sides[f].ring; T.ring = r; rc.setAttribute('fill', r); nm.setAttribute('stroke', r); T.chT?.setAttribute('fill', r); T.setPips(T.n || 0); };
  T.pg = el('g', {}, inner);
  T.redraw = s => { T.scale = s; g.setAttribute('transform', `translate(${T.x},${T.y}) scale(${s * T.size})`); };
  T.setPips = n => { T.n = n; T.pg.innerHTML = ''; const w = n * 7; for (let i = 0; i < n; i++) el('rect', { x: -w / 2 + i * 7, y: -27, width: 5.5, height: 5.5, rx: 1, fill: T.ring, stroke: '#fff', 'stroke-width': .8 }, T.pg); };
  T.setPips(pips); tokens.push(T); T.redraw(1.05 * vb.w / svg.getBoundingClientRect().width);
  inner.style.transform = 'scale(0)'; requestAnimationFrame(() => requestAnimationFrame(() => inner.style.transform = ''));
  return T;
}
function walk(T, to, ms = 1400) {
  const f = [T.x, T.y], t0 = performance.now();
  return new Promise(res => { const st = t => { const k = Math.min(1, (t - t0) / ms), e = k * (2 - k);
    T.x = f[0] + (to[0] - f[0]) * e; T.y = f[1] + (to[1] - f[1]) * e - Math.abs(Math.sin(k * Math.PI * 6)) * 2.5; T.redraw(T.scale);
    if (k < 1) requestAnimationFrame(st); else { T.y = to[1]; T.redraw(T.scale); res(); } }; requestAnimationFrame(st); });
}
function focus(ids) { tokens.forEach(t => { if (t.hidden) return; t.g.style.transition = 'opacity .5s'; t.g.style.opacity = !ids || ids.includes(t.id) ? 1 : .28; }); }
function bang(T) { const t = el('text', { class: 'bang', x: T.x, y: T.y - 24 * T.scale }, fxg); t.textContent = '!'; t.style.transformOrigin = `${T.x}px ${T.y}px`; setTimeout(() => t.remove(), 1800); }
function burst(p, c = '#e9b52c') { el('circle', { cx: p[0], cy: p[1], r: 14, fill: 'none', stroke: c, 'stroke-width': 3, class: 'burst' }, fxg); }
function fire(p) { const g = el('g', {}, fxg); for (let i = 0; i < 9; i++) { const x = p[0] + (Math.random() - .5) * 46, y = p[1] + (Math.random() - .5) * 30;
  el('path', { class: 'fire', d: `M${x},${y}q-5,-6 0,-14q5,8 0,14z`, fill: i % 2 ? '#e0561f' : '#f2a23a', style: `animation-delay:${(i * .07).toFixed(2)}s` }, g); } return g; }

// ---------- 대사창 ----------
let typing = null, full = '';
function speaker(who) {
  if (who === 'narr') return { n: '해설', ch: '史' };
  if (who === 'quiz') return { n: '맞혀 보기', ch: '?' };
  const c = CH.chars[who]; if (!c) throw new Error('인물 없음: ' + who); return { n: c.n, img: c.img, ch: c.ch };
}
function say(who, html, { tip, chip } = {}) {
  const a = speaker(who), av = $('av'); $('wname').textContent = a.n;
  av.style.backgroundImage = a.img ? `url(${IMG(a.img)})` : ''; av.textContent = a.img ? '' : a.ch;
  const c = $('chip'); c.hidden = !chip; c.textContent = chip || '';
  document.querySelector('.dlg').classList.remove('tall');
  $('tip').style.display = tip ? 'block' : 'none'; $('tip').innerHTML = tip || ''; $('opts').style.display = 'none';
  clearInterval(typing); full = html; const plain = html.replace(/<[^>]+>/g, ''); let k = 0; $('say').textContent = '';
  typing = setInterval(() => { k++; $('say').textContent = plain.slice(0, k); if (k >= plain.length) { clearInterval(typing); typing = null; $('say').innerHTML = full; } }, REC ? 22 : 28);
}
function ask(q, opts, right, explain) {
  say('quiz', q); document.querySelector('.dlg').classList.add('tall');
  return new Promise(res => { const box = $('opts'); box.innerHTML = ''; box.style.display = 'flex';
    opts.forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${i + 1}. ${o}`;
      b.onclick = () => { [...box.children].forEach((x, j) => { x.disabled = true; if (j === right) x.classList.add('ok'); }); if (i !== right) b.classList.add('no');
        $('tip').style.display = 'block'; $('tip').innerHTML = (i === right ? '<b>정답!</b> ' : '<b>아쉬워요.</b> ') + explain; res(i === right); };
      box.appendChild(b); });
    if (REC) (async () => { for (let s = 3; s >= 1; s--) { $('tip').style.display = 'block'; $('tip').innerHTML = `<b>${s}</b> · 맞혀 보세요!`; await sleep(1000); } box.children[right].click(); })(); });
}
async function titleCard([n, h, p], ms = 1500) { $('tcN').textContent = n; $('tcH').textContent = h; $('tcP').textContent = p; $('tcard').classList.add('on'); await sleep(ms); $('tcard').classList.remove('on'); }

// ---------- 대본 실행 ----------
async function run(a) {
  if (a.par) return Promise.all(a.par.map(run));
  if (a.scene) { const [i, t, y] = a.scene; $('scn').textContent = `장면 ${i} / ${EP.scenes}`; $('stitle').textContent = t; $('syear').textContent = y; if (a.card && !FAST) await titleCard(a.card, REC ? 1100 : 1500); return; }
  if (FAST) {                          // 녹화 모드에서 건너뛰는 비트: 상태만 맞추고 바로 넘어간다
    if (a.say || a.quiz || a.bang || a.burst || a.wait) return;
    if (a.cam) { const p = pos(a.cam); cancelAnimationFrame(camAnim); vb = { cx: p[0] + (a.dx || 0), cy: p[1] + (a.dy || 0), w: a.w || vb.w }; applyVB(); return; }
    if (a.walk) { const T = TK(a.walk), p = pos(a.to); T.x = p[0]; T.y = p[1]; T.redraw(T.scale); return; }
    if (a.countdown) { TK(a.countdown).setPips(a.to); return; }
  }
  if (a.cam) { const p = pos(a.cam), pr = cam(p[0] + (a.dx || 0), p[1] + (a.dy || 0), a.w || vb.w); return a.wait ? pr : undefined; }
  if (a.wait) return sleep(a.wait);
  if (a.spawn) { const T = token({ id: a.spawn, char: a.char, at: a.at, pips: a.pips, size: a.size, name: a.name });
    if (a.side) T.setSide(a.side);
    if (a.claim) { burst([T.x, T.y]); paint(near([T.x, T.y], a.claim.r), a.claim.f, [T.x, T.y]); } return; }
  if (a.say) return say(a.say, a.text, { tip: a.tip, chip: a.chip });
  if (a.bang) return bang(TK(a.bang));
  if (a.focus !== undefined) return focus(a.focus);
  if (a.walk) return walk(TK(a.walk), pos(a.to), a.ms);
  if (a.paint) { const o = pos(a.near); let ids = near(o, a.r);
    if (a.zhou) ids = ids.concat(M.cmd.filter(c => a.zhou.includes(c.z)).map(c => c.id)); return paint(ids, a.paint, o); }
  if (a.pips) return TK(a.pips).setPips(a.n);
  if (a.countdown) { const T = TK(a.countdown); for (let n = a.from; n >= a.to; n--) { await sleep(a.step || 260); T.setPips(n); } return; }
  if (a.fall) { const T = TK(a.fall); T.inner.style.transform = 'rotate(80deg) translate(6px,-4px)'; T.inner.style.opacity = .25; return; }
  if (a.burst) return burst(pos(a.burst), a.color);
  if (a.fire) { fires[a.as] = fire(pos(a.fire)); return; }
  if (a.unfire) { fires[a.unfire]?.remove(); return; }
  if (a.size) { const T = TK(a.size); T.size = a.v; T.redraw(T.scale); return; }
  if (a.side) { TK(a.side).setSide(a.v); return; }
  if (a.hide) { const T = TK(a.hide); T.g.style.transition = 'opacity .5s'; T.g.style.opacity = 0; T.hidden = true; return; }
  if (a.rename) { TK(a.rename).nm.textContent = a.v; return; }
  if (a.quiz) return ask(a.quiz, a.opts, a.a, a.explain);
  console.warn('알 수 없는 동작', a);
}

async function recPlay() {
  const keep = REC !== 'all' && EP.beats.some(b => b.reel) ? b => b.reel : () => true;
  const [ep, sub] = EP.title.split(' · ');
  say('narr', ''); await titleCard([`${EP.series} ${ep}`, sub || EP.title, '스토리 지도'], 2200);
  for (const b of EP.beats) {
    FAST = !keep(b);
    try { for (const a of b.do) await run(a); } catch (e) { console.error(e); }
    if (FAST) continue;
    while (typing) await sleep(50);
    const n = $('say').textContent.length + ($('tip').style.display === 'block' ? $('tip').textContent.length * .7 : 0);
    await sleep(600 + n * 32);
  }
  FAST = false;
  if (EP.reelEnd) await titleCard(EP.reelEnd, 3000);
  window.__done = true;
}

// ---------- 회차 고르기 ----------
const nextEp = () => { const k = IDX.findIndex(e => e.id === EP.id); return k >= 0 ? IDX[k + 1] : undefined; };
function epMenu() {
  const box = $('eplist'), ul = $('epitems'); ul.innerHTML = '';
  let ser = '', sea = '';
  const head = (cls, txt) => { const h = document.createElement('li'); h.className = cls; h.textContent = txt; ul.appendChild(h); };
  IDX.forEach(e => {
    if (e.series !== ser) { ser = e.series; sea = ''; head('ser', ser); }
    if (e.season && e.season !== sea) { sea = e.season; head('sea', sea); }
    const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
    b.innerHTML = `<b>${e.title}</b><span>${e.when || ''}</span>`; if (e.id === EP.id) { b.classList.add('cur'); b.setAttribute('aria-current', 'true'); }
    b.onclick = () => { if (e.id === EP.id) box.hidden = true; else location.hash = e.id; };
    li.appendChild(b); ul.appendChild(li); });
  $('epBtn').onclick = () => { box.hidden = !box.hidden; if (!box.hidden) ul.querySelector('.cur')?.focus(); };
  $('epClose').onclick = () => { box.hidden = true; $('epBtn').focus(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) $('epClose').click(); });
  $('epBtn').hidden = IDX.length < 2;
}

let i = -1, busy = false;
async function next() {
  if (busy) return;
  if (typing) { clearInterval(typing); typing = null; $('say').innerHTML = full; return; }
  if (i >= EP.beats.length - 1) { const nx = nextEp(); if (nx) location.hash = nx.id; else location.reload(); return; }
  busy = true; $('nextBtn').disabled = true; i++;
  [...$('prog').children].forEach((x, k) => x.classList.toggle('on', k <= i));
  try { for (const a of EP.beats[i].do) await run(a); } catch (e) { console.error(e); }
  const isQ = $('opts').style.display === 'flex';
  busy = false; $('nextBtn').disabled = false;
  $('nextBtn').textContent = i >= EP.beats.length - 1 ? (nextEp() ? '다음 화 ▶' : '처음부터 ↺') : (isQ ? '계속 ▶' : '다음 ▶');
}

(async () => {
  try {
    const epId = (location.hash.slice(1) || 'sg-01').replace(/[^a-z0-9-]/gi, '');
    EP = await getJSON(`data/episodes/${epId}.json`);
    [M, CH, IDX] = await Promise.all([getJSON(`data/maps/${EP.map}.json`), getJSON('data/characters.json'), getJSON('data/episodes/index.json').then(d => d.episodes, () => [])]);
    EP.scenes = Math.max(...EP.beats.flatMap(b => b.do.filter(a => a.scene).map(a => a.scene[0])));
    document.title = `스토리 지도 · ${EP.series} ${EP.title}`;
    $('scn').textContent = EP.series; $('stitle').textContent = EP.title;
    drawMap(); new ResizeObserver(applyVB).observe(svg); applyVB(); bar();
    EP.beats.forEach(() => $('prog').appendChild(document.createElement('i')));
    if (REC) { document.body.classList.add('rec'); window.__recStart = recPlay; window.__recReady = true; return; }
    epMenu();
    say('narr', EP.intro);
    $('nextBtn').disabled = false; $('nextBtn').onclick = next;
    document.addEventListener('keydown', e => { if ((e.key === 'ArrowRight' || e.key === ' ') && $('eplist').hidden && !e.target.closest('button')) next(); });
  } catch (e) {
    console.error(e); $('say').textContent = '회차를 불러오지 못했어요: ' + e.message;
  }
})();
window.addEventListener('hashchange', () => location.reload());
}
