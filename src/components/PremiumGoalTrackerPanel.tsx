import {
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  PackagePlus,
  Plus,
  ShieldCheck,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { platformService } from '../services/platformService';
import type {
  DonationCategory,
  DonationGoal,
  GoalPeriod,
  VerifiedDonationReceipt,
} from '../types/platform';

interface PremiumGoalTrackerPanelProps {
  onDataChanged?: () => void;
}

const ITEM_LABEL_SUGGESTIONS = [
  'Blankets',
  'Clothing and fabrics',
  'Food & Cooked Meals',
  'Footwear',
  'Books and educational materials',
  'Hygiene essentials',
  'School supplies',
  'Household items',
];

function todayDateValue(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysDateValue(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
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

export function PremiumGoalTrackerPanel({ onDataChanged }: PremiumGoalTrackerPanelProps) {
  const [goals, setGoals] = useState<DonationGoal[]>([]);
  const [receipts, setReceipts] = useState<VerifiedDonationReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterView, setFilterView] = useState<'active' | 'completed' | 'all'>('all');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create Goal modal
  const [createOpen, setCreateOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalPeriod, setGoalPeriod] = useState<GoalPeriod>('monthly');
  const [category, setCategory] = useState<DonationCategory>('items');
  const [itemCategoryLabel, setItemCategoryLabel] = useState('Blankets');
  const [targetQuantity, setTargetQuantity] = useState('1000');
  const [startDate, setStartDate] = useState(todayDateValue());
  const [deadline, setDeadline] = useState(addDaysDateValue(30));
  const [displayPublicly, setDisplayPublicly] = useState(true);
  const [saving, setSaving] = useState(false);

  // Record verified donation modal
  const [verifyGoal, setVerifyGoal] = useState<DonationGoal | null>(null);
  const [donationRefId, setDonationRefId] = useState('');
  const [donorName, setDonorName] = useState('');
  const [verifiedQty, setVerifiedQty] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [verifying, setVerifying] = useState(false);

  const loadGoals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformService.listGoals();
      setGoals(res.goals);
      setReceipts(res.receipts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load donation goals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  const filteredGoals = useMemo(() => {
    if (filterView === 'active') return goals.filter((g) => g.status === 'active');
    if (filterView === 'completed') return goals.filter((g) => g.status === 'completed');
    return goals;
  }, [goals, filterView]);

  const handlePeriodChange = (period: GoalPeriod) => {
    setGoalPeriod(period);
    if (period === 'monthly') setDeadline(addDaysDateValue(30));
    else if (period === 'annual') setDeadline(addDaysDateValue(365));
    else setDeadline(addDaysDateValue(45));
  };

  const handleCreateGoal = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const target = Math.floor(Number(targetQuantity));
    if (goalName.trim().length < 3) {
      setError('Goal name must be at least 3 characters.');
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setError('Target quantity must be a positive number.');
      return;
    }

    setSaving(true);
    try {
      await platformService.createGoal({
        goalName: goalName.trim(),
        goalPeriod,
        category,
        itemCategoryLabel: itemCategoryLabel.trim() || (category === 'food' ? 'Food & Meals' : 'Items'),
        targetQuantity: target,
        startDate: new Date(`${startDate}T00:00:00.000Z`).toISOString(),
        deadline: new Date(`${deadline}T23:59:59.000Z`).toISOString(),
        displayPublicly,
      });
      setCreateOpen(false);
      setGoalName('');
      setTargetQuantity('1000');
      setSuccess('Donation goal created successfully.');
      await loadGoals();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create donation goal.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublic = async (goal: DonationGoal) => {
    setError(null);
    setSuccess(null);
    try {
      await platformService.updateGoal(goal.id, { displayPublicly: !goal.displayPublicly });
      setSuccess(
        goal.displayPublicly
          ? `"${goal.goalName}" is now private to your dashboard.`
          : `"${goal.goalName}" is now displayed on your public organization profile.`
      );
      await loadGoals();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update visibility.');
    }
  };

  const handleDeleteGoal = async (goal: DonationGoal) => {
    setError(null);
    setSuccess(null);
    try {
      await platformService.deleteGoal(goal.id);
      setSuccess(`Deleted goal "${goal.goalName}".`);
      await loadGoals();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete goal.');
    }
  };

  const openVerifyModal = (goal: DonationGoal) => {
    setVerifyGoal(goal);
    setDonationRefId(`VER-${Date.now().toString().slice(-6)}`);
    setDonorName('');
    setVerifiedQty('');
    setVerifyNote('');
    setError(null);
  };

  const handleRecordVerifiedDonation = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyGoal) return;
    setError(null);
    setSuccess(null);
    const qty = Math.floor(Number(verifiedQty));
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Verified quantity must be a positive number.');
      return;
    }

    setVerifying(true);
    try {
      const res = await platformService.recordGoalVerifiedDonation(verifyGoal.id, {
        donationRefId: donationRefId.trim(),
        donorName: donorName.trim() || 'Verified Donor',
        quantity: qty,
        note: verifyNote.trim() || undefined,
      });
      setSuccess(
        res.goal.status === 'completed'
          ? `Verified +${qty} received! "${res.goal.goalName}" has reached 100% and is automatically marked Completed.`
          : `Verified +${qty} counted toward "${res.goal.goalName}".`
      );
      setVerifyGoal(null);
      await loadGoals();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record verified donation.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-[#0B4F28]" />
            <h3 className="text-lg font-bold text-[#0B4F28]">Donation Goal Progress Tracker</h3>
          </div>
          <p className="text-xs sm:text-sm text-[#4D6B59]">
            Create monthly, annual, and campaign-based donation goals. Only verified received
            donations are counted, duplicates are blocked, and goals auto-complete at 100%.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Donation Goal</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `All Goals (${goals.length})` },
            {
              id: 'active',
              label: `Active (${goals.filter((g) => g.status === 'active').length})`,
            },
            {
              id: 'completed',
              label: `Completed (${goals.filter((g) => g.status === 'completed').length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterView(tab.id)}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              filterView === tab.id
                ? 'bg-[#0B4F28] text-white'
                : 'bg-white border border-[#E5E2D8] text-[#14331F] hover:bg-[#EEF8EE]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {success && (
        <div className="rounded-xl bg-[#EEF8EE] border border-[#B7E4C7] px-4 py-3 text-sm font-medium text-[#0B4F28] flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#14A436] shrink-0" />
            <span>{success}</span>
          </span>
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

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#E8E5DC] p-8 text-center text-sm text-[#5A7564]">
          Loading donation goals...
        </div>
      ) : filteredGoals.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E8E5DC] p-10 text-center space-y-3">
          <Target className="w-10 h-10 text-[#5A7564] mx-auto" />
          <h4 className="text-base font-bold text-[#14331F]">No donation goals in this view</h4>
          <p className="text-sm text-[#5A7564] max-w-md mx-auto">
            Set a clear target — for example, collecting 1,000 blankets within one month — and track
            verified donations in real time.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Goal</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredGoals.map((goal) => {
            const remaining = Math.max(0, goal.targetQuantity - goal.quantityReceived);
            const pct = Math.min(
              100,
              Math.round((goal.quantityReceived / Math.max(1, goal.targetQuantity)) * 100)
            );
            const unitLabel = goal.itemCategoryLabel || (goal.category === 'food' ? 'meals' : 'items');

            return (
              <article
                key={goal.id}
                className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 space-y-4 shadow-[0_2px_10px_rgba(11,79,40,0.03)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EEF8EE] text-[#0B4F28] uppercase">
                        {goal.goalPeriod}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                          goal.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-900'
                            : goal.status === 'expired'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-[#D8F3DC] text-[#0B4F28]'
                        }`}
                      >
                        {goal.status}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FAF8F2] text-[#4D6B59] border border-[#E5E2D8]">
                        {goal.displayPublicly ? 'Shown Publicly' : 'Private'}
                      </span>
                    </div>
                    <h4 className="text-base sm:text-lg font-bold text-[#14331F]">{goal.goalName}</h4>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5A7564]">
                      <span>Category: {unitLabel}</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#0B4F28]" />
                        {formatDate(goal.startDate)} → {formatDate(goal.deadline)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {goal.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => openVerifyModal(goal)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        <span>Verify Donation</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTogglePublic(goal)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#425F4D] hover:bg-[#FAF8F2] cursor-pointer"
                    >
                      {goal.displayPublicly ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      <span>{goal.displayPublicly ? 'Make Private' : 'Show Publicly'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGoal(goal)}
                      aria-label={`Delete ${goal.goalName}`}
                      className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Metrics & Animated Progress Bar */}
                <div className="rounded-xl bg-[#FAF8F2] border border-[#EAE7DD] p-4 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-[#5A7564]">Target</p>
                      <p className="text-base font-bold text-[#14331F]">
                        {goal.targetQuantity.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-[#5A7564]">Received</p>
                      <p className="text-base font-bold text-[#0B4F28]">
                        {goal.quantityReceived.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-[#5A7564]">Remaining</p>
                      <p className="text-base font-bold text-[#B45309]">
                        {remaining.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-[#5A7564]">Progress</p>
                      <p className="text-base font-bold text-[#14A436]">{pct}%</p>
                    </div>
                  </div>

                  <div className="h-3 w-full rounded-full bg-[#E5E2D8] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${
                        goal.status === 'completed'
                          ? 'bg-emerald-600'
                          : 'bg-gradient-to-r from-[#0B4F28] via-[#14A436] to-[#22C55E]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Verified Receipts Audit Log */}
      {receipts.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#E8E5DC] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFECE4]">
            <h4 className="text-sm font-bold text-[#0B4F28]">
              Verified Donation Receipts Counted Toward Goals
            </h4>
            <p className="text-xs text-[#5A7564]">
              Unconfirmed donations are never counted; each unique reference ID can only be recorded
              once.
            </p>
          </div>
          <div className="divide-y divide-[#F1EEE6]">
            {receipts.slice(0, 8).map((rcpt) => (
              <div
                key={rcpt.id}
                className="px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-[#0B4F28]">
                    {rcpt.donationRefId}
                  </span>{' '}
                  · <strong className="text-[#14331F]">{rcpt.donorName}</strong>
                  {rcpt.isDemoData && (
                    <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 text-[10px] font-semibold">
                      Demo Data
                    </span>
                  )}
                </div>
                <span className="font-bold text-[#0B4F28] tabular-nums">
                  +{rcpt.quantity.toLocaleString()} verified
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create Goal Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E8E5DC] max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFECE4] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B4F28]">Create Donation Goal</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-full hover:bg-[#FAF8F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateGoal} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Goal Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="e.g., Collect 1,000 Blankets This Month"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Goal Period
                  </label>
                  <select
                    value={goalPeriod}
                    onChange={(e) => handlePeriodChange(e.target.value as GoalPeriod)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm"
                  >
                    <option value="monthly">Monthly Goal</option>
                    <option value="annual">Annual Goal</option>
                    <option value="campaign">Campaign-Based Goal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Donation Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as DonationCategory)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm"
                  >
                    <option value="items">Items</option>
                    <option value="food">Food &amp; Meals</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Item / Unit Label
                  </label>
                  <input
                    type="text"
                    list="goal-item-labels"
                    value={itemCategoryLabel}
                    onChange={(e) => setItemCategoryLabel(e.target.value)}
                    placeholder="e.g., Blankets"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                  />
                  <datalist id="goal-item-labels">
                    {ITEM_LABEL_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Target Quantity <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={targetQuantity}
                    onChange={(e) => setTargetQuantity(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Start Date <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    End Date / Deadline <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-medium text-[#124630] cursor-pointer">
                <input
                  type="checkbox"
                  checked={displayPublicly}
                  onChange={(e) => setDisplayPublicly(e.target.checked)}
                />
                <span>Display this goal publicly on our organization profile</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#425F4D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create Goal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Verify Donation Modal */}
      {verifyGoal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E8E5DC] max-w-md w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFECE4] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#0B4F28]" />
                <h3 className="text-base font-bold text-[#0B4F28]">Record Verified Donation</h3>
              </div>
              <button
                type="button"
                onClick={() => setVerifyGoal(null)}
                className="p-1 rounded-full hover:bg-[#FAF8F2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordVerifiedDonation} className="p-6 space-y-4">
              <p className="text-xs text-[#4D6B59]">
                Count a verified received donation toward{' '}
                <strong className="text-[#14331F]">{verifyGoal.goalName}</strong>. Unconfirmed
                donations should not be added; duplicate IDs are rejected automatically.
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Unique Verified Donation ID <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={donationRefId}
                  onChange={(e) => setDonationRefId(e.target.value)}
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Donor Name
                </label>
                <input
                  type="text"
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="e.g., Rohan Mehta"
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Verified Quantity Received <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={verifiedQty}
                  onChange={(e) => setVerifiedQty(e.target.value)}
                  placeholder="e.g., 150"
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={verifyNote}
                  onChange={(e) => setVerifyNote(e.target.value)}
                  placeholder="e.g., Checked and logged at drop-off center"
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVerifyGoal(null)}
                  className="px-4 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#425F4D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifying}
                  className="px-5 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {verifying ? 'Saving...' : 'Verify & Count'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
