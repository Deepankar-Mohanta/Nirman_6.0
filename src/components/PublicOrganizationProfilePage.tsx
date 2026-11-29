import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Heart,
  Mail,
  MapPin,
  Phone,
  Share2,
  Target,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { platformService } from '../services/platformService';
import type { PublicOrganizationShowcase } from '../types/platform';

interface PublicOrganizationProfilePageProps {
  orgId: string;
  isAuthenticated: boolean;
  isOrganizationUser: boolean;
  onNavigate: (
    route: '/' | '/login' | '/register' | '/dashboard' | '/organization/dashboard'
  ) => void;
}

function formatDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function PublicOrganizationProfilePage({
  orgId,
  isAuthenticated,
  isOrganizationUser,
  onNavigate,
}: PublicOrganizationProfilePageProps) {
  const [showcase, setShowcase] = useState<PublicOrganizationShowcase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const highlightUrgentId = new URLSearchParams(window.location.search).get('urgent');
  const highlightGoalId = new URLSearchParams(window.location.search).get('goal');

  useEffect(() => {
    setLoading(true);
    setError(null);
    platformService
      .getPublicProfile(orgId)
      .then((res) => setShowcase(res.showcase))
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : 'This organization profile is not published or could not be found.'
        );
      })
      .finally(() => setLoading(false));
  }, [orgId]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleShare = async () => {
    if (navigator.share && showcase) {
      try {
        await navigator.share({
          title: `${showcase.organizationName} – Lives Transformed`,
          text: showcase.mission || showcase.about,
          url: window.location.href,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyUrl();
  };

  return (
    <div className="min-h-screen bg-[#FAF8F2] text-[#14331F]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-[#0B4F28] text-white px-4 sm:px-8 py-3.5 shadow-sm">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() =>
              onNavigate(
                isAuthenticated
                  ? isOrganizationUser
                    ? '/organization/dashboard'
                    : '/dashboard'
                  : '/'
              )
            }
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/95 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isAuthenticated ? 'Back to Dashboard' : 'Lives Transformed'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#8BF285]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Link Copied' : 'Copy Profile Link'}</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] text-xs font-semibold cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#E8E5DC] p-12 text-center text-sm text-[#5A7564]">
            Loading organization profile...
          </div>
        ) : error || !showcase ? (
          <div className="bg-white rounded-2xl border border-[#E8E5DC] p-10 text-center space-y-4 max-w-lg mx-auto mt-10">
            <Building2 className="w-10 h-10 text-[#5A7564] mx-auto" />
            <h1 className="text-xl font-bold text-[#0B4F28]">Public Profile Unavailable</h1>
            <p className="text-sm text-[#5A7564]">
              {error || 'This organization has not published a public showcase profile yet.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-6 py-2.5 rounded-full bg-[#0B4F28] text-white text-sm font-semibold cursor-pointer"
            >
              Return Home
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Hero Cover & Identity Card */}
            <section className="bg-white rounded-2xl border border-[#E8E5DC] overflow-hidden shadow-[0_4px_20px_rgba(11,79,40,0.06)]">
              <div className="h-44 sm:h-56 bg-gradient-to-r from-[#0B4F28] via-[#156B38] to-[#269350] relative">
                {showcase.coverImage && (
                  <img
                    src={showcase.coverImage}
                    alt={`${showcase.organizationName} cover`}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="px-6 pb-6 sm:px-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
                  <div className="flex items-end gap-4">
                    <div className="w-24 h-24 rounded-2xl bg-white border-4 border-white shadow-lg overflow-hidden flex items-center justify-center shrink-0">
                      {showcase.logoUrl ? (
                        <img
                          src={showcase.logoUrl}
                          alt={`${showcase.organizationName} logo`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Building2 className="w-10 h-10 text-[#0B4F28]" />
                      )}
                    </div>
                    <div className="pb-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B4F28] leading-tight">
                          {showcase.organizationName}
                        </h1>
                        {showcase.isVerified && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#D8F3DC] text-[#0B4F28]">
                            <BadgeCheck className="w-4 h-4 text-[#16A34A]" />
                            Verified
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#4D6B59] mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#124630]">
                          {showcase.organizationType}
                        </span>
                        {showcase.location && (
                          <span className="inline-flex items-center gap-1">
                            · <MapPin className="w-3.5 h-3.5 text-[#0B4F28]" />
                            {showcase.location}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate(isAuthenticated ? '/dashboard' : '/login')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] font-semibold text-sm shadow-xs cursor-pointer"
                  >
                    <Heart className="w-4 h-4" />
                    <span>{isAuthenticated ? 'Donate Now' : 'Sign In to Donate'}</span>
                  </button>
                </div>

                {/* Stats Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-5 border-t border-[#EFECE4] tabular-nums">
                  <div className="rounded-xl bg-[#FAF8F2] border border-[#EAE7DD] p-4">
                    <p className="text-xs text-[#5A7564]">
                      Total Donations Received{' '}
                      {!showcase.stats.hasRealRecords && showcase.stats.totalDonationsReceived > 0
                        ? '(Demo Data)'
                        : ''}
                    </p>
                    <p className="text-2xl font-bold text-[#0B4F28] mt-1">
                      {showcase.stats.totalDonationsReceived.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FAF8F2] border border-[#EAE7DD] p-4">
                    <p className="text-xs text-[#5A7564]">Completed Campaigns</p>
                    <p className="text-2xl font-bold text-[#0B4F28] mt-1">
                      {showcase.stats.completedCampaigns}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FAF8F2] border border-[#EAE7DD] p-4">
                    <p className="text-xs text-[#5A7564]">Active Urgent Requests</p>
                    <p className="text-2xl font-bold text-red-700 mt-1">
                      {showcase.stats.activeUrgentRequestsCount}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* About, Mission & Contact */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <section className="bg-white rounded-2xl border border-[#E8E5DC] p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-bold text-[#0B4F28] mb-1.5">
                      About the Organization
                    </h2>
                    <p className="text-sm text-[#2F4E3B] leading-relaxed">
                      {showcase.about ||
                        'This organization coordinates verified community donations through Lives Transformed.'}
                    </p>
                  </div>

                  {showcase.mission && (
                    <div className="pt-4 border-t border-[#EFECE4]">
                      <h2 className="text-base font-bold text-[#0B4F28] mb-1.5">
                        Mission &amp; Objectives
                      </h2>
                      <p className="text-sm text-[#2F4E3B] leading-relaxed">{showcase.mission}</p>
                    </div>
                  )}

                  {showcase.acceptedCategories.length > 0 && (
                    <div className="pt-4 border-t border-[#EFECE4]">
                      <h2 className="text-base font-bold text-[#0B4F28] mb-2.5">
                        Categories of Items Accepted
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        {showcase.acceptedCategories.map((cat) => (
                          <span
                            key={cat}
                            className="px-3 py-1 rounded-full text-xs font-semibold bg-[#EEF8EE] text-[#0B4F28] border border-[#CFE6D2]"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {showcase.achievements.length > 0 && (
                    <div className="pt-4 border-t border-[#EFECE4]">
                      <h2 className="text-base font-bold text-[#0B4F28] mb-2.5 flex items-center gap-2">
                        <Award className="w-4 h-4" />
                        <span>Organization Achievements</span>
                      </h2>
                      <ul className="space-y-2">
                        {showcase.achievements.map((item, idx) => (
                          <li
                            key={`${item}-${idx}`}
                            className="flex items-start gap-2 text-sm text-[#2F4E3B]"
                          >
                            <span className="text-[#14A436] font-bold">•</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>

                {/* Active Urgent Requests */}
                {showcase.activeUrgentRequests.length > 0 && (
                  <section className="bg-white rounded-2xl border border-[#E8E5DC] p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-red-600" />
                      <h2 className="text-base font-bold text-[#0B4F28]">
                        Active Urgent Donation Requests
                      </h2>
                    </div>

                    <div className="space-y-3">
                      {showcase.activeUrgentRequests.map((req) => {
                        const remaining = Math.max(0, req.quantityRequired - req.quantityReceived);
                        const pct = Math.min(
                          100,
                          Math.round((req.quantityReceived / Math.max(1, req.quantityRequired)) * 100)
                        );
                        const isHighlighted = highlightUrgentId === req.id;
                        return (
                          <article
                            key={req.id}
                            className={`rounded-xl border p-4 space-y-2.5 ${
                              isHighlighted
                                ? 'border-red-500 bg-red-50/40 ring-2 ring-red-200'
                                : 'border-[#E8E5DC] bg-[#FAF8F2]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white uppercase">
                                URGENT · {req.urgencyLevel}
                              </span>
                              <span className="text-xs text-[#5A7564] inline-flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" />
                                Deadline: {formatDate(req.deadline)}
                              </span>
                            </div>
                            <h3 className="font-bold text-[#14331F]">{req.title}</h3>
                            <p className="text-xs text-[#425F4D]">{req.reason}</p>
                            <div className="h-2 rounded-full bg-[#E6E3D8] overflow-hidden">
                              <div
                                className="h-full bg-[#14A436] rounded-full transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex flex-wrap justify-between text-xs text-[#4D6B59] tabular-nums">
                              <span>
                                Received: <strong>{req.quantityReceived}</strong> /{' '}
                                {req.quantityRequired}
                              </span>
                              <span className="text-red-700 font-semibold">
                                {remaining} remaining
                              </span>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Public Donation Goals */}
                {showcase.publicGoals.length > 0 && (
                  <section className="bg-white rounded-2xl border border-[#E8E5DC] p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <Target className="w-5 h-5 text-[#0B4F28]" />
                      <h2 className="text-base font-bold text-[#0B4F28]">
                        Donation Goals Progress
                      </h2>
                    </div>

                    <div className="space-y-3">
                      {showcase.publicGoals.map((goal) => {
                        const remaining = Math.max(0, goal.targetQuantity - goal.quantityReceived);
                        const pct = Math.min(
                          100,
                          Math.round((goal.quantityReceived / Math.max(1, goal.targetQuantity)) * 100)
                        );
                        const isHighlighted = highlightGoalId === goal.id;
                        return (
                          <div
                            key={goal.id}
                            className={`rounded-xl border p-4 space-y-2 ${
                              isHighlighted
                                ? 'border-[#0B4F28] bg-[#EEF8EE] ring-2 ring-[#0B4F28]/20'
                                : 'border-[#E8E5DC] bg-[#FAF8F2]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="font-bold text-sm text-[#14331F]">{goal.goalName}</h3>
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D8F3DC] text-[#0B4F28] capitalize">
                                {goal.status} · {pct}%
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-[#E6E3D8] overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#0B4F28] to-[#22C55E] rounded-full transition-all duration-700"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex flex-wrap justify-between text-xs text-[#4D6B59] tabular-nums">
                              <span>
                                Target: {goal.targetQuantity.toLocaleString()} · Received:{' '}
                                <strong>{goal.quantityReceived.toLocaleString()}</strong>
                              </span>
                              <span>Remaining: {remaining.toLocaleString()}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>

              {/* Right Column: Public Contact & Social Links */}
              <aside className="space-y-4">
                <section className="bg-white rounded-2xl border border-[#E8E5DC] p-6 space-y-4">
                  <h2 className="text-base font-bold text-[#0B4F28]">Contact &amp; Links</h2>
                  <div className="space-y-3 text-sm">
                    {showcase.publicContact.officialEmail && (
                      <div className="flex items-start gap-2.5">
                        <Mail className="w-4 h-4 text-[#0B4F28] mt-0.5 shrink-0" />
                        <span className="break-all text-[#2F4E3B]">
                          {showcase.publicContact.officialEmail}
                        </span>
                      </div>
                    )}
                    {showcase.publicContact.mobileNumber && (
                      <div className="flex items-start gap-2.5">
                        <Phone className="w-4 h-4 text-[#0B4F28] mt-0.5 shrink-0" />
                        <span className="text-[#2F4E3B] tabular-nums">
                          {showcase.publicContact.mobileNumber}
                        </span>
                      </div>
                    )}
                    {showcase.publicContact.address && (
                      <div className="flex items-start gap-2.5">
                        <MapPin className="w-4 h-4 text-[#0B4F28] mt-0.5 shrink-0" />
                        <span className="text-[#2F4E3B]">{showcase.publicContact.address}</span>
                      </div>
                    )}
                    {!showcase.publicContact.officialEmail &&
                      !showcase.publicContact.mobileNumber &&
                      !showcase.publicContact.address && (
                        <p className="text-xs text-[#5A7564] italic">
                          Direct contact details are private per organization settings.
                        </p>
                      )}
                  </div>

                  {showcase.websiteUrl && (
                    <a
                      href={showcase.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B4F28] hover:underline pt-2 border-t border-[#EFECE4] w-full"
                    >
                      <Globe className="w-4 h-4" />
                      <span className="truncate">{showcase.websiteUrl}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  )}

                  {Object.values(showcase.socialLinks).some(Boolean) && (
                    <div className="pt-3 border-t border-[#EFECE4] space-y-2">
                      <p className="text-xs font-semibold text-[#5A7564]">Social Channels</p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(showcase.socialLinks).map(([platform, href]) =>
                          href ? (
                            <a
                              key={platform}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-full bg-[#FAF8F2] border border-[#DCE4DE] text-xs font-semibold text-[#0B4F28] capitalize hover:bg-[#EEF8EE]"
                            >
                              {platform}
                            </a>
                          ) : null
                        )}
                      </div>
                    </div>
                  )}
                </section>
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
