import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import { authService, type OrganizationAuthResponse } from '../services/authService';
import type { OrganizationType } from '../types/platform';

interface OrganizationAuthPageProps {
  mode: 'login' | 'register';
  onNavigate: (
    route: '/' | '/login' | '/register' | '/organization/login' | '/organization/register'
  ) => void;
  onAuthSuccess: (session: OrganizationAuthResponse, isNewRegistration: boolean) => void;
}

const ORGANIZATION_TYPES: readonly OrganizationType[] = [
  'NGO',
  'Charity',
  'Community Organization',
  'Shelter',
  'Trust',
  'Other',
];

const COUNTRY_CODES = [
  { code: '+91', label: '+91 (India)' },
  { code: '+1', label: '+1 (US / Canada)' },
  { code: '+44', label: '+44 (UK)' },
  { code: '+61', label: '+61 (Australia)' },
  { code: '+971', label: '+971 (UAE)' },
  { code: '+65', label: '+65 (Singapore)' },
  { code: '+49', label: '+49 (Germany)' },
  { code: '+81', label: '+81 (Japan)' },
];

const ALLOWED_LOGO_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

function evaluatePasswordStrength(password: string) {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };
  const score = Object.values(checks).filter(Boolean).length;
  return {
    checks,
    score,
    isStrong: score === 5,
    label:
      score <= 2 ? 'Weak' : score <= 4 ? 'Fair' : 'Strong',
  };
}

export function OrganizationAuthPage({
  mode,
  onNavigate,
  onAuthSuccess,
}: OrganizationAuthPageProps) {
  const isRegister = mode === 'register';

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Forgot Password state
  const [forgotMode, setForgotMode] = useState<'none' | 'request' | 'reset' | 'done'>('none');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Registration state
  const [organizationName, setOrganizationName] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobileLocal, setMobileLocal] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [address, setAddress] = useState('');
  const [organizationType, setOrganizationType] = useState<OrganizationType>('NGO');
  const [logoDataUrl, setLogoDataUrl] = useState('');
  const [logoFileName, setLogoFileName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [policyModal, setPolicyModal] = useState<'terms' | 'privacy' | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const resetStrength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);

  const handleLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!ALLOWED_LOGO_TYPES.has(file.type.toLowerCase())) {
      setError('Organization logo must be a PNG, JPG, WebP, or GIF image.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError('Organization logo must be 2 MB or smaller.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
        setLogoFileName(file.name);
      }
    };
    reader.onerror = () => {
      setError('Could not read the selected logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (organizationName.trim().length < 2) {
      setError('Please enter your organization name (at least 2 characters).');
      return;
    }
    if (!logoDataUrl) {
      setError('Please upload your organization logo.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail.trim())) {
      setError('Please enter a valid official organization email address.');
      return;
    }
    const cleanDigits = mobileLocal.replace(/\D/g, '');
    if (cleanDigits.length < 6 || cleanDigits.length > 14) {
      setError('Please enter a valid mobile number (6 to 14 digits after the country code).');
      return;
    }
    if (!passwordStrength.isStrong) {
      setError(
        'Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    if (city.trim().length < 2 || stateName.trim().length < 2 || address.trim().length < 4) {
      setError('Please enter your city, state, and full street address.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms and Conditions and Privacy Policy to continue.');
      return;
    }

    const fullMobile = `${countryCode} ${cleanDigits}`;

    setSubmitting(true);
    try {
      const session = await authService.registerOrganization({
        organizationName: organizationName.trim(),
        officialEmail: officialEmail.trim().toLowerCase(),
        mobileNumber: fullMobile,
        password,
        confirmPassword,
        city: city.trim(),
        state: stateName.trim(),
        address: address.trim(),
        organizationType,
        logoDataUrl,
        acceptedTerms,
      });
      onAuthSuccess(session, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Organization registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail.trim())) {
      setError('Please enter a valid official email address.');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await authService.loginOrganization({
        email: loginEmail.trim().toLowerCase(),
        password: loginPassword,
      });
      onAuthSuccess(session, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Organization login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPasswordRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setPreviewResetCode(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setError('Please enter a valid official organization email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authService.requestOrganizationPasswordReset(forgotEmail.trim());
      setStatusMessage(res.message);
      if (res.previewResetCode) {
        setPreviewResetCode(res.previewResetCode);
      }
      setForgotMode('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!resetCode.trim()) {
      setError('Please enter the 6-digit reset code.');
      return;
    }
    if (!resetStrength.isStrong) {
      setError(
        'New password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.'
      );
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authService.resetOrganizationPassword({
        email: forgotEmail.trim().toLowerCase(),
        resetCode: resetCode.trim(),
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      setStatusMessage(res.message);
      setForgotMode('done');
      setLoginEmail(forgotEmail.trim());
      setResetCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPreviewResetCode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="forest-striped-bg min-h-screen w-full flex flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className={`w-full ${isRegister ? 'max-w-[660px]' : 'max-w-[460px]'}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="inline-flex items-center gap-2 text-white/90 hover:text-white text-sm font-medium px-3 py-2 rounded-full transition-colors duration-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8BF285] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Login</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-white/80 hover:text-white text-xs font-medium px-3 py-1.5 rounded-full hover:bg-white/10 cursor-pointer"
          >
            Back to Home
          </button>
        </div>

        <div className="bg-white rounded-[24px] p-6 sm:p-9 shadow-[0_18px_40px_rgba(0,0,0,0.28)]">
          {/* Header */}
          <div className="flex items-start gap-3.5 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-[#0B4F28] text-white flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-[#0B4F28] bg-[#E8F5EA] px-2.5 py-0.5 rounded-full mb-1">
                Organization Portal
              </span>
              <h1 className="text-2xl sm:text-[27px] font-semibold text-[#124630] tracking-[-0.015em] leading-tight">
                {isRegister
                  ? 'Register as an Organization'
                  : forgotMode !== 'none'
                    ? 'Reset Organization Password'
                    : 'Organization Login'}
              </h1>
              <p className="text-sm text-[#4A6B5C] mt-1">
                {isRegister
                  ? 'Create a dedicated organization account to manage donations, impact, and verification.'
                  : forgotMode !== 'none'
                    ? 'Recover access to your registered organization account.'
                    : 'Sign in with your official organization email and password.'}
              </p>
            </div>
          </div>

          {isRegister ? (
            <form onSubmit={handleRegisterSubmit} noValidate className="space-y-5">
              {/* Logo Upload with Preview */}
              <div className="rounded-2xl border border-[#DCE8DF] bg-[#F7FBF8] p-4">
                <span className="block text-sm font-medium text-[#124630] mb-2">
                  Organization Logo <span className="text-red-600">*</span>
                </span>
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-[#B7D2BF] bg-white flex items-center justify-center overflow-hidden shrink-0">
                    {logoDataUrl ? (
                      <img
                        src={logoDataUrl}
                        alt="Organization logo preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="w-7 h-7 text-[#6A8E78]" />
                    )}
                  </div>
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer transition-colors">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>{logoDataUrl ? 'Change Logo' : 'Upload Logo'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleLogoChange}
                          className="sr-only"
                        />
                      </label>
                      {logoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setLogoDataUrl('');
                            setLogoFileName('');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#5A7564] truncate">
                      {logoFileName
                        ? `Selected: ${logoFileName}`
                        : 'PNG, JPG, WebP, or GIF up to 2 MB.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Organization Name */}
                <div>
                  <label
                    htmlFor="org-reg-name"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Organization Name <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="org-reg-name"
                      type="text"
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="e.g., HopeHands Foundation"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#D4E2DA] text-[#124630] placeholder:text-[#8AA396] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20"
                    />
                  </div>
                </div>

                {/* Organization Type */}
                <div>
                  <label
                    htmlFor="org-reg-type"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Organization Type <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="org-reg-type"
                    value={organizationType}
                    onChange={(e) => setOrganizationType(e.target.value as OrganizationType)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4E2DA] bg-white text-[#124630] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20"
                  >
                    {ORGANIZATION_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Official Organization Email */}
                <div>
                  <label
                    htmlFor="org-reg-email"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Official Organization Email <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="org-reg-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={officialEmail}
                      onChange={(e) => setOfficialEmail(e.target.value)}
                      placeholder="contact@organization.org"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#D4E2DA] text-[#124630] placeholder:text-[#8AA396] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20"
                    />
                  </div>
                </div>

                {/* Mobile Number with Country Code */}
                <div>
                  <label
                    htmlFor="org-reg-mobile"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Mobile Number (with Country Code) <span className="text-red-600">*</span>
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="w-[108px] shrink-0 min-h-[44px] px-2.5 rounded-xl border border-[#D4E2DA] bg-white text-[#124630] text-xs font-medium focus:outline-none focus:border-[#14A436]"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1 min-w-0">
                      <Phone className="w-4 h-4 text-[#577B6A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="org-reg-mobile"
                        type="tel"
                        required
                        value={mobileLocal}
                        onChange={(e) => setMobileLocal(e.target.value)}
                        placeholder="9876543210"
                        className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#D4E2DA] text-[#124630] placeholder:text-[#8AA396] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Organization Location: City, State, Address */}
              <div className="space-y-3 rounded-2xl border border-[#E6EFEA] bg-[#FAFDFB] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#0B4F28]">
                  <MapPin className="w-4 h-4" />
                  <span>Organization Location</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="org-reg-city"
                      className="block text-xs font-medium text-[#124630] mb-1"
                    >
                      City <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="org-reg-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g., Bengaluru"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4E2DA] bg-white text-[#124630] text-sm focus:outline-none focus:border-[#14A436]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="org-reg-state"
                      className="block text-xs font-medium text-[#124630] mb-1"
                    >
                      State / Province <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="org-reg-state"
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="e.g., Karnataka"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4E2DA] bg-white text-[#124630] text-sm focus:outline-none focus:border-[#14A436]"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="org-reg-address"
                    className="block text-xs font-medium text-[#124630] mb-1"
                  >
                    Full Street Address <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="org-reg-address"
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Building, street, landmark, postal code"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#D4E2DA] bg-white text-[#124630] text-sm focus:outline-none focus:border-[#14A436]"
                  />
                </div>
              </div>

              {/* Password & Confirm Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="org-reg-password"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Password <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="org-reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Strong password"
                      className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-[#D4E2DA] text-[#124630] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#577B6A] hover:text-[#124630] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="org-reg-confirm-password"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Confirm Password <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="org-reg-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-[#D4E2DA] text-[#124630] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#577B6A] hover:text-[#124630] cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Password Strength Feedback */}
              {password.length > 0 && (
                <div className="rounded-xl bg-[#F4F8F5] border border-[#DCEADF] p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#124630]">
                      Password Strength: {passwordStrength.label}
                    </span>
                    <span className="tabular-nums text-[#4A6B5C]">{passwordStrength.score}/5</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#DCEADF] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        passwordStrength.score <= 2
                          ? 'bg-red-500'
                          : passwordStrength.score <= 4
                            ? 'bg-amber-500'
                            : 'bg-[#14A436]'
                      }`}
                      style={{ width: `${(passwordStrength.score / 5) * 100}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] text-[#4A6B5C]">
                    <span className={passwordStrength.checks.minLength ? 'text-[#0B4F28] font-medium' : ''}>
                      {passwordStrength.checks.minLength ? '✓' : '•'} 8+ characters
                    </span>
                    <span className={passwordStrength.checks.hasUpper ? 'text-[#0B4F28] font-medium' : ''}>
                      {passwordStrength.checks.hasUpper ? '✓' : '•'} Uppercase letter
                    </span>
                    <span className={passwordStrength.checks.hasLower ? 'text-[#0B4F28] font-medium' : ''}>
                      {passwordStrength.checks.hasLower ? '✓' : '•'} Lowercase letter
                    </span>
                    <span className={passwordStrength.checks.hasNumber ? 'text-[#0B4F28] font-medium' : ''}>
                      {passwordStrength.checks.hasNumber ? '✓' : '•'} Number
                    </span>
                    <span className={passwordStrength.checks.hasSpecial ? 'text-[#0B4F28] font-medium' : ''}>
                      {passwordStrength.checks.hasSpecial ? '✓' : '•'} Special character
                    </span>
                  </div>
                </div>
              )}

              {/* Terms & Privacy Checkbox */}
              <div className="flex items-start gap-2.5 pt-1">
                <input
                  id="org-accept-terms"
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-[#0B4F28] text-[#0B4F28] cursor-pointer"
                />
                <label htmlFor="org-accept-terms" className="text-xs text-[#425F4D] leading-relaxed">
                  I accept the{' '}
                  <button
                    type="button"
                    onClick={() => setPolicyModal('terms')}
                    className="font-semibold text-[#0B4F28] underline hover:text-[#14A436] cursor-pointer"
                  >
                    Terms and Conditions
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => setPolicyModal('privacy')}
                    className="font-semibold text-[#0B4F28] underline hover:text-[#14A436] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  . I understand that organization verification badges are reviewed separately after
                  official email verification.
                </label>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-xl"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-full bg-gradient-to-b from-[#1CAE44] to-[#0FA232] text-white font-semibold text-base shadow-[0_6px_18px_rgba(15,162,50,0.28)] transition-all duration-200 hover:from-[#22BE4D] hover:to-[#13B339] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Creating Organization Account...' : 'Register Organization'}
              </button>

              <div className="pt-4 border-t border-[#E6EFEA] flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#4A6B5C]">
                <span>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      onNavigate('/organization/login');
                    }}
                    className="font-semibold text-[#0B4F28] hover:underline cursor-pointer"
                  >
                    Organization Login
                  </button>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="font-medium text-[#4A6B5C] hover:text-[#0B4F28] hover:underline cursor-pointer"
                >
                  Back to User Login
                </button>
              </div>
            </form>
          ) : forgotMode === 'request' ? (
            <form onSubmit={handleForgotPasswordRequest} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="org-forgot-email"
                  className="block text-sm font-medium text-[#124630] mb-1.5"
                >
                  Official Organization Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="org-forgot-email"
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="contact@organization.org"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-[#D4E2DA] text-[#124630] text-sm focus:outline-none focus:border-[#14A436]"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Sending Reset Code...' : 'Send Password Reset Code'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode('none');
                  setError(null);
                }}
                className="w-full text-center text-xs font-semibold text-[#4A6B5C] hover:text-[#0B4F28] cursor-pointer"
              >
                Return to Organization Login
              </button>
            </form>
          ) : forgotMode === 'reset' ? (
            <form onSubmit={handleResetPasswordSubmit} noValidate className="space-y-4">
              {statusMessage && (
                <div className="rounded-xl bg-[#EEF8EE] border border-[#CBE5CE] px-3.5 py-2.5 text-xs text-[#0B4F28]">
                  {statusMessage}
                </div>
              )}
              {previewResetCode && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950">
                  <strong>Preview Reset Code:</strong>{' '}
                  <code className="font-mono font-bold tracking-wider">{previewResetCode}</code>
                </div>
              )}

              <div>
                <label
                  htmlFor="org-reset-code"
                  className="block text-sm font-medium text-[#124630] mb-1.5"
                >
                  6-Digit Reset Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="org-reset-code"
                    type="text"
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#D4E2DA] text-[#124630] text-sm focus:outline-none focus:border-[#14A436]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="org-new-password"
                  className="block text-sm font-medium text-[#124630] mb-1.5"
                >
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="org-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="8+ chars, upper, lower, number, symbol"
                    className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-[#D4E2DA] text-[#124630] text-sm focus:outline-none focus:border-[#14A436]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#577B6A] cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="org-confirm-new-password"
                  className="block text-sm font-medium text-[#124630] mb-1.5"
                >
                  Confirm New Password
                </label>
                <input
                  id="org-confirm-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4E2DA] text-[#124630] text-sm focus:outline-none focus:border-[#14A436]"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Updating Password...' : 'Update Password'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode('none');
                  setError(null);
                  setStatusMessage(null);
                }}
                className="w-full text-center text-xs font-semibold text-[#4A6B5C] hover:text-[#0B4F28] cursor-pointer"
              >
                Cancel
              </button>
            </form>
          ) : forgotMode === 'done' ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#EAF8ED] text-[#14A436] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <p className="text-sm font-medium text-[#124630]">
                {statusMessage || 'Password reset complete.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setForgotMode('none');
                  setStatusMessage(null);
                  setError(null);
                }}
                className="w-full min-h-[46px] rounded-full bg-[#0B4F28] text-white font-semibold text-sm cursor-pointer"
              >
                Proceed to Organization Login
              </button>
            </div>
          ) : (
            <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="org-login-email"
                  className="block text-sm font-medium text-[#124630] mb-1.5"
                >
                  Official Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="org-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="contact@organization.org"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-[#D4E2DA] text-[#124630] placeholder:text-[#8AA396] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="org-login-password"
                    className="block text-sm font-medium text-[#124630]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(loginEmail);
                      setForgotMode('request');
                      setError(null);
                      setStatusMessage(null);
                    }}
                    className="text-xs font-semibold text-[#0B4F28] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#577B6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="org-login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your organization password"
                    className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-[#D4E2DA] text-[#124630] placeholder:text-[#8AA396] text-sm focus:outline-none focus:border-[#14A436] focus:ring-2 focus:ring-[#14A436]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#577B6A] hover:text-[#124630] cursor-pointer"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-lg"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-full bg-gradient-to-b from-[#0E6A36] to-[#0B4F28] text-white font-semibold text-base shadow-[0_6px_18px_rgba(11,79,40,0.28)] transition-all duration-200 hover:from-[#127D41] hover:to-[#0D5E30] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Organization Login'}
              </button>

              <div className="pt-5 border-t border-[#E6EFEA] space-y-2.5 text-center text-sm text-[#4A6B5C]">
                <p>
                  New organization?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      onNavigate('/organization/register');
                    }}
                    className="font-semibold text-[#14A436] hover:text-[#0E832A] hover:underline cursor-pointer"
                  >
                    Register as an Organization
                  </button>
                </p>
                <p className="text-xs">
                  Individual donor or volunteer?{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="font-semibold text-[#0B4F28] hover:underline cursor-pointer"
                  >
                    Standard Login
                  </button>
                </p>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Terms & Privacy Modal */}
      {policyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={policyModal === 'terms' ? 'Terms and Conditions' : 'Privacy Policy'}
        >
          <div className="bg-white rounded-2xl w-full max-w-[500px] p-6 space-y-4 shadow-2xl border border-[#DCE8DF]">
            <div className="flex items-center justify-between border-b border-[#EFECE4] pb-3">
              <div className="flex items-center gap-2 text-[#0B4F28] font-bold">
                {policyModal === 'terms' ? (
                  <FileText className="w-5 h-5" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
                <span>
                  {policyModal === 'terms'
                    ? 'Organization Terms & Conditions'
                    : 'Organization Privacy Policy'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-full hover:bg-[#F3F8F3] text-[#4A6B5C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs sm:text-sm text-[#425F4D] space-y-2.5 leading-relaxed max-h-[55vh] overflow-y-auto">
              {policyModal === 'terms' ? (
                <>
                  <p>
                    Registered organizations agree to provide accurate legal and contact details,
                    follow all food safety and donation handling guidelines, and use platform
                    resources strictly for charitable and community distribution.
                  </p>
                  <p>
                    Submitting an organization registration creates your organization account and
                    assigns a unique Organization ID. Official email verification and Verified
                    Organization badge approval are independent review steps.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Organization credentials are hashed securely using salted cryptographic hashing
                    and are never stored in plain text. Your official contact details and logo are
                    used exclusively to identify your organization on donation listings and
                    deliveries.
                  </p>
                  <p>
                    Private organization profile records are strictly isolated to your authenticated
                    account and cannot be accessed or edited by other organizations.
                  </p>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setPolicyModal(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B4F28] text-white text-xs font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Accept &amp; Close</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
