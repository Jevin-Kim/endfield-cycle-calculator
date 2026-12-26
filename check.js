/* 자동 점검: 점검.html을 열면 실행된다. (index.html?check 와 같다)
 * 실제 화면의 버튼과 입력칸을 조작한 뒤 결과를 정답과 비교한다.
 * 저장된 프리셋과 기록 노트(localStorage)는 건드리지 않는다.
 *
 * 점검 추가 방법: 아래에 test('설명', () => { 조작; same(실제값, 정답); }); 을 넣는다.
 */
(() => {
  const el = id => document.getElementById(id);
  const text = id => el(id).textContent;
  const click = id => el(id).click();
  const input = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event('input')); };
  const choose = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event('change')); };
  const check = (id, on) => { if (el(id).checked !== on) click(id); };
  const pressPreset = name => document.querySelector(`[data-preset="${name}"]`).click();

  const GEAR = ['top', 'glove', 'part1', 'part2'];
  const ALL = ['weapon', ...GEAR];
  const gearTypes = () => GEAR.map(id => el(id + 'Type').value).join(' ');
  const termNames = () => [...document.querySelectorAll('.term-label')].map(e => e.textContent).join(' ');
  const removeTerm = name => document.querySelector(`.term-del[data-name="${name}"]`).click();
  const termButton = (mode, dir, name) => el(mode + 'Terms').querySelector(`[data-term-${dir}="${name}"]`);
  const noteCell = i => el('noteBody').rows[0].cells[i].textContent;
  const firstRow = id => [...el(id).rows[0].cells].map(c => c.textContent).join(' | ');

  // 매 점검 전에 화면을 처음 상태로 되돌린다
  function reset() {
    for (const id of ALL) { el(id + 'Type').value = 'none'; el(id + 'Level').value = '0'; }
    for (const id of ['other1', 'other2', 'other3', 'bInput', 'reqInput']) el(id).value = 0;
    choose('opPresetSelect', '기본');
    while (+text('y1Val') > 0) click('y1Down');
    while (+text('y2Val') > 0) click('y2Down');
    check('weapon2Include', false);
    check('weapon3Include', false);
    if (el('noteBody').querySelector('.note-del')) click('clearNotesBtn');
    recalc();
    recalcMode3();
  }

  function same(actual, expected) {
    if (actual !== expected) throw new Error(`정답 "${expected}" / 실제 "${actual}"`);
  }

  const tests = [];
  const test = (name, run) => tests.push({ name, run });

  // ===== 데이터시트 =====
  test('데이터: 같은 부위와 단조에서 단일 효율이 세트보다 높다', () => {
    const wrong = [];
    for (const d of Object.values(EQUIP_DATA)) {
      d.single.forEach((v, lv) => { if (!(v > d.set[lv])) wrong.push(`${d.name} ${lv}단조`); });
    }
    same(wrong.join(', '), '');
  });

  // ===== 모드 1 =====
  test('모드 1: H=100, 장비 없음 → 15.3846회', () => {
    same(text('bResult'), '15.3846회');
  });
  test('모드 1: 기타 효율 7%, 연계 3회 → 9.7628회', () => {
    input('other1', 7);
    for (let i = 0; i < 3; i++) click('y1Up');
    same(text('bResult'), '9.7628회');
  });
  test('모드 1: 로시, 연계 1회, w 2회 → 10.7692회', () => {
    choose('opPresetSelect', '로시');
    while (+el('mode1Terms').querySelector('.val').textContent > 0) termButton('mode1', 'down', 'w').click();
    click('y1Up');
    termButton('mode1', 'up', 'w').click();
    termButton('mode1', 'up', 'w').click();
    same(text('bResult'), '10.7692회');
  });

  // 0단조 기준 [버튼, 상의 장갑 부품1 부품2, 총 효율]
  for (const [preset, types, total] of [
    ['none',        'none none none none',         '0.00%'],
    ['3set-top',    'none set set set',            '69.70%'],
    ['3set-glove',  'set none set set',            '61.50%'],
    ['3set-part1',  'set set none set',            '57.40%'],
    ['full-set',    'set set set set',             '82.00%'],
    ['full-single', 'single single single single', '85.70%'],
  ]) {
    test(`장비 버튼 ${preset}: 장비와 총 효율(${total})이 맞다`, () => {
      pressPreset(preset);
      same(gearTypes(), types);
      same(text('gPctView'), total);
    });
  }
  test('장비 버튼: 선택해 둔 무기는 바꾸지 않는다', () => {
    choose('weaponType', '대');
    choose('weaponLevel', '8');
    pressPreset('full-set');
    same(el('weaponType').value + el('weaponLevel').value, '대8');
    same(text('gPctView'), '128.00%');
  });
  test('단조 버튼: 장비 단조만 바꾸고 무기 레벨은 바꾸지 않는다', () => {
    choose('weaponType', '대');
    choose('weaponLevel', '8');
    pressPreset('lv3');
    same(GEAR.map(id => el(id + 'Level').value).join(' '), '3 3 3 3');
    same(el('weaponLevel').value, '8');
  });

  // ===== 기록 노트 =====
  test('기록 노트: 총 효율과 배틀스킬 횟수가 화면 결과와 같다', () => {
    choose('weaponType', '대');
    choose('weaponLevel', '8');
    input('other1', 7);
    click('y1Up');
    same(text('bResult'), '8.5168회');
    click('saveNoteBtn');
    same(noteCell(5), '53.00%');
    same(noteCell(6), '8.5168회');
  });
  test('기록 노트: 배틀 계수가 0이면 기록하지 않는다', () => {
    input('coefB', 0);
    click('saveNoteBtn');
    same(el('noteBody').querySelectorAll('.note-del').length, 0);
  });

  test('기록 노트: 저장한 기록을 다시 불러온다', () => {
    input('other1', 7);
    click('saveNoteBtn');
    notes = [];
    notes = loadNotes();
    renderNotes();
    same(noteCell(5), '7.00%');
  });
  test('기록 노트: 삭제한 기록은 다시 불러와도 없다', () => {
    click('saveNoteBtn');
    el('noteBody').querySelector('.note-del').click();
    same(loadNotes().length, 0);
  });
  test('기록 노트: 저장된 내용이 깨져 있으면 빈 목록으로 시작한다', () => {
    for (const broken of ['{깨짐', '{}', '[null]', '[{"name":"가"}]']) {
      localStorage.setItem(NOTE_KEY, broken);
      same(loadNotes().length, 0);
    }
    localStorage.removeItem(NOTE_KEY);
  });
  test('기록 노트: 이름에 < 기호가 있어도 그대로 보인다', () => {
    input('opName', '<b>로시</b>');
    click('saveNoteBtn');
    same(noteCell(1), '<b>로시</b>');
  });

  // ===== 추가 항 =====
  test('추가 항: 지운 자리를 다시 쓰고 4개까지 추가된다', () => {
    click('addTermBtn');
    click('addTermBtn');
    removeTerm('w');
    same(termNames(), 'x');
    for (let i = 0; i < 5; i++) click('addTermBtn');
    same(termNames().split(' ').sort().join(' '), 'w x y z');
  });
  test('추가 항: 지웠다가 다시 추가하면 횟수가 0부터 시작한다', () => {
    click('addTermBtn');
    termButton('mode1', 'up', 'w').click();
    termButton('mode2', 'up', 'w').click();
    removeTerm('w');
    click('addTermBtn');
    same(el('mode1Terms').querySelector('.val').textContent, '0');
    same(el('mode2Terms').querySelector('.val').textContent, '0');
  });

  // ===== 모드 2, 3 =====
  test('모드 2: 배틀 10회, 연계 0회 → 53.85% 이상', () => {
    input('bInput', 10);
    same(text('gResult'), '53.85% 이상');
  });
  test('모드 3: 궁충 50% → 3478개, 1위 조합이 맞다', () => {
    input('reqInput', 50);
    same(text('combo3Count'), '(3478개)');
    same(firstRow('combo3Body'), '없음 | 단일 3단조 | 없음 | 없음 | 단일 3단조 | 50.10% | +0.10');
  });
  test('모드 3: 무기를 포함하면 68707개', () => {
    input('reqInput', 50);
    check('weapon3Include', true);
    same(text('combo3Count'), '(68707개)');
  });

  // ===== 실행과 결과 표시 =====
  let pageError = '';
  window.addEventListener('error', e => { pageError = pageError || e.message; });
  const lines = [];
  let failed = 0;
  for (const t of tests) {
    pageError = '';
    let problem = '';
    try {
      reset();
      t.run();
    } catch (e) { problem = e.message; }
    if (pageError) problem = `화면 오류: ${pageError}` + (problem ? ` / ${problem}` : '');
    if (problem) failed++;
    lines.push(problem ? `[실패] ${t.name}\n       ${problem}` : `[통과] ${t.name}`);
  }
  try { reset(); } catch { /* 위 점검에서 이미 실패로 표시됨 */ }

  const summary = failed
    ? `점검 실패: ${tests.length}개 중 ${failed}개가 틀렸습니다`
    : `점검 통과: ${tests.length}개 모두 정상입니다`;
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = '<h2></h2><pre id="checkResult" style="white-space:pre-wrap; font-size:0.85rem"></pre><a href="index.html" style="color:var(--accent)">계산기로 돌아가기</a>';
  card.querySelector('h2').textContent = summary;
  card.querySelector('h2').style.color = failed ? '#ff7b72' : '#7ee787';
  card.querySelector('pre').textContent = lines.join('\n');
  document.querySelector('.container').prepend(card);
  document.title = summary;
  scrollTo(0, 0);
})();
