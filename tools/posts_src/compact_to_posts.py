#!/usr/bin/env python3
"""แปลงต้นทางโพสต์แบบย่อ → marketing/posts/<ปี>-w<สัปดาห์>.yaml (รูปแบบเดียวกับ _example.yaml)

  python3 tools/posts_src/compact_to_posts.py tools/posts_src/2026-w51.txt [--status approved]

รูปแบบต้นทาง (บรรทัดว่างคั่นได้):
  # ...                           หัวไฟล์ (คัดลอกเป็นคอมเมนต์ใน YAML)
  @ <ชนิด> <คอร์ส> <topic> | <head>     เริ่มโพสต์ใหม่ (รหัส mk-<ชนิด>-NNNN เลขต่อจากโพสต์ที่มีอยู่)
  stem: / word: / pos: / th: / ex: / exth: / wrong: / right: / note: / cap:    ฟิลด์ของโพสต์ (cap ใช้ \\n ขึ้นบรรทัดใหม่ · ต้องมี {link})
  L <อังกฤษ> | <ไทย>              บรรทัดของ class/tip
  = <ข้อถูก> | <เหตุผล>  และ  - <ตัวลวง> | <เหตุผล>   ตัวเลือกของ stem หลัก (ก่อน Q แรก)
  Q <โจทย์>                      ข้อในชุดสั้นบนเว็บ ตามด้วย = และ - แบบเดียวกัน
"""
import os, re, sys, glob, yaml
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KEY = {'stem': 'stem', 'word': 'word', 'pos': 'pos', 'th': 'th', 'ex': 'example', 'exth': 'example_th', 'wrong': 'wrong', 'right': 'right', 'note': 'note', 'cap': 'caption'}

def next_ids():
    n = {}
    for f in glob.glob(os.path.join(ROOT, 'marketing', 'posts', '*.yaml')):
        for m in re.finditer(r'mk-(\w+)-(\d{4})', open(f, encoding='utf-8').read()):
            n[m.group(1)] = max(n.get(m.group(1), 0), int(m.group(2)))
    return n

def parse(path):
    head, posts, cur, target = [], [], None, None
    for raw in open(path, encoding='utf-8'):
        s = raw.rstrip('\n')
        if not s.strip(): continue
        if s.startswith('#') and cur is None: head.append(s); continue
        if s.startswith('@ '):
            a, h = s[2:].split('|', 1)
            t, c, topic = a.split()
            cur = {'type': t, 'course': c, 'topic': topic, 'head': h.strip(), 'f': {}, 'choices': [], 'lines': [], 'more': []}
            posts.append(cur); target = cur['choices']; continue
        if s.startswith('Q '):
            q = {'stem': s[2:].strip(), 'choices': []}; cur['more'].append(q); target = q['choices']; continue
        if s[:2] in ('= ', '- '):
            t, why = s[2:].split(' | ', 1)
            (target.insert(0, (t.strip(), why.strip())) if s[0] == '=' else target.append((t.strip(), why.strip()))); continue
        if s.startswith('L '):
            en, th = s[2:].split(' | ', 1); cur['lines'].append({'en': en.strip(), 'th': th.strip()}); continue
        k, v = s.split(':', 1)
        if k.strip() not in KEY: raise SystemExit(f'ไม่รู้จักบรรทัด: {s}')
        cur['f'][KEY[k.strip()]] = v.strip().replace('\\n', '\n')
    return head, posts

def q(s):   # ครอบเครื่องหมายคำพูดเสมอ กัน YAML อ่าน yes/on/จุลภาคผิด
    return '"' + str(s).replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n') + '"'

def emit(head, posts, status):
    n = next_ids(); out = [*head, '']
    for p in posts:
        n[p['type']] = n.get(p['type'], 0) + 1
        out += [f"- id: mk-{p['type']}-{n[p['type']]:04d}", f"  type: {p['type']}", f"  course: {p['course']}", f"  topic: {p['topic']}", f"  status: {status}", f"  head: {q(p['head'])}"]
        for k in ('stem', 'word', 'pos', 'th', 'example', 'example_th', 'wrong', 'right', 'note'):
            if k in p['f']: out.append(f"  {k}: {q(p['f'][k])}")
        if p['choices']:
            out.append('  choices:'); out += [f"    - {{t: {q(t)}, why: {q(w)}}}" for t, w in p['choices']]
        if p['lines']:
            out.append('  lines:'); out += [f"    - {{en: {q(l['en'])}, th: {q(l['th'])}}}" for l in p['lines']]
        out.append(f"  caption: {q(p['f'].get('caption', ''))}")
        if p['more']:
            out.append('  more:')
            for m in p['more']:
                out.append(f"    - stem: {q(m['stem'])}"); out.append('      choices:')
                out += [f"        - {{t: {q(t)}, why: {q(w)}}}" for t, w in m['choices']]
        out.append('')
    return '\n'.join(out)

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    status = 'approved' if '--status' in sys.argv and sys.argv[sys.argv.index('--status') + 1] == 'approved' else 'draft'
    for src in args:
        if src == 'approved': continue
        head, posts = parse(src)
        dst = os.path.join(ROOT, 'marketing', 'posts', os.path.basename(src).replace('.txt', '.yaml'))
        if os.path.exists(dst): raise SystemExit(f'มีไฟล์อยู่แล้ว: {dst} (ลบก่อนถ้าจะสร้างใหม่)')
        yaml.safe_load(text := emit(head, posts, status))
        open(dst, 'w', encoding='utf-8').write(text)
        print(dst, len(posts), 'โพสต์')
