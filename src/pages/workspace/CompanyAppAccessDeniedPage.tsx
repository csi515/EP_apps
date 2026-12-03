import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslate } from '@refinedev/core';
import { ShieldOff } from 'lucide-react';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { Button } from '@/shared/components/ui/Button';
import { StorageService } from '@/services/storage';
import { canManageRoles } from '@/domain/permissions';
import {
  getPublishedCompanyApp,
  listAssignablePublishedApps,
  type PublishedCompanyAppId,
} from './publishedCompanyApps';
import { buildStaffAccessPath } from './staffAccess/staffAccessNav';

type Props = {
  appId: PublishedCompanyAppId;
};

/** URL 직접 진입 시 권한 없음 — 조용한 리다이렉트 대신 안내 */
export function CompanyAppAccessDeniedPage({ appId }: Props): React.JSX.Element {
  const translate = useTranslate();
  const navigate = useNavigate();
  const app = getPublishedCompanyApp(appId);
  const activeUser = StorageService.getActiveUser();
  const showAdminLink = canManageRoles(activeUser);
  const assignable = listAssignablePublishedApps().some((a) => a.id === appId);

  return (
    <WorkPageFrame width="form" as="main" data-testid="company-app-access-denied">
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
          <ShieldOff className="h-6 w-6" aria-hidden />
        </div>
        <h1 className="mt-4 text-lg font-bold text-slate-900">
          {translate('ep.access.denied.title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {translate('ep.access.denied.body', { appName: app.label })}
        </p>
        {!assignable ? (
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            {translate('ep.access.denied.notAssignable')}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button variant="outline" onClick={() => navigate('/workspace/intranet')}>
            {translate('ep.access.denied.backHub')}
          </Button>
          {showAdminLink ? (
            <Button
              variant="primary"
              onClick={() =>
                navigate(
                  assignable
                    ? buildStaffAccessPath({
                        grantMode: 'apps',
                        appId,
                        intent: 'grant',
                      })
                    : buildStaffAccessPath({ grantMode: 'apps' }),
                )
              }
            >
              {translate('ep.access.denied.manageMembers')}
            </Button>
          ) : null}
        </div>
      </div>
    </WorkPageFrame>
  );
}
