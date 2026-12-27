"""나무위키 오퍼레이터 문서(PDF)에서 스킬, 재능, 잠재능력을 뽑아 JS 초안을 출력한다.

사용법: python3 tools/extract_operator.py 문서.pdf [줄이음]
  줄이음: 줄바꿈으로 끊긴 곳마다 한 글자씩. s = 띄어 쓴다, j = 붙인다, n = 다른 문단이다.
          처음에는 빼고 실행하면 끊긴 곳의 목록이 나온다. PDF만으로는 알 수 없어 사람이 정한다.
'정보'와 '계산' 부분은 원문을 보고 직접 적는다. (pdfplumber 필요)
"""
import json, logging, re, sys
import pdfplumber

logging.disable(logging.CRITICAL)
joins = sys.argv[2] if len(sys.argv) > 2 else None
breaks = []


BROKEN = -1  # 깨진 그림의 파일 이름에 쓰는 왼쪽 위치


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
            breaks.append(f'{out[-1][-22:]} / {text[:16]}')
            how = joins[n] if joins and n < len(joins) else 's'
            if how == 'n':
                out.append(text)
            else:
                out[-1] += (' ' if how == 's' else '') + text
        else:
            out.append(text)
    return out


def level_rows(page, table, header, before):
    """표의 레벨별 값을 읽는다. 합쳐진 칸은 위의 값을 이어받는다."""
    rows = table.rows[1:] if header else table.rows
    # 쪽 끝에서 잘려 생긴 빈 줄은 뺀다
    rows = [r for r in rows if inside(page.chars, r.bbox)]
    if not rows:
        return []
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


skills, talents, potentials, skipped = {}, [], [], []
SKILLS = {'일반 공격': '일반공격', '배틀 스킬': '배틀스킬', '연계 스킬': '연계스킬', '궁극기': '궁극기'}
KINDS = ('능력치 상승', '오퍼레이터 재능')


def stop(message):
    sys.exit(f'{page.page_number}쪽 {section}: {message}')


# 나무위키 PDF는 글의 왼쪽 위치(x)가 종류마다 같다:
# 28 제목과 해설, 37 스킬 설명, 39 잠재능력 번호, 45 재능 설명, 69 재능 단계, 90 재능 이름, 112 스킬 이름, 115 소모와 쿨타임
with pdfplumber.open(sys.argv[1]) as pdf:
    section, skill, head, talent, stage, done = '', None, None, None, None, False
    for page in pdf.pages:
        levels = []
        for t in page.find_tables():
            first = [l[2] for l in lines_of(inside(page.chars, t.rows[0].cells[0]))] if t.rows[0].cells[0] else []
            next_page = t.bbox[1] < 40 and head and skill and len(t.rows[0].cells) == len(head)
            if first == ['레벨'] or (next_page and (first and first[0].isdigit() or not skill['값'])):
                levels.append(t)
            elif t.bbox[0] < 32 and len(t.rows) == 2 and t.bbox[3] - t.bbox[1] < 75:  # 레벨과 무관한 수치표
                levels.append(t)
        items = [(t.bbox[1], 0, t) for t in levels]
        outside = [c for c in page.chars if not any(inside([c], t.bbox) for t in levels)]
        red = [c for c in outside if tuple(c['non_stroking_color'] or ()) == (1, 0, 0)]  # 깨진 그림의 파일 이름
        items += [(page.height - y, BROKEN, text) for y, _, text in lines_of(red)]
        items += [(page.height - y, x, text) for y, x, text in lines_of([c for c in outside if c not in red])]
        for _, x, it in sorted(items, key=lambda i: i[0]):
            if not isinstance(it, str):  # 레벨별 수치표
                if not section.startswith('3.2.') or skill is None:
                    continue
                cell_text = lambda c: ' '.join(l[2] for l in lines_of(inside(page.chars, c))) if c else ''
                first = cell_text(it.rows[0].cells[0])
                if first == '' and not skill['값'] and head:  # 제목 줄이 쪽 경계에서 나뉘었다
                    head = [' '.join(filter(None, [h, cell_text(c)])) for h, c in zip(head, it.rows[0].cells)]
                    skill['머리'] = head
                    skill['값'] += level_rows(page, it, True, None)
                    continue
                if first != '레벨' and not first.isdigit():
                    skill['고정'] = {cell_text(a): cell_text(b) for a, b in zip(it.rows[0].cells, it.rows[1].cells)}
                    continue
                header = [l[2] for l in lines_of(inside(page.chars, it.rows[0].cells[0]))] == ['레벨']
                if header:
                    head = [' '.join(l[2] for l in lines_of(inside(page.chars, c))) for c in it.rows[0].cells]
                    skill['값'], skill['머리'] = [], head
                rows = level_rows(page, it, header, skill['값'][-1] if skill['값'] else None)
                skill['값'] += [r for r in rows if r[0]]
                continue
            if 0 < x < 32 and re.match(r'\d+\.', it):
                section, skill, head, talent, stage, done = it, None, None, None, None, False
                continue
            if not re.match(r'3\.2\.\d|3\.3\.[12]|3\.4\.1', section) or it == '재능 배열':
                continue
            if 0 < x < 32 or re.fullmatch(r'\[\d+\]', it):  # 해설, 각주
                skipped.append(it)
            elif x == BROKEN:
                skipped.append('그림: ' + it)
            elif section.startswith('3.2.'):
                broken = re.fullmatch(r'=+ (.+?) =+', it)  # 문서 편집 실수로 "==== 일반 공격 ====" / "공격"처럼 나온 제목
                if broken:
                    it = broken[1]
                elif skill and skill['이름'] is None and it == '공격':
                    continue
                if 111 < x < 114 and it in SKILLS and skill is None:
                    skill = skills[SKILLS[it]] = {'이름': None, '표기': [], '설명': [], '값': []}
                elif skill is None:
                    skipped.append('탭: ' + it)
                elif 111 < x < 114 and skill['이름'] is None:
                    skill['이름'] = it
                elif 114 < x < 117 and not skill['설명']:
                    skill['표기'] += re.split(r' (?=쿨타임)', it)
                elif 35 < x < 70 and not skill['값']:
                    skill['설명'].append(it)
                elif 35 < x < 70 and skill['값']:  # 표 아래의 목록으로 된 해설
                    skipped.append(it)
                else:
                    stop(f'정체를 모르는 글 (x={x:.0f}) {it}')
            elif section.startswith('3.3.'):
                if 35 < x < 37:  # 목록으로 된 해설
                    skipped.append(it)
                    continue
                if 88 < x < 93 and it in KINDS:
                    talent, stage = {'이름': None, '종류': it, '단계': {}}, None
                elif talent and talent['이름'] is None:
                    talent['이름'] = it
                    same = [t for t in talents if (t['종류'], t['이름']) == (talent['종류'], it)]
                    if same:
                        talent = same[0]
                    else:
                        talents.append(talent)
                elif talent and re.match(r'\d차 정예화', it):
                    stage = it
                    talent['단계'][stage] = []
                elif talent and stage and 43 < x < 70:
                    talent['단계'][stage].append(it)
                else:
                    stop(f'정체를 모르는 글 (x={x:.0f}) {it}')
            elif re.match(r'0\d:', it) or done:  # 표 아래의 해설
                done = True
                skipped.append(it)
            elif re.match(r'0\d ', it):
                potentials.append({'이름': it[3:], '설명': []})
            elif potentials and 35 < x < 60:
                potentials[-1]['설명'].append(it)
            else:
                stop(f'정체를 모르는 글 (x={x:.0f}) {it}')
for name, skill in skills.items():
    values = skill.pop('값')
    names = skill.pop('머리')
    for i in reversed(range(len(names))):  # 종이 밖으로 잘린 칸
        if all(v[i] is None for v in values):
            skipped.append(f'잘린 칸: {name} {names.pop(i)}')
            for v in values:
                del v[i]
    if [v[0] for v in values] != [str(i + 1) for i in range(12)] or any(x is None for v in values for x in v):
        sys.exit(f'{name}: 수치표가 이상합니다 {values}')
    names = [f'{h} ({names[i - 1]})' if names.count(h) > 1 else h for i, h in enumerate(names)]  # 이름이 같은 칸 구분
    skill['설명'] = paragraphs(skill['설명'])
    if not skill['표기']:
        del skill['표기']
    skill['수치'] = {h: vs[0] if len(set(vs)) == 1 else vs for h, *vs in zip(names, *values) if h != '레벨'} | skill.pop('고정', {})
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
print('--- 넣지 않은 글 중 게이지와 관련된 것', file=sys.stderr)
for l in skipped:
    if re.search('탭:|잘린 칸:|게이지|에너지|충전|반환', l):
        print('  ' + l, file=sys.stderr)
