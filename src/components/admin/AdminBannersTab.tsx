import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  Save,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  getBannerDesktopImage,
  getBannerMobileImage,
  getSafeBannerLink,
  removeBanner,
  sanitizeId,
  saveBanner,
  saveBusinessSettings,
} from '../../lib/catalogService';
import {
  BANNER_DESKTOP_PRESET,
  BANNER_MOBILE_PRESET,
  compressImageToBase64,
  formatFileSize,
  getStringByteSize,
  isDataUrl,
} from '../../lib/imageCompression';
import { Banner, BusinessSettings, LIMITS } from '../../types/catalog';

interface AdminBannersTabProps {
  banners: Banner[];
  settings: BusinessSettings;
  isCloudReady: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type BannerSlot = 'desktop' | 'mobile';
type CompressionPhase = 'idle' | 'compressing' | 'ready' | 'error';

interface SlotState {
  phase: CompressionPhase;
  error: string | null;
  stats: {
    originalBytes: number;
    compressedBytes: number;
    base64Bytes: number;
    width: number;
    height: number;
    format: string;
  } | null;
}

const EMPTY_SLOT_STATE: SlotState = {
  phase: 'idle',
  error: null,
  stats: null,
};

export const AdminBannersTab: React.FC<AdminBannersTabProps> = ({
  banners,
  settings,
  isCloudReady,
  onNotify,
}) => {
  const [editing, setEditing] = useState<Banner | null>(null);
  const [saving, setSaving] = useState(false);
  const [slotStates, setSlotStates] = useState<Record<BannerSlot, SlotState>>({
    desktop: EMPTY_SLOT_STATE,
    mobile: EMPTY_SLOT_STATE,
  });
  const [intervalInput, setIntervalInput] = useState<string>(
    String(settings.bannerIntervalSeconds ?? 4)
  );

  useEffect(() => {
    setIntervalInput(String(settings.bannerIntervalSeconds ?? 4));
  }, [settings.bannerIntervalSeconds]);

  const resetSlotStates = (slot?: BannerSlot) => {
    if (!slot) {
      setSlotStates({ desktop: EMPTY_SLOT_STATE, mobile: EMPTY_SLOT_STATE });
      return;
    }
    setSlotStates((prev) => ({ ...prev, [slot]: EMPTY_SLOT_STATE }));
  };

  const isCompressing =
    slotStates.desktop.phase === 'compressing' || slotStates.mobile.phase === 'compressing';

  const sorted = [...banners].sort((a, b) => a.order - b.order);
  const isAtLimit = sorted.length >= LIMITS.BANNER_COUNT_MAX;

  const startNew = () => {
    if (isAtLimit) {
      onNotify(`Maximum ${LIMITS.BANNER_COUNT_MAX} banners allowed.`, 'error');
      return;
    }
    resetSlotStates();
    setEditing({
      id: '',
      title: '',
      desktopImageUrl: '',
      mobileImageUrl: '',
      linkUrl: '',
      order: sorted.length + 1,
      active: true,
    });
  };

  const openEdit = (banner: Banner) => {
    resetSlotStates();
    setEditing({
      id: banner.id,
      title: banner.title || '',
      desktopImageUrl: banner.desktopImageUrl || banner.desktopImage || '',
      mobileImageUrl: banner.mobileImageUrl || banner.mobileImage || '',
      linkUrl: banner.linkUrl || '',
      order: banner.order,
      active: banner.active,
    });
  };

  const handleSelectImage = async (file: File, slot: BannerSlot) => {
    const preset = slot === 'desktop' ? BANNER_DESKTOP_PRESET : BANNER_MOBILE_PRESET;
    setSlotStates((prev) => ({
      ...prev,
      [slot]: { phase: 'compressing', error: null, stats: null },
    }));

    try {
      const result = await compressImageToBase64(file, preset);
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              desktopImageUrl: slot === 'desktop' ? result.dataUrl : prev.desktopImageUrl,
              mobileImageUrl: slot === 'mobile' ? result.dataUrl : prev.mobileImageUrl,
            }
          : null
      );
      setSlotStates((prev) => ({
        ...prev,
        [slot]: {
          phase: 'ready',
          error: null,
          stats: {
            originalBytes: result.originalBytes,
            compressedBytes: result.compressedBytes,
            base64Bytes: result.base64Bytes,
            width: result.width,
            height: result.height,
            format: result.mimeType === 'image/webp' ? 'WebP' : 'JPEG',
          },
        },
      }));
      onNotify(
        `${slot === 'desktop' ? 'Desktop' : 'Mobile'} banner compressed to ${formatFileSize(
          result.compressedBytes
        )}. Click Save Banner to store in Firestore.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not compress this image. Please try another JPG, PNG, or WebP photo.';
      setSlotStates((prev) => ({
        ...prev,
        [slot]: { phase: 'error', error: msg, stats: null },
      }));
      onNotify(msg, 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || isCompressing) return;

    if (!editing.id && isAtLimit) {
      onNotify(`Maximum ${LIMITS.BANNER_COUNT_MAX} banners allowed.`, 'error');
      return;
    }

    const desktopUrl = (editing.desktopImageUrl || '').trim();
    const mobileUrl = (editing.mobileImageUrl || '').trim();
    if (!desktopUrl && !mobileUrl) {
      onNotify('Please upload or provide at least a Desktop or Mobile image.', 'error');
      return;
    }

    const rawLink = (editing.linkUrl || '').trim();
    if (rawLink && !getSafeBannerLink({ linkUrl: rawLink })) {
      onNotify('Link must start with https://, http://, /, or #.', 'error');
      return;
    }

    const cleanLabel = editing.title.trim() || `Banner ${editing.order || sorted.length + 1}`;

    setSaving(true);
    try {
      const id = editing.id || sanitizeId('banner', cleanLabel);
      await saveBanner({
        id,
        title: cleanLabel,
        desktopImageUrl: desktopUrl || mobileUrl,
        mobileImageUrl: mobileUrl || undefined,
        linkUrl: rawLink || undefined,
        order: editing.order,
        active: editing.active,
      });
      onNotify(editing.id ? 'Banner updated in Firestore.' : 'Banner saved to Firestore.');
      resetSlotStates();
      setEditing(null);
    } catch (err) {
      const msg =
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Failed to save banner. If you just updated the app, re-publish firestore.rules in h21-cables Console.';
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAutoSlide = async () => {
    setSaving(true);
    try {
      await saveBusinessSettings({
        ...settings,
        autoSlideBanners: !settings.autoSlideBanners,
        bannerIntervalSeconds: settings.bannerIntervalSeconds ?? 4,
      });
      onNotify(settings.autoSlideBanners ? 'Auto-slide disabled.' : 'Auto-slide enabled.');
    } catch {
      onNotify('Failed to update auto-slide setting.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInterval = async () => {
    const parsed = Math.round(Number(intervalInput));
    if (!Number.isFinite(parsed) || parsed < 3 || parsed > 10) {
      onNotify('Slide interval must be between 3 and 10 seconds.', 'error');
      setIntervalInput(String(settings.bannerIntervalSeconds ?? 4));
      return;
    }
    if (parsed === (settings.bannerIntervalSeconds ?? 4)) return;

    setSaving(true);
    try {
      await saveBusinessSettings({
        ...settings,
        bannerIntervalSeconds: parsed,
      });
      onNotify(`Slide interval saved (${parsed} seconds).`);
    } catch {
      onNotify('Failed to save slide interval.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sorted.length) return;
    const current = sorted[idx];
    const swap = sorted[target];
    setSaving(true);
    try {
      await Promise.all([
        saveBanner({
          id: current.id,
          title: current.title,
          desktopImageUrl: getBannerDesktopImage(current),
          mobileImageUrl: current.mobileImageUrl || current.mobileImage,
          linkUrl: current.linkUrl,
          active: current.active,
          order: swap.order === current.order ? target + 1 : swap.order,
        }),
        saveBanner({
          id: swap.id,
          title: swap.title,
          desktopImageUrl: getBannerDesktopImage(swap),
          mobileImageUrl: swap.mobileImageUrl || swap.mobileImage,
          linkUrl: swap.linkUrl,
          active: swap.active,
          order: swap.order === current.order ? idx + 1 : current.order,
        }),
      ]);
      onNotify('Banner order updated.');
    } catch {
      onNotify('Failed to reorder banners.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (banner: Banner) => {
    setSaving(true);
    try {
      await saveBanner({
        id: banner.id,
        title: banner.title,
        desktopImageUrl: getBannerDesktopImage(banner),
        mobileImageUrl: banner.mobileImageUrl || banner.mobileImage,
        linkUrl: banner.linkUrl,
        order: banner.order,
        active: !banner.active,
      });
      onNotify(banner.active ? 'Banner hidden.' : 'Banner activated.');
    } catch {
      onNotify('Failed to update banner status.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (banner: Banner) => {
    setSaving(true);
    try {
      await removeBanner(banner.id);
      if (editing?.id === banner.id) {
        resetSlotStates();
        setEditing(null);
      }
      onNotify('Banner deleted.');
    } catch {
      onNotify('Failed to delete banner.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewDesktopSrc = editing ? getBannerDesktopImage(editing) : '';
  const previewMobileSrc = editing ? getBannerMobileImage(editing) : '';
  const previewSafeLink = editing ? getSafeBannerLink(editing) : '';
  const combinedDocBytes = editing
    ? getStringByteSize(editing.desktopImageUrl) + getStringByteSize(editing.mobileImageUrl)
    : 0;

  const renderSlotUploader = (slot: BannerSlot) => {
    if (!editing) return null;
    const isDesktop = slot === 'desktop';
    const preset = isDesktop ? BANNER_DESKTOP_PRESET : BANNER_MOBILE_PRESET;
    const state = slotStates[slot];
    const isBusy = state.phase === 'compressing';
    const currentValue = isDesktop ? editing.desktopImageUrl : editing.mobileImageUrl || '';
    const hasInlineDataUrl = isDataUrl(currentValue);
    const guideText = isDesktop
      ? `Recommended: ${preset.maxWidth} × ${preset.maxHeight} px (16:9) | Max Size: ${preset.maxKB} KB (auto-compressed)`
      : `Recommended: ${preset.maxWidth} × ${preset.maxHeight} px (16:9 / 4:3) | Max Size: ${preset.maxKB} KB (auto-compressed)`;

    return (
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          {isDesktop ? (
            <Monitor className="w-3.5 h-3.5 text-blue-900" />
          ) : (
            <Smartphone className="w-3.5 h-3.5 text-blue-900" />
          )}
          <span>{isDesktop ? 'Desktop Banner Image *' : 'Mobile Banner Image (Optional)'}</span>
        </div>

        <span className="inline-flex items-center px-2.5 py-1 rounded-md border border-blue-200 bg-blue-50 text-[11px] font-semibold text-blue-950">
          {guideText}
        </span>

        {/* Direct File Select Button */}
        <div className="flex flex-wrap items-center gap-2">
          <label
            className={`inline-flex items-center justify-center gap-2 px-3.5 min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              isBusy
                ? 'bg-slate-200 text-slate-500 cursor-wait'
                : 'bg-slate-900 text-white hover:bg-blue-900 cursor-pointer'
            }`}
          >
            {isBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>
              {isBusy
                ? 'Compressing...'
                : currentValue
                ? `Change ${isDesktop ? 'Desktop' : 'Mobile'}`
                : `Upload ${isDesktop ? 'Desktop' : 'Mobile'}`}
            </span>
            <input
              type="file"
              accept="image/*"
              disabled={isBusy}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleSelectImage(file, slot);
              }}
            />
          </label>

          {currentValue && !isBusy && (
            <button
              type="button"
              onClick={() => {
                resetSlotStates(slot);
                setEditing((prev) =>
                  prev
                    ? {
                        ...prev,
                        desktopImageUrl: isDesktop ? '' : prev.desktopImageUrl,
                        mobileImageUrl: !isDesktop ? '' : prev.mobileImageUrl,
                      }
                    : null
                );
              }}
              className="px-2.5 min-h-[40px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-rose-600"
            >
              Remove
            </button>
          )}
        </div>

        {/* Live Original vs Compressed Size Readout */}
        {state.stats ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-emerald-700 tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
            <span>Original: {formatFileSize(state.stats.originalBytes)}</span>
            <span className="text-slate-300">→</span>
            <span className="font-bold">Compressed: {formatFileSize(state.stats.compressedBytes)}</span>
            <span className="text-slate-400">
              ({state.stats.width}×{state.stats.height} {state.stats.format} · saved in Firestore)
            </span>
          </div>
        ) : hasInlineDataUrl ? (
          <p className="text-[11px] font-medium text-slate-500 tabular-nums">
            Stored directly in Firestore ({formatFileSize(getStringByteSize(currentValue))} Base64).
          </p>
        ) : null}

        {/* Visible Compression Error Box */}
        {state.error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{state.error}</span>
          </div>
        )}

        {/* Optional Image URL Backup Input */}
        <div>
          <label
            htmlFor={`banner-${slot}-url-input`}
            className="block text-[11px] font-semibold text-slate-500 mb-1"
          >
            Image URL (Optional backup)
          </label>
          <input
            id={`banner-${slot}-url-input`}
            type="text"
            maxLength={LIMITS.IMAGE_URL_INPUT_MAX}
            value={hasInlineDataUrl ? '' : currentValue}
            onChange={(e) => {
              const nextUrl = e.target.value;
              resetSlotStates(slot);
              setEditing((prev) =>
                prev
                  ? {
                      ...prev,
                      desktopImageUrl: isDesktop ? nextUrl : prev.desktopImageUrl,
                      mobileImageUrl: !isDesktop ? nextUrl : prev.mobileImageUrl,
                    }
                  : null
              );
            }}
            placeholder={
              hasInlineDataUrl
                ? 'Using compressed photo above (paste https:// URL to replace)'
                : isDesktop
                ? 'https://... (paste 16:9 URL if not uploading)'
                : 'Falls back to desktop image if blank'
            }
            className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + Counter + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-900">Hero Promotional Banners</h2>
            <span
              className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold tabular-nums ${
                isAtLimit ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {sorted.length} / {LIMITS.BANNER_COUNT_MAX} banners
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Clean image-only slides saved directly in Firestore (no Storage required). Max{' '}
            {LIMITS.BANNER_COUNT_MAX} banners.
          </p>
        </div>

        {!isAtLimit ? (
          <button
            type="button"
            onClick={startNew}
            disabled={!isCloudReady}
            className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 disabled:bg-slate-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Banner
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg bg-slate-200 text-slate-500 text-xs font-bold cursor-not-allowed whitespace-nowrap shrink-0"
          >
            Limit reached ({LIMITS.BANNER_COUNT_MAX} / {LIMITS.BANNER_COUNT_MAX})
          </button>
        )}
      </div>

      {/* Ratio Guide & Global Auto-Slide Engine Controls */}
      <div className="grid lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 flex flex-col justify-center">
          <p className="text-[11px] font-bold text-amber-900">Recommended Banner Ratios & Auto-Compression</p>
          <p className="mt-0.5 text-xs font-semibold text-amber-950 font-mono">
            Desktop: 1600×900 (&lt; 250 KB) | Mobile: 1080×608 (&lt; 150 KB)
          </p>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              disabled={!isCloudReady || saving}
              checked={settings.autoSlideBanners}
              onChange={handleToggleAutoSlide}
              className="w-4 h-4 accent-blue-900 rounded"
            />
            <span>Auto-Slide Enabled</span>
          </label>

          <div className="flex items-center gap-2">
            <label
              htmlFor="banner-interval-input"
              className="text-xs font-semibold text-slate-600 whitespace-nowrap"
            >
              Slide Interval (s)
            </label>
            <input
              id="banner-interval-input"
              type="number"
              min={3}
              max={10}
              step={1}
              disabled={!isCloudReady || saving}
              value={intervalInput}
              onChange={(e) => setIntervalInput(e.target.value)}
              onBlur={() => void handleSaveInterval()}
              className="w-16 h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-slate-900 text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
            <button
              type="button"
              disabled={!isCloudReady || saving}
              onClick={() => void handleSaveInterval()}
              className="h-9 px-3 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-blue-900 disabled:bg-slate-300 transition-colors whitespace-nowrap"
            >
              Save
            </button>
          </div>
        </div>
      </div>

      {/* Editor Form with Live Clean Side-by-Side Desktop & Mobile Preview */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="bg-slate-50 border border-slate-300 rounded-xl p-4 sm:p-5 space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {editing.id ? 'Edit Promotional Banner' : 'New Promotional Banner'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Auto-compressed to Base64 WebP/JPEG and stored in Firestore · Doc image size:{' '}
                {formatFileSize(combinedDocBytes)} / 1 MB limit
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetSlotStates();
                setEditing(null);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              aria-label="Cancel editing banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Banner Name (Admin only — not shown on image)
              </label>
              <input
                type="text"
                maxLength={LIMITS.BANNER_TITLE_MAX}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="e.g. Wholesale Type-C Promo"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            {renderSlotUploader('desktop')}
            {renderSlotUploader('mobile')}

            <div>
              <label
                htmlFor="banner-link-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Link URL (Optional)
              </label>
              <input
                id="banner-link-input"
                type="text"
                maxLength={LIMITS.BANNER_LINK_MAX}
                value={editing.linkUrl || ''}
                onChange={(e) => setEditing({ ...editing, linkUrl: e.target.value })}
                placeholder="https://..., /path, or #catalog"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Optional — leave blank for clean image-only banner
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 items-start">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Slide Order
                </label>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={editing.order}
                  onChange={(e) => setEditing({ ...editing, order: Number(e.target.value) || 0 })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 tabular-nums"
                />
              </div>
              <label className="flex items-center gap-2 pt-7 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="w-4 h-4 accent-blue-900 rounded"
                />
                <span className="text-xs font-semibold text-slate-800">Active</span>
              </label>
            </div>
          </div>

          {/* Live Clean Side-by-Side Desktop & Mobile Preview (Zero overlay text) */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-700">Live Side-by-Side Preview</h4>
              <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                {previewSafeLink ? (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-blue-900" />
                    <span className="truncate max-w-[260px]">Clickable → {previewSafeLink}</span>
                  </>
                ) : (
                  'Non-clickable image-only banner'
                )}
              </span>
            </div>

            <div className="grid lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-8 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop Preview (16:9)</span>
                </div>
                <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-300">
                  {previewDesktopSrc ? (
                    <img
                      src={previewDesktopSrc}
                      alt="Desktop banner preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      Select or add a Desktop image to preview
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile Preview (4:3)</span>
                </div>
                <div className="relative aspect-[4/3] w-full max-w-[300px] rounded-xl overflow-hidden bg-slate-900 border border-slate-300">
                  {previewMobileSrc ? (
                    <img
                      src={previewMobileSrc}
                      alt="Mobile banner preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 px-4 text-center">
                      Select Mobile or Desktop image
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                resetSlotStates();
                setEditing(null);
              }}
              className="px-4 h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || isCompressing}
              className="inline-flex items-center gap-1.5 px-5 h-10 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:bg-emerald-300"
            >
              <Save className="w-4 h-4" />
              {isCompressing ? 'Compressing...' : saving ? 'Saving...' : 'Save Banner'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Banners Grid */}
      <div className="grid sm:grid-cols-2 gap-4">
        {sorted.map((banner, idx) => {
          const thumbSrc = getBannerDesktopImage(banner);
          const safeLink = getSafeBannerLink(banner);
          const hasSeparateMobile = Boolean(
            (banner.mobileImageUrl && banner.mobileImageUrl !== banner.desktopImageUrl) ||
              (banner.mobileImage && banner.mobileImage !== banner.desktopImage)
          );
          return (
            <div
              key={banner.id}
              className="border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col"
            >
              <div className="relative aspect-[16/9] bg-slate-900">
                {thumbSrc ? (
                  <img
                    src={thumbSrc}
                    alt={banner.title || `Slide ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover object-center ${
                      banner.active ? '' : 'opacity-45 grayscale'
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                    No image
                  </div>
                )}
              </div>

              <div className="p-3 flex items-center justify-between gap-2 bg-slate-50 border-t border-slate-100">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {banner.title || `Banner #${idx + 1}`}
                  </p>
                  <span
                    className={`block text-[11px] font-semibold mt-0.5 tabular-nums ${
                      banner.active ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    Slide #{idx + 1} · {banner.active ? 'Active' : 'Hidden'}
                  </span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {hasSeparateMobile ? 'Custom desktop + mobile art' : 'Shared art'} ·{' '}
                    {safeLink ? `Link: ${safeLink}` : 'No link'}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={!isCloudReady || saving || idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center"
                    title="Move up"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!isCloudReady || saving || idx === sorted.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center"
                    title="Move down"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!isCloudReady || saving}
                    onClick={() => toggleActive(banner)}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 flex items-center justify-center"
                    title={banner.active ? 'Hide' : 'Show'}
                  >
                    {banner.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={!isCloudReady}
                    onClick={() => openEdit(banner)}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-blue-900 hover:bg-blue-50 flex items-center justify-center"
                    title="Edit"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!isCloudReady || saving}
                    onClick={() => handleDelete(banner)}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
