/**
 * 공용 컨트롤 계약 — Select / Checkbox / Radio / RadioGroup / IconButton / ToggleButton / Button tone (soft·outline·solid·link)
 * 실행: npm run test:ui-controls
 */
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button, buttonVariantClass, BUTTON_SIZE_CLASSES } from './Button';
import { IconButton } from './IconButton';
import { ToggleButton, ToggleGroup } from './ToggleButton';
import { Select } from './Select';
import { Input } from './Input';
import { PasswordInput } from './PasswordInput';
import { SelectableCard, SelectableCardGroup, selectableCardStateClass } from './SelectableCard';
import { ButtonGroup } from './ButtonGroup';
import { ColorSwatch } from './ColorSwatch';
import { Badge } from './Badge';
import { CARD_SELECTED_TONE_CLASSES, ROW_SELECTED_TONE_CLASSES, SELECTED_TONE_CLASSES, MODULE_ACCENTS, accentScope } from './uiTone';
import { Checkbox, Radio, RadioGroup } from './Checkbox';
import { GHOST_TONE_CLASSES, PILL_SELECTED_TONE_CLASSES, UNDERLINE_SELECTED_TONE_CLASSES, LINK_TONE_CLASSES, OUTLINE_TONE_CLASSES, SOFT_TONE_CLASSES, SOLID_TONE_CLASSES, UI_TONES } from './uiTone';

const h = React.createElement;
const html = (el: React.ReactElement) => renderToStaticMarkup(el);

console.log('[test:ui-controls] start');

// --- Button: 기존 variant 는 tone 과 무관하게 그대로 ---
const outlinePlain = buttonVariantClass('outline');
assert.match(outlinePlain, /border-slate-200/);
assert.equal(buttonVariantClass('primary', 'danger'), buttonVariantClass('primary'), 'tone ignored for primary');
assert.equal(buttonVariantClass('outline', 'danger'), OUTLINE_TONE_CLASSES.danger, 'tone outline');
assert.equal(buttonVariantClass('soft'), SOFT_TONE_CLASSES.brand, 'soft defaults to brand');
for (const tone of UI_TONES) {
  assert.ok(SOFT_TONE_CLASSES[tone] && OUTLINE_TONE_CLASSES[tone], `tone classes for ${tone}`);
}
assert.ok(!html(h(Button, { variant: 'soft', tone: 'success' }, 'x')).includes('tone='), 'tone not forwarded to DOM');
assert.match(BUTTON_SIZE_CLASSES['icon-xs'], /w-7 h-7/);
assert.equal(buttonVariantClass('ghost'), buttonVariantClass('ghost', undefined), 'plain ghost unchanged');
assert.equal(buttonVariantClass('ghost', 'danger'), GHOST_TONE_CLASSES.danger, 'ghost danger = hover rose');
// solid / link + tone, inline size
assert.equal(buttonVariantClass('solid', 'neutral'), SOLID_TONE_CLASSES.neutral, 'solid neutral = dark');
assert.match(SOLID_TONE_CLASSES.neutral, /bg-slate-900/);
assert.equal(buttonVariantClass('solid'), SOLID_TONE_CLASSES.brand, 'solid defaults to brand');
assert.equal(buttonVariantClass('link', 'danger'), LINK_TONE_CLASSES.danger, 'link tone');
for (const tone of UI_TONES) {
  assert.ok(SOLID_TONE_CLASSES[tone] && LINK_TONE_CLASSES[tone], `solid/link classes for ${tone}`);
  assert.ok(!/\bbg-/.test(LINK_TONE_CLASSES[tone]), `link ${tone} has no background`);
}
assert.ok(!/\bh-\d/.test(BUTTON_SIZE_CLASSES.inline), 'inline size has no fixed height');
const linkHtml = html(h(Button, { variant: 'link', size: 'inline', tone: 'neutral' }, '더보기'));
assert.match(linkHtml, /type="button"/);
assert.match(linkHtml, /text-slate-500/);

// --- ToggleButton pill / underline ---
const pillOn = html(h(ToggleButton, { selected: true, appearance: 'pill', tone: 'info' }, '목록'));
assert.ok(pillOn.includes(PILL_SELECTED_TONE_CLASSES.info), 'pill selected = white on track');
const ulOff = html(h(ToggleButton, { selected: false, appearance: 'underline', role: 'tab' }, '품목'));
assert.match(ulOff, /border-b-2/);
assert.match(ulOff, /border-transparent/);
assert.match(ulOff, /aria-selected="false"/);
assert.ok(html(h(ToggleButton, { selected: true, appearance: 'underline' }, 'x')).includes(UNDERLINE_SELECTED_TONE_CLASSES.brand));
assert.match(html(h(ToggleGroup, { appearance: 'pill', 'aria-label': '보기' }, 'x')), /bg-slate-100/);

// --- Input: xs 밀집 크기 · fullWidth=false 이면 래퍼 폭 지정 ---
const xsInput = html(h(Input, { inputSize: 'xs', fullWidth: false, wrapperClassName: 'w-16', 'aria-label': '수량' }));
assert.match(xsInput, /h-7/);
assert.match(xsInput, /class="relative flex items-center w-16"/);
assert.match(html(h(Input, { 'aria-label': '이름' })), /relative flex items-center w-full/);

// --- IconButton: aria-label 필수, 아이콘 aria-hidden ---
const icon = html(h(IconButton, { 'aria-label': '삭제', icon: h('svg'), size: 'sm' }));
assert.match(icon, /aria-label="삭제"/);
assert.match(icon, /title="삭제"/);
assert.match(icon, /aria-hidden="true"/);
assert.match(icon, /w-9 h-9/);
assert.match(icon, /type="button"/);

// --- ToggleButton: pressed / tab selected ---
const pressed = html(h(ToggleButton, { selected: true }, '전체'));
assert.match(pressed, /aria-pressed="true"/);
assert.match(pressed, /bg-brand-600/);
const tab = html(h(ToggleButton, { selected: false, role: 'tab', count: 3 }, '대기'));
assert.match(tab, /role="tab"/);
assert.match(tab, /aria-selected="false"/);
assert.doesNotMatch(tab, /aria-pressed/);
assert.match(tab, /\(<!-- -->3<!-- -->\)|\(3\)/);
const group = html(h(ToggleGroup, { 'aria-label': '보기', role: 'tablist' }, h(ToggleButton, { selected: true, role: 'tab', appearance: 'segment' }, '표')));
assert.match(group, /role="tablist"/);
assert.match(group, /aria-label="보기"/);
assert.match(group, /rounded-lg/);

// --- Select: native + 크기 + 에러 ---
const sel = html(h(Select, { id: 's', selectSize: 'sm', hasError: true, defaultValue: 'a' }, h('option', { value: 'a' }, 'A')));
assert.match(sel, /<select[^>]*id="s"/);
assert.match(sel, /h-9/);
assert.match(sel, /aria-invalid="true"/);
assert.match(sel, /appearance-none/);
const selInline = html(h(Select, { fullWidth: false }, h('option', null, 'x')));
assert.match(selInline, /inline-flex/);

// --- Checkbox / Radio: 라벨·설명 연결 ---
const cb = html(h(Checkbox, { id: 'c1', label: '동의', description: '필수 항목', defaultChecked: true }));
assert.match(cb, /type="checkbox"/);
assert.match(cb, /<label[^>]*for="c1"/);
assert.match(cb, /aria-describedby="c1-desc"/);
assert.match(cb, /id="c1-desc"/);
assert.match(cb, /accent-brand-600/);
const bare = html(h(Checkbox, { 'aria-label': '선택' }));
assert.doesNotMatch(bare, /<label/);
assert.match(bare, /aria-label="선택"/);
const disabled = html(h(Radio, { label: 'A', disabled: true }));
assert.match(disabled, /type="radio"/);
assert.match(disabled, /disabled=""/);
assert.match(disabled, /cursor-not-allowed/);
const rg = html(
  h(RadioGroup, {
    name: 'mode',
    value: 'b',
    onChange: () => {},
    'aria-label': '모드',
    options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ],
  })
);
assert.match(rg, /role="radiogroup"/);
assert.equal((rg.match(/type="radio"/g) || []).length, 2);
assert.equal((rg.match(/checked=""/g) || []).length, 1);

// --- module 액센트 tone ---
for (const tone of UI_TONES) {
  assert.ok(CARD_SELECTED_TONE_CLASSES[tone] && ROW_SELECTED_TONE_CLASSES[tone], `card/row classes for ${tone}`);
}
assert.match(buttonVariantClass('solid', 'module'), /bg-module-600/);
const accentBtn = html(h(Button, { variant: 'solid', accent: 'teal' }, '저장'));
assert.match(accentBtn, /data-accent="teal"/, 'accent prop sets data-accent');
assert.match(accentBtn, /bg-module-600/, 'accent implies tone=module');
assert.ok(!html(h(Button, { variant: 'solid' }, 'x')).includes('data-accent'), 'no accent attr by default');
assert.match(html(h(Button, { variant: 'solid', tone: 'neutral', accent: 'cyan' }, 'x')), /bg-slate-900/, 'explicit tone wins over accent');
assert.match(html(h(ToggleButton, { selected: true, accent: 'cyan' }, 'x')), /bg-module-600/);
assert.deepEqual(accentScope('teal'), { 'data-accent': 'teal' });
assert.deepEqual(accentScope(undefined), {});
assert.ok(MODULE_ACCENTS.includes('teal') && MODULE_ACCENTS.includes('cyan') && MODULE_ACCENTS.includes('slate'));
// index.css 에 모든 액센트 스코프가 있다
{
  const fs = await import('node:fs');
  const css = fs.readFileSync(new URL('../../../index.css', import.meta.url), 'utf8');
  for (const a of MODULE_ACCENTS) assert.ok(css.includes(`[data-accent="${a}"]`), `css scope for ${a}`);
  assert.match(css, /--color-module-600: var\(--ep-module-600\)/);
}

// --- Button xl / xs / inverse / translucent ---
assert.match(BUTTON_SIZE_CLASSES.xl, /text-lg/);
assert.match(BUTTON_SIZE_CLASSES.xs, /h-7/);
assert.match(buttonVariantClass('inverse'), /bg-white text-slate-900/);
assert.match(buttonVariantClass('translucent'), /bg-white\/20 text-white/);

// --- SelectableCard ---
const cardIdle = html(h(SelectableCard, null, '내용'));
assert.match(cardIdle, /type="button"/);
assert.ok(!cardIdle.includes('aria-pressed'), 'no state attrs without selected');
assert.match(cardIdle, /border-slate-200/);
const cardOn = html(h(SelectableCard, { selected: true }, '내용'));
assert.match(cardOn, /aria-pressed="true"/, 'toggle by default');
assert.ok(cardOn.includes(CARD_SELECTED_TONE_CLASSES.brand), 'soft brand selected');
const radioCard = html(h(SelectableCard, { selected: false, selectionMode: 'radio' }, 'a'));
assert.match(radioCard, /role="radio"/);
assert.match(radioCard, /aria-checked="false"/);
assert.match(html(h(SelectableCard, { selected: true, selectionMode: 'checkbox' }, 'a')), /role="checkbox"[^>]*aria-checked="true"/);
assert.match(html(h(SelectableCard, { selected: true, selectionMode: 'current', appearance: 'row' }, 'a')), /aria-current="page"/);
assert.ok(!html(h(SelectableCard, { selected: false, selectionMode: 'current' }, 'a')).includes('aria-current'));
assert.ok(!html(h(SelectableCard, { selected: true, selectionMode: 'none' }, 'a')).includes('aria-'), 'none = visual only');
assert.match(html(h(SelectableCard, { disabled: true }, 'a')), /disabled=""/);
assert.equal(
  selectableCardStateClass('row', true, 'neutral', 'solid'),
  SELECTED_TONE_CLASSES.neutral,
  'solid row = selected tone'
);
assert.equal(selectableCardStateClass('plain', true, 'brand', 'soft'), '', 'plain has no visual state');
assert.match(html(h(SelectableCard, { selected: true, accent: 'teal' }, 'a')), /data-accent="teal"[\s\S]*border-module-500/);
assert.match(html(h(SelectableCardGroup, { 'aria-label': '옵션' }, h(SelectableCard, { selectionMode: 'radio', selected: true }, 'a'))), /role="radiogroup"/);

assert.equal(selectableCardStateClass('flush', false, 'brand', 'soft'), 'enabled:hover:bg-slate-50');
assert.ok(!html(h(SelectableCard, { appearance: 'flush' }, 'a')).includes('min-h-[44px]'), 'flush has no min height');
const accentCb = html(h(Checkbox, { accent: 'teal', 'aria-label': '완료' }));
assert.match(accentCb, /data-accent="teal"/);
assert.match(accentCb, /accent-module-600/);
assert.match(html(h(Checkbox, { 'aria-label': '완료' })), /accent-brand-600/);

// --- ToggleButton circle ---
const circleOn = html(h(ToggleButton, { selected: true, appearance: 'circle', tone: 'neutral' }, '월'));
assert.match(circleOn, /rounded-full/);
assert.match(circleOn, /h-11 w-11/);
assert.match(circleOn, /bg-slate-900/);
assert.match(html(h(ToggleButton, { selected: false, appearance: 'circle' }, '화')), /border-slate-200 bg-white/);

// --- Select ghost ---
const ghostSel = html(h(Select, { variant: 'ghost', 'aria-label': '부서' }, h('option', { value: 'a' }, 'A')));
assert.match(ghostSel, /bg-transparent/);
assert.match(ghostSel, /border-transparent/);
assert.ok(!ghostSel.includes('bg-slate-50'), 'ghost has no field bg');

// --- Input highlight / rightSlot, PasswordInput ---
const hi = html(h(Input, { highlight: true, 'aria-label': '단가' }));
assert.match(hi, /border-warning-400 bg-warning-50/);
assert.ok(!hi.includes('bg-slate-50'), 'highlight replaces field bg');
const pw = html(h(PasswordInput, { 'aria-label': '비밀번호' }));
assert.match(pw, /type="password"/);
assert.match(pw, /aria-label="비밀번호 보기"/);
assert.match(pw, /aria-pressed="false"/);
assert.match(html(h(PasswordInput, { visible: true, 'aria-label': '비밀번호' })), /type="text"[\s\S]*비밀번호 숨기기/);

// --- ButtonGroup / ColorSwatch / Badge onRemove ---
assert.match(html(h(ButtonGroup, { 'aria-label': '날짜 이동' }, h(Button, { variant: 'ghost' }, '오늘'))), /role="group"[^>]*divide-x/);
const sw = html(h(ColorSwatch, { color: 'rgb(1, 2, 3)', selected: true, 'aria-label': '파랑' }));
assert.match(sw, /aria-pressed="true"/);
assert.match(sw, /background-color:rgb\(1, 2, 3\)/);
assert.match(sw, /scale-110/);
const chip = html(h(Badge, { variant: 'brand', onRemove: () => {} }, '태그'));
assert.match(chip, /aria-label="태그 제거"/);
assert.ok(!html(h(Badge, { variant: 'brand' }, '태그')).includes('<button'), 'no remove button by default');

console.log('✓ [test:ui-controls] passed');
