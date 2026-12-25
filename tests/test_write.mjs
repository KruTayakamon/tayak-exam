// เทสต์ตัวตรวจงานเขียนของห้องฝึกเขียน · รัน: node tests/test_write.mjs (หลัง python3 bank/build.py)
// ทุกห้อง: ตัวอย่างระดับดีต้องผ่านทุกข้อตรวจ · ตัวอย่างระดับผ่านเกณฑ์ผ่านเกือบหมด · ข้อความว่าง/ภาษาไทยไม่ผ่าน
import fs from 'node:fs';
const stub = "const esc = (s) => String(s ?? '').replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c])); const SITE = { course: 'b1' }; const el = () => null; const say = () => false; const canSay = () => false;\n";
const src = stub + fs.readFileSync(new URL('../web/js/writing.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
const W = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
let fails = 0;
const eq = (a, b, name) => { const ok = JSON.stringify(a) === JSON.stringify(b); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : `  ได้ ${JSON.stringify(a)} ควรเป็น ${JSON.stringify(b)}`)); if (!ok) fails++; };
const lab = { words: 10, checks: [{ th: 'past', re: '{PAST}', min: 2 }, { th: 'seq', any: ['at first', 'then'], min: 1 }, { th: 'no want', re: '^(?![\\s\\S]*\\bi want\\b)', min: 1 }], phrases: ['went home'], vocab: ['arrive'] };
const r = W.checkWriting('At first I went home. Then I arrived late and felt tired.', lab);
eq([r.words, r.ok, r.tot, r.phrases[0].used, r.vocab], [12, 6, 6, true, ['arrive']], 'ผ่านครบ: นับคำ กริยาอดีต คำบอกลำดับ ไม่มีคำต้องห้าม วลีเด่น และศัพท์รูปผัน');
const r2 = W.checkWriting('i want go home', lab);
eq(r2.list.filter((x) => !x.ok).length, 5, 'สั้น ตัวพิมพ์เล็ก ไม่มีอดีต ไม่มีลำดับ มี I want → ไม่ผ่าน 5 จุด');
eq(W.checkWriting('ฉันไปบ้าน I went.', lab).list[0].ok, false, 'มีภาษาไทยปน');
eq(W.markText('a <b> went', [[6, 10]]), 'a &lt;b&gt; <mark class="wk">went</mark>', 'ระบายสีและกันโค้ด HTML');
eq([W.wordCount("I'm here, aren't I?"), W.wordCount('')], [4, 0], 'นับคำรวมคำย่อ');
// ทุกห้องในคอร์ส
const bad = [];
let n = 0;
for (const c of ['a2', 'b1', 'b2', 'c1', 'c2']) {
  const cw = JSON.parse(fs.readFileSync(new URL(`../build/course_cefr_${c}.json`, import.meta.url), 'utf8')).weeks;
  for (const w of cw) {
    const lab = w.sessions.find((s) => s.type === 'lab').lab; n++;
    if (lab.mode !== 'write' || !lab.checks || !lab.words) { bad.push(`${c} w${w.week} ไม่มีกติกาตรวจ`); continue; }
    const g = W.checkWriting(lab.model_good, lab);
    for (const x of g.list) if (!x.ok && !/ยาว/.test(x.th)) bad.push(`${c} w${w.week} ตัวอย่างระดับดีไม่ผ่าน: ${x.th} ${x.hint || ''}`);
    if (g.phrases.some((p) => !p.used)) bad.push(`${c} w${w.week} วลีเด่นไม่อยู่ในตัวอย่าง`);
    const p = W.checkWriting(lab.model_pass, lab);
    const miss = p.list.filter((x) => !x.ok && !/ยาว/.test(x.th));
    if (miss.length > 2) bad.push(`${c} w${w.week} ตัวอย่างผ่านเกณฑ์ขาด ${miss.length} จุด: ${miss.map((x) => x.th).join(' · ')}`);
    if (W.checkWriting('', lab).ok > 0) bad.push(`${c} w${w.week} ข้อความว่างผ่านเกิน 1 ข้อ`);
  }
}
bad.forEach((b) => console.log('  ' + b));
eq([n, bad.length], [60, 0], 'ห้องฝึกเขียน 60 ห้อง: ตัวอย่างระดับดีผ่านทุกข้อตรวจ ตัวอย่างผ่านเกณฑ์ขาดไม่เกิน 2 จุด (ไม่นับความยาว)');
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
