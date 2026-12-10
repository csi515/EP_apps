import React from 'react';
import { CompanyAppOutOfPilotPage } from './CompanyAppOutOfPilotPage';
import { isPlatformFeatureEnabled } from './publishedCompanyApps';
import type { PlatformFeatureId } from './companyAppScope';

type Props = {
  featureId: PlatformFeatureId;
  children: React.ReactNode;
};

/**
 * 시범 운영 범위 밖 플랫폼 기능(전자결재·재고)의 전용 라우트 게이트.
 * 범위 밖이면 기능 화면을 렌더하지 않고 "시범 운영 범위 밖" 안내만 보여 준다.
 */
export function PilotPlatformFeatureGate({ featureId, children }: Props): React.JSX.Element {
  if (!isPlatformFeatureEnabled(featureId)) {
    return <CompanyAppOutOfPilotPage featureId={featureId} />;
  }
  return <>{children}</>;
}
