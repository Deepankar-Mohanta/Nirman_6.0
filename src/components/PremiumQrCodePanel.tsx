import {
  Check,
  Copy,
  Download,
  FileCode2,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { platformService } from '../services/platformService';
import type {
  DonationGoal,
  OrganizationProfile,
  QrCodeRecord,
  UrgentRequest,
} from '../types/platform';

interface PremiumQrCodePanelProps {
  organization: OrganizationProfile;
}

export function PremiumQrCodePanel({ organization }: PremiumQrCodePanelProps) {
  const [qrCodes, setQrCodes] = useState<QrCodeRecord[]>([]);
  const [urgentRequests, setUrgentRequests] = useState<UrgentRequest[]>([]);
  const [goals, setGoals] = useState<DonationGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Generator form state
  const [targetType, setTargetType] = useState<'profile' | 'campaign' | 'urgent_request'>('profile');
  const [targetId, setTargetId] = useState<string>('');
  const [title, setTitle] = useState(`${organization.organizationName} Public Profile QR`);
  const [includeLogo, setIncludeLogo] = useState(true);
  const [creating, setCreating] = useState(false);

  // Active preview QR
  const [selectedQr, setSelectedQr] = useState<QrCodeRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [qrRes, urgRes, goalRes] = await Promise.all([
        platformService.listQrCodes(),
        platformService.listMyUrgentRequests(),
        platformService.listGoals(),
      ]);
      setQrCodes(qrRes.qrCodes);
      setUrgentRequests(urgRes.urgentRequests);
      setGoals(goalRes.goals);
      setSelectedQr((prev) => {
        if (prev) {
          const match = qrRes.qrCodes.find((q) => q.id === prev.id);
          if (match) return match;
        }
        return qrRes.qrCodes[0] ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load QR generator data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Update default title & targetId when switching target type
  useEffect(() => {
    if (targetType === 'profile') {
      setTargetId(organization.organizationId);
      setTitle(`${organization.organizationName} Public Profile QR`);
    } else if (targetType === 'campaign') {
      const first = goals[0];
      setTargetId(first?.id ?? '');
      setTitle(first ? `Campaign: ${first.goalName}` : 'Donation Campaign QR');
    } else if (targetType === 'urgent_request') {
      const first = urgentRequests[0];
      setTargetId(first?.id ?? '');
      setTitle(first ? `Urgent: ${first.title}` : 'Urgent Donation Request QR');
    }
  }, [targetType, organization.organizationId, organization.organizationName, goals, urgentRequests]);

  // Render scannable QR on canvas + SVG string whenever selectedQr changes
  const activeUrl =
    selectedQr?.targetUrl ||
    `${window.location.origin}/organizations/${organization.organizationId}`;
  const activeIncludeLogo = selectedQr ? selectedQr.includeLogo : includeLogo;

  useEffect(() => {
    let cancelled = false;
    const renderQr = async () => {
      try {
        // Generate SVG for download
        const rawSvg = await QRCode.toString(activeUrl, {
          type: 'svg',
          errorCorrectionLevel: 'H',
          margin: 2,
          width: 320,
          color: {
            dark: '#0B4F28',
            light: '#FFFFFF',
          },
        });
        if (!cancelled) {
          setSvgMarkup(rawSvg);
        }

        // Render high-res canvas with optional safely centered logo (Level H supports up to 30% occlusion; logo covers ~18%)
        const canvas = canvasRef.current;
        if (!canvas) return;
        await QRCode.toCanvas(canvas, activeUrl, {
          errorCorrectionLevel: 'H',
          margin: 2,
          width: 280,
          color: {
            dark: '#0B4F28',
            light: '#FFFFFF',
          },
        });

        if (activeIncludeLogo && organization.logoUrl && !cancelled) {
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            if (cancelled) return;
            const size = 54;
            const pad = 6;
            const box = size + pad * 2;
            const x = (canvas.width - box) / 2;
            const y = (canvas.height - box) / 2;

            ctx.save();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.roundRect(x, y, box, box, 10);
            ctx.fill();
            ctx.strokeStyle = '#D8F3DC';
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.beginPath();
            ctx.roundRect(x + pad, y + pad, size, size, 8);
            ctx.clip();
            ctx.drawImage(img, x + pad, y + pad, size, size);
            ctx.restore();
          };
          img.src = organization.logoUrl;
        }
      } catch {
        // Ignore transient canvas rendering errors
      }
    };
    renderQr();
    return () => {
      cancelled = true;
    };
  }, [activeUrl, activeIncludeLogo, organization.logoUrl, selectedQr?.regeneratedAt]);

  const handleCreateQr = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (targetType === 'campaign' && !targetId) {
      setError('Create a donation goal/campaign first to generate a campaign QR code.');
      return;
    }
    if (targetType === 'urgent_request' && !targetId) {
      setError('Create an urgent request first to generate an urgent request QR code.');
      return;
    }

    setCreating(true);
    try {
      const res = await platformService.createQrCode({
        targetType,
        targetId: targetId || organization.organizationId,
        title: title.trim() || `${organization.organizationName} QR`,
        includeLogo,
        originUrl: window.location.origin,
      });
      setQrCodes((prev) => [res.qrCode, ...prev]);
      setSelectedQr(res.qrCode);
      setSuccess(`QR code "${res.qrCode.title}" generated and saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate QR code.');
    } finally {
      setCreating(false);
    }
  };

  const handleRegenerate = async (qr: QrCodeRecord) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await platformService.regenerateQrCode(qr.id, {
        includeLogo: qr.includeLogo,
        originUrl: window.location.origin,
      });
      setQrCodes((prev) => prev.map((item) => (item.id === qr.id ? res.qrCode : item)));
      setSelectedQr(res.qrCode);
      setSuccess(`Regenerated QR code "${res.qrCode.title}" with current public URL.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate QR code.');
    }
  };

  const handleDelete = async (qr: QrCodeRecord) => {
    setError(null);
    setSuccess(null);
    try {
      await platformService.deleteQrCode(qr.id);
      const remaining = qrCodes.filter((item) => item.id !== qr.id);
      setQrCodes(remaining);
      if (selectedQr?.id === qr.id) {
        setSelectedQr(remaining[0] ?? null);
      }
      setSuccess(`Removed QR code "${qr.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete QR code.');
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    const safeName = (selectedQr?.title || organization.organizationName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeName}-qr.png`;
    link.click();
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = (selectedQr?.title || organization.organizationName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeName}-qr.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyLink = async (url: string, id: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      setError('Could not copy URL automatically.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 space-y-1">
        <div className="flex items-center gap-2">
          <QrCode className="w-5 h-5 text-[#0B4F28]" />
          <h3 className="text-lg font-bold text-[#0B4F28]">Organization QR Code Generator</h3>
        </div>
        <p className="text-xs sm:text-sm text-[#4D6B59]">
          Generate scannable PNG and SVG QR codes linked directly to your public organization
          profile, donation campaigns, or urgent donation requests. Error-correction Level H
          supports safe center logo placement.
        </p>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Generator Form */}
        <form
          onSubmit={handleCreateQr}
          className="lg:col-span-7 bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 space-y-4"
        >
          <h4 className="text-sm font-bold text-[#0B4F28]">Create New QR Code</h4>

          <div>
            <label className="block text-xs font-semibold text-[#124630] mb-1.5">
              QR Destination Type
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'profile', label: 'Public Profile' },
                  { id: 'campaign', label: 'Donation Campaign' },
                  { id: 'urgent_request', label: 'Urgent Request' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetType(opt.id)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    targetType === opt.id
                      ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                      : 'bg-[#FAF8F2] text-[#14331F] border-[#DCE4DE] hover:bg-[#EEF8EE]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {targetType === 'campaign' && (
            <div>
              <label className="block text-xs font-semibold text-[#124630] mb-1">
                Select Your Donation Campaign / Goal
              </label>
              {goals.length === 0 ? (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                  No donation goals found yet. Create a goal in the Goal Tracker tab first.
                </p>
              ) : (
                <select
                  value={targetId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setTargetId(nextId);
                    const found = goals.find((g) => g.id === nextId);
                    if (found) setTitle(`Campaign: ${found.goalName}`);
                  }}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm"
                >
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.goalName} ({g.status})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {targetType === 'urgent_request' && (
            <div>
              <label className="block text-xs font-semibold text-[#124630] mb-1">
                Select Your Urgent Request
              </label>
              {urgentRequests.length === 0 ? (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                  No urgent requests found yet. Create one in the Urgent Requests tab first.
                </p>
              ) : (
                <select
                  value={targetId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setTargetId(nextId);
                    const found = urgentRequests.find((r) => r.id === nextId);
                    if (found) setTitle(`Urgent: ${found.title}`);
                  }}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm"
                >
                  {urgentRequests.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.status})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#124630] mb-1">
              QR Code Label / Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Winter Drive Poster QR"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium text-[#124630] cursor-pointer">
            <input
              type="checkbox"
              checked={includeLogo}
              onChange={(e) => setIncludeLogo(e.target.checked)}
            />
            <span>Place organization logo safely in QR code center (High Error Correction)</span>
          </label>

          {!organization.published && (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              Tip: Publish your Public Profile in the <strong>Public Profile</strong> tab so
              visitors scanning this QR code can view your page without signing in.
            </p>
          )}

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            <QrCode className="w-4 h-4" />
            <span>{creating ? 'Generating...' : 'Generate & Save QR Code'}</span>
          </button>
        </form>

        {/* Right: Live QR Preview & Download */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E8E5DC] p-5 sm:p-6 flex flex-col items-center text-center space-y-4">
          <div className="w-full flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#0B4F28]">
              Live QR Preview
            </span>
            {selectedQr && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#EEF8EE] text-[#0B4F28] capitalize">
                {selectedQr.targetType.replace('_', ' ')}
              </span>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF8F2] border border-[#E5E2D8] shadow-inner">
            <canvas ref={canvasRef} className="w-[220px] h-[220px] rounded-lg block" />
          </div>

          <div className="w-full space-y-1">
            <p className="text-sm font-bold text-[#14331F] truncate">
              {selectedQr?.title || `${organization.organizationName} Public Profile`}
            </p>
            <p className="text-[11px] font-mono text-[#5A7564] break-all">{activeUrl}</p>
          </div>

          <div className="w-full flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#0B4F28] text-[#0B4F28] hover:bg-[#EEF8EE] text-xs font-semibold cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Download SVG</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyLink(activeUrl, 'preview')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D4DFD7] text-[#14331F] hover:bg-[#FAF8F2] text-xs font-semibold cursor-pointer"
            >
              {copiedId === 'preview' ? (
                <Check className="w-3.5 h-3.5 text-[#14A436]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === 'preview' ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Saved QR Codes Management Section */}
      <section className="bg-white rounded-2xl border border-[#E8E5DC] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE4] flex items-center justify-between">
          <div>
            <h4 className="text-sm sm:text-base font-bold text-[#0B4F28]">
              Previously Generated QR Codes
            </h4>
            <p className="text-xs text-[#5A7564]">
              Select any QR code to preview, download PNG/SVG, copy its link, or regenerate.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0B4F28] tabular-nums">
            {qrCodes.length} saved
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[#5A7564]">Loading saved QR codes...</div>
        ) : qrCodes.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5A7564]">
            No QR codes generated yet. Use the form above to generate your first QR code.
          </div>
        ) : (
          <div className="divide-y divide-[#F1EEE6]">
            {qrCodes.map((qr) => {
              const isSelected = selectedQr?.id === qr.id;
              return (
                <div
                  key={qr.id}
                  className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-[#F2FAF3]' : 'hover:bg-[#FCFBF7]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedQr(qr)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#14331F]">{qr.title}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EEF8EE] text-[#0B4F28] capitalize">
                        {qr.targetType.replace('_', ' ')}
                      </span>
                      {isSelected && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0B4F28] text-white">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-[#5A7564] truncate mt-0.5">
                      {qr.targetUrl}
                    </p>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(qr.targetUrl, qr.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#0B4F28] hover:bg-[#EEF8EE] cursor-pointer"
                    >
                      {copiedId === qr.id ? (
                        <Check className="w-3.5 h-3.5 text-[#14A436]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === qr.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRegenerate(qr)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D4DFD7] text-xs font-semibold text-[#425F4D] hover:bg-[#FAF8F2] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Regenerate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(qr)}
                      aria-label={`Delete ${qr.title}`}
                      className="p-1.5 rounded-full border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
