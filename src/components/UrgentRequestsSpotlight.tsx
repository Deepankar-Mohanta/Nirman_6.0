import {
  AlertTriangle,
  BadgeCheck,
  Calendar,
  ExternalLink,
  Heart,
  MapPin,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { platformService } from '../services/platformService';
import type { DonationCategory, UrgentRequest } from '../types/platform';

interface UrgentRequestsSpotlightProps {
  onDonateForUrgent?: () => void;
  onOpenOrgProfile?: (orgId: string) => void;
  refreshKey?: number;
}

function formatDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function UrgentRequestsSpotlight({
  onDonateForUrgent,
  onOpenOrgProfile,
  refreshKey = 0,
}: UrgentRequestsSpotlightProps) {
  const [requests, setRequests] = useState<UrgentRequest[]>([]);
  const [category, setCategory] = useState<'all' | DonationCategory>('all');
  const [locationQuery, setLocationQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await platformService.listPublicUrgentRequests({
        category,
        location: locationQuery,
      });
      setRequests(res.urgentRequests);
    } catch {
      // Keep current list on transient errors
    } finally {
      setLoading(false);
    }
  }, [category, locationQuery]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  if (!loading && requests.length === 0 && category === 'all' && !locationQuery.trim()) {
    return null;
  }

  return (
    <section className="rounded-2xl bg-gradient-to-br from-[#FFF9F2] via-white to-[#FFF5F5] border-2 border-red-200/80 shadow-[0_4px_18px_rgba(185,28,28,0.06)] overflow-hidden">
      <div className="px-5 sm:px-6 py-4 border-b border-red-100 flex flex-wrap items-center justify-between gap-3 bg-red-50/50">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold uppercase tracking-wider">
            <AlertTriangle className="w-3.5 h-3.5" />
            URGENT
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#14331F]">
              Urgent Organization Requests
            </h2>
            <p className="text-xs text-[#5A7564]">
              Prioritized time-sensitive needs published by organizations
            </p>
          </div>
        </div>

        {/* Donor Search by Category & Location */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter urgent requests by category"
            value={category}
            onChange={(e) => setCategory(e.target.value as 'all' | DonationCategory)}
            className="min-h-[36px] px-3 rounded-full bg-white border border-red-200 text-xs font-semibold text-[#14331F] focus:outline-none focus:border-[#0B4F28]"
          >
            <option value="all">All Categories</option>
            <option value="food">Food &amp; Meals</option>
            <option value="items">Items &amp; Supplies</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#5A7564] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="Filter by location..."
              aria-label="Search urgent requests by location"
              className="w-40 sm:w-48 min-h-[36px] pl-8 pr-3 rounded-full bg-white border border-red-200 text-xs text-[#14331F] placeholder:text-[#6F8778] focus:outline-none focus:border-[#0B4F28]"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[#5A7564]">Loading urgent requests...</div>
      ) : requests.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#5A7564]">
          No active urgent requests match your current category or location filter.
        </div>
      ) : (
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map((req) => {
            const remaining = Math.max(0, req.quantityRequired - req.quantityReceived);
            const pct = Math.min(
              100,
              Math.round((req.quantityReceived / Math.max(1, req.quantityRequired)) * 100)
            );
            return (
              <article
                key={req.id}
                className="rounded-xl bg-white border border-red-100 p-4 flex flex-col justify-between gap-3 shadow-xs hover:border-red-300 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold uppercase">
                      URGENT · {req.urgencyLevel}
                    </span>
                    <span className="text-[11px] text-[#5A7564] inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-red-600" />
                      Due {formatDate(req.deadline)}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    {req.imageUrl && (
                      <img
                        src={req.imageUrl}
                        alt={req.title}
                        className="w-16 h-16 rounded-lg object-cover border border-[#E5E2D8] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-sm sm:text-base text-[#14331F] leading-snug">
                        {req.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#0B4F28] font-medium mt-0.5">
                        <span>{req.organizationName}</span>
                        {req.organizationVerified && (
                          <BadgeCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                        )}
                        {onOpenOrgProfile && (
                          <button
                            type="button"
                            onClick={() => onOpenOrgProfile(req.organizationId)}
                            className="inline-flex items-center gap-0.5 text-[11px] text-[#4D6B59] hover:text-[#0B4F28] underline ml-1 cursor-pointer"
                          >
                            <span>Profile</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[#425F4D] line-clamp-2">{req.reason}</p>

                  <p className="text-xs text-[#5A7564] inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0B4F28] shrink-0" />
                    <span className="truncate">{req.location}</span>
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#F4F1EA]">
                  <div className="h-2 rounded-full bg-[#EFECE4] overflow-hidden">
                    <div
                      className="h-full bg-[#14A436] rounded-full transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="text-[#4D6B59]">
                      Received <strong>{req.quantityReceived}</strong> / {req.quantityRequired} ·{' '}
                      <strong className="text-red-700">{remaining} needed</strong>
                    </span>
                    {onDonateForUrgent && (
                      <button
                        type="button"
                        onClick={onDonateForUrgent}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] font-semibold text-xs cursor-pointer"
                      >
                        <Heart className="w-3 h-3" />
                        <span>Donate</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
