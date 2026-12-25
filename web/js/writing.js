// ห้องฝึกเขียน: ตัวตรวจตามโจทย์ของสัปดาห์ · ร่าง 1 → ร่าง 2 · สมุดงานเขียน (รอบพัฒนาการเรียน 2 · 25 ธ.ค. 2569)
// ไม่ใช้ AI ไม่ส่งข้อความออกจากเครื่อง · ตรวจได้ว่า "ใช้โครงสร้าง/คำที่โจทย์ต้องการครบไหม" ไม่ได้ตรวจไวยากรณ์ทุกคำ
// กติกาตรวจต่อห้องอยู่ใน lab.checks (ต้นทาง tools/lab_src/checks.txt)
import { el, esc, say, canSay } from './items.js';
import { SITE } from './config.js';
import { api } from './api.js';

const IRR_PAST = 'was|were|went|had|got|saw|took|made|came|left|found|lost|bought|met|felt|told|said|did|ate|drank|wrote|gave|thought|knew|began|ran|sat|stood|spent|paid|sent|kept|heard|forgot|became|brought|caught|taught|chose|broke|woke|won|led|built|held|lent|meant|put|read|set|cut|let|understood|fell|grew|drove|rode|flew|threw|wore|sold|slept|swam|sang|spoke|stole|hid|shut|lit|fed|fought|bit|dug|hung|rang|rose|shook|shot|sank|struck|swore|tore|wept|wound';
const IRR_PP = 'been|done|gone|had|got|gotten|seen|taken|made|come|left|found|lost|bought|met|felt|told|said|eaten|written|given|thought|known|begun|run|sat|stood|spent|paid|sent|kept|heard|forgotten|become|brought|caught|taught|chosen|broken|won|led|built|held|lent|meant|put|read|set|cut|let|understood|fallen|grown|driven|ridden|flown|thrown|worn|sold|slept|shown|risen|spoken|stolen|hidden|shut|lit|fed|fought|drunk|sung|swum|woken|withdrawn|overcome|undertaken';
const MACRO = { PAST: `\\b(?:\\w+ed|${IRR_PAST})\\b`, PP: `\\b(?:\\w+ed|${IRR_PP})\\b`, ING: '\\b\\w{2,}ing\\b', BE: '\\b(?:am|is|are|was|were)\\b' };
const LINKERS = ['first', 'then', 'after that', 'finally', 'in the end', 'because', 'so', 'but', 'however', 'although', 'also', 'moreover', 'furthermore', 'therefore', 'as a result', 'on the other hand', 'for example', 'for instance', 'in addition', 'whereas', 'while', 'in conclusion', 'on balance', 'nevertheless', 'despite', 'eventually', 'meanwhile', 'instead', 'otherwise', 'overall'];

/** ตัวพิมพ์เล็ก + เครื่องหมายคำพูดตรง · ความยาวเท่าเดิมเพื่อให้ตำแหน่งตรงกับข้อความจริง */
export const normW = (t) => String(t ?? '').toLowerCase().replace(/[’‘]/g, "'");
export const wordCount = (t) => (String(t ?? '').match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) || []).length;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const expand = (re) => re.replace(/\{(PAST|PP|ING|BE)\}/g, (_, k) => MACRO[k]);

/** หาวลีแบบทั้งคำ · คืน [{p, at:[start,end]}] วลีละ 1 ตำแหน่งแรก */
function findPhrases(n, list) {
  const out = [];
  for (const p of list) {
    const m = new RegExp(`(^|[^a-z0-9'])(${escRe(normW(p)).replace(/ /g, '\\s+')})(?=$|[^a-z0-9'])`).exec(n);
    if (m) out.push({ p, at: [m.index + m[1].length, m.index + m[1].length + m[2].length] });
  }
  return out;
}
function findRe(n, re) {
  const out = []; let r;
  try { r = new RegExp(expand(re), 'gim'); } catch { return out; }
  for (let m = r.exec(n); m; m = r.exec(n)) { if (m[0].length) out.push({ p: m[0], at: [m.index, m.index + m[0].length] }); else r.lastIndex++; if (out.length > 50) break; }
  // regex แบบ "ห้ามมี" (lookahead ที่ต้นข้อความ) จับได้ความยาว 0 → นับเป็นผ่าน 1 ครั้ง
  if (!out.length && /^\^\(\?!/.test(re) && r) { r.lastIndex = 0; if (r.test(n)) out.push({ p: '', at: [0, 0] }); }
  return out;
}

/** ตรวจงานเขียนหนึ่งร่าง · คืน { words, target, list:[{ok, th, hint?, info?}], ok, tot, spans, phrases:[{p, used}], vocab:[คำที่ใช้] } */
export function checkWriting(text, lab) {
  const t = String(text ?? ''), n = normW(t), words = wordCount(t), W = Number(lab.words) || 0, list = [], spans = [];
  const thai = /[\u0E00-\u0E7F]/.test(t);
  if (!words) return { words, target: W, list: [{ ok: false, th: 'ยังไม่ได้เขียน' }], ok: 0, tot: 1 + (W ? 1 : 0) + 1 + (lab.checks || []).length, spans, phrases: (lab.phrases || []).map((p) => ({ p, used: false })), vocab: [], links: [] };
  list.push(thai ? { ok: false, th: 'มีภาษาไทยปนอยู่ ลองเขียนเป็นภาษาอังกฤษทั้งหมด' } : { ok: true, th: 'เขียนเป็นภาษาอังกฤษล้วน' });
  if (W) list.push(words >= Math.round(W * 0.8) ? { ok: true, th: `ยาว ${words} คำ (เป้าประมาณ ${W} คำ)` } : { ok: false, th: `ยาว ${words} คำ ยังสั้นกว่าเป้า (ประมาณ ${W} คำ) ลองเพิ่มรายละเอียดหรือเหตุผล` });
  const sents = t.trim().split(/(?<=[.?!])\s+/).filter(Boolean), tail = t.trim().split(/[.?!]/).pop();
  // ท้ายข้อความต้องมีจุด ยกเว้นคำลงท้ายจดหมายสั้น ๆ (Thanks, Ton · Yours sincerely, ...)
  const endOk = /[.?!"”)]$/.test(t.trim()) || (/[.?!]/.test(t) && wordCount(tail) <= 12 && (/,/.test(tail) || wordCount(tail) <= 3));
  const capOk = !!t.trim() && sents.every((x) => /^["'“(]?[A-Z0-9]/.test(x)) && endOk && !/(^|[\s"(])i(\s|'|’)/.test(t);
  list.push(capOk ? { ok: true, th: 'ขึ้นต้นประโยคด้วยตัวใหญ่ และมีจุดท้ายประโยค' } : { ok: false, th: 'เช็กตัวพิมพ์ใหญ่ต้นประโยค (และคำว่า I) กับจุดท้ายประโยค' });
  for (const ck of lab.checks || []) {
    const hits = ck.any ? findPhrases(n, ck.any) : findRe(n, ck.re), need = ck.min ?? 1, ok = hits.length >= need;
    hits.forEach((h) => { if (h.at[1] > h.at[0]) spans.push(h.at); });
    const seen = [...new Set(hits.map((h) => t.slice(h.at[0], h.at[1]).trim()).filter(Boolean))].slice(0, 3);
    list.push({ ok, th: ck.th, hint: ok ? (seen.length ? `เจอ: ${seen.join(' · ')}` : '') : (need > 1 ? `เจอ ${hits.length} จากที่ต้องมีอย่างน้อย ${need}` + (seen.length ? ` (${seen.join(' · ')})` : '') : (ck.any ? `ลองใช้: ${ck.any.slice(0, 4).join(' · ')}` : '')) });
  }
  const vocab = (lab.vocab || []).filter((v) => findPhrases(n, [v]).length || new RegExp(`\\b${escRe(normW(v))}(s|es|ed|d|ing)?\\b`).test(n));
  const links = findPhrases(n, LINKERS).map((h) => h.p);
  const phrases = (lab.phrases || []).map((p) => ({ p, used: n.includes(normW(p)) }));
  const ok = list.filter((x) => x.ok).length;
  return { words, target: W, list, ok, tot: list.length, spans, phrases, vocab, links };
}

/** ระบายสีข้อความของผู้เรียนตรงจุดที่ตรวจเจอ (รวมช่วงที่ซ้อนกัน) */
export function markText(text, spans) {
  const t = String(text ?? ''), s = [...spans].sort((a, b) => a[0] - b[0]), m = [];
  for (const x of s) { const last = m[m.length - 1]; if (last && x[0] <= last[1]) last[1] = Math.max(last[1], x[1]); else m.push([...x]); }
  let out = '', i = 0;
  for (const [a, b] of m) { out += esc(t.slice(i, a)) + `<mark class="wk">${esc(t.slice(a, b))}</mark>`; i = b; }
  return (out + esc(t.slice(i))).replace(/\n/g, '<br>');
}

// ---------- ร่างที่ค้าง (ในเครื่อง) และสมุดงานเขียน (ในเครื่อง + ซิงก์กับบัญชี exam_journal · มติบอส 25 ธ.ค. 2569) ----------
const JKEY = 'cfk_journal';
export const labKey = (lab) => `${SITE.course}-w${lab.week || 0}`;
const draftKey = (lab) => 'cfk-wr-' + labKey(lab);
export function getJournal() { try { const a = JSON.parse(localStorage.getItem(JKEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
function putJournal(a) { try { localStorage.setItem(JKEY, JSON.stringify(a.slice(-200))); } catch { /* ไม่มีที่เก็บ */ } }
function getDraft(lab) { try { return JSON.parse(localStorage.getItem(draftKey(lab)) || 'null') || {}; } catch { return {}; } }
function putDraft(lab, d) { try { localStorage.setItem(draftKey(lab), JSON.stringify(d)); } catch { /* ไม่มีที่เก็บ */ } }
/** บันทึกงานลงสมุด (ห้องเดียวกันทับรายการเดิม) */
export function saveJournal(lab, d, r1, r2) {
  const a = getJournal().filter((x) => x.id !== labKey(lab));
  a.push({ id: labKey(lab), course: SITE.course, week: lab.week || 0, title: lab.title || '', ts: Date.now(), d1: d.d1 || '', d2: d.d2 || '',
    w1: r1 ? r1.words : 0, w2: r2 ? r2.words : 0, s1: r1 ? [r1.ok, r1.tot] : null, s2: r2 ? [r2.ok, r2.tot] : null, links: (r2 || r1 || {}).links?.length || 0, vocab: (r2 || r1 || {}).vocab?.length || 0 });
  putJournal(a);
  pushJournal();
}
/** ส่งงานที่ยังไม่ขึ้นบัญชี (up !== ts) · เงียบเมื่อออฟไลน์/ไม่ล็อกอิน แล้วค่อยส่งรอบหน้า */
export async function pushJournal() {
  if (!api.journalPut) return 0;
  const todo = getJournal().filter((x) => x.course === SITE.course && x.up !== x.ts).slice(-20);
  if (!todo.length) return 0;
  try {
    const r = await api.journalPut(todo);
    if (!r || r.error) return 0;
    const done = new Map(todo.map((x) => [x.id, x.ts]));
    putJournal(getJournal().map((x) => (done.get(x.id) === x.ts ? { ...x, up: x.ts } : x)));
    return todo.length;
  } catch { return 0; }
}
/** ดึงสมุดจากบัญชีมารวมกับในเครื่อง (ชิ้นที่แก้ล่าสุดชนะ) แล้วส่งชิ้นที่บัญชียังไม่มี */
export async function syncJournal() {
  if (!api.journalGet) return false;
  let r; try { r = await api.journalGet(); } catch { return false; }
  if (!r || r.error || !Array.isArray(r.entries)) return false;
  const a = getJournal(); let changed = false;
  for (const e of r.entries) {
    const id = `${SITE.course}-w${e.week}`, i = a.findIndex((x) => x.id === id), ts = Number(e.ts) || 0;
    if (i >= 0 && a[i].ts >= ts) { if (a[i].ts === ts && a[i].up !== ts) { a[i] = { ...a[i], up: ts }; changed = true; } continue; }
    const m = e.meta || {};
    const x = { id, course: SITE.course, week: e.week, title: e.title || '', ts, up: ts, d1: e.d1 || '', d2: e.d2 || '', w1: m.w1 || 0, w2: m.w2 || 0, s1: m.s1 || null, s2: m.s2 || null, links: m.links || 0, vocab: m.vocab || 0 };
    if (i >= 0) a[i] = x; else a.push(x);
    changed = true;
  }
  if (changed) putJournal(a);
  await pushJournal();
  return changed;
}

function resultHtml(r, id, text) {
  return `<div class="card wrfb" id="${id}"><div class="row"><h3 class="grow">ผลตรวจ</h3><span class="wrscore">${r.ok}/${r.tot}</span></div>
    <ul class="cklist">${r.list.map((x) => `<li class="${x.ok ? 'ck-ok' : 'ck-bad'}"><b>${x.ok ? '✓' : '✕'}</b><span>${esc(x.th)}${x.hint ? `<small>${esc(x.hint)}</small>` : ''}</span></li>`).join('')}</ul>
    ${r.vocab.length ? `<p class="small">ใช้ศัพท์ของสัปดาห์ ${r.vocab.length} คำ: <span class="en">${esc(r.vocab.join(', '))}</span></p>` : ''}
    <p class="small">คำเชื่อมที่ใช้ ${r.links.length} แบบ${r.links.length ? `: <span class="en">${esc(r.links.join(', '))}</span>` : ''}</p>
    <div class="wrtext en">${markText(text, r.spans)}</div>
    <p class="small muted">ระบายสีตรงจุดที่ระบบเจอ · ระบบตรวจว่าใช้โครงสร้างและคำที่โจทย์ต้องการครบไหม ไม่ได้ตรวจไวยากรณ์ทุกคำ ให้ใช้รายการตรวจตนเองด้านล่างประกอบ</p></div>`;
}

/** การ์ดลงมือเขียน: ร่าง 1 → ตรวจ → ตัวอย่างระดับดี + วลีเด่น → ร่าง 2 → ตรวจ → เทียบ · onDone(allPass) */
export function writingLab(lab, onDone) {
  const box = el('<div id="wrLab"></div>'), d = getDraft(lab), W = Number(lab.words) || 0;
  let r1 = d.d1 && d.c1 ? checkWriting(d.d1, lab) : null, r2 = d.d2 && d.c2 ? checkWriting(d.d2, lab) : null;
  const counter = (ta, out) => { const f = () => { out.textContent = `${wordCount(ta.value)}${W ? ` / ประมาณ ${W}` : ''} คำ`; }; ta.addEventListener('input', f); f(); };
  const draw = () => {
    box.innerHTML = `<label class="field">ร่างที่ 1 (บันทึกอัตโนมัติ · กดตรวจแล้วเก็บลงสมุดงานเขียนในบัญชี)<textarea id="labIn" spellcheck="false" rows="7">${esc(d.d1 || '')}</textarea></label>
      <p class="small wc" id="wc1"></p><button class="btn" id="labCheck">${r1 ? 'ตรวจร่างที่ 1 อีกครั้ง' : 'ตรวจร่างที่ 1'}</button><div id="fb1">${r1 ? resultHtml(r1, 'labFb', d.d1) : ''}</div><div id="stage2"></div>`;
    const ta = box.querySelector('#labIn'); counter(ta, box.querySelector('#wc1'));
    ta.addEventListener('input', () => { d.d1 = ta.value; putDraft(lab, d); });
    box.querySelector('#labCheck').onclick = () => {
      if (wordCount(ta.value) < 3) { box.querySelector('#fb1').innerHTML = '<p class="note">เขียนอย่างน้อยสองสามประโยคก่อน แล้วค่อยกดตรวจนะ</p>'; return; }
      d.d1 = ta.value; d.c1 = 1; putDraft(lab, d); r1 = checkWriting(d.d1, lab); saveJournal(lab, d, r1, r2); draw();
      box.querySelector('#labFb')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
    if (r1) stage2();
  };
  const stage2 = () => {
    const host = box.querySelector('#stage2');
    const chips = r1.phrases.map((x) => `<span class="phr${x.used ? ' used' : ''}">${x.used ? '✓ ' : ''}${esc(x.p)}</span>`).join('');
    host.innerHTML = `<div class="card" id="goodModel"><p class="small">ตัวอย่างระดับดี · ลองหยิบวลีที่ชอบไปใช้ในร่างที่ 2</p><p class="en">${esc(lab.model_good)}</p>
        ${canSay() ? '<button class="btn quiet" id="sayGood">ฟังตัวอย่าง</button>' : ''}<p class="small">วลีเด่น</p><div class="phrs" id="labPhr">${chips}</div></div>
      <label class="field">ร่างที่ 2 · แก้จุดที่ยังขาด แล้วเขียนใหม่โดยไม่ดูโครง<textarea id="labIn2" spellcheck="false" rows="7">${esc(d.d2 ?? d.d1 ?? '')}</textarea></label>
      <p class="small wc" id="wc2"></p><button class="btn" id="labCheck2">ตรวจร่างที่ 2</button><div id="fb2">${r2 ? resultHtml(r2, 'labFb2', d.d2) + compareHtml() : ''}</div>`;
    host.querySelector('#sayGood')?.addEventListener('click', () => say(lab.model_good, 0.9));
    const ta2 = host.querySelector('#labIn2'); counter(ta2, host.querySelector('#wc2'));
    ta2.addEventListener('input', () => { d.d2 = ta2.value; putDraft(lab, d); });
    host.querySelector('#labCheck2').onclick = () => {
      d.d2 = ta2.value; d.c2 = 1; putDraft(lab, d); r2 = checkWriting(d.d2, lab); saveJournal(lab, d, r1, r2);
      host.querySelector('#fb2').innerHTML = resultHtml(r2, 'labFb2', d.d2) + compareHtml();
      host.querySelector('#labFb2').scrollIntoView({ block: 'start', behavior: 'smooth' });
      onDone(r2.ok === r2.tot);
    };
  };
  const compareHtml = () => {
    const up = r2.ok - r1.ok, all = r2.ok === r2.tot, used = r2.phrases.filter((x) => x.used).length;
    return `<div class="cheer ${all || up > 0 ? 'ok' : 'try'}" id="wrCompare"><span class="pop">${all ? '🏅' : up > 0 ? '📈' : '✍️'}</span><div>
      <b>${all ? 'ร่างที่ 2 ผ่านครบทุกจุด!' : up > 0 ? `ร่างที่ 2 ดีขึ้น ${up} จุด` : 'ได้ฝึกเขียนอีกรอบแล้ว'}</b>
      <small>ร่างที่ 1 ผ่าน ${r1.ok}/${r1.tot} · ร่างที่ 2 ผ่าน ${r2.ok}/${r2.tot} · ${r1.words} → ${r2.words} คำ · ใช้วลีเด่น ${used}/${r2.phrases.length}</small></div></div>`;
  };
  draw();
  return box;
}

/** สรุปพัฒนาการจากสมุด (คอร์สปัจจุบัน) */
export function journalStats(a = getJournal().filter((x) => x.course === SITE.course)) {
  const e = [...a].sort((x, y) => x.week - y.week || x.ts - y.ts), w = (x) => x.w2 || x.w1;
  return { n: e.length, first: e[0], last: e[e.length - 1], wordsFrom: e.length ? w(e[0]) : 0, wordsTo: e.length ? w(e[e.length - 1]) : 0,
    linksFrom: e.length ? e[0].links : 0, linksTo: e.length ? e[e.length - 1].links : 0, revised: e.filter((x) => x.d2 && x.s2).length };
}
export function journalCard() {
  const s = journalStats();
  if (!s.n) return '<div class="card" id="journalCard"><h2>สมุดงานเขียน</h2><p class="small">งานจากห้องฝึกเขียน (วันที่ 5 ของทุกสัปดาห์) จะเก็บไว้ที่นี่ ให้ย้อนดูพัฒนาการของตัวเองได้ บันทึกไว้กับบัญชีของคุณ เปิดเครื่องไหนก็เห็น</p></div>';
  return `<a class="card knownline" id="journalCard" href="#journal"><b>สมุดงานเขียน ${s.n} ชิ้น</b><span class="small">${s.n > 1 ? `สัปดาห์ ${s.first.week} เขียน ${s.wordsFrom} คำ → สัปดาห์ ${s.last.week} เขียน ${s.wordsTo} คำ · คำเชื่อม ${s.linksFrom} → ${s.linksTo} แบบ` : `ล่าสุด ${s.wordsTo} คำ`} · แก้เป็นร่างที่ 2 แล้ว ${s.revised} ชิ้น · เปิดดู</span></a>`;
}
export async function viewJournal(root, go) {
  await syncJournal();
  const a = getJournal().filter((x) => x.course === SITE.course).sort((x, y) => y.week - x.week || y.ts - x.ts), s = journalStats();
  root.innerHTML = `<div class="topbar"><button class="x" id="jBack">← ผล</button><span class="small">${esc(SITE.brand)}</span></div>
    <h1>สมุดงานเขียน</h1><p class="small" id="jNote">งานทุกชิ้นบันทึกไว้กับบัญชีของคุณ เปิดจากเครื่องไหนก็เห็น · ขอลบได้ทุกเมื่อ (ดูหน้านโยบายความเป็นส่วนตัว)</p>
    ${s.n > 1 ? `<div class="knowngrid"><div><b>${s.wordsFrom}→${s.wordsTo}</b><span>จำนวนคำ</span><small>สัปดาห์ ${s.first.week} → ${s.last.week}</small></div><div><b>${s.linksFrom}→${s.linksTo}</b><span>คำเชื่อม</span><small>จำนวนแบบที่ใช้</small></div><div><b>${s.revised}</b><span>แก้เป็นร่าง 2</span><small>จาก ${s.n} ชิ้น</small></div></div>` : ''}
    ${a.length ? a.map((x) => `<details class="card jitem"><summary><b>สัปดาห์ ${x.week}</b> ${esc(x.title.replace(/^ห้องฝึกเขียน\s*/, ''))}<small>${x.w2 || x.w1} คำ${x.s2 ? ` · ร่าง 2 ผ่าน ${x.s2[0]}/${x.s2[1]}` : x.s1 ? ` · ร่าง 1 ผ่าน ${x.s1[0]}/${x.s1[1]}` : ''}</small></summary>
      ${x.d2 ? `<p class="small">ร่างที่ 2</p><div class="wrtext en">${esc(x.d2).replace(/\n/g, '<br>')}</div>` : ''}<p class="small">ร่างที่ 1</p><div class="wrtext en">${esc(x.d1).replace(/\n/g, '<br>')}</div></details>`).join('')
      : '<p class="note">ยังไม่มีงานเขียน เริ่มได้ที่ห้องฝึกเขียนวันที่ 5 ของแต่ละสัปดาห์</p>'}`;
  root.querySelector('#jBack').onclick = () => go('results');
}
