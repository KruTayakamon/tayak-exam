// เทสต์ตัวตรวจคำตอบ · รัน: node tests/test_grade.mjs
import { grade, near, strip, pointsOf, recallable, normS, wordDiff } from '../engine/grade.mjs';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
let fails = 0;
const eq = (a, b, name) => { const ok = JSON.stringify(a) === JSON.stringify(b); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : `  ได้ ${JSON.stringify(a)} ควรเป็น ${JSON.stringify(b)}`)); if (!ok) fails++; };
const mcq = { id: 'x', kind: 'mcq', skill: 'gm', stem: 's', choices: [{ t: 'a', why: 'w1' }, { t: 'b', why: 'w2' }], answer: 1 };
eq([grade(mcq, 0, 1), grade(mcq, 0, '1'), grade(mcq, 0, 0), grade(mcq, 0, undefined)], [true, true, false, false], 'เลือกตอบ');
const ty = { kind: 'type', answer: 'currently', accept: ['currently'] };
eq([grade(ty, 0, ' Currently '), grade(ty, 0, 'curently'), grade(ty, 0, 'currentlyy'), grade(ty, 0, 'curently y'), grade(ty, 0, 'recently'), grade(ty, 0, '')], [true, true, true, false, false, false], 'พิมพ์คำ: ไม่สนตัวพิมพ์และช่องว่าง ยอมผิด 1 ตัว');
eq([near('for', 'fur'), near('cat', 'cat')], [false, true], 'คำสั้นกว่า 4 ตัวต้องตรงทั้งคำ');
const od = { kind: 'order', chunks: ['I', 'teach', 'English'] };
eq([grade(od, 0, ['I', 'teach', 'English']), grade(od, 0, ['teach', 'I', 'English']), grade(od, 0, 'x')], [true, false, false], 'เรียงประโยค');
const rd = { id: 'r', kind: 'read', skill: 'rd', passage: 'p', questions: [{ stem: 'q1', choices: [{ t: 'a', why: 'w' }], answer: 0 }, { stem: 'q2', choices: [{ t: 'a', why: 'w' }, { t: 'b', why: 'w' }], answer: 1 }] };
eq([grade(rd, 0, 0), grade(rd, 1, 0), grade(rd, 1, 1), grade(rd, 5, 0), grade(rd, 0, null), pointsOf(rd), pointsOf(mcq)], [true, false, true, false, false, 2, 1], 'ชุดคำถาม: ตรวจรายคำถามย่อย และคำตอบว่างไม่ถือว่าถูก');
const s = strip(rd), s2 = strip(mcq), s3 = strip({ ...od, id: 'o', skill: 'gm' }, (a) => [...a].reverse());
eq([JSON.stringify(s).includes('why'), JSON.stringify(s).includes('answer'), JSON.stringify(s2).includes('why'), 'answer' in s2, s3.chunks], [false, false, false, false, ['English', 'teach', 'I']], 'ตัดเฉลยและเหตุผลออกหมด และสลับชิ้นของข้อเรียงประโยค');
const fill = { id: 'f', kind: 'mcq', skill: 'gm', stem: 'She ____ here since 2020.', choices: [{ t: 'has worked', why: 'w' }, { t: 'works', why: 'w' }, { t: "didn't work", why: 'w' }], answer: 0 };
eq([grade(fill, 0, { typed: 'Has worked.' }), grade(fill, 0, { typed: 'has workd' }), grade(fill, 0, { typed: 'works' }), grade(fill, 0, { typed: '', pick: 0 }), grade(fill, 0, 0)], [true, true, false, false, true], 'ข้อเลือกตอบแบบพิมพ์เอง: ยอมผิด 1 ตัว ขอดูตัวเลือก = ผิดเสมอ');
eq([recallable(fill), recallable({ ...fill, stem: 'Which is right?' }), recallable({ ...fill, answer: 2 }), recallable({ ...fill, choices: [{ t: 'ไป' }, { t: 'b' }], answer: 0 }), recallable({ ...fill, choices: [{ t: 'a / b' }, { t: 'c' }] }), recallable({ ...fill, choices: [{ t: 'one two three four' }, { t: 'c' }] }), recallable(mcq)], [true, false, true, false, false, false, false], 'เลือกเฉพาะข้อเติมคำช่องเดียวที่คำตอบเป็นอังกฤษสั้น');
// ข้อแก้ประโยค/รวมประโยค (kind fix · รอบพัฒนาการเรียน 3)
const fx = { id: 'fx', kind: 'fix', mode: 'fix', skill: 'gm', wrong: "She don't like coffee.", answer: "She doesn't like coffee.", accept: [] };
eq([grade(fx, 0, 'she does not like coffee'), grade(fx, 0, 'She doesnt like coffee!'), grade(fx, 0, "She don't like coffee."), grade(fx, 0, 'She doesn\'t likes coffee.'), grade(fx, 0, ''), grade(fx, 0, 3)], [true, true, false, false, false, false], 'แก้ประโยค: ไม่สนตัวพิมพ์ วรรคตอน รูปย่อ และ apostrophe ที่หายไป แต่ไม่ยอมคำผิด');
eq(wordDiff('She dont like a coffee', "She doesn't like coffee.").filter((d) => d.t !== 'same').map((d) => d.t + ':' + d.w), ['add:dont', 'miss:doesn\'t', 'add:a'], 'เทียบทีละคำ บอกคำเกินและคำที่ขาด');
const st = strip({ ...fx, why: 'w', th: 'ท' });
eq(['answer' in st, 'accept' in st, 'why' in st, st.wrong], [false, false, false, fx.wrong], 'ตัดเฉลยของข้อแก้ประโยคออก');
if (fs.existsSync(new URL('../build/items.json', import.meta.url))) {
  const all = JSON.parse(fs.readFileSync(new URL('../build/items.json', import.meta.url), 'utf8')).filter((x) => x.kind === 'fix');
  const bad = all.filter((x) => ![x.answer, ...(x.accept || [])].every((a) => grade(x, 0, a)) || (x.mode === 'fix' && grade(x, 0, x.wrong)));
  bad.forEach((x) => console.log('  ' + x.id));
  const texts = all.flatMap((x) => [x.answer, ...(x.accept || []), x.wrong || '']);
  const py = JSON.parse(execFileSync('python3', ['-c', 'import sys,json;sys.path.insert(0,"bank");import check_bank as c;print(json.dumps([c.normS(t) for t in json.load(sys.stdin)]))'], { input: JSON.stringify(texts), cwd: new URL('..', import.meta.url).pathname }).toString());
  const diff = texts.filter((t, i) => normS(t) !== py[i]);
  diff.slice(0, 5).forEach((t) => console.log('  normS ต่างกัน: ' + t));
  eq([all.length >= 240, bad.length, diff.length], [true, 0, 0], `คลังข้อแก้ประโยค ${all.length} ข้อ: คำตอบทุกแบบตรวจผ่าน ประโยคผิดไม่ผ่าน และตัวทำรูปเดียวกันของ Python ตรงกับ JS`);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
