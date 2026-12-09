/**
 * UI 일관성 회귀 가드 (docs/EP_UI_INTERACTION.md).
 *
 * src/shared/components/ui 밖에서 아래 패턴이 "파일별 기준치보다 늘어나면" 실패한다.
 *   rawButton      : <button>          → Button 사용
 *   rawTextInput   : 텍스트형 <input>  → Input / SearchField / FormField 사용
 *   fixedInset     : fixed inset-0      → Modal / Drawer 사용
 *   nativeDialog   : alert/confirm/prompt → showToast / useConfirmDialog / Modal 사용
 *   inlineHex      : .tsx 안의 hex 색  → Tailwind 클래스 / 의미 토큰 사용
 *   rawSelect      : <select>          → Select 사용
 *   rawChoice      : checkbox/radio <input> → Checkbox / Radio / RadioGroup 사용
 *
 * 기준치: scripts/ui-consistency-baseline.json (현재 남은 부채의 파일별 개수).
 * 의도된 예외: scripts/ui-consistency-exceptions.json — 기준치 안에서 "남겨 두기로 한" 개수와 사유(§4 도메인 셀,
 *   메뉴 역할, 외부 브랜드 색 등). 예외 개수가 실제 개수보다 많으면 실패한다(고쳤으면 예외도 줄인다).
 *   출력의 debt = 전체 − 의도된 예외.
 * 줄이는 것은 언제나 허용되며, 줄인 뒤 `--update`로 기준치를 낮춘다.
 * 합계는 파일에 저장하지 않는다(여러 PR이 동시에 기준치를 낮출 때 같은 줄 충돌 방지). 실행 결과에 출력된다.
 * 신규 파일의 기준치는 0이다. 기준치를 올리는 커밋은 리뷰에서 사유를 적는다.
 *
 *   npm run check:ui-consistency
 *   npm run check:ui-consistency -- --update      # 기준치를 현재 개수로 다시 쓴다
 *   npm run check:ui-consistency -- --self-test
 *   npm run check:ui-consistency -- --json         # 현재 파일별 개수(JSON)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const baselinePath = path.join(here, 'ui-consistency-baseline.json');
const exceptionsPath = path.join(here, 'ui-consistency-exceptions.json');

export const RULES = ['rawButton', 'rawTextInput', 'fixedInset', 'nativeDialog', 'inlineHex', 'rawSelect', 'rawChoice'];
const EXEMPT_DIRS = ['src/shared/components/ui/'];
const TEXT_INPUT_TYPES = new Set(['text', 'email', 'number', 'search', 'tel', 'password', 'url']);

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function isTestFile(rel) {
  return /\.(test|spec)\.(ts|tsx)$/.test(rel);
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'node_modules' || ent.name === 'dist') continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(ent.name)) {
      out.push(full);
    }
  }
  return out;
}

/** JSX 여는 태그의 끝(>) 인덱스. 중괄호·따옴표 안의 '>'(예: =>)는 무시한다. */
function tagEnd(text, start) {
  let depth = 0;
  let quote = null;
  for (let i = start + 1; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (depth === 0 && (ch === '"' || ch === "'")) {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
    } else if (ch === '>' && depth === 0) {
      return i;
    }
  }
  return text.length - 1;
}

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:"'`])\/\/[^\n]*/g, '$1');
}

export function countRaw(text, rel) {
  const src = stripComments(text);
  const isTsx = rel.endsWith('.tsx');
  const counts = Object.fromEntries(RULES.map((r) => [r, 0]));

  if (isTsx) {
    counts.rawButton = (src.match(/<button\b/g) || []).length;
    counts.rawSelect = (src.match(/<select\b/g) || []).length;

    const inputRe = /<input\b/g;
    let m;
    while ((m = inputRe.exec(src))) {
      const tag = src.slice(m.index, tagEnd(src, m.index) + 1);
      const typeMatch = tag.match(/\btype=["']([a-z-]+)["']/);
      const dynamicType = /\btype=\{/.test(tag);
      if (dynamicType || !typeMatch || TEXT_INPUT_TYPES.has(typeMatch[1])) counts.rawTextInput += 1;
      else if (typeMatch[1] === 'checkbox' || typeMatch[1] === 'radio') counts.rawChoice += 1;
    }

    const stringRe = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
    while ((m = stringRe.exec(src))) {
      const body = m[2];
      const tokens = body.split(/\s+/);
      if (tokens.includes('fixed') && tokens.includes('inset-0')) counts.fixedInset += 1;
    }

    counts.inlineHex = (src.match(/(?<=["'`\[(\s:,])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g) || []).length;
  }

  counts.nativeDialog = (src.match(/\bwindow\.(?:alert|confirm|prompt)\s*\(/g) || []).length;
  for (const name of ['alert', 'confirm', 'prompt']) {
    // 같은 이름의 지역 바인딩(useConfirmDialog 결과, 함수 파라미터 등)은 네이티브가 아니다.
    const localBinding = new RegExp(
      `(?:\\b(?:const|let|var|function)\\s+${name}\\b)|(?:[{,(]\\s*${name}\\s*[,})=:])|(?:\\b${name}\\s*:\\s*\\()`
    );
    if (localBinding.test(src)) continue;
    const bare = new RegExp(`(?<![.\\w$])${name}\\s*\\((?!\\s*\\{)`, 'g');
    counts.nativeDialog += (src.match(bare) || []).length;
  }

  return counts;
}

export function scan() {
  const result = {};
  for (const file of walk(path.join(root, 'src'))) {
    const rel = toPosix(path.relative(root, file));
    if (isTestFile(rel) || EXEMPT_DIRS.some((d) => rel.startsWith(d))) continue;
    const counts = countRaw(fs.readFileSync(file, 'utf8'), rel);
    const nonZero = Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
    if (Object.keys(nonZero).length > 0) result[rel] = nonZero;
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)));
}

export function compare(current, baseline) {
  const regressions = [];
  const improvements = [];
  const files = new Set([...Object.keys(current), ...Object.keys(baseline)]);
  for (const file of [...files].sort()) {
    for (const rule of RULES) {
      const now = current[file]?.[rule] ?? 0;
      const allowed = baseline[file]?.[rule] ?? 0;
      if (now > allowed) regressions.push({ file, rule, now, allowed });
      else if (now < allowed) improvements.push({ file, rule, now, allowed });
    }
  }
  return { regressions, improvements };
}

function totals(map) {
  const t = Object.fromEntries(RULES.map((r) => [r, 0]));
  for (const counts of Object.values(map)) for (const r of RULES) t[r] += counts[r] ?? 0;
  return t;
}

function loadExceptions() {
  if (!fs.existsSync(exceptionsPath)) return { reasons: {}, files: {} };
  const raw = JSON.parse(fs.readFileSync(exceptionsPath, 'utf8'));
  return { reasons: raw.reasons ?? {}, files: raw.files ?? {} };
}

/** 예외 검증: 사유 키가 정의돼 있고, 파일·규칙별 예외 합계가 현재 개수를 넘지 않아야 한다. */
export function validateExceptions(current, exceptions) {
  const problems = [];
  const intentional = Object.fromEntries(RULES.map((r) => [r, 0]));
  for (const [file, rules] of Object.entries(exceptions.files)) {
    for (const [rule, byReason] of Object.entries(rules)) {
      if (!RULES.includes(rule)) {
        problems.push(`${file}: 알 수 없는 규칙 ${rule}`);
        continue;
      }
      let sum = 0;
      for (const [reason, n] of Object.entries(byReason)) {
        if (!exceptions.reasons[reason]) problems.push(`${file} ${rule}: 정의되지 않은 사유 '${reason}'`);
        sum += n;
      }
      const now = current[file]?.[rule] ?? 0;
      if (sum > now) problems.push(`${file} ${rule}: 예외 ${sum}개 > 실제 ${now}개 — 고쳤다면 예외 기록도 줄이세요`);
      intentional[rule] += Math.min(sum, now);
    }
  }
  return { problems, intentional };
}

function loadBaseline() {
  const raw = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  return raw.files ?? {};
}

function writeBaseline(files) {
  const doc = {
    description:
      'UI 일관성 부채 기준치(파일별). scripts/check-ui-consistency.mjs가 이 값보다 늘어나면 실패한다. 줄였으면 `npm run check:ui-consistency -- --update`로 낮춘다. 신규 파일은 0이 기준이다.',
    rules: {
      rawButton: '<button> 대신 @/shared/components/ui/Button',
      rawTextInput: '텍스트형 <input> 대신 Input / SearchField / FormField + FORM_CONTROL_CLASS',
      fixedInset: 'fixed inset-0 오버레이 대신 Modal / Drawer',
      nativeDialog: 'alert/confirm/prompt 대신 showToast / useConfirmDialog / Modal',
      inlineHex: 'hex 색 대신 Tailwind 클래스(의미 토큰 brand/success/warning/danger/info)',
      rawSelect: '<select> 대신 @/shared/components/ui/Select',
      rawChoice: 'checkbox/radio <input> 대신 Checkbox / Radio / RadioGroup',
    },
    files,
  };
  fs.writeFileSync(baselinePath, `${JSON.stringify(doc, null, 2)}\n`);
}

function selfTest() {
  const c = (text, rel = 'src/x.tsx') => countRaw(text, rel);
  const assert = (cond, msg) => {
    if (!cond) throw new Error(`self-test failed: ${msg}`);
  };
  assert(c('<button onClick={() => a > b}>x</button>').rawButton === 1, 'raw button');
  assert(c('<Button>x</Button>').rawButton === 0, 'shared Button not counted');
  assert(c('<input value={v} onChange={(e) => s(e.target.value)} />').rawTextInput === 1, 'input without type is text');
  assert(c('<input type="checkbox" onChange={() => x > 1} />').rawTextInput === 0, 'checkbox not text');
  assert(c('<input type="email" />').rawTextInput === 1, 'email is text');
  assert(c('<Input type="text" />').rawTextInput === 0, 'shared Input not counted');
  assert(c('<div className="fixed inset-0 z-50" />').fixedInset === 1, 'fixed inset-0');
  assert(c('<div className="inset-0 bg-black fixed" />').fixedInset === 1, 'order independent');
  assert(c('<div className="fixed top-0 inset-x-0" />').fixedInset === 0, 'inset-x-0 is not inset-0');
  assert(c("if (!window.confirm('삭제?')) return;").nativeDialog === 1, 'window.confirm');
  assert(c("alert('x'); prompt(`y`);").nativeDialog === 2, 'bare alert/prompt with literal');
  assert(c("const ok = await confirm({ title: 'x' });").nativeDialog === 0, 'useConfirmDialog call not native');
  assert(c('dialog.confirm("x"); confirmAction({})').nativeDialog === 0, 'methods/other names not native');
  assert(c('alert(err.message);\nalert(\n  msg\n);').nativeDialog === 2, 'bare alert with expression');
  assert(c('function run(confirm: (id: string) => void) { confirm(id); }', 'src/x.ts').nativeDialog === 0, 'parameter named confirm');
  assert(c("const confirm = useConfirmDialog();\nif (await confirm(opts)) {}").nativeDialog === 0, 'hook binding named confirm');
  assert(c("// alert('x')\n").nativeDialog === 0, 'comments ignored');
  assert(c("style={{ color: '#dc2626', background: '#fff' }}").inlineHex === 2, 'inline hex');
  assert(c('className="bg-[#123456]"').inlineHex === 1, 'arbitrary hex');
  assert(c('<a href="#section">').inlineHex === 0, 'anchor not hex');
  assert(c("const s = '#dc2626';", 'src/x.ts').inlineHex === 0, '.ts files not counted for hex');
  assert(c('<select value={v} onChange={(e) => s(e.target.value)}><option /></select>').rawSelect === 1, 'raw select');
  assert(c('<Select value={v}><option /></Select>').rawSelect === 0, 'shared Select not counted');
  assert(c('<input type="checkbox" checked={a} />').rawChoice === 1, 'raw checkbox');
  assert(c('<input type="radio" name="x" />').rawChoice === 1, 'raw radio');
  assert(c('<Checkbox label="x" /><input type="date" />').rawChoice === 0, 'shared Checkbox / date not counted');

  const { regressions, improvements } = compare(
    { 'a.tsx': { rawButton: 3 }, 'new.tsx': { fixedInset: 1 } },
    { 'a.tsx': { rawButton: 3, inlineHex: 2 } }
  );
  assert(regressions.length === 1 && regressions[0].file === 'new.tsx', 'new file regression');
  assert(improvements.length === 1 && improvements[0].rule === 'inlineHex', 'improvement detected');
  const exc = {
    reasons: { domain: '§4 셀' },
    files: { 'a.tsx': { rawButton: { domain: 2 } }, 'b.tsx': { rawButton: { nope: 1 } } },
  };
  const v = validateExceptions({ 'a.tsx': { rawButton: 3 }, 'b.tsx': { rawButton: 1 } }, exc);
  assert(v.intentional.rawButton === 3 && v.problems.length === 1 && v.problems[0].includes('nope'), 'undefined reason reported');
  const stale = validateExceptions({ 'a.tsx': { rawButton: 1 } }, { reasons: exc.reasons, files: { 'a.tsx': { rawButton: { domain: 2 } } } });
  assert(stale.problems.length === 1 && stale.problems[0].includes('예외 2개 > 실제 1개'), 'stale exception reported');
  console.log('check-ui-consistency: self-test ok');
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) {
    selfTest();
    return;
  }
  const current = scan();
  if (args.includes('--json')) {
    console.log(JSON.stringify(current, null, 2));
    return;
  }
  if (args.includes('--update')) {
    writeBaseline(current);
    console.log('check-ui-consistency: baseline updated', JSON.stringify(totals(current)));
    return;
  }
  const baseline = loadBaseline();
  const { regressions, improvements } = compare(current, baseline);
  if (regressions.length > 0) {
    console.error('check-ui-consistency: FAIL — 공용 UI 대신 새 raw 패턴이 추가되었습니다.');
    for (const r of regressions) {
      console.error(`  ${r.file}  ${r.rule}: ${r.now} (기준 ${r.allowed})`);
    }
    console.error('  → docs/EP_UI_INTERACTION.md의 공용 컴포넌트를 사용하세요. 의도한 예외라면 사유와 함께 기준치를 갱신하세요.');
    process.exit(1);
  }
  const { problems, intentional } = validateExceptions(current, loadExceptions());
  if (problems.length > 0) {
    console.error('check-ui-consistency: FAIL — scripts/ui-consistency-exceptions.json 이 실제와 맞지 않습니다.');
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  const t = totals(current);
  const debt = Object.fromEntries(RULES.map((r) => [r, t[r] - intentional[r]]));
  console.log(`check-ui-consistency: ok ${JSON.stringify(t)}`);
  console.log(`  의도된 예외 ${JSON.stringify(intentional)}`);
  console.log(`  남은 부채   ${JSON.stringify(debt)}`);
  if (improvements.length > 0) {
    console.log(`  ${improvements.length}개 항목이 기준치보다 줄었습니다. \`npm run check:ui-consistency -- --update\`로 기준치를 낮추세요.`);
  }
}

main();
