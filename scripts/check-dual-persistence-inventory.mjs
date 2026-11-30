/**
 * capabilities 이중 영속(localStorage·데모/오프라인 env) 인벤토리 계약.
 * 실행: npm run test:dual-persistence-inventory
 *
 * allowlist:
 * - dataSoTPaths: 업무 데이터 이중 영속 (축소·금지 대상)
 * - uxPreferencePaths: UX 선호 캐시 (SoT 아님, 스캔 예외로 허용)
 * - paths: 하위 호환 합집합 (없으면 data+ux에서 유도)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const allowlistPath = path.join(__dirname, 'dual-persistence-allowlist.json');

const LOCAL_STORAGE_RE = /\blocalStorage\b/;
const VITE_DEMO_RE = /VITE_[A-Z0-9_]*DEMO[A-Z0-9_]*/i;
const VITE_OFFLINE_RE = /VITE_[A-Z0-9_]*OFFLINE[A-Z0-9_]*/i;

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function isTestFile(rel) {
  return /\.test\.(ts|tsx)$/.test(rel) || /\.spec\.(ts|tsx)$/.test(rel);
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

function matchesDualPersistence(text) {
  return LOCAL_STORAGE_RE.test(text) || VITE_DEMO_RE.test(text) || VITE_OFFLINE_RE.test(text);
}

function scanCapabilities() {
  const capDir = path.join(root, 'src/capabilities');
  const paths = [];
  for (const file of walk(capDir)) {
    const rel = toPosix(path.relative(root, file));
    if (isTestFile(rel)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (matchesDualPersistence(text)) paths.push(rel);
  }
  return [...new Set(paths)].sort();
}

function loadAllowlist() {
  const raw = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
  const dataSoT = [...new Set((raw.dataSoTPaths ?? []).map(toPosix))];
  const uxPref = [...new Set((raw.uxPreferencePaths ?? []).map(toPosix))];
  const legacy = [...new Set((raw.paths ?? []).map(toPosix))];
  const allowed = [...new Set([...dataSoT, ...uxPref, ...legacy])].sort();
  return { dataSoT, uxPref, allowed };
}

function main() {
  const found = scanCapabilities();
  const { dataSoT, uxPref, allowed } = loadAllowlist();
  const allowedSet = new Set(allowed);
  const uxSet = new Set(uxPref);
  const dataSet = new Set(dataSoT.length > 0 ? dataSoT : allowed.filter((p) => !uxSet.has(p)));
  const novel = found.filter((p) => !allowedSet.has(p));
  const stale = allowed.filter((p) => !found.includes(p));

  console.log(`dual-persistence inventory: ${found.length} path(s)`);
  console.log(`  dataSoT allowlisted: ${dataSet.size} · uxPreference: ${uxSet.size}`);
  for (const p of found) {
    let tag = 'NEW';
    if (uxSet.has(p)) tag = 'ux-preference';
    else if (dataSet.has(p) || allowedSet.has(p)) tag = 'data-sot';
    console.log(`  [${tag}] ${p}`);
  }

  if (stale.length > 0) {
    console.warn(`\nStale allowlist entries (no longer match scan): ${stale.length}`);
    for (const p of stale) console.warn(`  ${p}`);
  }

  if (novel.length > 0) {
    console.error(`\ncheck-dual-persistence-inventory: FAIL — ${novel.length} new path(s)`);
    process.exit(1);
  }

  // data SoT 경로에 inventory/task_pipeline 서버 쓰기 우회가 새로 들어오면 별도 계약이 막는다.
  // 여기서는 UX 캐시가 dataSoT에 섞이지 않았는지만 검사.
  for (const p of uxSet) {
    if (dataSet.has(p)) {
      console.error(`uxPreferencePaths must not also be listed in dataSoTPaths: ${p}`);
      process.exit(1);
    }
  }

  console.log('check-dual-persistence-inventory: ok');
}

main();
