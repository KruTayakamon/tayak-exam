// มินิเกม "ถูกหรือผิด?" (บอส 30 ธ.ค. 2569 รอบ 2: เกมจับผิดแบบพิมพ์แก้ทั้งประโยค "ดูซีเรียส ยากเกินไป")
// การ์ดประโยคทีละใบ แตะ ✅ ถูก หรือ ❌ ผิด ไม่ต้องพิมพ์ · รอบละ 8 ใบ ~2 นาที · เฉลยสั้นทันที (ประโยคผิดเห็นจุดที่ต่างกับประโยคถูก)
// การ์ดมาจากข้อไวยากรณ์ของสัปดาห์ที่เรียนถึงแล้ว (exam-api quick_game → quickCards ใน engine/assemble.mjs)
// ไม่ส่งคำตอบเข้าฐานข้อมูล ไม่เข้าตารางทบทวน · ตอบถูก 1 ใบ = 1 ดาว (รวมเข้าดาวสะสมและซิงก์ตามเดิม) · สถิติและการ์ดที่เคยเห็นเก็บใน cfk-quick
import { api } from './api.js';
import { flush } from './player.js';
import { el, esc, spk } from './items.js';
import { wordDiff } from './engine/grade.mjs';
import { getStars, putStars, load, save } from './store.js';

const KEY = 'cfk-quick';
export const getGame = () => ({ rounds: 0, right: 0, total: 0, best: 0, perfect: 0, seen: [], ...load(KEY, {}) });
const YAY = ['เย้! ตาไวมาก', 'ถูกเป๊ะ!', 'เก่งจัง!', 'ใช่เลย!', 'แม่นมาก!', 'สุดยอด!'];
const OOPS = ['อุ๊ย เกือบแล้ว', 'ไม่เป็นไร จำไว้ใบหน้า', 'โดนหลอกนิดเดียว', 'อันนี้ยากจริง'];
const TINT = ['t1', 't2', 't3', 't4'];
const RESULT = [
  [1, '👑', 'ครบทุกใบ! ตาเหยี่ยวของจริง'],
  [0.75, '🌟', 'เก่งมาก เกือบครบแล้ว'],
  [0.5, '😊', 'ดีเลย ได้เกินครึ่ง'],
  [0, '🌱', 'สนุกไหม? รอบหน้าการ์ดใหม่ ลองอีกที'],
];
const any = (a) => a[Math.floor(Math.random() * a.length)];

/** การ์ดชวนเล่น (หน้าวันนี้ หน้าผล) */
export function gameCard() {
  const g = getGame();
  return `<a class="card gamecard" id="fixGameCard" href="#fix"><span class="gicon" aria-hidden="true">⚡</span><span class="grow"><b>เกม ถูกหรือผิด?</b><span class="small">ประโยคนี้ถูกไหม แตะ ✅ หรือ ❌ รอบละ 8 ใบ ไม่ต้องพิมพ์${g.rounds ? ` · ดีที่สุด ${g.best} ดาว` : ' · 2 นาทีจบ'}</span></span><span class="go" aria-hidden="true">›</span></a>`;
}

export async function viewFixGame(root, go) {
  root.innerHTML = '<p class="small">กำลังสับการ์ด...</p>';
  const g0 = getGame();
  const r = await api.quickGame(g0.seen.slice(-300)).catch(() => null);
  if (!r || r.error || !r.cards?.length) {
    const MSG = { not_enrolled: 'เลือกคอร์สและเริ่มเรียนก่อน แล้วค่อยกลับมาเล่นนะ', content_missing: 'การ์ดของคอร์สนี้ยังไม่พร้อม' };
    root.innerHTML = `<div class="topbar"><button class="x" id="gameBack">‹ กลับ</button><span class="small">ถูกหรือผิด?</span></div><div class="note" id="gameErr">${esc(MSG[r && r.error] || 'โหลดการ์ดไม่สำเร็จ ลองใหม่อีกครั้ง')}</div>`;
    root.querySelector('#gameBack').onclick = () => go('today');
    return;
  }
  const cards = r.cards;
  let i = 0, right = 0, streak = 0;
  const stars = getStars();

  function draw() {
    const c = cards[i];
    root.innerHTML = '';
    const top = el(`<div class="topbar qg-top"><button class="x" id="gameBack">✕</button><span class="qg-dots" aria-hidden="true">${cards.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'now' : ''}"></i>`).join('')}</span><span class="qg-score" id="gameScore">⭐ ${right}</span></div>`);
    top.querySelector('#gameBack').onclick = () => { flush(null, stars); go('today'); };
    const body = el(`<div class="screen qg" id="gameCard">
      <p class="qg-ask">ใบที่ ${i + 1} จาก ${cards.length} · ประโยคนี้ <b>ถูก</b> หรือ <b>ผิด</b>?${streak >= 2 ? ` <span class="qg-fire" id="gameFire">🔥 ${streak}</span>` : ''}</p>
      <div class="qg-card ${TINT[i % 4]}" id="qgCard"><p class="en qg-s" lang="en">${esc(c.s)}</p></div>
      <div class="qg-btns"><button class="qg-b yes" id="qgYes" type="button"><span aria-hidden="true">✅</span>ถูก</button><button class="qg-b no" id="qgNo" type="button"><span aria-hidden="true">❌</span>ผิด</button></div>
    </div>`);
    const sp = spk(c.s); if (sp) body.querySelector('#qgCard').appendChild(sp);
    root.append(top, body);
    const pick = (said) => {
      const ok = said === c.ok;
      body.querySelectorAll('.qg-b').forEach((b) => { b.disabled = true; });
      body.querySelector(said ? '#qgYes' : '#qgNo').classList.add('picked', ok ? 'good' : 'bad');
      if (ok) { right++; streak++; stars.stars = (stars.stars || 0) + 1; putStars(stars); } else streak = 0;
      top.querySelector('#gameScore').textContent = `⭐ ${right}`;
      const fix = c.ok ? '<p class="qg-fix">ประโยคนี้ถูกต้องแล้ว ✨</p>'
        : `<p class="qg-fix">ที่ถูกคือ</p><p class="en qg-right" lang="en" id="qgRight">${wordDiff(c.s, c.right).map((d) => d.t === 'same' ? esc(d.w) : `<span class="df-${d.t}">${esc(d.w)}</span>`).join(' ')}</p>`;
      const fb = el(`<div class="qg-fb ${ok ? 'ok' : 'no'}" id="${ok ? 'cheer' : 'comeBack'}"><p class="qg-head"><span class="pop" aria-hidden="true">${ok ? '⭐' : '😅'}</span><b>${esc(ok ? any(YAY) : any(OOPS))}</b>${ok ? '<small>+1 ดาว</small>' : ''}</p>${fix}${c.why ? `<p class="small qg-why">💡 ${esc(c.why)}</p>` : ''}</div>`);
      const nx = el(`<button class="btn qg-next" id="gameNext">${i + 1 < cards.length ? 'ใบต่อไป ›' : 'ดูผล'}</button>`);
      nx.onclick = () => { i++; if (i < cards.length) draw(); else end(); };
      body.append(fb, nx);
      nx.scrollIntoView({ block: 'nearest' });
    };
    body.querySelector('#qgYes').onclick = () => pick(true);
    body.querySelector('#qgNo').onclick = () => pick(false);
  }

  function end() {
    const g = getGame();
    g.rounds++; g.right += right; g.total += cards.length; g.best = Math.max(g.best, right); if (right === cards.length) g.perfect++;
    g.seen = [...g.seen.filter((id) => !cards.some((c) => c.id === id)), ...cards.map((c) => c.id)].slice(-400);
    save(KEY, g);
    flush(null, stars);
    const [, icon, msg] = RESULT.find(([n]) => right / cards.length >= n);
    root.innerHTML = '';
    const box = el(`<div class="screen qg" id="gameEnd"><div class="topbar"><span class="small">ถูกหรือผิด?</span></div>
      <div class="card gameend"><span class="bigicon pop" aria-hidden="true">${icon}</span><h1 id="gameResult">ได้ ${right} ดาว จาก ${cards.length} ใบ</h1><p>${esc(msg)}</p>
      <p class="qg-stars" aria-hidden="true">${'⭐'.repeat(right)}${'·'.repeat(cards.length - right)}</p>
      <p class="small">เล่นแล้ว ${g.rounds} รอบ · ดีที่สุด ${g.best} ดาว${g.perfect ? ` · ครบทุกใบ ${g.perfect} ครั้ง` : ''}</p></div>
      <button class="btn" id="gameAgain">เล่นอีกรอบ ⚡</button><button class="btn quiet" id="gameHome">กลับหน้าวันนี้</button>
      <p class="small">ประโยคมาจากเรื่องที่เรียนถึงสัปดาห์ ${r.weeks} · รอบใหม่ได้การ์ดที่ยังไม่เคยเห็นก่อน</p></div>`);
    box.querySelector('#gameAgain').onclick = () => viewFixGame(root, go);
    box.querySelector('#gameHome').onclick = () => go('today');
    root.appendChild(box);
  }
  draw();
}
