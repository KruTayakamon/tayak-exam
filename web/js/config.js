// ค่าสาธารณะของเว็บ (ไม่ใช่ความลับ) · บอสหรือผู้ดูแลเติมเมื่อมีโปรเจกต์จริง · anon key ของ Supabase เป็นค่าที่เปิดเผยได้ตามการออกแบบของ Supabase
export const SITE = {
  brand: 'CEFR for You',
  // คอร์สที่กำลังเรียน (มติบอส 18 พ.ย. รอบ 26: เปิด B1 B2 C1 · C2 เปิด 23 พ.ย. · A2 เปิด 24 พ.ย. (ครบ 5 คอร์ส)) · จำในเครื่อง cfk_course · ลิงก์ ?course=c1 ตั้งให้
  get course() { let c = null; try { c = localStorage.getItem('cfk_course'); } catch { /* ไม่มีที่เก็บ */ } return OPEN_COURSES.includes(c) ? c : 'b1'; },
  site: 'https://cefrforyou.pages.dev',   // ที่อยู่เว็บจริง ใช้ในลิงก์ชวนเพื่อน (ปุ่มแชร์)
  consentVersion: 2,      // เพิ่มเลขเมื่อนโยบายความเป็นส่วนตัวเปลี่ยน ผู้ใช้จะถูกขอให้ยอมรับใหม่
  supabaseUrl: 'https://sleozjpeectuawvmxgyn.supabase.co',
  functions: 'https://sleozjpeectuawvmxgyn.supabase.co/functions/v1',   // โปรเจกต์ tayak-kitchen (ใช้ร่วมกับเกมครัว)
  anonKey: 'sb_publishable_cqL9wPky_Gyl_6RzJghiMw_WCtQ3O02',            // publishable key: เปิดเผยได้ตามการออกแบบของ Supabase (ไม่ใช่ความลับ)
};

export const OPEN_COURSES = ['a2', 'b1', 'b2', 'c1', 'c2'];                 // คอร์สที่มีเนื้อหาและเปิดให้เลือก (ต้องตรงกับ exam_settings.on_sale)
export const COURSE_TH = { a2: 'คอร์สปูพื้นสู่ A2', b1: 'คอร์สเป้าหมาย B1', b2: 'คอร์สเป้าหมาย B2', c1: 'คอร์สเป้าหมาย C1', c2: 'คอร์สเป้าหมาย C2' };
export const COURSE_FOR = { a2: 'เพิ่งเริ่มหรือพื้นยังไม่แน่น อยากแนะนำตัว เล่ากิจวัตร และซื้อของได้คล่อง', b1: 'พื้นฐานพอใช้ อยากสื่อสารเรื่องงานและชีวิตประจำวันได้คล่อง', b2: 'สื่อสารได้แล้ว อยากใช้ไวยากรณ์ให้แม่น ศัพท์กว้างขึ้น และอ่าน/ฟังเรื่องยาวได้', c1: 'ใช้ภาษาได้ดีแล้ว อยากแม่นไวยากรณ์ขั้นสูง ศัพท์ทางการ และจับประเด็นเรื่องซับซ้อน', c2: 'คล่องมากแล้ว อยากเก็บรายละเอียดระดับสูง สำนวน น้ำเสียง และการสังเคราะห์ความ' };
export function setCourse(c) { if (!OPEN_COURSES.includes(c)) return; try { localStorage.setItem('cfk_course', c); localStorage.removeItem('cfk-session'); } catch { /* ไม่มีที่เก็บ */ } }

/** จำที่มาจากลิงก์ ?src=... (เช่น share-b1 จากปุ่มชวนเพื่อน) ไว้ใน cfk_src_post ครั้งแรกเท่านั้น · ส่งไปพร้อมผลวัดระดับและตอนสมัครเรียน */
export function rememberSrc() {
  try {
    const v = new URLSearchParams(location.search).get('src');
    if (v && /^[a-z0-9-]{1,40}$/.test(v) && !localStorage.getItem('cfk_src_post')) localStorage.setItem('cfk_src_post', v);
  } catch { /* โหมดส่วนตัว: ไม่จำที่มา */ }
}

// ปุ่มสนับสนุนแล้วแต่ศรัทธา (มติบอส 30 ธ.ค. 2569): แสดง QR พร้อมเพย์ให้โอนเอง ไม่ผ่าน Beam ไม่บันทึกอะไร ไม่ปลดล็อกอะไร
// ปุ่มซ่อนอยู่จนกว่าจะใส่รูป QR ที่ web/img/ แล้วตั้ง qr · name = ชื่อบัญชีที่จะขึ้นในแอปธนาคาร (ให้ผู้โอนตรวจก่อนโอน)
export const DONATE = { qr: 'img/donate_qr.jpg', name: 'น.ส. ทยกมล ฉัตรดอน', bank: 'กสิกรไทย' };   // รูปจากบอส 30 ธ.ค. (Thai QR พร้อมเพย์ K PLUS)
