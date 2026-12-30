// โหมดสาธิต: "เซิร์ฟเวอร์จำลอง" ในเบราว์เซอร์ ใช้เครื่องยนต์ตัวเดียวกับของจริง เก็บสถานะใน localStorage
// ใช้ทดสอบและให้บอสลองเล่นโดยไม่ต้องมีฐานข้อมูล · ข้อมูลเนื้อหา (มีเฉลย) มาจาก DEMO_DATA ที่ build ใส่ให้เฉพาะ dist-demo/ ห้าม deploy
// พฤติกรรมต้องตรงกับ supabase/functions/exam-api (สัญญาเดียวกัน) เพื่อให้หน้าเว็บสลับไปของจริงได้โดยไม่แก้
import { knownBySkill, dayNo, srsUpdate, weekProgress, weekStart, projectFinish, recentRate, readiness, placementEstimate } from './engine/engine.mjs';
import { buildSession, advancePointer, remainingSessions, startPointer, mockPlan, isFixId, pickFixGame, sessionInfo } from './engine/assemble.mjs';
import { grade, strip } from './engine/grade.mjs';
import { quote, PRODUCTS } from './engine/pricing.mjs';
import { load, save, drop } from './store.js';
import { SITE, OPEN_COURSES } from './config.js';

const KEY = () => (SITE.course === 'b1' ? 'cfk-demo' : 'cfk-demo-' + SITE.course);   // แยกข้อมูลสาธิตต่อคอร์ส
const fresh = () => ({ enrol: null, states: {}, events: [], sessions: [], offset: 0 });
const st = () => load(KEY(), fresh());
const put = (s) => save(KEY(), s);
const cfgOf = () => globalThis.DEMO_DATA.config;
const nowMs = (s) => Date.now() + (s.offset || 0) * 86400000;
const today = (s) => dayNo(nowMs(s), cfgOf());
const weekOf = (n) => ((globalThis.DEMO_DATA.courses || {})[SITE.course] || globalThis.DEMO_DATA.course).weeks.find((w) => w.week === n) || null;
const itemOf = (id) => globalThis.DEMO_DATA.items[id];

export const demoApi = {
  mode: 'demo',
  // แบบวัดระดับ (ไม่ต้องล็อกอิน) · ส่งข้อแบบตัดเฉลยเหมือนเซิร์ฟเวอร์จริง และตรวจด้วยตัวตรวจตัวเดียวกัน
  async placementItems() {
    const its = Object.values(globalThis.DEMO_DATA.items).filter((i) => /^cefr-pl-\d{4}$/.test(i.id)).sort((a, b) => a.id.localeCompare(b.id));
    return { items: its.map((i) => ({ ...strip(i, (a) => a), band: i.band })), time_min: 20 };
  },
  async placementGrade(answers) {
    const scores = { a2: [0, 0], b1: [0, 0], b2: [0, 0], c1: [0, 0] }, bySkill = {};
    for (const it of Object.values(globalThis.DEMO_DATA.items).filter((i) => /^cefr-pl-\d{4}$/.test(i.id))) {
      const qs = it.questions ? it.questions.length : 1;
      for (let q = 0; q < qs; q++) {
        const ok = grade(it, q, answers[qs > 1 ? `${it.id}:${q}` : it.id]);
        if (scores[it.band]) { scores[it.band][1]++; if (ok) scores[it.band][0]++; }
        (bySkill[it.skill] ||= [0, 0])[1]++; if (ok) bySkill[it.skill][0]++;
      }
    }
    return { result: { ...placementEstimate(scores, cfgOf()), scores, by_skill: bySkill } };
  },
  async status() {
    const now = Date.now();
    return { entitlements: [{ product: 'cefr-b1', expires_at: now + 180 * 86400000 }, { product: 'cefr-b2', expires_at: now + 180 * 86400000 }, { product: 'cefr-c1', expires_at: now + 180 * 86400000 }], prices: [...OPEN_COURSES.map((c) => 'cefr-' + c), 'cefr-extend'].map((p) => quote(p, now)), orders: [] };   // เหมือนเว็บจริง: ขายเฉพาะคอร์สที่มีเนื้อหา
  },
  async checkout() { return { url: '#buy', demo: true }; },          // โหมดสาธิตไม่จ่ายเงินจริง
  async verify() { return { credited: 0, pending: 0 }; },
  async enrol({ pace = 20, target_date = null, slot = null } = {}) {
    const s = st();
    s.enrol = { ...(s.enrol || { ...startPointer(), last_day: null }), pace, target_date, slot };
    put(s); return { ok: true };
  },
  async home() {
    const s = st();
    if (!s.enrol) return { error: 'not_enrolled' };
    const d = today(s), en = s.enrol, pointer = { week: en.week, day: en.day, part: en.part, done: en.done };
    const days = [...new Set(s.sessions.map((x) => x.day_no))];
    const w0 = weekStart(d);
    const wk = weekOf(pointer.week), sess = wk && wk.sessions.find((x) => x.day === pointer.day);
    const prac = {};
    for (const e of s.events) {
      if (!e.first || e.day_no < d - 14 || !['check', 'practice', 'mock'].includes(e.mode)) continue;
      const k = itemOf(e.item).skill; (prac[k] ||= { correct: 0, n: 0 }).n++; if (e.correct) prac[k].correct++;
    }
    const ready = {}; for (const k of Object.keys(prac)) ready[k] = readiness(null, prac[k], cfgOf());
    return {
      stars: s.stars || null,
      pointer, pace: en.pace, day: d, due: Object.values(s.states).filter((x) => x.due <= d).length,
      week: { ...weekProgress(days, d, cfgOf()), days: [0, 1, 2, 3, 4, 5, 6].map((i) => days.includes(w0 + i)), todayIndex: d - w0 },
      readiness: ready, checkpoints: (s.cps || []).filter((c) => c.score).map((c) => ({ n: c.n, score: c.score })), access: { level: 'paid', full: true, short: true, checkpoint: true }, finish_day: projectFinish(remainingSessions(pointer), en.pace, d, cfgOf(), recentRate(s.sessions, en.pace, d, cfgOf())),
      full_sessions: s.sessions.filter((x) => x.kind === 'full').length,
      minutes: s.sessions.reduce((a, x) => a + (x.minutes || 0), 0),
      title: sessionInfo(sess).title, theme: wk ? wk.theme_th : null, session_minutes: sessionInfo(sess).minutes,
      content_missing: !wk, done_today: s.sessions.some((x) => x.day_no === d && x.kind !== 'short'),
      known: knownBySkill(Object.entries(s.states).map(([item_id, x]) => ({ item_id, ...x })), new Proxy({}, { get: (_, id) => (itemOf(id) || {}).skill })),
    };
  },
  async session({ kind = 'full' } = {}) {
    const s = st(), en = s.enrol;
    if (!en) return { error: 'not_enrolled' };
    const d = today(s), pointer = { week: en.week, day: en.day, part: en.part, done: en.done };
    const wk = weekOf(pointer.week);
    if (!wk) return { error: 'content_missing' };
    const plan = buildSession({ kind, pointer, week: wk, states: s.states, day: d, lastDay: en.last_day, pace: en.pace, oldPool: [], cfg: cfgOf() });
    const mockStep = plan.steps.find((x) => x.step === 'mock');
    if (mockStep) {                                          // เหมือนเซิร์ฟเวอร์จริง: เลือกจากข้อสำรอง (pool: true) ของสัปดาห์ ≤ สัปดาห์นี้
      const re = new RegExp(`^cefr-${SITE.course}-w(\\d{2})-\\d{3}$`);
      const pool = Object.values(globalThis.DEMO_DATA.items).filter((i) => i.pool && re.test(i.id)).map((i) => ({ id: i.id, skill: i.skill, week: Number(i.id.match(re)[1]), points: i.questions ? i.questions.length : 1 })).filter((p) => p.week <= pointer.week);
      const seen = new Set(s.events.filter((e) => e.mode === 'mock').map((e) => e.item));
      mockStep.ids = mockPlan({ pool, week: pointer.week, blueprint: mockStep.mock.blueprint || { gm: 9, vo: 6, rd: 3, li: 2 }, seen, rng: () => 0.5 }).ids;
    }
    const need = new Set();
    for (const x of plan.steps) { for (const id of x.ids || []) need.add(id); for (const id of x.check || []) need.add(id); }
    return { plan, items: Object.fromEntries([...need].map((id) => [id, itemOf(id)])), day: d, pointer };
  },
  async sync({ events = [], completed = null, stars = null } = {}) {
    const s = st(), d = today(s), graded = [];
    if (stars) s.stars = stars;                             // เหมือนเซิร์ฟเวอร์จริง: เก็บดาวไว้กับการสมัครเรียน
    const seen = new Set(s.events.map((e) => e.eid)), answered = new Set(s.events.map((e) => `${e.item}:${e.q}`));
    for (const e of [...events].sort((a, b) => a.ts - b.ts)) {
      const it = itemOf(e.item);
      if (!it || seen.has(e.eid)) continue;
      seen.add(e.eid);
      const q = e.q || 0, ok = grade(it, q, e.answer), key = `${e.item}:${q}`;
      s.events.push({ eid: e.eid, item: e.item, q, correct: ok, first: !answered.has(key), mode: e.mode, day_no: d });
      answered.add(key);
      if (!it.questions && !isFixId(e.item)) s.states[e.item] = srsUpdate(s.states[e.item] || null, ok, d, cfgOf());
      graded.push({ eid: e.eid, correct: ok });
    }
    let pointer = { week: s.enrol.week, day: s.enrol.day, part: s.enrol.part, done: s.enrol.done };
    if (completed) {
      s.sessions.push({ kind: completed.kind, day_no: d, minutes: Math.min(completed.minutes || 0, 120), week: pointer.week, day: pointer.day });
      if (completed.kind === 'full' || completed.kind === 'mock') pointer = advancePointer(pointer, s.enrol.pace);
      Object.assign(s.enrol, pointer, { last_day: d });
    }
    put(s); return { accepted: graded.length, pointer, graded };
  },
  // ชุดวัดผล: เหมือน exam-api checkpoint_start/submit · ลำดับชุดคงที่ a b c ในโหมดสาธิต
  async checkpointStart(n) {
    const s = st(), form = 'abc'[n - 1];
    const its = Object.values(globalThis.DEMO_DATA.items).filter((i) => i.id.startsWith(`cefr-${SITE.course}-cp${form}-`)).sort((a, b) => a.id.localeCompare(b.id));
    if (!its.length) return { error: 'content_missing' };
    const cps = (s.cps ||= []); if (!cps.find((c) => c.n === n)) { cps.push({ n, form, ids: its.map((i) => i.id) }); put(s); }
    return { n, form, time_min: 40, items: its.map((i) => strip(i)) };
  },
  async checkpointSubmit(n, answers) {
    const s = st(), cp = (s.cps || []).find((c) => c.n === n);
    if (!cp) return { error: 'not_started' }; if (cp.score) return { error: 'already_done' };
    const by = {}; let total = 0, max = 0;
    for (const id of cp.ids) { const it = itemOf(id), qs = it.questions ? it.questions.length : 1;
      for (let q = 0; q < qs; q++) { const ok = grade(it, q, answers[qs > 1 ? `${id}:${q}` : id]); (by[it.skill] ||= { correct: 0, n: 0 }).n++; max++; if (ok) { by[it.skill].correct++; total++; } } }
    cp.score = { total, max, pct: max ? Math.round(100 * total / max) : 0, by_skill: by }; put(s);
    return { score: cp.score, extended: false, items: Object.fromEntries(cp.ids.map((id) => [id, itemOf(id)])) };
  },
  async journalGet() { return { entries: Object.values(st().journal || {}) }; },
  async journalPut(entries) {                                // เหมือนเซิร์ฟเวอร์จริง: หนึ่งชิ้นต่อสัปดาห์ เวลาแก้ล่าสุดชนะ
    const s = st(), j = (s.journal ||= {}); let n = 0;
    for (const e of entries.slice(0, 20)) { const w = Math.floor(Number(e.week)); if (!(w >= 0 && w <= 12) || (j[w] && j[w].ts >= e.ts)) continue;
      j[w] = { week: w, title: e.title || '', d1: e.d1 || '', d2: e.d2 || '', ts: e.ts, meta: { w1: e.w1, w2: e.w2, s1: e.s1, s2: e.s2, links: e.links, vocab: e.vocab } }; n++; }
    put(s); return { saved: n };
  },
  async fixGame() {                                          // เหมือน exam-api fix_game · โหมดสาธิตเล่นได้ถึงสัปดาห์ที่เรียนอยู่
    const s = st(); if (!s.enrol) return { error: 'not_enrolled' };
    const re = new RegExp(`^cefr-${SITE.course}-w(\\d{2})-\\d{3}$`), maxW = Math.max(1, s.enrol.done ? 12 : s.enrol.week);
    const pool = Object.values(globalThis.DEMO_DATA.items).filter((i) => i.kind === 'fix' && isFixId(i.id) && re.test(i.id) && Number(i.id.match(re)[1]) <= maxW).map((i) => i.id);
    if (!pool.length) return { error: 'content_missing' };
    const ids = pickFixGame(pool, new Set(s.events.filter((e) => e.mode === 'extra').map((e) => e.item)), 5);
    return { ids, items: Object.fromEntries(ids.map((id) => [id, itemOf(id)])), weeks: maxW, total: pool.length };
  },
  async report({ item_id, why }) { const s = st(); (s.reports ||= []).push({ item_id, why, at: Date.now() }); put(s); return { ok: true }; },
  // เฉพาะโหมดสาธิต: เลื่อนวัน และล้างข้อมูล
  demoShiftDay(n) { const s = st(); s.offset = (s.offset || 0) + n; put(s); return s.offset; },
  demoReset() { drop(KEY()); },
  demoState() { return st(); },
};
