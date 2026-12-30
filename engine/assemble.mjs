// ตัวประกอบเซสชัน: จากตัวชี้ความคืบหน้า + ไฟล์สัปดาห์ + สถานะข้อ → รายการขั้นที่หน้าเว็บเล่น · ฟังก์ชันล้วน
// สเปก: docs/cefr/03_learning_engine.md ข้อ 3 · เทสต์: tests/test_assemble.mjs
import { pickReview, gapMode } from './engine.mjs';

const idsOf = (s) => [...(s.check || []), ...(s.practice || [])];

// มติบอส 30 ธ.ค. 2569: ตัดการเขียนออกจากเส้นทางหลัก (เหลือ คำศัพท์ · ไวยากรณ์ · อ่าน · ฟัง)
// ข้อแก้ประโยค/รวมประโยค (รหัส -061..-064 ของทุกสัปดาห์) ย้ายไปอยู่ในมินิเกม "จับผิดประโยค" เท่านั้น
export const FIX_RE = /-06[1-4]$/;
export const isFixId = (id) => FIX_RE.test(String(id));
/** ชื่อและเวลาของเซสชันที่แสดงในหน้าวันนี้ · วันห้องฝึกเขียนเดิมกลายเป็นวันทบทวนรวม */
export const sessionInfo = (ses) => !ses ? { title: null, minutes: 20 }
  : ses.type === 'lab' ? { title: 'ทบทวนรวมของสัปดาห์', minutes: 15 } : { title: ses.title_th ?? null, minutes: ses.minutes ?? 20 };

/** ข้อทบทวนรวมของสัปดาห์: ข้อของวันที่ 1–4 ที่ยังไม่แน่น · เคยผิดมากก่อน แล้วข้อที่ยังไม่เคยเจอ */
export function recapIds(week, states, exclude, cap) {
  const ex = new Set(exclude), out = [];
  const ids = week.sessions.filter((s) => s.type === 'lesson').flatMap(idsOf).filter((id) => !ex.has(id) && !isFixId(id));
  const score = (id) => { const s = states[id]; return !s ? 1 : s.mastered ? 9 : s.wrong > 0 ? -s.wrong : 2; };
  for (const id of [...new Set(ids)].sort((a, b) => score(a) - score(b) || (a < b ? -1 : 1))) { if (out.length >= cap) break; if ((states[id] || {}).mastered) continue; out.push(id); }
  return out;
}

/** มินิเกมจับผิดประโยค: เลือก n ข้อ · ข้อที่ยังไม่เคยเล่นก่อน แล้วสุ่ม · pool = [id] */
export function pickFixGame(pool, seen, n, rng = Math.random) {
  return pool.map((id) => ({ id, k: (seen.has(id) ? 1 : 0) + rng() * 0.999 })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.id);
}

/** ตัวชี้เริ่มต้นของคอร์ส */
export const startPointer = () => ({ week: 1, day: 1, part: 'a', done: false });

/**
 * ประกอบเซสชัน
 * kind: 'full' | 'short' · pointer {week, day, part} · week = เนื้อหาไฟล์ course/.../wNN (object)
 * states = {itemId: สถานะ SRS} · day = เลขวัน · lastDay = เลขวันล่าสุดที่เรียน · pace = 10|20|40
 * oldPool = [itemId] ข้อสำรองของสัปดาห์ก่อน ๆ ที่ผู้เรียนยังไม่เคยเจอ (เซิร์ฟเวอร์คัดมาให้)
 * คืน { kind, mode, steps:[{step, ...}], reviewIds, advance } · advance = จะขยับตัวชี้หรือไม่เมื่อทำจบ
 */
export function buildSession({ kind, pointer, week, states, day, lastDay, pace, oldPool = [], cfg }) {
  const mode = gapMode(lastDay, day, cfg);
  const sess = week.sessions.find((s) => s.day === pointer.day);
  if (!sess) throw new Error('ไม่มีเซสชันของวันนี้ในไฟล์สัปดาห์');
  const today = idsOf(sess);
  const cap = kind === 'short' ? cfg.review.cap_short : mode === 'comeback' ? cfg.review.cap_comeback : cfg.review.cap_session;
  const live = Object.fromEntries(Object.entries(states).filter(([id]) => !isFixId(id)));   // ข้อแก้ประโยคไม่วนกลับมาในบทเรียนหลักแล้ว
  let review = pickReview(live, day, cap, today);
  if (kind === 'full' && week.week >= 2 && review.length < cap) {      // สลับหัวข้อ: เติมข้อใหม่จากสัปดาห์ก่อน ๆ
    const add = oldPool.filter((id) => !states[id] && !today.includes(id) && !review.includes(id)).slice(0, Math.min(cfg.review.new_old_items, cap - review.length));
    review = review.concat(add);
  }
  const stepReview = { step: 'review', ids: review };
  if (kind === 'short') return { kind, mode, steps: [stepReview], reviewIds: review, advance: false };
  if (sess.type === 'mock') return { kind, mode, steps: [{ step: 'mock', mock: sess.mock }], reviewIds: [], advance: true };
  const steps = [];
  const half = pace === 10;                                             // จังหวะเบา: วันแรกขั้น 1–2 วันถัดไปขั้น 3–5
  const partA = !half || pointer.part === 'a', partB = !half || pointer.part === 'b';
  if (partA) steps.push(stepReview);
  if (sess.type === 'lab') {                                            // วันทบทวนรวม (เดิมห้องฝึกเขียน)
    const prac = (sess.practice || []).filter((id) => !isFixId(id));
    const extra = recapIds(week, live, [...review, ...prac], Math.max(0, (cfg.review.cap_recap ?? 12) - review.length));
    if (partA) stepReview.ids = review = review.concat(extra);
    if (partB) steps.push({ step: 'practice', ids: prac }, { step: 'close', recap: true });
  } else {
    if (partA) steps.push({ step: 'learn', lesson: sess.lesson, check: sess.check || [], day: sess.day, title: sess.title_th });   // day/title ใช้เลือกโทนสีของบทเรียน
    if (partB) steps.push({ step: 'practice', ids: sess.practice || [] }, { step: 'close', classroom: sess.classroom });
  }
  return { kind, mode, steps, reviewIds: partA ? review : [], advance: true };
}

/** ขยับตัวชี้หลังทำเซสชันเต็มจบ · weeksTotal = 12 · จังหวะเบาขยับครึ่งเซสชัน */
export function advancePointer(pointer, pace, weeksTotal = 12, daysPerWeek = 6) {
  if (pointer.done) return pointer;
  if (pace === 10 && pointer.part === 'a' && pointer.day !== daysPerWeek) return { ...pointer, part: 'b' };   // ชุดย่อยวันที่ 6 ไม่แบ่งครึ่ง
  if (pointer.day < daysPerWeek) return { ...pointer, day: pointer.day + 1, part: 'a' };
  if (pointer.week < weeksTotal) return { week: pointer.week + 1, day: 1, part: 'a', done: false };
  return { ...pointer, done: true };
}

/** จำนวนเซสชันเต็มที่เหลือ (ใช้คำนวณวันจบ) */
export function remainingSessions(pointer, weeksTotal = 12, daysPerWeek = 6) {
  if (pointer.done) return 0;
  return (weeksTotal - pointer.week) * daysPerWeek + (daysPerWeek - pointer.day + 1) - (pointer.part === 'b' ? 0.5 : 0);
}

/** เลือกข้อของชุดย่อยจับเวลาจากข้อสำรอง · pool = [{id, skill, points, week}] · rng = ฟังก์ชันสุ่ม 0..1 (เซิร์ฟเวอร์ใช้ seed ต่อผู้ใช้) */
export function pickMock(pool, blueprint, seen, rng) {
  const out = [], short = {};
  for (const [skill, need] of Object.entries(blueprint)) {
    const cand = pool.filter((p) => p.skill === skill).map((p) => ({ p, k: (seen.has(p.id) ? 1 : 0) + rng() * 0.999 })).sort((a, b) => a.k - b.k).map((x) => x.p);
    let got = 0;
    for (const c of cand) { if (got + c.points > need) continue; out.push(c.id); got += c.points; if (got === need) break; }
    if (got < need) short[skill] = need - got;
  }
  return { ids: out, short };
}

/**
 * ชุดย่อยจับเวลาวันที่ 6 (course/cefr/_assessment.yaml weekly_mock) · pool = [{id, skill, points, week}] ข้อสำรองของสัปดาห์ ≤ week
 * สัปดาห์ 1 ใช้ข้อของสัปดาห์นี้ทั้งหมด · ตั้งแต่ mix_from_week: ราว 30% ของแต่ละทักษะมาจากสัปดาห์ก่อน ๆ (บทอ่านคงเป็นของสัปดาห์นี้)
 * ส่วนที่ขาดฝั่งใดเติมจากอีกฝั่ง · คืน { ids, short }
 */
export function mockPlan({ pool, week, blueprint, seen = new Set(), rng = Math.random, mixFrom = 2 }) {
  const now = pool.filter((p) => p.week === week), old = pool.filter((p) => p.week < week);
  const oldBp = {}, nowBp = {};
  for (const [k, n] of Object.entries(blueprint)) { const o = week >= mixFrom && k !== 'rd' ? Math.round(n * 0.3) : 0; oldBp[k] = o; nowBp[k] = n - o; }
  const a = pickMock(old, oldBp, seen, rng);
  for (const [k, n] of Object.entries(a.short)) nowBp[k] += n;                 // สัปดาห์ก่อนมีไม่พอ → เอาจากสัปดาห์นี้
  const b = pickMock(now.filter((p) => !a.ids.includes(p.id)), nowBp, seen, rng);
  const used = new Set([...a.ids, ...b.ids]);
  const c = pickMock(pool.filter((p) => !used.has(p.id)), b.short, seen, rng);  // ยังขาด → เติมจากข้อที่เหลือทั้งหมด
  return { ids: [...a.ids, ...b.ids, ...c.ids], short: c.short };
}

// มินิเกม "ถูกหรือผิด?" (บอส 30 ธ.ค. รอบ 2: เกมเดิมให้พิมพ์แก้ทั้งประโยค ดูซีเรียสและยากเกินไป)
// แปลงข้อไวยากรณ์ที่มีอยู่เป็นการ์ดประโยคเดียว ผู้เล่นแตะ ✅ ถูก หรือ ❌ ผิด ไม่ต้องพิมพ์
// ข้อเลือกตอบเว้นช่องเดียว → เติมคำตอบ = ประโยคถูก · เติมตัวลวง = ประโยคผิด (เหตุผลจาก why ของตัวลวง)
// ข้อแก้ประโยค (mode fix) → wrong / answer · ข้อรวมประโยคไม่ใช้
const THAI = /[\u0E00-\u0E7F]/;
const BLANK = /_{3,}/;
const plain = (s) => String(s ?? '').replace(/==|\+\+|~~/g, '');
export function quickSource(body) {
  if (!body) return null;
  if (body.kind === 'fix' && body.mode === 'fix' && body.wrong && body.answer) return { id: body.id, right: body.answer, wrongs: [{ s: body.wrong, why: body.why }], why: body.why, th: body.th };
  if (body.kind !== 'mcq' || body.skill !== 'gm' || !Array.isArray(body.choices) || typeof body.answer !== 'number') return null;
  const stem = String(body.stem ?? '');
  if ((stem.match(/_{3,}/g) || []).length !== 1 || THAI.test(stem) || stem.length > 140 || /\n/.test(stem)) return null;
  if (body.choices.some((c) => THAI.test(c.t) || !String(c.t).trim() || String(c.t).split(/\s+/).length > 6)) return null;
  const fill = (t) => stem.replace(BLANK, String(t).trim()).replace(/\s+([.,!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  const right = fill(body.choices[body.answer].t);
  const wrongs = body.choices.map((c, k) => k === body.answer ? null : { s: fill(c.t), why: c.why }).filter((w) => w && w.s !== right);
  if (!wrongs.length) return null;
  return { id: body.id, right, wrongs, why: body.choices[body.answer].why, th: null };
}
export const QUICK_N = 8;
export function quickCards(bodies, seen, n = QUICK_N, rng = Math.random, pRight = 0.4) {
  const src = bodies.map(quickSource).filter(Boolean);
  const pick = src.map((x) => ({ x, k: (seen.has(x.id) ? 1 : 0) + rng() * 0.999 })).sort((a, b) => a.k - b.k).slice(0, n).map((o) => o.x);
  return pick.map((x) => {
    const w = x.wrongs[Math.floor(rng() * x.wrongs.length)];
    const ok = rng() < pRight;
    return { id: x.id, s: ok ? x.right : w.s, ok, right: x.right, why: plain(ok ? x.why : (w.why || x.why)), th: x.th || null };
  });
}
