// มินิเกม "จับผิดประโยค" (มติบอส 30 ธ.ค. 2569): ตัดการเขียนออกจากบทเรียนหลัก แล้วใช้ข้อแก้ประโยค/รวมประโยคที่มีอยู่ 240 ข้อเป็นเกมสั้น
// รอบละ 5 ข้อ · เซิร์ฟเวอร์เลือกข้อที่ยังไม่เคยเล่นก่อน (exam-api fix_game) · ตรวจในเครื่องด้วย grade ตัวเดียวกัน แล้วส่งคำตอบผ่าน sync mode "extra"
// ไม่เข้าตารางทบทวนและไม่นับในความพร้อมรายทักษะ · ดาวที่ได้รวมเข้าดาวสะสม · สถิติเกมเก็บในเครื่อง cfk-fixgame
import { api } from './api.js';
import { flush } from './player.js';
import { renderItem, el, esc } from './items.js';
import { pushEvent, newId, getStars, putStars, load, save } from './store.js';

export const GAME_N = 5;
const KEY = 'cfk-fixgame';
export const getGame = () => ({ rounds: 0, right: 0, total: 0, best: 0, perfect: 0, ...load(KEY, {}) });
// เกณฑ์เป็นสัดส่วน เพราะสัปดาห์แรกมีโจทย์ 4 ข้อ (สัปดาห์ละ 4 ข้อ)
const RESULT = [
  [1, '👑', 'ตาเหยี่ยว! จับผิดได้ครบทุกข้อ'],
  [0.75, '🌟', 'เก่งมาก เกือบครบแล้ว'],
  [0.5, '👍', 'ดีเลย ได้ครึ่งหนึ่งแล้ว'],
  [0.01, '💪', 'เริ่มต้นได้ดี รอบหน้าต้องได้มากกว่านี้'],
  [0, '🌱', 'ไม่เป็นไร ดูคำตอบแล้วลองรอบใหม่ ข้อจะไม่ซ้ำเดิม'],
];

/** การ์ดชวนเล่น (หน้าวันนี้ หน้าผล และท้ายวันทบทวนรวม) */
export function gameCard() {
  const g = getGame();
  return `<a class="card gamecard" id="fixGameCard" href="#fix"><span class="gicon" aria-hidden="true">🔍</span><span class="grow"><b>มินิเกม จับผิดประโยค</b><span class="small">แก้ประโยคที่ผิดให้ถูก รอบละ ${GAME_N} ข้อ ไม่ถึง 3 นาที${g.rounds ? ` · เล่นแล้ว ${g.rounds} รอบ ดีที่สุด ${g.best}/${g.bestOf || GAME_N}` : ''}</span></span><span class="go" aria-hidden="true">›</span></a>`;
}

export async function viewFixGame(root, go) {
  root.innerHTML = '<p class="small">กำลังเตรียมโจทย์...</p>';
  const r = await api.fixGame().catch(() => null);
  if (!r || r.error) {
    const MSG = { not_enrolled: 'เลือกคอร์สและเริ่มเรียนก่อน แล้วค่อยกลับมาเล่นนะ', daily_cap: 'วันนี้เล่นไปเยอะแล้ว พักสายตาก่อน พรุ่งนี้มาใหม่นะ', content_missing: 'โจทย์ของคอร์สนี้ยังไม่พร้อม' };
    root.innerHTML = `<div class="topbar"><button class="x" id="gameBack">‹ กลับ</button><span class="small">จับผิดประโยค</span></div><div class="note" id="gameErr">${esc(MSG[r && r.error] || 'โหลดโจทย์ไม่สำเร็จ ลองใหม่อีกครั้ง')}</div>`;
    root.querySelector('#gameBack').onclick = () => go('today');
    return;
  }
  const ids = r.ids.filter((id) => r.items[id]);
  let i = 0, right = 0;
  const stars = getStars();

  function draw() {
    root.innerHTML = '';
    const top = el(`<div class="topbar"><button class="x" id="gameBack">✕ ออก</button><span class="small" id="gameStep">ข้อ ${i + 1} จาก ${ids.length}</span><span class="small" id="gameScore">ถูก ${right}</span></div>`);
    top.querySelector('#gameBack').onclick = () => { flush(); go('today'); };
    const dots = el('<div class="steps" aria-hidden="true">' + ids.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('') + '</div>');
    const body = el('<div class="screen" id="gameCard"><h1 class="gtitle">🔍 จับผิดประโยค</h1></div>');
    root.append(top, dots, body);
    const it = r.items[ids[i]], host = el('<div class="screen"></div>');
    body.appendChild(host);
    renderItem(host, it, (res) => {
      const ok = res.answers.every((a) => a.correct);
      for (const a of res.answers) pushEvent({ eid: newId(), item: it.id, q: a.q, answer: a.answer, mode: 'extra', ts: Date.now() });
      if (ok) { right++; stars.stars = (stars.stars || 0) + 1; putStars(stars); }
      top.querySelector('#gameScore').textContent = `ถูก ${right}`;
      host.querySelector('#fixFb')?.after(el(ok ? '<div class="cheer ok" id="cheer"><span class="pop">⭐</span><div><b>จับผิดเก่งมาก!</b><small>+1 ดาว</small></div></div>' : '<div class="cheer try" id="comeBack"><span class="pop">💪</span><div><b>ดูจุดที่ต่างกันไว้ รอบหน้าจับได้แน่</b></div></div>'));
      const b = el(`<button class="btn" id="gameNext">${i + 1 < ids.length ? 'ข้อต่อไป' : 'ดูผล'}</button>`);
      b.onclick = () => { i++; if (i < ids.length) draw(); else end(); };
      body.appendChild(b);
      flush();
    }, { onReport: (id) => api.report({ item_id: id, why: 'other' }) });
  }

  function end() {
    const g = getGame();
    g.rounds++; g.right += right; g.total += ids.length; g.best = Math.max(g.best, right); g.bestOf = right === g.best ? ids.length : g.bestOf; if (right === ids.length) g.perfect++;
    save(KEY, g);
    flush(null, stars);
    const [, icon, msg] = RESULT.find(([n]) => right / ids.length >= n);
    root.innerHTML = '';
    const box = el(`<div class="screen" id="gameEnd"><div class="topbar"><span class="small">จับผิดประโยค</span></div>
      <div class="card gameend"><span class="bigicon" aria-hidden="true">${icon}</span><h1 id="gameResult">ถูก ${right} จาก ${ids.length} ข้อ</h1><p>${esc(msg)}</p>
      <p class="small">เล่นแล้ว ${g.rounds} รอบ · ดีที่สุด ${g.best}/${g.bestOf || GAME_N}${g.perfect ? ` · ครบทุกข้อ ${g.perfect} ครั้ง` : ''}</p></div>
      <button class="btn" id="gameAgain">เล่นอีกรอบ</button><button class="btn quiet" id="gameHome">กลับหน้าวันนี้</button>
      <p class="small">โจทย์มาจากเรื่องที่เรียนถึงสัปดาห์ ${r.weeks} · รอบถัดไปเลือกข้อที่ยังไม่เคยเล่นก่อน</p></div>`);
    box.querySelector('#gameAgain').onclick = () => viewFixGame(root, go);
    box.querySelector('#gameHome').onclick = () => go('today');
    root.appendChild(box);
  }
  draw();
}
