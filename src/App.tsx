import { useEffect, useState } from 'react';
import { AuthPage } from './components/AuthPage';
import { DashboardPage } from './components/DashboardPage';
import { LandingPage } from './components/LandingPage';
import { authService } from './services/authService';
import type { AuthSession, AuthUser } from './types/platform';

type Route = '/' | '/login' | '/register' | '/dashboard';

function getRouteFromLocation(): Route {
  const path = window.location.pathname;
  if (path === '/login') return '/login';
  if (path === '/register' || path === '/signup') return '/register';
  if (path === '/dashboard') return '/dashboard';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<Route>(getRouteFromLocation);
  const [session, setSession] = useState<AuthSession | null>(() =>
    authService.getCurrentSession()
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  // Page refresh par saved Firebase login wapas lao
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const restored = (await authService.restoreSession?.()) ?? null;
        if (cancelled) return;
        if (restored) {
          setSession(restored);
          const path = window.location.pathname;
          if (path === '/login' || path === '/register') {
            window.history.replaceState({}, '', '/dashboard');
            setRoute('/dashboard');
          }
        }
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(getRouteFromLocation());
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

  const navigate = (nextRoute: Route) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Redirect unauthenticated users away from /dashboard to /login
  useEffect(() => {
    if (authReady && route === '/dashboard' && !session) {
      if (window.location.pathname !== '/login') {
        window.history.replaceState({}, '', '/login');
      }
      setRoute('/login');
    }
  }, [route, session, authReady]);

  const handleAuthSuccess = (nextSession: AuthSession) => {
    setSession(nextSession);
    navigate('/dashboard');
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

  // Google button ka handler: popup se login -> backend profile -> dashboard
  const handleGoogleAuth = async () => {
    if (!authService.loginWithGoogle) {
      throw new Error('Google sign-in is not available right now.');
    }
    const nextSession = await authService.loginWithGoogle();
    handleAuthSuccess(nextSession);
  };

  const handleLogout = async () => {
    await authService.logout();
    setSession(null);
    navigate('/');
  };

  const handleUserUpdated = (updatedUser: AuthUser) => {
    setSession((prev) => (prev ? { ...prev, user: updatedUser } : null));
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

  // Saved login check hone tak ek chhota loading screen (login page ka flicker na aaye)
  if (!authReady) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center text-[#124630] text-sm">
        Loading...
      </div>
    );
  }

  if (route === '/dashboard' && session) {
    return (
      <>
        {quotaBanner}
        <DashboardPage
          user={session.user}
          onUserUpdated={handleUserUpdated}
          onLogout={handleLogout}
        />
      </>
    );
  }

  if (route === '/login') {
    return (
      <>
        {quotaBanner}
        <AuthPage
          mode="login"
          onNavigate={navigate}
          onSubmitCredentials={handleSubmitCredentials}
          onGoogleAuth={handleGoogleAuth}
        />
      </>
    );
  }

  if (route === '/register') {
    return (
      <>
        {quotaBanner}
        <AuthPage
          mode="register"
          onNavigate={navigate}
          onSubmitCredentials={handleSubmitCredentials}
          onGoogleAuth={handleGoogleAuth}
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