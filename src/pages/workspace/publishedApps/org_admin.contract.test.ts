/**
 * 게시 앱 계약: org_admin (조직 관리)
 * 실행: npx tsx src/pages/workspace/publishedApps/org_admin.contract.test.ts
 */
import { assertPublishedAppContract } from './assertPublishedAppContract';
import { getPublishedCompanyApp } from '../publishedCompanyApps';

const app = getPublishedCompanyApp('org_admin');
assertPublishedAppContract(app);
console.log('publishedApps/org_admin.contract.test.ts: ok');
