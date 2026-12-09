import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');

async function runTests() {
  console.log('Running Cloudflare & AdSlotPlaceholder verification tests...');

  // 1. Cloudflare Pages SPA configuration verification
  const redirectsPath = join(root, 'public/_redirects');
  assert.ok(existsSync(redirectsPath), 'public/_redirects file must exist');
  const redirectsContent = readFileSync(redirectsPath, 'utf8').trim();
  assert.ok(
    !redirectsContent.includes('/* /index.html 200'),
    'public/_redirects must NOT contain "/* /index.html 200" (causes Cloudflare error 100324: infinite loop)'
  );
  // Cloudflare Pages natively falls back to index.html for SPAs when 404.html does not exist
  const custom404Path = join(root, 'public/404.html');
  assert.ok(
    !existsSync(custom404Path),
    'public/404.html must not exist so Cloudflare Pages enables native SPA fallback to index.html'
  );

  // 2. public/ads.txt verification
  const adsTxtPath = join(root, 'public/ads.txt');
  assert.ok(existsSync(adsTxtPath), 'public/ads.txt file must exist');
  const adsTxtContent = readFileSync(adsTxtPath, 'utf8');
  assert.match(
    adsTxtContent,
    /google\.com,\s*pub-\d+,\s*DIRECT,\s*f08c47fec0942fa0/,
    'public/ads.txt must contain standard Google AdSense direct seller entry'
  );
  assert.match(adsTxtContent, /#/, 'public/ads.txt must include helpful guide comments');

  // 3. AdSlotPlaceholder component CLS 0% defense
  const adComponentPath = join(root, 'src/components/ads/AdSlotPlaceholder.tsx');
  assert.ok(existsSync(adComponentPath), 'AdSlotPlaceholder.tsx must exist');
  const adComponentContent = readFileSync(adComponentPath, 'utf8');
  assert.match(
    adComponentContent,
    /h-64|min-h-64|minHeight/,
    'AdSlotPlaceholder must enforce fixed minimum height (h-64 / 256px) for CLS 0%'
  );
  assert.match(
    adComponentContent,
    /contain:\s*['"]layout style paint['"]/,
    'AdSlotPlaceholder must isolate CSS layout paint containment'
  );

  // 4. Placed only on Public Landing (고객/학부모 마이페이지 화면은 EP_apps에서 제거됨)
  const landingPath = join(root, 'src/core/public/PublicOrgLanding.tsx');
  const landingContent = readFileSync(landingPath, 'utf8');
  assert.match(
    landingContent,
    /<AdSlotPlaceholder/,
    'PublicOrgLanding must render AdSlotPlaceholder'
  );
  assert.equal(
    existsSync(join(root, 'src/modules/parent')),
    false,
    'src/modules/parent was removed; ad placement test must not depend on it'
  );

  // 5. Zero exposure outside the public landing: 앱 소스 전체를 스캔해 허용 목록 밖 사용을 막는다.
  const ALLOWED_AD_USERS = new Set([
    'src/core/public/PublicOrgLanding.tsx', // 유일한 노출 위치
    'src/components/ads/AdSlotPlaceholder.tsx', // 컴포넌트 정의
    'src/components/ads/AdSlotPlaceholder.test.ts', // 이 테스트
  ]);
  const offenders: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(name)) continue;
      const rel = relative(root, full).split(sep).join('/');
      if (ALLOWED_AD_USERS.has(rel)) continue;
      if (/AdSlotPlaceholder/i.test(readFileSync(full, 'utf8'))) offenders.push(rel);
    }
  };
  walk(join(root, 'src'));
  assert.deepEqual(
    offenders,
    [],
    `AdSlotPlaceholder must only appear on the public landing, found in: ${offenders.join(', ')}`
  );

  // 관리자 워크스페이스 레이아웃은 반드시 광고 없음 (존재하는 파일만 확인).
  for (const rel of ['src/components/layout/Header.tsx', 'src/components/layout/Layout.tsx']) {
    const full = join(root, rel);
    if (existsSync(full)) {
      assert.doesNotMatch(
        readFileSync(full, 'utf8'),
        /AdSlotPlaceholder/i,
        `Admin workspace file ${rel} must NOT contain AdSlotPlaceholder!`
      );
    }
  }

  console.log('Cloudflare & AdSlotPlaceholder tests passed successfully!');
}

void runTests();
