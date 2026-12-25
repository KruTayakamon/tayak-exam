// ตัวตรวจคำตอบ: ที่เดียวของทั้งระบบ (หน้าเว็บใช้เฉลยทันที · เซิร์ฟเวอร์ใช้ตัดสินจริง) · ฟังก์ชันล้วน · เทสต์ tests/test_grade.mjs
export const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** สะกดผิดได้ 1 ตัว (แทน เพิ่ม หรือขาด) เมื่อคำตอบยาวตั้งแต่ 4 ตัวอักษร */
export function near(a, b) {
  if (a === b) return true;
  if (b.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
}

/** ข้อเลือกตอบที่ทบทวนแบบพิมพ์เองได้ (รอบพัฒนาการเรียน 24 ธ.ค.): เติมคำช่องเดียว คำตอบถูกเป็นอังกฤษ ≤3 คำ ไม่ซ้ำตัวเลือกอื่น */
export function recallable(body) {
  if (!body || body.kind !== 'mcq' || !Array.isArray(body.choices) || typeof body.answer !== 'number') return false;
  if ((String(body.stem ?? '').match(/_{3,}/g) || []).length !== 1) return false;
  const t = String(body.choices[body.answer]?.t ?? '').trim();
  if (!/^[A-Za-z][A-Za-z'’\- ]*$/.test(t) || t.split(/\s+/).length > 3) return false;
  const k = normT(t);
  return body.choices.filter((c) => normT(c.t) === k).length === 1;
}
/** ตัดเครื่องหมายท้ายและทำ apostrophe ให้เหมือนกันก่อนเทียบคำที่พิมพ์ */
export const normT = (s) => norm(String(s ?? '').replace(/[’‘]/g, "'").replace(/[.!?,;:]+$/, ''));
/** คำตอบที่พิมพ์ของข้อเลือกตอบ: สะกดผิดได้ 1 ตัวเมื่อคำตอบยาวตั้งแต่ 4 ตัว (เหมือนข้อพิมพ์) · ว่าง = ผิด (กด "ขอดูตัวเลือก") */
export function typedOk(body, typed) {
  const a = normT(typed); if (!a) return false;
  return near(a, normT(body.choices?.[body.answer]?.t));
}

/** ข้อแก้ประโยค/รวมประโยค (kind fix · รอบพัฒนาการเรียน 3): เทียบทั้งประโยคหลังทำให้เป็นรูปเดียวกัน
 *  ตัวพิมพ์ · ช่องว่าง · เครื่องหมายวรรคตอน · apostrophe · รูปย่อ (don't = do not, I'm = I am) ไม่นับ
 *  ไม่ยอมสะกดผิด เพราะจุดที่ต้องแก้มักต่างกันแค่ 1–2 ตัวอักษร (a/an · go/goes) */
const CONTR = [[/\b(do|does|did|is|are|was|were|ca|have|has|had|would|could|should|must|need)nt\b/g, "$1n't"], [/\bim\b/g, "i'm"], [/\bwon't\b/g, 'will not'], [/\bcan't\b/g, 'can not'], [/\bcannot\b/g, 'can not'], [/\bshan't\b/g, 'shall not'], [/n't\b/g, ' not'],
  [/'re\b/g, ' are'], [/\bi'm\b/g, 'i am'], [/'ve\b/g, ' have'], [/'ll\b/g, ' will'], [/\b(it|that|there|what|he|she|who|here)'s\b/g, '$1 is']];
export function normS(s) {
  let t = String(s ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"');
  for (const [a, b] of CONTR) t = t.replace(a, b);   // พิมพ์ไม่มี apostrophe (dont · im) นับเท่ารูปย่อ แล้วขยายรูปย่อเป็นคำเต็ม
  return t.replace(/[^a-z0-9' -]+/g, ' ').replace(/(^|\s)'|'(\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
}
export const fixOk = (body, typed) => { const a = normS(typed); return !!a && [body.answer, ...(body.accept || [])].some((x) => normS(x) === a); };
/** เทียบทีละคำ (LCS) เพื่อแสดงว่าคำไหนเกิน/ขาด · คืน [{w, t:'same'|'add'|'miss'}] ตามลำดับประโยคที่ถูก */
export function wordDiff(typed, right) {
  const a = String(typed ?? '').trim().split(/\s+/).filter(Boolean), b = String(right ?? '').trim().split(/\s+/).filter(Boolean);
  const k = (w) => normS(w), n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = k(a[i]) === k(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) { if (k(a[i]) === k(b[j])) { out.push({ w: b[j], t: 'same' }); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push({ w: a[i++], t: 'add' }); else out.push({ w: b[j++], t: 'miss' }); }
  while (i < n) out.push({ w: a[i++], t: 'add' }); while (j < m) out.push({ w: b[j++], t: 'miss' });
  return out;
}

/** body = ข้อที่ build แล้ว (ตัวเลือกสลับแล้ว มี answer) · q = ลำดับคำถามย่อย · answer = สิ่งที่ผู้เรียนตอบ */
export function grade(body, q, answer) {
  if (body.kind === 'mcq' && answer && typeof answer === 'object' && !Array.isArray(answer)) return typedOk(body, answer.typed);
  if (body.kind === 'mcq') return Number(answer) === body.answer;
  if (body.kind === 'type') return (body.accept ?? [body.answer]).some((x) => near(norm(answer), norm(x)));
  if (body.kind === 'fix') return typeof answer === 'string' && fixOk(body, answer);
  if (body.kind === 'order') return Array.isArray(answer) && answer.map(norm).join('|') === body.chunks.map(norm).join('|');
  const qq = body.questions?.[q];
  return !!qq && answer !== null && answer !== undefined && answer !== '' && Number(answer) === qq.answer;
}

/** จำนวนคำถามย่อย (คะแนน) ของข้อ */
export const pointsOf = (body) => (body.questions ? body.questions.length : 1);

/** ตัดเฉลยและเหตุผลออก (แบบวัดระดับ และชุดวัดผลก่อนส่ง) · shuffle = ฟังก์ชันสลับชิ้นของข้อเรียงประโยค */
export function strip(body, shuffle = (a) => [...a].sort(() => Math.random() - 0.5)) {
  const cut = (c) => c.map((x) => ({ t: x.t }));
  const o = { id: body.id, kind: body.kind, skill: body.skill, stem: body.stem, title: body.title, text: body.text, passage: body.passage, script: body.script };
  if (body.choices) o.choices = cut(body.choices);
  if (body.questions) o.questions = body.questions.map((x) => ({ stem: x.stem, choices: cut(x.choices) }));
  if (body.kind === 'order') o.chunks = shuffle(body.chunks);
  if (body.kind === 'fix') Object.assign(o, { mode: body.mode, wrong: body.wrong, parts: body.parts, use: body.use, th: body.th });
  return o;
}
