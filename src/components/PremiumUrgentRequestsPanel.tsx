import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  MapPin,
  PackagePlus,
  Plus,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { platformService } from '../services/platformService';
import type {
  DonationCategory,
  ItemSubcategory,
  OrganizationProfile,
  UrgencyLevel,
  UrgentRequest,
} from '../types/platform';

interface PremiumUrgentRequestsPanelProps {
  organization: OrganizationProfile;
  onDataChanged?: () => void;
}

const ITEM_SUBCATEGORIES: readonly ItemSubcategory[] = [
  'Clothing and fabrics',
  'Books and educational materials',
  'Hygiene essentials',
  'Household items',
  'School supplies',
  'Utensils and kitchen items',
  'Accessibility and mobility equipment',
  'Electronics',
  'Furniture',
  'Toys',
];

const URGENCY_LEVELS: readonly UrgencyLevel[] = ['Immediate', 'Critical', 'Urgent'];

function defaultDeadlineDateValue(): string {
  const dt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return dt.toISOString().slice(0, 10);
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

export function PremiumUrgentRequestsPanel({
  organization,
  onDataChanged,
}: PremiumUrgentRequestsPanelProps) {
  const [requests, setRequests] = useState<UrgentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DonationCategory>('items');
  const [itemSubcategory, setItemSubcategory] = useState<string>('Clothing and fabrics');
  const [quantityRequired, setQuantityRequired] = useState('100');
  const [urgencyLevel, setUrgencyLevel] = useState<UrgencyLevel>('Urgent');
  const [reason, setReason] = useState('');
  const [location, setLocation] = useState(organization.location || '');
  const [deadline, setDeadline] = useState(defaultDeadlineDateValue());
  const [published, setPublished] = useState(true);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Verify received donation modal state
  const [verifyTarget, setVerifyTarget] = useState<UrgentRequest | null>(null);
  const [verifyRefId, setVerifyRefId] = useState('');
  const [verifyDonorName, setVerifyDonorName] = useState('');
  const [verifyQty, setVerifyQty] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [verifying, setVerifying] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformService.listMyUrgentRequests();
      setRequests(res.urgentRequests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load urgent requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const openCreateForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('items');
    setItemSubcategory('Clothing and fabrics');
    setQuantityRequired('100');
    setUrgencyLevel('Urgent');
    setReason('');
    setLocation(organization.location || '');
    setDeadline(defaultDeadlineDateValue());
    setPublished(true);
    setImageUrl(null);
    setError(null);
    setFormOpen(true);
  };

  const openEditForm = (item: UrgentRequest) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setItemSubcategory(item.itemSubcategory || 'Clothing and fabrics');
    setQuantityRequired(String(item.quantityRequired));
    setUrgencyLevel(item.urgencyLevel);
    setReason(item.reason);
    setLocation(item.location);
    setDeadline(item.deadline.slice(0, 10));
    setPublished(item.published);
    setImageUrl(item.imageUrl);
    setError(null);
    setFormOpen(true);
  };

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Please choose a PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const qty = Math.floor(Number(quantityRequired));
    if (title.trim().length < 2) {
      setError('Please enter the item name.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Quantity required must be a positive number.');
      return;
    }
    if (reason.trim().length < 5) {
      setError('Please explain the reason for the urgent need.');
      return;
    }
    if (location.trim().length < 2) {
      setError('Please provide the drop-off or relief location.');
      return;
    }

    const deadlineIso = new Date(`${deadline}T23:59:59.000Z`).toISOString();
    setSaving(true);
    try {
      if (editingId) {
        await platformService.updateUrgentRequest(editingId, {
          title: title.trim(),
          category,
          itemSubcategory: category === 'items' ? itemSubcategory : 'Food & Cooked Meals',
          quantityRequired: qty,
          urgencyLevel,
          reason: reason.trim(),
          location: location.trim(),
          deadline: deadlineIso,
          imageUrl,
          published,
        });
        setSuccess('Urgent request updated successfully.');
      } else {
        await platformService.createUrgentRequest({
          title: title.trim(),
          category,
          itemSubcategory: category === 'items' ? itemSubcategory : 'Food & Cooked Meals',
          quantityRequired: qty,
          urgencyLevel,
          reason: reason.trim(),
          location: location.trim(),
          deadline: deadlineIso,
          imageUrl,
          published,
        });
        setSuccess('Urgent donation request published successfully.');
      }
      setFormOpen(false);
      await loadRequests();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save urgent request.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleClose = async (item: UrgentRequest) => {
    setError(null);
    setSuccess(null);
    try {
      const nextStatus = item.status === 'closed' ? 'active' : 'closed';
      await platformService.updateUrgentRequest(item.id, { status: nextStatus });
      setSuccess(
        nextStatus === 'closed'
          ? `"${item.title}" has been closed.`
          : `"${item.title}" has been reopened.`
      );
      await loadRequests();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const handleTogglePublished = async (item: UrgentRequest) => {
    setError(null);
    setSuccess(null);
    try {
      await platformService.updateUrgentRequest(item.id, { published: !item.published });
      setSuccess(item.published ? 'Request hidden from public listings.' : 'Request published publicly.');
      await loadRequests();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update visibility.');
    }
  };

  const handleDelete = async (item: UrgentRequest) => {
    setError(null);
    setSuccess(null);
    try {
      await platformService.deleteUrgentRequest(item.id);
      setSuccess(`Deleted urgent request "${item.title}".`);
      await loadRequests();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete urgent request.');
    }
  };

  const openVerifyModal = (item: UrgentRequest) => {
    setVerifyTarget(item);
    setVerifyRefId(`DON-${Date.now().toString().slice(-6)}`);
    setVerifyDonorName('');
    setVerifyQty('');
    setVerifyNote('');
    setError(null);
  };

  const handleVerifyReceipt = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    setError(null);
    setSuccess(null);
    const qty = Math.floor(Number(verifyQty));
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Please enter a positive verified quantity received.');
      return;
    }
    setVerifying(true);
    try {
      const res = await platformService.recordUrgentRequestReceipt(verifyTarget.id, {
        donationRefId: verifyRefId.trim(),
        donorName: verifyDonorName.trim() || 'Community Donor',
        quantity: qty,
        note: verifyNote.trim() || undefined,
      });
      setSuccess(
        res.urgentRequest.status === 'fulfilled'
          ? `Verified +${qty} received! "${res.urgentRequest.title}" reached its target and is now automatically marked Fulfilled.`
          : `Verified +${qty} received for "${res.urgentRequest.title}".`
      );
      setVerifyTarget(null);
      await loadRequests();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify donation receipt.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-[11px] font-bold uppercase tracking-wide">
              <AlertTriangle className="w-3.5 h-3.5" />
              URGENT
            </span>
            <h3 className="text-lg font-bold text-[#0B4F28]">Urgent Donation Request System</h3>
          </div>
          <p className="text-xs sm:text-sm text-[#4D6B59]">
            Publish high-priority needs for food, blankets, footwear, clothing, and essentials.
            Requests appear in the highlighted URGENT spotlight and auto-fulfill when targets are met.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Urgent Request</span>
        </button>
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

      {/* List of Organization's Urgent Requests */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-[#E8E5DC] p-8 text-center text-sm text-[#5A7564]">
          Loading urgent donation requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E8E5DC] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h4 className="text-base font-bold text-[#14331F]">No urgent requests yet</h4>
          <p className="text-sm text-[#5A7564] max-w-md mx-auto">
            Publish your first urgent donation request to prioritize critical community needs across
            donor listings.
          </p>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Urgent Request</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {requests.map((item) => {
            const remaining = Math.max(0, item.quantityRequired - item.quantityReceived);
            const pct = Math.min(
              100,
              Math.round((item.quantityReceived / Math.max(1, item.quantityRequired)) * 100)
            );
            return (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_10px_rgba(11,79,40,0.03)] p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0 flex-1">
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-20 h-20 rounded-xl object-cover border border-[#E5E2D8] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white uppercase">
                          URGENT · {item.urgencyLevel}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                            item.status === 'active'
                              ? 'bg-[#D8F3DC] text-[#0B4F28]'
                              : item.status === 'fulfilled'
                                ? 'bg-emerald-100 text-emerald-900'
                                : item.status === 'expired'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-neutral-100 text-neutral-700'
                          }`}
                        >
                          {item.status}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FAF8F2] text-[#4D6B59] border border-[#E5E2D8]">
                          {item.published ? 'Publicly Visible' : 'Hidden / Draft'}
                        </span>
                      </div>

                      <h4 className="text-base sm:text-lg font-bold text-[#14331F]">{item.title}</h4>
                      <p className="text-xs sm:text-sm text-[#425F4D] leading-relaxed">
                        {item.reason}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5A7564] pt-1">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#0B4F28]" />
                          {item.location}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#0B4F28]" />
                          Deadline: {formatDate(item.deadline)}
                        </span>
                        <span className="inline-flex items-center gap-1 capitalize">
                          <Clock className="w-3.5 h-3.5 text-[#0B4F28]" />
                          {item.itemSubcategory || item.category}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => openVerifyModal(item)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        <span>Verify Receipt</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#EEF8EE] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePublished(item)}
                      title={item.published ? 'Hide from public' : 'Publish publicly'}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#425F4D] hover:bg-[#FAF8F2] cursor-pointer"
                    >
                      {item.published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{item.published ? 'Unpublish' : 'Publish'}</span>
                    </button>
                    {item.status !== 'fulfilled' && item.status !== 'expired' && (
                      <button
                        type="button"
                        onClick={() => handleToggleClose(item)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-amber-200 text-xs font-semibold text-amber-900 hover:bg-amber-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{item.status === 'closed' ? 'Reopen' : 'Close'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      aria-label={`Delete ${item.title}`}
                      className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Quantity & Progress Bar */}
                <div className="rounded-xl bg-[#FAF8F2] border border-[#EAE7DD] p-3.5 space-y-2">
                  <div className="grid grid-cols-3 gap-2 text-center sm:text-left tabular-nums">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-[#5A7564]">Required</p>
                      <p className="text-sm sm:text-base font-bold text-[#14331F]">
                        {item.quantityRequired.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-[#5A7564]">
                        Verified Received
                      </p>
                      <p className="text-sm sm:text-base font-bold text-[#0B4F28]">
                        {item.quantityReceived.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-[#5A7564]">Remaining</p>
                      <p className="text-sm sm:text-base font-bold text-red-700">
                        {remaining.toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#E6E3D8] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        item.status === 'fulfilled' ? 'bg-emerald-600' : 'bg-[#14A436]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#5A7564] tabular-nums">
                    <span>{pct}% fulfilled</span>
                    <span>{(item.countedDonationIds ?? []).length} verified receipt(s)</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Urgent Request Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E8E5DC] max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-[#EFECE4] flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 className="text-lg font-bold text-[#0B4F28]">
                {editingId ? 'Edit Urgent Donation Request' : 'Create Urgent Request'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#FAF8F2] cursor-pointer"
              >
                <X className="w-5 h-5 text-[#4D6B59]" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Item Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Warm Woollen Blankets, Cooked Meal Packs, Winter Footwear"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Donation Category <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as DonationCategory)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm"
                  >
                    <option value="items">Items (Blankets, Clothing, Footwear, etc.)</option>
                    <option value="food">Food &amp; Meals</option>
                  </select>
                </div>

                {category === 'items' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#124630] mb-1">
                      Item Category
                    </label>
                    <select
                      value={itemSubcategory}
                      onChange={(e) => setItemSubcategory(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm"
                    >
                      {ITEM_SUBCATEGORIES.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Quantity Required <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={quantityRequired}
                    onChange={(e) => setQuantityRequired(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Urgency Level <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={urgencyLevel}
                    onChange={(e) => setUrgencyLevel(e.target.value as UrgencyLevel)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm"
                  >
                    {URGENCY_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Request Deadline <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#124630] mb-1">
                    Location <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Shelter / Drop-off address, City"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Reason for Urgent Need <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe why these items are urgently needed and who will receive them..."
                  className="w-full p-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>

              {/* Optional Image Upload */}
              <div className="rounded-xl border border-[#E5E2D8] bg-[#FAF8F2] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#124630]">
                    Optional Photo (PNG, JPG, WebP, GIF · max 2 MB)
                  </span>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl(null)}
                      className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {imageUrl && (
                    <img
                      src={imageUrl}
                      alt="Urgent request preview"
                      className="w-16 h-16 rounded-lg object-cover border border-[#DCE4DE]"
                    />
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#EEF8EE] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{imageUrl ? 'Change Image' : 'Upload Image'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleImageSelect}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-medium text-[#124630] cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="rounded border-[#0B4F28] text-[#0B4F28]"
                />
                <span>Publish publicly immediately in the highlighted URGENT section</span>
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#425F4D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Urgent Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Verify Received Donation Modal */}
      {verifyTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E8E5DC] max-w-md w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFECE4] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#0B4F28]" />
                <h3 className="text-base font-bold text-[#0B4F28]">Verify Received Donation</h3>
              </div>
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="p-1 rounded-full hover:bg-[#FAF8F2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleVerifyReceipt} className="p-6 space-y-4">
              <p className="text-xs text-[#4D6B59]">
                Record only verified, physically received donations for{' '}
                <strong className="text-[#14331F]">{verifyTarget.title}</strong>. Duplicate
                donation reference IDs are automatically blocked.
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Unique Verified Donation ID <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={verifyRefId}
                  onChange={(e) => setVerifyRefId(e.target.value)}
                  placeholder="e.g., DON-884210"
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Donor Name
                </label>
                <input
                  type="text"
                  value={verifyDonorName}
                  onChange={(e) => setVerifyDonorName(e.target.value)}
                  placeholder="e.g., Priya Sharma"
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
                  value={verifyQty}
                  onChange={(e) => setVerifyQty(e.target.value)}
                  placeholder="e.g., 25"
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#124630] mb-1">
                  Verification Note (optional)
                </label>
                <input
                  type="text"
                  value={verifyNote}
                  onChange={(e) => setVerifyNote(e.target.value)}
                  placeholder="e.g., Received at Civil Lines warehouse"
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="px-4 py-2 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#425F4D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifying}
                  className="px-5 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {verifying ? 'Recording...' : 'Confirm Verified Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
