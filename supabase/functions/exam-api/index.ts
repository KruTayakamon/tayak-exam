// CEFR for You · ตัวจ่ายบทเรียน ตรวจคำตอบ และบันทึกความคืบหน้า · Supabase Edge Function (Deno)
// deploy ครั้งแรก 17 พ.ย. 2569 (บอสอนุมัติ) · ตรรกะทั้งหมดมาจาก _shared/ ซึ่งมีเทสต์ใน Node แล้ว
// สเปก: docs/cefr/03_learning_engine.md ข้อ 6 และ docs/cefr/05_backend.md
// POST {action, ...}:
//   placement_items {}                                    ไม่ต้องล็อกอิน · ข้อแบบวัดระดับที่อนุมัติแล้ว ไม่มีเฉลย
//   placement_grade {answers:{id:choice}}                 ไม่ต้องล็อกอิน · ตรวจที่เซิร์ฟเวอร์ ไม่ส่งเฉลยกลับ
//   report {item_id, why, note?}                          ไม่ต้องล็อกอิน
//   enrol {course, pace, target_date?, slot?}             ต้องล็อกอิน
//   home {course}                                         สถานะวันนี้
//   session {course, kind:'full'|'short'}                 ประกอบเซสชัน พร้อมเฉลย (ผู้มีสิทธิ์)
//   sync {course, events:[{eid,item,q?,answer,mode,ts}], completed?:{kind,minutes}}   เซิร์ฟเวอร์ตรวจคำตอบเอง ไม่เชื่อ correct จากเครื่อง
//   checkpoint_start {course, n} · checkpoint_submit {course, n, answers}
//   fix_game {course}                                     มินิเกมจับผิดประโยค 5 ข้อ พร้อมเฉลย (มติบอส 30 ธ.ค. 2569) · คำตอบส่งผ่าน sync mode "extra" ไม่เข้าตารางทบทวน
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import cfg from "../_shared/config.mjs";
import { knownBySkill, dayNo, placementEstimate, projectFinish, readiness, recentRate, srsUpdate, weekProgress, weekStart, guaranteeEligible } from "../_shared/engine.mjs";
import { advancePointer, buildSession, isFixId, mockPlan, pickFixGame, remainingSessions, sessionInfo } from "../_shared/assemble.mjs";
import { applyGuarantee, catalog, COURSES, studyAccess } from "../_shared/pricing.mjs";
import { grade, strip } from "../_shared/grade.mjs";   // ตัวตรวจคำตอบตัวเดียวกับหน้าเว็บ

const SITE = Deno.env.get("EXAM_SITE_URL") ?? "https://cefrforyou.pages.dev";   // มติบอส 17 พ.ย. (ตั้ง EXAM_SITE_URL เพื่อเปลี่ยนเมื่อย้ายโดเมน)
const CORS = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "authorization, content-type, apikey", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const EXAM = "cefr";
// deno-lint-ignore no-explicit-any
type Any = any;

async function userOf(admin: SupabaseClient, req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data: { user } } = await admin.auth.getUser(token);
  return user ?? null;
}
async function entsOf(admin: SupabaseClient, uid: string) {
  const { data } = await admin.from("exam_entitlements").select("product,expires_at,guarantee_at").eq("user_id", uid);
  return (data ?? []).map((e) => ({ ...e, expires_at: new Date(e.expires_at).getTime(), guarantee_at: e.guarantee_at ? new Date(e.guarantee_at).getTime() : null }));
}
async function statesOf(admin: SupabaseClient, uid: string, course: string) {
  const { data } = await admin.from("exam_item_state").select("*").eq("user_id", uid).eq("course", course);
  const m: Record<string, Any> = {};
  for (const r of data ?? []) m[r.item_id] = r;
  return m;
}
async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? ""), now = Date.now(), today = dayNo(now, cfg);

    // ---------- ไม่ต้องล็อกอิน ----------
    if (action === "placement_items") {           // ข้อแบบวัดระดับที่อนุมัติแล้ว ตัดเฉลยและเหตุผลออก (ลำดับตัวเลือกคงเดิม เพื่อให้เลขคำตอบตรงกับตอนตรวจ)
      const { data: items } = await admin.from("exam_items").select("id,body").eq("exam", EXAM).eq("role", "placement").eq("status", "approved").order("id");
      return json({ items: (items ?? []).map((i: Any) => ({ ...strip(i.body, (a: Any[]) => a), band: i.body.band })), time_min: cfg.placement.time_min ?? 20 });
    }
    if (action === "placement_grade") {
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
      const ipHash = await sha(ip + (Deno.env.get("EXAM_IP_SALT") ?? ""));
      const { count } = await admin.from("exam_placements").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", new Date(now - 3600e3).toISOString());
      if ((count ?? 0) >= 5) return json({ error: "rate_limited" }, 429);
      const { data: items } = await admin.from("exam_items").select("id,skill,topic,body").eq("exam", EXAM).eq("role", "placement").eq("status", "approved");
      const answers = body.answers ?? {};
      const scores: Record<string, number[]> = { a2: [0, 0], b1: [0, 0], b2: [0, 0], c1: [0, 0] };
      const bySkill: Record<string, number[]> = {};
      for (const it of items ?? []) {
        const band = String(it.body.band ?? "").toLowerCase();          // ข้อของแบบวัดระดับต้องมี band ใน body
        const qs = it.body.questions ? it.body.questions.length : 1;
        for (let q = 0; q < qs; q++) {
          const ok = grade(it.body, q, answers[qs > 1 ? `${it.id}:${q}` : it.id]);
          if (scores[band]) { scores[band][1]++; if (ok) scores[band][0]++; }
          (bySkill[it.skill] ??= [0, 0])[1]++; if (ok) bySkill[it.skill][0]++;
        }
      }
      const result = { ...placementEstimate(scores, cfg), scores, by_skill: bySkill };
      const user = await userOf(admin, req);
      const { data: row } = await admin.from("exam_placements").insert({ user_id: user?.id ?? null, answers, result, ip_hash: ipHash }).select("id").single();
      return json({ id: row?.id, result });
    }
    if (action === "report") {
      const why = String(body.why ?? "other");
      const user = await userOf(admin, req);
      const { error } = await admin.from("exam_reports").insert({ item_id: String(body.item_id ?? "").slice(0, 60), user_id: user?.id ?? null, why, note: body.note ? String(body.note).slice(0, 500) : null });
      return json({ ok: !error });
    }

    // ---------- ต้องล็อกอินและมีสิทธิ์ ----------
    const user = await userOf(admin, req);
    if (!user) return json({ error: "no_session" }, 401);
    const course = String(body.course ?? "");
    if (!COURSES.includes(course)) return json({ error: "bad_course" }, 400);
    const ents = await entsOf(admin, user.id);
    // สัปดาห์ฟรี (มติ 17 พ.ย. 2569): ผู้ที่ล็อกอินแล้วสมัครเรียนได้ทุกคน สิทธิ์ตัดสินจากตำแหน่งในคอร์สด้วย studyAccess
    const { data: st } = await admin.from("exam_settings").select("key,value");
    const rules = catalog(Object.fromEntries((st ?? []).map((r: Any) => [r.key, r.value]))).rules;
    const uid = user.id;
    const enrolQ = () => admin.from("exam_enrolments").select("*").eq("user_id", uid).eq("exam", EXAM).eq("course", course).maybeSingle();

    // สมุดงานเขียน (มติบอส 25 ธ.ค. 2569): หนึ่งแถวต่อห้องฝึกเขียนหนึ่งสัปดาห์ · เวลาแก้ล่าสุดในเครื่อง (ts) ใหม่กว่าชนะ
    if (action === "journal_get") {
      const { data } = await admin.from("exam_journal").select("week,title,d1,d2,meta,ts").eq("user_id", uid).eq("course", course).order("week");
      return json({ entries: data ?? [] });
    }
    if (action === "journal_put") {
      const list: Any[] = Array.isArray(body.entries) ? body.entries.slice(0, 20) : [];
      const txt = (v: unknown) => String(v ?? "").slice(0, 4000);
      const rows = list.map((e) => ({ user_id: uid, course, week: Math.floor(Number(e.week)), title: String(e.title ?? "").slice(0, 120), d1: txt(e.d1), d2: txt(e.d2),
        meta: { w1: Number(e.w1) || 0, w2: Number(e.w2) || 0, s1: Array.isArray(e.s1) ? e.s1.slice(0, 2).map(Number) : null, s2: Array.isArray(e.s2) ? e.s2.slice(0, 2).map(Number) : null, links: Number(e.links) || 0, vocab: Number(e.vocab) || 0 },
        ts: Math.min(Math.floor(Number(e.ts)) || now, now), updated_at: new Date(now).toISOString() }))
        .filter((r) => r.week >= 0 && r.week <= 12 && (r.d1 || r.d2));
      if (!rows.length) return json({ saved: 0 });
      const { data: cur } = await admin.from("exam_journal").select("week,ts").eq("user_id", uid).eq("course", course).in("week", rows.map((r) => r.week));
      const old = Object.fromEntries((cur ?? []).map((r: Any) => [r.week, Number(r.ts)]));
      const fresh = rows.filter((r) => !(old[r.week] >= r.ts));
      if (fresh.length) { const { error } = await admin.from("exam_journal").upsert(fresh, { onConflict: "user_id,course,week" }); if (error) return json({ error: "save_failed" }, 500); }
      return json({ saved: fresh.length });
    }
    if (action === "enrol") {
      const pace = [10, 20, 40].includes(Number(body.pace)) ? Number(body.pace) : 20;
      const { data: cur } = await enrolQ();
      const order = ["abc", "bca", "cab"][parseInt((await sha(uid + course)).slice(0, 6), 16) % 3];   // ลำดับชุดวัดผลหมุนตามผู้ใช้
      const row = { user_id: uid, exam: EXAM, course, pace, target_date: body.target_date ?? null, slot: body.slot ? String(body.slot).slice(0, 30) : null, cp_order: cur?.cp_order ?? order, src_post: cur?.src_post ?? (body.src_post ? String(body.src_post).slice(0, 40) : null) };
      const { error } = await admin.from("exam_enrolments").upsert(row, { onConflict: "user_id,exam,course" });
      return json({ ok: !error });
    }

    const { data: en } = await enrolQ();
    if (!en) return json({ error: "not_enrolled" }, 409);
    const pointer = { week: en.week, day: en.day, part: en.part, done: en.done };
    const acc = studyAccess(ents, course, now, pointer, rules);

    const weekBody = async (w: number) => (await admin.from("exam_course_weeks").select("body").eq("exam", EXAM).eq("course", course).eq("week", w).eq("status", "approved").maybeSingle()).data?.body ?? null;

    // ดาวและตราสะสม: รวมด้วยค่ามากสุดต่อช่อง ไม่ลดลง (ของตกแต่ง ไม่ใช้ตัดสินสิทธิ์) · รูปแบบเดียวกับ web/js/store.js mergeStars
    const STAR_KEYS = ["stars", "perfect", "best", "sessions", "wrote"], BADGE_KEYS = ["perfect", "great", "streak", "wrote", "done"];
    const num = (v: unknown) => Math.max(0, Math.min(1e6, Math.floor(Number(v) || 0)));
    const mergeStars = (a: Any, b: Any) => {
      const o: Any = { badges: {} };
      for (const k of STAR_KEYS) o[k] = Math.max(num(a?.[k]), num(b?.[k]));
      for (const k of BADGE_KEYS) o.badges[k] = Math.max(num(a?.badges?.[k]), num(b?.badges?.[k]));
      return o;
    };

    if (action === "home") {
      const { data: sess } = await admin.from("exam_sessions").select("day_no,kind,minutes").eq("user_id", uid).eq("course", course).gte("day_no", today - 400);
      const days = [...new Set((sess ?? []).map((s) => s.day_no))];
      const { count: due } = await admin.from("exam_item_state").select("item_id", { count: "exact", head: true }).eq("user_id", uid).eq("course", course).lte("due", today);
      const { data: cps } = await admin.from("exam_checkpoints").select("n,score,submitted_at").eq("user_id", uid).eq("course", course).not("submitted_at", "is", null).order("n");
      const { data: ev } = await admin.from("exam_events").select("item_id,correct").eq("user_id", uid).eq("course", course).eq("first", true).in("mode", ["check", "practice", "mock"]).gte("day_no", today - 14);
      const ids = [...new Set((ev ?? []).map((e) => e.item_id))];
      const { data: its } = ids.length ? await admin.from("exam_items").select("id,skill").in("id", ids) : { data: [] as Any[] };
      const skillOf = Object.fromEntries((its ?? []).map((i: Any) => [i.id, i.skill]));
      const prac: Record<string, { correct: number; n: number }> = {};
      for (const e of ev ?? []) { const k = skillOf[e.item_id]; if (!k) continue; (prac[k] ??= { correct: 0, n: 0 }).n++; if (e.correct) prac[k].correct++; }
      const last = (cps ?? []).at(-1)?.score?.by_skill ?? {};
      const ready: Record<string, unknown> = {};
      for (const k of new Set([...Object.keys(prac), ...Object.keys(last)])) ready[k] = readiness(last[k] ?? null, prac[k] ?? { correct: 0, n: 0 }, cfg);
      // สิ่งที่จำได้แล้วรายทักษะ (รอบพัฒนาการเรียน 24 ธ.ค.)
      const { data: kst } = await admin.from("exam_item_state").select("item_id,probe,mastered").eq("user_id", uid).eq("course", course).range(0, 4999);
      const { data: ksk } = kst?.length ? await admin.from("exam_items").select("id,skill").eq("exam", EXAM).eq("course", course).range(0, 4999) : { data: [] as Any[] };
      const known = knownBySkill(kst ?? [], Object.fromEntries((ksk ?? []).map((i: Any) => [i.id, i.skill])));
      const wb = await weekBody(pointer.week);
      const ses = wb?.sessions?.find((x: Any) => x.day === pointer.day);
      const w0 = weekStart(today);
      // รูปแบบเดียวกับ web/js/api_demo.js home() (หน้าเว็บใช้ฟิลด์เหล่านี้)
      return json({
        pointer, access: acc, pace: en.pace, day: today, stars: en.stars ?? null, due: due ?? 0, readiness: ready, checkpoints: cps ?? [], known,
        week: { ...weekProgress(days, today, cfg), days: [0, 1, 2, 3, 4, 5, 6].map((i) => days.includes(w0 + i)), todayIndex: today - w0 },
        title: sessionInfo(ses).title, theme: wb?.theme_th ?? null, session_minutes: sessionInfo(ses).minutes, content_missing: !wb,
        minutes: (sess ?? []).reduce((a: number, x: Any) => a + (x.minutes || 0), 0),
        done_today: (sess ?? []).some((x: Any) => x.day_no === today && x.kind !== "short"),
        finish_day: projectFinish(remainingSessions(pointer), en.pace, today, cfg, recentRate(sess ?? [], en.pace, today, cfg)),
        full_sessions: (sess ?? []).filter((s) => s.kind === "full").length,
        access_until: acc.level === "paid" ? Math.max(...ents.filter((e) => e.product === "cefr-all" || e.product === "cefr-" + course).map((e) => e.expires_at)) : null,
      });
    }

    if (action === "session") {
      const kind = body.kind === "short" ? "short" : "full";
      if (kind === "full" && !acc.full) return json({ error: acc.level === "review" ? "trial_ended" : "no_access", access: acc }, 402);
      const { count: nToday } = await admin.from("exam_sessions").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("day_no", today);   // เรียนล่วงหน้าได้ไม่ต้องรอวันถัดไป · เพดานต่อวันมีไว้กันดูดคลัง
      if ((nToday ?? 0) >= cfg.caps_per_day.sessions) return json({ error: "daily_cap" }, 429);
      if (pointer.done && kind === "full") return json({ error: "course_done" }, 409);
      const wkBody = await weekBody(pointer.week);
      if (!wkBody) return json({ error: "content_missing" }, 404);
      const wk = { body: wkBody };
      const states = await statesOf(admin, uid, course);
      const { data: old } = pointer.week >= 2 ? await admin.from("exam_items").select("id").eq("exam", EXAM).eq("course", course).eq("role", "pool").eq("status", "approved").lt("week", pointer.week).limit(200) : { data: [] as Any[] };
      const plan = buildSession({ kind, pointer, week: wk.body, states, day: today, lastDay: en.last_day, pace: en.pace, oldPool: (old ?? []).map((x: Any) => x.id), cfg });
      // ชุดย่อยวันที่ 6: เลือกข้อจากข้อสำรองสัปดาห์นี้และสัปดาห์ก่อน (ข้อที่ยังไม่เคยเจอก่อน) · สุ่มคงที่ต่อผู้ใช้+สัปดาห์
      const mockStep = (plan.steps as Any[]).find((x) => x.step === "mock");
      if (mockStep) {
        const { data: pool } = await admin.from("exam_items").select("id,skill,points,week").eq("exam", EXAM).eq("course", course).eq("role", "pool").eq("status", "approved").lte("week", pointer.week);
        const { data: seenRows } = await admin.from("exam_events").select("item_id").eq("user_id", uid).eq("course", course).eq("mode", "mock");
        let seed = [...`${uid}:${course}:${pointer.week}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
        const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const bp = mockStep.mock?.blueprint ?? { gm: 9, vo: 6, rd: 3, li: 2 };
        const pick = mockPlan({ pool: pool ?? [], week: pointer.week, blueprint: bp, seen: new Set((seenRows ?? []).map((x: Any) => x.item_id)), rng, mixFrom: 2 });
        mockStep.ids = pick.ids;
      }
      const need = new Set<string>();
      for (const s of plan.steps as Any[]) { for (const id of s.ids ?? []) need.add(id); for (const id of s.check ?? []) need.add(id); }
      const { data: items } = need.size ? await admin.from("exam_items").select("id,body").in("id", [...need]).eq("status", "approved") : { data: [] as Any[] };
      // ผู้มีสิทธิ์ได้ข้อพร้อมเฉลยและเหตุผล เพื่อเฉลยทันทีและทนเน็ตหลุด · การกันดูดคลังใช้เพดานต่อวัน
      return json({ plan, items: Object.fromEntries((items ?? []).map((i: Any) => [i.id, i.body])), day: today });
    }

    if (action === "fix_game") {
      // เล่นได้ถึงสัปดาห์ที่เรียนอยู่ (สิทธิ์เต็ม) หรือสัปดาห์ 1 (สิทธิ์ทบทวน) · ข้อที่ยังไม่เคยเล่นก่อน · เพดานต่อวันใช้ caps_per_day.extra_items
      const { count: nToday } = await admin.from("exam_events").select("eid", { count: "exact", head: true }).eq("user_id", uid).eq("course", course).eq("mode", "extra").eq("day_no", today);
      if ((nToday ?? 0) >= cfg.caps_per_day.extra_items) return json({ error: "daily_cap" }, 429);
      const maxW = acc.full ? Math.max(1, pointer.done ? 12 : pointer.week) : 1;
      const { data: rows } = await admin.from("exam_items").select("id,body").eq("exam", EXAM).eq("course", course).eq("status", "approved").lte("week", maxW).eq("body->>kind", "fix");
      const pool = (rows ?? []).filter((r: Any) => isFixId(r.id));
      if (!pool.length) return json({ error: "content_missing" }, 404);
      const { data: seenRows } = await admin.from("exam_events").select("item_id").eq("user_id", uid).eq("course", course).eq("mode", "extra").in("item_id", pool.map((r: Any) => r.id));
      const ids = pickFixGame(pool.map((r: Any) => r.id), new Set((seenRows ?? []).map((x: Any) => x.item_id)), 5);
      const byId = Object.fromEntries(pool.map((r: Any) => [r.id, r.body]));
      return json({ ids, items: Object.fromEntries(ids.map((id: string) => [id, byId[id]])), weeks: maxW, total: pool.length });
    }

    if (action === "sync") {
      const events: Any[] = Array.isArray(body.events) ? body.events.slice(0, 200) : [];
      const ids = [...new Set(events.map((e) => String(e.item)))];
      const { data: items } = ids.length ? await admin.from("exam_items").select("id,course,body").in("id", ids) : { data: [] as Any[] };
      const byId = Object.fromEntries((items ?? []).map((i: Any) => [i.id, i]));
      const states = await statesOf(admin, uid, course);
      const rows: Any[] = [], touched = new Set<string>();
      const { data: have } = events.length ? await admin.from("exam_events").select("eid").in("eid", events.map((e) => String(e.eid))) : { data: [] as Any[] };
      const seenEid = new Set((have ?? []).map((x: Any) => x.eid));
      // "ตอบครั้งแรก" ตัดสินจากประวัติที่เซิร์ฟเวอร์มี ไม่เชื่อค่าจากเครื่อง · คีย์ = ข้อ:คำถามย่อย
      const { data: prior } = ids.length ? await admin.from("exam_events").select("item_id,q").eq("user_id", uid).in("item_id", ids) : { data: [] as Any[] };
      const answered = new Set((prior ?? []).map((x: Any) => `${x.item_id}:${x.q}`));
      for (const e of events.sort((a, b) => Number(a.ts) - Number(b.ts))) {
        const it = byId[String(e.item)];
        if (!it || it.course !== course || seenEid.has(String(e.eid))) continue;        // รับซ้ำได้ ไม่นับซ้ำ
        seenEid.add(String(e.eid));
        const q = Number(e.q ?? 0), ok = grade(it.body, q, e.answer), key = `${it.id}:${q}`;
        const d = dayNo(Math.min(Number(e.ts) || now, now), cfg);
        rows.push({ eid: String(e.eid), user_id: uid, exam: EXAM, course, item_id: it.id, q, correct: ok, first: !answered.has(key), mode: String(e.mode ?? "practice"), day_no: d });
        answered.add(key);
        // ข้อเดี่ยวเข้าตารางทบทวนตามเวลา · ชุดข้อความ (บทอ่าน บทฟัง ช่องว่าง) ไม่วนซ้ำรายข้อ: เซิร์ฟเวอร์จัดชุดอื่นของหัวข้อเดียวกันแทน (03 ข้อ 2)
        if (!it.body.questions && !isFixId(it.id)) { states[it.id] = srsUpdate(states[it.id] ?? null, ok, d, cfg); touched.add(it.id); }
      }
      if (rows.length) await admin.from("exam_events").insert(rows);
      if (touched.size) await admin.from("exam_item_state").upsert([...touched].map((id) => {
        const s = states[id]; return { user_id: uid, item_id: id, course, box: s.box, probe: s.probe, due: s.due, seen: s.seen, wrong: s.wrong, lapses: s.lapses, last: s.last, mastered: s.mastered };
      }), { onConflict: "user_id,item_id" });
      let next = pointer;
      if (body.stars && typeof body.stars === "object") await admin.from("exam_enrolments").update({ stars: mergeStars(en.stars, body.stars) }).eq("user_id", uid).eq("exam", EXAM).eq("course", course);
      if (body.completed) {
        const kind = ["full", "short", "extra", "remedial", "mock"].includes(body.completed.kind) ? body.completed.kind : "short";
        await admin.from("exam_sessions").insert({ user_id: uid, exam: EXAM, course, kind, week: pointer.week, day: pointer.day, part: pointer.part, day_no: today, minutes: Math.min(Number(body.completed.minutes) || 0, 120), score: body.completed.score ?? null });
        if (kind === "full" || kind === "mock") next = advancePointer(pointer, en.pace);
        await admin.from("exam_enrolments").update({ week: next.week, day: next.day, part: next.part, done: next.done, last_day: today }).eq("user_id", uid).eq("exam", EXAM).eq("course", course);
      }
      return json({ accepted: rows.length, pointer: next, graded: rows.map((r) => ({ eid: r.eid, correct: r.correct })) });
    }

    if (action === "checkpoint_start") {
      const n = Number(body.n);
      if (![1, 2, 3].includes(n)) return json({ error: "bad_n" }, 400);
      if (!acc.checkpoint) return json({ error: "no_access", access: acc }, 402);   // ชุดวัดผลเป็นของผู้ซื้อเท่านั้น
      const { data: cur } = await admin.from("exam_checkpoints").select("item_ids,submitted_at").eq("user_id", uid).eq("exam", EXAM).eq("course", course).eq("n", n).maybeSingle();
      if (cur?.submitted_at) return json({ error: "already_done" }, 409);
      const form = (en.cp_order ?? "abc")[n - 1];
      const { data: items } = await admin.from("exam_items").select("id,body").eq("exam", EXAM).eq("course", course).eq("role", "checkpoint").eq("form", form).order("id");
      if (!items?.length) return json({ error: "content_missing" }, 404);
      if (!cur) await admin.from("exam_checkpoints").insert({ user_id: uid, exam: EXAM, course, n, form, item_ids: items.map((i) => i.id) });
      return json({ n, form, time_min: 40, items: items.map((i) => strip(i.body)) });      // ไม่มีเฉลยจนกว่าจะส่ง
    }
    if (action === "checkpoint_submit") {
      if (!acc.checkpoint) return json({ error: "no_access", access: acc }, 402);
      const n = Number(body.n), answers = body.answers ?? {};
      const { data: cp } = await admin.from("exam_checkpoints").select("*").eq("user_id", uid).eq("exam", EXAM).eq("course", course).eq("n", n).maybeSingle();
      if (!cp) return json({ error: "not_started" }, 409);
      if (cp.submitted_at) return json({ error: "already_done" }, 409);
      const { data: items } = await admin.from("exam_items").select("id,skill,body").in("id", cp.item_ids);
      const by: Record<string, { correct: number; n: number }> = {}; let total = 0, max = 0;
      for (const it of items ?? []) {
        const qs = it.body.questions ? it.body.questions.length : 1;
        for (let q = 0; q < qs; q++) {
          const ok = grade(it.body, q, answers[qs > 1 ? `${it.id}:${q}` : it.id]);
          (by[it.skill] ??= { correct: 0, n: 0 }).n++; max++; if (ok) { by[it.skill].correct++; total++; }
        }
      }
      const score = { total, max, pct: max ? Math.round(100 * total / max) : 0, by_skill: by };
      await admin.from("exam_checkpoints").update({ submitted_at: new Date().toISOString(), answers, score }).eq("user_id", uid).eq("exam", EXAM).eq("course", course).eq("n", n);
      let extended = false;
      if (n === 3) {                                                                        // ข้อรับรองความคุ้มค่า: เซิร์ฟเวอร์ต่อเวลาให้เอง
        const { count: full } = await admin.from("exam_sessions").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("course", course).eq("kind", "full");
        const { count: done } = await admin.from("exam_checkpoints").select("n", { count: "exact", head: true }).eq("user_id", uid).eq("course", course).not("submitted_at", "is", null);
        if (guaranteeEligible({ fullSessions: full ?? 0, totalSessions: 60, checkpointsDone: done ?? 0, finalCheckpointPct: score.pct }, cfg)) {
          const ent = ents.find((e) => e.product === "cefr-" + course) ?? ents.find((e) => e.product === "cefr-all");
          const g = ent && applyGuarantee(ent, now);
          if (g) { await admin.from("exam_entitlements").update({ expires_at: new Date(g.expires_at).toISOString(), guarantee_at: new Date(now).toISOString(), updated_at: new Date(now).toISOString() }).eq("user_id", uid).eq("product", ent.product); extended = true; }
        }
      }
      return json({ score, extended, items: Object.fromEntries((items ?? []).map((i) => [i.id, i.body])) });   // ส่งแล้วจึงได้เฉลยและเหตุผล
    }
    return json({ error: "unknown_action" }, 400);
  } catch (e) {
    console.error("exam-api", (e as Error).message ?? e);
    return json({ error: "server" }, 500);
  }
});
