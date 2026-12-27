/* 자동 점검: 점검.html을 열면 실행된다. (index.html?check 와 같다)
 * 실제 화면의 버튼과 입력칸을 조작한 뒤 결과를 정답과 비교한다.
 * 저장된 오퍼레이터, 사이클, 팀(localStorage)은 건드리지 않는다.
 *
 * 점검 추가 방법: 아래에 test('설명', () => { 조작; same(실제값, 정답); }); 을 넣는다.
 */
(() => {
  const el = id => document.getElementById(id);
  const text = id => el(id).textContent;
  const click = id => el(id).click();
  const input = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event('input')); };
  const choose = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event('change')); };
  const termNames = () => [...document.querySelectorAll('.term-label')].map(e => e.textContent).join(' ');
  const removeTerm = name => document.querySelector(`.term-del[data-name="${name}"]`).click();
  // 칸 번호는 0부터, 기술은 battle / combo / ult
  const tile = name => el('sheet').querySelector(`.op[data-name="${name}"]`);
  const pick = (slot, name) => {
    if (team[slot].name === name) return;
    el('teamSlots').querySelector(`[data-pick="${slot}"]`).click();
    tile(name || team[slot].name).click(); // 고른 사람을 다시 누르면 빠진다
    if (el('sheet').open) el('sheet').close();
  };
  const skillButton = (slot, skill) => el('skillButtons').querySelector(`[data-slot="${slot}"][data-skill="${skill}"]`);
  const use = (slot, ...skills) => skills.forEach(skill => skillButton(slot, skill).click());
  const steps = () => [...document.querySelectorAll('#cycleList .step-name')].map(e => e.textContent).join(' > ');
  const stepButton = (i, action) => el('cycleList').children[i].querySelector(`[data-action="${action}"]`);
  const need = slot => el('teamResult').querySelector(`[data-slot="${slot}"] .big`).textContent;

  // 매 점검 전에 화면을 처음 상태로 되돌린다
  function reset() {
    click('tab0');
    click('mode1Btn');
    choose('opPresetSelect', '기본');
    for (let i = 0; i < 4; i++) pick(i, '');
    for (const key of [OP_PRESET_KEY, MY_GEAR_KEY, SAVED_KEY]) localStorage.removeItem(key); // 점검 전용 저장 공간
    if (el('peek').open) el('peek').close();
    if (el('sheet').open) el('sheet').close();
    pickForge = 0;
    gearQuery = query = only = '';
    listSet = '';
    for (const id of ['listPart', 'listOption']) choose(id, '');
    loadMyGear();
    loadSaved();
    input('saveName', '');
    updateOpPresetList();
    recalc();
  }

  function same(actual, expected) {
    if (actual !== expected) throw new Error(`정답 "${expected}" / 실제 "${actual}"`);
  }

  const tests = [];
  const test = (name, run) => tests.push({ name, run });

  // ===== 데이터시트 =====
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

  // ===== 팀 편성과 딜사이클 =====
  test('계산기: 배틀 6회, 로시 연계 1회(2회 발동), 추가 회복 2회 → 39.24%', () => {
    pick(0, '로시');
    use(0, 'battle', 'battle', 'combo', 'battle', 'battle', 'battle', 'battle');
    stepButton(0, 'w').click();
    stepButton(1, 'w').click();
    stepButton(2, 'x').click();
    same(need(0), '39.24%');
  });
  test('계산기: 궁극기 뒤의 회복은 세지 않는다 → 66.67%', () => {
    pick(0, '로시');
    use(0, 'battle', 'battle', 'combo', 'battle', 'battle', 'ult', 'battle', 'battle');
    stepButton(0, 'w').click();
    stepButton(1, 'w').click();
    stepButton(2, 'x').click();
    same(need(0), '66.67%');
  });
  test('계산기: 배틀은 팀 전체를, 연계와 추가 회복은 본인만 채운다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(0, 'battle', 'combo');
    stepButton(0, 'w').click();
    stepButton(1, 'x').click();
    use(1, 'battle', 'battle', 'combo');
    same(need(0), '122.22%'); // 110 / (19.5 + 20 + 10)
    same(need(1), '238.98%'); // 100 / (19.5 + 10)
  });
  test('계산기: 다른 오퍼레이터의 궁극기는 내 회복을 끊지 않는다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(1, 'combo', 'ult');
    use(0, 'combo', 'combo');
    same(need(0), '450.00%'); // 110 / 20
    same(need(1), '900.00%'); // 100 / 10
  });
  test('계산기: 회복이 없으면 계산 불가, 충분하면 0%', () => {
    pick(0, '로시');
    same(need(0), '계산 불가');
    use(0, ...Array(12).fill('combo'));
    same(need(0), '0.00%');
  });
  test('계산기: 로시의 연계스킬은 발동할 때마다 10씩, 두 번까지 회복한다', () => {
    pick(0, '로시');
    use(0, 'combo');
    same(need(0), '1000.00%'); // 110 / 10
    stepButton(0, 'x').click();
    same(need(0), '450.00%'); // 110 / 20
    same(stepButton(0, 'w'), null); // 울프팀의 진주는 배틀스킬에서만 발동한다
  });
  test('계산기: 돌파 감소 10%를 적용한다', () => {
    pick(0, '기본');
    use(0, 'combo', 'combo', 'combo', 'combo', 'combo');
    const e = el('teamSlots').querySelector('input[data-slot="0"]');
    e.value = 10;
    e.dispatchEvent(new Event('input'));
    same(need(0), '80.00%');
  });
  test('계산기: 스킬게이지 소모량에 비례해 회복한다', () => {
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
  test('계산기: 반환된 스킬게이지만큼 팀 전원의 배틀 회복이 줄어든다', () => {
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
  test('계산기: 잠재 단계가 반환량과 게이지를 바꾼다', () => {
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
  test('계산기: 로시는 잠재 1단계부터 추가 회복과 함께 스킬게이지 10을 반환한다', () => {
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
  test('계산기: 결은 구속된 적을 맞히면 스킬게이지를 반환한다', () => {
    withBase('결(지혜)');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(1), '2097.80%'); // 100 / 4.55
    potential(0, 1);
    same(need(1), '2464.10%'); // 100 / 3.9
  });
  test('계산기: 관리자의 반환은 잠재 1단계부터 고를 수 있다', () => {
    withBase('관리자');
    use(0, 'battle');
    same(stepButton(0, 'w'), null);
    potential(0, 1);
    stepButton(0, 'w').click();
    same(need(1), '2976.92%'); // 100 / 3.25
  });
  test('계산기: 사의 "붓을 들리라"는 스킬게이지를 15 더 쓴다', () => {
    withBase('사');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(1), '1237.79%'); // 100 / 7.475
  });
  test('계산기: 결(의지)는 배틀스킬에 반환이 없다', () => {
    withBase('결(의지)', 1);
    use(0, 'battle');
    same(stepButton(0, 'w'), null);
    same(need(1), '1438.46%'); // 100 / 6.5
    potential(0, 4);
    same(need(0), '1207.69%'); // 85 / 6.5
  });
  test('계산기: 결(지혜)와 결(의지)는 한 팀에 함께 넣을 수 없다', () => {
    pick(0, '결(지혜)');
    pick(1, '결(의지)');
    same(team.map(m => m.name).join(), '결(의지),,,'); // 같은 사람이라 자리를 바꾼다
    localStorage.setItem(TEAM_KEY, JSON.stringify({ team: [{ name: '결(지혜)' }, { name: '결(의지)' }], cycle: [] }));
    loadTeam();
    same(team.map(m => m.name).join(), '결(지혜),,,');
  });
  test('계산기: 미미노의 배틀스킬은 한 번에 실제로 50을 쓴다', () => {
    withBase('미미노');
    use(0, 'battle', 'battle');
    same(need(1), '1438.46%'); // 100 / 6.5
    potential(0, 4);
    same(need(0), '1700.00%'); // 117 / 6.5
  });
  test('계산기: 스노우샤인은 항상 30을 반환하고 반격하면 궁극기 게이지를 얻는다', () => {
    withBase('스노우샤인');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(0), '449.83%'); // 80 / (4.55 + 10)
    potential(0, 5);
    same(need(0), '475.54%'); // 80 / (3.9 + 10)
  });
  test('계산기: 아비웨나는 연계 회복이 없고 썬더랜스가 맞은 만큼 회복한다', () => {
    withBase('아비웨나');
    use(0, 'combo');
    same(need(0), '계산 불가');
    stepButton(0, 'x3').click();
    same(need(0), '733.33%'); // 100 / 12
    potential(0, 1);
    same(need(0), '455.56%'); // 100 / 18
  });
  test('계산기: 아비웨나의 회수 적중은 개수 제한 없이 올리고 내린다', () => {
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
  test('계산기: 안탈의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('안탈', 2);
    use(0, 'battle', 'battle', 'battle', 'battle', 'battle', 'battle', 'combo');
    same(need(0), '83.67%'); // 문서: 6 배틀 1 연계 183.7%
    use(0, 'combo');
    same(need(0), '52.54%'); // 문서: 6 배틀 2 연계 152.6%
  });
  test('계산기: 에스텔라의 필요 궁충이 문서의 계산 예와 같다', () => {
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
  test('계산기: 질베르타의 재능만큼 가드, 캐스터, 서포터의 필요 궁충이 줄어든다', () => {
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
  test('계산기: 알레쉬는 직접 동결시키면 더 많이 회복한다', () => {
    withBase('알레쉬', 4);
    use(0, 'battle', 'battle', 'battle', 'combo');
    stepButton(0, 'w').click();
    same(need(0), '104.82%'); // 85 / (19.5 + 10 + 12)
    use(0, 'event-x');
    same(need(0), '86.81%'); // 4 더
  });
  test('계산기: 울프가드는 아츠 이상을 소모하면 스킬게이지를 반환한다', () => {
    withBase('울프가드');
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(1), '1609.40%'); // 100 / 5.85
    potential(0, 2);
    same(need(1), '1823.08%'); // 100 / 5.2
  });
  // 아래 다섯 가지도 나무위키 해설의 계산 예다
  const count = (i, name, n) => { for (let k = 0; k < n; k++) stepButton(i, name + '+').click(); };
  test('계산기: 라스트 라이트는 자신의 스킬로만 회복한다', () => {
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
  test('계산기: 플루라이트의 필요 궁충이 문서의 라스트 라이트 조합과 같다', () => {
    pick(0, '플루라이트');
    pick(1, '라스트 라이트');
    pick(2, '자이히');
    potential(0, 4);
    use(1, 'battle', 'battle', 'battle', 'battle');
    use(2, 'battle', 'battle');
    use(0, 'combo');
    same(need(0), '118.45%'); // 문서: 219%
  });
  test('계산기: 레바테인의 필요 궁충이 문서의 계산 예와 같다', () => {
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
  test('계산기: 미브의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('미브');
    use(0, 'battle', 'battle', 'battle', 'battle', 'combo', 'combo');
    use(1, 'battle', 'battle', 'battle', 'battle', 'battle');
    same(need(0), '22.14%'); // 문서: 2연계 7배스 122.2%. 미브의 배틀스킬 한 단계는 50
  });
  test('계산기: 이본의 필요 궁충이 문서의 계산 예와 같다', () => {
    withBase('이본');
    use(0, 'battle', 'battle', 'combo', 'combo');
    use(1, 'battle', 'battle');
    stepButton(0, 'w2').click();
    stepButton(1, 'w1').click();
    same(need(0), '25.00%'); // 문서: 2부착+1부착, 2연계, 아군 2회 = 176pt, 125%
    potential(0, 1);
    same(need(0), '6.80%'); // 연계스킬마다 15 더. 220 / 206
  });
  test('계산기: 장방이의 필요 궁충이 문서의 계산 예와 같다', () => {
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
  test('계산기: 티프로스는 소모한 자연 부착마다 회복한다', () => {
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
  test('계산기: 푸치나는 첫 방어에 성공하면 반환과 회복을 모두 얻는다', () => {
    withBase('푸치나');
    use(0, 'battle');
    same(need(1), '1823.08%'); // 100 / 5.2
    stepButton(0, 'w').click();
    same(need(0), '619.42%'); // 100 / (3.9 + 10)
    same(need(1), '2464.10%'); // 100 / 3.9
  });
  test('계산기: 카치르는 항상 30을 반환하고 잠재 5단계에서 10을 더 반환한다', () => {
    withBase('카치르');
    use(0, 'battle');
    same(need(1), '2097.80%'); // 100 / 4.55
    potential(0, 5);
    stepButton(0, 'w').click();
    same(need(1), '2464.10%'); // 100 / 3.9
  });
  test('계산기: 포그라니치니크는 잠재 1단계부터 여럿을 맞히면 15를 반환한다', () => {
    withBase('포그라니치니크', 1);
    use(0, 'battle');
    stepButton(0, 'w').click();
    same(need(1), '1709.95%'); // 100 / 5.525
  });
  test('계산기: 케르의 연계스킬은 5를 회복한다', () => {
    withBase('케르');
    use(0, 'combo');
    same(need(0), '2900.00%'); // 150 / 5
  });
  test('계산기: 아크라이트의 연계스킬은 5를 회복한다', () => {
    withBase('아크라이트');
    use(0, 'combo');
    same(need(0), '1700.00%'); // 90 / 5
  });
  test('계산기: 리노는 스킬게이지 25를 쓰고, 연계스킬로 20을 회복한다', () => {
    withBase('리노');
    use(0, 'battle', 'combo');
    same(need(1), '6053.85%'); // 100 / 1.625
    same(need(0), '639.88%'); // 160 / 21.625
  });
  test('계산기: 리노의 재능은 전기와 자연 속성 팀원의 배틀스킬에만 적용된다', () => {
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
  test('계산기: 확인이 필요한 값이 있으면 알려준다', () => {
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
  test('계산기: 잠재 단계와 소모한 와류 수를 다시 불러온다', () => {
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
  test('계산기: 저장값의 와류 수가 최대를 넘으면 최대로 줄인다', () => {
    localStorage.setItem(TEAM_KEY, JSON.stringify({ team: [{ name: '탕탕', reduce: 0, potential: 99 }],
      cycle: [{ name: '탕탕', skill: 'battle', terms: ['w', 'w', 'w', 'w'] }] }));
    loadTeam();
    same(cycle[0].terms.length, 2);
    same(team[0].potential, 5);
  });
  test('계산기: 궁극기는 오퍼레이터마다 한 번만 넣을 수 있다', () => {
    pick(0, '로시');
    use(0, 'ult', 'ult');
    same(steps(), '로시 궁극기');
    same(skillButton(0, 'ult').disabled, true);
  });
  test('계산기: 기술 순서를 바꾸고 삭제한다', () => {
    pick(0, '로시');
    use(0, 'battle', 'combo', 'ult');
    stepButton(2, 'up').click();
    same(steps(), '로시 배틀스킬 > 로시 궁극기 > 로시 연계스킬');
    stepButton(0, 'down').click();
    same(steps(), '로시 궁극기 > 로시 배틀스킬 > 로시 연계스킬');
    stepButton(1, 'remove').click();
    same(steps(), '로시 궁극기 > 로시 연계스킬');
  });
  test('계산기: 팀에서 빼면 그 오퍼레이터의 기술만 사라진다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(0, 'battle');
    use(1, 'combo');
    pick(0, '');
    same(steps(), '기본 연계스킬');
  });
  test('계산기: 같은 오퍼레이터를 두 칸에 넣을 수 없다', () => {
    pick(0, '로시');
    pick(1, '로시'); // 이미 있는 사람을 누르면 빠진다
    same(team.map(m => m.name).join(), ',,,');
  });
  test('계산기: 팀과 사이클을 다시 불러온다', () => {
    pick(0, '로시');
    use(0, 'battle', 'ult');
    stepButton(0, 'w').click();
    const saved = JSON.stringify([team, cycle]);
    loadTeam();
    same(JSON.stringify([team, cycle]), saved);
    same(cycle[0].terms.join(), 'w');
  });
  test('계산기: 저장된 내용이 깨졌거나 없는 오퍼레이터면 버린다', () => {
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
  const teamNames = () => { teamSheet(0); const names = [...el('sheet').querySelectorAll('.op[data-name]')].map(e => e.dataset.name); el('sheet').close(); return names; };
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
  test('커스텀: 같은 이름의 기본 제공 오퍼레이터가 생기면 기본 제공 값을 쓴다', () => {
    localStorage.setItem(OP_PRESET_KEY, JSON.stringify({ '탕탕': { h: 1, hReduce: 0, coefB: 6.5, coefY: 10, terms: [] } }));
    same(getOpPresets()['탕탕'].h, 90);
  });
  test('커스텀: 스킬게이지 반환이 있으면 여기서는 계산하지 않는다고 알려준다', () => {
    choose('opPresetSelect', '탕탕');
    same(text('opMessage'), '탕탕의 스킬게이지 소모량과 반환은 커스텀 오퍼레이터로 옮겨지지 않습니다.');
    same(document.querySelectorAll('#customTerms .term-row').length, 0);
    choose('opPresetSelect', '로시'); // 잠재 1단계부터 반환한다
    same(text('opMessage'), '로시의 스킬게이지 소모량과 반환은 커스텀 오퍼레이터로 옮겨지지 않습니다.');
    same(document.querySelectorAll('#customTerms .term-row').length, 2);
    choose('opPresetSelect', '기본');
    same(text('opMessage'), '');
  });

  // ===== 오퍼레이터 정보 =====
  const infoValue = label => [...document.querySelectorAll('#opInfo .stat')]
    .find(e => e.children[0].textContent === label).children[1].textContent;
  test('오퍼레이터 정보: 고른 스킬 레벨의 수치를 보여준다', () => {
    click('tabOps');
    el('opFindBtn').click();
    tile('탕탕').click();
    same(el('sheet').open, false);
    same(text('opProfile').includes('탕탕'), true);
    choose('opInfoLevel', '1');
    same(infoValue('사격 피해 배율'), '80%');
    choose('opInfoLevel', '12');
    same(infoValue('사격 피해 배율'), '180%');
    same(infoValue('와류마다 스킬 게이지 반환'), '20');
  });
  const documented = () => [...el('opInfoList').querySelectorAll('.groups .op')].map(e => e.dataset.name).sort();
  test('오퍼레이터 정보: 스킬 4개, 재능, 잠재능력 5단계가 모두 나온다', () => {
    same(documented().join(), '결(의지),결(지혜),관리자,로시,리노,명하,미미노,사,스노우샤인,아델리아,아비웨나,아케쿠리,아크라이트,안탈,알레쉬,에스텔라,엠버,여풍,울프가드,자이히,진천우,질베르타,카뮤,카치르,케르,티프로스,판,펠리카,포그라니치니크,푸치나,플루라이트,라스트 라이트,레바테인,미브,이본,장방이,탕탕'.split(',').sort().join());
    for (const name of documented()) {
      showOp(name);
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

  test('오퍼레이터 정보: 잠재능력, 재능, 스킬 순서로 나오고 잠재능력을 접은 상태가 이어진다', () => {
    click('tabOps');
    showOp('로시');
    same([...el('opInfo').querySelectorAll('.part h2')].map(e => e.textContent).filter(t => ['재능', '잠재능력', '스킬'].includes(t)).join(), '잠재능력,재능,스킬');
    same([...el('opSkills').querySelectorAll('.op-tags')].map(e => e.textContent.split(' · ')[0]).join(), '일반 공격,배틀스킬,연계스킬,궁극기');
    const fold = el('opInfo').querySelector('details');
    fold.querySelector('summary').click();
    showOp('탕탕');
    same(fold.open, false);
    same(fold.contains(el('opPotentials')) && !fold.contains(el('opTalents')), true);
    fold.open = true;
  });
  test('오퍼레이터 정보: 연계스킬의 발동 조건 한 문장만 노란색이다', () => {
    click('tabOps');
    for (const name of documented()) {
      showOp(name);
      const marks = [...el('opSkills').querySelectorAll('mark')].map(e => e.textContent);
      same(name + marks.length, name + 1);
      same(OPERATORS[name].연계스킬.설명[0].startsWith(marks[0]) && /^[^.]*(사용|발동)할 수 있습니다\.$/.test(marks[0]), true);
    }
    click('tab0');
    pick(0, '이본');
    rightClick(skillButton(0, 'combo'));
    same(el('peek').querySelector('mark').textContent, '메인 컨트롤 오퍼레이터가 동결 상태의 적에게 강력한 일격을 사용했을 때 사용할 수 있습니다.');
    el('peek').close();
  });

  // ===== 스킬 게이지와 연계 시간 =====
  const level = (slot, v) => { const e = el('teamSlots').querySelector(`[data-potential="${slot}"]`); e.value = v; e.dispatchEvent(new Event('change')); };
  const gaugeOf = i => el('cycleList').children[i].querySelector('.step-gauge').textContent;
  test('스킬 게이지: 단계마다 소모량과 반환량을 보여주고 합계를 낸다', () => {
    pick(0, '카치르');
    pick(1, '탕탕');
    pick(2, '사');
    use(0, 'battle');
    use(1, 'battle', 'combo');
    use(2, 'battle');
    same(gaugeOf(0), '스킬 게이지 70 (100 − 30)');
    same(gaugeOf(1), '스킬 게이지 100');
    stepButton(1, 'w2').click();
    same(gaugeOf(1), '스킬 게이지 60 (100 − 40)');
    level(1, 1);
    same(gaugeOf(1), '스킬 게이지 50 (100 − 50)');
    stepButton(3, 'w').click();
    same(gaugeOf(3), '스킬 게이지 115');
    same(text('gaugeTotal'), '235');
    same(text('cycleSummary').includes('소모 315 − 반환 80'), true);
  });
  test('스킬 게이지: 툴팁 소모량이 원문과 같다', () => {
    for (const name of documented()) {
      if (['미미노', '미브'].includes(name)) continue; // 단계마다 소모량이 달라 실제로 쓴 50만 보여준다
      const op = atPotential(getOpPresets()[name], 0);
      same(`${name} ${skillGauge(op, { terms: [] }).cost}`, `${name} ${OPERATORS[name].배틀스킬.표기[0].match(/\d+/)[0]}`);
    }
  });
  test('연계 시간: 쿨타임과 잠재능력의 감소량이 원문과 같다', () => {
    for (const name of documented()) {
      const op = OPERATORS[name];
      const cool = op.연계스킬.수치.쿨타임;
      if (cool) same(`${name} ${comboCooldown(op)}초`, `${name} ${[].concat(cool).at(-1)}`);
      same(comboCooldown(op) > 0, true);
      op.잠재능력.forEach((p, i) => {
        const cut = p.설명.join().match(/연계 스킬[^/]*쿨타임이? -(\d+)초/);
        const counted = name === '플루라이트' ? undefined : cut?.[1]; // 부착을 부여할 때마다 줄어드는 효과라 안내만 한다
        same(`${name} 잠재${i + 1} ${op.계산['잠재' + (i + 1)]?.연계쿨타임감소}`, `${name} 잠재${i + 1} ${counted}`);
      });
    }
  });
  test('연계 시간: 쿨타임은 동시에 돌고, 순서와 잠재 단계를 따른다', () => {
    pick(0, '로시');    // 14초
    pick(1, '진천우');  // 15초, 잠재 5단계부터 12초
    use(0, 'combo');
    use(1, 'combo');
    same(text('comboTotal'), '최소 0초');
    use(0, 'combo');
    use(1, 'combo');
    same(text('comboTotal'), '최소 15초'); // 14초와 15초를 더하지 않는다
    level(1, 5);
    same(text('comboTotal'), '최소 14초');
    use(1, 'combo');
    same(el('cycleSummary').querySelector('[data-name="진천우"]').textContent, '진천우3번12초24초');
    same(text('comboTotal'), '최소 26초'); // 진천우의 둘째 연계가 로시를 기다린 14초에 나가므로 14 + 12
  });
  test('연계 시간: 궁극기 뒤에 쿨타임이 줄거나 초기화되는 효과를 반영한다', () => {
    pick(0, '울프가드'); // 19초
    use(0, 'combo', 'ult', 'combo');
    same(text('comboTotal'), '최소 19초');
    level(0, 5);
    same(text('comboTotal'), '최소 0초');
    click('clearCycleBtn');
    pick(0, '플루라이트'); // 38초
    pick(1, '사');
    use(0, 'combo');
    use(1, 'ult');
    use(0, 'combo');
    same(text('comboTotal'), '최소 18초');
    same(text('cycleSummary').includes('계산에 넣지 않음'), false);
    level(0, 5);
    same(text('cycleSummary').includes('계산에 넣지 않음'), true);
  });
  test('연계 시간: 쿨타임을 모르는 오퍼레이터는 모른다고 보여준다', () => {
    pick(0, '기본');
    use(0, 'combo');
    same(el('cycleSummary').querySelector('[data-name="기본"]').textContent, '기본1번모름모름');
  });

  // ===== 가이드 =====
  const guide = () => text('modeGuide').replace(/\s+/g, ' ');
  const says = t => same(guide().includes(t) ? t : `가이드에 없음: ${t}`, t);
  test('가이드: 예시를 열면 본문에 적은 결과가 그대로 나온다', () => {
    click('tabGuide');
    click('guideExampleBtn');
    same(el('calc').classList.contains('hidden'), false);
    const listed = [...el('guide4').querySelectorAll('ol li > b:first-child')].map(e => e.textContent).join(' > ');
    same(steps(), listed);
    same(need(0), '44.72%');
    same(text('gaugeTotal'), '500'); says('여기서는 500');
    same(el('teamResult').querySelector('[data-slot="0"]').textContent.includes('게이지 110 · 회복 72.5'), true);
    says('게이지는 110인데 이 사이클로는 72.5만'); says('답은 44.72%');
    const first = el('gearList').querySelector('.combo').textContent;
    same(first.includes('45.00%') && first.includes('효율 장비 2개') && first.includes('보호 장갑') && first.includes('점화석'), true);
    const short = pct => {
      myGear['로시'] = { by: 'total', total: pct };
      return teamGauges(getOpPresets()).find(g => g.name === '로시').short;
    };
    same(short(130).toFixed(2), '10.67'); says('10.67 모자랍니다');
    same(short(145), 0);
  });
  test('가이드: 본문의 수치가 데이터와 같다', () => {
    const h = n => OPERATORS[n].계산.궁극기게이지;
    says(`진천우는 ${h('진천우')}, 레바테인은 ${h('레바테인')}`);
    same([Math.min(...documented().map(h)), Math.max(...documented().map(h))].join(), [h('진천우'), h('레바테인')].join());
    const parts = ['방어구', '장갑', '부품'].map(p => Object.values(GEAR).filter(g => g.부위 === p));
    says(parts.map((l, i) => `${['방어구', '장갑', '부품'][i]} ${Math.max(...l.map(g => g.궁충?.[3] ?? 0))}%`).join(', '));
    const [a, b, c] = parts.map(l => l.length);
    says(`방어구 ${a}개, 장갑 ${b}개, 부품 ${c}개`);
    says(`약 ${Math.round(a * b * c * (c + 1) / 2 / 10000).toLocaleString('en-US')}만 가지`);
    says(`오퍼레이터 ${documented().length}명`); says(`장비 ${Object.keys(GEAR).length}개`);
    same(OPERATORS['질베르타'].계산.팀궁충.궁극기충전효율 + OPERATORS['질베르타'].계산.팀궁충.직군.slice().sort().join(), 7 + '가드,서포터,캐스터');
    same(OPERATORS['카치르'].계산.배틀소모 / 100 * DEFAULTS.배틀회복, 4.55);
    same(OPERATORS['이본'].계산.연계회복, 20);
  });

  // ===== 길게 누르기 =====
  const rightClick = e => e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  test('길게 누르기: 팀 선택창에서 해시태그가 나오고, 사람은 바뀌지 않는다', () => {
    el('teamSlots').querySelector('[data-pick="0"]').click();
    rightClick(tile('로시'));
    same(el('peek').open, true);
    same([...el('peek').querySelectorAll('.hashtag')].length, Object.values(OPERATORS['로시'].태그).flat().length);
    same(team[0].name, '');
    [...el('peek').querySelectorAll('.hashtag')].find(b => b.textContent === '#방어 불능').click();
    same(el('peek').open, false);
    same([...el('sheet').querySelectorAll('.groups .op')].length, 4);
  });
  test('길게 누르기: 네 버튼에서 각 스킬의 설명이 나오고, 사이클은 그대로다', () => {
    pick(0, '로시');
    use(0, 'ult'); // 이미 넣어서 못 누르는 버튼에서도 나온다
    for (const [skill, key] of [['heavy', '일반공격'], ['battle', '배틀스킬'], ['combo', '연계스킬'], ['ult', '궁극기']]) {
      rightClick(skillButton(0, skill));
      same(OPERATORS['로시'][key].설명.every(t => text('peek').includes(t)), true);
      el('peek').close();
    }
    same(steps(), '로시 궁극기');
  });
  test('길게 누르기: 설명이 없는 오퍼레이터는 없다고 알려준다', () => {
    pick(0, '기본');
    rightClick(skillButton(0, 'battle'));
    same(text('peek').includes('등록된 스킬 설명이 없습니다'), true);
    el('peek').close();
  });
  test('강력한 일격: 사이클에 들어가고 저장되지만 회복은 바뀌지 않는다', () => {
    for (const { name } of OPERATOR_FILES.map(name => ({ name }))) {
      pick(0, name);
      use(0, 'battle', 'combo');
      const before = need(0);
      use(0, 'heavy');
      same(steps(), `${name} 배틀스킬 > ${name} 연계스킬 > ${name} 강력한 일격`);
      same(need(0), before);
      click('clearCycleBtn');
    }
    use(0, 'heavy');
    team = Array.from({ length: 4 }, () => ({ name: '', reduce: 0, potential: 0 }));
    cycle = [];
    loadTeam();
    renderTeam();
    same(steps().endsWith('강력한 일격'), true);
  });

  // ===== 해시태그 =====
  // 태그마다 원문(스킬과 재능의 가장 높은 단계. 잠재능력은 빼고)에 있어야 하는 말
  const evidence = (kind, tag) => {
    const [, word, target] = tag.replace(/^자신 /, '').match(/^([^()]+)(?:\((.+)\))?$/);
    if (kind === '피해') return new RegExp(`${tag}(?:, \\S+)? 피해`);
    if (kind === '아츠부착') return tag === '모든 원소' ? /아츠 부착(?: 상태)?(?:과|를|을) |해당 물리 이상 혹은 아츠 부착/ : new RegExp(`${tag} 부착`);
    if (word === '소모') return new RegExp(`${target}[^.]*소모`);
    if (word === '흡수') return new RegExp(`${target}[^.]*흡수`);
    if (['증폭', '취약'].includes(word)) return new RegExp(`${target}(?:, \\S+)? ${word}`);
    if (word === '피해 면역') return target === '모든 피해' ? /(?:^|모든 |로 )피해(?:에|를) 면역/ : new RegExp(`${target} 피해에? 면역`);
    if (word === '부착 면역') return new RegExp(`${target} 부착 상태.*면역`);
    if (word === '받는 피해 감소' && target) return new RegExp(`받는 ${target} 피해 -`);
    return {
      '물리 이상 재부여': /해당 물리 이상 혹은 아츠 부착 상태를 부여/, 넘어뜨리기: /넘어뜨리/, '이동 불가': /움직일 수 없/,
      '공격력 증가': /공격력(?:을 증가| \+|을 \d+% 증가)/, '주는 피해 증가': /피해(?:가| 추가로)? (?:\+|증가)/, '받는 피해 증가': /받는 [^.]*(?:\+|증가)/, '받는 피해 감소': /받는 피해(?: -|가 -|가 \d+% 감소)/,
      '치명타 증가': /치명타 (?:확률|피해)[^.]*(?:증가|\+)/, '저항 무시': /저항 \d+포인트를 무시/, '오리지늄 아츠 강도 증가': /오리지늄 아츠 강도 \+/,
      '궁극기 충전 효율 증가': /궁극기 충전 효율 \+/, '받는 치유량 증가': /받는 치유량 보너스 \+/,
      '스킬 게이지 회복': /스킬 게이지[^.]*회복/, '스킬 게이지 반환': /반환/, '궁극기 에너지 추가 획득': /궁극기 에너지[^.]*(?:획득|회복)|궁극기 에너지 획득/,
      'HP 회복': /생명력.*회복|치유/, '적 끌어당기기': /끌어(?:당|들|오)/, '자연 폭발': /강제[^.]*자연 폭발|자연 폭발을 강제/,
      '연계 쿨타임 감소': /연계 스킬 남은 쿨타임 -/, '기력 회복 속도 증가': /기력 회복 속도/,
    }[word] ?? new RegExp(word);
  };
  test('해시태그: 37명 모두 피해 유형이 있고, 태그마다 원문에 근거가 있다', () => {
    const wrong = [];
    for (const name of documented()) {
      const op = OPERATORS[name];
      if (!op.태그?.피해.includes(op.정보.속성)) wrong.push(`${name} 피해`);
      const skills = [op.배틀스킬, op.연계스킬, op.궁극기].flatMap(s => s.설명).concat(op.재능.flatMap(t => Object.values(t.단계).at(-1)));
      const lines = { 피해: skills.concat(op.일반공격.설명) };
      for (const [kind, tags] of Object.entries(op.태그)) for (const tag of tags) {
        if (name === '로시' && tag === '궁극기 에너지 추가 획득') continue; // 문서에 없지만 사용자가 확인한 값
        if (!(lines[kind] ?? skills).some(t => evidence(kind, tag).test(t))) wrong.push(`${name} ${tag}`);
      }
    }
    same(wrong.join(), '');
  });
  test('해시태그: 정해 두지 않은 말이나 종류를 적으면 알려준다', () => {
    const problems = 태그 => operatorProblems('가', { 태그, 계산: { 궁극기게이지: 100 } }).length;
    same(problems({ 효과: ['취약(물리)', '자신 증폭(아츠)', '허약'] }), 0);
    same(problems({ 효과: ['쇠약'] }), 1);
    same(problems({ 효과: ['취약(불)'] }), 1);
    same(problems({ 버프: ['취약(물리)'] }), 1);
  });
  test('해시태그: 정보 화면의 태그를 누르면 같은 태그의 오퍼레이터만 나온다', () => {
    click('tabOps');
    showOp('자이히');
    const tag = t => [...el('opTags').querySelectorAll('button')].find(b => b.textContent === t);
    tag('#증폭(아츠)').click();
    same([...el('sheet').querySelectorAll('.groups .op')].map(e => e.dataset.name).sort().join(), ['결(지혜)', '자이히'].sort().join());
    tile('결(지혜)').click();
    same(text('opProfile').includes('결(지혜)'), true);
    same(documented().length, 37);
    same(Boolean(tag('#자신 증폭(아츠)')), true);
  });
  test('해시태그: 이름 찾기에 태그가 섞이지 않고, 다른 이름으로도 찾는다', () => {
    const find = q => documented().filter(n => matchOp(n, q)).join();
    same(find('결'), ['결(의지)', '결(지혜)'].sort().join());
    same(find('빙결'), find('#동결'));
    same(find('#빙결'), ['스노우샤인', '알레쉬', '이본'].sort().join());
    same(find('쇠약'), ['카뮤', '카치르'].sort().join());
    same(find('').split(',').length, 37);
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
  test('장비 데이터: 세트효과에 없는 말을 강조하면 알려준다', () => {
    same(gearProblems({}, { '가': { 효과: ['공격력 +8%'], 강조: ['공격력'] } }).join(), '');
    same(gearProblems({}, { '가': { 효과: ['공격력 +8%'], 강조: ['방어력'] } }).join(), '가 세트: 강조에 적은 "방어력"이(가) 효과에 없습니다');
  });
  test('장비 데이터: Lv.70 장비의 궁충이 확인한 수치표와 같다', () => {
    const table = { // [세트 장비, 단일 장비]의 0~3단조
      방어구: ['12.3,13.6,14.8,16', '12.9,14.1,15.4,16.7'],
      장갑: ['20.5,22.6,24.6,26.7', '21.4,23.6,25.7,27.9'],
      부품: ['24.6,27.1,29.6,32', '25.7,28.3,30.9,33.4'],
    };
    same(Object.entries(GEAR).filter(([, g]) => g.레벨 === 70 && g.궁충 &&
      String(g.궁충) !== table[g.부위][g.세트 ? 0 : 1]).map(([n]) => n).join(), '');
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
  test('장비 추천: 주·부 능력치가 맞는 장비를 먼저 추천한다', () => {
    const op = { 주요능력치: '힘', 보조능력치: '의지' };
    const g = (부위, 옵션, 궁충) => ({ 부위, 레벨: 70, 옵션, ...(궁충 && { 궁충: Array(4).fill(궁충) }) });
    const gear = {
      '안 맞는 옷': g('방어구', ['지능 +87'], 10),
      '부만 맞는 장갑': g('장갑', ['의지 +65'], 11),
      '둘 다 맞는 부품': g('부품', ['의지 +32', '힘 +21'], 12),
      '주가 높은 부품': g('부품', ['힘 +32', '의지 +21'], 12),
      '힘 옷': g('방어구', ['힘 +87', '의지 +58']),
      '힘 장갑': g('장갑', ['주요 능력치 +55', '보조 능력치 +37']),
    };
    const best = o => recommendGear({ req: 10, set: '', extra: 0, maxForge: 0, ...o }, gear, {}).list.map(describe);
    same(best({ op })[0], '자유, 자유, 주가 높은 부품/둘 다 맞는 부품 0, 자유');
    same(best({ op })[1], '자유, 부만 맞는 장갑 0, 자유, 자유');
    same(best({})[0], '안 맞는 옷 0, 자유, 자유, 자유'); // 능력치를 모르면 예전 순서
    // 효율 장비 개수가 먼저다
    same(recommendGear({ req: 20, set: '', extra: 0, maxForge: 0, op }, gear, {}).list[0].slots.filter(s => s.value).length, 2);
  });
  test('장비 추천 화면: 고른 오퍼레이터에게 맞는 장비가 먼저 나온다', () => {
    pick(0, '로시'); // 주 민첩, 부 지능
    use(0, 'battle', 'battle', 'battle', 'battle', 'battle', 'battle', 'battle', 'battle', 'combo', 'combo', 'combo', 'combo');
    const fits = [...el('gearList').querySelectorAll('.combo')].map(c => c.querySelector('.pill.fit') !== null);
    same(fits[0], true);
  });
  test('장비 추천 화면: 딜사이클의 필요 궁충을 가져온다', () => {
    pick(0, '로시');
    use(0, 'battle', 'battle', 'combo', 'battle', 'battle', 'battle', 'battle');
    stepButton(0, 'w').click();
    stepButton(1, 'w').click();
    stepButton(2, 'x').click();
    el('gearTargets').querySelector('[data-target="로시"]').click();
    same(text('gearReq'), '39.24%');
  });
  test('장비 추천 화면: 다른 팀원의 스킬게이지 반환도 반영한다', () => {
    pick(0, '탕탕');
    pick(1, '기본');
    potential(0, 1);
    use(0, 'battle');
    stepButton(0, 'w2').click();
    el('gearTargets').querySelector('[data-target="기본"]').click();
    same(text('gearReq'), '2976.92%'); // 100 / 3.25
  });
  test('장비 추천 화면: 처음 열면 팀의 첫 오퍼레이터가 선택된다', () => {
    gearTarget = null;
    pick(1, '로시');
    same(el('gearTargets').querySelector('[aria-pressed="true"]').textContent, '로시');
  });
  test('장비 추천 화면: 팀이 없다가 생기면 그 오퍼레이터로 바뀐다', () => {
    gearTarget = null;
    renderTeam();
    pick(0, '로시');
    same(el('gearTargets').querySelector('[aria-pressed="true"]').textContent, '로시');
  });
  test('장비 추천 화면: 사이클을 고치면 바로 다시 계산한다', () => {
    gearTarget = null;
    pick(0, '로시');
    use(0, 'combo');
    same(text('gearReq'), '1000.00%');
    use(0, 'combo');
    same(text('gearReq'), '450.00%');
  });
  test('장비 추천 화면: 오퍼레이터마다 세트를 따로 기억한다', () => {
    pick(0, '로시');
    pick(1, '기본');
    use(0, 'combo');
    const target = name => el('gearTargets').querySelector(`[data-target="${name}"]`).click();
    target('로시');
    choose('gearSet', '청파');
    target('기본');
    choose('gearSet', '관문');
    target('로시');
    same(el('gearSet').value, '청파');
  });
  test('장비 추천 화면: 궁충을 직접 입력하고 무기를 더한다', () => {
    el('gearTargets').querySelector('[data-target=""]').click();
    input('gearReqInput', 56);
    choose('gearSet', '통합 실전 훈련');
    choose('gearWeaponType', '대');
    choose('gearWeaponLevel', '8');
    same(el('gearList').children.length, 3); // 무기 46 + 세트효과 10 = 56. 자유 칸은 방어구, 장갑, 부품 중 하나
    same(el('gearList').querySelector('.big').textContent, '56.00%');
  });
  test('장비 목록: 세트, 부위, 옵션으로 거른다', () => {
    renderGearList();
    el('gearCards').querySelector('[data-set="청파"]').click();
    same(el('gearCards').querySelectorAll('.gear').length, gearIn('청파').length);
    choose('listPart', '장갑');
    choose('listOption', '궁극기 충전 효율');
    same([...document.querySelectorAll('#gearCards .gear')].map(e => e.dataset.gear).join(), '청파 보호 장갑');
  });

  // ===== 모드 2: 장비 먼저 =====
  const mine = (slot, action) => el('myGear').querySelector(`[data-slot="${slot}"][data-field="${action}"]`);
  const setMine = (slot, field, v, event = 'change') => { const e = mine(slot, field); e.value = v; e.dispatchEvent(new Event(event)); };
  // 장비를 화면에서 고른다. 단조를 정하지 않으면 0단조
  const wear = (slot, field, name, forge = 0) => {
    mine(slot, field).click();
    const back = el('sheet').querySelector('.back');
    if (back) back.click();
    el('sheet').querySelector(`[data-set="${GEAR[name].세트 || SINGLE}"]`).click();
    el('sheet').querySelectorAll('.gear-pane .seg button')[forge].click();
    el('sheet').querySelector(`[data-gear="${name}"]`).click();
    el('sheet').close();
  };
  const total = (slot, v) => setMine(slot, 'total', v, 'input');
  const gauge = slot => el('skillButtons').querySelector(`[data-gauge="${slot}"]`).textContent;
  const verdict = slot => el('gaugeResult').querySelector(`[data-slot="${slot}"]`).textContent;
  const shown = id => el(id).offsetParent !== null;

  test('화면: 토글로 고른 모드의 카드만 보인다', () => {
    same([shown('teamSlots'), shown('teamResult'), shown('gearSummary'), shown('myGear'), shown('gaugeResult')].join(), 'true,true,true,false,false');
    click('mode2Btn');
    same([shown('teamSlots'), shown('teamResult'), shown('gearSummary'), shown('myGear'), shown('gaugeResult')].join(), 'true,false,false,true,true');
    same(el('mode2Btn').getAttribute('aria-pressed'), 'true');
  });
  test('화면: 모드를 바꿔도 팀과 사이클이 그대로이고, 고른 모드를 기억한다', () => {
    pick(0, '로시');
    use(0, 'battle', 'combo');
    click('mode2Btn');
    same(steps(), '로시 배틀스킬 > 로시 연계스킬');
    use(0, 'ult');
    loadTeam();
    same(mode, 2);
    click('mode1Btn');
    same(steps(), '로시 배틀스킬 > 로시 연계스킬 > 로시 궁극기');
  });
  test('모드 2: 게임 화면의 합계를 넣으면 게이지가 그만큼 더 찬다', () => {
    pick(0, '기본');
    click('mode2Btn');
    use(0, 'combo', 'combo');
    same(gauge(0), '20 / 100');
    total(0, 150);
    same(gauge(0), '30 / 100');
    same(verdict(0).includes('70 부족'), true);
    same(verdict(0).includes('궁충 350.00%가 더 필요'), true); // 100 / 20 - 1 = 400%에서 50%를 뺀 값
    same(verdict(0).includes('배틀스킬 8번'), true); // 70 / (6.5 x 1.5) = 7.18
    total(0, 500);
    same(gauge(0), '100 / 100');
    same(verdict(0).includes('궁극기 가능'), true);
  });
  test('모드 2: 모드 1의 필요 궁충을 채우면 정확히 가득 찬다', () => {
    for (const name of Object.keys(BUILTIN_PRESETS)) {
      click('mode1Btn');
      pick(0, name);
      use(0, 'battle', 'combo', 'combo');
      const req = calcTeam(team.filter(m => m.name), cycle, getOpPresets())[0].reqPct;
      if (req === null) continue;
      click('mode2Btn');
      total(0, 100 + req);
      same(name + verdict(0).includes('궁극기 가능'), name + true);
      total(0, 99 + req);
      same(name + verdict(0).includes('궁극기 가능'), name + false);
    }
  });
  test('모드 2: 합계가 100보다 작으면 알려주고 0%로 계산한다', () => {
    pick(0, '기본');
    click('mode2Btn');
    use(0, 'combo');
    total(0, 35);
    same(gauge(0), '10 / 100');
    same(text('myGear').includes('100 이상'), true);
  });
  test('모드 2: 몇 번째 기술부터 궁극기를 쓸 수 있는지 알려준다', () => {
    pick(0, '기본');
    click('mode2Btn');
    total(0, 500);
    use(0, 'combo', 'combo', 'combo');
    same(verdict(0).includes('2번 기술 뒤부터'), true);
  });
  test('모드 2: 게이지가 모자란 궁극기는 막지 않고 부족한 양을 보여준다', () => {
    pick(0, '기본');
    click('mode2Btn');
    use(0, 'combo', 'ult', 'combo');
    same(el('cycleList').children[1].textContent.includes('90 부족'), true);
    total(0, 1000);
    same(el('cycleList').children[1].textContent.includes('가능'), true);
    same(el('cycleList').children[1].textContent.includes('부족'), false);
  });
  test('모드 2: 질베르타의 팀 궁충을 더한다', () => {
    pick(0, '관리자');
    pick(1, '질베르타');
    click('mode2Btn');
    use(0, 'combo');
    const [r] = calcTeam(team.filter(m => m.name), cycle, getOpPresets());
    same(r.boosts.length, 1);
    same(gauge(0), +(10 * (1 + r.boosts[0].pct / 100)).toFixed(2) + ' / 80');
  });
  test('모드 2: 입력 방식은 한 번에 하나만 보이고 적은 값은 남아 있다', () => {
    pick(0, '기본');
    click('mode2Btn');
    total(0, 130);
    same(mine(0, 'top'), null);
    mine(0, 'by-slots').click();
    same(mine(0, 'total'), null);
    same(mine(0, 'top') !== null, true);
    mine(0, 'by-total').click();
    same(mine(0, 'total').value, '130');
  });
  test('모드 2: 장비 이름을 고르는 칸이 이름을 읽을 만큼 넓다', () => {
    pick(0, '로시');
    pick(1, '기본');
    click('mode2Btn');
    mine(0, 'by-slots').click();
    same(mine(0, 'glove').offsetWidth >= 150, true);
  });
  test('모드 2: 장비를 직접 고르면 궁충을 더한다', () => {
    pick(0, '기본');
    click('mode2Btn');
    use(0, 'combo', 'combo');
    mine(0, 'by-slots').click();
    wear(0, 'glove', '청파 보호 장갑', 3);
    setMine(0, 'weapon', '대');
    setMine(0, 'weaponLevel', '8');
    setMine(0, 'other', 7, 'input');
    const pct = GEAR['청파 보호 장갑'].궁충[3] + 46 + 7;
    same(gauge(0), +(20 * (1 + pct / 100)).toFixed(2) + ' / 100');
    same(text('myGear').includes(`${(100 + pct).toFixed(1)}%`), true);
  });
  test('모드 2: 통합 실전 훈련을 3개 고르면 세트효과 10%를 더한다', () => {
    pick(0, '기본');
    click('mode2Btn');
    mine(0, 'by-slots').click();
    wear(0, 'top', '통합 실전 훈련 흉갑');
    wear(0, 'glove', '통합 실전 훈련 장갑');
    same(gearPct(myGearOf('기본')), 0);
    wear(0, 'part1', '통합 실전 훈련 정글도');
    same(gearPct(myGearOf('기본')), 10);
  });
  test('모드 2: 장비를 오퍼레이터마다 기억하고 깨진 저장값은 버린다', () => {
    pick(0, '로시');
    click('mode2Btn');
    total(0, 140);
    pick(0, '기본');
    same(mine(0, 'total').value, '100');
    pick(0, '로시');
    loadMyGear();
    renderTeam();
    same(mine(0, 'total').value, '140');
    for (const broken of ['{깨짐', 'null', '[]', '{"로시":null}', '{"로시":{"by":"가","total":"나","top":{"name":"없는 장비","level":9}}}']) {
      localStorage.setItem(MY_GEAR_KEY, broken);
      loadMyGear();
      same(gearPct(myGearOf('로시')), 0);
    }
  });

  test('선택창: 네 명을 이어서 고르면 창이 닫힌다', () => {
    el('teamSlots').querySelector('[data-pick="0"]').click();
    for (const name of ['로시', '질베르타', '미브', '관리자']) {
      same(el('sheet').open, true);
      tile(name).click();
    }
    same(el('sheet').open, false);
    same(team.map(m => m.name).join(), '로시,질베르타,미브,관리자');
  });
  test('선택창: 세트효과의 글은 그대로이고 고른 말이 모두 강조된다', () => {
    for (const [name, s] of Object.entries(SETS)) {
      const lines = setText(name).map(t => h('p', {}, t));
      same(lines.map(p => p.textContent).join('|'), s.효과.join('|'));
      const marks = new Set(lines.flatMap(p => [...p.querySelectorAll('mark')].map(m => m.textContent)));
      same(name + s.강조.filter(w => !marks.has(w)).join(), name);
    }
  });
  test('선택창: 세트마다 부위별 개수와 주 능력치를 보여준다', () => {
    const rows = set => [...partSummary(set).children].map(r => [r.querySelector('small'), ...r.querySelectorAll('.pill')].map(e => e.textContent).join(' ')).join(', ');
    same(rows('관문'), '방어구 1개 민첩, 장갑 1개 민첩, 부품 1개 민첩');
    same(rows('청파'), '방어구 2개 민첩 지능, 장갑 2개 민첩 지능, 부품 4개 힘 민첩 2 지능');
  });
  test('선택창: 세트와 장비를 이름으로 찾는다', () => {
    pick(0, '로시');
    click('mode2Btn');
    mine(0, 'by-slots').click();
    mine(0, 'top').click();
    const box = el('sheet');
    const find = word => { const e = box.querySelector('input[type=search]'); e.value = word; e.dispatchEvent(new Event('input')); };
    const found = kind => [...box.querySelectorAll(`.set-pane [data-${kind}]`)].map(e => e.dataset[kind]).join();
    find('본크러'); // 띄어쓰기를 빼도 찾는다
    same(found('set') + '/' + found('gear'), '본 크러셔/');
    find('머플러');
    same(found('set') + '/' + found('gear'), '/' + gearIn('본 크러셔', '방어구').filter(n => n.includes('머플러')).join());
    box.querySelector('.set-pane [data-gear]').click();
    same(myGearOf('로시').top.name.includes('머플러'), true);
    same(box.querySelector('input[type=search]').value, ''); // 같은 세트의 장갑으로 이어진다
    same([...box.querySelectorAll('.gear-pane [data-gear]')].map(e => e.dataset.gear).sort().join(), gearIn('본 크러셔', '장갑').sort().join());
    box.close();
  });
  test('화면: 가이드 탭이 열린다', () => {
    click('tabGuide');
    same([shown('modeGuide'), shown('calc')].join(), 'true,false');
  });
  test('선택창: 장비를 고르면 0단조로 들어가고 다음 부위로 넘어간다', () => {
    pick(0, '로시');
    click('mode2Btn');
    mine(0, 'by-slots').click();
    mine(0, 'top').click();
    const box = el('sheet');
    box.querySelector('[data-set="청파"]').click();
    box.querySelector('[data-gear="청파 중갑"]').click();
    same(JSON.stringify(myGearOf('로시').top), '{"name":"청파 중갑","level":0}');
    box.querySelector('[data-gear="청파 보호 장갑"]').click(); // 장갑 칸으로 넘어와 있다
    same(gearPct(myGearOf('로시')), GEAR['청파 중갑'].궁충[0] + GEAR['청파 보호 장갑'].궁충[0]);
    box.close();
    mine(0, 'top').click();
    box.querySelectorAll('.gear-pane .seg button')[2].click(); // 고른 칸에서 단조를 바꾸면 그 장비가 바뀐다
    same(myGearOf('로시').top.level, 2);
    box.querySelector('[data-gear="청파 중갑"]').click();
    same(myGearOf('로시').top.name, '');
    box.close();
  });

  // ===== 사이클 저장 =====
  const savedButton = (name, action) => [...document.querySelectorAll('#savedList [data-saved]')]
    .find(b => b.dataset.saved === name && b.dataset.action === action);
  const saveAs = name => { input('saveName', name); click('saveCycleBtn'); };
  test('저장: 팀, 잠재 단계, 장비, 사이클, 모드를 통째로 되살린다', () => {
    pick(0, '탕탕');
    potential(0, 4);
    click('mode2Btn');
    total(0, 150);
    use(0, 'battle', 'combo');
    stepButton(0, 'w2').click();
    const before = JSON.stringify([team, cycle, mode, gauge(0)]);
    saveAs('첫 팀');
    total(0, 120);
    pick(0, '로시');
    click('mode1Btn');
    loadSaved();
    renderSaved();
    savedButton('첫 팀', 'load').click();
    same(JSON.stringify([team, cycle, mode, gauge(0)]), before);
  });
  test('저장: 불러오기 전 상태로 되돌릴 수 있다', () => {
    pick(0, '로시');
    use(0, 'battle');
    saveAs('가');
    pick(0, '기본');
    use(0, 'combo');
    savedButton('가', 'load').click();
    same(steps(), '로시 배틀스킬');
    el('savedList').querySelector('[data-action="undo"]').click();
    same(steps(), '기본 연계스킬');
  });
  test('저장: 같은 이름은 한 번 더 눌러야 덮어쓴다', () => {
    pick(0, '로시');
    use(0, 'battle');
    saveAs('가');
    use(0, 'combo');
    saveAs('가');
    same(saved.length, 1);
    same(saved[0].cycle.length, 1);
    click('saveCycleBtn');
    same(saved.length, 1);
    same(saved[0].cycle.length, 2);
  });
  test('저장: 삭제는 한 번 더 눌러야 한다', () => {
    pick(0, '로시');
    saveAs('<b>가</b>');
    same(text('savedList').includes('<b>가</b>'), true); // 이름을 HTML로 해석하지 않는다
    savedButton('<b>가</b>', 'delete').click();
    same(saved.length, 1);
    savedButton('<b>가</b>', 'delete').click();
    loadSaved();
    same(saved.length, 0);
  });
  test('저장: 이름이나 팀이 없으면 저장하지 않는다', () => {
    saveAs('가');
    same(text('saveMessage'), '먼저 팀을 편성하세요.');
    pick(0, '로시');
    saveAs(' ');
    same(text('saveMessage'), '저장할 이름을 적으세요.');
    same(saved.length, 0);
  });
  test('저장: 깨진 저장값은 버리고 나머지는 남긴다', () => {
    for (const [broken, n] of [['{깨짐', 0], ['null', 0], ['{}', 0], ['[null,{"name":3},{"name":"가"},{"name":"나","team":[],"cycle":[]}]', 1]]) {
      localStorage.setItem(SAVED_KEY, broken);
      loadSaved();
      same(saved.length, n);
    }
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
