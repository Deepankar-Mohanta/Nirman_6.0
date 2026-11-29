import { useEffect, useState } from 'react';
import { AuthPage } from './components/AuthPage';
import { DashboardPage } from './components/DashboardPage';
import { LandingPage } from './components/LandingPage';
import { OrganizationAuthPage } from './components/OrganizationAuthPage';
import { PublicOrganizationProfilePage } from './components/PublicOrganizationProfilePage';
import { authService, type OrganizationAuthResponse } from './services/authService';
import type { AuthSession, AuthUser, OrganizationProfile } from './types/platform';

type StaticRoute =
  | '/'
  | '/login'
  | '/register'
  | '/dashboard'
  | '/organization/login'
  | '/organization/register'
  | '/organization/dashboard';

interface LocationState {
  route: StaticRoute | '/organizations/:orgId';
  publicOrgId: string | null;
}

function getLocationState(): LocationState {
  const path = window.location.pathname;
  const orgMatch = path.match(/^\/organizations\/([A-Za-z0-9_-]+)\/?$/);
  if (orgMatch) {
    return {
      route: '/organizations/:orgId',
      publicOrgId: decodeURIComponent(orgMatch[1]),
    };
  }
  if (path === '/login') return { route: '/login', publicOrgId: null };
  if (path === '/register' || path === '/signup') return { route: '/register', publicOrgId: null };
  if (path === '/organization/login') return { route: '/organization/login', publicOrgId: null };
  if (path === '/organization/register') return { route: '/organization/register', publicOrgId: null };
  if (path === '/organization/dashboard') {
    return { route: '/organization/dashboard', publicOrgId: null };
  }
  if (path === '/dashboard') return { route: '/dashboard', publicOrgId: null };
  return { route: '/', publicOrgId: null };
}

export default function App() {
  const [loc, setLoc] = useState<LocationState>(getLocationState);
  const [session, setSession] = useState<AuthSession | null>(() =>
    authService.getCurrentSession()
  );
  const [restoringSession, setRestoringSession] = useState<boolean>(
    () => !authService.getCurrentSession()
  );
  const [orgWelcomeBanner, setOrgWelcomeBanner] = useState<string | null>(null);
  const [orgPreviewVerificationCode, setOrgPreviewVerificationCode] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Restore active session from HttpOnly cookie across page refreshes
  useEffect(() => {
    let active = true;
    authService
      .restoreSession()
      .then((restored) => {
        if (!active) return;
        if (restored) {
          setSession(restored);
        }
      })
      .finally(() => {
        if (active) setRestoringSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setLoc(getLocationState());
    };
    const handleQuotaExceeded = () => {
      setMapsQuotaExceeded(true);
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  const navigate = (nextRoute: StaticRoute) => {
    if (window.location.pathname !== nextRoute || window.location.search) {
      window.history.pushState({}, '', nextRoute);
    }
    setLoc({ route: nextRoute, publicOrgId: null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToPublicOrg = (orgId: string) => {
    const nextPath = `/organizations/${encodeURIComponent(orgId)}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setLoc({ route: '/organizations/:orgId', publicOrgId: orgId });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Redirect unauthenticated users away from protected dashboards once session restore completes
  useEffect(() => {
    if (restoringSession) return;
    if ((loc.route === '/dashboard' || loc.route === '/organization/dashboard') && !session) {
      const target: StaticRoute =
        loc.route === '/organization/dashboard' ? '/organization/login' : '/login';
      if (window.location.pathname !== target) {
        window.history.replaceState({}, '', target);
      }
      setLoc({ route: target, publicOrgId: null });
    }
  }, [loc.route, session, restoringSession]);

  const handleAuthSuccess = (nextSession: AuthSession) => {
    setOrgWelcomeBanner(null);
    setOrgPreviewVerificationCode(null);
    setSession(nextSession);
    navigate(nextSession.user.role === 'organization' ? '/organization/dashboard' : '/dashboard');
  };

  const handleOrganizationAuthSuccess = (
    nextSession: OrganizationAuthResponse,
    isNewRegistration: boolean
  ) => {
    setSession(nextSession);
    if (isNewRegistration) {
      setOrgWelcomeBanner(
        nextSession.message ||
          `Organization registered successfully! Your Organization ID is ${nextSession.organization.organizationId}.`
      );
      setOrgPreviewVerificationCode(nextSession.verificationPreviewCode ?? null);
    } else {
      setOrgWelcomeBanner(null);
      setOrgPreviewVerificationCode(null);
    }
    navigate('/organization/dashboard');
  };

  const handleSubmitCredentials = async (payload: {
    mode: 'login' | 'register';
    fullName?: string;
    email: string;
    password: string;
  }) => {
    const nextSession =
      payload.mode === 'register'
        ? await authService.registerWithEmail({
            fullName: payload.fullName ?? '',
            email: payload.email,
            password: payload.password,
          })
        : await authService.loginWithEmail({
            email: payload.email,
            password: payload.password,
          });
    handleAuthSuccess(nextSession);
  };

    const handleLogout = async () => {
    await authService.logout();
    setSession(null);
    setOrgWelcomeBanner(null);
    setOrgPreviewVerificationCode(null);
    navigate('/');
  };

  const handleUserUpdated = (
    updatedUser: AuthUser,
    updatedOrganization?: OrganizationProfile
  ) => {
    setSession((prev) =>
      prev
        ? {
            ...prev,
            user: updatedUser,
            ...(updatedOrganization ? { organization: updatedOrganization } : {}),
          }
        : null
    );
  };

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  // Public Organization Showcase page — accessible without login
  if (loc.route === '/organizations/:orgId' && loc.publicOrgId) {
    return (
      <>
        {quotaBanner}
        <PublicOrganizationProfilePage
          orgId={loc.publicOrgId}
          isAuthenticated={Boolean(session)}
          isOrganizationUser={session?.user.role === 'organization'}
          onNavigate={navigate}
        />
      </>
    );
  }

  // Show minimal loading state while restoring HttpOnly session cookie on protected routes
  if (
    restoringSession &&
    (loc.route === '/dashboard' || loc.route === '/organization/dashboard')
  ) {
    return (
      <div className="min-h-screen w-full bg-[#FAF8F2] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-full border-3 border-[#D8F3DC] border-t-[#0B4F28] animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#0B4F28]">Restoring your session...</p>
        </div>
      </div>
    );
  }

  if ((loc.route === '/dashboard' || loc.route === '/organization/dashboard') && session) {
    return (
      <>
        {quotaBanner}
        <DashboardPage
          user={session.user}
          initialOrganizationProfile={session.organization ?? null}
          initialOrgWelcomeMessage={orgWelcomeBanner}
          initialOrgVerificationCode={orgPreviewVerificationCode}
          onUserUpdated={handleUserUpdated}
          onLogout={handleLogout}
          onOpenPublicOrgProfile={navigateToPublicOrg}
        />
      </>
    );
  }

  if (loc.route === '/organization/login') {
    return (
      <>
        {quotaBanner}
        <OrganizationAuthPage
          mode="login"
          onNavigate={navigate}
          onAuthSuccess={handleOrganizationAuthSuccess}
        />
      </>
    );
  }

  if (loc.route === '/organization/register') {
    return (
      <>
        {quotaBanner}
        <OrganizationAuthPage
          mode="register"
          onNavigate={navigate}
          onAuthSuccess={handleOrganizationAuthSuccess}
        />
      </>
    );
  }

  if (loc.route === '/login') {
    return (
      <>
        {quotaBanner}
        <AuthPage
          mode="login"
          onNavigate={navigate}
          onSubmitCredentials={handleSubmitCredentials}
          //onGoogleAuth={handleGoogleAuth}
        />
      </>
    );
  }

  if (loc.route === '/register') {
    return (
      <>
        {quotaBanner}
        <AuthPage
          mode="register"
          onNavigate={navigate}
          onSubmitCredentials={handleSubmitCredentials}
          //onGoogleAuth={handleGoogleAuth}
        />
      </>
    );
  }

  return (
    <>
      {quotaBanner}
      <LandingPage onNavigate={navigate} />
    </>
  );
}
