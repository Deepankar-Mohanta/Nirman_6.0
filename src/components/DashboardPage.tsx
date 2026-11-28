import {
  Apple,
  ArrowRight,
  Award,
  BadgeCheck,
  Check,
  ChevronDown,
  Clock,
  Crown,
  Gift,
  Heart,
  Home,
  Leaf,
  List,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authService } from '../services/authService';
import { platformService } from '../services/platformService';
import type {
  AuthUser,
  ClaimRecord,
  DonationCategory,
  DonationListing,
  ItemSubcategory,
  OrganizationPremiumRequest,
  PlatformMessage,
  PremiumOverview,
  UserRole,
} from '../types/platform';
import { DeliveriesWorkspace } from './DeliveriesWorkspace';
import { DonateView } from './DonateView';
import { DonationThumbnail } from './DonationThumbnail';
import { ListingDetailModal } from './ListingDetailModal';
import { MapsProviderShell } from './MapsProviderShell';

type DashboardTab =
  | 'dashboard'
  | 'donate'
  | 'my-donations'
  | 'deliveries'
  | 'premium'
  | 'messages'
  | 'settings'
  | 'profile';

interface DashboardPageProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => Promise<void>;
}

const ITEM_CATEGORIES: readonly ItemSubcategory[] = [
  'Books and educational materials',
  'Clothing and fabrics',
  'Electronics',
  'Furniture',
  'Toys',
  'Household items',
  'Hygiene essentials',
  'Accessibility and mobility equipment',
  'School supplies',
  'Utensils and kitchen items',
];

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - Date.parse(isoDate);
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function DashboardPage({ user, onUserUpdated, onLogout }: DashboardPageProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Filters & Listings
  const [categoryFilter, setCategoryFilter] = useState<'all' | DonationCategory>('all');
  const [selectedItemCategories, setSelectedItemCategories] = useState<ItemSubcategory[]>([]);
  const [itemCategoryMenuOpen, setItemCategoryMenuOpen] = useState(false);
  const itemCategoryMenuRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [donations, setDonations] = useState<DonationListing[]>([]);
  const [myDonations, setMyDonations] = useState<DonationListing[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [messages, setMessages] = useState<PlatformMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingListings, setLoadingListings] = useState(true);
  const [selectedListing, setSelectedListing] = useState<DonationListing | null>(null);
  const [showAllListings, setShowAllListings] = useState(false);

  // Premium & Personnel
  const [premiumOverview, setPremiumOverview] = useState<PremiumOverview | null>(null);
  const [orgName, setOrgName] = useState(user.organizationName ?? '');
  const [orgEmail, setOrgEmail] = useState(user.email);
  const [orgMobile, setOrgMobile] = useState('');
  const [orgAddress, setOrgAddress] = useState('');
  const [premiumMessage, setPremiumMessage] = useState<string | null>(null);
  const [premiumError, setPremiumError] = useState<string | null>(null);
  const [verificationQueue, setVerificationQueue] = useState<OrganizationPremiumRequest[]>([]);

  // Profile & Settings
  const [profileName, setProfileName] = useState(user.fullName);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(user.photoUrl);
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [roleBusy, setRoleBusy] = useState(false);

  const toggleItemCategory = (subCategory: ItemSubcategory) => {
    setSelectedItemCategories((prev) =>
      prev.includes(subCategory)
        ? prev.filter((item) => item !== subCategory)
        : [...prev, subCategory]
    );
  };

  const loadDashboardData = useCallback(async () => {
    setLoadingListings(true);
    try {
      const [publicRes, mineRes, claimsRes, msgRes] = await Promise.all([
        platformService.listDonations({
          category: categoryFilter,
          itemCategories: categoryFilter === 'items' ? selectedItemCategories : [],
          q: searchQuery,
        }),
        platformService.listDonations({ mine: true }),
        platformService.listClaims(),
        platformService.listMessages(),
      ]);
      setDonations(publicRes.donations);
      setMyDonations(mineRes.donations);
      setClaims(claimsRes.claims);
      setMessages(msgRes.messages);
      setUnreadCount(msgRes.unreadCount);
    } catch {
      // Keep existing state if transient error occurs
    } finally {
      setLoadingListings(false);
    }
  }, [categoryFilter, selectedItemCategories, searchQuery]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    if (!itemCategoryMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        itemCategoryMenuRef.current &&
        !itemCategoryMenuRef.current.contains(event.target as Node)
      ) {
        setItemCategoryMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setItemCategoryMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [itemCategoryMenuOpen]);

  useEffect(() => {
    setProfileName(user.fullName);
    setProfilePhoto(user.photoUrl);
    if (user.organizationName) {
      setOrgName(user.organizationName);
    }
  }, [user]);

  useEffect(() => {
    if (activeTab === 'premium') {
      platformService
        .getPremiumOverview()
        .then(setPremiumOverview)
        .catch(() => {});
    }
    if (activeTab === 'settings' && user.role === 'personnel') {
      platformService
        .listVerificationQueue()
        .then((res) => setVerificationQueue(res.requests))
        .catch(() => {});
    }
  }, [activeTab, user.role]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const displayedListings = useMemo(() => {
    if (showAllListings) return donations;
    return donations.slice(0, 6);
  }, [donations, showAllListings]);

  const compostNotifications = useMemo(
    () => messages.filter((m) => m.kind === 'compost_suggestion' && m.unread),
    [messages]
  );

  const handleToggleListingStatus = async (listing: DonationListing) => {
    const nextStatus = listing.status === 'active' ? 'inactive' : 'active';
    try {
      await platformService.updateDonationStatus(listing.id, nextStatus);
      await loadDashboardData();
    } catch (err) {
      setProfileStatus(err instanceof Error ? err.message : 'Unable to update listing status.');
    }
  };

  const handleDeleteListing = async (id: string) => {
    try {
      await platformService.deleteDonation(id);
      await loadDashboardData();
    } catch {
      // Ignore transient errors
    }
  };

  const handleSwitchDemoRole = async (nextRole: UserRole) => {
    if (!authService.switchDemoRole) return;
    setRoleBusy(true);
    try {
      const updatedSession = await authService.switchDemoRole(nextRole);
      onUserUpdated(updatedSession.user);
      if (nextRole === 'personnel') {
        const res = await platformService.listVerificationQueue();
        setVerificationQueue(res.requests);
      }
      if (activeTab === 'premium') {
        const ov = await platformService.getPremiumOverview();
        setPremiumOverview(ov);
      }
      await loadDashboardData();
    } finally {
      setRoleBusy(false);
    }
  };

  const handleVerificationDecision = async (
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    await platformService.decideVerification(requestId, decision);
    const res = await platformService.listVerificationQueue();
    setVerificationQueue(res.requests);
    await loadDashboardData();
  };

  const handlePremiumSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPremiumError(null);
    setPremiumMessage(null);
    try {
      const res = await platformService.submitPremiumRequest({
        organizationName: orgName,
        officialEmail: orgEmail,
        mobileNumber: orgMobile,
        organizationAddress: orgAddress,
      });
      authService.updateProfileLocally?.(res.user);
      onUserUpdated(res.user);
      setPremiumMessage(res.message);
      const ov = await platformService.getPremiumOverview();
      setPremiumOverview(ov);
    } catch (err) {
      setPremiumError(err instanceof Error ? err.message : 'Unable to submit Premium request.');
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileStatus(null);
    try {
      const { user: updated } = await platformService.updateProfile({
        fullName: profileName,
        photoUrl: profilePhoto,
      });
      authService.updateProfileLocally?.(updated);
      onUserUpdated(updated);
      setProfileStatus('Profile updated.');
    } catch (err) {
      setProfileStatus(err instanceof Error ? err.message : 'Unable to update profile.');
    }
  };

  const handleProfilePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 1_500_000) {
      setProfileStatus('Please choose a profile photo under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProfilePhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleMarkMessageRead = async (id: string) => {
    const res = await platformService.markMessageRead(id);
    setMessages((prev) => prev.map((m) => (m.id === id ? res.message : m)));
    setUnreadCount(res.unreadCount);
  };

  const sidebarItems: Array<{
    id: DashboardTab;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'donate', label: 'Donate', icon: Heart },
    { id: 'my-donations', label: 'My Donations', icon: Gift },
    { id: 'deliveries', label: 'Deliveries', icon: Truck },
    { id: 'premium', label: 'Premium', icon: Crown },
    { id: 'messages', label: 'Messages', icon: MessageSquare, badge: unreadCount },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0B4F28] text-white px-4 py-6">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-2 mb-8">
        <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 32 32" className="w-7 h-7" aria-hidden="true">
            <path
              d="M16 26C16 17 22 10 28 8c-1 8-6 15-12 18Z"
              fill="#74C69D"
            />
            <path
              d="M16 26C16 18 11 11 4 9c1 8 6 14 12 17Z"
              fill="#B7E4C7"
            />
          </svg>
        </div>
        <div className="min-w-0">
          <p className="font-bold text-[17px] leading-tight tracking-tight">
            Lives Transformed
          </p>
          <p className="text-[11px] text-[#CBEAD3] mt-0.5 tracking-wide">
            Donate • Share • Care
          </p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Dashboard navigation" className="space-y-1.5 flex-1">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D8F3DC] text-[#0B4F28] font-semibold shadow-xs'
                  : 'text-white/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3.5">
                <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-[#0B4F28]' : 'text-white'}`} />
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#E63946] text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-5 h-5 shrink-0" />
          <span>Logout</span>
        </button>
      </nav>

      {/* Bottom Globe & Leaf Illustration + Slogan (No underline!) */}
      <div className="pt-6 mt-6 border-t border-white/10 flex flex-col items-center text-center px-2">
        <svg viewBox="0 0 120 76" className="w-28 h-[72px] mb-2" aria-hidden="true">
          {/* Left leaves */}
          <path d="M36 54c-12-2-20-12-22-24 11 2 20 11 22 24Z" fill="#52B788" />
          <path d="M36 58c-14 0-24-7-28-17 12 0 23 6 28 17Z" fill="#74C69D" />
          {/* Right leaves */}
          <path d="M84 54c12-2 20-12 22-24-11 2-20 11-22 24Z" fill="#52B788" />
          <path d="M84 58c14 0 24-7 28-17-12 0-23 6-28 17Z" fill="#74C69D" />
          {/* Center globe */}
          <circle cx="60" cy="38" r="24" fill="#D8F3DC" />
          <path
            d="M46 24c4 2 8 1 11 5 2 3-1 7 2 10 3 2 7 0 10 3 2 3 0 8-3 11-5-1-10-4-14-9-4-5-7-12-6-20Z"
            fill="#1B6B3B"
          />
          <path
            d="M66 19c6 3 11 9 13 16-3 1-6 0-8-2-3-3-1-8-5-14Z"
            fill="#1B6B3B"
          />
          <circle cx="60" cy="38" r="24" fill="none" stroke="#95D5B2" strokeWidth="1.5" />
        </svg>
        <p className="text-sm font-semibold leading-snug text-white no-underline">
          Together for a
          <br />
          Greener Tomorrow
        </p>
      </div>
    </div>
  );

  return (
    <MapsProviderShell>
      <div className="min-h-screen w-full bg-[#FAF8F2] text-[#14331F] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 fixed inset-y-0 left-0 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full z-10 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-4 p-1.5 rounded-full text-white/80 hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[256px] min-w-0 flex flex-col">
        {/* Top Navigation */}
        <header className="sticky top-0 z-20 bg-[#FAF8F2]/95 backdrop-blur-xs border-b border-[#ECE9DF] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-[520px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl border border-[#E2DFD5] bg-white text-[#0B4F28] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5A7564] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'dashboard') setActiveTab('dashboard');
                }}
                placeholder="Search donated items..."
                aria-label="Search donated items"
                className="w-full min-h-[42px] pl-10 pr-4 rounded-full bg-white border border-[#E5E2D8] text-sm text-[#14331F] placeholder:text-[#6F8778] shadow-[0_1px_3px_rgba(0,0,0,0.03)] focus:outline-none focus:border-[#0B4F28] focus:ring-2 focus:ring-[#0B4F28]/10"
              />
            </div>
          </div>

          {/* Right User Profile Area (No dropdown arrow beside user's name) */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 hover:bg-[#EFECE2] transition-colors cursor-pointer"
              >
                <span
                  title={user.hasPremium ? 'Premium Active' : undefined}
                  className={
                    user.hasPremium
                      ? 'inline-flex shrink-0 rounded-full p-[2.5px] bg-gradient-to-tr from-[#0E7A3A] via-[#22C55E] to-[#15803D]'
                      : 'inline-flex shrink-0 rounded-full'
                  }
                >
                  <span
                    className={
                      user.hasPremium
                        ? 'inline-flex rounded-full p-[1.5px] bg-[#FAF8F2]'
                        : 'inline-flex rounded-full'
                    }
                  >
                    {user.photoUrl ? (
                      <img
                        src={user.photoUrl}
                        alt={user.fullName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-[#D4DFD7]"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#0B4F28] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(user.fullName)}
                      </div>
                    )}
                  </span>
                </span>

                <span className="text-sm font-semibold text-[#14331F] whitespace-nowrap">
                  {user.fullName}
                </span>

                {user.isVerified && (
                  <BadgeCheck
                    aria-label="Verified account"
                    className="w-5 h-5 text-[#16A34A] shrink-0"
                  />
                )}
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-[#E5E2D8] shadow-xl py-2 z-40"
                >
                  <div className="px-4 py-2.5 border-b border-[#F1EEE6]">
                    <p className="text-sm font-semibold text-[#14331F] truncate">
                      {user.fullName}
                    </p>
                    <p className="text-xs text-[#5A7564] truncate">{user.email}</p>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveTab('profile');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#14331F] hover:bg-[#F4F8F4] cursor-pointer"
                  >
                    <UserIcon className="w-4 h-4 text-[#0B4F28]" />
                    <span>My Profile</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveTab('my-donations');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#14331F] hover:bg-[#F4F8F4] cursor-pointer"
                  >
                    <Gift className="w-4 h-4 text-[#0B4F28]" />
                    <span>My Donations</span>
                  </button>

                  {user.role === 'organization' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveTab('premium');
                        setProfileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#14331F] hover:bg-[#F4F8F4] cursor-pointer"
                    >
                      <Crown className="w-4 h-4 text-[#D97706]" />
                      <span>Upgrade to Premium</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveTab('settings');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#14331F] hover:bg-[#F4F8F4] cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#0B4F28]" />
                    <span>Settings</span>
                  </button>

                  <div className="my-1 border-t border-[#F1EEE6]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={onLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1220px] w-full mx-auto space-y-6">
          {/* 4-Hour Composting Safety Alert Banner (if triggered) */}
          {compostNotifications.length > 0 && activeTab === 'dashboard' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-950">
              <div className="flex items-center gap-2.5">
                <Leaf className="w-5 h-5 text-amber-700 shrink-0" />
                <span>
                  <strong>Food Time Notice:</strong> {compostNotifications[0].subject}. Consider
                  composting where appropriate after inspecting the food.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('messages')}
                className="text-xs font-semibold text-[#0B4F28] hover:underline cursor-pointer"
              >
                View Notice →
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <>
              {/* Dashboard Heading Banner with subtle botanical leaves */}
              <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#EEF8EE] via-[#E3F3E4] to-[#D4ECD7] border border-[#CFE6D2] px-6 py-6 sm:px-8 sm:py-7 flex flex-wrap items-center justify-between gap-5">
                <div className="flex items-center gap-4 z-10">
                  <div className="w-12 h-12 rounded-2xl bg-white/80 border border-[#C6E2C9] flex items-center justify-center shrink-0 text-[#1B7A3D]">
                    <Leaf className="w-7 h-7" />
                  </div>
                  <div>
                    <h1 className="text-2xl sm:text-[34px] font-bold text-[#0B4F28] tracking-tight leading-tight">
                      Donate Dashboard
                    </h1>
                    <p className="text-sm sm:text-base italic text-[#2B583D] mt-0.5">
                      Give, Share and Make a Difference.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 z-10">
                  {user.role !== 'receiver' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('donate')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] font-semibold text-sm shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Heart className="w-4 h-4" />
                      <span>Donate Now</span>
                    </button>
                  )}
                </div>

                {/* Subtle right-side decorative leaf silhouettes */}
                <svg
                  viewBox="0 0 220 120"
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 bottom-0 h-full w-48 opacity-35 text-[#2D8B4E]"
                >
                  <path
                    d="M150 120c10-42 35-72 68-92-5 38-28 70-68 92Z"
                    fill="currentColor"
                  />
                  <path
                    d="M115 120c2-32 18-58 44-76-2 30-16 56-44 76Z"
                    fill="#52B788"
                  />
                  <path
                    d="M180 120c14-24 28-38 40-46-2 20-16 36-40 46Z"
                    fill="#74C69D"
                  />
                </svg>
              </section>

              {/* Category Filters */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Filter donations">
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setSelectedItemCategories([]);
                      setItemCategoryMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                      categoryFilter === 'all'
                        ? 'bg-[#0B4F28] text-white shadow-xs'
                        : 'bg-white text-[#14331F] border border-[#E5E2D8] hover:bg-[#F3F8F3]'
                    }`}
                  >
                    <List className="w-4 h-4" />
                    <span>All</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('food');
                      setSelectedItemCategories([]);
                      setItemCategoryMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                      categoryFilter === 'food'
                        ? 'bg-[#0B4F28] text-white shadow-xs'
                        : 'bg-white text-[#14331F] border border-[#E5E2D8] hover:bg-[#F3F8F3]'
                    }`}
                  >
                    <Apple className="w-4 h-4" />
                    <span>Food</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCategoryFilter('items')}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                      categoryFilter === 'items'
                        ? 'bg-[#0B4F28] text-white shadow-xs'
                        : 'bg-white text-[#14331F] border border-[#E5E2D8] hover:bg-[#F3F8F3]'
                    }`}
                  >
                    <Package className="w-4 h-4" />
                    <span>Items</span>
                  </button>

                  {categoryFilter === 'items' && (
                    <div className="relative" ref={itemCategoryMenuRef}>
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={itemCategoryMenuOpen}
                        onClick={() => setItemCategoryMenuOpen((prev) => !prev)}
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                          selectedItemCategories.length > 0
                            ? 'bg-[#D8F3DC] text-[#0B4F28] border border-[#0B4F28]/30 shadow-xs'
                            : 'bg-white text-[#14331F] border border-[#E5E2D8] hover:bg-[#F3F8F3]'
                        }`}
                      >
                        <Tag className="w-4 h-4 text-[#0B4F28]" />
                        <span>
                          {selectedItemCategories.length === 0
                            ? 'Item Category'
                            : selectedItemCategories.length === 1
                              ? `Item Category: ${selectedItemCategories[0]}`
                              : `Item Category (${selectedItemCategories.length} selected)`}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${
                            itemCategoryMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {itemCategoryMenuOpen && (
                        <div
                          role="listbox"
                          aria-multiselectable="true"
                          aria-label="Filter by multiple item categories"
                          className="absolute left-0 mt-2 w-72 sm:w-80 rounded-2xl bg-white border border-[#E5E2D8] shadow-xl z-30 overflow-hidden"
                        >
                          <div className="px-4 py-2.5 border-b border-[#EFECE4] bg-[#FAF8F2] flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4D6B59]">
                              Select Multiple Categories
                            </span>
                            {selectedItemCategories.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelectedItemCategories([])}
                                className="text-xs font-semibold text-[#0B4F28] hover:underline cursor-pointer"
                              >
                                Clear all
                              </button>
                            )}
                          </div>

                          <div className="py-1.5 max-h-72 overflow-y-auto">
                            <button
                              type="button"
                              role="option"
                              aria-selected={selectedItemCategories.length === 0}
                              onClick={() => setSelectedItemCategories([])}
                              className={`w-full text-left px-4 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                selectedItemCategories.length === 0
                                  ? 'bg-[#EEF8EE] text-[#0B4F28] font-semibold'
                                  : 'text-[#14331F] hover:bg-[#FAF8F2]'
                              }`}
                            >
                              <span>All Item Categories</span>
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  selectedItemCategories.length === 0
                                    ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                                    : 'border-[#C5D1C8] bg-white'
                                }`}
                              >
                                {selectedItemCategories.length === 0 && <Check className="w-3 h-3" />}
                              </span>
                            </button>

                            {ITEM_CATEGORIES.map((subCategory) => {
                              const selected = selectedItemCategories.includes(subCategory);
                              return (
                                <button
                                  key={subCategory}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  onClick={() => toggleItemCategory(subCategory)}
                                  className={`w-full text-left px-4 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-[#EEF8EE] text-[#0B4F28] font-semibold'
                                      : 'text-[#14331F] hover:bg-[#FAF8F2]'
                                  }`}
                                >
                                  <span>{subCategory}</span>
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                      selected
                                        ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                                        : 'border-[#C5D1C8] bg-white'
                                    }`}
                                  >
                                    {selected && <Check className="w-3 h-3" />}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="px-4 py-2 border-t border-[#EFECE4] bg-[#FAF8F2] flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#5A7564]">
                              {selectedItemCategories.length === 0
                                ? 'Showing all categories'
                                : `${selectedItemCategories.length} selected`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setItemCategoryMenuOpen(false)}
                              className="px-3 py-1 rounded-full bg-[#0B4F28] text-white text-xs font-semibold cursor-pointer"
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {categoryFilter === 'items' && selectedItemCategories.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedItemCategories.map((subCategory) => (
                      <button
                        key={subCategory}
                        type="button"
                        onClick={() => toggleItemCategory(subCategory)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF8EE] border border-[#CFE6D2] text-xs font-medium text-[#0B4F28] hover:bg-[#D8F3DC] cursor-pointer"
                      >
                        <span>{subCategory}</span>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Listings Card */}
              <section className="bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_12px_rgba(11,79,40,0.04)] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-5 h-5 text-[#0B4F28]" />
                    <h2 className="text-lg font-bold text-[#0B4F28]">Recent Listings</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative flex items-center">
                      <Search className="w-4 h-4 text-[#5A7564] absolute left-3.5 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search listings..."
                        aria-label="Search recent listings"
                        className="w-40 sm:w-56 pl-9 pr-3 py-1.5 rounded-full bg-[#FAF8F2] border border-[#DCE4DE] text-xs sm:text-sm text-[#14331F] placeholder:text-[#6F8778] focus:outline-none focus:border-[#0B4F28]"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search"
                          className="absolute right-2.5 text-xs text-[#5A7564] hover:text-[#14331F] font-bold cursor-pointer px-1"
                        >
                          ×
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter('all');
                        setSelectedItemCategories([]);
                        setItemCategoryMenuOpen(false);
                        setSearchQuery('');
                        setShowAllListings((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[#0B4F28] hover:text-[#166534] cursor-pointer whitespace-nowrap"
                    >
                      <span>{showAllListings ? 'Show Recent' : 'View All'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {loadingListings ? (
                  <div className="divide-y divide-[#F1EEE6]">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="p-5 flex items-center gap-4 animate-pulse">
                        <div className="w-28 h-16 rounded-xl bg-[#EFECE4]" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 w-48 bg-[#EFECE4] rounded" />
                          <div className="h-3 w-32 bg-[#F4F1EA] rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : displayedListings.length === 0 ? (
                  <div className="py-12 px-6 text-center">
                    <p className="text-base font-semibold text-[#14331F]">
                      No items listed
                    </p>
                    <p className="text-sm text-[#5A7564] mt-1">
                      When a donor publishes a food or item donation, it will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1EEE6]">
                    {displayedListings.map((item) => (
                      <article
                        key={item.id}
                        className="px-5 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FCFBF7] transition-colors"
                      >
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          <DonationThumbnail
                            listing={item}
                            className="w-24 h-16 sm:w-32 sm:h-[74px] rounded-xl shrink-0"
                          />
                          <div className="min-w-0">
                            <h3 className="text-base sm:text-[17px] font-bold text-[#14331F] truncate">
                              {item.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#4D6B59] mt-1">
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3.5 h-3.5 text-[#0B4F28]" />
                                {formatRelativeTime(item.createdAt)}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#0B4F28]" />
                                {item.location}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5 shrink-0">
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#E4F4E7] text-[#14532D]">
                            {item.category === 'food' ? (
                              <Leaf className="w-3.5 h-3.5" />
                            ) : (
                              <Package className="w-3.5 h-3.5" />
                            )}
                            <span>{item.category === 'food' ? 'Food' : 'Item'}</span>
                          </span>

                          {(item.donorId === user.id || user.role === 'personnel') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteListing(item.id)}
                              aria-label={`Remove ${item.title}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedListing(item)}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>View Details</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === 'donate' && (
            <DonateView
              userRole={user.role}
              onCreated={() => {
                setCategoryFilter('all');
                setSelectedItemCategories([]);
                setItemCategoryMenuOpen(false);
                setSearchQuery('');
                setActiveTab('dashboard');
                loadDashboardData();
              }}
              onCancel={() => setActiveTab('dashboard')}
            />
          )}

          {activeTab === 'my-donations' && (
            <div className="space-y-6">
              <section className="bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_12px_rgba(11,79,40,0.04)] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0B4F28]">My Donations</h2>
                    <p className="text-xs text-[#5A7564]">
                      Deactivate or remove listings you have published at any time.
                    </p>
                  </div>
                  {user.role !== 'receiver' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('donate')}
                      className="px-4 py-2 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] text-xs font-semibold cursor-pointer"
                    >
                      + New Donation
                    </button>
                  )}
                </div>

                {myDonations.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#5A7564]">
                    You have not published any donation listings yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1EEE6]">
                    {myDonations.map((listing) => (
                      <div
                        key={listing.id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <DonationThumbnail
                            listing={listing}
                            className="w-24 h-16 rounded-xl shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-[#14331F] truncate">
                                {listing.title}
                              </h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                  listing.status === 'active'
                                    ? 'bg-[#D8F3DC] text-[#0B4F28]'
                                    : listing.status === 'expired_for_consumption'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-neutral-100 text-neutral-700'
                                }`}
                              >
                                {listing.status.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <p className="text-xs text-[#5A7564] mt-1">
                              {listing.quantity} · {listing.location} ·{' '}
                              {formatRelativeTime(listing.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {listing.status !== 'expired_for_consumption' && (
                            <button
                              type="button"
                              onClick={() => handleToggleListingStatus(listing)}
                              className="px-3.5 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#F3F8F3] cursor-pointer"
                            >
                              {listing.status === 'active' ? 'Deactivate' : 'Reactivate'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteListing(listing.id)}
                            aria-label={`Remove ${listing.title}`}
                            className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* My Claims */}
              <section className="bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_12px_rgba(11,79,40,0.04)] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#EFECE4]">
                  <h2 className="text-lg font-bold text-[#0B4F28]">My Claim Requests</h2>
                </div>
                {claims.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#5A7564]">
                    No claim requests submitted yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1EEE6]">
                    {claims.map((c) => (
                      <div
                        key={c.id}
                        className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#14331F]">{c.donationTitle}</p>
                          <p className="text-xs text-[#5A7564] mt-0.5">
                            Donor: {c.donorName} · {c.location} · Fee: ₹{c.platformFeeInr}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {c.deliveryId && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('deliveries')}
                              className="px-3 py-1 rounded-full text-xs font-semibold bg-[#D8F3DC] text-[#0B4F28] hover:bg-[#CBEBD0] cursor-pointer"
                            >
                              Track Delivery →
                            </button>
                          )}
                          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#F3F5EE] text-[#14331F]">
                            {c.paymentStatus === 'awaiting_payment_provider'
                              ? 'Pending ₹40 Payment Confirmation'
                              : c.claimStatus}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'deliveries' && (
            <DeliveriesWorkspace
              user={user}
              onDataMutated={loadDashboardData}
            />
          )}

          {activeTab === 'premium' && (
            <section className="space-y-6">
              {user.role !== 'organization' ? (
                <div className="bg-white rounded-2xl border border-[#E8E5DC] p-8 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#EEF8EE] text-[#0B4F28] flex items-center justify-center">
                      <Crown className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-[#0B4F28]">
                        Premium for Organizations
                      </h2>
                      <p className="text-sm text-[#4D6B59]">
                        Premium tools are exclusively available to registered Organizations.
                      </p>
                    </div>
                  </div>

                  <p className="text-sm text-[#425F4D] leading-relaxed">
                    Your current role is <strong className="capitalize">{user.role}</strong>.
                    Organizations receive access to the Ecological Impact Dashboard, Global
                    Leaderboard, and organization features.
                  </p>

                  {user.isDemo && (
                    <button
                      type="button"
                      disabled={roleBusy}
                      onClick={() => handleSwitchDemoRole('organization')}
                      className="px-5 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-sm font-semibold cursor-pointer"
                    >
                      {roleBusy ? 'Switching...' : 'Switch Demo Role to Organization'}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Organization Premium Enrollment Form (shown until Premium request is submitted) */}
                  {!premiumOverview?.request && (
                  <div className="bg-white rounded-2xl border border-[#E8E5DC] p-6 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#EFECE4]">
                      <div>
                        <h2 className="text-xl font-bold text-[#0B4F28]">
                          Organization Premium & Verification Application
                        </h2>
                        <p className="text-sm text-[#4D6B59] mt-1">
                          Verification badges are approved separately by Lives Transformed personnel
                          and are not automatically granted upon Premium signup.
                        </p>
                      </div>
                      {user.isVerified ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#D8F3DC] text-[#0B4F28]">
                          <BadgeCheck className="w-4 h-4 text-[#16A34A]" />
                          Verified Organization
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                          Verification: {premiumOverview?.request?.verificationStatus.replace('_', ' ') ?? 'Not Requested'}
                        </span>
                      )}
                    </div>

                    <form onSubmit={handlePremiumSubmit} className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="org-name" className="block text-sm font-medium text-[#124630] mb-1">
                          Organization Name
                        </label>
                        <input
                          id="org-name"
                          type="text"
                          required
                          value={orgName}
                          onChange={(e) => setOrgName(e.target.value)}
                          placeholder="e.g., HopeHands Foundation"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="org-email" className="block text-sm font-medium text-[#124630] mb-1">
                          Official Email Address
                        </label>
                        <input
                          id="org-email"
                          type="email"
                          required
                          value={orgEmail}
                          onChange={(e) => setOrgEmail(e.target.value)}
                          placeholder="official@organization.org"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="org-mobile" className="block text-sm font-medium text-[#124630] mb-1">
                          Official mobile number
                        </label>
                        <input
                          id="org-mobile"
                          type="tel"
                          required
                          value={orgMobile}
                          onChange={(e) => setOrgMobile(e.target.value)}
                          placeholder="+91 98XXXXXXXX"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="org-address" className="block text-sm font-medium text-[#124630] mb-1">
                          Organization Address
                        </label>
                        <input
                          id="org-address"
                          type="text"
                          required
                          value={orgAddress}
                          onChange={(e) => setOrgAddress(e.target.value)}
                          placeholder="Street, City, Postal Code"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                        />
                      </div>

                      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2">
                        <div>
                          {premiumError && (
                            <p className="text-xs font-medium text-red-700">{premiumError}</p>
                          )}
                          {premiumMessage && (
                            <p className="text-xs font-medium text-[#0B4F28]">{premiumMessage}</p>
                          )}
                        </div>
                        <button
                          type="submit"
                          className="px-6 py-2.5 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] font-semibold text-sm cursor-pointer"
                        >
                          Submit Premium Request
                        </button>
                      </div>
                    </form>
                  </div>
                  )}

                  {/* Premium Capabilities (shown after submitting Premium request) */}
                  {premiumOverview?.request && (
                    <>
                      {premiumMessage && (
                        <div className="rounded-2xl bg-[#EEF8EE] border border-[#CBE5CE] px-5 py-3.5 text-sm font-medium text-[#0B4F28]">
                          {premiumMessage}
                        </div>
                      )}
                      <div className="space-y-6">
                        {/* Ecological Impact Dashboard */}
                        <div className="bg-white rounded-2xl border border-[#E8E5DC] p-6 space-y-4">
                          <div className="flex items-center gap-2.5">
                            <Leaf className="w-5 h-5 text-[#0B4F28]" />
                            <h3 className="font-bold text-[#0B4F28]">Ecological Impact Dashboard</h3>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                            <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                              <p className="text-xs text-[#5A7564]">Meals Diverted</p>
                              <p className="text-xl font-bold text-[#0B4F28]">
                                {premiumOverview.ecologicalImpact.mealsDiverted}
                              </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                              <p className="text-xs text-[#5A7564]">Items Reused</p>
                              <p className="text-xl font-bold text-[#0B4F28]">
                                {premiumOverview.ecologicalImpact.itemsReused}
                              </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                              <p className="text-xs text-[#5A7564]">CO₂ Saved</p>
                              <p className="text-xl font-bold text-[#0B4F28]">
                                {premiumOverview.ecologicalImpact.co2SavedKg} kg
                              </p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-[#FAF8F2] border border-[#EAE7DD]">
                              <p className="text-xs text-[#5A7564]">Waste Diverted</p>
                              <p className="text-xl font-bold text-[#0B4F28]">
                                {premiumOverview.ecologicalImpact.wasteDivertedKg} kg
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Global Organizational Impact Leaderboard */}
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
                              {premiumOverview.leaderboard.map((row) => (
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
                    </div>
                    </>
                  )}
                </>
              )}
            </section>
          )}

          {activeTab === 'messages' && (
            <section className="bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_12px_rgba(11,79,40,0.04)] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EFECE4] flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#0B4F28]">Messages & Safety Alerts</h2>
                  <p className="text-xs text-[#5A7564]">
                    Claim updates, volunteer coordination, and 4-hour food composting notices.
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#0B4F28] tabular-nums">
                  {unreadCount} unread
                </span>
              </div>

              {messages.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#5A7564]">
                  No messages or notifications right now.
                </div>
              ) : (
                <div className="divide-y divide-[#F1EEE6]">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                        msg.unread ? 'bg-[#F7FCF7]' : ''
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#14331F]">{msg.subject}</span>
                          {msg.kind === 'compost_suggestion' && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900">
                              4-Hour Compost Suggestion
                            </span>
                          )}
                          {msg.kind === 'delivery' && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D8F3DC] text-[#0B4F28]">
                              Delivery Update
                            </span>
                          )}
                          {msg.unread && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0B4F28] text-white">
                              New
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#5A7564]">
                          From: {msg.senderName} · {formatRelativeTime(msg.createdAt)}
                        </p>
                        <p className="text-sm text-[#2F4E3B] leading-relaxed pt-1">{msg.body}</p>
                      </div>

                      {msg.unread && (
                        <button
                          type="button"
                          onClick={() => handleMarkMessageRead(msg.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#EBF6EC] shrink-0 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Mark Read</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {(activeTab === 'settings' || activeTab === 'profile') && (
            <div className="space-y-6">
              {/* Profile Card */}
              <section className="bg-white rounded-2xl border border-[#E8E5DC] p-6 sm:p-8">
                <h2 className="text-xl font-bold text-[#0B4F28] mb-1">
                  {activeTab === 'profile' ? 'My Profile' : 'Account Settings'}
                </h2>
                <p className="text-sm text-[#5A7564] mb-6">
                  Signed in as <strong>{user.email}</strong>
                  {user.isDemo ? ' (Temporary Demo Authentication — Development Only)' : ''}
                </p>

                <form onSubmit={handleProfileSave} className="space-y-4 max-w-xl">
                  <div className="flex items-center gap-4">
                    <span
                      title={user.hasPremium ? 'Premium Active' : undefined}
                      className={
                        user.hasPremium
                          ? 'inline-flex shrink-0 rounded-full p-[3px] bg-gradient-to-tr from-[#0E7A3A] via-[#22C55E] to-[#15803D]'
                          : 'inline-flex shrink-0 rounded-full'
                      }
                    >
                      <span
                        className={
                          user.hasPremium
                            ? 'inline-flex rounded-full p-[2px] bg-white'
                            : 'inline-flex rounded-full'
                        }
                      >
                        {profilePhoto ? (
                          <img
                            src={profilePhoto}
                            alt={profileName}
                            className="w-16 h-16 rounded-full object-cover border border-[#D4DFD7]"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-full bg-[#0B4F28] text-white font-bold text-lg flex items-center justify-center">
                            {getInitials(profileName || user.fullName)}
                          </div>
                        )}
                      </span>
                    </span>
                    <label className="px-4 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#F3F8F3] cursor-pointer">
                      <span>Upload Profile Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProfilePhotoUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label htmlFor="prof-name" className="block text-sm font-medium text-[#124630] mb-1">
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#124630] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      disabled
                      value={user.email}
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E8E5DC] bg-[#FAF8F2] text-sm text-[#5A7564]"
                    />
                  </div>

                  {profileStatus && (
                    <p className="text-xs font-medium text-[#0B4F28]">{profileStatus}</p>
                  )}

                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-sm font-semibold cursor-pointer"
                  >
                    Save Profile
                  </button>
                </form>
              </section>

              {/* Personnel Verification Approval Queue */}
              {user.role === 'personnel' && (
                <section className="bg-white rounded-2xl border border-[#E8E5DC] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#EFECE4]">
                    <h3 className="text-lg font-bold text-[#0B4F28]">
                      Personnel Organization Verification Queue
                    </h3>
                    <p className="text-xs text-[#5A7564]">
                      Verification badges are granted separately by Personnel review.
                    </p>
                  </div>
                  <div className="divide-y divide-[#F1EEE6]">
                    {verificationQueue.map((reqItem) => (
                      <div
                        key={reqItem.id}
                        className="px-6 py-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div>
                          <p className="font-semibold text-sm text-[#14331F]">
                            {reqItem.organizationName}
                          </p>
                          <p className="text-xs text-[#5A7564]">
                            {reqItem.officialEmail} · {reqItem.mobileNumber} · Status:{' '}
                            <strong>{reqItem.verificationStatus}</strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleVerificationDecision(reqItem.id, 'approved')}
                            className="px-3.5 py-1.5 rounded-full bg-[#0B4F28] text-white text-xs font-semibold cursor-pointer"
                          >
                            Approve Badge
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerificationDecision(reqItem.id, 'rejected')}
                            className="px-3.5 py-1.5 rounded-full border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Item / Food Detail & Claim Modal */}
      {selectedListing && (
        <ListingDetailModal
          listing={selectedListing}
          currentUserId={user.id}
          canRemove={selectedListing.donorId === user.id || user.role === 'personnel'}
          onClose={() => setSelectedListing(null)}
          onClaimCreated={() => {
            loadDashboardData();
          }}
          onOpenDeliveries={() => setActiveTab('deliveries')}
          onRemove={async (id) => {
            await handleDeleteListing(id);
            setSelectedListing(null);
          }}
        />
      )}
      </div>
    </MapsProviderShell>
  );
}
