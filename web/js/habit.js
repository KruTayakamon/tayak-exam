// นัดเวลาเรียนผูกกับกิจวัตรเดิม + เพิ่มลงปฏิทิน (รอบพัฒนาการเรียน 24 ธ.ค. · Stawarz 2015, Patterson 2018)
// เก็บในเครื่องนี้เท่านั้น (localStorage cfk_study) · ลิงก์ปฏิทินไม่มีข้อมูลผู้เรียน มีแค่ชื่อนัดและลิงก์เข้าเว็บ
import { el, esc } from './items.js';
import { SITE } from './config.js';

const KEY = 'cfk_study';
export const CUES = [
  ['morning', 'หลังดื่มกาแฟตอนเช้า', '07:00'],
  ['lunch', 'ช่วงพักกลางวัน', '12:15'],
  ['evening', 'หลังกลับถึงบ้าน', '18:30'],
  ['night', 'ก่อนนอน', '21:00'],
];
const cueTh = (k) => (CUES.find((c) => c[0] === k) || [])[1] || '';
export function getStudy() { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && /^\d\d:\d\d$/.test(v.time) ? v : null; } catch { return null; } }
export function putStudy(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ไม่มีที่เก็บ */ } }

const pad = (n) => String(n).padStart(2, '0');
/** วันเวลาเริ่มนัดครั้งแรก = พรุ่งนี้ตามเวลาที่เลือก (เวลาเครื่อง) */
export function firstStart(time, now = new Date()) { const [h, m] = time.split(':').map(Number); const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0); return d; }
const stamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const appUrl = () => `${SITE.site}/app`;
const title = (min) => `เรียนภาษาอังกฤษ ${min} นาที · ${SITE.brand}`;

/** ลิงก์เพิ่มนัดใน Google Calendar (นัดซ้ำทุกวัน) */
export function gcalUrl(p, min = 20, now = new Date()) {
  const a = firstStart(p.time, now), b = new Date(a.getTime() + min * 60000), e = encodeURIComponent;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${e(title(min))}&dates=${stamp(a)}/${stamp(b)}&ctz=Asia/Bangkok&recur=${e('RRULE:FREQ=DAILY')}&details=${e(`${cueTh(p.cue)} · เปิดบทเรียน ${appUrl()}`)}`;
}
/** ไฟล์ปฏิทิน .ics (iPhone/Outlook) นัดซ้ำทุกวัน มีเตือนตอนถึงเวลา */
export function icsText(p, min = 20, now = new Date()) {
  const a = firstStart(p.time, now), b = new Date(a.getTime() + min * 60000);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TAYAK//CEFR for You//TH', 'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Bangkok', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0700', 'TZOFFSETTO:+0700', 'TZNAME:ICT', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:cfk-study-${stamp(a)}@cefrforyou`, `DTSTAMP:${stamp(now)}`, `DTSTART;TZID=Asia/Bangkok:${stamp(a)}`, `DTEND;TZID=Asia/Bangkok:${stamp(b)}`, 'RRULE:FREQ=DAILY',
    `SUMMARY:${title(min)}`, `DESCRIPTION:${cueTh(p.cue)} · เปิดบทเรียน ${appUrl()}`, `URL:${appUrl()}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title(min)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

/** บรรทัดนัดเรียนสำหรับหน้าวันนี้ · due = เลยเวลานัดแล้วและวันนี้ยังไม่ได้เรียน */
export function planLine(doneToday) {
  const p = getStudy(); if (!p) return null;
  const now = new Date(), [h, m] = p.time.split(':').map(Number), due = !doneToday && now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
  return `<p class="small planline${due ? ' due' : ''}" id="planLine">📅 นัดเรียนทุกวัน ${esc(cueTh(p.cue))} · ${esc(p.time)} น.${due ? ' · <b>ถึงเวลาที่นัดไว้แล้ว</b>' : ''}</p>`;
}

/** การ์ดตั้งนัด/ดูนัด · minutes = ความยาวเซสชัน */
export function planCard(minutes = 20) {
  const c = el('<div class="card studyplan" id="studyPlan"></div>');
  const draw = (edit) => {
    const p = getStudy();
    if (p && !edit) {
      c.innerHTML = `<h2>นัดเรียนของคุณ</h2><p>ทุกวัน <b>${esc(cueTh(p.cue))}</b> เวลา <b>${esc(p.time)} น.</b></p>
        <p class="small">ใส่นัดไว้ในปฏิทินของโทรศัพท์ จะมีเตือนตอนถึงเวลา</p>
        <div class="sharebtns"><a class="btn quiet" id="gcal" target="_blank" rel="noopener" href="${esc(gcalUrl(p, minutes))}">Google Calendar</a>
        <a class="btn quiet" id="icsBtn" download="cefr-for-you.ics" href="data:text/calendar;charset=utf-8,${encodeURIComponent(icsText(p, minutes))}">ปฏิทิน iPhone / อื่น ๆ</a></div>
        <button class="link" id="editStudy">เปลี่ยนเวลา</button>`;
      c.querySelector('#editStudy').onclick = () => draw(true);
      return;
    }
    const cur = p || { cue: 'morning', time: '07:00' };
    c.innerHTML = `<h2>พรุ่งนี้จะเรียนตอนไหนดี?</h2><p class="small">ผูกเวลาเรียนไว้กับสิ่งที่ทำทุกวันอยู่แล้ว จะไม่ต้องคอยนึก และเรียนต่อเนื่องได้ง่ายกว่า วันไหนยุ่งทบทวน 5 นาทีก็นับเป็นวันที่เรียน</p>
      <div class="chips" id="cueChips">${CUES.map(([k, th, t]) => `<button class="chip${k === cur.cue ? ' on' : ''}" data-cue="${k}" data-time="${t}">${esc(th)}</button>`).join('')}</div>
      <label class="field">เวลา<input type="time" id="studyTime" value="${esc(cur.time)}"></label>
      <button class="btn" id="saveStudy">บันทึกนัดเรียน</button>`;
    const chips = c.querySelector('#cueChips'), tin = c.querySelector('#studyTime');
    chips.onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; chips.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === b)); tin.value = b.dataset.time; };
    c.querySelector('#saveStudy').onclick = () => {
      const cue = (chips.querySelector('.on') || {}).dataset?.cue || 'morning', time = /^\d\d:\d\d$/.test(tin.value) ? tin.value : '07:00';
      putStudy({ cue, time, set: Date.now() }); draw(false);
    };
  };
  draw(false);
  return c;
}
