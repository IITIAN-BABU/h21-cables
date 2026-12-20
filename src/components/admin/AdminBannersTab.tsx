import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Link2,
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
  uploadCatalogImage,
} from '../../lib/catalogService';
import { Banner, BusinessSettings, LIMITS } from '../../types/catalog';

interface AdminBannersTabProps {
  banners: Banner[];
  settings: BusinessSettings;
  isCloudReady: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminBannersTab: React.FC<AdminBannersTabProps> = ({
  banners,
  settings,
  isCloudReady,
  onNotify,
}) => {
  const [editing, setEditing] = useState<Banner | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'desktop' | 'mobile' | null>(null);
  const [intervalInput, setIntervalInput] = useState<string>(
    String(settings.bannerIntervalSeconds ?? 4)
  );

  useEffect(() => {
    setIntervalInput(String(settings.bannerIntervalSeconds ?? 4));
  }, [settings.bannerIntervalSeconds]);

  const sorted = [...banners].sort((a, b) => a.order - b.order);
  const isAtLimit = sorted.length >= LIMITS.BANNER_COUNT_MAX;

  const startNew = () => {
    if (isAtLimit) {
      onNotify(`Maximum ${LIMITS.BANNER_COUNT_MAX} banners allowed.`, 'error');
      return;
    }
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

  const handleUpload = async (file: File, target: 'desktop' | 'mobile') => {
    setUploadingField(target);
    try {
      const url = await uploadCatalogImage(file, 'banners');
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              desktopImageUrl: target === 'desktop' ? url : prev.desktopImageUrl,
              mobileImageUrl: target === 'mobile' ? url : prev.mobileImageUrl,
            }
          : null
      );
      onNotify(
        target === 'desktop' ? 'Desktop banner image uploaded.' : 'Mobile banner image uploaded.'
      );
    } catch {
      onNotify(
        'Upload failed. Ensure Firebase Storage is enabled in h21-cables, or paste a direct image URL.',
        'error'
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    if (!editing.id && isAtLimit) {
      onNotify(`Maximum ${LIMITS.BANNER_COUNT_MAX} banners allowed.`, 'error');
      return;
    }

    const desktopUrl = (editing.desktopImageUrl || '').trim();
    const mobileUrl = (editing.mobileImageUrl || '').trim();
    if (!desktopUrl && !mobileUrl) {
      onNotify('Please provide at least a Desktop or Mobile image URL.', 'error');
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
      onNotify(editing.id ? 'Banner updated.' : 'Banner added.');
      setEditing(null);
    } catch {
      onNotify('Failed to save banner.', 'error');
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

  return (
    <div className="space-y-6">
      {/* Header + Counter + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-900">Hero Promotional Banners</h2>
            <span
              className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold tabular-nums ${
                isAtLimit
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {sorted.length} / {LIMITS.BANNER_COUNT_MAX} banners
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Clean image-only slides with zero overlaid text. Maximum {LIMITS.BANNER_COUNT_MAX} banners.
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
          <p className="text-[11px] font-bold text-amber-900">Recommended Banner Ratios</p>
          <p className="mt-0.5 text-xs font-semibold text-amber-950 font-mono">
            Desktop: 1600x900 (16:9) | Mobile: 1080x608 (16:9) or 4:3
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
          className="bg-slate-50 border border-slate-300 rounded-xl p-5 space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {editing.id ? 'Edit Promotional Banner' : 'New Promotional Banner'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Images display completely clean with no text overlaid on top.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(null)}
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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Desktop Image URL (1600×900 / 16:9) *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={LIMITS.PRODUCT_IMAGE_MAX}
                  value={editing.desktopImageUrl}
                  onChange={(e) => setEditing({ ...editing, desktopImageUrl: e.target.value })}
                  placeholder="https://... or upload 16:9 banner"
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
                <label className="inline-flex items-center justify-center px-3 h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                  <Upload className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUpload(file, 'desktop');
                    }}
                  />
                </label>
              </div>
              {uploadingField === 'desktop' && (
                <p className="text-[11px] text-blue-900 mt-1">Uploading desktop banner...</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mobile Image URL (1080×608 or 4:3)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={LIMITS.PRODUCT_IMAGE_MAX}
                  value={editing.mobileImageUrl || ''}
                  onChange={(e) => setEditing({ ...editing, mobileImageUrl: e.target.value })}
                  placeholder="Falls back to desktop image if blank"
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
                <label className="inline-flex items-center justify-center px-3 h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                  <Upload className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUpload(file, 'mobile');
                    }}
                  />
                </label>
              </div>
              {uploadingField === 'mobile' && (
                <p className="text-[11px] text-blue-900 mt-1">Uploading mobile banner...</p>
              )}
            </div>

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
              {/* Desktop 16:9 Preview */}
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
                      Add a Desktop image URL to preview
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile 4:3 Preview */}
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
                      Add Mobile or Desktop image URL
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 h-10 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:bg-emerald-300"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Banner'}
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
              {/* Clean thumbnail with zero overlay text */}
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
