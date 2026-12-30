// ปุ่มสนับสนุน "แล้วแต่ศรัทธา" (มติบอส 30 ธ.ค. 2569): เปิดหน้าต่าง QR พร้อมเพย์ให้สแกนโอนเอง
// ไม่เชื่อม Beam ไม่ส่งข้อมูลใด ๆ ไม่บันทึกว่าใครโอน และไม่ปลดล็อกอะไร (ทุกคนเรียนฟรีเท่ากัน)
// ซ่อนอัตโนมัติถ้ายังไม่ได้ตั้ง DONATE.qr ใน config.js · เทสต์ใส่ค่าแทนได้ด้วย window.__DONATE
import { DONATE } from './config.js';
import { el, esc } from './items.js';

const cfg = () => globalThis.__DONATE || DONATE;
export const donateOn = () => !!cfg().qr;

/** การ์ดเล็กชวนสนับสนุน · คืน null ถ้ายังไม่เปิด */
export function donateCard() {
  if (!donateOn()) return null;
  const c = el(`<div class="card donate" id="donateCard"><span class="dicon" aria-hidden="true">☕</span><span class="grow"><b>ช่วยให้เว็บนี้เปิดฟรีต่อไป</b><span class="small">สนับสนุนค่าเซิร์ฟเวอร์ได้ตามศรัทธา ไม่บังคับ</span></span><button class="btn quiet" id="donateBtn" type="button">สนับสนุน</button></div>`);
  c.querySelector('#donateBtn').onclick = openDonate;
  return c;
}

export function openDonate() {
  const d = cfg();
  document.getElementById('donateBox')?.remove();
  const box = el(`<div class="dbox" id="donateBox" role="dialog" aria-modal="true" aria-labelledby="donateTitle"><div class="dsheet">
    <button class="x dclose" id="donateClose" type="button" aria-label="ปิด">✕</button>
    <h2 id="donateTitle">☕ สนับสนุนแล้วแต่ศรัทธา</h2>
    <p class="small">สแกนด้วยแอปธนาคาร (พร้อมเพย์) ใส่จำนวนเท่าไรก็ได้</p>
    <img class="dqr" id="donateQr" src="${esc(d.qr)}" alt="QR พร้อมเพย์สำหรับสนับสนุน" width="1106" height="1613">
    ${d.name ? `<p class="dname">ชื่อบัญชี: <b id="donateName">${esc(d.name)}</b>${d.bank ? ` · ${esc(d.bank)}` : ''}</p>` : ''}
    <a class="btn quiet" id="donateSave" href="${esc(d.qr)}" download="cefr-for-you-qr.jpg">บันทึกรูป QR ไว้สแกนจากแอปธนาคาร</a>
    <p class="small">ขอบคุณมากครับ 🙏 ทุกบาทช่วยให้เว็บเปิดให้ทุกคนเรียนฟรีต่อไป · การสนับสนุนไม่ปลดล็อกอะไรเพิ่ม ทุกคนเรียนได้เท่ากัน · ตรวจชื่อบัญชีในแอปธนาคารก่อนกดโอนทุกครั้ง</p>
  </div></div>`);
  const close = () => { box.remove(); document.removeEventListener('keydown', esc1); };
  const esc1 = (e) => { if (e.key === 'Escape') close(); };
  box.querySelector('#donateClose').onclick = close;
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  document.addEventListener('keydown', esc1);
  document.body.appendChild(box);
  box.querySelector('#donateClose').focus();
}
