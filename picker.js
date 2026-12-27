/* 오퍼레이터와 장비를 고르는 화면. index.html보다 먼저 읽히고, 계산은 하지 않는다.
 * 원리: 위에는 채울 칸, 아래에는 목록이 있고, 고르면 다음 빈칸으로 넘어간다.
 * 그림: 그림/오퍼레이터/이름.webp, 그림/장비/이름.webp. 오퍼레이터 그림이 없으면 이름 첫 글자가 보인다.
 */
const SINGLE = '단일 장비'; // 세트가 없는 장비를 묶는 이름
const STATS = ['힘', '민첩', '지능', '의지', '주요 능력치', '보조 능력치'];
let groupBy = '속성'; // 오퍼레이터 목록을 묶는 기준. '속성' 또는 '직군'
let only = '';        // 나머지 기준으로 거르기
let query = '';       // 오퍼레이터 이름이나 태그 찾기
let gearQuery = '';   // 세트나 장비 이름 찾기
let pickForge = 0;    // 장비를 고를 때의 단조
let ultOnly = false;  // 궁충 장비가 있는 세트만 보기

// 태그를 만든다. on은 눌렀을 때 할 일, data-나 aria-로 시작하는 것은 속성, 나머지는 요소의 값이다.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'on') { if (v) e.addEventListener('click', v); }
    else if (k === 'style') e.style.cssText = v;
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}

// 한 번 본 그림은 바로 그려서, 목록을 다시 그릴 때 깜박이지 않게 한다
const seenImages = new Set();
function picture(folder, name, className = '') {
  const src = `그림/${folder}/${encodeURIComponent(name)}.webp`;
  const img = h('img', { alt: '', className, decoding: 'sync', loading: seenImages.has(src) ? 'eager' : 'lazy', src });
  img.addEventListener('load', () => seenImages.add(src));
  img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
  return img;
}

const infoOf = name => Object.hasOwn(OPERATORS, name) ? OPERATORS[name].정보 : undefined; // 커스텀 오퍼레이터와 '기본'은 없다
const elementColor = element => element ? `--el: var(--${element})` : '';
const face = name => h('span', { className: 'face', style: elementColor(infoOf(name)?.속성) }, h('i', {}, name[0]), infoOf(name) && picture('오퍼레이터', person(name)));
const seg = (items, now, on) => h('div', { className: 'seg' }, items.map(([v, t]) => h('button', { 'aria-pressed': v === now, on: () => on(v) }, t)));
const chips = (items, now, on) => h('div', { className: 'chips' }, items.map(([v, t]) => h('button', { className: 'chip', 'aria-pressed': v === now, on: () => on(v) }, t)));

// ===== 해시태그 =====
const tagsIn = (name, kind) => (infoOf(name) && OPERATORS[name].태그?.[kind] || []).map(t => t + (TAG_KINDS[kind].붙임 ?? ''));
const TAG_ELEMENT = { 연소: '열기', 동결: '냉기', 감전: '전기', 부식: '자연' };
const tagElement = tag => TAG_ELEMENT[tag] || ELEMENTS.find(e => tag.includes(e));
// 종류마다 한 줄. 태그를 누르면 onTag를 부른다
const tagRows = (name, onTag) => Object.keys(TAG_KINDS).filter(kind => tagsIn(name, kind).length).map(kind => h('div', { className: 'tag-row' },
  h('span', { className: 'tag-kind' }, TAG_KINDS[kind].제목),
  h('div', { className: 'pills' }, tagsIn(name, kind).map(t => h('button', {
    className: 'hashtag', style: elementColor(tagElement(t)), 'aria-label': `${t} 태그가 있는 오퍼레이터 찾기`, on: () => onTag(t) }, '#' + t)))));
// 이름이나 태그로 찾기. 이름과 헷갈리지 않게 태그는 두 글자부터, 또는 #을 붙였을 때 찾는다
function matchOp(name, text) {
  const word = text.trim().replace(/^#\s*/, '');
  const byTag = text.trim().startsWith('#');
  if (!word) return true;
  if (!byTag && name.includes(word)) return true;
  const tag = TAG_ALIASES[word] ?? word;
  return (byTag || word.length > 1) && Object.keys(TAG_KINDS).some(kind => tagsIn(name, kind).some(t => t.includes(tag)));
}

// ===== 길게 누르기 =====
const HOLD_MS = 450;
let held = false; // 길게 눌러 설명을 연 뒤, 손을 뗄 때 생기는 클릭을 막는다
document.addEventListener('pointerdown', () => { held = false; }, true);
document.addEventListener('click', e => {
  if (!held || e.detail === 0) return; // 키보드로 누른 것은 막지 않는다
  held = false;
  e.preventDefault();
  e.stopPropagation();
}, true);
// 길게 누르거나 오른쪽 클릭하면 open을 부른다. 누른 채 움직이면(스크롤) 그만둔다.
function onHold(e, open) {
  let timer = 0, from = null;
  const stop = () => { clearTimeout(timer); timer = 0; };
  e.classList.add('hold');
  e.addEventListener('pointerdown', ev => {
    stop();
    if (ev.button !== 0) return;
    from = ev;
    timer = setTimeout(() => { timer = 0; held = true; open(); }, HOLD_MS);
  });
  e.addEventListener('pointermove', ev => { if (timer && Math.hypot(ev.clientX - from.clientX, ev.clientY - from.clientY) > 10) stop(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(type, stop);
  e.addEventListener('contextmenu', ev => {
    ev.preventDefault();
    if (timer) held = true; // 손가락으로 누르는 중에 브라우저가 먼저 알린 경우
    stop();
    if (!peek.open) open();
  });
  e.addEventListener('dragstart', ev => ev.preventDefault());
  return e;
}

// 선택창 위에도 뜨는 작은 설명창
const peek = document.getElementById('peek');
peek.addEventListener('click', e => { if (e.target === peek) peek.close(); });
function openPeek(title, ...body) {
  peek.setAttribute('aria-label', title);
  peek.replaceChildren(h('div', { className: 'peek-body' }, body), h('div', { className: 'peek-foot' }, h('button', { className: 'btn main', on: () => peek.close() }, '닫기')));
  if (!peek.open) peek.showModal();
  peek.firstChild.scrollTop = 0;
}
// 오퍼레이터의 해시태그. 태그를 누르면 그 태그로 거른 목록을 redraw로 보여준다
function peekTags(name, redraw) {
  const info = infoOf(name);
  const rows = tagRows(name, tag => { peek.close(); query = '#' + tag; redraw(); });
  openPeek(`${name} 해시태그`, h('div', { className: 'peek-head' }, face(name), h('div', {}, h('h2', {}, name), info && h('div', { className: 'hint' }, `${info.등급} ${info.속성} ${info.직군}`))),
    rows.length ? h('div', { className: 'hashtags' }, rows) : h('p', { className: 'hint' }, '등록된 해시태그가 없습니다.'));
}
const PEEK_SKILL = { heavy: '일반공격', battle: '배틀스킬', combo: '연계스킬', ult: '궁극기' };
function peekSkill(name, skill) {
  const op = infoOf(name) && OPERATORS[name];
  const level = document.getElementById('opInfoLevel').value;
  openPeek(`${name} ${SKILL_LABEL[skill]} 설명`, h('div', { className: 'peek-head' }, face(name), h('h2', {}, `${name} ${SKILL_LABEL[skill]}`)),
    op ? [skillCard(op, PEEK_SKILL[skill]), h('div', { className: 'hint' }, `수치는 스킬 레벨 ${level} 기준입니다. 레벨은 오퍼레이터 정보에서 바꿉니다.`)]
      : h('p', { className: 'hint' }, '등록된 스킬 설명이 없습니다.'));
}

// ===== 선택창 =====
const sheet = document.getElementById('sheet');
const openSheet = () => { if (!sheet.open) sheet.showModal(); };
const closeSheet = () => sheet.close();
sheet.addEventListener('close', () => { query = ''; only = ''; gearQuery = ''; });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

// 다시 그려도 보던 위치를 지킨다
function keepScroll(root, draw) {
  const parts = () => [...root.querySelectorAll('.sheet-body, .set-pane, .gear-pane, .chips')];
  const old = parts().map(e => [e.scrollTop, e.scrollLeft]);
  draw();
  parts().forEach((e, i) => { if (old[i]) [e.scrollTop, e.scrollLeft] = old[i]; });
}
const sheetTitle = text => h('div', { className: 'sheet-title' }, h('h2', {}, text), h('button', { className: 'btn', on: closeSheet }, '닫기'));

// ===== 오퍼레이터 목록 (팀 선택창과 정보 화면이 함께 쓴다) =====
// badge: 이름을 받아 초상화 위에 붙일 글을 돌려준다. redraw: 묶는 기준이나 필터를 바꿨을 때 부른다
function opCatalog({ names, onPick, badge = () => '', current = '' }, redraw) {
  const star = name => Number(infoOf(name).등급.slice(1));
  const known = names.filter(infoOf).sort((a, b) => star(b) - star(a) || a.localeCompare(b));
  const others = names.filter(n => !infoOf(n)); // 직접 만든 오퍼레이터
  const other = groupBy === '속성' ? '직군' : '속성';
  const tile = (name, sub) => onHold(h('button', {
    className: 'op' + (badge(name) || name === current ? ' on' : ''), on: () => onPick(name), 'data-name': name,
    'aria-label': infoOf(name) ? `${name}, ${infoOf(name).속성} ${infoOf(name).직군}` : name,
  }, badge(name) && h('span', { className: 'badge' }, badge(name)), face(name), h('b', {}, name), sub && h('small', {}, sub)), () => peekTags(name, redraw));
  const group = (title, list, sub, element) => list.length > 0 && h('section', { className: 'group', style: elementColor(element) },
    h('h3', {}, title, h('span', { className: 'hint' }, `${list.length}명`)), h('div', { className: 'group-grid' }, list.map(n => tile(n, sub(n)))));

  const body = h('div');
  const draw = () => {
    const match = n => matchOp(n, query);
    const found = known.filter(match);
    const custom = only ? [] : others.filter(match);
    const shown = found.filter(n => !only || infoOf(n)[other] === only);
    body.replaceChildren(
      h('div', { className: 'groups' }, (groupBy === '속성' ? ELEMENTS : CLASSES).map(k =>
        group(k, shown.filter(n => infoOf(n)[groupBy] === k), n => infoOf(n)[other], groupBy === '속성' && k)),
      shown.length + custom.length === 0 && h('p', { className: 'hint' }, '조건에 맞는 오퍼레이터가 없습니다. 검색어나 필터를 지워 보세요.')),
      h('div', { className: 'matrix' }, h('div', { className: 'col' }), CLASSES.map(c => h('div', { className: 'col' }, c)),
        ELEMENTS.map(e => [h('div', { className: 'rowname', style: elementColor(e) }, e),
          CLASSES.map(c => h('div', { className: 'cell' }, found.filter(n => infoOf(n).속성 === e && infoOf(n).직군 === c).map(n => tile(n))))])),
      group('커스텀', custom, () => '') || '');
  };
  draw();
  const search = h('input', { type: 'search', placeholder: '이름이나 #태그로 찾기', value: query, 'aria-label': '이름이나 태그로 찾기' });
  search.addEventListener('input', () => { query = search.value; draw(); });
  return h('div', {}, h('div', { className: 'op-tools' }, search,
    h('div', { className: 'by' }, seg([['속성', '속성별'], ['직군', '직군별']], groupBy, v => { groupBy = v; only = ''; redraw(); })),
    h('div', { className: 'by' }, chips([['', `모든 ${other}`], ...(other === '직군' ? CLASSES : ELEMENTS).map(x => [x, x])], only, v => { only = v; redraw(); }))), body);
}

// ===== 팀 선택창 =====
function teamSheet(at) {
  const presets = getOpPresets();
  const again = i => keepScroll(sheet, () => teamSheet(i));
  const put = (i, name) => {
    team[i] = { name, reduce: presets[name]?.hReduce || 0, potential: 0 };
    updateTeam();
  };
  const pick = name => {
    const used = team.findIndex(m => m.name === name);
    if (used >= 0) { put(used, ''); return again(used); } // 고른 사람을 다시 누르면 빠진다
    const same = team.findIndex(m => m.name && person(m.name) === person(name)); // 결(지혜)와 결(의지)는 서로 바꾼다
    put(same >= 0 ? same : at, name);
    const next = team.findIndex(m => !m.name);
    if (next < 0) return closeSheet();
    again(next);
  };
  sheet.replaceChildren(
    h('div', { className: 'sheet-top' }, sheetTitle('팀 편성'),
      h('div', { className: 'strip' }, team.map((m, i) => m.name
        ? onHold(h('button', { className: 'op' + (i === at ? ' now' : ''), on: () => again(i) }, face(m.name), h('b', {}, m.name)), () => peekTags(m.name, () => again(i)))
        : h('button', { className: 'empty' + (i === at ? ' now' : ''), 'aria-label': `${i + 1}번 빈칸`, on: () => again(i) }, String(i + 1))))),
    h('div', { className: 'sheet-body' }, opCatalog({
      names: Object.keys(presets), onPick: pick,
      badge: n => { const i = team.findIndex(m => m.name === n); return i < 0 ? '' : String(i + 1); },
    }, () => again(at))),
    h('div', { className: 'sheet-foot' },
      h('div', { className: 'hint' }, team[at].name ? `${team[at].name} 자리를 바꿉니다. 고른 오퍼레이터를 다시 누르면 빠집니다.` : `${at + 1}번 자리를 고르세요.`, ' 길게 누르면 해시태그가 나옵니다.'),
      h('button', { className: 'btn main', on: closeSheet }, '완료')));
  openSheet();
}

// ===== 장비 =====
const gearIn = (set, part) => Object.entries(GEAR).filter(([, g]) => (g.세트 || SINGLE) === set && (!part || g.부위 === part)).map(([n]) => n);
const setNames = () => [...Object.keys(SETS), SINGLE];

// 세트효과를 한 줄씩. 강조할 말은 노란색으로 감싼다
function setText(name) {
  const set = SETS[name];
  if (!set) return ['세트효과가 없는 장비입니다. 궁충은 세트 장비보다 조금 높습니다.'];
  const words = [...(set.강조 ?? [])].sort((a, b) => b.length - a.length); // 긴 말부터 찾는다
  const split = (text, i = 0) => i === words.length ? [text]
    : text.split(words[i]).flatMap((t, k) => [...(k ? [h('mark', {}, words[i])] : []), ...split(t, i + 1)]);
  return set.효과.map(t => split(t));
}
const splitOption = text => { const [, label, value] = text.match(/^(.*?)\s*([+-]?[\d.]+%?)$/) || [0, text, '']; return { label, value }; };

// 이 옵션이 오퍼레이터의 주 능력치면 '주', 부 능력치면 '부'. op는 오퍼레이터의 '정보'
const statRole = (label, op) => !op ? '' : [op.주요능력치, '주요 능력치'].includes(label) ? '주' : [op.보조능력치, '보조 능력치'].includes(label) ? '부' : '';

// 장비가 오퍼레이터에게 맞는 정도. 주와 부 모두 3, 주만 2, 부만 1, 없으면 0
function gearFit(gear, op) {
  const roles = gear.옵션.map(o => statRole(splitOption(o).label, op));
  return roles.includes('주') * 2 + roles.includes('부');
}
// 잘 맞는 장비가 앞. 같으면 주 능력치가 높은 것이 앞
function byFit(op) {
  const main = g => Math.max(0, ...g.옵션.map(splitOption).filter(o => statRole(o.label, op) === '주' && !o.value.includes('%')).map(o => Number(o.value)));
  return (a, b) => gearFit(b, op) - gearFit(a, op) || main(b) - main(a);
}

const isStat = o => STATS.includes(o.label);
const statPills = (g, op) => h('span', { className: 'pills' }, g.옵션.map(splitOption).filter(isStat).map(o => {
  const role = statRole(o.label, op);
  return h('span', { className: 'pill' + (role ? ' fit' : '') }, role && h('i', {}, role), `${o.label} ${o.value}`);
}));

function gearCard(name, { op, forge, picked, on, showSet }) {
  const g = GEAR[name];
  return h(on ? 'button' : 'div', { className: 'gear' + (picked ? ' on' : ''), on, 'data-gear': name },
    h('span', { className: 'gear-top' }, picture('장비', name, 'icon'), h('span', {}, h('b', {}, name), statPills(g, op))),
    h('span', { className: 'stats' },
      showSet && h('span', {}, `${g.세트 || SINGLE}, Lv.${g.레벨}`),
      g.옵션.map(splitOption).filter(o => !isStat(o)).map(o => h('span', {}, o.label, h('em', {}, o.value))),
      g.궁충 && h('span', { className: 'ult' }, `궁극기 충전 효율 (${forge}단조)`, h('em', {}, `+${g.궁충[forge]}%`)),
      g.메모 && h('span', {}, '※ ' + g.메모)));
}

// 부위마다 장비가 몇 개이고 가장 높은 능력치가 무엇인지. 예) 방어구 2개 [민첩] [지능]
function partSummary(set, op) {
  return h('span', { className: 'parts' }, [...new Set(PARTS)].map(part => {
    const names = gearIn(set, part);
    const count = {};
    for (const n of names) {
      const stat = GEAR[n].옵션.map(splitOption).find(isStat)?.label; // 옵션은 높은 능력치부터 적혀 있다
      if (stat) count[stat] = (count[stat] || 0) + 1;
    }
    const stats = Object.entries(count).sort((a, b) => STATS.indexOf(a[0]) - STATS.indexOf(b[0]));
    return names.length > 0 && h('span', {}, h('small', {}, `${part} ${names.length}개`), h('span', { className: 'pills' }, stats.map(([stat, n]) => {
      const role = statRole(stat, op);
      return h('span', { className: 'pill' + (role ? ' fit' : '') }, role && h('i', {}, role), stat + (n > 1 ? ` ${n}` : ''));
    })));
  }));
}

function setButton(name, now, on, op) {
  const ult = gearIn(name).filter(n => GEAR[n].궁충).length;
  return h('button', { className: 'set' + (now ? ' now' : ''), on, 'data-set': name },
    h('span', { className: 'set-head' }, h('b', {}, name), h('span', { className: ult ? 'hi' : '' }, ult ? `궁충 장비 ${ult}개` : '궁충 장비 없음')),
    setText(name).map(t => h('p', {}, t)), partSummary(name, op));
}
const forgeSeg = (now, on) => seg([0, 1, 2, 3].map(n => [n, `${n}단조`]), now, on);

// 장비 한 칸. 장착 칸과 선택창 위쪽에서 쓴다
function gearSlot(gear, label, { op, now, pills, on, data = {} }) {
  const g = GEAR[gear.name];
  return h('button', { className: 'pslot' + (g ? '' : ' blank') + (now ? ' now' : ''), on, ...data },
    g && picture('장비', gear.name, 'icon'),
    h('span', {}, h('small', {}, label, g?.궁충 && pills && h('span', { className: 'hi' }, ` ${gear.level}단조, 궁충 +${g.궁충[gear.level]}%`)),
      h('b', {}, g ? gear.name : '고르기'), g && pills && statPills(g, op)));
}

// 장비 선택창: 세트 → 장비. at은 장착 칸(top, glove, part1, part2), set은 고른 세트 이름(아직이면 null)
function gearSheet(name, at, set) {
  const g = myGearOf(name);
  const op = infoOf(name);
  const part = MY_SLOTS.find(([id]) => id === at)[1];
  const again = (a, s, toTop) => {
    keepScroll(sheet, () => gearSheet(name, a, s));
    if (toTop) for (const e of sheet.querySelectorAll('.sheet-body, .gear-pane')) e.scrollTop = 0;
  };
  const put = value => {
    myGear[name] = { ...g, [at]: value };
    saveMyGear();
    renderMyGear();
    renderCycleAndResult();
  };
  const choose = n => {
    if (gearQuery) { gearQuery = ''; set = GEAR[n].세트 || SINGLE; } // 이름으로 찾아 골랐으면 그 세트로 이어서 고른다
    if (g[at].name === n) { put({ name: '', level: 0 }); return again(at, set); } // 고른 장비를 다시 누르면 빠진다
    put({ name: n, level: pickForge });
    const next = MY_SLOTS.find(([id]) => !myGearOf(name)[id].name)?.[0];
    again(next ?? at, set, !!next);
  };
  const setForge = v => {
    pickForge = v;
    if (g[at].name) put({ ...g[at], level: v }); // 이미 고른 칸이면 그 장비의 단조를 바꾼다
    again(at, set);
  };
  const forge = g[at].name ? g[at].level : pickForge;
  const worn = MY_SLOTS.map(([id]) => GEAR[g[id].name]?.세트).filter(Boolean);
  const count = n => worn.filter(x => x === n).length;
  const active = [...new Set(worn)].filter(n => count(n) >= SET_COUNT);
  // 세트 목록. 찾는 말이 있으면 이름이 맞는 세트와, 다른 세트에 있는 이름이 맞는 장비를 보여준다
  const setList = h('div');
  const drawSets = () => {
    const plain = s => s.replace(/[\s.]/g, '').toLowerCase(); // 띄어쓰기는 무시한다
    const word = plain(gearQuery);
    const all = setNames().filter(n => gearIn(n, part).length);
    const sets = all.filter(n => plain(n).includes(word) && (!ultOnly || SETS[n]?.궁충 || gearIn(n).some(x => GEAR[x].궁충)));
    const gears = !word ? [] : all.filter(n => !plain(n).includes(word)).flatMap(n => gearIn(n, part)).filter(n => plain(n).includes(word) && (!ultOnly || GEAR[n].궁충));
    setList.replaceChildren(...sets.map(n => setButton(n, n === set, () => again(at, n, true), op)),
      ...(gears.length ? [h('p', { className: 'hint' }, `이름이 맞는 ${part} ${gears.length}개`),
        h('div', { className: 'gears' }, gears.map(n => gearCard(n, { op, forge, picked: g[at].name === n, showSet: true, on: () => choose(n) })))] : []),
      ...(sets.length + gears.length ? [] : [h('p', { className: 'hint' }, `이름이 맞는 세트나 ${part}이(가) 없습니다. 검색어나 필터를 지워 보세요.`)]));
  };
  drawSets();
  const search = h('input', { type: 'search', placeholder: '세트나 장비 이름으로 찾기', value: gearQuery, 'aria-label': '세트나 장비 이름으로 찾기' });
  search.addEventListener('input', () => { gearQuery = search.value; drawSets(); });
  const list = set ? gearIn(set, part).sort((a, b) => !!GEAR[b].궁충 - !!GEAR[a].궁충 || byFit(op)(GEAR[a], GEAR[b])) : [];

  sheet.replaceChildren(
    h('div', { className: 'sheet-top' }, sheetTitle(`${name}의 장비`),
      h('div', { className: 'strip' }, MY_SLOTS.map(([id, , label]) => gearSlot(g[id], label, { now: id === at, on: () => again(id, set, true) })))),
    h('div', { className: 'sheet-body gear-body' }, h('div', { className: 'panes' + (set ? ' picked' : '') },
      h('div', { className: 'set-pane' },
        search,
        h('div', { className: 'bar', style: 'margin-top: 8px' }, h('button', { className: 'chip', 'aria-pressed': ultOnly, on: () => { ultOnly = !ultOnly; again(at, set); } }, '궁충이 있는 세트만')),
        setList),
      h('div', { className: 'gear-pane' }, set ? [
        h('div', { className: 'bar' }, h('button', { className: 'btn back', on: () => again(at, null, true) }, '세트 다시 고르기'), forgeSeg(forge, setForge)),
        h('div', { className: 'effect' }, h('b', {}, set + (SETS[set] ? ` (${count(set)}/${SET_COUNT})` : '')), setText(set).map(t => h('p', {}, t))),
        list.length ? [
          h('p', { className: 'hint', style: 'margin: 0 0 8px' }, `${part} ${list.length}개. ` + (op ? `${name}의 능력치는 주 ${op.주요능력치}, 부 ${op.보조능력치}입니다.` : '')),
          h('div', { className: 'gears' }, list.map(n => gearCard(n, { op, forge, picked: g[at].name === n, on: () => choose(n) }))),
        ] : h('p', {}, `이 세트에는 ${part}이(가) 없습니다. 다른 세트를 고르세요.`),
      ] : h('p', { className: 'hint' }, '먼저 왼쪽에서 세트를 고르세요.')))),
    h('div', { className: 'sheet-foot' },
      h('div', {}, h('b', { className: 'hi' }, `궁충 +${short(gearPct(g))}%`), h('br'),
        active.length ? `${active.join(', ')} 세트효과 켜짐` : `세트효과 없음 (같은 세트 ${SET_COUNT}개 필요)`),
      h('button', { className: 'btn main', on: closeSheet }, '완료')));
  openSheet();
}

// ===== 장비 목록 탭 =====
const ALL_GEAR = '모든 장비';
let listSet = ''; // 고른 세트. ''이면 아직 고르지 않음
let listForge = 0;

function renderGearList() {
  const [part, option] = ['listPart', 'listOption'].map(id => document.getElementById(id).value);
  const match = n => (!part || GEAR[n].부위 === part) && (!option || gearOptions(GEAR[n]).includes(option));
  const inSet = set => (set === ALL_GEAR ? Object.keys(GEAR) : gearIn(set)).filter(match);
  const go = set => () => {
    listSet = set;
    renderGearList();
    const page = document.getElementById('modeList');
    if (page.getBoundingClientRect().top < 0) page.scrollIntoView();
  };
  const found = listSet ? inSet(listSet) : [];
  document.getElementById('gearCount').textContent = `(${inSet(ALL_GEAR).length}개)`;
  const view = document.getElementById('gearCards');
  keepScroll(view, () => view.replaceChildren(h('div', { className: 'panes' + (listSet ? ' picked' : '') },
    h('div', { className: 'set-pane' },
      h('button', { className: 'set' + (listSet === ALL_GEAR ? ' now' : ''), on: go(ALL_GEAR), 'data-set': ALL_GEAR },
        h('span', { className: 'set-head' }, h('b', {}, ALL_GEAR), h('span', {}, `${inSet(ALL_GEAR).length}개`))),
      setNames().filter(n => inSet(n).length).map(n => setButton(n, n === listSet, go(n)))),
    h('div', { className: 'gear-pane' }, listSet ? [
      h('div', { className: 'bar' }, h('button', { className: 'btn back', on: go('') }, '세트 다시 고르기'), forgeSeg(listForge, v => { listForge = v; renderGearList(); })),
      listSet !== ALL_GEAR && h('div', { className: 'effect' }, h('b', {}, listSet), setText(listSet).map(t => h('p', {}, t))),
      found.length ? [...new Set(PARTS)].map(p => {
        const list = found.filter(n => GEAR[n].부위 === p);
        return list.length > 0 && [h('h3', { className: 'part-title' }, `${p} ${list.length}개`),
          h('div', { className: 'gears' }, list.map(n => gearCard(n, { forge: listForge, showSet: listSet === ALL_GEAR })))];
      }) : h('p', { className: 'hint' }, '조건에 맞는 장비가 없습니다. 부위나 옵션을 바꿔 보세요.'),
    ] : h('p', { className: 'hint' }, '왼쪽에서 세트를 고르세요.')))));
}
