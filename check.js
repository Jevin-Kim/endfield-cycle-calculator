/* 자동 점검: 점검.html을 열면 실행된다. (index.html?check 와 같다)
 * 실제 화면의 버튼과 입력칸을 조작한 뒤 결과를 정답과 비교한다.
 * 저장된 프리셋, 기록 노트, 팀(localStorage)은 건드리지 않는다.
 *
 * 점검 추가 방법: 아래에 test('설명', () => { 조작; same(실제값, 정답); }); 을 넣는다.
 */
(() => {
  const el = id => document.getElementById(id);
  const text = id => el(id).textContent;
  const click = id => el(id).click();
  const input = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event('input')); };
  const choose = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event('change')); };
  const pressPreset = name => document.querySelector(`[data-preset="${name}"]`).click();

  const SLOT_IDS = ['top', 'glove', 'part1', 'part2'];
  const ALL = ['weapon', ...SLOT_IDS];
  const gearTypes = () => SLOT_IDS.map(id => el(id + 'Type').value).join(' ');
  const termNames = () => [...document.querySelectorAll('.term-label')].map(e => e.textContent).join(' ');
  const removeTerm = name => document.querySelector(`.term-del[data-name="${name}"]`).click();
  const termButton = (mode, dir, name) => el(mode + 'Terms').querySelector(`[data-term-${dir}="${name}"]`);
  const noteCell = i => el('noteBody').rows[0].cells[i].textContent;
  // 모드 0: 칸 번호는 0부터, 기술은 battle / combo / ult
  const pick = (slot, name) => {
    const e = el('teamSlots').querySelector(`select[data-slot="${slot}"]`);
    e.value = name;
    e.dispatchEvent(new Event('change'));
  };
  const skillButton = (slot, skill) => el('skillButtons').querySelector(`[data-slot="${slot}"][data-skill="${skill}"]`);
  const use = (slot, ...skills) => skills.forEach(skill => skillButton(slot, skill).click());
  const steps = () => [...document.querySelectorAll('#cycleList .step-name')].map(e => e.textContent).join(' > ');
  const stepButton = (i, action) => el('cycleList').children[i].querySelector(`[data-action="${action}"]`);
  const need = slot => el('teamResult').querySelector(`[data-slot="${slot}"] .big`).textContent;

  // 매 점검 전에 화면을 처음 상태로 되돌린다
  function reset() {
    for (const id of ALL) { el(id + 'Type').value = 'none'; el(id + 'Level').value = '0'; }
    for (const id of ['other1']) el(id).value = 0;
    choose('opPresetSelect', '기본');
    while (+text('y1Val') > 0) click('y1Down');
    if (el('noteBody').querySelector('.note-del')) click('clearNotesBtn');
    for (let i = 0; i < 4; i++) pick(i, '');
    localStorage.removeItem(OP_PRESET_KEY); // 점검 전용 저장 공간
    updateOpPresetList();
    recalc();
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

  test('데이터: 데이터 파일에 잘못된 내용이 없다', () => {
    same(OPERATOR_FILES.map(n => operatorProblems(n, OPERATORS[n]).join(', ')).join(''), '');
  });
  test('데이터: 빠진 값, 숫자가 아닌 값, 항목 이름 오타를 알려준다', () => {
    const first = 계산 => operatorProblems('가', { 계산 }).join();
    const effect = { 이름: '나', 발동: '배틀스킬', 궁극기회복: 10 };
    same(operatorProblems('가', undefined).join(), '파일을 읽지 못했습니다. 최근에 고친 곳의 쉼표(,), 따옴표(\'), 괄호와 첫 줄의 이름을 확인하세요');
    same(operatorProblems('가', {}).join(), '계산 항목이 빠졌습니다');
    same(first({}), '궁극기게이지 값이 빠졌습니다');
    same(first({ 궁극기게이지: '100' }), '궁극기게이지 값은 따옴표 없는 0 이상의 숫자여야 합니다');
    same(first({ 궁극기게이지: 100, 연계회복량: 20 }), '연계회복량은(는) 없는 항목입니다');
    same(first({ 궁극기게이지: 100, 특수효과: [effect] }), '');
    same(first({ 궁극기게이지: 100, 특수효과: [{ ...effect, 발동: '배틀' }] }),
      "특수효과의 발동은 '배틀스킬', '연계스킬', '기타' 중 하나여야 합니다");
    same(first({ 궁극기게이지: 100, 특수효과: [{ ...effect, 잠재1: { 회복: 1 } }] }), '회복은(는) 없는 항목입니다');
    same(first({ 궁극기게이지: 100, 특수효과: [{ 이름: '나', 발동: '배틀스킬' }] }),
      '특수효과에는 스킬게이지반환, 스킬게이지추가소모, 궁극기회복 중 하나가 있어야 합니다');
  });
  test('데이터: 팀궁충과 직군에 잘못 적은 이름을 알려준다', () => {
    const team = 직군 => operatorProblems('가', { 계산: { 궁극기게이지: 100, 팀궁충: { 이름: '나', 직군, 궁극기충전효율: 7 } } }).length;
    same(team(['가드']), 0);
    same(team(['가트']), 1);
    same(operatorProblems('가', { 정보: { 속성: '물리', 직군: '가트' }, 계산: { 궁극기게이지: 100 } }).length, 1);
  });
  test('데이터: 최대에는 숫자나 제한없음만 적을 수 있다', () => {
    const limit = 최대 => operatorProblems('가', { 계산: { 궁극기게이지: 100, 특수효과: [{ 이름: '나', 발동: '배틀스킬', 최대, 궁극기회복: 4 }] } }).length;
    same(limit('제한없음'), 0);
    same(limit(3), 0);
    same(limit('무제한'), 1);
  });
  test('데이터: 팀효과에 잘못 적은 속성을 알려준다', () => {
    const team = 속성 => operatorProblems('가', { 계산: { 궁극기게이지: 100, 팀효과: [{ 이름: '나', 속성, 스킬게이지반환: 10 }] } }).join();
    same(team(['전기']), '');
    same(team(['전지']), '팀효과의 속성은 물리, 열기, 냉기, 전기, 자연 중에서 [ ] 안에 적어야 합니다');
  });
  test('데이터: 스킬 수치는 값 하나이거나 레벨 1~12의 값 12개여야 한다', () => {
    const op = v => ({ 계산: { 궁극기게이지: 100 }, 배틀스킬: { 이름: '나', 설명: ['다'], 수치: { 배율: v } } });
    same(operatorProblems('가', op('10%')).join(), '');
    same(operatorProblems('가', op(Array(12).fill('10%'))).join(), '');
    same(operatorProblems('가', op(Array(11).fill('10%'))).join(), '배틀스킬의 "배율" 수치는 값 하나 또는 레벨 1~12의 값 12개여야 합니다');
  });

  // ===== 모드 0 =====
  test('모드 0: 배틀 6회, 로시 연계 1회(2회 발동), 추가 회복 2회 → 39.24%', () => {
    pick(0, '로시');
    use(0, 'battle', 'battle', 'combo', 'battle', 'battle', 'battle', 'battle');
    stepButton(0, 'w').click();
    stepButton(1, 'w').click();
    stepButton(2, 'x').click();
    same(need(0), '39.24%');
  });
  test('모드 0: 궁극기 뒤의 회복은 세지 않는다 → 66.67%', () => {
    pick(0, '로시');
    use(0, 'battle', 'battle', 'combo', 'battle', 'battle', 'ult', 'battle', 'battle');
    stepButton(0, 'w').click();
    stepButton(1, 'w').click();
    stepButton(2, 'x').click();
    same(need(0), '66.67%');
  });
  test('모드 0: 배틀은 팀 전체를, 연계와 추가 회복은 본인만 채운다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(0, 'battle', 'combo');
    stepButton(0, 'w').click();
    stepButton(1, 'x').click();
    use(1, 'battle', 'battle', 'combo');
    same(need(0), '122.22%'); // 110 / (19.5 + 20 + 10)
    same(need(1), '238.98%'); // 100 / (19.5 + 10)
  });
  test('모드 0: 다른 오퍼레이터의 궁극기는 내 회복을 끊지 않는다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(1, 'combo', 'ult');
    use(0, 'combo', 'combo');
    same(need(0), '450.00%'); // 110 / 20
    same(need(1), '900.00%'); // 100 / 10
  });
  test('모드 0: 회복이 없으면 계산 불가, 충분하면 0%', () => {
    pick(0, '로시');
    same(need(0), '계산 불가');
    use(0, ...Array(12).fill('combo'));
    same(need(0), '0.00%');
  });
  test('모드 0: 로시의 연계스킬은 발동할 때마다 10씩, 두 번까지 회복한다', () => {
    pick(0, '로시');
    use(0, 'combo');
    same(need(0), '1000.00%'); // 110 / 10
    stepButton(0, 'x').click();
    same(need(0), '450.00%'); // 110 / 20
    same(stepButton(0, 'w'), null); // 울프팀의 진주는 배틀스킬에서만 발동한다
  });
  test('모드 0: 돌파 감소 10%를 적용한다', () => {
    pick(0, '기본');
    use(0, 'combo', 'combo', 'combo', 'combo', 'combo');
    const e = el('teamSlots').querySelector('input[data-slot="0"]');
    e.value = 10;
    e.dispatchEvent(new Event('input'));
    same(need(0), '80.00%');
  });
  test('모드 0: 스킬게이지 소모량에 비례해 회복한다', () => {
    const op = { h: 100, coefY: 10, terms: [] };
    const [r] = calcTeam([{ name: '가', reduce: 0 }], [{ name: '가', skill: 'battle', terms: [] }],
      { '가': { ...op, battleCost: 200 } });
    same(r.battle, 13);
  });
  // 탕탕: 게이지 90, 와류 1개마다 스킬게이지 20 반환 (잠재 1단계부터 25), 잠재 4단계는 게이지 -15%
  const potential = (slot, level) => {
    const e = el('teamSlots').querySelector(`[data-potential="${slot}"]`);
    e.value = level;
    e.dispatchEvent(new Event('change'));
  };
  test('모드 0: 반환된 스킬게이지만큼 팀 전원의 배틀 회복이 줄어든다', () => {
    pick(0, '탕탕');
    pick(1, '기본');
    use(0, 'battle', 'battle', 'combo');
    same(need(1), '669.23%'); // 100 / 13
    stepButton(0, 'w1').click();
    same(need(1), '754.70%'); // 100 / (5.2 + 6.5)
    stepButton(0, 'w2').click();
    same(need(1), '861.54%'); // 100 / (3.9 + 6.5)
    same(need(0), '341.18%'); // 90 / (3.9 + 6.5 + 10)
    stepButton(0, 'w0').click();
    same(need(1), '669.23%');
  });
  test('모드 0: 잠재 단계가 반환량과 게이지를 바꾼다', () => {
    pick(0, '탕탕');
    pick(1, '기본');
    use(0, 'battle', 'battle', 'combo');
    stepButton(0, 'w2').click();
    potential(0, 1);
    same(need(0), '355.70%'); // 90 / (3.25 + 6.5 + 10)
    same(need(1), '925.64%'); // 100 / 9.75
    potential(0, 3);
    same(need(0), '355.70%');
    potential(0, 4);
    same(need(0), '287.34%'); // 76.5 / 19.75
  });
  test('모드 0: 로시는 잠재 1단계부터 추가 회복과 함께 스킬게이지 10을 반환한다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(0), '566.67%'); // 110 / (6.5 + 10)
    same(need(1), '1438.46%'); // 100 / 6.5
    potential(0, 1);
    same(need(0), '594.01%'); // 110 / (5.85 + 10)
    same(need(1), '1609.40%'); // 100 / 5.85
    potential(0, 4);
    same(need(0), '489.91%'); // 93.5 / 15.85
  });
  // 기본(게이지 100)의 필요 궁충으로 배틀스킬의 팀 회복량을 확인한다
  const withBase = (name, level = 0) => {
    pick(0, name);
    pick(1, '기본');
    if (level) potential(0, level);
  };
  test('모드 0: 결은 구속된 적을 맞히면 스킬게이지를 반환한다', () => {
    withBase('결(지혜)');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(1), '2097.80%'); // 100 / 4.55
    potential(0, 1);
    same(need(1), '2464.10%'); // 100 / 3.9
  });
  test('모드 0: 관리자의 반환은 잠재 1단계부터 고를 수 있다', () => {
    withBase('관리자');
    use(0, 'battle');
    same(stepButton(0, 'w'), null);
    potential(0, 1);
    stepButton(0, 'w').click();
    same(need(1), '2976.92%'); // 100 / 3.25
  });
  test('모드 0: 사의 "붓을 들리라"는 스킬게이지를 15 더 쓴다', () => {
    withBase('사');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(1), '1237.79%'); // 100 / 7.475
  });
  test('모드 0: 결(의지)는 배틀스킬에 반환이 없다', () => {
    withBase('결(의지)', 1);
    use(0, 'battle');
    same(stepButton(0, 'w'), null);
    same(need(1), '1438.46%'); // 100 / 6.5
    potential(0, 4);
    same(need(0), '1207.69%'); // 85 / 6.5
  });
  test('모드 0: 결(지혜)와 결(의지)는 한 팀에 함께 넣을 수 없다', () => {
    const names = slot => [...el('teamSlots').querySelector(`select[data-slot="${slot}"]`).options].map(o => o.value);
    pick(0, '결(지혜)');
    same(names(0).includes('결(의지)'), true); // 같은 칸에서는 바꿀 수 있다
    same(names(1).includes('결(의지)'), false);
    localStorage.setItem(TEAM_KEY, JSON.stringify({ team: [{ name: '결(지혜)' }, { name: '결(의지)' }], cycle: [] }));
    loadTeam();
    same(team.map(m => m.name).join(), '결(지혜),,,');
  });
  test('모드 0: 미미노의 배틀스킬은 한 번에 실제로 50을 쓴다', () => {
    withBase('미미노');
    use(0, 'battle', 'battle');
    same(need(1), '1438.46%'); // 100 / 6.5
    potential(0, 4);
    same(need(0), '1700.00%'); // 117 / 6.5
  });
  test('모드 0: 스노우샤인은 항상 30을 반환하고 반격하면 궁극기 게이지를 얻는다', () => {
    withBase('스노우샤인');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(0), '449.83%'); // 80 / (4.55 + 10)
    potential(0, 5);
    same(need(0), '475.54%'); // 80 / (3.9 + 10)
  });
  test('모드 0: 아비웨나는 연계 회복이 없고 썬더랜스가 맞은 만큼 회복한다', () => {
    withBase('아비웨나');
    use(0, 'combo');
    same(need(0), '계산 불가');
    stepButton(0, 'x3').click();
    same(need(0), '733.33%'); // 100 / 12
    potential(0, 1);
    same(need(0), '455.56%'); // 100 / 18
  });
  test('모드 0: 아비웨나의 회수 적중은 개수 제한 없이 올리고 내린다', () => {
    withBase('아비웨나');
    use(0, 'battle');
    same(stepButton(0, 'w-').disabled, true);
    for (let i = 0; i < 12; i++) stepButton(0, 'w+').click();
    same(need(0), '83.49%'); // 100 / (6.5 + 48)
    stepButton(0, 'w-').click();
    same(need(0), '98.02%'); // 100 / (6.5 + 44)
    loadTeam(); // 저장한 개수를 그대로 불러온다
    same(need(0), '98.02%');
  });
  // 아래 세 가지는 나무위키 해설의 계산 예와 같은 답이 나와야 한다
  test('모드 0: 안탈의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('안탈', 2);
    use(0, 'battle', 'battle', 'battle', 'battle', 'battle', 'battle', 'combo');
    same(need(0), '83.67%'); // 문서: 6 배틀 1 연계 183.7%
    use(0, 'combo');
    same(need(0), '52.54%'); // 문서: 6 배틀 2 연계 152.6%
  });
  test('모드 0: 에스텔라의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('에스텔라');
    same(skillButton(0, 'event-x'), null); // 동결 회복은 잠재 5단계부터
    potential(0, 5);
    use(0, 'battle', 'battle', 'battle', 'combo', 'event-x');
    same(steps().endsWith('에스텔라 동결 부여'), true);
    same(need(0), '82.61%'); // 문서: 182.7
    stepButton(0, 'w').click();
    same(need(0), '87.92%'); // 문서: 188
    loadTeam(); // 저장한 뒤에도 남는다
    same(need(0), '87.92%');
    potential(0, 4); // 효과가 없는 단계로 내리면 단계도 사라진다
    same(steps().includes('동결 부여'), false);
  });
  test('모드 0: 질베르타의 재능만큼 가드, 캐스터, 서포터의 필요 궁충이 줄어든다', () => {
    pick(0, '질베르타');
    pick(1, '여풍');
    pick(2, '아크라이트');
    use(0, 'battle', 'battle', 'battle', 'battle', 'combo');
    same(need(0), '143.00%'); // 문서: 90 / 36 = 250%, 그중 7%는 재능
    same(need(1), '239.15%'); // 90 / 26 - 1 - 7%
    same(need(2), '246.15%'); // 뱅가드는 그대로
    potential(0, 3);
    same(need(1), '234.15%');
    same(text('teamResult').includes('전달자의 노래 +12%'), true);
    pick(3, '진천우');
    same(need(3), '157.23%'); // 가드: 70 / 26 - 1 - 12%
  });
  test('모드 0: 알레쉬는 직접 동결시키면 더 많이 회복한다', () => {
    withBase('알레쉬', 4);
    use(0, 'battle', 'battle', 'battle', 'combo');
    stepButton(0, 'w').click();
    same(need(0), '104.82%'); // 85 / (19.5 + 10 + 12)
    use(0, 'event-x');
    same(need(0), '86.81%'); // 4 더
  });
  test('모드 0: 울프가드는 아츠 이상을 소모하면 스킬게이지를 반환한다', () => {
    withBase('울프가드');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(1), '1609.40%'); // 100 / 5.85
    potential(0, 2);
    same(need(1), '1823.08%'); // 100 / 5.2
  });
  // 아래 다섯 가지도 나무위키 해설의 계산 예다
  const count = (i, name, n) => { for (let k = 0; k < n; k++) stepButton(i, name + '+').click(); };
  test('모드 0: 라스트 라이트는 자신의 스킬로만 회복한다', () => {
    withBase('라스트 라이트');
    use(1, 'battle');
    same(need(0), '계산 불가'); // 팀원의 배틀스킬로는 차지 않는다
    use(0, 'battle', 'battle', 'battle', 'battle', 'combo', 'combo');
    for (const i of [1, 2, 3, 4]) stepButton(i, 'w').click();
    for (const i of [5, 6]) stepButton(i, 'x3').click();
    same(need(0), '2.56%'); // 문서: 배틀 4번, 3스택 연계 2번이면 아주 조금 모자란다. 240 / 234
    potential(0, 5);
    same(need(1), '327.35%'); // 100 / (6.5 + 4 × 4.225)
  });
  test('모드 0: 플루라이트의 필요 궁충이 문서의 라스트 라이트 조합과 같다', () => {
    pick(0, '플루라이트');
    pick(1, '라스트 라이트');
    pick(2, '자이히');
    potential(0, 4);
    use(1, 'battle', 'battle', 'battle', 'battle');
    use(2, 'battle', 'battle');
    use(0, 'combo');
    same(need(0), '118.45%'); // 문서: 219%
  });
  test('모드 0: 레바테인의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('레바테인');
    use(0, 'battle', 'combo');
    stepButton(0, 'w').click();
    use(1, 'battle', 'battle');
    same(need(0), '107.61%'); // 문서: 207.7%
    potential(0, 1);
    same(need(1), '449.45%'); // 100 / (13 + 5.2). 강화 배틀스킬이 20을 반환
    stepButton(1, 'x2').click(); // 3명 이상 명중
    same(need(0), '95.82%'); // 300 / (100 + 35 + 18.2)
  });
  test('모드 0: 미브의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('미브');
    use(0, 'battle', 'battle', 'battle', 'battle', 'combo', 'combo');
    use(1, 'battle', 'battle', 'battle', 'battle', 'battle');
    same(need(0), '22.14%'); // 문서: 2연계 7배스 122.2%. 미브의 배틀스킬 한 단계는 50
  });
  test('모드 0: 이본의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('이본');
    use(0, 'battle', 'battle', 'combo', 'combo');
    use(1, 'battle', 'battle');
    stepButton(0, 'w2').click();
    stepButton(1, 'w1').click();
    same(need(0), '25.00%'); // 문서: 2부착+1부착, 2연계, 아군 2회 = 176pt, 125%
    potential(0, 1);
    same(need(0), '6.80%'); // 연계스킬마다 15 더. 220 / 206
  });
  test('모드 0: 장방이의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('장방이');
    use(0, 'battle', 'battle', 'battle');
    for (const i of [0, 1, 2]) count(i, 'w', 9);
    same(stepButton(0, 'w+').disabled, true); // 청뢰검은 9자루까지
    same(need(0), '32.23%'); // 문서: 9자루 3연사 181.5pt, 132.3%
    for (let k = 0; k < 6; k++) stepButton(0, 'w-').click();
    for (let k = 0; k < 3; k++) stepButton(1, 'w-').click();
    stepButton(2, 'w-').click();
    use(1, 'battle', 'battle', 'battle');
    use(0, 'combo', 'combo');
    stepButton(6, 'y1').click();
    stepButton(7, 'y1').click();
    same(need(0), '32.60%'); // 문서: 3-6-8 빌드 132.6%
  });
  test('모드 0: 티프로스는 소모한 자연 부착마다 회복한다', () => {
    withBase('티프로스');
    use(0, 'battle');
    for (let i = 0; i < 5; i++) stepButton(0, 'w+').click();
    same(need(0), '200.75%'); // 200 / (6.5 + 60)
    use(0, 'combo');
    for (let i = 0; i < 5; i++) stepButton(1, 'x+').click();
    same(need(0), '46.52%'); // 200 / (6.5 + 60 + 10 + 60)
    potential(0, 4);
    same(need(0), '24.54%'); // 170 / 136.5
  });
  test('모드 0: 푸치나는 첫 방어에 성공하면 반환과 회복을 모두 얻는다', () => {
    withBase('푸치나');
    use(0, 'battle');
    same(need(1), '1823.08%'); // 100 / 5.2
    stepButton(0, 'w').click();
    same(need(0), '619.42%'); // 100 / (3.9 + 10)
    same(need(1), '2464.10%'); // 100 / 3.9
  });
  test('모드 0: 카치르는 항상 30을 반환하고 잠재 5단계에서 10을 더 반환한다', () => {
    withBase('카치르');
    use(0, 'battle');
    same(need(1), '2097.80%'); // 100 / 4.55
    potential(0, 5);
    stepButton(0, 'w').click();
    same(need(1), '2464.10%'); // 100 / 3.9
  });
  test('모드 0: 포그라니치니크는 잠재 1단계부터 여럿을 맞히면 15를 반환한다', () => {
    withBase('포그라니치니크', 1);
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(1), '1709.95%'); // 100 / 5.525
  });
  test('모드 0: 케르의 연계스킬은 5를 회복한다', () => {
    withBase('케르');
    use(0, 'combo');
    same(need(0), '2900.00%'); // 150 / 5
  });
  test('모드 0: 아크라이트의 연계스킬은 5를 회복한다', () => {
    withBase('아크라이트');
    use(0, 'combo');
    same(need(0), '1700.00%'); // 90 / 5
  });
  test('모드 0: 리노는 스킬게이지 25를 쓰고, 연계스킬로 20을 회복한다', () => {
    withBase('리노');
    use(0, 'battle', 'combo');
    same(need(1), '6053.85%'); // 100 / 1.625
    same(need(0), '639.88%'); // 160 / 21.625
  });
  test('모드 0: 리노의 재능은 전기와 자연 속성 팀원의 배틀스킬에만 적용된다', () => {
    withBase('명하');
    pick(2, '로시');
    use(0, 'battle');
    same(stepButton(0, '팀:리노'), null);
    pick(3, '리노');
    stepButton(0, '팀:리노').click();
    same(need(1), '1609.40%'); // 100 / 5.85
    use(2, 'battle');
    same(stepButton(1, '팀:리노'), null);
    pick(3, ''); // 리노를 빼면 효과도 사라진다
    same(need(1), '669.23%');
  });
  test('모드 0: 확인이 필요한 값이 있으면 알려준다', () => {
    pick(0, '탕탕');
    same(text('skillButtons').includes('확인 필요:'), false);
    const preset = BUILTIN_PRESETS['탕탕'];
    try {
      preset.unsure = ['점검용 문장'];
      renderTeam();
      same(text('skillButtons').includes('확인 필요: 점검용 문장'), true);
    } finally {
      preset.unsure = [];
    }
    // 데이터 파일에 적은 확인필요가 화면에 쓰는 값으로 옮겨진다
    for (const [name, { 계산 }] of Object.entries(OPERATORS)) same(BUILTIN_PRESETS[name].unsure.join(), (계산.확인필요 ?? []).join());
  });
  test('오퍼레이터 정보: 결(지혜)의 연계 쿨타임이 모두 채워져 있다', () => {
    same(OPERATORS['결(지혜)'].연계스킬.수치.쿨타임.join(), '20초,20초,20초,20초,20초,14초,14초,14초,13초,13초,13초,12초');
    same(JSON.stringify(OPERATORS).includes('"-초"'), false);
  });
  test('오퍼레이터 정보: 관리자와 리노의 빠진 내용이 채워져 있다', () => {
    const admin = JSON.stringify(OPERATORS['관리자']);
    same(/(^|[ "])(을|를|이|과|와) |주고 합니다|포인트 합니다/.test(admin), false); // 앞말이 빠진 조사
    same(admin.split('오리지늄 결정').length - 1 >= 9, true);
    same(OPERATORS['리노'].궁극기.수치['클라이맥스 불균형치'], '20');
  });
  test('모드 0: 잠재 단계와 소모한 와류 수를 다시 불러온다', () => {
    pick(0, '탕탕');
    potential(0, 4);
    use(0, 'battle');
    stepButton(0, 'w2').click();
    const before = need(0);
    loadTeam();
    same(need(0), before);
    same(el('teamSlots').querySelector('[data-potential="0"]').value, '4');
    same(stepButton(0, 'w2').getAttribute('aria-pressed'), 'true');
  });
  test('모드 0: 저장값의 와류 수가 최대를 넘으면 최대로 줄인다', () => {
    localStorage.setItem(TEAM_KEY, JSON.stringify({ team: [{ name: '탕탕', reduce: 0, potential: 99 }],
      cycle: [{ name: '탕탕', skill: 'battle', terms: ['w', 'w', 'w', 'w'] }] }));
    loadTeam();
    same(cycle[0].terms.length, 2);
    same(team[0].potential, 5);
  });
  test('모드 0: 궁극기는 오퍼레이터마다 한 번만 넣을 수 있다', () => {
    pick(0, '로시');
    use(0, 'ult', 'ult');
    same(steps(), '로시 궁극기');
    same(skillButton(0, 'ult').disabled, true);
  });
  test('모드 0: 기술 순서를 바꾸고 삭제한다', () => {
    pick(0, '로시');
    use(0, 'battle', 'combo', 'ult');
    stepButton(2, 'up').click();
    same(steps(), '로시 배틀스킬 > 로시 궁극기 > 로시 연계스킬');
    stepButton(0, 'down').click();
    same(steps(), '로시 궁극기 > 로시 배틀스킬 > 로시 연계스킬');
    stepButton(1, 'remove').click();
    same(steps(), '로시 궁극기 > 로시 연계스킬');
  });
  test('모드 0: 팀에서 빼면 그 오퍼레이터의 기술만 사라진다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(0, 'battle');
    use(1, 'combo');
    pick(0, '');
    same(steps(), '기본 연계스킬');
  });
  test('모드 0: 같은 오퍼레이터를 두 칸에 넣을 수 없다', () => {
    pick(0, '로시');
    same([...el('teamSlots').querySelector('select[data-slot="1"]').options].some(o => o.value === '로시'), false);
  });
  test('모드 0: 팀과 사이클을 다시 불러온다', () => {
    pick(0, '로시');
    use(0, 'battle', 'ult');
    stepButton(0, 'w').click();
    const saved = JSON.stringify([team, cycle]);
    loadTeam();
    same(JSON.stringify([team, cycle]), saved);
    same(cycle[0].terms.join(), 'w');
  });
  test('모드 0: 저장된 내용이 깨졌거나 없는 오퍼레이터면 버린다', () => {
    for (const broken of ['{깨짐', 'null', '{"team":[null],"cycle":[null]}',
      '{"team":[{"name":"없는사람","reduce":0}],"cycle":[{"name":"없는사람","skill":"battle","terms":[]}]}']) {
      localStorage.setItem(TEAM_KEY, broken);
      loadTeam();
      same(team.filter(m => m.name).length + cycle.length, 0);
    }
  });

  // ===== 커스텀 오퍼레이터 =====
  const saveCustom = (name, h) => {
    input('opName', name);
    input('hInput', h);
    click('saveOpBtn');
  };
  const teamNames = () => [...el('teamSlots').querySelector('select[data-slot="0"]').options].map(o => o.value);
  test('커스텀: 저장하면 팀에 넣어 계산할 수 있다', () => {
    input('coefY', 25);
    saveCustom('점검용', 50);
    same(text('opMessage'), '"점검용"을(를) 저장했습니다.');
    pick(0, '점검용');
    use(0, 'combo');
    same(need(0), '100.00%'); // 50 / 25
  });
  test('커스텀: 고쳐서 저장하면 팀 계산에 바로 반영된다', () => {
    saveCustom('점검용', 20);
    pick(0, '점검용');
    use(0, 'combo');
    same(need(0), '100.00%');
    saveCustom('점검용', 30);
    same(need(0), '200.00%');
  });
  test('커스텀: 삭제하면 팀과 목록에서 빠진다', () => {
    saveCustom('점검용', 50);
    pick(0, '점검용');
    use(0, 'combo');
    click('deleteOpBtn');
    same(teamNames().includes('점검용'), false);
    same(steps(), '');
  });
  test('커스텀: 이름이 없거나 기본 제공 오퍼레이터면 저장하지 않는다', () => {
    saveCustom('', 50);
    same(text('opMessage'), '오퍼레이터 이름을 입력하세요.');
    saveCustom('로시', 50);
    same(text('opMessage'), '"로시"은(는) 기본 제공 오퍼레이터라 바꿀 수 없습니다. 다른 이름으로 저장하세요.');
    same(getOpPresets()['로시'].h, 110);
  });
  test('커스텀: 입력 칸이 모드 0과 모드 5에서 모두 보인다', () => {
    click('tab5');
    same(el('mode5').contains(el('commonCard')), true);
    click('tab0');
    same(el('mode0').contains(el('commonCard')), true);
  });

  test('커스텀: 같은 이름의 기본 제공 오퍼레이터가 생기면 기본 제공 값을 쓴다', () => {
    localStorage.setItem(OP_PRESET_KEY, JSON.stringify({ '탕탕': { h: 1, hReduce: 0, coefB: 6.5, coefY: 10, terms: [] } }));
    same(getOpPresets()['탕탕'].h, 90);
  });
  test('커스텀: 스킬게이지 반환이 있으면 여기서는 계산하지 않는다고 알려준다', () => {
    choose('opPresetSelect', '탕탕');
    same(text('opMessage'), '탕탕의 스킬게이지 소모량과 반환은 모드 0에서만 계산합니다.');
    same(document.querySelectorAll('#customTerms .term-row').length, 0);
    choose('opPresetSelect', '로시'); // 잠재 1단계부터 반환한다
    same(text('opMessage'), '로시의 스킬게이지 소모량과 반환은 모드 0에서만 계산합니다.');
    same(document.querySelectorAll('#customTerms .term-row').length, 2);
    choose('opPresetSelect', '기본');
    same(text('opMessage'), '');
  });

  // ===== 오퍼레이터 정보 =====
  const infoValue = label => [...document.querySelectorAll('#opInfo .stat')]
    .find(e => e.children[0].textContent === label).children[1].textContent;
  test('오퍼레이터 정보: 고른 스킬 레벨의 수치를 보여준다', () => {
    click('tabOps');
    choose('opInfoSelect', '탕탕');
    choose('opInfoLevel', '1');
    same(infoValue('사격 피해 배율'), '80%');
    choose('opInfoLevel', '12');
    same(infoValue('사격 피해 배율'), '180%');
    same(infoValue('와류마다 스킬 게이지 반환'), '20');
  });
  const documented = () => [...el('opInfoSelect').options].map(o => o.value);
  test('오퍼레이터 정보: 스킬 4개, 재능, 잠재능력 5단계가 모두 나온다', () => {
    same(documented().join(), '결(의지),결(지혜),관리자,로시,리노,명하,미미노,사,스노우샤인,아델리아,아비웨나,아케쿠리,아크라이트,안탈,알레쉬,에스텔라,엠버,여풍,울프가드,자이히,진천우,질베르타,카뮤,카치르,케르,티프로스,판,펠리카,포그라니치니크,푸치나,플루라이트,라스트 라이트,레바테인,미브,이본,장방이,탕탕');
    for (const name of documented()) {
      choose('opInfoSelect', name);
      const shown = text('opInfo');
      const { 일반공격, 배틀스킬, 연계스킬, 궁극기, 재능, 잠재능력 } = OPERATORS[name];
      same(잠재능력.length, 5);
      const all = [일반공격, 배틀스킬, 연계스킬, 궁극기, ...재능, ...(잠재능력 ?? [])];
      same(all.filter(x => ![x.이름, ...(x.설명 ?? Object.values(x.단계).flat())].every(t => shown.includes(t))).map(x => x.이름).join(), '');
    }
  });
  test('오퍼레이터 정보: 계산에 쓰는 값이 원문 수치와 같다', () => {
    for (const name of documented()) {
      const { 계산, 배틀스킬, 궁극기 } = OPERATORS[name];
      same(궁극기.표기[0].split(': ')[1], String(계산.궁극기게이지));
      const always = { 미미노: 50, 스노우샤인: 30, 카치르: 30, 푸치나: 20, '라스트 라이트': 30 }[name] ?? 0; // 쓸 때마다 항상 반환되는 양
      // 미브는 단계마다 실제로 쓰는 양이 50이다 (1단계는 100을 쓰고 50을 돌려받는다)
      if (name === '미브') same(배틀스킬.표기[0], '스킬 게이지 소모: 100(1단계), 50(2, 3단계)');
      else same(배틀스킬.표기[0], `스킬 게이지 소모: ${(계산.배틀소모 ?? DEFAULTS.배틀소모) + always}`);
      const combo = OPERATORS[name].연계스킬.수치['획득하는 궁극기 에너지'];
      if (combo) same(String(계산.연계회복 ?? DEFAULTS.연계회복), combo);
    }
    const { 계산, 배틀스킬 } = OPERATORS['탕탕'];
    same(배틀스킬.수치['와류마다 스킬 게이지 반환'], String(계산.특수효과[0].스킬게이지반환));
  });

  // ===== 모드 1: 장비 추천 =====
  // 계산 점검용 가짜 장비 (data/gear.js를 고쳐도 결과가 바뀌지 않게)
  const testSets = { '가': { 효과: [] }, '나': { 궁충: 10, 효과: [] } };
  const testGear = {
    '가 옷': { 세트: '가', 부위: '방어구', 레벨: 70, 옵션: [] },
    '가 효율옷': { 세트: '가', 부위: '방어구', 레벨: 70, 궁충: [10, 11, 12, 13], 옵션: [] },
    '가 장갑': { 세트: '가', 부위: '장갑', 레벨: 70, 옵션: [] },
    '가 효율부품': { 세트: '가', 부위: '부품', 레벨: 70, 궁충: [20, 22, 24, 26], 옵션: [] },
    '나 옷': { 세트: '나', 부위: '방어구', 레벨: 60, 옵션: [] },
    '나 장갑': { 세트: '나', 부위: '장갑', 레벨: 60, 옵션: [] },
    '나 부품': { 세트: '나', 부위: '부품', 레벨: 60, 옵션: [] },
    '단일 부품 A': { 부위: '부품', 레벨: 70, 궁충: [21, 23, 25, 27], 옵션: [] },
    '단일 부품 B': { 부위: '부품', 레벨: 70, 궁충: [21, 23, 25, 27], 옵션: [] },
  };
  const recommend = o => recommendGear({ set: '', extra: 0, maxForge: 3, ...o }, testGear, testSets);
  const describe = c => c.slots.map(x => x.value ? `${x.names.join('/')} ${x.level}` : x.inSet ? '세트' : '자유').join(', ');

  test('장비 데이터: 데이터 파일에 잘못된 내용이 없다', () => {
    same(gearProblems(GEAR, SETS).join(', '), '');
  });
  test('장비 데이터: 잘못 적은 내용을 알려준다', () => {
    const ok = { 부위: '장갑', 레벨: 70, 옵션: [] };
    const first = g => gearProblems({ '가': g }, {}).join();
    same(first(ok), '');
    same(first({ ...ok, 부위: '신발' }), "가: 부위는 '방어구', '장갑', '부품' 중 하나여야 합니다");
    same(first({ ...ok, 세트: '없음' }), '가: 세트 목록에 "없음"이(가) 없습니다');
    same(first({ ...ok, 궁충: [1, 2, 3] }), '가: 궁충은 0~3단조의 숫자 4개여야 합니다');
    same(first({ ...ok, 옵션: undefined }), '가: 옵션은 [ ] 안에 따옴표로 감싼 글자로 적어야 합니다');
    same(first({ ...ok, 궁충효율: 3 }), '가: 궁충효율은(는) 없는 항목입니다');
  });
  test('장비 데이터: Lv.70 장비의 궁충이 기존 수치표와 같다', () => {
    const key = { 방어구: 'top', 장갑: 'glove', 부품: 'part' };
    same(Object.entries(GEAR).filter(([, g]) => g.레벨 === 70 && g.궁충 &&
      String(g.궁충) !== String(EQUIP_DATA[key[g.부위]][g.세트 ? 'set' : 'single'])).map(([n]) => n).join(), '');
  });
  test('장비 추천: 효율 장비가 적고 초과분이 적은 조합이 먼저 나온다', () => {
    const [c] = recommend({ req: 26, set: '가' }).list;
    same(c.slots.filter(x => x.value).length, 1);
    same(c.total, 26);
  });
  test('장비 추천: 고른 세트가 항상 3개 이상이고 필요 궁충을 채운다', () => {
    const { list } = recommend({ req: 50, set: '가' });
    same(list.length > 0, true);
    same(list.every(c => c.slots.filter(x => x.inSet).length >= 3 && c.total >= 50), true);
  });
  test('장비 추천: 세트효과의 궁충을 더한다', () => {
    const [c] = recommend({ req: 10, set: '나' }).list;
    same(c.total, 10);
    same(c.slots.filter(x => x.value).length, 0);
  });
  test('장비 추천: 채울 수 없으면 최대 궁충을 알려준다', () => {
    const r1 = recommend({ req: 40, set: '나' });
    same(r1.list.length, 0);
    same(r1.max, 37); // 세트효과 10 + 단일 부품 3단조 27
    same(recommend({ req: 40, set: '나', maxForge: 0 }).max, 31);
    same(recommend({ req: 40, set: '나', extra: 3 }).list.length > 0, true);
  });
  test('장비 추천: 같은 장비 구성은 단조가 가장 적은 것만 나온다', () => {
    const list = recommend({ req: 33, set: '나' }).list.filter(c => describe(c).includes('단일 부품'));
    same(list.map(describe).join(' | '), '세트, 세트, 단일 부품 A/단일 부품 B 1, 세트');
  });
  test('장비 추천: 세트를 고르지 않으면 모든 장비에서 찾는다', () => {
    const { list, max } = recommend({ req: 27, set: '' });
    same(max, 67); // 13 + 27 + 27
    same(describe(list[0]), '자유, 자유, 단일 부품 A/단일 부품 B 3, 자유');
  });
  test('장비 추천 화면: 모드 0의 필요 궁충을 가져온다', () => {
    pick(0, '로시');
    use(0, 'battle', 'battle', 'combo', 'battle', 'battle', 'battle', 'battle');
    stepButton(0, 'w').click();
    stepButton(1, 'w').click();
    stepButton(2, 'x').click();
    click('tabGear');
    el('gearTargets').querySelector('[data-target="로시"]').click();
    same(text('gearReq'), '39.24%');
  });
  test('장비 추천 화면: 다른 팀원의 스킬게이지 반환도 반영한다', () => {
    pick(0, '탕탕');
    pick(1, '기본');
    potential(0, 1);
    use(0, 'battle');
    stepButton(0, 'w2').click();
    click('tabGear');
    el('gearTargets').querySelector('[data-target="기본"]').click();
    same(text('gearReq'), '2976.92%'); // 100 / 3.25
  });
  test('장비 추천 화면: 처음 열면 팀의 첫 오퍼레이터가 선택된다', () => {
    gearTarget = null;
    pick(1, '로시');
    click('tabGear');
    same(el('gearTargets').querySelector('[aria-pressed="true"]').textContent, '로시');
  });
  test('장비 추천 화면: 오퍼레이터마다 세트를 따로 기억한다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(0, 'combo');
    click('tabGear');
    const target = name => el('gearTargets').querySelector(`[data-target="${name}"]`).click();
    target('로시');
    choose('gearSet', '청파');
    target('기본');
    choose('gearSet', '관문');
    target('로시');
    same(el('gearSet').value, '청파');
  });
  test('장비 추천 화면: 궁충을 직접 입력하고 무기를 더한다', () => {
    click('tabGear');
    el('gearTargets').querySelector('[data-target=""]').click();
    input('gearReqInput', 56);
    choose('gearSet', '통합 실전 훈련');
    choose('gearWeaponType', '대');
    choose('gearWeaponLevel', '8');
    same(el('gearList').children.length, 3); // 무기 46 + 세트효과 10 = 56. 자유 칸은 방어구, 장갑, 부품 중 하나
    same(el('gearList').querySelector('.big').textContent, '56.00%');
  });
  test('장비 목록: 세트, 부위, 옵션으로 거른다', () => {
    choose('listSet', '청파');
    choose('listPart', '장갑');
    choose('listOption', '궁극기 충전 효율');
    same([...document.querySelectorAll('#gearCards .slot-name')].map(e => e.textContent).join(), '청파 보호 장갑');
  });

  // ===== 모드 5 (임시) =====
  test('모드 5: H=100, 장비 없음 → 15.3846회', () => {
    same(text('bResult'), '15.3846회');
  });
  test('모드 5: 기타 효율 7%, 연계 3회 → 9.7628회', () => {
    input('other1', 7);
    for (let i = 0; i < 3; i++) click('y1Up');
    same(text('bResult'), '9.7628회');
  });
  test('모드 5: 로시, 연계 1회(2회 발동), w 2회 → 10.7692회', () => {
    choose('opPresetSelect', '로시');
    while (+el('mode5Terms').querySelector('.val').textContent > 0) termButton('mode5', 'down', 'w').click();
    click('y1Up');
    termButton('mode5', 'up', 'x').click();
    termButton('mode5', 'up', 'w').click();
    termButton('mode5', 'up', 'w').click();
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
    same(SLOT_IDS.map(id => el(id + 'Level').value).join(' '), '3 3 3 3');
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
    termButton('mode5', 'up', 'w').click();
    removeTerm('w');
    click('addTermBtn');
    same(el('mode5Terms').querySelector('.val').textContent, '0');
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
