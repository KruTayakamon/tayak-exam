-- สมุดงานเขียนตามไปทุกเครื่อง (มติบอส 25 ธ.ค. 2569 "ซิงก์สมุดงานเขียนขึ้นเซิร์ฟเวอร์ ทำได้เลย")
-- หนึ่งแถว = งานของห้องฝึกเขียนหนึ่งสัปดาห์ (ร่าง 1 + ร่าง 2 + ผลตรวจย่อ) · เขียน/อ่านผ่าน exam-api เท่านั้น (service role)
-- เก็บเฉพาะข้อความที่ผู้เรียนพิมพ์ในห้องฝึกเขียน ไม่มีข้อมูลอื่น · ลบได้ด้วยคำขอลบข้อมูล (ฟังก์ชันด้านล่าง)
create table if not exists public.exam_journal (
  user_id uuid not null references auth.users(id) on delete cascade,
  course text not null check (course in ('a2','b1','b2','c1','c2')),
  week int not null check (week between 0 and 12),
  title text,
  d1 text check (char_length(d1) <= 4000),
  d2 text check (char_length(d2) <= 4000),
  meta jsonb,                                  -- {w1,w2,s1,s2,links,vocab} จากตัวตรวจในเครื่อง ใช้แสดงผลเท่านั้น
  ts bigint not null,                          -- เวลาที่แก้ล่าสุดในเครื่องผู้เรียน (ms) · ใหม่กว่าชนะ
  updated_at timestamptz not null default now(),
  primary key (user_id, course, week)
);
alter table public.exam_journal enable row level security;   -- ไม่มี policy: เข้าได้เฉพาะ Edge Function

create or replace function public.exam_delete_my_data() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.exam_events where user_id = auth.uid();
  delete from public.exam_item_state where user_id = auth.uid();
  delete from public.exam_sessions where user_id = auth.uid();
  delete from public.exam_checkpoints where user_id = auth.uid();
  delete from public.exam_enrolments where user_id = auth.uid();
  delete from public.exam_self_reports where user_id = auth.uid();
  delete from public.exam_journal where user_id = auth.uid();
  update public.exam_placements set user_id = null where user_id = auth.uid();
end $$;
revoke all on function public.exam_delete_my_data() from public, anon;
grant execute on function public.exam_delete_my_data() to authenticated;

create or replace function public.exam_admin_delete_user_data(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.exam_events where user_id = p_user;
  delete from public.exam_item_state where user_id = p_user;
  delete from public.exam_sessions where user_id = p_user;
  delete from public.exam_checkpoints where user_id = p_user;
  delete from public.exam_enrolments where user_id = p_user;
  delete from public.exam_self_reports where user_id = p_user;
  delete from public.exam_journal where user_id = p_user;
  update public.exam_placements set user_id = null where user_id = p_user;
end $$;
revoke all on function public.exam_admin_delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.exam_admin_delete_user_data(uuid) to service_role;

comment on table public.exam_journal is 'tayak-exam: writing-lab journal (learner drafts); service role only';
