// เทสต์เส้นทางหลักของแอปผู้เรียนบนรุ่นสาธิต จอมือถือ 390 · รัน: python3 bank/build.py && python3 build.py --demo && python3 build.py --bundle && node tests/test_app.js
// ครอบคลุม: ตั้งแผน → เซสชันวันที่ 1 (ตอบผิด 1 ข้อ) → โหลดหน้าใหม่กลางคันแล้วทำต่อ → จบ → ข้ามวัน → เซสชันสั้นทบทวนข้อที่ผิด → วันที่ 2–6 ครบทุกชนิดข้อ → รุ่นไฟล์เดียว
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
let fails = 0;
const ok = (c, name) => { console.log((c ? 'PASS ' : 'FAIL ') + name); if (!c) fails++; };

/** ตอบการ์ดปัจจุบันแล้วไปต่อ · wrong = จงใจตอบผิด (เฉพาะข้อเลือกตอบ) · คืนชนิดของการ์ด */
const RECAP = {}, NB = new Set(), USE = {}, LAB = {}, FX = {}, CHEER = { ok: 0, try: 0 }, VO_LOCK = [], RT = { n: 0, ok: 0, recall: 0, hint: 0 };   // RT = แก้มือท้ายเซสชัน + ทบทวนแบบพิมพ์เอง   // โทนสีหน้าสมุดโน้ตที่เจอ (d1–d6 ตามวัน) · ผลตรวจข้อเขียน · คำชม/คำปลอบที่เจอ
async function step(p, wrong = false) {
  const nb = await p.$('#nbPage'); if (nb) NB.add(await nb.getAttribute('class'));
  if (await p.$('#useIn')) USE.seen = 1;                     // มติ 30 ธ.ค.: ไม่มีขั้นเขียนในบทเรียนหลักแล้ว (ถ้าเจอ = เทสต์ตก)
  if (await p.$('#labCheck')) LAB.seen = 1;
  if (await p.$('#useIn') && !USE.done) {                     // ข้อเขียน: ตรวจแล้วต้องมีคำติชม จุดตรวจ และตัวอย่าง
    await p.fill('#useIn', 'i usually check email'); await p.click('#checkUse');
    USE.partial = (await p.locator('#useFb .ck-bad').count()) > 0 && (await p.locator('#useModel').count()) === 1;
    await p.fill('#useIn', 'I usually start work at eight. This week I am preparing a sales report.'); await p.click('#checkUse');
    USE.full = (await p.locator('#useFb .ck-bad').count()) === 0 && (await p.textContent('#useFb')).includes('ครบทุกจุด'); USE.done = 1;
  }
  if (await p.$('#labCheck') && !LAB.done) {                 // ห้องฝึกเขียน: ร่าง 1 สั้น ๆ → ผลตรวจมีจุดที่ยังขาด → ร่าง 2 ใช้ตัวอย่าง → ผ่านครบ ดีขึ้น
    await p.fill('#labIn', 'i like my job'); await p.click('#labCheck'); await p.waitForSelector('#labFb');
    LAB.d1 = (await p.locator('#labFb .ck-bad').count()) >= 2 && (await p.locator('#labPhr .phr').count()) >= 3 && (await p.locator('#labIn2').count()) === 1;
    await p.screenshot({ path: path.join(SHOTS, 'app_write_d1.png'), fullPage: true });
    const good = await p.textContent('#goodModel p.en');
    await p.fill('#labIn2', good); await p.click('#labCheck2'); await p.waitForSelector('#wrCompare');
    LAB.d2 = (await p.locator('#labFb2 .ck-bad').count()) === 0 && (await p.textContent('#wrCompare')).includes('ผ่านครบทุกจุด') && (await p.locator('#labFb2 mark.wk').count()) > 0;
    LAB.wide = await noOverflow(p); await p.screenshot({ path: path.join(SHOTS, 'app_write_d2.png'), fullPage: true });
    await p.evaluate(() => document.querySelectorAll('#card input[type=checkbox]').forEach((c) => { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }));
    LAB.done = 1;
  }
  const fxIt = await p.evaluate(() => { const h = document.querySelector('[data-item]'); const it = h && window.DEMO_DATA.items[h.dataset.item]; return it && it.kind === 'fix' && h.querySelector('#fixIn') && !h.querySelector('#fixFb') && !document.querySelector('#retryHost') ? it : null; });
  if (fxIt && fxIt.mode === 'fix' && !FX.same) {          // แก้ประโยค: กดตรวจโดยยังไม่แก้ → เตือน ไม่นับคำตอบ
    await p.click('[data-item] form .btn'); FX.same = (await p.locator('#fixSame').count()) === 1 && (await p.locator('#fixFb').count()) === 0;
    await p.screenshot({ path: path.join(SHOTS, 'app_fix.png'), fullPage: true });
  }
  if (fxIt && fxIt.mode === 'join' && !FX.diff) {          // รวมประโยค: ตอบผิดจงใจ 1 ครั้ง → เห็นคำตอบที่ถูก + เทียบทีละคำ (แล้วกลับมาแก้มือท้ายบท)
    await p.fill('#fixIn', fxIt.parts.join(' ')); await p.click('[data-item] form .btn'); await p.waitForSelector('#fixFb');
    FX.diff = (await p.locator('#fixFb.bad').count()) === 1 && (await p.locator('#fixDiff .df-add, #fixDiff .df-miss').count()) > 0 && await noOverflow(p);
    await p.screenshot({ path: path.join(SHOTS, 'app_join.png'), fullPage: true });
    if (await p.$('#comeBack')) CHEER.try++;
    await p.click('#nextBtn'); return 'fix';
  }
  const lk = await p.evaluate(() => { const h = document.querySelector('[data-item]'); const it = h && window.DEMO_DATA.items[h.dataset.item]; return it && it.skill === 'vo' && !h.querySelector('.opt.ok,.fb') ? h.dataset.nolookup === '1' : null; });
  if (lk !== null) VO_LOCK.push(lk);
  const kind = await p.evaluate((wrong) => {
    const host = document.querySelector('[data-item]');
    if (document.querySelector('#finishBtn')) return 'close';
    if (!host || !document.body.contains(host)) return 'other';
    const it = window.DEMO_DATA.items[host.dataset.item];
    const retry = !!document.querySelector('#retryHost');
    if (it.kind === 'mcq' && host.querySelector('#recallIn')) {      // ทบทวนแบบพิมพ์เอง
      host.querySelector('#recallIn').value = wrong ? 'zzz' : it.choices[it.answer].t; host.querySelector('#recallForm').requestSubmit(); return retry ? 'retry' : 'recall';
    }
    if (it.kind === 'mcq') {                                         // เลือกตามข้อความ (หน้าแก้มือสลับตำแหน่งตัวเลือก)
      const key = it.choices[it.answer].t, opts = [...host.querySelectorAll('.opt')];
      (wrong ? opts.find((o) => o.querySelector('.ct').textContent !== key) : opts.find((o) => o.querySelector('.ct').textContent === key)).click(); return retry ? 'retry' : 'mcq';
    }
    if (it.kind === 'fix') { host.querySelector('#fixIn').value = it.answer; host.querySelector('form').requestSubmit(); return retry ? 'retry' : 'fix'; }
    if (it.kind === 'type') { host.querySelector('#typeIn').value = it.answer; host.querySelector('form').requestSubmit(); return retry ? 'retry' : 'type'; }
    if (it.kind === 'order') {
      for (const c of it.chunks) [...host.querySelectorAll('#orderSrc .chunk')].find((b) => !b.disabled && b.textContent === c).click();
      [...host.querySelectorAll('.btn')].find((b) => b.textContent === 'ตรวจคำตอบ').click(); return retry ? 'retry' : 'order';
    }
    it.questions.forEach((q) => { const blocks = [...host.querySelectorAll('.screen')].filter((b) => b.querySelector(':scope > .opt') && !b.dataset.done); blocks[0].querySelector(`.opt[data-choice="${q.answer}"]`).click(); });
    return it.kind;
  }, wrong);
  if (kind === 'close') return kind;
  if ((kind === 'retry' || kind === 'recall') && !RT['shot_' + kind]) { RT['shot_' + kind] = 1; await p.screenshot({ path: path.join(SHOTS, `app_${kind}.png`), fullPage: true }); }
  if (kind === 'retry') { RT.n++; if ((await p.textContent('#retryCheer')).includes('สำเร็จ')) RT.ok++; await p.click('#retryNext'); return kind; }
  if (kind === 'recall') { RT.recall++; if (await p.$('#recallFb')) RT.hint++; }
  if (await p.$('#cheer')) CHEER.ok++;
  if (await p.$('#comeBack')) CHEER.try++;
  await p.click('#nextBtn');
  return kind;
}
async function runSession(p, wrongAt = -1) {
  const seen = {}; let n = 0;
  for (let i = 0; i < 80; i++) { const k = await step(p, n === wrongAt); seen[k] = (seen[k] || 0) + 1; if (k === 'close') break; if (k !== 'other' && k !== 'retry') n++; }
  return seen;
}
const finish = async (p) => { await p.click('#finishBtn'); await p.waitForSelector('#shortBtn'); };   // ปุ่มนี้มีเฉพาะหน้าวันนี้
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('cfk-demo')));
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });   // ERR_FAILED = ฟอนต์ภายนอกที่เทสต์ปิดเอง
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());       // เทสต์ไม่พึ่งเครือข่ายภายนอก

  await p.goto(base + '/dist-demo/app.html?src=share-b1'); await p.waitForSelector('#usePlan');
  ok(await p.$('#quickStart') !== null, 'เปิดครั้งแรกเจอหน้าตั้งแผน พร้อมปุ่มเริ่มบทแรกเลย');
  ok(await p.evaluate(() => localStorage.getItem('cfk_src_post')) === 'share-b1', 'ลิงก์ชวนเพื่อน ?src= จำที่มาไว้ส่งตอนสมัคร');
  ok(await noOverflow(p), 'หน้าตั้งแผนไม่ล้นจอ 390'); await p.screenshot({ path: path.join(SHOTS, 'app_plan.png'), fullPage: true }); await p.click('#usePlan'); await p.waitForSelector('#todayTitle');
  ok((await p.textContent('#todayTitle')).includes('วันที่ 1'), 'หน้าวันนี้แสดงวันที่ 1');
  ok(await p.$eval('#shortBtn', (x) => x.disabled), 'ยังไม่มีข้อทบทวน ปุ่มเซสชันสั้นกดไม่ได้');
  ok(await noOverflow(p), 'หน้าวันนี้ไม่ล้นจอ 390'); await p.screenshot({ path: path.join(SHOTS, 'app_today.png'), fullPage: true });

  await p.click('#startBtn'); await p.waitForSelector('#stepLabel');
  ok((await p.textContent('#stepLabel')).includes('ขั้น 2 จาก 4'), 'วันแรกไม่มีข้อทบทวน เริ่มที่ขั้นเรียน');
  await p.screenshot({ path: path.join(SHOTS, 'app_learn.png'), fullPage: true });
  ok(await p.$$eval('.sticky', (x) => x.length) === 2 && await p.$$eval('h2.rule mark.hl', (x) => x.length) === 3 && await p.$$eval('h2.rule mark.hl.y', (x) => x.length) === 1 && await p.$$eval('h2.rule mark.hl.g', (x) => x.length) === 1, 'บทเรียนมีโน้ตแปะ 2 ใบ และไฮไลต์ในกติกาหลายสี');
  ok(await p.$$eval('.ex .spk', (x) => x.length) === 4 && await p.$('.spkth') !== null, 'บทเรียนมีปุ่มฟังประโยคตัวอย่างครบ 4 ประโยค และปุ่มฟังคำอธิบาย');
  ok(await p.evaluate(() => { const b = document.querySelector('.ex .spk'); const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }), 'ปุ่มลำโพงใหญ่พอสำหรับนิ้ว (44px)');
  // กดค้างที่คำ → คำแปล + ชนิดคำ (บอสขอ 22 พ.ย.)
  const DICTW = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist-demo', 'data', 'dict.json'), 'utf8')).w;
  ok(await p.$('.lp-tip') !== null, 'บทเรียนแรกมีป้ายบอกว่ากดค้างที่คำได้');
  const spots = await p.evaluate(() => {               // ตำแหน่งกลางคำภาษาอังกฤษในตัวอย่างบทเรียน
    const out = [], tw = document.createTreeWalker(document.querySelector('#nbPage .lined'), NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) for (const m of n.textContent.matchAll(/[A-Za-z]{3,}/g)) {
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const b = r.getBoundingClientRect();
      if (b.width) out.push({ w: m[0].toLowerCase(), x: b.left + b.width / 2, y: b.top + b.height / 2 });
    }
    return out;
  });
  const sp = spots.find((s) => DICTW[s.w] && DICTW[s.w][0]);
  ok(!!sp, 'ตัวอย่างบทเรียนมีคำที่อยู่ในพจนานุกรม');
  if (sp) {
    await p.mouse.move(sp.x, sp.y); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up();
    await p.waitForSelector('#wordPop .wp-th');
    ok((await p.textContent('#wordPop .wp-w')).toLowerCase().includes(sp.w) && (await p.textContent('#wordPop .wp-th')) === DICTW[sp.w][1], `กดค้างที่ "${sp.w}" เห็นคำแปลไทย`);
    ok(await p.$$eval('#wordPop .wp-pos b', (x) => x.map((b) => b.textContent).join(' ')) !== '' && /n\.|v\.|adj\.|adv\.|prep\.|conj\.|pron\.|det\.|aux\.|modal|num\.|phr/.test(await p.textContent('#wordPop .wp-tags')), 'ป๊อปอัปบอกชนิดคำ (n. v. adj. ...) พร้อมชื่อไทย');
    ok(await noOverflow(p), 'ป๊อปอัปคำแปลไม่ล้นจอ 390'); await p.screenshot({ path: path.join(SHOTS, 'app_lookup.png') });
    await p.click('#wordPop .wp-x'); ok(await p.$('#wordPop') === null, 'กดปิดป๊อปอัปได้');
  }
  await step(p);                                                      // บทเรียน
  await step(p); await step(p);                                       // ข้อเช็ก 2 ข้อ
  await step(p, true);                                                // ข้อฝึกข้อแรก: ตอบผิด
  ok((await p.textContent('#stepLabel')).includes('ฝึก'), 'อยู่ในขั้นฝึก');
  { const b = await p.evaluate(() => { const r = document.querySelector('[data-item] .opt .ct').getBoundingClientRect(); return { x: r.left + 6, y: r.top + r.height / 2 }; });
    await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up(); await p.waitForSelector('#wordPop');
    ok(await p.$('[data-item] .opt.ok, [data-item] .opt.bad') === null, 'กดค้างที่ตัวเลือกเพื่อดูคำแปล ไม่นับเป็นการตอบ');
    await p.click('#wordPop .wp-x'); }
  await p.evaluate(() => document.querySelector('[data-item] .opt[data-choice="0"]').click());
  ok(await p.$$eval('[data-item] .why', (w) => w.length === 4), 'ตอบแล้วเห็นเหตุผลของทั้ง 4 ตัวเลือก');
  ok(await p.$$eval('[data-item] .why mark.hl', (x) => x.length) >= 1 && !(await p.textContent('[data-item]')).includes('++'), 'เหตุผลมีไฮไลต์ และไม่มีเครื่องหมายดิบหลุดออกมา');
  ok(await p.$('#sayRight') !== null, 'หลังตอบมีปุ่มฟังประโยคที่ถูก');
  ok(await p.$$eval('[data-item] .opt b', (bs) => bs.map((x) => x.textContent).join('') === '1234'), 'ตัวเลือกแสดงเป็น 1 2 3 4');
  ok(await noOverflow(p), 'หน้าข้อฝึกไม่ล้นจอ 390'); await p.screenshot({ path: path.join(SHOTS, 'app_item.png'), fullPage: true });
  const labelBefore = await p.textContent('#stepLabel');
  await p.click('#exitBtn'); await p.waitForSelector('#startBtn');
  ok((await p.textContent('#startBtn')).includes('ทำต่อจากที่ค้าง'), 'กดออกกลางเซสชัน ปุ่มหน้าวันนี้เปลี่ยนเป็นทำต่อจากที่ค้าง');
  await p.click('#startBtn'); await p.waitForSelector('#stepLabel');
  ok((await p.textContent('#stepLabel')) === labelBefore, 'ทำต่อแล้วกลับมาที่ขั้นเดิม');
  await p.reload(); await p.waitForSelector('#stepLabel');
  ok((await p.textContent('#stepLabel')) === labelBefore, 'โหลดหน้าใหม่กลางเซสชัน กลับเข้าเซสชันเดิมที่ขั้นเดิม');
  await p.evaluate(() => document.querySelector('[data-item] .opt[data-choice="0"]')?.click());   // ข้อที่ค้างอยู่ต้องตอบใหม่หลังโหลดหน้า
  const s1 = await runSession(p);
  ok(s1.close === 1, 'เดินถึงหน้าสรุป');
  ok(await p.$('#trophy .badge.b-done') !== null && (await p.textContent('#trophy')).includes('ดาว'), 'หน้าสรุปมีดาวและตราของวันนี้'); ok((await p.textContent('#sumScore')).includes('จาก 12 ข้อ'), 'สรุปนับ 12 ข้อ (เช็ก 2 + ฝึก 10) ไม่นับซ้ำหลังโหลดหน้าใหม่');
  ok(s1.retry >= 1 && RT.ok === s1.retry && (await p.textContent('#view')).includes('แก้มือถูก'), `ข้อที่ผิดได้แก้มือท้ายเซสชัน (${s1.retry} ข้อ) และสรุปบอกจำนวนที่แก้มือถูก`);
  ok(await p.$('#studyPlan #cueChips') !== null, 'หน้าสรุปชวนตั้งนัดเรียนพรุ่งนี้');
  await p.click('#cueChips [data-cue="night"]'); ok((await p.inputValue('#studyTime')) === '21:00', 'เลือกกิจวัตรแล้วใส่เวลาให้');
  await p.fill('#studyTime', '21:30'); await p.click('#saveStudy');
  const cal = await p.evaluate(() => ({ g: document.querySelector('#gcal').href, i: decodeURIComponent(document.querySelector('#icsBtn').href) }));
  ok(/calendar\.google\.com/.test(cal.g) && cal.g.includes(encodeURIComponent('RRULE:FREQ=DAILY')) && /T213000\//.test(cal.g) && cal.i.startsWith('data:text/calendar') && cal.i.includes('RRULE:FREQ=DAILY') && cal.i.includes('cefrforyou.pages.dev/app') && cal.i.includes('TZID=Asia/Bangkok:') , 'บันทึกนัดแล้วได้ลิงก์ Google Calendar และไฟล์ปฏิทินนัดซ้ำทุกวัน 21:30');
  ok(await noOverflow(p), 'หน้าสรุปพร้อมแก้มือและนัดเรียนไม่ล้นจอ 390');
  await p.screenshot({ path: path.join(SHOTS, 'app_close.png'), fullPage: true });
  await finish(p);
  ok((await p.textContent('#planLine')).includes('ก่อนนอน · 21:30'), 'หน้าวันนี้แสดงนัดเรียนที่ตั้งไว้');
  ok(/จำได้แล้ว \d+ ข้อ/.test(await p.textContent('#knownLine')), 'หน้าวันนี้บอกจำนวนข้อที่จำได้แล้ว');
  await p.screenshot({ path: path.join(SHOTS, 'app_today_plan.png'), fullPage: true });
  ok((await p.textContent('#todayTitle')).includes('วันที่ 2'), 'จบแล้วตัวชี้ขยับเป็นวันที่ 2');
  ok((await p.textContent('#weekCount')).includes('1 จาก 5'), 'เป้าสัปดาห์นับ 1 วัน');
  let st = await state(p); const wrongIds = Object.entries(st.states).filter(([, v]) => v.wrong > 0).map(([k]) => k);
  ok(wrongIds.length >= 1 && wrongIds.every((id) => st.states[id].box === 1), 'ข้อที่ผิดเข้าคิวทบทวนขั้น 1');
  ok(st.events.length === 12 && (await p.evaluate(() => JSON.parse(localStorage.getItem('cfk-queue') || '[]').length)) === 0, 'เซิร์ฟเวอร์จำลองรับครบ 12 คำตอบ และคิวในเครื่องว่าง');
  ok(st.events.filter((e) => !e.correct).length === wrongIds.length, 'เซิร์ฟเวอร์ตรวจคำตอบเอง ได้จำนวนข้อผิดตรงกัน');

  await p.click('#accountLink'); await p.click('#demoNext'); await p.waitForSelector('#shortBtn');
  ok(!(await p.$eval('#shortBtn', (x) => x.disabled)) && (await p.textContent('#shortBtn')).includes(`${wrongIds.length} ข้อถึงกำหนด`), 'วันถัดไป ข้อที่ผิดถึงกำหนดทบทวน');
  await p.click('#shortBtn'); await p.waitForSelector('#stepLabel');
  const sShort = await runSession(p); await finish(p);
  ok((sShort.mcq || 0) + (sShort.recall || 0) === wrongIds.length && (await p.textContent('#todayTitle')).includes('วันที่ 2'), 'เซสชันสั้นมีแต่ข้อทบทวน และไม่ขยับบทเรียน');
  ok(sShort.recall >= 1 && RT.hint === RT.recall, `ข้อทบทวนเติมคำแสดงเป็นช่องพิมพ์เอง (${sShort.recall} ข้อ) ตอบแล้วมีผลตรวจ`);
  st = await state(p); ok(wrongIds.every((id) => st.states[id].box === 2), 'ตอบถูกเมื่อถึงกำหนด เลื่อนเป็นขั้น 2');

  const kinds = {}; let jumped = false;
  for (let d = 2; d <= 6; d++) {
    if (!jumped) await p.click('#startBtn'); jumped = false; await p.waitForSelector('#stepLabel');
    if (d === 4) { await p.waitForSelector('[data-item], #nextBtn'); }
    if (d === 5) RECAP.title = await p.evaluate(() => JSON.parse(localStorage.getItem('cfk-session') || '{}').plan.steps.map((x) => x.step).join(','));
    if (d === 6) {                                                    // ชุดย่อยจับเวลาวันที่ 6: ข้อจากคลังสำรอง ตอบถูกทุกข้อ → เห็นคะแนนและเฉลย
      await p.waitForSelector('#mockStart'); ok((await p.textContent('#mockIntro')).includes('20 ข้อ 15 นาที'), 'ชุดย่อยวันที่ 6 มี 20 คะแนน 15 นาที');
      await p.click('#mockStart'); await p.waitForSelector('#cpSubmit');
      ok(await p.$('#cpTime') !== null && await p.$('.why') === null, 'ชุดย่อยจับเวลาและยังไม่เห็นเฉลยระหว่างทำ');
      await p.evaluate(() => { for (const card of document.querySelectorAll('.cpitem')) { const it = window.DEMO_DATA.items[card.dataset.id];
        if (it.kind === 'order') { for (const c of it.chunks) [...card.querySelectorAll('.chunks:not(.cpout) .chunk')].find((b) => b.textContent === c).click(); }
        else { const qs = it.questions || [it]; card.querySelectorAll('.cpq').forEach((box, qi) => box.querySelectorAll('.opt')[qs[qi].answer].click()); } } });
      await p.screenshot({ path: path.join(SHOTS, 'app_mock.png'), fullPage: true });
      await p.click('#cpSubmit'); await p.waitForSelector('#cpTotal');
      ok((await p.textContent('#cpTotal')).startsWith('20/20') && (await p.$$('.cpans')).length > 0, 'ส่งชุดย่อยแล้วได้ 20/20 และเห็นเฉลยทีละข้อ');
      ok(await noOverflow(p), 'หน้าผลชุดย่อยไม่ล้นจอ 390'); await p.screenshot({ path: path.join(SHOTS, 'app_mock_result.png'), fullPage: true });
      await p.click('#cpBack');
    }
    const k = await runSession(p); Object.assign(kinds, k);
    if (d === 5) { await p.screenshot({ path: path.join(SHOTS, 'app_recap_close.png'), fullPage: true });
      ok(await p.$('#recapGame') !== null && kinds.fix === undefined, 'วันที่ 5 ทบทวนรวม: ไม่มีข้อแก้ประโยค ท้ายเซสชันชวนเล่นมินิเกม'); }
    if (d === 3) {                                                    // เรียนล่วงหน้า: จากหน้าสรุปไปเซสชันถัดไปได้ทันที
      const sh = await p.evaluate(() => { const c = document.querySelector('#shareCard'); if (!c) return null; const q = (s) => c.querySelector(s);
        return { line: q('#shareLine') && q('#shareLine').href, fb: q('#shareFb') && q('#shareFb').href, copy: !!q('#shareCopy') }; });
      ok(sh && /social-plugins\.line\.me/.test(sh.line) && sh.line.includes(encodeURIComponent('cefrforyou.pages.dev/placement?src=share-')) && /facebook\.com\/sharer/.test(sh.fb) && sh.copy, 'หน้าสรุปมีการ์ดชวนเพื่อน LINE/Facebook/คัดลอกลิงก์ ไปหน้าวัดระดับพร้อมที่มา');
      ok(await noOverflow(p), 'หน้าสรุปพร้อมการ์ดชวนเพื่อนไม่ล้นจอ 390');
      ok(await p.$('#nextSess') !== null && (await p.textContent('#nextNote')).includes('ระยะเวลาใช้งานยังเท่าเดิม'), 'หน้าสรุปมีปุ่มไปเซสชันถัดไปเลย พร้อมบอกว่าสิทธิ์ใช้งานเท่าเดิม');
      await p.click('#nextSess'); await p.waitForSelector('#stepLabel'); jumped = true;
      ok((await state(p)).enrol.day === 4, 'กดไปเซสชันถัดไป บันทึกแล้วเปิดวันที่ 4 ทันที'); continue;
    }
    await finish(p);
    if (d === 2) ok((await p.textContent('#startBtn')).includes('เรียนเซสชันถัดไปต่อเลย') && await p.$('#aheadNote') !== null, 'เรียนครบวันนี้แล้ว หน้าวันนี้ชวนเรียนต่อล่วงหน้าได้');
  }
  ok(['mcq', 'type', 'cloze', 'read', 'listen', 'order'].every((k) => kinds[k]), `เล่นครบทุกชนิดข้อ ${JSON.stringify(kinds)}`);
  ok((await p.textContent('#todayTitle')).includes('วันที่ 1') && (await p.textContent('#view')).includes('สัปดาห์ 2'), 'จบสัปดาห์ 1 แล้วไปต่อสัปดาห์ 2 วันที่ 1');
  ok(['nb d1', 'nb d2', 'nb d3', 'nb d4'].every((c) => NB.has(c)), 'บทเรียนแต่ละวันใช้โทนสีของวันนั้น (d1–d4): ' + [...NB].join(','));
  await p.goto(base + '/dist-demo/app.html#buy'); await p.waitForSelector('[data-buy]');
  const dis0 = await p.$eval('[data-buy]', (b) => b.disabled); await p.check('#terms'); const dis1 = await p.$eval('[data-buy]', (b) => b.disabled);
  ok(dis0 && !dis1 && (await p.getAttribute('#termsBox a', 'href')) === 'terms.html' && !!(await p.$('#myAccess')), 'หน้าซื้อ: ต้องติ๊กยอมรับข้อกำหนดก่อนกดซื้อ และแสดงสิทธิ์ที่มี');
  await p.screenshot({ path: path.join(SHOTS, 'app_buy.png'), fullPage: true });
  ok(!USE.seen && !LAB.seen && RECAP.title === 'review,practice,close', `บทเรียนหลักไม่มีขั้นเขียน · วันที่ 5 = ทบทวนรวม (${RECAP.title})`);
  ok(CHEER.ok > 0 && CHEER.try > 0, `ตอบถูกมีคำชมและดาว (${CHEER.ok}) ตอบผิดมีคำปลอบ (${CHEER.try})`);
  st = await state(p); ok(st.enrol.week === 2 && st.enrol.day === 1 && st.sessions.filter((x) => x.kind !== 'short').length === 6, 'ทำครบ 6 เซสชันของสัปดาห์');
  for (const r of ['course', 'extra', 'results', 'buy', 'account']) { await p.goto(base + '/dist-demo/app.html#' + r); await p.waitForSelector('#view h1'); ok(await noOverflow(p), `หน้า ${r} เปิดได้และไม่ล้นจอ`); }
  await p.goto(base + '/dist-demo/app.html#results'); await p.waitForSelector('#view h1'); await p.screenshot({ path: path.join(SHOTS, 'app_results.png'), fullPage: true });
  // มินิเกม ถูกหรือผิด? (บอส 30 ธ.ค. รอบ 2): การ์ดในหน้าวันนี้ → 8 ใบ แตะ ✅/❌ ไม่ต้องพิมพ์ → หน้าผล · ไม่ส่งคำตอบ ไม่เข้าตารางทบทวน · ดาวเพิ่ม
  await p.goto(base + '/dist-demo/app.html#today'); await p.waitForSelector('#fixGameCard');
  ok(await noOverflow(p), 'หน้าวันนี้พร้อมการ์ดมินิเกมไม่ล้นจอ 390'); await p.screenshot({ path: path.join(SHOTS, 'app_today_game.png'), fullPage: true });
  const star0 = await p.evaluate(() => JSON.parse(localStorage.getItem('cfk-stars') || '{}').stars || 0);
  const ev0 = await p.evaluate(() => JSON.parse(localStorage.getItem('cfk-demo')).events.length);
  await p.click('#fixGameCard'); await p.waitForSelector('#qgCard');
  ok((await p.locator('#gameCard input, #gameCard textarea').count()) === 0 && await noOverflow(p), 'เกมไม่มีช่องพิมพ์ และการ์ดไม่ล้นจอ');
  await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, 'app_game.png'), fullPage: true });
  let gRight = 0; const G = { wrongSeen: false, rightSeen: false, missShot: false, diff: false };
  for (let g = 0; g < 8; g++) {
    await p.waitForSelector('#qgYes:not([disabled])');
    const s = await p.textContent('#qgCard .qg-s');
    const isRight = await p.evaluate((t) => { const it = Object.values(window.DEMO_DATA.items); return it.some((i) => i.kind === 'fix' && i.answer === t) || it.some((i) => i.kind === 'mcq' && i.skill === 'gm' && typeof i.answer === 'number' && /_{3,}/.test(i.stem || '') && i.stem.replace(/_{3,}/, i.choices[i.answer].t.trim()).replace(/\s+([.,!?])/g, '$1').replace(/\s{2,}/g, ' ').trim() === t); }, s);
    G[isRight ? 'rightSeen' : 'wrongSeen'] = true;
    const sayRight = g === 1 ? !isRight : isRight;                 // ใบที่ 2 ตอบผิดโดยตั้งใจ
    await p.click(sayRight ? '#qgYes' : '#qgNo'); await p.waitForSelector('#gameNext');
    if (sayRight === isRight) gRight++; else if (!G.missShot) { G.missShot = (await p.locator('#comeBack').count()) === 1; await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, 'app_game_miss.png'), fullPage: true }); }
    if (!isRight && !G.diff) { G.diff = (await p.locator('#qgRight .df-add, #qgRight .df-miss').count()) > 0 && await noOverflow(p); await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, 'app_game_fb.png'), fullPage: true }); }
    await p.click('#gameNext');
  }
  await p.waitForSelector('#gameResult');
  ok((await p.textContent('#gameResult')).includes(`ได้ ${gRight} ดาว จาก 8`) && await noOverflow(p), `เกมจบ 8 ใบ ได้ ${gRight} ดาว`);
  await p.waitForTimeout(800); await p.screenshot({ path: path.join(SHOTS, 'app_game_end.png'), fullPage: true });
  ok(G.missShot && G.diff, 'แตะผิดมีคำปลอบ · ประโยคผิดเห็นที่ถูกพร้อมจุดที่ต่างกัน');
  await p.waitForTimeout(300);
  const gst = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('cfk-demo')); return { ev: s.events.length, fixState: Object.keys(s.states).filter((k) => /-06[1-4]$/.test(k)).length, stars: JSON.parse(localStorage.getItem('cfk-stars') || '{}').stars || 0, game: JSON.parse(localStorage.getItem('cfk-quick') || '{}') }; });
  ok(gst.ev === ev0 && gst.stars === star0 + gRight && gst.game.rounds === 1 && gst.game.seen.length === 8, `เกมไม่ส่งคำตอบเข้าระบบ ดาวเพิ่ม ${gRight} จำการ์ดที่เห็นแล้ว 8 ใบ`);
  await p.click('#gameAgain'); await p.waitForSelector('#qgCard');
  const pool = await p.evaluate(() => { const re = /^cefr-b1-w0[12]-/; return Object.values(window.DEMO_DATA.items).filter((i) => re.test(i.id)).length; });
  const seen2 = await p.evaluate(() => JSON.parse(localStorage.getItem('cfk-quick')).seen);
  ok(pool > 0 && seen2.length === 8, 'รอบที่ 2 เปิดได้');
  // ปุ่มสนับสนุนแล้วแต่ศรัทธา (มติบอส 30 ธ.ค.): ซ่อนจนกว่าจะตั้ง QR · ตั้งแล้วเห็นการ์ดในหน้า ผล/บัญชี เปิดหน้าต่าง QR ปิดได้
  await p.goto(base + '/dist-demo/app.html#account'); await p.waitForSelector('#view h1');
  await p.waitForSelector('#donateCard'); ok(await p.evaluate(() => { const i = new Image(); i.src = 'img/donate_qr.jpg'; return new Promise((r) => { i.onload = () => r(i.naturalWidth > 500); i.onerror = () => r(false); }); }), 'ตั้ง QR แล้ว: หน้าบัญชีมีปุ่มสนับสนุน และรูป QR โหลดได้');
  await p.evaluate(() => { window.__DONATE = { qr: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#fff"/><rect x="20" y="20" width="60" height="60"/><rect x="160" y="20" width="60" height="60"/><rect x="20" y="160" width="60" height="60"/><text x="120" y="130" font-size="16" text-anchor="middle">QR ตัวอย่าง</text></svg>'), name: 'ชื่อบัญชีตัวอย่าง', bank: 'พร้อมเพย์' }; location.hash = 'results'; });
  await p.waitForSelector('#donateCard'); await p.evaluate(() => { location.hash = 'account'; }); await p.waitForSelector('#donateCard');
  await p.click('#donateBtn'); await p.waitForSelector('#donateBox #donateQr');
  ok((await p.textContent('#donateName')) === 'ชื่อบัญชีตัวอย่าง' && await noOverflow(p), 'เปิดหน้าต่าง QR สนับสนุน เห็นชื่อบัญชี ไม่ล้นจอ');
  await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, 'app_donate.png') });
  await p.click('#donateClose'); ok(!(await p.$('#donateBox')), 'ปิดหน้าต่างสนับสนุนได้');
  await p.evaluate(() => { delete window.__DONATE; });
  // สมุดงานเขียน: ห้องฝึกเขียนถอดออกแล้ว · หน้าผลแสดงการ์ดเฉพาะคนที่เคยเขียน และยังซิงก์กับบัญชีได้
  await p.goto(base + '/dist-demo/app.html#results'); await p.waitForSelector('#fixGameCard');
  ok(!(await p.$('#journalCard')), 'คนที่ไม่เคยเขียน ไม่เห็นการ์ดสมุดงานเขียน');
  await p.evaluate(() => { const t = Date.now(); localStorage.setItem('cfk_journal', JSON.stringify([{ id: 'b1-w01', course: 'b1', week: 1, title: 'ทดสอบ', ts: t, d1: 'I work at a bank.', d2: 'I work at a bank and I like it.', w1: 5, w2: 9, s1: [3, 5], s2: [5, 5], links: 1, vocab: 1 }])); });
  await p.evaluate(() => { location.hash = 'today'; }); await p.waitForSelector('#startBtn, #shortBtn');
  await p.evaluate(() => { location.hash = 'results'; }); await p.waitForSelector('#journalCard');
  ok((await p.textContent('#journalCard')).includes('สมุดงานเขียน 1 ชิ้น'), 'คนที่เคยเขียน ยังเห็นสมุดงานเขียนในหน้าผล');
  const upd = await p.evaluate(() => JSON.parse(localStorage.getItem('cfk_journal') || '[]').every((x) => x.up === x.ts));
  await p.evaluate(() => localStorage.removeItem('cfk_journal'));
  await p.evaluate(() => { location.hash = 'today'; }); await p.waitForSelector('#startBtn, #shortBtn');
  await p.evaluate(() => { location.hash = 'journal'; }); await p.waitForSelector('.jitem'); await p.click('.jitem summary');
  ok(upd && (await p.textContent('.jitem')).includes('ร่างที่ 2') && (await p.textContent('#jNote')).includes('บัญชี') && await noOverflow(p), 'สมุดงานเขียนส่งขึ้นบัญชีแล้ว · ล้างในเครื่องแล้วได้กลับมาจากบัญชี');
  await p.goto(base + '/dist-demo/app.html#results'); await p.waitForSelector('#knownCard');
  ok(await p.$$eval('#knownCard .knowngrid > div', (d) => d.length) >= 2 && (await p.textContent('#knownCard')).includes('แน่นแล้ว'), 'หน้าผลแสดงสิ่งที่จำได้แล้วรายทักษะ');
  // ชุดวัดผลครั้งที่ 1: ยังไม่ถึงสัปดาห์ 4 = ล็อก · ถึงแล้วเปิด · ทำครบ (ตอบตัวเลือกแรกทุกข้อ + เรียงประโยค) → ได้คะแนนและเฉลย → หน้าผลแสดงคะแนน
  ok(!(await p.$('#cpGo1')) && (await p.textContent('#cpCard')).includes('เปิดเมื่อถึงสัปดาห์ 4'), 'ชุดวัดผลยังล็อกก่อนถึงสัปดาห์ 4');
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('cfk-demo')); s.enrol.week = 4; localStorage.setItem('cfk-demo', JSON.stringify(s)); });
  await p.goto(base + '/dist-demo/app.html#today'); await p.waitForSelector('#cpOpen');
  await p.click('#cpOpen a'); await p.waitForSelector('#cpStart'); await p.click('#cpStart'); await p.waitForSelector('#cpSubmit');
  const nq = await p.$$eval('.cpq', (qs) => { qs.forEach((q) => q.querySelector('.opt').click()); return qs.length; });
  while (await p.$('.cpitem .chunks:not(.cpout) .chunk')) await p.click('.cpitem .chunks:not(.cpout) .chunk');
  ok(nq === 39 && (await p.textContent('#cpDone')).includes('40/40') && /⏱ (39|40):/.test(await p.textContent('#cpTime')), `ชุดวัดผล 40 คะแนน มีตัวจับเวลา และนับข้อที่ตอบ (${nq} คำถามเลือกตอบ)`);
  ok(!(await p.$('.cpitem .why, .cpitem .opt.ok')), 'ระหว่างทำชุดวัดผลไม่แสดงเฉลย');
  await p.screenshot({ path: path.join(SHOTS, 'app_checkpoint.png') });
  await p.click('#cpSubmit'); await p.waitForSelector('#cpTotal');
  ok(/\d+\/40/.test(await p.textContent('#cpTotal')) && (await p.$$('.cpans')).length === 32, 'ส่งแล้วเห็นคะแนนรวม แยกทักษะ และเฉลยทุกข้อ');
  ok(await noOverflow(p), 'หน้าผลชุดวัดผลไม่ล้นจอ');
  await p.screenshot({ path: path.join(SHOTS, 'app_checkpoint_result.png'), fullPage: true });
  await p.click('#cpBack'); await p.waitForSelector('#cpCard');
  ok(!!(await p.$('[data-cp="1"] .cpscore')) && (await p.textContent('[data-cp="2"]')).includes('สัปดาห์ 8'), 'หน้าผลแสดงคะแนนครั้งที่ 1 และครั้งที่ 2 ยังรอสัปดาห์ 8');
  // เลือกคอร์ส (มติบอส 18 พ.ย. รอบ 26): หน้าคอร์สสลับไป C1 → ตั้งแผน C1 → เรียนสัปดาห์ 1 ของ C1 · กลับ B1 แล้วความคืบหน้าเดิมยังอยู่
  await p.goto(base + '/dist-demo/app.html#course'); await p.waitForSelector('#switchCourse');
  ok((await p.textContent('#view h1')).includes('B1'), 'หน้าคอร์สบอกคอร์สที่กำลังเรียน (B1)');
  await p.click('#switchCourse [data-course="c1"]'); await p.waitForSelector('#coursePick');
  ok(await p.$eval('#coursePick .cpick.on', (b) => b.dataset.course) === 'c1', 'สลับไป C1 ที่ยังไม่เคยเรียน → หน้าตั้งแผนเลือก C1 ไว้ให้');
  await p.screenshot({ path: path.join(SHOTS, 'app_course_pick.png'), fullPage: true });
  await p.click('#usePlan'); await p.waitForSelector('#todayTitle');
  ok((await p.textContent('#courseTag')) === 'C1' && (await p.textContent('#todayTitle')).includes('ความต่างเล็กน้อยของ tense'), 'เรียน C1 สัปดาห์ 1 วันที่ 1 ได้');
  await p.click('#startBtn'); await p.waitForSelector('.nb'); ok(await noOverflow(p), 'บทเรียน C1 เปิดได้และไม่ล้นจอ'); await p.screenshot({ path: path.join(SHOTS, 'app_c1_lesson.png'), fullPage: true });
  await p.goto(base + '/dist-demo/app.html#course'); await p.waitForSelector('#switchCourse'); await p.click('#switchCourse [data-course="b1"]'); await p.waitForSelector('#todayTitle');
  ok((await p.textContent('#courseTag')) === 'B1' && (await p.textContent('#view')).includes('สัปดาห์ 4'), 'กลับ B1 แล้วความคืบหน้าเดิม (สัปดาห์ 4) ยังอยู่');
  // B2 เปิดเมื่อครบ 12 สัปดาห์ (18 พ.ย.): สลับไป B2 → ตั้งแผน → บทเรียนวันที่ 1 · แล้วกลับ B1
  await p.goto(base + '/dist-demo/app.html#course'); await p.waitForSelector('#switchCourse');
  ok((await p.$$eval('#switchCourse .cpick', (b) => b.map((x) => x.dataset.course).join(','))) === 'a2,b1,b2,c1,c2', 'หน้าคอร์สมีให้เลือกครบ 5 คอร์ส A2–C2');
  await p.click('#switchCourse [data-course="b2"]'); await p.waitForSelector('#coursePick'); await p.click('#usePlan'); await p.waitForSelector('#todayTitle');
  ok((await p.textContent('#courseTag')) === 'B2', 'เรียน B2 สัปดาห์ 1 ได้');
  await p.click('#startBtn'); await p.waitForSelector('.nb'); ok(await noOverflow(p), 'บทเรียน B2 เปิดได้และไม่ล้นจอ'); await p.screenshot({ path: path.join(SHOTS, 'app_b2_lesson.png'), fullPage: true });
  await p.goto(base + '/dist-demo/app.html#course'); await p.waitForSelector('#switchCourse'); await p.screenshot({ path: path.join(SHOTS, 'app_course_switch3.png'), fullPage: true });
  await p.click('#switchCourse [data-course="b1"]'); await p.waitForSelector('#todayTitle');
  await p.goto(base + '/dist-demo/app.html#buy'); await p.waitForSelector('.price');
  ok((await p.textContent('#view')).includes('290 บาท') && (await p.textContent('#view')).includes('490 บาท') && !(await p.textContent('#view')).includes('690 บาท'), 'หน้าราคาแสดงราคาเปิดตัว B1 (ราคาปกติขีดฆ่า) และไม่ขายทุกคอร์สจนกว่าคอร์สอื่นจะมีเนื้อหา');

  // แบบวัดระดับ (ไม่ต้องล็อกอิน): ทำครบ ตอบถูกทุกข้อ → ผ่าน C1 แน่น แนะนำ C2 · ระหว่างทำไม่เห็นเฉลย
  const pl = await ctx.newPage(); pl.on('pageerror', (e) => errs.push('placement: ' + e));
  await pl.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await pl.goto(base + '/dist-demo/placement.html'); await pl.waitForSelector('#start');
  ok((await pl.getAttribute('#skipTest', 'href')) === 'app.html', 'หน้าวัดระดับมีปุ่มข้ามแบบทดสอบไปลองเรียนเลย');
  await pl.screenshot({ path: path.join(SHOTS, 'placement_intro.png'), fullPage: true });
  await pl.click('#start');
  const key = await pl.evaluate(() => Object.fromEntries(Object.values(globalThis.DEMO_DATA.items).filter((i) => i.band).flatMap((i) => i.questions ? i.questions.map((q, n) => [i.questions.length > 1 ? i.id + ':' + n : i.id, q.answer]) : [[i.id, i.answer]])));
  let screens = 0, sawWhy = false;
  for (;;) {
    await pl.waitForSelector('#next');
    for (const q of await pl.$$eval('[data-q]', (x) => x.map((e) => e.dataset.q))) await pl.click(`[data-q="${q}"] .opt[data-choice="${key[q]}"]`);
    sawWhy = sawWhy || (await pl.$('.why')) !== null;
    const last = (await pl.textContent('#next')).includes('ส่ง'); await pl.click('#next'); screens++; if (last) break;
  }
  await pl.waitForSelector('#level');
  ok(screens === 23 && !sawWhy, 'แบบวัดระดับมี 23 หน้าจอ (25 คะแนน) และไม่แสดงเหตุผลระหว่างทำ');
  const lv = await pl.getAttribute('#view', 'data-level'), pn = await pl.textContent('#plan'), sc = await pl.getAttribute('#view', 'data-scores');
  ok(lv === 'c1' && pn === 'C2', 'ตอบถูกทุกข้อ ได้ผล C1 และแนะนำคอร์ส C2 ' + JSON.stringify([lv, pn, sc]));
  ok((await pl.getAttribute('#startCourse', 'href')) === 'app.html?course=c2', 'ผลแนะนำ C2 พาไปคอร์ส C2');
  ok(await noOverflow(pl), 'หน้าผลวัดระดับไม่ล้นจอ'); await pl.screenshot({ path: path.join(SHOTS, 'placement_result.png'), fullPage: true });
  // หน้าโพสต์ที่อนุมัติแล้วอยู่ในเว็บจริง และปุ่มวัดระดับพาไปหน้าวัดระดับ
  await pl.goto(base + '/dist/p/mk-quiz-0002/index.html'); await pl.waitForSelector('#q0 .opt'); await pl.click('#q0 .opt'); await pl.click('#moreBtn');
  for (let k = 1; k <= 4; k++) { await pl.click(`[data-set="${k}"] .opt`); await pl.click(`[data-set="${k}"] .next`); }
  ok((await pl.getAttribute('#goPlacement', 'href')) === '../../placement.html', 'ปุ่มวัดระดับในหน้าโพสต์พาไปหน้าวัดระดับ');
  ok((await pl.getAttribute('#goLearn', 'href')) === '../../app.html', 'หน้าโพสต์มีปุ่มลองเรียนเลยโดยไม่ทำแบบทดสอบ');

  // รุ่นไฟล์เดียว (ที่ publish เป็น artifact): ห่อด้วยโครงหน้าแบบเดียวกับที่ artifact ทำ
  const bundle = fs.readFileSync(path.join(ROOT, 'build', 'demo_bundle.html'), 'utf8');
  fs.writeFileSync(path.join(ROOT, 'build', 'bundle_test.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + bundle + '</body></html>');
  const p2 = await ctx.newPage(); p2.on('pageerror', (e) => errs.push('bundle: ' + e));
  await p2.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p2.goto(base + '/build/bundle_test.html'); await p2.evaluate(() => localStorage.clear()); await p2.reload();
  await p2.waitForSelector('#usePlan'); await p2.click('#usePlan'); await p2.waitForSelector('#startBtn'); await p2.click('#startBtn'); await p2.waitForSelector('#stepLabel');
  await step(p2); await step(p2);
  ok(VO_LOCK.length > 0 && VO_LOCK.every(Boolean), `ข้อคำศัพท์ที่ยังไม่ตอบกดดูคำแปลไม่ได้ (${VO_LOCK.length} ข้อ)`);
  ok(await p2.$('[data-item]') !== null, 'รุ่นไฟล์เดียวเล่นเซสชันได้');
  // เบราว์เซอร์ที่ไม่ให้ใช้ที่เก็บในเครื่อง: แอปต้องยังเรียนได้ด้วยที่เก็บสำรองในหน่วยความจำ
  const p4 = await ctx.newPage(); p4.on('pageerror', (e) => errs.push('nostore: ' + e));
  await p4.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p4.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  await p4.goto(base + '/dist-demo/app.html'); await p4.waitForSelector('#quickStart'); await p4.click('#quickStart');   // ทางลัดผู้เรียนใหม่: แตะเดียวเข้าบทแรก
  await p4.waitForSelector('#stepLabel'); ok(true, 'ปุ่มเริ่มบทแรกเลย สมัครแผน 20 นาทีแล้วเข้าเซสชันแรกทันที'); await step(p4); await step(p4);
  ok(await p4.$('[data-item]') !== null, 'ไม่มีที่เก็บในเครื่องก็ยังเริ่มเรียนได้');
  ok(await p4.$$eval('.sticky', (x) => x.length) === 0 && true, 'หน้าข้อไม่มีโน้ตแปะ (โน้ตแปะอยู่เฉพาะบทเรียน)');
  // เว็บจริง (ไม่มีข้อมูล): ต้องไม่มีเนื้อหา และเปิดได้โดยไม่พัง
  const p3 = await ctx.newPage(); const e3 = []; p3.on('pageerror', (e) => e3.push(String(e)));
  await p3.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p3.goto(base + '/dist/app.html'); await p3.waitForSelector('#signIn');
  ok(await p3.isDisabled('#signIn'), 'เว็บจริง: ปุ่มล็อกอินกดไม่ได้จนกว่าจะยอมรับนโยบาย'); await p3.check('#consent'); ok(!(await p3.isDisabled('#signIn')), 'ยอมรับนโยบายแล้วกดล็อกอินได้');
  await p3.screenshot({ path: path.join(SHOTS, 'live_login.png') });
  await p3.goto(base + '/dist/privacy.html'); ok((await p3.textContent('h1')).includes('นโยบายความเป็นส่วนตัว') && (await p3.textContent('body')).includes('สมุดงานเขียน'), 'มีหน้านโยบายความเป็นส่วนตัว (ฉบับที่ 2 บอกเรื่องสมุดงานเขียน)');
  ok(e3.length === 0 && (await p3.evaluate(() => typeof window.DEMO_DATA)) === 'undefined', 'เว็บจริงไม่มีข้อมูลสาธิตฝังอยู่ และไม่มีข้อผิดพลาดตอนเปิด');
  ok(errs.length === 0, 'ไม่มีข้อผิดพลาดในคอนโซล ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); server.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH', e); process.exit(1); });
