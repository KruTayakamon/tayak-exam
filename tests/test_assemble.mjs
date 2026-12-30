// เทสต์ตัวประกอบเซสชันกับเนื้อหาสัปดาห์ 1 ของ b1 · รัน: python3 bank/build.py && node tests/test_assemble.mjs
import fs from 'node:fs';
import * as A from '../engine/assemble.mjs';
const cfg = JSON.parse(fs.readFileSync(new URL('../engine/config.json', import.meta.url)));
const course = JSON.parse(fs.readFileSync(new URL('../build/course_cefr_b1.json', import.meta.url)));
const w1 = course.weeks[0];
let fails = 0;
const eq = (a, b, name) => { const ok = JSON.stringify(a) === JSON.stringify(b); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : `  ได้ ${JSON.stringify(a)} ควรเป็น ${JSON.stringify(b)}`)); if (!ok) fails++; };
const base = { week: w1, states: {}, day: 100, lastDay: 99, pace: 20, cfg };
let s = A.buildSession({ ...base, kind: 'full', pointer: A.startPointer() });
eq(s.steps.map((x) => x.step), ['review', 'learn', 'practice', 'close'], 'เซสชันเต็มไม่มีขั้นเขียน (มติ 30 ธ.ค.)');
eq([s.steps[0].ids.length, s.steps[1].check.length, s.steps[2].ids.length], [0, 2, 10], 'วันแรกยังไม่มีข้อทบทวน มีข้อเช็ก 2 และข้อฝึก 10');
const states = { 'cefr-b1-w01-001': { due: 99, lapses: 0 }, 'cefr-b1-w01-013': { due: 100, lapses: 1 }, 'cefr-b1-w01-014': { due: 120, lapses: 0 } };
s = A.buildSession({ ...base, kind: 'full', pointer: { week: 1, day: 2, part: 'a' }, states });
eq(s.steps[0].ids, ['cefr-b1-w01-001'], 'ทบทวนเฉพาะข้อที่ถึงกำหนด และไม่เอาข้อที่อยู่ในบทเรียนวันนี้');
s = A.buildSession({ ...base, kind: 'short', pointer: { week: 1, day: 3, part: 'a' }, states });
eq([s.steps.map((x) => x.step), s.advance, s.steps[0].ids], [['review'], false, ['cefr-b1-w01-001', 'cefr-b1-w01-013']], 'เซสชันสั้นมีแต่ทบทวน และไม่ขยับตัวชี้');
s = A.buildSession({ ...base, kind: 'full', pointer: { week: 1, day: 5, part: 'a' } });
eq(s.steps.map((x) => x.step), ['review', 'practice', 'close'], 'วันที่ 5 เป็นทบทวนรวม ไม่มีห้องฝึกเขียน');
eq([s.steps[0].ids.length, s.steps[1].ids.some(A.isFixId), s.steps[2].recap], [12, false, true], 'ทบทวนรวม 12 ข้อจากวันที่ 1–4 · ไม่มีข้อแก้ประโยค');
{ const st = { 'cefr-b1-w01-005': { due: 999, wrong: 2, mastered: false }, 'cefr-b1-w01-003': { due: 999, wrong: 0, mastered: true }, 'cefr-b1-w01-061': { due: 1, wrong: 1 } };
  const r = A.buildSession({ ...base, states: st, kind: 'full', pointer: { week: 1, day: 5, part: 'a' } });
  eq([r.steps[0].ids[0], r.steps[0].ids.includes('cefr-b1-w01-003'), r.steps[0].ids.includes('cefr-b1-w01-061')], ['cefr-b1-w01-005', false, false], 'ทบทวนรวมเอาข้อที่เคยผิดก่อน ข้ามข้อที่แน่นแล้วและข้อแก้ประโยค'); }
eq([A.sessionInfo(w1.sessions[4]).title, A.sessionInfo(w1.sessions[0]).title], ['ทบทวนรวมของสัปดาห์', w1.sessions[0].title_th], 'ชื่อวันที่ 5 ในหน้าวันนี้');
eq(A.pickFixGame(['a', 'b', 'c', 'd'], new Set(['a', 'b']), 2, () => 0.5).sort(), ['c', 'd'], 'มินิเกมเลือกข้อที่ยังไม่เคยเล่นก่อน');
s = A.buildSession({ ...base, kind: 'full', pointer: { week: 1, day: 6, part: 'a' } });
eq([s.steps[0].step, s.steps[0].mock.items], ['mock', 20], 'วันที่ 6 เป็นชุดย่อย');
const a = A.buildSession({ ...base, kind: 'full', pace: 10, pointer: { week: 1, day: 1, part: 'a' } }), b = A.buildSession({ ...base, kind: 'full', pace: 10, pointer: { week: 1, day: 1, part: 'b' } });
eq([a.steps.map((x) => x.step), b.steps.map((x) => x.step)], [['review', 'learn'], ['practice', 'close']], 'จังหวะเบาแบ่งเซสชันเป็นสองวัน');
eq(A.buildSession({ ...base, kind: 'full', lastDay: 90, pointer: A.startPointer() }).mode, 'comeback', 'หายไป 10 วัน เข้าโหมดกลับมาใหม่');
const w2 = { ...w1, week: 2 };
s = A.buildSession({ ...base, week: w2, kind: 'full', pointer: { week: 2, day: 1, part: 'a' }, oldPool: ['old-1', 'old-2', 'old-3'] });
eq(s.steps[0].ids, ['old-1', 'old-2'], 'ตั้งแต่สัปดาห์ 2 เติมข้อใหม่จากสัปดาห์ก่อนได้ไม่เกิน 2 ข้อ');
// ตัวชี้
let p = A.startPointer(); for (let i = 0; i < 6; i++) p = A.advancePointer(p, 20);
eq(p, { week: 2, day: 1, part: 'a', done: false }, 'ครบ 6 เซสชันขึ้นสัปดาห์ใหม่');
p = A.startPointer(); let n = 0; while (!p.done && n < 500) { p = A.advancePointer(p, 20); n++; }
eq(n, 72, 'คอร์สมี 72 เซสชันที่จังหวะมาตรฐาน');
p = A.startPointer(); n = 0; while (!p.done && n < 500) { p = A.advancePointer(p, 10); n++; }
eq(n, 132, 'จังหวะเบา: 60 เซสชันแบ่งครึ่ง + 12 ชุดย่อย = 132 วันเรียน');
eq([A.remainingSessions(A.startPointer()), A.remainingSessions({ week: 12, day: 6, part: 'a' }), A.remainingSessions({ week: 1, day: 1, part: 'b' })], [72, 1, 71.5], 'เซสชันที่เหลือ');
// ชุดย่อย
const pool = [{ id: 'g1', skill: 'gm', points: 1 }, { id: 'g2', skill: 'gm', points: 1 }, { id: 'g3', skill: 'gm', points: 1 }, { id: 'r1', skill: 'rd', points: 4 }, { id: 'r2', skill: 'rd', points: 2 }];
let m = A.pickMock(pool, { gm: 2, rd: 2 }, new Set(['g1']), () => 0.5);
eq([m.ids, m.short], [['g2', 'g3', 'r2'], {}], 'ชุดย่อยเลือกข้อที่ยังไม่เคยเจอก่อน และไม่เกินคะแนนของทักษะ');
m = A.pickMock(pool, { gm: 4 }, new Set(), () => 0.5);
eq(m.short, { gm: 1 }, 'ข้อสำรองไม่พอ ต้องรายงานจำนวนที่ขาด');
// ชุดย่อยวันที่ 6: สัปดาห์ 1 ใช้ของสัปดาห์นี้ · สัปดาห์ 2+ ราว 30% มาจากสัปดาห์ก่อน · ขาดฝั่งไหนเติมจากอีกฝั่ง
const mk = (w, sk, n, pts = 1) => Array.from({ length: n }, (_, i) => ({ id: `w${w}${sk}${i}`, skill: sk, points: pts, week: w }));
const bp = { gm: 9, vo: 6, rd: 3, li: 2 };
const poolW = [...mk(1, 'gm', 9), ...mk(1, 'vo', 6), ...mk(1, 'rd', 1, 3), ...mk(1, 'li', 2), ...mk(2, 'gm', 9), ...mk(2, 'vo', 6), ...mk(2, 'rd', 1, 3), ...mk(2, 'li', 2)];
const pts = (ids) => ids.reduce((a, id) => a + poolW.find((p) => p.id === id).points, 0);
let mp = A.mockPlan({ pool: poolW.filter((p) => p.week === 1), week: 1, blueprint: bp, rng: () => 0.5 });
eq([pts(mp.ids), mp.short], [20, {}], 'ชุดย่อยสัปดาห์ 1 ได้ครบ 20 คะแนนจากข้อสำรองสัปดาห์ 1');
mp = A.mockPlan({ pool: poolW, week: 2, blueprint: bp, rng: () => 0.5 });
const oldPts = pts(mp.ids.filter((id) => id.startsWith('w1')));
eq([pts(mp.ids), oldPts, mp.ids.filter((id) => id.startsWith('w2rd')).length], [20, 6, 1], 'สัปดาห์ 2: 20 คะแนน 6 คะแนนจากสัปดาห์ก่อน บทอ่านเป็นของสัปดาห์นี้');
mp = A.mockPlan({ pool: [...poolW.filter((p) => p.week === 2)], week: 2, blueprint: bp, rng: () => 0.5 });
eq([pts(mp.ids), mp.short], [20, {}], 'ไม่มีข้อสำรองสัปดาห์ก่อน → เติมจากสัปดาห์นี้จนครบ');
// เกม ถูกหรือผิด?: ข้อเลือกตอบเว้นช่องเดียว → ประโยคถูก/ผิด · ข้อแก้ประโยค → wrong/answer · ข้อรวมประโยคและโจทย์มีภาษาไทยไม่ใช้
const QB = [
  { id: 'q1', kind: 'mcq', skill: 'gm', stem: 'She ____ to work every day.', answer: 0, choices: [{ t: 'goes', why: '++goes++' }, { t: 'go', why: 'she ต้องเติม -es' }] },
  { id: 'q2', kind: 'fix', mode: 'fix', skill: 'gm', wrong: 'He are tired.', answer: 'He is tired.', why: 'he ใช้ ==is==' },
  { id: 'q3', kind: 'fix', mode: 'join', skill: 'gm', parts: ['A.', 'B.'], answer: 'A and B.' },
  { id: 'q4', kind: 'mcq', skill: 'gm', stem: 'เลือกคำ ____', answer: 0, choices: [{ t: 'a' }, { t: 'b' }] },
  { id: 'q5', kind: 'mcq', skill: 'vo', stem: 'A ____ b.', answer: 0, choices: [{ t: 'x' }, { t: 'y' }] },
];
eq(QB.map(A.quickSource).map((x) => x && x.right), ['She goes to work every day.', 'He is tired.', null, null, null], 'quickSource: ใช้เฉพาะข้อไวยากรณ์ที่แปลงเป็นประโยคได้');
let qc = A.quickCards(QB, new Set(), 8, () => 0.1);
eq([qc.length, qc.every((c) => c.ok && c.s === c.right)], [2, true], 'quickCards: rng ต่ำ = ประโยคถูก');
qc = A.quickCards(QB, new Set(['q1']), 1, () => 0.9);
eq([qc[0].id, qc[0].ok, qc[0].s, qc[0].why], ['q2', false, 'He are tired.', 'he ใช้ is'], 'quickCards: การ์ดที่ยังไม่เห็นมาก่อน · ประโยคผิดพร้อมเหตุผล (ตัดมาร์กอัป)');
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
