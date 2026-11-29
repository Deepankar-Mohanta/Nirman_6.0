import {
  AlertTriangle,
  ArrowRight,
  Award,
  BadgeCheck,
  CheckCircle2,
  Crown,
  Globe,
  Info,
  Leaf,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authService } from '../services/authService';
import { platformService } from '../services/platformService';
import type {
  AuthUser,
  OrganizationProfile,
  PremiumOverview,
} from '../types/platform';
import { PremiumGoalTrackerPanel } from './PremiumGoalTrackerPanel';
import { PremiumPublicProfilePanel } from './PremiumPublicProfilePanel';
import { PremiumQrCodePanel } from './PremiumQrCodePanel';
import { PremiumUrgentRequestsPanel } from './PremiumUrgentRequestsPanel';

export type PremiumSubTab = 'overview' | 'urgent' | 'public-profile' | 'qr' | 'goals';

interface OrganizationPremiumWorkspaceProps {
  user: AuthUser;
  organization: OrganizationProfile;
  initialSubTab?: PremiumSubTab;
  onUserAndOrgUpdated: (user: AuthUser, organization?: OrganizationProfile) => void;
  onOpenPublicProfile?: (orgId: string) => void;
  onUrgentOrGoalMutated?: () => void;
}

const PREMIUM_FEATURES: Array<{
  id: Exclude<PremiumSubTab, 'overview'>;
  title: string;
  shortDesc: string;
  previewDetail: string;
  icon: typeof AlertTriangle;
  badge: string;
}> = [
  {
    id: 'urgent',
    title: 'Urgent Donation Request System',
    shortDesc:
      'Publish prioritized URGENT needs with item quantities, urgency levels, deadlines, and verified fulfillment tracking.',
    previewDetail:
      'Highlighted in the donor feed with category & location search, live received vs. remaining counters, and automatic fulfillment/expiry.',
    icon: AlertTriangle,
    badge: 'Feature 1',
  },
  {
    id: 'public-profile',
    title: 'Public Organization Profile Showcase',
    shortDesc:
      'Build and publish a shareable public organization page with mission, achievements, accepted categories, and privacy controls.',
    previewDetail:
      'Accessible via a unique public URL without login once published, displaying real verified donation statistics.',
    icon: Globe,
    badge: 'Feature 2',
  },
  {
    id: 'qr',
    title: 'Organization QR Code Generator',
    shortDesc:
      'Generate scannable QR codes linking to your public profile, campaigns, or urgent requests with optional logo branding.',
    previewDetail:
      'Live preview, PNG & SVG downloads, copyable share links, regeneration, and QR history management.',
    icon: QrCode,
    badge: 'Feature 3',
  },
  {
    id: 'goals',
    title: 'Donation Goal Progress Tracker',
    shortDesc:
      'Create monthly, annual, or campaign donation goals with animated progress bars and verified donation counting.',
    previewDetail:
      'Duplicate-proof receipt tracking, auto-completion at target, public display toggles, and a compact dashboard summary.',
    icon: Target,
    badge: 'Feature 4',
  },
];

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrganizationPremiumWorkspace({
  user,
  organization,
  initialSubTab = 'overview',
  onUserAndOrgUpdated,
  onOpenPublicProfile,
  onUrgentOrGoalMutated,
}: OrganizationPremiumWorkspaceProps) {
  const [overview, setOverview] = useState<PremiumOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<PremiumSubTab>(initialSubTab);

  // Demo confirmation modal state
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadOverview = useCallback(async () => {
    if (user.role !== 'organization') return;
    setLoading(true);
    setError(null);
    try {
      const data = await platformService.getPremiumOverview();
      setOverview(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load Organization Premium details.'
      );
    } finally {
      setLoading(false);
    }
  }, [user.role]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (user.role !== 'organization') {
    return null;
  }

  const isDemoPremiumActive = Boolean(overview?.activeDemoPremium ?? user.hasPremium);
  const currentOrg = overview?.organization ?? organization;

  const handleConfirmDemoSubscription = async () => {
    setActivating(true);
    setError(null);
    try {
      const res = await platformService.activateDemoPremium();
      authService.updateProfileLocally?.(res.user, res.organization);
      onUserAndOrgUpdated(res.user, res.organization);
      setConfirmModalOpen(false);
      setSuccessBanner(res.message || 'Demo Premium activated successfully!');
      await loadOverview();
      setActiveSubTab('overview');
      onUrgentOrGoalMutated?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to activate Demo Premium subscription.'
      );
    } finally {
      setActivating(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="bg-white rounded-2xl border border-[#E8E5DC] p-8 space-y-4 animate-pulse">
        <div className="h-6 w-64 bg-[#EFECE4] rounded" />
        <div className="h-4 w-96 max-w-full bg-[#F4F1EA] rounded" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="h-32 rounded-xl bg-[#FAF8F2]" />
          <div className="h-32 rounded-xl bg-[#FAF8F2]" />
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-6">
      {/* Success Banner */}
      {successBanner && (
        <div
          role="status"
          className="rounded-2xl bg-[#EEF8EE] border border-[#B7E4C7] px-5 py-4 flex items-center justify-between gap-3 text-sm text-[#0B4F28] shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[#14A436] shrink-0" />
            <span className="font-semibold">{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            aria-label="Dismiss success notification"
            className="p-1 rounded-full hover:bg-[#D8F3DC] text-[#0B4F28] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 px-5 py-3.5 flex items-center justify-between gap-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="p-1 rounded-full hover:bg-red-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Organization Premium Status Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B4F28] via-[#105E31] to-[#166D3B] text-white p-6 sm:p-8 shadow-[0_6px_24px_rgba(11,79,40,0.14)]">
        <div className="flex flex-wrap items-start justify-between gap-5 relative z-10">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-white/95 border border-white/30 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
              {currentOrg.logoUrl ? (
                <img
                  src={currentOrg.logoUrl}
                  alt={currentOrg.organizationName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Crown className="w-7 h-7 text-[#0B4F28]" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-white/15 text-[#D8F3DC] border border-white/20">
                  <Crown className="w-3.5 h-3.5 text-[#F5B700]" />
                  Organization Exclusive
                </span>
                {isDemoPremiumActive ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D8F3DC] text-[#0B4F28]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#14A436]" />
                    Demo Premium Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/20 text-amber-100 border border-amber-300/30">
                    <Lock className="w-3 h-3" />
                    Not Subscribed
                  </span>
                )}
              </div>

              <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight leading-tight">
                {currentOrg.organizationName} — Premium Membership
              </h2>
              <p className="text-sm text-[#D8F3DC]/90 mt-1 max-w-2xl">
                {isDemoPremiumActive
                  ? 'Your organization has active Demo Premium access (₹500 Demo Subscription). All four Premium tools are unlocked below.'
                  : 'Unlock Urgent Donation Requests, Public Profile Showcase, QR Code Generator, and Donation Goal Progress Tracker for ₹500 (Demo Subscription — no real payment).'}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
            <div className="inline-flex items-baseline gap-1.5 bg-white/10 border border-white/20 rounded-xl px-4 py-2">
              <span className="text-2xl font-bold text-[#F5B700] tabular-nums">
                ₹{overview?.priceInr ?? 500}
              </span>
              <span className="text-xs font-medium text-[#D8F3DC]">Demo Subscription</span>
            </div>
            {user.isVerified ? (
              <span className="inline-flex items-center gap-1 text-xs text-[#B7E4C7]">
                <BadgeCheck className="w-4 h-4 text-[#4ADE80]" />
                Verified Organization
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-white/75">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verification badge reviewed separately
              </span>
            )}
          </div>
        </div>
      </div>

      {/* NOT SUBSCRIBED STATE: Subscription Card + Locked Previews */}
      {!isDemoPremiumActive ? (
        <div className="space-y-6">
          {/* Professional ₹500 Demo Subscription Card */}
          <div className="bg-white rounded-2xl border-2 border-[#0B4F28]/20 shadow-[0_4px_20px_rgba(11,79,40,0.06)] overflow-hidden">
            <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEF8EE] border border-[#CBE5CE] text-xs font-semibold text-[#0B4F28]">
                  <Sparkles className="w-3.5 h-3.5 text-[#14A436]" />
                  <span>Demo Subscription • No Real Payment Required</span>
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-[#0B4F28]">Premium Membership</h3>
                  <div className="flex items-baseline gap-2.5 mt-1.5">
                    <span className="text-4xl font-bold text-[#14331F] tabular-nums">₹500</span>
                    <span className="text-sm font-medium text-[#4D6B59]">
                      Demo Subscription (simulated activation)
                    </span>
                  </div>
                </div>

                <p className="text-sm text-[#425F4D] leading-relaxed">
                  Designed exclusively for registered organizations on Lives Transformed to amplify
                  urgent community needs, showcase verified impact publicly, share scannable QR
                  codes, and track donation goals.
                </p>

                <ul className="space-y-2.5 pt-1">
                  {PREMIUM_FEATURES.map((feat) => (
                    <li key={feat.id} className="flex items-start gap-2.5 text-sm text-[#14331F]">
                      <CheckCircle2 className="w-4 h-4 text-[#14A436] shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-semibold">{feat.title}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-[#FAF8F2] border border-[#E8E5DC] p-6 space-y-4">
                <div className="flex items-start gap-2.5 text-xs text-[#425F4D] bg-white rounded-xl border border-[#EAE7DD] p-3.5">
                  <Info className="w-4 h-4 text-[#0B4F28] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Demonstration Mode:</strong> Clicking below opens a demo confirmation
                    step. No Razorpay, Stripe, UPI, bank, or card details are collected and no real
                    money is charged.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setConfirmModalOpen(true)}
                  className="w-full min-h-[48px] px-6 py-3 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] font-bold text-sm sm:text-base shadow-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Crown className="w-5 h-5" />
                  <span>Activate Premium – ₹500</span>
                </button>

                <p className="text-[11px] text-center text-[#5A7564]">
                  Organization ID: <span className="font-mono font-semibold">{currentOrg.organizationId}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Locked Feature Previews */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[#0B4F28]">
                  Locked Premium Features Preview
                </h3>
                <p className="text-xs text-[#5A7564]">
                  Activate your ₹500 Demo Subscription above to unlock all four organization tools.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F3F5EE] border border-[#DFE6DD] text-xs font-semibold text-[#4D6B59]">
                <Lock className="w-3.5 h-3.5" />4 Features Locked
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {PREMIUM_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.id}
                    className="relative bg-white/90 rounded-2xl border border-[#E8E5DC] p-5 flex flex-col justify-between gap-4 opacity-90"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-[#EEF8EE] text-[#0B4F28] flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5A7564]">
                              {feat.badge}
                            </span>
                            <h4 className="font-bold text-[#14331F] text-sm sm:text-base">
                              {feat.title}
                            </h4>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF8F2] border border-[#E5E2D8] text-[11px] font-semibold text-[#5A7564] shrink-0">
                          <Lock className="w-3 h-3" />
                          Locked
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-[#425F4D] leading-relaxed">
                        {feat.shortDesc}
                      </p>
                      <p className="text-xs text-[#5A7564] bg-[#FAF8F2] rounded-xl border border-[#EFECE4] px-3 py-2">
                        {feat.previewDetail}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setConfirmModalOpen(true)}
                      className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4F28] hover:underline cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Unlock with Demo Premium – ₹500</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* ACTIVE DEMO PREMIUM STATE: Management Bar + Sub-Navigation + 4 Unlocked Features */
        <div className="space-y-6">
          {/* Premium Management Summary Card */}
          <div className="bg-white rounded-2xl border border-[#CFE6D2] px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_2px_10px_rgba(11,79,40,0.04)]">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" />
                <span className="font-bold text-[#0B4F28]">Status: Active (Demo Premium)</span>
              </div>
              <span className="text-[#4D6B59]">
                Plan: <strong className="text-[#14331F]">Demo Subscription – ₹500</strong>
              </span>
              <span className="text-[#4D6B59]">
                Activated:{' '}
                <strong className="text-[#14331F]">
                  {formatDateTime(overview?.subscription?.activatedAt)}
                </strong>
              </span>
            </div>
            <span className="text-[11px] font-medium px-3 py-1 rounded-full bg-[#FAF8F2] border border-[#E5E2D8] text-[#5A7564]">
              Demo Mode • No real payment processed
            </span>
          </div>

          {/* Sub-Navigation Tabs */}
          <div
            role="tablist"
            aria-label="Organization Premium features"
            className="flex flex-wrap items-center gap-2 border-b border-[#E8E5DC] pb-3"
          >
            {[
              { id: 'overview' as const, label: 'Overview', icon: Crown },
              { id: 'urgent' as const, label: 'Urgent Requests', icon: AlertTriangle },
              { id: 'public-profile' as const, label: 'Public Profile', icon: Globe },
              { id: 'qr' as const, label: 'QR Code Generator', icon: QrCode },
              { id: 'goals' as const, label: 'Goal Tracker', icon: Target },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0B4F28] text-white shadow-xs'
                      : 'bg-white text-[#14331F] border border-[#E5E2D8] hover:bg-[#EEF8EE] hover:text-[#0B4F28]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Sub-Tab: Overview */}
          {activeSubTab === 'overview' && (
            <div className="space-y-6">
              {/* Quick-launch cards for all 4 unlocked Premium features */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PREMIUM_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.id}
                      className="bg-white rounded-2xl border border-[#E8E5DC] hover:border-[#0B4F28]/40 p-5 flex flex-col justify-between gap-4 transition-colors shadow-[0_2px_10px_rgba(11,79,40,0.03)]"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[#EEF8EE] text-[#0B4F28] flex items-center justify-center shrink-0">
                              <Icon className="w-5 h-5" />
                            </div>
                            <div>
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5A7564]">
                                {feat.badge}
                              </span>
                              <h3 className="font-bold text-[#14331F] text-base">{feat.title}</h3>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D8F3DC] text-[#0B4F28] text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Unlocked
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-[#425F4D] leading-relaxed">
                          {feat.shortDesc}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveSubTab(feat.id)}
                        className="self-start inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <span>Open {feat.title.split(' ')[0]} Tool</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Existing Ecological Impact Dashboard */}
              {overview && (
                <div className="bg-white rounded-2xl border border-[#E8E5DC] p-6 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <Leaf className="w-5 h-5 text-[#0B4F28]" />
                    <h3 className="font-bold text-[#0B4F28]">Ecological Impact Dashboard</h3>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                    <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                      <p className="text-xs text-[#5A7564]">Meals Diverted</p>
                      <p className="text-xl font-bold text-[#0B4F28]">
                        {overview.ecologicalImpact.mealsDiverted}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                      <p className="text-xs text-[#5A7564]">Items Reused</p>
                      <p className="text-xl font-bold text-[#0B4F28]">
                        {overview.ecologicalImpact.itemsReused}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                      <p className="text-xs text-[#5A7564]">CO₂ Saved</p>
                      <p className="text-xl font-bold text-[#0B4F28]">
                        {overview.ecologicalImpact.co2SavedKg} kg
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                      <p className="text-xs text-[#5A7564]">Waste Diverted</p>
                      <p className="text-xl font-bold text-[#0B4F28]">
                        {overview.ecologicalImpact.wasteDivertedKg} kg
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Existing Global Organizational Impact Leaderboard */}
              {overview && overview.leaderboard.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#E8E5DC] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#EFECE4] flex items-center gap-2">
                    <Award className="w-5 h-5 text-[#0B4F28]" />
                    <h3 className="font-bold text-[#0B4F28]">
                      Global Organizational Impact Leaderboard
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#FAF8F2] text-xs uppercase text-[#5A7564]">
                        <tr>
                          <th className="px-6 py-3">Rank</th>
                          <th className="px-6 py-3">Organization</th>
                          <th className="px-6 py-3 text-right">Donations</th>
                          <th className="px-6 py-3 text-right">CO₂ Saved</th>
                          <th className="px-6 py-3 text-right">People Reached</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1EEE6] tabular-nums">
                        {overview.leaderboard.map((row) => (
                          <tr key={row.rank}>
                            <td className="px-6 py-3.5 font-semibold">#{row.rank}</td>
                            <td className="px-6 py-3.5 font-medium flex items-center gap-1.5">
                              <span>{row.organizationName}</span>
                              {row.isVerified && (
                                <BadgeCheck className="w-4 h-4 text-[#16A34A]" />
                              )}
                            </td>
                            <td className="px-6 py-3.5 text-right">{row.donationsCompleted}</td>
                            <td className="px-6 py-3.5 text-right">{row.co2SavedKg} kg</td>
                            <td className="px-6 py-3.5 text-right">{row.peopleReached}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sub-Tab: Feature 1 — Urgent Donation Request System */}
          {activeSubTab === 'urgent' && (
            <PremiumUrgentRequestsPanel
              organization={currentOrg}
              onDataChanged={() => {
                onUrgentOrGoalMutated?.();
                loadOverview();
              }}
            />
          )}

          {/* Sub-Tab: Feature 2 — Public Organization Profile Showcase */}
          {activeSubTab === 'public-profile' && (
            <PremiumPublicProfilePanel
              organization={currentOrg}
              user={user}
              onOrganizationUpdated={(updatedOrg) => {
                setOverview((prev) =>
                  prev ? { ...prev, organization: updatedOrg } : prev
                );
                authService.updateProfileLocally?.(user, updatedOrg);
                onUserAndOrgUpdated(user, updatedOrg);
              }}
              onOpenPublicUrl={onOpenPublicProfile}
            />
          )}

          {/* Sub-Tab: Feature 3 — Organization QR Code Generator */}
          {activeSubTab === 'qr' && <PremiumQrCodePanel organization={currentOrg} />}

          {/* Sub-Tab: Feature 4 — Donation Goal Progress Tracker */}
          {activeSubTab === 'goals' && (
            <PremiumGoalTrackerPanel
              onDataChanged={() => {
                onUrgentOrGoalMutated?.();
                loadOverview();
              }}
            />
          )}
        </div>
      )}

      {/* Demo Subscription Confirmation Modal */}
      {confirmModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-premium-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E2D8] shadow-2xl overflow-hidden">
            <div className="bg-[#0B4F28] text-white px-6 py-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Crown className="w-5 h-5 text-[#F5B700]" />
                <h3 id="demo-premium-modal-title" className="text-lg font-bold">
                  Demo Subscription Confirmation
                </h3>
              </div>
              <button
                type="button"
                disabled={activating}
                onClick={() => setConfirmModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DC] p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#5A7564]">
                    Organization Plan
                  </p>
                  <p className="text-base font-bold text-[#0B4F28]">
                    Premium Membership (Demo)
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-[#14331F] tabular-nums">₹500</p>
                  <p className="text-[11px] text-[#5A7564]">Demo Price</p>
                </div>
              </div>

              <div className="rounded-xl bg-[#EEF8EE] border border-[#CBE5CE] p-4 text-xs sm:text-sm text-[#14331F] space-y-2 leading-relaxed">
                <p className="font-semibold text-[#0B4F28]">
                  This is a Demo Subscription — no real payment will be processed.
                </p>
                <p>
                  You will not be asked for card numbers, UPI IDs, or bank credentials, and ₹500
                  will not be charged. Confirming activates Demo Premium for{' '}
                  <strong>{currentOrg.organizationName}</strong> and unlocks all four organization
                  Premium features immediately.
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={activating}
                  onClick={() => setConfirmModalOpen(false)}
                  className="px-4 py-2.5 rounded-full border border-[#D4DFD7] text-sm font-semibold text-[#14331F] hover:bg-[#FAF8F2] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={activating}
                  onClick={handleConfirmDemoSubscription}
                  className="px-5 py-2.5 rounded-full bg-[#F5B700] hover:bg-[#E2A900] disabled:opacity-60 text-[#14331C] text-sm font-bold shadow-xs transition-colors cursor-pointer"
                >
                  {activating ? 'Activating Demo Premium...' : 'Confirm Demo Subscription'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
