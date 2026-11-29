import { ArrowLeft, Building2, CheckCircle2, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { GoogleAuthButton } from './GoogleAuthButton';

interface AuthPageProps {
  mode: 'login' | 'register';
  onNavigate: (
    route: '/' | '/login' | '/register' | '/organization/login' | '/organization/register'
  ) => void;
  onGoogleAuth?: (mode: 'login' | 'register') => void;
  onSubmitCredentials?: (payload: {
    mode: 'login' | 'register';
    fullName?: string;
    email: string;
    password: string;
  }) => Promise<void>;
}

export function AuthPage({
  mode,
  onNavigate,
  onGoogleAuth,
  onSubmitCredentials,
}: AuthPageProps) {
  const isRegister = mode === 'register';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setGoogleNotice(null);

    if (isRegister && fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (onSubmitCredentials) {
      setSubmitting(true);
      try {
        await onSubmitCredentials({
          mode,
          fullName: isRegister ? fullName.trim() : undefined,
          email: email.trim(),
          password,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitted(true);
  };

  const handleGoogleAuthClick = () => {
    setError(null);
    if (onGoogleAuth) {
      onGoogleAuth(mode);
      return;
    }
    setGoogleNotice(
      isRegister
        ? 'Google sign-up is ready to be connected to your authentication provider.'
        : 'Google sign-in is ready to be connected to your authentication provider.'
    );
  };

  return (
    <main className="forest-striped-bg min-h-screen w-full flex flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-[440px]">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-white/90 hover:text-white text-sm font-medium mb-6 px-3 py-2 rounded-full transition-colors duration-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8BF285] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to home</span>
        </button>

        <div className="bg-white rounded-[24px] p-7 sm:p-9 shadow-[0_18px_40px_rgba(0,0,0,0.28)]">
          {submitted ? (
            <div className="text-center py-4">
              <div className="w-12 h-12 rounded-full bg-[#EAF8ED] text-[#14A436] flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h1 className="text-2xl font-semibold text-[#124630] mb-2">
                {isRegister ? 'Account Created' : 'Welcome Back'}
              </h1>
              <p className="text-sm text-[#4A6B5C] mb-6">
                {isRegister
                  ? `Thank you for joining, ${fullName.trim()}. Your account for ${email.trim()} is ready.`
                  : `Signed in as ${email.trim()}.`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  onNavigate('/');
                }}
                className="w-full min-h-[46px] rounded-full bg-gradient-to-b from-[#1CAE44] to-[#0FA232] text-white font-medium text-base transition-all duration-200 hover:from-[#22BE4D] hover:to-[#13B339] cursor-pointer"
              >
                Return to Home
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-2xl sm:text-[28px] font-semibold text-[#124630] tracking-[-0.015em] leading-tight">
                  {isRegister ? 'Create a new account' : 'Login'}
                </h1>
                <p className="text-sm text-[#4A6B5C] mt-1.5">
                  {isRegister
                    ? 'Join our community of volunteers and donors.'
                    : 'Sign in to continue your impact.'}
                </p>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {isRegister && (
                  <div>
                    <label
                      htmlFor="full-name"
                      className="block text-sm font-medium text-[#124630] mb-1.5"
                    >
                      Full name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="full-name"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-[#D4E2DA] text-[#124630] placeholder:text-[#8AA396] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20 transition-all"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-[#D4E2DA] text-[#124630] placeholder:text-[#8AA396] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-[#D4E2DA] text-[#124630] placeholder:text-[#8AA396] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#577B6A] hover:text-[#124630] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] rounded-full bg-gradient-to-b from-[#1CAE44] to-[#0FA232] text-white font-medium text-base shadow-[0_6px_18px_rgba(15,162,50,0.28)] transition-all duration-200 hover:from-[#22BE4D] hover:to-[#13B339] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14A436] focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer mt-2"
                >
                  {submitting
                    ? isRegister
                      ? 'Creating account...'
                      : 'Signing in...'
                    : isRegister
                      ? 'Create a new account'
                      : 'Login'}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-[#E6EFEA]" />
                <span className="text-xs font-medium tracking-wider text-[#7A9486]">
                  OR
                </span>
                <span className="h-px flex-1 bg-[#E6EFEA]" />
              </div>

              <GoogleAuthButton
                label={isRegister ? 'Sign up with Google' : 'Continue with Google'}
                onClick={handleGoogleAuthClick}
              />

              {googleNotice && (
                <p
                  role="status"
                  className="mt-3 text-xs text-center font-medium text-[#35634C] bg-[#F2F8F5] border border-[#DCEADF] px-3 py-2 rounded-lg"
                >
                  {googleNotice}
                </p>
              )}

              <div className="mt-6 pt-5 border-t border-[#E6EFEA] text-center text-sm text-[#4A6B5C]">
                {isRegister ? (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setGoogleNotice(null);
                        onNavigate('/login');
                      }}
                      className="font-semibold text-[#14A436] hover:text-[#0E832A] hover:underline cursor-pointer"
                    >
                      Login
                    </button>
                  </>
                ) : (
                  <>
                    New here?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setGoogleNotice(null);
                        onNavigate('/register');
                      }}
                      className="font-semibold text-[#14A436] hover:text-[#0E832A] hover:underline cursor-pointer"
                    >
                      Create a new account
                    </button>
                  </>
                )}
              </div>

              {/* Separate Organization Portal Options */}
              <div className="mt-6 rounded-2xl border border-[#CFE4D4] bg-[#F4FAF5] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#0B4F28] text-white flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#0B4F28]">
                      Organization Portal
                    </p>
                    <p className="text-xs text-[#4A6B5C]">
                      NGOs, charities, shelters &amp; community trusts
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setGoogleNotice(null);
                      onNavigate('/organization/login');
                    }}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#0B4F28] bg-white hover:bg-[#EAF6EC] text-[#0B4F28] font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    Organization Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setGoogleNotice(null);
                      onNavigate('/organization/register');
                    }}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B4F28] hover:bg-[#093E20] text-white font-semibold text-xs sm:text-sm transition-colors shadow-xs cursor-pointer"
                  >
                    Register as an Organization
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
