#!/usr/bin/env python3
"""ข้อแก้ประโยค/รวมประโยค (รอบพัฒนาการเรียน 3 · 25 ธ.ค. 2569) จากรูปแบบย่อ → bank/cefr/<คอร์ส>/fix.yaml + ใส่รหัสข้อลงขั้นฝึกของวันที่ 5
รัน: python3 tools/fix_src/compact_to_yaml.py [คอร์ส ...] [--status approved]   (รันซ้ำได้ ผลเหมือนเดิม)
รหัสข้อ cefr-<คอร์ส>-wNN-061..064 (043–060 เป็นข้อสำรองชุดย่อย) · F ข้อแรก topic = d1 · F ข้อสอง = d3 · J = sentence-combining"""
import json, os, re, sys
import yaml
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
q = lambda s: json.dumps(s, ensure_ascii=False)
args = [a for a in sys.argv[1:] if not a.startswith('--')]
status = 'approved' if '--status' in sys.argv and sys.argv[sys.argv.index('--status') + 1] == 'approved' else 'draft'
courses = [a for a in args if a in ('a2', 'b1', 'b2', 'c1', 'c2')] or ['a2', 'b1', 'b2', 'c1', 'c2']


def parse(path):
    weeks, cur, it = {}, None, None
    for n, line in enumerate(open(path, encoding='utf-8'), 1):
        line = line.rstrip('\n')
        if not line.strip() or line.startswith('#'): continue
        tag, rest = line[0], line[2:].strip()
        if tag == '@': cur = weeks.setdefault(int(line[1:]), []); continue
        if tag == 'F': it = {'mode': 'fix', 'wrong': rest}; cur.append(it)
        elif tag == 'J':
            use, parts = [x.strip() for x in rest.split(' | ', 1)]
            it = {'mode': 'join', 'use': use, 'parts': [p.strip() for p in parts.split(' / ')]}; cur.append(it)
        elif tag == '=': a = [x.strip() for x in rest.split(' | ')]; it['answer'], it['accept'] = a[0], a[1:]
        elif tag == '~': it['th'] = rest
        elif tag == '!': it['why'] = rest
        elif tag == '?': it['stem'] = rest
        else: sys.exit(f'{path}:{n} ไม่รู้จัก {tag}')
    return weeks


for c in courses:
    weeks = parse(os.path.join(ROOT, 'tools', 'fix_src', f'{c}.txt'))
    syl = {w['week']: w for w in yaml.safe_load(open(os.path.join(ROOT, 'course', 'cefr', c, '_syllabus.yaml'), encoding='utf-8'))['weeks']}
    out = [f'# คอร์ส {c} · ข้อแก้ประโยค (mode fix) และรวมประโยค (mode join) สัปดาห์ละ 4 ข้อ · สร้างจาก tools/fix_src/{c}.txt ห้ามแก้ไฟล์นี้ตรง']
    for w in range(1, 13):
        its = weeks.get(w, [])
        if len(its) != 4 or [x['mode'] for x in its] != ['fix', 'fix', 'join', 'join']: sys.exit(f'{c} w{w}: ต้องมี F 2 ข้อแล้ว J 2 ข้อ')
        ids = []
        for i, x in enumerate(its):
            iid = f'cefr-{c}-w{w:02d}-{61 + i:03d}'; ids.append(iid)
            topic = syl[w]['d1']['topic'] if i == 0 else syl[w]['d3']['topic'] if i == 1 else 'sentence-combining'
            out.append(f'- id: {iid}\n  kind: fix\n  mode: {x["mode"]}\n  skill: {"gm" if x["mode"] == "fix" else "wr"}\n  topic: {topic}\n  level: 2')
            if x.get('stem'): out.append(f'  stem: {q(x["stem"])}')
            if x['mode'] == 'fix': out.append(f'  wrong: {q(x["wrong"])}')
            else: out.append(f'  use: {q(x["use"])}\n  parts: {q(x["parts"])}')
            out.append(f'  answer: {q(x["answer"])}')
            if x['accept']: out.append(f'  accept: {q(x["accept"])}')
            out.append(f'  th: {q(x["th"])}\n  why: {q(x["why"])}\n  status: {status}')
        # ใส่ลงขั้นฝึกหลังห้องฝึกเขียน (วันที่ 5)
        cp = os.path.join(ROOT, 'course', 'cefr', c, f'w{w:02d}.yaml')
        lines = open(cp, encoding='utf-8').read().split('\n')
        st = next(i for i, x in enumerate(lines) if x == '    type: lab')
        k = next(i for i in range(st, len(lines)) if lines[i].startswith('    practice: '))
        old = [x for x in yaml.safe_load(lines[k][len('    practice: '):]) if not re.search(r'-06[1-4]$', x)]
        lines[k] = '    practice: ' + '[' + ', '.join(old + ids) + ']'
        open(cp, 'w', encoding='utf-8').write('\n'.join(lines))
    open(os.path.join(ROOT, 'bank', 'cefr', c, 'fix.yaml'), 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    print(c, '48 ข้อ', status)
