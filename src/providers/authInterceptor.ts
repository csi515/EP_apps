const listeners = new Set<(open: boolean) => void>();
let installed = false;
let refreshing: Promise<boolean> | null = null;

export function subscribeReAuth(listener: (open: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** @deprecated 세션 연장 모달 비활성 — 호환용 no-op */
export function openReAuthModal(): void {
  // 사내 상시 사용: 비밀번호 재입력 모달을 띄우지 않는다.
}

export function closeReAuthModal(): void {
  listeners.forEach((listener) => listener(false));
}

export function isSessionExpiry(status: number | undefined, message?: string): boolean {
  if (status === 401) return true;
  const text = (message ?? '').toLowerCase();
  return text.includes('jwt') && text.includes('expired');
}

export async function replayPendingRequests(): Promise<number> {
  return 0;
}

export function discardPendingRequests(): void {
  // no-op — 모달 기반 대기 큐 제거
}

function shouldIgnore(url: string): boolean {
  return (
    url.includes('/auth/v1/token') ||
    url.includes('/auth/v1/logout') ||
    url.includes('/api/local-auth/')
  );
}

async function trySilentLocalRefresh(): Promise<boolean> {
  const { isLocalAuthEnabled } = await import('@/core/auth/localAuth/isLocalAuth');
  if (!isLocalAuthEnabled()) return false;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const { localGetSession } = await import('@/core/auth/localAuth/localAuthApi');
        const session = await localGetSession();
        return Boolean(session?.access_token);
      } catch {
        return false;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

export function installAuthInterceptor(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (shouldIgnore(request.url) || request.headers.get('x-moa-replay') === '1') {
      return original(request);
    }
    const response = await original(request.clone());
    if (response.status !== 401) return response;

    // 세션 연장 모달 없이 로컬 토큰만 조용히 갱신 후 1회 재시도
    const refreshed = await trySilentLocalRefresh();
    if (!refreshed) return response;
    const headers = new Headers(request.headers);
    headers.set('x-moa-replay', '1');
    const { getLocalAuthToken } = await import('@/core/auth/localAuth/localSessionStore');
    const token = getLocalAuthToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return original(new Request(request, { headers }));
  };
}
