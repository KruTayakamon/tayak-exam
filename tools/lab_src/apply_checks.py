#!/usr/bin/env python3
"""ใส่กติกาตรวจงานเขียนลงห้องฝึกทุกห้อง และเปลี่ยนห้องฝึกพูดเป็นห้องฝึกเขียน (รอบพัฒนาการเรียน 2 · 25 ธ.ค. 2569)

รัน: python3 tools/lab_src/apply_checks.py   (รันซ้ำได้ ผลเหมือนเดิม)
ต้นทางกติกา: tools/lab_src/checks.txt · แก้ไฟล์ course/cefr/<คอร์ส>/wNN.yaml และ _syllabus.yaml ทีละบรรทัด (ไม่จัดรูปไฟล์ใหม่)
"""
import json, os, re, sys
import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'tools', 'lab_src', 'checks.txt')
MACROS = {'{PAST}': 'x', '{PP}': 'x', '{ING}': 'x', '{BE}': 'x'}

# คำกำกับโจทย์ที่แปลงอัตโนมัติไม่ได้ดี (ห้องฝึกพูดเดิม) · คีย์ (คอร์ส, สัปดาห์)
PROMPT_FIX = {
    ('a2', 5): 'เขียนบทของลูกค้าที่สั่งอาหารและเครื่องดื่มในโรงอาหารหรือร้านอาหาร ถามราคา และขอบคุณ ประมาณ {W} คำ',
    ('a2', 9): 'เขียนข้อความ LINE ถึงเพื่อน ชวนไปทานข้าว บอกวัน เวลา สถานที่ เสนอทางเลือกถ้าเพื่อนไม่ว่าง และสัญญาว่าจะทำอะไร ประมาณ {W} คำ',
    ('a2', 11): 'เขียนอธิบายกฎ 3 ข้อของสถานที่ที่คุณใช้บ่อย (ที่ทำงาน ยิม คอนโด สระว่ายน้ำ) ให้เพื่อนใหม่อ่าน และให้คำแนะนำ 1 ข้อ ประมาณ {W} คำ',
    ('b1', 9): 'เพื่อนร่วมงานไม่ได้เข้าประชุม เขียนข้อความสรุปให้อ่านประมาณ {W} คำ ว่าใครพูดอะไร มีใครร้องเรียนหรือถามอะไร ที่ประชุมตกลงอะไร และขอให้เพื่อนทำอะไร',
    ('b1', 11): 'คุณโทรไปร้านหรือบริษัทแล้วไม่มีคนรับ จึงเขียนอีเมลแทนประมาณ {W} คำ แนะนำตัว บอกเหตุผลที่ติดต่อ ขอให้ช่วยอย่างสุภาพ และบอกวิธีติดต่อกลับ',
    ('c1', 5): 'เลือกบทความภาษาไทยหรืออังกฤษที่คุณเพิ่งอ่าน (หรือใช้บทวิจารณ์ในวันที่ 4) แล้วเขียนสรุปเป็นภาษาอังกฤษประมาณ {W} คำ บอกประเด็นหลัก หลักฐานสำคัญ 2 ข้อ จุดอ่อนหนึ่งข้อ และความเห็นของคุณ โดยไม่คัดลอกประโยคจากบทความ',
    ('c1', 11): 'เขียนประมาณ {W} คำตอบคำถามหลัก "Is it ever too late to learn something new?" แล้วตอบคำถามต่อเนื่องอีก 2 ข้อ (1) What makes adults stop learning? (2) Who should pay for adult education? ใช้การเรียบเรียงใหม่เพื่ออธิบายความคิดให้ชัดขึ้น',
}
# รายการตรวจตนเองข้อที่พูดถึงการพูด/เสียง → แทนด้วยข้อของงานเขียน
CHECK_FIX = {
    ('a2', 7): {'ออกเสียง -ed ไม่เป็น "เอ็ด" ทุกคำ': 'สะกดกริยารูปอดีตถูก (-ed และกริยาไม่ปกติ)'},
}


def parse():
    labs, cur = {}, None
    for n, line in enumerate(open(SRC, encoding='utf-8'), 1):
        line = line.rstrip('\n')
        if not line.strip() or line.startswith('#'): continue
        if line.startswith('@'):
            c, w = line[1:].split(); cur = labs.setdefault((c, int(w)), {'checks': [], 'phrases': []}); continue
        kind, rest = line[0], line[2:]
        if kind == 'P': cur['phrases'] = [x.strip() for x in rest.split('|') if x.strip()]; continue
        parts = [x.strip() for x in rest.split(' | ')]
        if len(parts) < 2: sys.exit(f'checks.txt บรรทัด {n}: รูปแบบไม่ถูก')
        mn = int(parts[2]) if len(parts) > 2 else 1
        if kind == 'T': cur['checks'].append({'th': parts[0], 'any': [x.strip() for x in parts[1].split(',') if x.strip()], 'min': mn})
        elif kind == 'R':
            pat = parts[1]
            test = pat
            for k, v in MACROS.items(): test = test.replace(k, v)
            try: re.compile(test, re.I)
            except re.error as e: sys.exit(f'checks.txt บรรทัด {n}: regex ผิด {e}')
            cur['checks'].append({'th': parts[0], 're': pat, 'min': mn})
        else: sys.exit(f'checks.txt บรรทัด {n}: ไม่รู้จัก {kind}')
    return labs


def target(title, model_pass):
    m = re.search(r'(\d+)\s*คำ', title)
    return int(m.group(1)) if m else max(20, round(len(model_pass.split()) / 5) * 5)


def steps(W):
    return ['อ่านตัวอย่างระดับผ่านเกณฑ์ 1 รอบ แล้วเลือกเรื่องจริงของคุณ',
            f'ใช้โครงช่วยเขียนร่างแรกประมาณ {W} คำ',
            'กดตรวจร่างแรก ดูว่าทำจุดไหนได้แล้ว และจุดไหนยังขาด',
            'อ่านตัวอย่างระดับดี เลือกวลีที่ชอบมาใช้ แล้วเขียนร่างที่ 2 โดยไม่ดูโครง',
            'ติ๊กรายการตรวจตนเองข้อที่ทำได้แล้ว']


FIXUPS = [('ฝากข้อความเสียง', 'เขียนข้อความ'), ('พูดต่อหน้าคนมาก', '@@crowd'), ('ผู้ฟัง', 'ผู้อ่าน'), ('เล่าการประชุมให้คนที่ไม่ได้มาฟัง', 'สรุปการประชุมให้คนที่ไม่ได้มา'),
          ('ให้คนใหม่ฟัง', 'ให้คนใหม่'), ('ให้คนที่ไม่ได้เข้าฟัง', 'ให้คนที่ไม่ได้เข้าประชุม'), ('ให้เพื่อนใหม่ฟัง', 'ให้เพื่อนใหม่อ่าน')]


def speak_to_write(text, W):
    t = re.sub(r'\s*\d+\s*(วินาที|นาที)', f' {W} คำ', text)
    for a, b in FIXUPS: t = t.replace(a, b)
    return t.replace('พูด', 'เขียน').replace('@@crowd', 'พูดต่อหน้าคนมาก').replace('( ', '(')


q = lambda s: json.dumps(s, ensure_ascii=False)


def edit_week(path, c, w, spec):
    lines = open(path, encoding='utf-8').read().split('\n')
    data = yaml.safe_load('\n'.join(lines))
    lab_s = next(s for s in data['sessions'] if s.get('type') == 'lab')
    L = lab_s['lab']; speak = L['mode'] == 'speak'
    W = target(lab_s['title_th'], L['model_pass']) if not speak else max(20, round(len(L['model_pass'].split()) / 5) * 5)
    start = next(i for i, x in enumerate(lines) if x == f"  - day: {lab_s['day']}")
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith('  - day:')), len(lines))
    blk = lines[start:end]
    out, i = [], 0
    while i < len(blk):
        x = blk[i]
        if speak and x == '    skill: sp': x = '    skill: wr'
        if speak and x == '      mode: speak': x = '      mode: write'
        if speak and x.startswith('    title_th: '):
            t = x[len('    title_th: '):]
            t2 = speak_to_write(t, W).replace('ห้องฝึกเขียน', 'ห้องฝึกเขียน', 1)
            if f'{W} คำ' not in t2: t2 += f' {W} คำ'
            x = '    title_th: ' + t2
        if speak and x.startswith('      prompt_th: '):
            p = PROMPT_FIX.get((c, w), '').replace('{W}', str(W)) or speak_to_write(yaml.safe_load(x[len('      prompt_th: '):]) if True else '', W)
            p = re.sub(r'\s*\((เขียน|เขียนเป็น)[^)]*ก่อนเขียนได้\)', '', p)
            x = '      prompt_th: ' + q(p)
        if x in ('      steps_th:',):
            out.append(x); out += ['        - ' + q(s) for s in steps(W)]
            i += 1
            while i < len(blk) and blk[i].startswith('        - '): i += 1
            continue
        if x == '      checklist_th:':
            out.append(x); i += 1
            while i < len(blk) and blk[i].startswith('        - '):
                item = yaml.safe_load(blk[i][len('        - '):])
                item = CHECK_FIX.get((c, w), {}).get(item, item)
                if speak and re.search(r'(พูดได้|วินาที|นาที|ไม่หยุด|ลื่นไหล|ไม่อ่านจากบท)', item):
                    keep = re.split(r'\s*(และ)?\s*(พูดได้|พูดประมาณ|จบภายใน)', item)[0].strip()
                    keep = keep if keep and not re.search(r'(วินาที|นาที|หยุด)', keep) else ''
                    item = (keep + ' และ' if keep else '') + f'ยาวประมาณ {W} คำ'
                elif speak: item = item.replace('พูด', 'เขียน').replace('ผู้ฟัง', 'ผู้อ่าน')
                out.append('        - ' + q(item)); i += 1
            # ของรอบก่อน (ถ้ารันซ้ำ) ลบทิ้งก่อนใส่ใหม่
            while i < len(blk) and (blk[i].startswith('      words:') or blk[i] in ('      checks:',) or blk[i].startswith('      phrases:')):
                i += 1
                while i < len(blk) and blk[i].startswith('        - '): i += 1
            out.append(f'      words: {W}')
            out.append('      checks:')
            for ck in spec['checks']:
                if 'any' in ck: out.append('        - {th: %s, any: %s, min: %d}' % (q(ck['th']), q(ck['any']), ck['min']))
                else: out.append('        - {th: %s, re: %s, min: %d}' % (q(ck['th']), q(ck['re']), ck['min']))
            out.append('      phrases: ' + q(spec['phrases']))
            continue
        out.append(x); i += 1
    lines[start:end] = out
    txt = '\n'.join(lines)
    d2 = yaml.safe_load(txt)   # ต้องยังอ่านได้
    L2 = next(s for s in d2['sessions'] if s.get('type') == 'lab')['lab']
    good = L2['model_good'].lower().replace('’', "'")
    for ph in L2['phrases']:
        if ph.lower().replace('’', "'") not in good: sys.exit(f'{c} w{w}: วลี "{ph}" ไม่มีในตัวอย่างระดับดี')
    open(path, 'w', encoding='utf-8').write(txt)
    return speak, W


def edit_syllabus(c, converted):
    p = os.path.join(ROOT, 'course', 'cefr', c, '_syllabus.yaml')
    lines = open(p, encoding='utf-8').read().split('\n'); wk = 0
    for i, x in enumerate(lines):
        m = re.match(r'- week: (\d+)', x)
        if m: wk = int(m.group(1))
        if x == '  lab_mode: speak': lines[i] = '  lab_mode: write'
        if x.startswith('  lab_task_th: ') and wk in converted:
            lines[i] = '  lab_task_th: ' + speak_to_write(x[len('  lab_task_th: '):], converted[wk]).strip()
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def main():
    labs = parse()
    if len(labs) != 60: sys.exit(f'checks.txt มี {len(labs)} ห้อง ต้องมี 60')
    for c in ['a2', 'b1', 'b2', 'c1', 'c2']:
        conv = {}
        for w in range(1, 13):
            spec = labs.get((c, w))
            if not spec or len(spec['checks']) < 2 or len(spec['phrases']) < 3: sys.exit(f'{c} w{w}: กติกาไม่ครบ (≥2 ข้อตรวจ ≥3 วลี)')
            sp, W = edit_week(os.path.join(ROOT, 'course', 'cefr', c, f'w{w:02d}.yaml'), c, w, spec)
            if sp: conv[w] = W
        edit_syllabus(c, conv)
        print(c, 'แปลงห้องฝึกพูดเป็นเขียน', len(conv), 'ห้อง')


if __name__ == '__main__':
    main()
