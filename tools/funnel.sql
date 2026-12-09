-- ผู้เรียนหลุดตรงไหน (มติบอส 9 ธ.ค. 2569) · อ่านอย่างเดียว ไม่สร้างหรือแก้ตาราง
-- วิธีใช้: Supabase → SQL Editor → วางทั้งไฟล์ → Run  (เปลี่ยน 30 เป็นจำนวนวันย้อนหลังที่อยากดู)
-- ไม่รวมบัญชีเจ้าของ/ทีม: ใส่อีเมลในตัวกรองด้านล่างเองตอนรัน (ห้ามบันทึกอีเมลลงไฟล์นี้)
with win as (select now() - interval '30 days' as since),
en as (                                   -- คนที่สมัครเรียน (ล็อกอินแล้วตั้งแผน)
  select e.user_id, e.course, e.started_at, e.src_post
  from exam_enrolments e, win where e.exam = 'cefr' and e.started_at >= win.since
),
s as (
  select x.user_id,
         count(*) filter (where x.kind in ('full','mock'))                as full_n,
         count(distinct x.day_no)                                          as days_n,
         max(x.week)                                                       as max_week,
         max(x.completed_at) - min(x.completed_at)                         as span
  from exam_sessions x join en using (user_id) where x.exam = 'cefr' group by x.user_id
)
select '1 ทำแบบวัดระดับ'               as step, (select count(*) from exam_placements p, win where p.created_at >= win.since) as people
union all select '2 สมัครเรียน (ตั้งแผน)',  count(distinct user_id) from en
union all select '3 เรียนจบเซสชันแรก',       count(*) from s where full_n >= 1
union all select '4 กลับมาเรียนวันที่ 2',     count(*) from s where days_n >= 2
union all select '5 เรียน 5 วันขึ้นไป',        count(*) from s where days_n >= 5
union all select '6 ถึงสัปดาห์ 2',            count(*) from s where max_week >= 2
union all select '7 ยังเรียนหลังผ่านไป 7 วัน', count(*) from s where span >= interval '7 days'
order by step;

-- ที่มาของผู้สมัคร (โพสต์ไหน / ลิงก์ชวนเพื่อน share-<คอร์ส>) · รันแยกได้
-- select coalesce(src_post, '(ไม่ทราบ)') as source, count(*) from exam_enrolments
--  where exam = 'cefr' and started_at >= now() - interval '30 days' group by 1 order by 2 desc;
