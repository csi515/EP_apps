import React from 'react';
import { StorageService } from '@/services/storage';
import {
  buildCompanyAppAccessInputFromStorageUser,
  canAccessCompanyApp,
} from './companyAppAccess';
import { CompanyAppAccessDeniedPage } from './CompanyAppAccessDeniedPage';
import { CompanyAppOutOfPilotPage } from './CompanyAppOutOfPilotPage';
import { isCompanyAppEnabled, type PublishedCompanyAppId } from './publishedCompanyApps';

type Props = {
  appId: PublishedCompanyAppId;
  children: React.ReactNode;
};

/**
 * URL 직접 입력 차단 — 런처와 동일한 앱 접근 규칙.
 * 시범 운영 범위 밖이면 앱을 렌더하지 않고 '시범 운영 범위 밖' 안내, 권한 거부 시 권한 안내 화면.
 */
export function CompanyAppAccessGate({
  appId,
  children,
}: Props): React.JSX.Element {
  if (!isCompanyAppEnabled(appId)) {
    return <CompanyAppOutOfPilotPage appId={appId} />;
  }

  const activeUser = StorageService.getActiveUser();
  const access = buildCompanyAppAccessInputFromStorageUser(activeUser);

  if (canAccessCompanyApp(appId, access)) {
    return <>{children}</>;
  }

  return <CompanyAppAccessDeniedPage appId={appId} />;
}
