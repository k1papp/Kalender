'use strict';
/* Kalender: läuft vollständig auf dem Gerät. Einträge liegen nur im lokalen Speicher. */
const $ = id => document.getElementById(id);
const KEY = 'kalender.v1';
const DEMO = new URLSearchParams(location.search).has('demo');
const SYM = { kraempfe:'Krämpfe', ruecken:'Rückenschmerzen', brust:'Brustspannen', blaeh:'Blähbauch', hunger:'Heißhunger', gereizt:'Schlechte Laune', uebel:'Übelkeit' };
// Früher auswählbar: bereits Eingetragenes bleibt sichtbar und lässt sich entfernen, wird aber nicht mehr angeboten
const OLD = { kopf:'Kopfschmerzen', muede:'Müdigkeit', schlaf:'Schlecht geschlafen', haut:'Unreine Haut', schwindel:'Schwindel', bauch:'Verdauungsprobleme', ausfluss:'Ausfluss', antrieb:'Antriebslos', gut:'Gute Laune' };
const NAME = { ...SYM, ...OLD };
const FLOW = ['Leicht', 'Mittel', 'Stark'];

/* ---- Datum: Tage als ganze Zahlen (UTC), dadurch keine Sommerzeit-Fehler ---- */
const num = (y, m, d) => Math.round(Date.UTC(y, m, d) / 864e5);
const parts = n => { const t = new Date(n * 864e5); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), w: (t.getUTCDay() + 6) % 7 }; };
const iso = n => new Date(n * 864e5).toISOString().slice(0, 10);
const un = s => { const [y, m, d] = s.split('-').map(Number); return num(y, m - 1, d); };
const today = () => { const t = new Date(); return num(t.getFullYear(), t.getMonth(), t.getDate()); };
const fmt = (n, o) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...o }).format(new Date(n * 864e5));
const dm = n => fmt(n, { day: 'numeric', month: 'long' });
const span = (a, b) => a === b ? dm(a) : parts(a).m === parts(b).m ? parts(a).d + '. bis ' + dm(b) : dm(a) + ' bis ' + dm(b);
const days = n => n + (n === 1 ? ' Tag' : ' Tage');

/* ---- Speicher ---- */
const LIMITS = [['len', 18, 60], ['born', 1940, new Date().getFullYear() - 9], ['cm', 120, 220], ['kg', 30, 250]];
const fresh = () => ({ v: 1, days: {}, set: { len: null, dur: 5, fertile: true, born: null, cm: null, kg: null, horm: false, discreet: false }, backup: null, remind: null, hintDone: false, intro: false });
/** Prüft und bereinigt geladene Daten; wirft bei fremden Dateien. */
function clean(o) {
  if (!o || o.v !== 1 || typeof o.days !== 'object' || !o.days) throw new Error('format');
  const r = fresh();
  for (const [k, v] of Object.entries(o.days)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || iso(un(k)) !== k || !v || typeof v !== 'object') continue;
    const e = {};
    if (v.p) e.p = 1;
    if (v.p && [1, 2, 3].includes(v.flow)) e.flow = v.flow;
    if (Array.isArray(v.sym)) { const s = [...new Set(v.sym)].filter(x => Object.hasOwn(NAME, x)); if (s.length) e.sym = s; }
    if (typeof v.note === 'string' && v.note) e.note = v.note.slice(0, 500);
    if (Object.keys(e).length) r.days[k] = e;
  }
  const s = o.set || {};
  for (const [k, lo, hi] of LIMITS) if (typeof s[k] === 'number' && s[k] >= lo && s[k] <= hi) r.set[k] = s[k];
  r.set.horm = s.horm === true; r.set.discreet = s.discreet === true; r.remind = Number.isInteger(o.remind) ? o.remind : null; r.intro = !!o.intro;
  r.set.fertile = s.fertile !== false;
  r.backup = typeof o.backup === 'string' ? o.backup : null;
  r.hintDone = !!o.hintDone;
  return r;
}
let broken = false;
function load() {
  if (DEMO) return demo();
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { broken = true; }
  if (!raw) return fresh();
  try { return clean(JSON.parse(raw)); }
  catch { try { localStorage.setItem(KEY + '.defekt', raw); } catch {} return fresh(); }
}
function save() {
  if (DEMO) return true;
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { toast('Speichern nicht möglich. Bitte Speicherplatz prüfen.'); return false; }
}
/** Erfundene Beispieldaten, nur unter ?demo */
function demo() {
  const r = fresh(), t = today();
  const L = [28,29,27,28,30,28,26,28,29,31,28,27,28,28,29,27,30,28,27,28,29,28,26,28,29,28], D = [5,5,4,5,6,5,5,4,5,5,6,5,4,5,5,5,5,4,5,6,5,5,5,4,5,5];
  let s = t - 20;
  const add = (n, x) => { if (n > t) return; const e = r.days[iso(n)] ||= {}; e.sym = [...new Set([...(e.sym || []), x])]; };
  for (let i = 0; i < L.length; i++) {
    for (let k = 0; k < D[i]; k++) Object.assign(r.days[iso(s + k)] ||= {}, { p: 1, flow: k === 0 ? 2 : k < 3 ? 3 : k === D[i] - 1 ? 1 : 2 });
    add(s, 'kraempfe'); if (i % 3) add(s + 1, 'kraempfe'); if (i % 2) add(s + 1, 'ruecken');
    if (i % 4 !== 3) add(s - 3, 'hunger'); if (i % 3 !== 2) add(s - 2, 'brust'); if (i % 5 !== 4) { add(s - 3, 'gereizt'); add(s - 2, 'gereizt'); }
    s -= L[i];
  }
  r.intro = true; Object.assign(r.set, { born: 1992, cm: 170, kg: 65 });
  return r;
}

/* ---- Auswertung ----
   Startwert aus Studiendaten: Apple Women's Health Study, 165.668 Zyklen (Li et al., npj Digit Med 2023; Tabellen: hsph.harvard.edu).
   Er zählt wie zwei Zyklen (eigene Festlegung), eigene Zyklen verdrängen ihn also schnell. */
const PRIOR_N = 2;
const AGE = [[20, 30.37, 5.33], [25, 30.17, 5.07], [30, 29.86, 4.70], [35, 29.31, 4.28], [40, 28.74, 3.79], [45, 28.25, 3.99], [50, 28.41, 5.42], [999, 30.76, 11.19]];
const BMI = [[18.5, 0.03], [25, 0], [30, 0.26], [35, 0.54], [40, 0.75], [999, 1.54]]; // Abstand zu 28,90 Tagen
const LUTEAL = 13; // gerundet; Bull et al. 2019: im Mittel 12,4 Tage
function prior() {
  const { born, cm, kg, len, horm } = S.set, row = born ? AGE.find(a => new Date().getFullYear() - born < a[0]) : null;
  const sd = row && !horm ? row[2] : 4;
  if (len) return { len, sd, src: 'own' };
  if (horm) return { len: 28, sd, src: 'horm' };
  return { len: (row ? row[1] : 28.7) + (cm && kg ? BMI.find(b => kg / (cm / 100) ** 2 < b[0])[1] : 0), sd, src: row ? 'age' : 'avg' };
}
const fertileOn = () => S.set.fertile && !S.set.horm;
const isP = n => !!S.days[iso(n)]?.p;
function analyse() {
  const t = today(), P = Object.keys(S.days).filter(k => S.days[k].p).map(un).sort((a, b) => a - b);
  const c = [];
  // Lücken bis zu zwei Tagen gehören noch zur selben Periode
  for (const n of P) { const l = c[c.length - 1]; if (l && n - l.end <= 3) l.end = n; else c.push({ start: n, end: n }); }
  c.forEach((x, i) => { x.dur = x.end - x.start + 1; x.len = c[i + 1] ? c[i + 1].start - x.start : null; });
  // Fast doppelt so lange Zyklen deuten auf eine vergessene Eintragung hin und zählen nicht mit
  const all = c.filter(x => x.len !== null && x.len >= 15 && x.len <= 60).map(x => x.len).sort((a, b) => a - b), med = all[all.length >> 1];
  c.forEach(x => { x.ok = x.len !== null && x.len >= 15 && x.len <= 60 && (all.length < 3 || x.len < med * 1.7); });
  const last = c[c.length - 1];
  const ongoing = !!last && last.end >= t - 1;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const L = c.filter(x => x.ok).slice(-6).map(x => x.len), D = c.filter(x => !(x === last && ongoing)).slice(-6).map(x => x.dur);
  const pr = prior(), own = L.length;
  const exact = (pr.len * PRIOR_N + sum(L)) / (PRIOR_N + own), len = Math.round(exact), dur = D.length ? Math.round(sum(D) / D.length) : S.set.dur;
  const m = own ? sum(L) / own : 0;
  const spread = Math.max(1, Math.round(Math.sqrt((pr.sd ** 2 * PRIOR_N + sum(L.map(x => (x - m) ** 2))) / (PRIOR_N + own))));
  const r = { t, c, last, ongoing, len, exact, own, pr, dur, spread, next: null, late: 0, stale: false, f: new Set(), o: new Set(), ov: new Set() };
  if (!last) return r;
  if (t - last.start > len + 60) { r.stale = true; return r; }
  const due = last.start + len;
  r.next = Math.max(due, t); r.late = Math.max(0, t - due);
  if (ongoing) for (let n = Math.max(last.end + 1, t); n < last.start + dur; n++) r.f.add(n);
  for (let s = r.next, k = 0; s < t + 400; s += len, k++) {
    for (let i = 0; i < dur; i++) r.f.add(s + i);
    const ov = (k ? s : due) - LUTEAL;
    for (let i = ov - 5; i <= ov + 1; i++) if (i > last.end) r.o.add(i);
    if (ov > last.end) r.ov.add(ov);
  }
  return r;
}

/* ---- Muster ----
   Für jedes Symptom: an welchen Tagen vor/nach Periodenbeginn trat es in den letzten sechs Zyklen mit Symptom-Einträgen auf?
   Es zählt ab zwei Zyklen und wenn es bei mindestens der Hälfte (± 1 Tag) wiederkehrt. */
const BACK = -13, AHEAD = 13, has = (d, k) => !!S.days[iso(d)]?.sym?.includes(k);
const tracked = s => { for (let n = s + BACK; n <= s + AHEAD; n++) if (S.days[iso(n)]?.sym) return true; return false; };
function findPatterns(all) {
  const starts = all.filter(tracked).slice(-6), out = []; if (starts.length < 2) return out;
  for (const k in SYM) {
    // Tage, die im laufenden Zyklus noch bevorstehen, zählen nicht als Fehlschlag
    const el = o => starts.filter(s => s + o <= A.t), need = o => Math.max(2, Math.ceil(el(o).length / 2));
    const near = o => el(o).filter(s => has(s + o - 1, k) || has(s + o, k) || has(s + o + 1, k)).length;
    let run = null;
    const close = () => { if (run) { const e = el(run.a); run.of = e.length; run.n = e.filter(s => { for (let o = run.a; o <= run.b; o++) if (has(s + o, k)) return true; return false; }).length; if (run.n >= need(run.a)) out.push(run); run = null; } };
    for (let o = BACK; o <= AHEAD; o++) if (el(o).some(s => has(s + o, k)) && near(o) >= need(o)) { if (run && o - run.b <= 2) run.b = o; else { close(); run = { k, a: o, b: o }; } }
    close();
  }
  return out.sort((x, y) => y.n / y.of - x.n / x.of || y.n - x.n || x.a - y.a);
}
/** Rückblick: Was hätte die App vor dem jeweiligen Zyklus vorhergesagt, und wurde es eingetragen (± 1 Tag)? */
function review() {
  const st = A.c.map(x => x.start), out = [];
  for (let i = Math.max(2, st.length - 3); i < st.length; i++) {
    if (!tracked(st[i])) continue;
    const items = findPatterns(st.slice(0, i)).filter(p => st[i] + p.b + 1 <= A.t).map(p => { let hit = false; for (let o = p.a - 1; o <= p.b + 1; o++) hit = hit || has(st[i] + o, p.k); return { ...p, from: st[i] + p.a, to: st[i] + p.b, hit }; });
    if (items.length) out.push({ start: st[i], items: items.sort((x, y) => x.from - y.from) });
  }
  return out.reverse();
}
function hintsFor(n) {
  if (A.next === null || n < A.t) return [];
  let d = n - A.last.start, r = A.pat.filter(p => p.a >= 0 && d >= p.a && d <= p.b);
  for (let s = A.next; s < A.t + 400; s += A.len) { const o = n - s; r = r.concat(A.pat.filter(p => o >= p.a && o <= p.b)); if (o < -14) break; }
  return [...new Set(r)];
}
const names = a => { const s = [...new Set(a.map(p => SYM[p.k]))].map((x, i) => i ? x.replace(/^(Schlechte?|Unreine|Gute) /, m => m.toLowerCase()) : x); return s.length < 2 ? s.join('') : s.slice(0, -1).join(', ') + ' und ' + s[s.length - 1]; };
const when = p => p.b < 0 ? (p.a === p.b ? days(-p.a) : -p.a + ' bis ' + days(-p.b)) + ' vor der Periode' : p.a < 0 ? 'rund um den Beginn der Periode' : p.a === p.b ? 'am ' + (p.a + 1) + '. Zyklustag' : 'vom ' + (p.a + 1) + '. bis ' + (p.b + 1) + '. Zyklustag';
const study = () => { A = analyse(); A.pat = findPatterns(A.c.map(x => x.start)); };

/* ---- Zustand ---- */
let S = load(), A, view = 'monat', sel = today();
let cur = (({ y, m }) => ({ y, m }))(parts(sel)), year = cur.y, metric = 'len', range = 12, pick = null, lastToday = today();
const canEdit = n => n <= today();

study();
function commit() { save(); study(); render(); }
function render() { if (view === 'monat') { status(); month(); day(); } else if (view === 'jahr') yearView(); else if (view === 'symptome') symptoms(); else history(); }

/* ---- Monat ---- */
function status() {
  let big, txt;
  if (broken) { big = 'Kein Speicher'; txt = 'Dieser Browser erlaubt kein Speichern. Öffne die App in Safari, nicht im privaten Modus.'; }
  else if (!A.last) { big = 'Los geht’s'; txt = 'Zieh mit dem Finger über die Tage deiner letzten Periode.'; }
  else if (A.stale) { big = 'Willkommen zurück'; txt = 'Trag deine letzte Periode ein, dann gibt es wieder eine Vorhersage.'; }
  else if (A.ongoing) {
    big = 'Periode, Tag ' + (A.t - A.last.start + 1);
    const end = A.last.start + A.dur - 1;
    txt = end > A.t ? 'Dauert voraussichtlich bis ' + dm(end) + '.' : 'Nächste Periode voraussichtlich ab ' + dm(A.next) + '.';
  } else if (A.late) { big = days(A.late) + ' später'; txt = 'Die Periode war ab ' + dm(A.t - A.late) + ' erwartet.'; }
  else {
    const n = A.next - A.t;
    big = n === 0 ? 'Heute erwartet' : n === 1 ? 'Noch 1 Tag' : 'Noch ' + n + ' Tage';
    txt = 'Nächste Periode voraussichtlich ' + span(A.next, A.next + A.dur - 1) + (A.spread ? ', ± ' + days(A.spread) : '') + '.';
  }
  const N = $('notice'); let when2 = null, H = [];
  for (let i = 0; i < 3 && !H.length; i++) { H = hintsFor(A.t + i); when2 = ['Heute möglich', 'Morgen möglich', 'Übermorgen möglich'][i]; }
  N.hidden = !H.length;
  if (H.length) { N.children[0].textContent = when2 + ': ' + names(H.slice(0, 3)); const w = when(H[0]); N.children[1].textContent = (H.length > 1 ? SYM[H[0].k] + ' hattest' : 'Das hattest') + ' du bei ' + H[0].n + ' von ' + H[0].of + ' Zyklen ' + w + '.'; }
  const ov = fertileOn() && A.next !== null ? [...A.ov].filter(n => n >= A.t).sort((a, b) => a - b)[0] : null;
  $('ovText').hidden = !ov; if (ov) $('ovText').textContent = 'Eisprung voraussichtlich ' + (ov === A.t ? 'heute' : ov === A.t + 1 ? 'morgen' : 'am ' + dm(ov)) + '.';
  $('statusBig').textContent = big; $('statusText').textContent = txt;
}
/* Durchgehende Liste aller Monate; gescrollt wird senkrecht */
let cells = new Map(), blocks = [], lo = 0, hi = -1, open = false;
const G = $('grid'), idx = (y, m) => y * 12 + m;
function build() {
  const p = parts(A.t), now = idx(p.y, p.m), f = A.c.length ? parts(A.c[0].start) : p, want = idx(cur.y, cur.m);
  const a = Math.min(now - 24, idx(f.y, f.m), want), z = Math.max(now + 12, want);
  if (a >= lo && z <= hi) return false;
  lo = Math.min(a, hi < 0 ? a : lo); hi = Math.max(z, hi); G.textContent = ''; cells = new Map(); blocks = [];
  for (let k = lo; k <= hi; k++) {
    const y = Math.floor(k / 12), m = k % 12, s = document.createElement('section'), t = document.createElement('h2'), g = document.createElement('div');
    const first = num(y, m, 1), last = num(y, m + 1, 0);
    t.textContent = fmt(first, { month: 'long', year: 'numeric' }); g.className = 'month';
    for (let n = first; n <= last; n++) {
      const b = document.createElement('button'); b.innerHTML = '<span class="n"></span><span class="dot"></span>';
      b.firstChild.textContent = parts(n).d; b.dataset.n = n; if (n === first) b.style.gridColumnStart = parts(n).w + 1;
      g.append(b); cells.set(n, b);
    }
    s.append(t, g); G.append(s); blocks.push({ k, s, first, last });
  }
  return true;
}
function month(visible) {
  if (build()) visible = false;
  const top = G.scrollTop - 50, end = top + G.clientHeight + 100;
  for (const x of blocks) {
    if (visible && (x.s.offsetTop > end || x.s.offsetTop + x.s.offsetHeight < top)) continue;
    for (let n = x.first; n <= x.last; n++) {
      const b = cells.get(n), e = S.days[iso(n)], own = !!(e && (e.sym || e.note)), maybe = !own && n !== A.t && !!hintsFor(n).length;
      paint(b, n, 'd'); b.classList.toggle('sel', n === sel);
      b.lastChild.hidden = !own && !maybe; b.lastChild.className = 'dot' + (maybe ? ' maybe' : '');
      b.setAttribute('aria-label', fmt(n, { weekday: 'long', day: 'numeric', month: 'long' }) + (isP(n) ? ', Periode' : A.f.has(n) ? ', Periode erwartet' : fertileOn() && A.ov.has(n) ? ', Eisprung erwartet' : '') + (n === A.t ? ', heute' : ''));
      b.setAttribute('aria-pressed', n === sel);
    }
  }
  $('hint').hidden = S.hintDone;
}
let auto = 0;
const quiet = () => { auto = Date.now() + 700; };
/** Monat oben anzeigen (smooth nur bei „Heute“) */
function goTo(y, m, smooth) { cur = { y, m }; month(); const x = blocks.find(q => q.k === idx(y, m)); quiet(); G.scrollTo({ top: x.s.offsetTop, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); const q = parts(sel); if (!smooth && q.y === y && q.m === m) reveal(); setTimeout(onScroll, 50); }
/** Gewählten Tag über dem geöffneten Tagesbereich sichtbar halten */
function reveal() { const b = cells.get(sel); if (!b) return; const r = b.getBoundingClientRect(), g = G.getBoundingClientRect(); if (r.bottom > g.bottom - 6) { quiet(); G.scrollTop += r.bottom - g.bottom + 14; } else if (r.top < g.top) { quiet(); G.scrollTop -= g.top - r.top + 14; } }
function onScroll() {
  const y = G.scrollTop + 60, x = blocks.find(q => q.s.offsetTop + q.s.offsetHeight > y); if (x) cur = { y: Math.floor(x.k / 12), m: x.k % 12 };
  const b = cells.get(A.t); if (b) { const r = b.getBoundingClientRect(), g = G.getBoundingClientRect(); $('todayBtn').hidden = open || (r.bottom > g.top + 20 && r.top < g.bottom - 20); }
}
G.addEventListener('scroll', () => { onScroll(); if (open && Date.now() > auto && document.activeElement !== $('note')) setOpen(false); }, { passive: true });
function setOpen(v) { open = v && canEdit(sel); quiet(); $('day').classList.toggle('open', open); $('grip').setAttribute('aria-expanded', open); $('grip').hidden = !canEdit(sel); onScroll(); if (open) reveal(); }
$('grip').onclick = () => setOpen(!open);
function paint(b, n, base) {
  const p = isP(n), f = !p && A.f.has(n), same = p ? isP : x => !isP(x) && A.f.has(x);
  b.className = base + (p ? ' p' : f ? ' f' : fertileOn() && A.o.has(n) ? ' o' : '') + (!p && fertileOn() && A.ov.has(n) ? ' v' : '');
  if (p || f) { if (!same(n - 1)) b.classList.add('s'); if (!same(n + 1)) b.classList.add('e'); }
  if (n === A.t) b.classList.add('today');
}
function cycleDay(n) { let r = null; for (const x of A.c) if (x.start <= n) r = x; return r && n - r.start < (r.len ?? 90) ? n - r.start + 1 : null; }
function day() {
  const e = S.days[iso(sel)] || {}, ok = canEdit(sel), cd = cycleDay(sel);
  $('dayTitle').textContent = fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' });
  $('daySub').textContent = !ok ? (A.f.has(sel) ? 'Periode erwartet' : fertileOn() && A.ov.has(sel) ? 'Eisprung erwartet (geschätzt)' : fertileOn() && A.o.has(sel) ? 'Fruchtbar (geschätzt)' : 'Liegt in der Zukunft') : cd ? 'Zyklustag ' + cd + (fertileOn() && A.ov.has(sel) ? ', Eisprung geschätzt' : '') : 'Vor dem ersten Eintrag';
  const t = $('dayToggle'); t.hidden = !ok; t.textContent = e.p ? 'Entfernen' : 'Periode'; t.classList.toggle('on', !!e.p);
  t.setAttribute('aria-label', e.p ? 'Periode an diesem Tag entfernen' : 'Periode an diesem Tag eintragen');
  const hh = hintsFor(sel); $('dayHint').hidden = !hh.length || sel === A.t; $('dayHint').textContent = hh.length ? 'Könnte auftreten: ' + names(hh) + '.' : '';
  const extra = (e.sym || []).map(k => NAME[k]).slice(0, 2).join(', '); if (ok && extra && !open) $('daySub').textContent += (cd ? ', ' : ', ') + extra + (e.sym.length > 2 ? ' …' : '');
  $('grip').hidden = !ok; $('dayBody').hidden = !ok; $('flowWrap').hidden = !e.p;
  [...$('flow').children].forEach((b, i) => b.setAttribute('aria-pressed', e.flow === i + 1));
  mark('sym', e);
  if (document.activeElement !== $('note')) $('note').value = e.note || '';
}
const mark = (id, e) => { for (const b of $(id).children) { const on = !!e.sym?.includes(b.dataset.k); b.setAttribute('aria-pressed', on); b.hidden = b.dataset.k in OLD && !on; } };
function edit(n, fn) {
  const k = iso(n), e = S.days[k] || {}; fn(e);
  if (!e.p) { delete e.p; delete e.flow; } if (!e.sym?.length) delete e.sym; if (!e.note) delete e.note; if (!e.flow) delete e.flow;
  if (Object.keys(e).length) S.days[k] = e; else delete S.days[k];
}

/* ---- Ziehen: freie Tage = eintragen, bestehende Periode = Anfang/Ende verschieben ---- */
let drag = null, noClick = false;
/** Tag unter dem Finger; zwischen den Monaten gilt der letzte bekannte Tag */
const at = ev => { const r = G.getBoundingClientRect(), x = Math.min(r.right - 4, Math.max(r.left + 4, ev.clientX)), y = Math.min(r.bottom - 4, Math.max(r.top + 4, ev.clientY)); const b = document.elementFromPoint(x, y)?.closest?.('.d'); return b ? +b.dataset.n : drag ? drag.last : null; };
$('grid').addEventListener('pointerdown', ev => {
  if (!ev.isPrimary || ev.button) return;
  noClick = false;
  drag = null; const n = at(ev); if (n === null) return; let a = n, b = n; const p = isP(n);
  if (p) { while (isP(a - 1)) a--; while (isP(b + 1)) b++; }
  drag = { n, x: ev.clientX, y: ev.clientY, on: false, before: JSON.stringify(S.days), p, a, b, end: p && n - a >= b - n, start: p && n - a < b - n, last: n };
});
$('grid').addEventListener('pointermove', ev => {
  if (!drag || !ev.isPrimary) return;
  if (!drag.on) {
    // Die erste Richtung entscheidet: seitwärts = eintragen, senkrecht = scrollen
    const dx = Math.abs(ev.clientX - drag.x), dy = Math.abs(ev.clientY - drag.y);
    if (Math.max(dx, dy) < 8) return;
    if (dx < dy * 1.2) { drag = null; return; }
    drag.on = true; $('grid').classList.add('dragging');
    try { $('grid').setPointerCapture(ev.pointerId); } catch {}
  }
  let n = Math.min(at(ev), today());
  if (n === drag.last && drag.done) return;
  drag.last = n; drag.done = true;
  if (drag.n > today()) return;
  S.days = JSON.parse(drag.before);
  let lo, hi;
  if (!drag.p) { lo = Math.min(drag.n, n); hi = Math.max(drag.n, n); }
  else if (drag.end) { lo = drag.a; hi = Math.max(drag.a, n); }
  else { lo = Math.min(drag.b, n); hi = drag.b; }
  if (drag.p) for (let i = drag.a; i <= drag.b; i++) if (i < lo || i > hi) edit(i, e => { delete e.p; });
  for (let i = lo; i <= hi; i++) edit(i, e => { e.p = 1; });
  drag.lo = lo; drag.hi = hi;
  study(); status(); month(true);
});
function finish(ev, cancel) {
  if (!drag) return; const d = drag; drag = null; $('grid').classList.remove('dragging');
  if (!d.on) return;
  noClick = true; setTimeout(() => { noClick = false; }, 350);
  if (cancel) { S.days = JSON.parse(d.before); study(); render(); return; }
  if (d.n > today()) { toast('Eintragen geht nur bis heute.'); return; }
  if (JSON.stringify(S.days) === d.before) { render(); return; }
  sel = Math.min(d.hi, today()); S.hintDone = true; commit();
  toast('Periode ' + span(d.lo, d.hi), d.before);
}
$('grid').addEventListener('pointerup', e => finish(e, false));
$('grid').addEventListener('pointercancel', e => finish(e, true));
$('grid').addEventListener('touchmove', e => { if (drag?.on && e.cancelable) e.preventDefault(); }, { passive: false });
$('grid').addEventListener('contextmenu', e => e.preventDefault());
$('grid').addEventListener('click', ev => {
  if (noClick) { noClick = false; return; }
  const b = ev.target.closest('.d'); if (!b) return;
  $('note').blur(); const same = +b.dataset.n === sel; sel = +b.dataset.n; status(); month(true); day(); setOpen(same ? !open : true); day();
});

$('dayToggle').onclick = () => { const b = JSON.stringify(S.days), was = isP(sel); edit(sel, e => { if (was) delete e.p; else e.p = 1; }); commit(); toast(was ? 'Periode entfernt' : 'Periode eingetragen', b); };
FLOW.forEach((l, i) => { const b = document.createElement('button'); b.textContent = l; b.onclick = () => { edit(sel, e => { e.flow = e.flow === i + 1 ? 0 : i + 1; }); commit(); }; $('flow').append(b); });
const chips = (id, target) => Object.entries(NAME).forEach(([k, l]) => { const b = document.createElement('button'); b.textContent = l; b.hidden = k in OLD; b.dataset.k = k; b.onclick = () => { edit(target(), e => { const s = new Set(e.sym || []); s.has(k) ? s.delete(k) : s.add(k); e.sym = [...s]; }); commit(); }; $(id).append(b); });
chips('sym', () => sel); chips('sym2', () => A.t - logDay);
$('note').addEventListener('input', () => { edit(sel, e => { e.note = $('note').value; }); save(); month(true); });
$('todayBtn').onclick = () => { sel = today(); const p = parts(sel); setOpen(false); day(); goTo(p.y, p.m, true); };

/* ---- Jahr ---- */
function yearView() {
  $('yearName').textContent = year;
  const n = A.c.filter(x => parts(x.start).y === year).length;
  $('yearText').textContent = n ? n + (n === 1 ? ' Periode' : ' Perioden') + ' eingetragen. Tippe auf einen Monat, um ihn zu öffnen.' : 'Tippe auf einen Monat, um ihn zu öffnen.';
  const Y = $('year'), now = parts(A.t); Y.textContent = '';
  for (let m = 0; m < 12; m++) {
    const b = document.createElement('button'), a = num(year, m, 1), z = num(year, m + 1, 0), s = document.createElement('span');
    b.className = 'mini' + (now.y === year && now.m === m ? ' now' : '');
    b.innerHTML = '<b>' + fmt(a, { month: 'long' }) + '</b>';
    b.setAttribute('aria-label', fmt(a, { month: 'long', year: 'numeric' }) + ' öffnen');
    for (let i = a; i <= z; i++) { const c = document.createElement('i'); paint(c, i, ''); c.classList.remove('o'); c.textContent = parts(i).d; if (i === a) c.style.gridColumnStart = parts(a).w + 1; s.append(c); }
    b.append(s); b.onclick = () => { show('monat'); goTo(year, m); }; Y.append(b);
  }
}
$('prevY').onclick = () => { year--; yearView(); }; $('nextY').onclick = () => { year++; yearView(); };

/* ---- Verlauf ---- */
const seg = (id, opts, get, set) => opts.forEach(([v, l]) => { const b = document.createElement('button'); b.textContent = l; b.dataset.v = v; b.onclick = () => { set(v); pick = null; history(); }; $(id).append(b); });
seg('metric', [['len', 'Zykluslänge'], ['dur', 'Periodendauer']], 0, v => { metric = v; });
seg('range', [[6, '6 Monate'], [12, '1 Jahr'], [24, '2 Jahre'], [0, 'Alles']], 0, v => { range = v; });
function history() {
  const full = A.c.filter(x => x.len !== null); $('histEmpty').hidden = !!full.length; $('hist').hidden = !full.length;
  if (!full.length) return;
  for (const b of $('metric').children) b.setAttribute('aria-pressed', b.dataset.v === metric);
  for (const b of $('range').children) b.setAttribute('aria-pressed', +b.dataset.v === range);
  const p = parts(A.t), from = range ? num(p.y, p.m - range, p.d) : full[0].start;
  const data = (metric === 'len' ? A.c.filter(x => x.ok) : A.c.filter(x => !(x === A.last && A.ongoing))).filter(x => x.start >= from).map(x => ({ x: x.start, v: x[metric] }));
  chart(data, from); cycles(full); method();
}
function method() {
  const de = x => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  const src = { own: 'deiner Angabe von ' + de(A.pr.len) + ' Tagen', horm: 'einem üblichen Zyklus von 28 Tagen', age: 'dem Durchschnitt für Angaben wie deine (' + de(A.pr.len) + ' Tage)', avg: 'dem allgemeinen Durchschnitt (' + de(A.pr.len) + ' Tage)' }[A.pr.src];
  let t = A.own ? 'Aus ' + (A.own === 1 ? 'deinem letzten Zyklus' : 'deinen letzten ' + A.own + ' Zyklen') + ' und ' + src + '. Je mehr du einträgst, desto stärker zählt dein eigener Rhythmus.' : 'Aus ' + src + '.';
  t += ' Ergebnis: ' + de(A.exact) + ' Tage, ± ' + days(A.spread) + '.';
  if (A.own >= 3 && (A.exact < 24 || A.exact > 38)) t += ' Üblich sind bei Erwachsenen 24 bis 38 Tage. Deine Zyklen liegen im Schnitt außerhalb davon, sprich das am besten in der Frauenarztpraxis an.';
  $('method').textContent = t;
}
function readout(data) {
  const r = $('readout'); r.textContent = ''; const b = document.createElement('b'), s = document.createElement('span');
  if (!data.length) { b.textContent = 'Keine Zyklen in diesem Zeitraum'; s.textContent = 'Wähle einen längeren Zeitraum.'; }
  else if (pick !== null && data[pick]) { b.textContent = days(data[pick].v); s.textContent = (metric === 'len' ? 'Zyklus ab ' : 'Periode ab ') + fmt(data[pick].x, { day: 'numeric', month: 'long', year: 'numeric' }); }
  else { const v = data.map(d => d.v), lo = Math.min(...v), hi = Math.max(...v); b.textContent = 'Im Schnitt ' + (v.reduce((x, y) => x + y, 0) / v.length).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Tage'; s.textContent = lo === hi ? 'Immer gleich lang' : 'Zwischen ' + lo + ' und ' + hi + ' Tagen'; }
  r.append(b, s);
}
function chart(data, from) {
  readout(data); const C = $('chart'); C.textContent = ''; if (!data.length) return;
  const W = Math.max(280, C.clientWidth), H = 210, l = 26, r = 8, t = 10, b = 26, v = data.map(d => d.v);
  let lo = metric === 'len' ? Math.min(24, Math.min(...v) - 1) : 0, hi = metric === 'len' ? Math.max(32, Math.max(...v) + 1) : Math.max(8, Math.max(...v) + 1);
  const st = hi - lo > 24 ? 10 : hi - lo > 12 ? 5 : 2; lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
  const X = d => l + 6 + (d - from) / Math.max(1, A.t - from) * (W - l - r - 12), Y = q => t + (hi - q) / (hi - lo) * (H - t - b);
  let s = '';
  for (let q = lo; q <= hi; q += st) s += `<line class="grid" x1="${l}" x2="${W - r}" y1="${Y(q)}" y2="${Y(q)}"/><text x="${l - 6}" y="${Y(q) + 4}" text-anchor="end">${q}</text>`;
  const F = parts(from), T = parts(A.t), months = (T.y - F.y) * 12 + T.m - F.m, ms = Math.max(1, Math.ceil(months / 5));
  for (let i = 1; i <= months; i += ms) { const d = num(F.y, F.m + i, 1), x = X(d); if (x < W - 18) s += `<text x="${x}" y="${H - 6}" text-anchor="middle">${fmt(d, months > 14 ? { month: 'short', year: '2-digit' } : { month: 'short' })}</text>`; }
  const av = v.reduce((x, y) => x + y, 0) / v.length;
  s += `<line class="avg" x1="${l}" x2="${W - r}" y1="${Y(av)}" y2="${Y(av)}"/>`;
  s += `<path class="line" d="${data.map((d, i) => (i ? 'L' : 'M') + X(d.x).toFixed(1) + ' ' + Y(d.v).toFixed(1)).join('')}"/>`;
  if (pick !== null && data[pick]) s += `<line class="cross" x1="${X(data[pick].x)}" x2="${X(data[pick].x)}" y1="${t}" y2="${H - b}"/>`;
  data.forEach((d, i) => { s += `<circle class="pt" cx="${X(d.x)}" cy="${Y(d.v)}" r="${i === pick ? 8 : data.length > 30 ? 4 : 5.5}"/>`; });
  C.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${metric === 'len' ? 'Zykluslänge' : 'Periodendauer'} in Tagen, Werte stehen unten in der Liste">${s}</svg>`;
  const near = ev => { const x = (ev.clientX - C.getBoundingClientRect().left) * W / C.clientWidth; let j = 0; data.forEach((d, i) => { if (Math.abs(X(d.x) - x) < Math.abs(X(data[j].x) - x)) j = i; }); if (j !== pick) { pick = j; chart(data, from); } };
  C.onpointerdown = near; C.onpointermove = ev => { if (ev.pointerType === 'mouse' || ev.buttons) near(ev); };
}
/* ---- Symptome ---- */
let logDay = 0;
function symptoms() {
  const d = A.t - logDay, e = S.days[iso(d)] || {};
  for (const b of $('logDay').children) b.setAttribute('aria-pressed', +b.dataset.v === logDay);
  mark('sym2', e);
  const n = A.c.filter(x => tracked(x.start)).length, F = $('forecast'); F.textContent = '';
  const add = (box, html, fn) => { const b = document.createElement('button'); b.className = 'fc'; b.innerHTML = html; b.onclick = fn; box.append(b); };
  const jump = x => () => { sel = x; const p = parts(x); show('monat'); goTo(p.y, p.m); day(); };
  if (!A.pat.length || A.next === null) {
    F.innerHTML = '<p class="lead">' + (n < 2 ? 'Trag einfach ein, was du spürst. Sobald sich etwas in zwei Zyklen wiederholt, steht hier, wann es wieder auftreten könnte.' : A.next === null ? 'Trag deine letzte Periode ein, dann gibt es wieder eine Prognose.' : 'Bisher wiederholt sich nichts deutlich. Trag weiter ein, die Prognose lernt mit jedem Zyklus dazu.') + '</p>';
  } else {
    const groups = [[A.last.start, A.pat.filter(p => p.a >= 0 && A.last.start + p.b >= A.t)]];
    for (let i = 0; i < 3; i++) groups.push([A.next + i * A.len, A.pat]);
    for (const [s, ps] of groups) {
      const rows = ps.map(p => ({ p, f: Math.max(A.t, s + p.a), z: s + p.b })).filter(r => r.z >= A.t).sort((x, y) => x.f - y.f || x.z - y.z); if (!rows.length) continue;
      const t = document.createElement('h3'); t.textContent = s <= A.t && s === A.last.start ? 'Laufender Zyklus' : 'Periode ab ' + dm(s); F.append(t);
      for (const r of rows) add(F, `<span>${r.f === r.z ? fmt(r.f, { day: 'numeric', month: 'short' }) : parts(r.f).m === parts(r.z).m ? parts(r.f).d + '.–' + fmt(r.z, { day: 'numeric', month: 'short' }) : fmt(r.f, { day: 'numeric', month: 'short' }) + '–' + fmt(r.z, { day: 'numeric', month: 'short' })}</span><b>${SYM[r.p.k]}</b><em>${r.p.n} von ${r.p.of}</em>`, jump(r.f));
    }
  }
  const V = $('review'), R = review(); V.textContent = ''; $('reviewWrap').hidden = !R.length;
  if (R.length) {
    const all = R.flatMap(x => x.items), hit = all.filter(x => x.hit).length;
    const l = document.createElement('p'); l.className = 'lead'; l.textContent = hit + ' von ' + all.length + ' Prognosen sind eingetroffen (± 1 Tag).'; V.append(l);
    for (const x of R) { const t = document.createElement('h3'); t.textContent = 'Periode ab ' + dm(x.start); V.append(t); for (const r of x.items) add(V, `<span>${fmt(r.from, { day: 'numeric', month: 'short' })}</span><b>${SYM[r.k]}</b><em class="${r.hit ? 'yes' : ''}">${r.hit ? '✓ eingetroffen' : 'nicht eingetragen'}</em>`, jump(r.from)); }
  }
  reminders();
  $('patWrap').hidden = !A.pat.length;
  $('patterns').innerHTML = '<ul>' + A.pat.map(p => `<li><b>${SYM[p.k]}</b><span>Bei ${p.n} von ${p.of} Zyklen, ${when(p)}</span></li>`).join('') + '</ul>';
}
[[0, 'Heute'], [1, 'Gestern']].forEach(([v, l]) => { const b = document.createElement('button'); b.textContent = l; b.dataset.v = v; b.onclick = () => { logDay = v; symptoms(); }; $('logDay').append(b); });
function cycles(full) {
  const R = $('cycles'); R.textContent = ''; const max = Math.max(...full.filter(x => x.ok).map(x => x.len), 28);
  [...full].reverse().forEach(x => {
    const b = document.createElement('button'); b.className = 'cyc';
    const w = Math.min(100, x.len / max * 100);
    b.innerHTML = `<span>${fmt(x.start, { day: 'numeric', month: 'short', year: '2-digit' })}</span><span class="bar" style="width:${w}%"><i style="width:${Math.min(100, x.dur / x.len * 100)}%"></i></span><em>${days(x.len)}</em>`;
    b.setAttribute('aria-label', 'Zyklus ab ' + dm(x.start) + ', ' + days(x.len) + ', davon Periode ' + days(x.dur));
    b.onclick = () => { sel = x.start; const p = parts(sel); show('monat'); goTo(p.y, p.m); day(); }; R.append(b);
  });
}

/* ---- Navigation, Meldungen ---- */
function show(v) { const { y, m } = cur; view = v; for (const x of ['monat', 'jahr', 'symptome', 'verlauf']) $('view-' + x).hidden = x !== v; for (const b of document.querySelectorAll('.tabs button')) b.dataset.view === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); document.body.classList.toggle('monat', v === 'monat'); hideToast(); scrollTo(0, 0); render(); if (v === 'monat') { setOpen(false); goTo(y, m); } }
document.querySelectorAll('.tabs button').forEach(b => { b.onclick = () => { if (b.dataset.view === 'jahr') year = cur.y; show(b.dataset.view); }; });
let tt; const hideToast = () => { $('toast').hidden = true; };
function toast(msg, before) {
  clearTimeout(tt); const [s, b] = $('toast').children; s.textContent = msg; b.hidden = !before;
  b.onclick = () => { S.days = JSON.parse(before); hideToast(); commit(); }; $('toast').hidden = false; tt = setTimeout(hideToast, 6000);
}

/* ---- Einstellungen ---- */
const dlg = $('settings');
function settings() {
  $('setFertile').checked = S.set.fertile;
  $('lastBackup').textContent = S.backup ? 'Zuletzt am ' + dm(un(S.backup)) + '.' : 'Noch keine Sicherung vorhanden.';
}
$('openSettings').onclick = () => { hideToast(); settings(); dlg.showModal(); };
$('closeSettings').onclick = () => dlg.close();
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
$('setFertile').onchange = e => { S.set.fertile = e.target.checked; commit(); };
async function give(name, type, text) {
  const f = new File([text], name, { type });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
$('export').onclick = async () => { const k = iso(today()); if (await give('kalender-sicherung-' + k + '.json', 'application/json', JSON.stringify({ ...S, backup: k }, null, 1))) { S.backup = k; save(); settings(); } };
$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let n; try { n = clean(JSON.parse(await f.text())); } catch { alert('Diese Datei ist keine Sicherung aus dieser App. Wähle eine Datei, die mit „kalender-sicherung“ beginnt.'); return; }
  if (Object.keys(S.days).length && !confirm('Die Sicherung ersetzt alle jetzigen Einträge. Fortfahren?')) return;
  S = n; S.intro = true; commit(); settings(); dlg.close(); toast('Sicherung geladen');
};
$('wipe').onclick = () => { if (!confirm('Alle Einträge auf diesem Gerät endgültig löschen?')) return; S = fresh(); S.intro = true; try { if (!DEMO) localStorage.removeItem(KEY + '.defekt'); } catch {} commit(); settings(); dlg.close(); };
/* ---- Benachrichtigungen ----
   Eine Web-App ohne Server darf auf dem iPhone keine geplanten Mitteilungen auslösen.
   Deshalb übergibt sie Termine mit Hinweis an den iPhone-Kalender, der sie auch bei geschlossener App meldet. */
const low = s => s[0].toLowerCase() + s.slice(1), ADJ = ['gereizt'];
function events() {
  if (A.next === null || A.next <= A.t) return [];
  const quiet = S.set.discreet, out = [], by = {};
  for (const p of A.pat) { const d = p.a >= 0 && A.last.start + p.a > A.t ? A.last.start + p.a : A.next + p.a; if (d > A.t) (by[d] ||= []).push(p); }
  for (const d in by) { const s = by[d].slice(0, 3).map(p => ADJ.includes(p.k) ? low(SYM[p.k]) : SYM[p.k]); out.push({ id: 'm', n: +d, on: true, title: quiet ? 'Schau kurz in deinen Kalender' : 'Heute ' + (s.length > 1 ? s.slice(0, -1).join(', ') + ' oder ' + s[s.length - 1] : s[0]) + '? Schau in deinen Kalender, vielleicht liegt es an deinen Tagen.' }); }
  out.push({ id: 'p', n: A.next, on: false, title: quiet ? 'Schau in deinen Kalender' : 'Deine Periode wird erwartet' });
  const at9 = e => e.on ? e.n : e.n - 2; return out.filter(e => at9(e) >= A.t).sort((a, b) => at9(a) - at9(b));
}
/** Symptome: 9 Uhr am selben Tag. Periode: 9 Uhr zwei Tage vorher. */
function icsText() {
  const d = n => iso(n).replaceAll('-', ''), esc = s => s.replace(/([,;\\])/g, '\\$1'), ev = [];
  // Zeilen nach höchstens 75 Bytes umbrechen (RFC 5545)
  const fold = l => { const o = []; let cur = '', b = 0; for (const ch of l) { const n = new TextEncoder().encode(ch).length; if (b + n > 73) { o.push(cur); cur = ' '; b = 1; } cur += ch; b += n; } o.push(cur); return o.join('\r\n'); };
  for (const e of events()) ev.push('BEGIN:VEVENT', 'UID:kalender-' + e.id + '-' + d(e.n) + '@local', 'DTSTAMP:' + d(A.t) + 'T000000Z', 'DTSTART;VALUE=DATE:' + d(e.n), 'DTEND;VALUE=DATE:' + d(e.n + 1), 'SUMMARY:' + esc(e.title), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title), 'TRIGGER:' + (e.on ? 'PT9H' : '-P1DT15H'), 'END:VALARM', 'END:VEVENT');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kalender//DE', ...ev, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
async function remind() {
  if (A.next === null) { alert('Trag zuerst eine Periode ein, dann kann die App erinnern.'); return; }
  if (A.next <= A.t) { alert('Die nächste Periode ist schon fällig. Trag sie ein, dann gibt es wieder Benachrichtigungen.'); return; }
  if (await give('kalender-benachrichtigungen.ics', 'text/calendar', icsText())) { S.remind = A.last.start; save(); render(); }
}
function reminders() {
  const ev = events(), L = $('remList'); L.textContent = '';
  const done = S.remind !== null && A.last && S.remind === A.last.start;
  $('remText').textContent = !ev.length ? 'Sobald eine Vorhersage da ist, kannst du hier Benachrichtigungen einrichten.' : done ? 'Für diesen Zyklus eingerichtet. Nach deiner nächsten Periode bitte neu übernehmen.' : S.remind !== null ? 'Ein neuer Zyklus hat begonnen. Übernimm die Benachrichtigungen neu, damit sie weiter stimmen.' : 'Dein iPhone meldet sich morgens um 9 Uhr, auch wenn die App geschlossen ist. Dafür kommen diese Termine in deinen iPhone-Kalender:';
  if (ev.length && !done) L.innerHTML = '<ul>' + ev.map(e => `<li><span>${dm(e.on ? e.n : e.n - 2)}, 9 Uhr</span>${e.title}</li>`).join('') + '</ul>';
  $('remBtn').hidden = !ev.length; $('remBtn').textContent = done ? 'Erneut übernehmen' : 'In den iPhone-Kalender übernehmen'; $('remBtn').classList.toggle('on', done);
  $('setDiscreet').checked = S.set.discreet;
}
$('setDiscreet').onchange = e => { S.set.discreet = e.target.checked; save(); reminders(); };
$('remBtn').onclick = remind;

/* ---- Einstieg ---- */
const intro = $('intro'), F = { born: 'iBorn', cm: 'iCm', kg: 'iKg', len: 'iLen' };
let only = false;
function openIntro(justMe) {
  only = justMe; for (const k in F) $(F[k]).value = S.set[k] === null ? '' : String(S.set[k]).replace('.', ',');
  $('iHorm').checked = S.set.horm; $('meErr').textContent = ''; $('pastErr').textContent = '';
  $('meNext').textContent = only ? 'Speichern' : 'Weiter'; $('meSkip').textContent = only ? 'Abbrechen' : 'Überspringen';
  $('me').hidden = false; $('past').hidden = true; intro.showModal();
}
function step2() { $('rows').textContent = ''; addRow(); $('me').hidden = true; $('past').hidden = false; intro.scrollTop = 0; }
function endIntro() { S.intro = true; sel = today(); const p = parts(sel); cur = { y: p.y, m: p.m }; intro.close(); commit(); goTo(p.y, p.m); }
$('me').onsubmit = e => {
  e.preventDefault(); const v = {}, name = { born: 'Geburtsjahr', cm: 'Größe', kg: 'Gewicht', len: 'Zyklus' };
  for (const [k, lo, hi] of LIMITS) {
    const raw = $(F[k]).value.trim().replace(',', '.'); if (!raw) { v[k] = null; continue; }
    const x = Number(raw); if (!(x >= lo && x <= hi) || (k !== 'kg' && !Number.isInteger(x))) { $('meErr').textContent = name[k] + ': Bitte einen Wert zwischen ' + lo + ' und ' + hi + ' eingeben.'; $(F[k]).focus(); return; }
    v[k] = x;
  }
  Object.assign(S.set, v, { horm: $('iHorm').checked }); commit();
  if (only) { intro.close(); return; } step2();
};
$('meSkip').onclick = () => { if (only) intro.close(); else step2(); };
$('pastSkip').onclick = endIntro;
intro.addEventListener('cancel', e => { if (!only) e.preventDefault(); });
function addRow() {
  const n = $('rows').children.length, d = document.createElement('div'); d.className = 'span';
  d.innerHTML = '<b>' + (n ? 'Davor' : 'Letzte Periode') + '</b><label>Von<input type="date" max="' + iso(today()) + '"></label><label>Bis<input type="date" max="' + iso(today()) + '"></label>';
  $('rows').append(d); $('addRow').hidden = n >= 5;
}
$('addRow').onclick = addRow;
$('past').onsubmit = e => {
  e.preventDefault(); const list = [], T = today();
  for (const d of $('rows').children) {
    const [a, b] = [...d.querySelectorAll('input')].map(x => x.value); if (!a && !b) continue;
    const err = m => { $('pastErr').textContent = m; };
    if (!a) return err('Bei einer Periode fehlt der erste Tag.');
    const s = un(a), z = b ? un(b) : Math.min(T, s + S.set.dur - 1);
    if (s > T || z > T) return err('Eintragen geht nur bis heute.');
    if (z < s) return err('„Bis“ liegt vor „Von“. Bitte ein Datum anpassen.');
    if (z - s > 13) return err('Eine Periode ist länger als 14 Tage. Bitte die Daten prüfen.');
    list.push([s, z]);
  }
  for (const [s, z] of list) for (let n = s; n <= z; n++) edit(n, x => { x.p = 1; });
  endIntro();
};
$('about').onclick = () => { dlg.close(); openIntro(true); };

/* ---- Start ---- */
$('demo').hidden = !DEMO;
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let seen = false; try { seen = sessionStorage.getItem('install') === '1'; } catch {}
$('install').hidden = DEMO || standalone || seen || !/iPhone|iPad/.test(navigator.userAgent);
$('installClose').onclick = () => { $('install').hidden = true; if (!S.intro) openIntro(false); try { sessionStorage.setItem('install', '1'); } catch {} };
// Nach Mitternacht oder beim Zurückkehren den heutigen Tag neu setzen
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastToday) { lastToday = today(); sel = lastToday; const p = parts(sel); study(); render(); if (view === 'monat') goTo(p.y, p.m); } });
addEventListener('resize', () => { if (view === 'verlauf') history(); });
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(() => {});
show('monat');
if (!S.intro && !broken && $('install').hidden) openIntro(false);
