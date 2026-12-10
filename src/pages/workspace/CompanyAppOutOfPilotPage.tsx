import React from 'react';
import { Card } from '@/shared/components/ui/Card';
import { useNavigate } from 'react-router-dom';
import { useTranslate } from '@refinedev/core';
import { Lock } from 'lucide-react';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { Button } from '@/shared/components/ui/Button';
import { getPublishedCompanyApp, type PublishedCompanyAppId } from './publishedCompanyApps';

type Props = {
  appId: PublishedCompanyAppId;
};

/**
 * 시범 운영 범위(companyAppScope) 밖 앱의 URL 직접 진입 화면.
 * 앱 화면은 렌더하지 않고 안내만 보여 준다. 권한 거부(CompanyAppAccessDeniedPage)와 구분된다.
 */
export function CompanyAppOutOfPilotPage({ appId }: Props): React.JSX.Element {
  const translate = useTranslate();
  const navigate = useNavigate();
  const app = getPublishedCompanyApp(appId);

  return (
    <WorkPageFrame width="form" as="main" data-testid="company-app-out-of-pilot">
      <Card className="mx-auto max-w-md p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <Lock className="h-6 w-6" aria-hidden />
        </div>
        <h1 className="mt-4 text-lg font-bold text-slate-900">
          {translate('ep.access.outOfPilot.title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {translate('ep.access.outOfPilot.body', { appName: app.label })}
        </p>
        <div className="mt-6 flex justify-center">
          <Button variant="outline" onClick={() => navigate('/workspace')}>
            {translate('ep.access.outOfPilot.backHome')}
          </Button>
        </div>
      </Card>
    </WorkPageFrame>
  );
}
