import {
  Award,
  BadgeCheck,
  Building2,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  ImagePlus,
  Lock,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { platformService } from '../services/platformService';
import type {
  AuthUser,
  OrganizationProfile,
  PublicOrganizationShowcase,
} from '../types/platform';

interface PremiumPublicProfilePanelProps {
  organization: OrganizationProfile;
  user: AuthUser;
  onOrganizationUpdated: (updated: OrganizationProfile) => void;
  onOpenPublicUrl?: (orgId: string) => void;
}

const ACCEPTED_CATEGORY_OPTIONS = [
  'Food & Cooked Meals',
  'Clothing and fabrics',
  'Winter Blankets',
  'Footwear',
  'Books and educational materials',
  'School supplies',
  'Hygiene essentials',
  'Household items',
  'Electronics',
  'Furniture',
  'Toys',
  'Accessibility and mobility equipment',
];

export function PremiumPublicProfilePanel({
  organization,
  user,
  onOrganizationUpdated,
  onOpenPublicUrl,
}: PremiumPublicProfilePanelProps) {
  const [about, setAbout] = useState(organization.about ?? '');
  const [mission, setMission] = useState(organization.mission ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(organization.websiteUrl ?? '');
  const [coverImage, setCoverImage] = useState(organization.coverImage ?? '');
  const [twitter, setTwitter] = useState(organization.socialLinks?.twitter ?? '');
  const [facebook, setFacebook] = useState(organization.socialLinks?.facebook ?? '');
  const [instagram, setInstagram] = useState(organization.socialLinks?.instagram ?? '');
  const [linkedin, setLinkedin] = useState(organization.socialLinks?.linkedin ?? '');

  const [showEmail, setShowEmail] = useState(
    organization.publicContactVisibility?.showEmail ?? true
  );
  const [showPhone, setShowPhone] = useState(
    organization.publicContactVisibility?.showPhone ?? false
  );
  const [showAddress, setShowAddress] = useState(
    organization.publicContactVisibility?.showAddress ?? true
  );

  const [acceptedCategories, setAcceptedCategories] = useState<string[]>(
    organization.acceptedCategories ?? ['Food & Cooked Meals', 'Clothing and fabrics']
  );
  const [achievements, setAchievements] = useState<string[]>(organization.achievements ?? []);
  const [newAchievement, setNewAchievement] = useState('');
  const [published, setPublished] = useState(Boolean(organization.published));

  const [previewShowcase, setPreviewShowcase] = useState<PublicOrganizationShowcase | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const publicUrl = `${window.location.origin}/organizations/${organization.organizationId}`;

  const loadPreview = useCallback(async () => {
    try {
      const res = await platformService.getPublicProfilePreview();
      setPreviewShowcase(res.showcase);
    } catch {
      // Ignore transient preview load errors
    }
  }, []);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  useEffect(() => {
    setAbout(organization.about ?? '');
    setMission(organization.mission ?? '');
    setWebsiteUrl(organization.websiteUrl ?? '');
    setCoverImage(organization.coverImage ?? '');
    setTwitter(organization.socialLinks?.twitter ?? '');
    setFacebook(organization.socialLinks?.facebook ?? '');
    setInstagram(organization.socialLinks?.instagram ?? '');
    setLinkedin(organization.socialLinks?.linkedin ?? '');
    setShowEmail(organization.publicContactVisibility?.showEmail ?? true);
    setShowPhone(organization.publicContactVisibility?.showPhone ?? false);
    setShowAddress(organization.publicContactVisibility?.showAddress ?? true);
    setAcceptedCategories(organization.acceptedCategories ?? []);
    setAchievements(organization.achievements ?? []);
    setPublished(Boolean(organization.published));
  }, [organization]);

  const handleCoverUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Cover image must be a PNG, JPG, WebP, or GIF file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Cover image must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleCategory = (cat: string) => {
    setAcceptedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleAddAchievement = () => {
    const clean = newAchievement.trim();
    if (!clean) return;
    setAchievements((prev) => [...prev, clean]);
    setNewAchievement('');
  };

  const handleSave = async (e?: FormEvent, overridePublished?: boolean) => {
    e?.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    const nextPublished = overridePublished !== undefined ? overridePublished : published;
    try {
      const res = await platformService.updatePublicProfile({
        about,
        mission,
        websiteUrl,
        coverImage: coverImage || '',
        socialLinks: {
          ...(twitter.trim() ? { twitter: twitter.trim() } : {}),
          ...(facebook.trim() ? { facebook: facebook.trim() } : {}),
          ...(instagram.trim() ? { instagram: instagram.trim() } : {}),
          ...(linkedin.trim() ? { linkedin: linkedin.trim() } : {}),
        },
        publicContactVisibility: {
          showEmail,
          showPhone,
          showAddress,
        },
        acceptedCategories,
        achievements,
        published: nextPublished,
      });
      setPublished(Boolean(res.organization.published));
      setPreviewShowcase(res.showcase);
      onOrganizationUpdated(res.organization);
      setSuccess(
        nextPublished
          ? 'Public Organization Profile saved and published! Anyone with the link can now view it.'
          : 'Public Organization Profile saved as draft (unpublished).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save public profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Could not copy link automatically. Please copy it from the URL box.');
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${organization.organizationName} – Lives Transformed`,
          text: mission || about || `Support ${organization.organizationName} on Lives Transformed.`,
          url: publicUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyLink();
  };

  return (
    <div className="space-y-5">
      {/* Top Status & Public URL Bar */}
      <div className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-[#0B4F28]">
                Public Organization Profile Showcase
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  published
                    ? 'bg-[#D8F3DC] text-[#0B4F28]'
                    : 'bg-amber-50 text-amber-900 border border-amber-200'
                }`}
              >
                {published ? 'Published (Public)' : 'Draft (Not Public Yet)'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#4D6B59]">
              Customize your public showcase page, control contact privacy, preview your page, and
              share your unique URL without requiring visitors to log in.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#0B4F28] text-[#0B4F28] hover:bg-[#EEF8EE] text-xs font-semibold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showPreview ? 'Back to Editor' : 'Preview Profile'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(undefined, !published)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                published
                  ? 'border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                  : 'bg-[#0B4F28] hover:bg-[#093E20] text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{published ? 'Unpublish Profile' : 'Publish Profile'}</span>
            </button>
          </div>
        </div>

        {/* Public Profile URL Box */}
        <div className="rounded-xl bg-[#FAF8F2] border border-[#E5E2D8] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5A7564]">
              Unique Public Profile URL
            </p>
            <p className="text-xs sm:text-sm font-mono text-[#0B4F28] truncate mt-0.5">
              {publicUrl}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#EEF8EE] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#14A436]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Link'}</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#EEF8EE] cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
            {published && onOpenPublicUrl && (
              <button
                type="button"
                onClick={() => onOpenPublicUrl(organization.organizationId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Public Page</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {success && (
        <div className="rounded-xl bg-[#EEF8EE] border border-[#B7E4C7] px-4 py-3 text-sm font-medium text-[#0B4F28] flex items-center justify-between gap-2">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-700 flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showPreview ? (
        /* Live Embedded Preview */
        <div className="bg-white rounded-2xl border-2 border-[#0B4F28]/30 overflow-hidden shadow-md">
          <div className="bg-[#0B4F28] text-white px-5 py-2.5 text-xs font-semibold flex items-center justify-between">
            <span>Live Public Profile Preview ({published ? 'Published' : 'Unpublished Draft'})</span>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="underline cursor-pointer"
            >
              Close Preview
            </button>
          </div>
          <div className="relative h-44 bg-gradient-to-r from-[#0B4F28] via-[#176E3A] to-[#289652]">
            {coverImage && (
              <img src={coverImage} alt="Organization cover" className="w-full h-full object-cover" />
            )}
          </div>
          <div className="px-6 pb-6">
            <div className="flex flex-wrap items-end gap-4 -mt-10 relative z-10">
              <div className="w-20 h-20 rounded-2xl bg-white border-4 border-white shadow-md overflow-hidden flex items-center justify-center">
                {organization.logoUrl ? (
                  <img
                    src={organization.logoUrl}
                    alt={organization.organizationName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Building2 className="w-8 h-8 text-[#0B4F28]" />
                )}
              </div>
              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-xl font-bold text-[#14331F]">
                    {organization.organizationName}
                  </h4>
                  {user.isVerified && organization.verificationBadgeStatus === 'approved' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D8F3DC] text-[#0B4F28]">
                      <BadgeCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                      Verified Organization
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5A7564]">
                  {organization.organizationType} · {organization.city}, {organization.state}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
              <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                <p className="text-xs text-[#5A7564]">Total Donations Received</p>
                <p className="text-xl font-bold text-[#0B4F28] tabular-nums">
                  {previewShowcase?.stats.totalDonationsReceived ?? 0}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                <p className="text-xs text-[#5A7564]">Completed Campaigns</p>
                <p className="text-xl font-bold text-[#0B4F28] tabular-nums">
                  {previewShowcase?.stats.completedCampaigns ?? 0}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                <p className="text-xs text-[#5A7564]">Active Urgent Needs</p>
                <p className="text-xl font-bold text-red-700 tabular-nums">
                  {previewShowcase?.stats.activeUrgentRequestsCount ?? 0}
                </p>
              </div>
            </div>

            {about && (
              <div className="mt-5">
                <h5 className="text-xs font-bold uppercase tracking-wide text-[#0B4F28] mb-1">
                  About
                </h5>
                <p className="text-sm text-[#2F4E3B] leading-relaxed">{about}</p>
              </div>
            )}

            {mission && (
              <div className="mt-4">
                <h5 className="text-xs font-bold uppercase tracking-wide text-[#0B4F28] mb-1">
                  Mission &amp; Objectives
                </h5>
                <p className="text-sm text-[#2F4E3B] leading-relaxed">{mission}</p>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-[#EFECE4] text-xs text-[#4D6B59] space-y-1">
              <p className="font-semibold text-[#124630]">Visible Public Contact Details:</p>
              {showEmail && <p>Email: {organization.officialEmail}</p>}
              {showPhone && <p>Phone: {organization.mobileNumber || 'Not set'}</p>}
              {showAddress && <p>Address: {organization.location || 'Not set'}</p>}
              {!showEmail && !showPhone && !showAddress && (
                <p className="italic">All direct contact details are hidden by your privacy settings.</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Editor Form */
        <form onSubmit={(e) => handleSave(e)} className="space-y-5">
          {/* Cover Image */}
          <div className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 space-y-3">
            <h4 className="text-sm font-bold text-[#0B4F28]">Cover Banner Image</h4>
            <div className="relative h-36 rounded-xl overflow-hidden border border-[#DCE4DE] bg-gradient-to-r from-[#0B4F28] via-[#19723C] to-[#2B9A55] flex items-center justify-center">
              {coverImage ? (
                <img src={coverImage} alt="Cover preview" className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs text-white/85 font-medium">
                  Default Botanical Green Gradient Cover
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{coverImage ? 'Change Cover Image' : 'Upload Cover Image'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleCoverUpload}
                  className="sr-only"
                />
              </label>
              {coverImage && (
                <button
                  type="button"
                  onClick={() => setCoverImage('')}
                  className="px-3.5 py-2 rounded-full border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                >
                  Remove Cover
                </button>
              )}
            </div>
          </div>

          {/* About & Mission */}
          <div className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 space-y-4">
            <h4 className="text-sm font-bold text-[#0B4F28]">Story, Mission &amp; Links</h4>
            <div>
              <label className="block text-xs font-semibold text-[#124630] mb-1">
                About the Organization
              </label>
              <textarea
                rows={3}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Share your organization's background, community programs, and impact..."
                className="w-full p-3.5 rounded-xl border border-[#DCE4DE] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#124630] mb-1">
                Mission &amp; Objectives
              </label>
              <textarea
                rows={3}
                value={mission}
                onChange={(e) => setMission(e.target.value)}
                placeholder="Describe your mission and how donations directly help beneficiaries..."
                className="w-full p-3.5 rounded-xl border border-[#DCE4DE] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Official Website URL
                </label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://yourorganization.org"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Instagram Link
                </label>
                <input
                  type="url"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="https://instagram.com/yourorg"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  LinkedIn Link
                </label>
                <input
                  type="url"
                  value={linkedin}
                  onChange={(e) => setLinkedin(e.target.value)}
                  placeholder="https://linkedin.com/company/yourorg"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Facebook / X (Twitter) Link
                </label>
                <input
                  type="url"
                  value={facebook || twitter}
                  onChange={(e) => setFacebook(e.target.value)}
                  placeholder="https://facebook.com/yourorg"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>
            </div>
          </div>

          {/* Privacy Controls */}
          <div className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0B4F28]" />
              <h4 className="text-sm font-bold text-[#0B4F28]">
                Public Contact Privacy Controls
              </h4>
            </div>
            <p className="text-xs text-[#5A7564]">
              Choose which contact details visitors can see on your public profile. Unchecked items
              are stripped by the server and never exposed publicly.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E5E2D8] bg-[#FAF8F2] text-xs font-medium text-[#14331F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showEmail}
                  onChange={(e) => setShowEmail(e.target.checked)}
                />
                <span>Show Official Email</span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E5E2D8] bg-[#FAF8F2] text-xs font-medium text-[#14331F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPhone}
                  onChange={(e) => setShowPhone(e.target.checked)}
                />
                <span>Show Mobile Number</span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E5E2D8] bg-[#FAF8F2] text-xs font-medium text-[#14331F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAddress}
                  onChange={(e) => setShowAddress(e.target.checked)}
                />
                <span>Show Full Address</span>
              </label>
            </div>
          </div>

          {/* Accepted Categories & Achievements */}
          <div className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 space-y-5">
            <div>
              <h4 className="text-sm font-bold text-[#0B4F28] mb-2">
                Categories of Items Accepted
              </h4>
              <div className="flex flex-wrap gap-2">
                {ACCEPTED_CATEGORY_OPTIONS.map((cat) => {
                  const active = acceptedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0B4F28] text-white'
                          : 'bg-[#FAF8F2] text-[#425F4D] border border-[#DCE4DE] hover:bg-[#EEF8EE]'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#EFECE4] space-y-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0B4F28]" />
                <h4 className="text-sm font-bold text-[#0B4F28]">Organization Achievements</h4>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAchievement}
                  onChange={(e) => setNewAchievement(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAchievement();
                    }
                  }}
                  placeholder="e.g., Distributed 1,200 winter kits across 5 shelters"
                  className="flex-1 min-h-[40px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddAchievement}
                  className="inline-flex items-center gap-1 px-4 rounded-xl bg-[#EEF8EE] border border-[#CFE6D2] text-[#0B4F28] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              {achievements.length > 0 && (
                <ul className="space-y-2">
                  {achievements.map((ach, idx) => (
                    <li
                      key={`${ach}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD] text-xs sm:text-sm text-[#14331F]"
                    >
                      <span>{ach}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAchievements((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-red-600 hover:text-red-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              className="px-5 py-2.5 rounded-full border border-[#0B4F28] text-[#0B4F28] text-sm font-semibold hover:bg-[#EEF8EE] cursor-pointer"
            >
              Preview
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Public Profile'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
