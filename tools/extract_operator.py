"""나무위키 오퍼레이터 문서(PDF)에서 스킬, 재능, 잠재능력을 뽑아 JS 초안을 출력한다.

사용법: python3 tools/extract_operator.py 문서.pdf [줄이음]
  줄이음: 줄바꿈으로 끊긴 곳마다 한 글자씩. s = 띄어 쓴다, j = 붙인다.
          처음에는 빼고 실행하면 끊긴 곳의 목록이 나온다. PDF만으로는 알 수 없어 사람이 정한다.
'정보'와 '계산' 부분은 원문을 보고 직접 적는다. (pdfplumber 필요)
"""
import json, logging, re, sys
import pdfplumber

logging.disable(logging.CRITICAL)
joins = sys.argv[2] if len(sys.argv) > 2 else None
breaks = []


def lines_of(chars):
    """글자를 기준선으로 묶어 [(높이, 왼쪽, 글)]로 만든다."""
    rows = []
    for c in sorted(chars, key=lambda c: -c['matrix'][5]):
        if rows and abs(rows[-1][0] - c['matrix'][5]) < 2.5:
            rows[-1][1].append(c)
        else:
            rows.append((c['matrix'][5], [c]))
    out = []
    for y, cs in rows:
        cs.sort(key=lambda c: c['x0'])
        s = ''
        for i, c in enumerate(cs):
            if i and c['x0'] - cs[i - 1]['x1'] > 1.5:
                s += ' '
            s += c['text']
        out.append((y, cs[0]['x0'], re.sub(r'\s+', ' ', s).strip()))
    return [l for l in out if l[2]]


def inside(chars, box):
    x0, top, x1, bottom = box
    return [c for c in chars if x0 <= (c['x0'] + c['x1']) / 2 <= x1 and top <= (c['top'] + c['bottom']) / 2 <= bottom]


def paragraphs(lines):
    """문장이 끝나지 않은 줄은 다음 줄과 잇는다."""
    out = []
    for text in lines:
        if out and not re.search(r'[.:!?]$', out[-1]):
            n = len(breaks)
            breaks.append(f'{out[-1][-14:]} / {text[:14]}')
            glue = ' ' if joins is None or n >= len(joins) or joins[n] == 's' else ''
            out[-1] += glue + text
        else:
            out.append(text)
    return out


def level_rows(page, table, header, before):
    """표의 레벨별 값을 읽는다. 합쳐진 칸은 위의 값을 이어받는다."""
    rows = table.rows[1:] if header else table.rows
    cols = [c for c in table.rows[0].cells]
    body = inside(page.chars, (table.bbox[0], rows[0].bbox[1], table.bbox[2], table.bbox[3]))
    used, result = [], []
    for row in rows:
        values = []
        for i, cell in enumerate(row.cells):
            cs = inside(body, cell) if cell else []
            used += [id(c) for c in cs]
            text = ' '.join(l[2] for l in lines_of(cs))
            values.append(text or (result[-1][i] if result else before[i] if before else None))
        result.append(values)
    left = [c for c in body if id(c) not in used and c['text'].strip()]
    for i, col in enumerate(cols):  # 쪽 아래에서 잘려 테두리가 없는 칸
        if col is None:
            continue
        mine = [c for c in left if col[0] <= (c['x0'] + c['x1']) / 2 <= col[2]]
        if not mine:
            continue
        got = lines_of(mine)
        closed = max([r.cells[i][3] for r in table.rows if r.cells[i]])
        open_rows = [r for r, row in zip(result, rows) if row.bbox[1] >= closed - 1]
        if len(got) != 1 or not open_rows:
            sys.exit(f'{page.page_number}쪽 표에서 칸을 정할 수 없는 값: {got}')
        for r in open_rows:
            r[i] = got[0][2]
        left = [c for c in left if c not in mine]
    if left:
        sys.exit(f'{page.page_number}쪽 표에 넣지 못한 글자: {lines_of(left)}')
    return result


skills, talents, potentials = {}, [], []
SKILLS = {'일반 공격': '일반공격', '배틀 스킬': '배틀스킬', '연계 스킬': '연계스킬', '궁극기': '궁극기'}
with pdfplumber.open(sys.argv[1]) as pdf:
    skill = head = values = talent = None
    stage, section, notes = None, '', False

    def add_talent(line):
        global stage
        if re.match(r'\d차 정예화', line):
            stage = line
            talent['단계'][stage] = []
        elif talent is None or stage is None:
            sys.exit(f'{page.page_number}쪽: 주인을 모르는 재능 {line}')
        else:
            talent['단계'][stage].append(line)

    for page in pdf.pages:
        tables = page.find_tables()
        items = [(t.bbox[1], 'table', t) for t in tables]
        outside = [c for c in page.chars if not any(inside([c], t.bbox) for t in tables)]
        for y, x, text in lines_of(outside):
            items.append((page.height - y, 'line' if x < 32 and re.match(r'\d+\.', text) else 'text', text))
        for _, kind, it in sorted(items, key=lambda i: i[0]):
            if kind == 'line':
                section, skill, talent, notes = it, None, None, False
                continue
            if kind == 'text':  # 쪽이 넘어가며 테두리가 끊긴 글
                notes = notes or bool(re.match(r'0\d:', it))  # 잠재능력 표 아래의 해설은 넣지 않는다
                if re.match(r'3\.3\.[12]', section):
                    add_talent(it)
                elif re.match(r'3\.2\.\d|3\.4\.1', section) and not notes:
                    sys.exit(f'{page.page_number}쪽: 표 밖에 남은 글 {it}')
                continue
            cells = [[[l[2] for l in lines_of(inside(page.chars, c))] if c else None for c in r.cells] for r in it.rows]
            if re.match(r'3\.2\.\d', section):
                title = cells[0][1] if len(cells[0]) > 1 else None
                if title and title[0] in SKILLS and len(it.rows) == 2:
                    skill = skills[SKILLS[title[0]]] = {'이름': title[1]}
                    if title[2:]:
                        skill['표기'] = [x for l in title[2:] for x in re.split(r' (?=쿨타임)', l)]
                    skill['설명'] = paragraphs(cells[1][0])
                    values = None
                elif skill is not None and cells[0][0] == ['레벨']:
                    head = [' '.join(c) for c in cells[0]]
                    values = level_rows(page, it, True, None)
                elif skill is not None and values and len(cells[0]) == len(head):
                    values += level_rows(page, it, False, values[-1])
                if values:
                    if [v[0] for v in values] != [str(i + 1) for i in range(len(values))]:
                        sys.exit(f'{section}: 레벨 순서가 이상합니다')
                    skill['수치'] = {h: vs[0] if len(set(vs)) == 1 else vs
                                   for h, *vs in zip(head, *values) if h != '레벨'}
            elif re.match(r'3\.3\.[12]', section):
                flat = [l for r in cells for c in r if c for l in c]
                if it.bbox[0] <= 32 or not flat:  # 바깥 표에는 안쪽 표와 같은 글이 들어 있다
                    continue
                if re.match(r'(능력치 상승|오퍼레이터 재능)$', flat[0]):
                    talent = next((t for t in talents if [t['종류'], t['이름']] == flat[:2]), None)
                    if talent is None:
                        talent = {'이름': flat[1], '종류': flat[0], '단계': {}}
                        talents.append(talent)
                    stage = None
                    flat = flat[2:]
                for l in flat:
                    add_talent(l)
            elif section.startswith('3.4.1'):
                for r in cells:
                    if r[0] and re.fullmatch(r'0\d', r[0][0]):
                        potentials.append({'이름': r[1][0], '설명': []})
                    elif r[0] and potentials:
                        potentials[-1]['설명'] += r[0]
for part in [*talents, *skills.values(), *potentials]:
    if not all((part.get('단계') or {'': part.get('설명')}).values()):
        sys.exit(f"{part['이름']}: 내용이 비었습니다")
if set(skills) != set(SKILLS.values()) or len(potentials) != 5 or any(len(s.get('수치', {})) == 0 for s in skills.values()):
    sys.exit(f'빠진 항목이 있습니다: 스킬 {list(skills)}, 잠재능력 {len(potentials)}개')
for t in talents:
    t['단계'] = {k: paragraphs(v) for k, v in t['단계'].items()}
for p in potentials:
    p['설명'] = paragraphs(p['설명'])


def js(v, pad):
    q = lambda s: "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"
    key = lambda k: k if re.fullmatch(r'[가-힣]+', k) else q(k)
    if isinstance(v, str):
        return q(v)
    if isinstance(v, list):
        flat = '[' + ', '.join(js(x, '') for x in v) + ']'
        if all(isinstance(x, str) for x in v) and (len(flat) < 60 or len(v) == 12):
            return flat
        return '[\n' + ''.join(f'{pad}  {js(x, pad + "  ")},\n' for x in v) + pad + ']'
    return '{\n' + ''.join(f'{pad}  {key(k)}: {js(x, pad + "  ")},\n' for k, x in v.items()) + pad + '}'


for name, part in [*skills.items(), ('재능', talents), ('잠재능력', potentials)]:
    print(f'\n  {name}: {js(part, "  ")},')
if joins is None or len(joins) != len(breaks):
    print(f'\n끊긴 곳 {len(breaks)}개를 확인해 s/j를 순서대로 넣으세요.', file=sys.stderr)
for i, b in enumerate(breaks):
    print(i, joins[i] if joins and i < len(joins) else '?', b, file=sys.stderr)
