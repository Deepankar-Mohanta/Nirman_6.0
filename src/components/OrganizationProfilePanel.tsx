import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Edit3,
  ImagePlus,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import { platformService } from '../services/platformService';
import type {
  AuthUser,
  OrganizationProfile,
  OrganizationType,
} from '../types/platform';

interface OrganizationProfilePanelProps {
  organization: OrganizationProfile;
  user: AuthUser;
  initialVerificationCode?: string | null;
  compactSummary?: boolean;
  onOpenFullProfile?: () => void;
  onProfileUpdated: (user: AuthUser, organization: OrganizationProfile) => void;
}

const ORGANIZATION_TYPES: readonly OrganizationType[] = [
  'NGO',
  'Charity',
  'Community Organization',
  'Shelter',
  'Trust',
  'Other',
];

const ALLOWED_LOGO_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function computeProfileCompletion(org: OrganizationProfile) {
  const items = [
    { label: 'Organization Name', done: org.organizationName.trim().length >= 2 },
    { label: 'Organization Logo', done: Boolean(org.logoUrl) },
    { label: 'Official Email', done: Boolean(org.officialEmail) },
    { label: 'Email Verified', done: org.emailVerified },
    { label: 'Mobile Number', done: org.mobileNumber.trim().length >= 8 },
    {
      label: 'City, State & Address',
      done:
        org.city.trim().length >= 2 &&
        org.state.trim().length >= 2 &&
        org.address.trim().length >= 4,
    },
    { label: 'Organization Type', done: Boolean(org.organizationType) },
  ];
  const completedCount = items.filter((item) => item.done).length;
  const percent = Math.round((completedCount / items.length) * 100);
  return { items, completedCount, totalCount: items.length, percent };
}

function formatAccountStatus(status: OrganizationProfile['accountStatus']): {
  label: string;
  classes: string;
} {
  if (status === 'active') {
    return {
      label: 'Active',
      classes: 'bg-[#D8F3DC] text-[#0B4F28] border-[#B7E4C7]',
    };
  }
  if (status === 'suspended') {
    return {
      label: 'Suspended',
      classes: 'bg-red-50 text-red-800 border-red-200',
    };
  }
  return {
    label: 'Pending Email Verification',
    classes: 'bg-amber-50 text-amber-900 border-amber-200',
  };
}

export function OrganizationProfilePanel({
  organization,
  user,
  initialVerificationCode = null,
  compactSummary = false,
  onOpenFullProfile,
  onProfileUpdated,
}: OrganizationProfilePanelProps) {
  const [editing, setEditing] = useState(false);
  const [organizationName, setOrganizationName] = useState(organization.organizationName);
  const [officialEmail, setOfficialEmail] = useState(organization.officialEmail);
  const [mobileNumber, setMobileNumber] = useState(organization.mobileNumber);
  const [city, setCity] = useState(organization.city);
  const [stateName, setStateName] = useState(organization.state);
  const [address, setAddress] = useState(organization.address);
  const [organizationType, setOrganizationType] = useState<OrganizationType>(
    organization.organizationType
  );
  const [logoPreview, setLogoPreview] = useState(organization.logoUrl);
  const [pendingLogoDataUrl, setPendingLogoDataUrl] = useState<string | undefined>(undefined);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Email verification UI state
  const [verificationCode, setVerificationCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(initialVerificationCode);
  const [verifying, setVerifying] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);

  useEffect(() => {
    setOrganizationName(organization.organizationName);
    setOfficialEmail(organization.officialEmail);
    setMobileNumber(organization.mobileNumber);
    setCity(organization.city);
    setStateName(organization.state);
    setAddress(organization.address);
    setOrganizationType(organization.organizationType);
    setLogoPreview(organization.logoUrl);
    setPendingLogoDataUrl(undefined);
  }, [organization]);

  useEffect(() => {
    if (initialVerificationCode) {
      setPreviewCode(initialVerificationCode);
    }
  }, [initialVerificationCode]);

  const completion = useMemo(() => computeProfileCompletion(organization), [organization]);
  const statusBadge = formatAccountStatus(organization.accountStatus);

  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!ALLOWED_LOGO_TYPES.has(file.type.toLowerCase())) {
      setError('Logo must be a PNG, JPG, WebP, or GIF image.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError('Logo file must be 2 MB or smaller.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoPreview(reader.result);
        setPendingLogoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const res = await platformService.updateMyOrganizationProfile({
        organizationName: organizationName.trim(),
        officialEmail: officialEmail.trim().toLowerCase(),
        mobileNumber: mobileNumber.trim(),
        city: city.trim(),
        state: stateName.trim(),
        address: address.trim(),
        organizationType,
        ...(pendingLogoDataUrl ? { logoDataUrl: pendingLogoDataUrl } : {}),
      });
      onProfileUpdated(res.user, res.organization);
      setEditing(false);
      setPendingLogoDataUrl(undefined);
      setSuccessMsg('Organization profile updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save organization profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendVerification = async () => {
    setError(null);
    setSuccessMsg(null);
    setSendingCode(true);
    try {
      const res = await platformService.sendOrgVerificationEmail();
      setSuccessMsg(res.message);
      if (res.previewVerificationCode) {
        setPreviewCode(res.previewVerificationCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification email.');
    } finally {
      setSendingCode(false);
    }
  };

  const handleVerifyEmail = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setVerifying(true);
    try {
      const res = await platformService.verifyOrgEmail(verificationCode.trim());
      onProfileUpdated(res.user, res.organization);
      setVerificationCode('');
      setPreviewCode(null);
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_12px_rgba(11,79,40,0.04)] overflow-hidden">
      {/* Top Organization Summary Header */}
      <div className="px-6 py-5 border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-4 bg-[#FAFDFB]">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl border border-[#D4E2DA] bg-white overflow-hidden flex items-center justify-center shrink-0">
            {organization.logoUrl ? (
              <img
                src={organization.logoUrl}
                alt={`${organization.organizationName} logo`}
                className="w-full h-full object-cover"
              />
            ) : (
              <Building2 className="w-7 h-7 text-[#0B4F28]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-[#0B4F28] truncate">
                {organization.organizationName}
              </h2>
              {user.isVerified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D8F3DC] text-[#0B4F28]">
                  <BadgeCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                  Verified Organization
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEF5EF] text-[#124630] border border-[#D4E2DA]">
                {organization.organizationType}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadge.classes}`}
              >
                Status: {statusBadge.label}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-[#FAF8F2] text-[#4A6B5C] border border-[#E5E2D8]">
                <Lock className="w-3 h-3" />
                ID: {organization.organizationId}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {compactSummary && onOpenFullProfile && !editing ? (
            <button
              type="button"
              onClick={onOpenFullProfile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#0B4F28] text-[#0B4F28] hover:bg-[#EEF8EE] text-xs font-semibold cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Manage Organization Profile</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditing((prev) => !prev);
                setError(null);
                setSuccessMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#0B4F28] text-[#0B4F28] hover:bg-[#EEF8EE] text-xs font-semibold cursor-pointer"
            >
              {editing ? (
                <>
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel Edit</span>
                </>
              ) : (
                <>
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-5">
        {successMsg && (
          <div className="rounded-xl bg-[#EEF8EE] border border-[#CBE5CE] px-4 py-3 text-xs sm:text-sm font-medium text-[#0B4F28]">
            {successMsg}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {/* Profile Completion Indicator */}
        <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DC] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#0B4F28]">
              Profile Completion
            </span>
            <span className="text-xs font-bold text-[#0B4F28] tabular-nums">
              {completion.percent}% ({completion.completedCount}/{completion.totalCount} complete)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#E6E3D8] overflow-hidden">
            <div
              className="h-full bg-[#14A436] transition-all duration-300"
              style={{ width: `${completion.percent}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {completion.items.map((item) => (
              <span
                key={item.label}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                  item.done
                    ? 'bg-[#E8F5EA] text-[#0B4F28]'
                    : 'bg-amber-50 text-amber-900 border border-amber-200'
                }`}
              >
                {item.done ? <CheckCircle2 className="w-3 h-3" /> : <span>•</span>}
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Official Email Verification Notice (separate from Verified Badge) */}
        {!organization.emailVerified && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-amber-950 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  <span>Official Email Verification Required</span>
                </p>
                <p className="text-xs text-amber-900 mt-0.5">
                  Verify <strong>{organization.officialEmail}</strong> to activate your organization
                  account. Verified Organization badges remain reviewed separately by platform
                  personnel.
                </p>
              </div>
              <button
                type="button"
                disabled={sendingCode}
                onClick={handleSendVerification}
                className="px-3.5 py-1.5 rounded-full bg-amber-900 hover:bg-amber-950 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {sendingCode ? 'Sending...' : 'Send Verification Code'}
              </button>
            </div>

            {previewCode && (
              <p className="text-xs text-amber-950 bg-white/80 border border-amber-200 rounded-lg px-3 py-1.5 inline-block">
                Preview Verification Code:{' '}
                <code className="font-mono font-bold tracking-wider">{previewCode}</code>
              </p>
            )}

            <form onSubmit={handleVerifyEmail} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value)}
                placeholder="Enter 6-digit verification code"
                aria-label="Official email verification code"
                className="min-h-[38px] px-3 rounded-xl border border-amber-300 bg-white text-xs text-[#124630] focus:outline-none focus:border-[#0B4F28]"
              />
              <button
                type="submit"
                disabled={verifying || !verificationCode.trim()}
                className="px-4 min-h-[38px] rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {verifying ? 'Verifying...' : 'Verify Email'}
              </button>
            </form>
          </div>
        )}

        {editing ? (
          <form onSubmit={handleSave} className="space-y-4 pt-1">
            {/* Protected Immutable Fields Notice */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#F4F7F4] border border-[#DCE6DE] p-3.5">
              <div>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-[#5A7564]">
                  <Lock className="w-3 h-3" /> Organization ID (Protected)
                </span>
                <p className="text-xs font-mono font-semibold text-[#124630] mt-0.5">
                  {organization.organizationId}
                </p>
              </div>
              <div>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-[#5A7564]">
                  <Lock className="w-3 h-3" /> Account Owner ID (Protected)
                </span>
                <p className="text-xs font-mono font-semibold text-[#124630] mt-0.5 truncate">
                  {organization.userId}
                </p>
              </div>
            </div>

            {/* Logo Edit */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-16 h-16 rounded-2xl border border-[#D4E2DA] overflow-hidden bg-[#FAF8F2] flex items-center justify-center">
                {logoPreview ? (
                  <img src={logoPreview} alt="Logo preview" className="w-full h-full object-cover" />
                ) : (
                  <Building2 className="w-6 h-6 text-[#5A7564]" />
                )}
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#F3F8F3] cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Upload New Logo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Organization Name
                </label>
                <input
                  type="text"
                  required
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Organization Type
                </label>
                <select
                  value={organizationType}
                  onChange={(e) => setOrganizationType(e.target.value as OrganizationType)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm"
                >
                  {ORGANIZATION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Official Email Address
                </label>
                <input
                  type="email"
                  required
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Mobile Number (with Country Code)
                </label>
                <input
                  type="tel"
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="+91 9876543210"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">City</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">State</label>
                <input
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Street Address
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#425F4D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div className="p-3.5 rounded-xl bg-[#FAFDFB] border border-[#E6EFEA]">
              <p className="text-xs text-[#5A7564] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#0B4F28]" />
                <span>Official Email</span>
              </p>
              <p className="font-semibold text-[#124630] mt-1 break-all">
                {organization.officialEmail}
              </p>
              <p className="text-[11px] mt-1 text-[#4A6B5C]">
                {organization.emailVerified ? '✓ Email Verified' : 'Unverified email'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAFDFB] border border-[#E6EFEA]">
              <p className="text-xs text-[#5A7564] flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#0B4F28]" />
                <span>Mobile Number</span>
              </p>
              <p className="font-semibold text-[#124630] mt-1 tabular-nums">
                {organization.mobileNumber || 'Not provided yet'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAFDFB] border border-[#E6EFEA] sm:col-span-2 lg:col-span-1">
              <p className="text-xs text-[#5A7564] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#0B4F28]" />
                <span>Location</span>
              </p>
              <p className="font-semibold text-[#124630] mt-1">
                {organization.location || 'Address not set'}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
