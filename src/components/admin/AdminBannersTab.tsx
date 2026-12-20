import React, { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import {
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

  const sorted = [...banners].sort((a, b) => a.order - b.order);

  const startNew = () => {
    if (sorted.length >= LIMITS.BANNER_COUNT_MAX) {
      onNotify(`Maximum ${LIMITS.BANNER_COUNT_MAX} banners allowed.`, 'error');
      return;
    }
    setEditing({
      id: '',
      title: '',
      subtitle: '',
      ctaText: 'Browse Catalog',
      ctaTarget: '#catalog',
      desktopImage: '',
      mobileImage: '',
      order: sorted.length + 1,
      active: true,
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
              desktopImage: target === 'desktop' ? url : prev.desktopImage,
              mobileImage: target === 'mobile' ? url : prev.mobileImage,
            }
          : null
      );
      onNotify('Banner image uploaded.');
    } catch {
      onNotify('Upload failed. Ensure Firebase Storage is enabled, or paste an image URL.', 'error');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.title.trim() || !editing.desktopImage.trim()) {
      onNotify('Title and Desktop Image are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const id = editing.id || sanitizeId('banner', editing.title);
      await saveBanner({ ...editing, id });
      onNotify(editing.id ? 'Banner updated.' : 'Banner added.');
      setEditing(null);
    } catch {
      onNotify('Failed to save banner.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleAutoSlide = async () => {
    setSaving(true);
    try {
      await saveBusinessSettings({
        ...settings,
        autoSlideBanners: !settings.autoSlideBanners,
      });
      onNotify(settings.autoSlideBanners ? 'Auto-slide paused.' : 'Auto-slide enabled.');
    } catch {
      onNotify('Failed to update auto-slide setting.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (banner: Banner) => {
    setSaving(true);
    try {
      await saveBanner({ ...banner, active: !banner.active });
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
      onNotify('Banner deleted.');
    } catch {
      onNotify('Failed to delete banner.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Hero Promotional Banners</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Manage up to {LIMITS.BANNER_COUNT_MAX} swipeable slides ({sorted.length}/{LIMITS.BANNER_COUNT_MAX} used).
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={!isCloudReady || saving}
              checked={settings.autoSlideBanners}
              onChange={toggleAutoSlide}
              className="w-4 h-4 accent-blue-900 rounded"
            />
            Auto-slide
          </label>
          <button
            type="button"
            onClick={startNew}
            disabled={!isCloudReady || sorted.length >= LIMITS.BANNER_COUNT_MAX}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 disabled:bg-slate-300 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Banner
          </button>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="bg-slate-50 border border-slate-300 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {editing.id ? 'Edit Banner' : 'New Promotional Banner'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Headline *
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.BANNER_TITLE_MAX}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="e.g. Direct Factory Wholesale Data Cables"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Subtitle
              </label>
              <textarea
                rows={2}
                maxLength={LIMITS.BANNER_SUBTITLE_MAX}
                value={editing.subtitle || ''}
                onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                placeholder="Short offer message for bulk buyers"
                className="w-full p-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Desktop Image URL *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  maxLength={LIMITS.PRODUCT_IMAGE_MAX}
                  value={editing.desktopImage}
                  onChange={(e) => setEditing({ ...editing, desktopImage: e.target.value })}
                  placeholder="https://... or upload"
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
                Mobile Image URL (optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={LIMITS.PRODUCT_IMAGE_MAX}
                  value={editing.mobileImage || ''}
                  onChange={(e) => setEditing({ ...editing, mobileImage: e.target.value })}
                  placeholder="Same as desktop if blank"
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Button Label
              </label>
              <input
                type="text"
                maxLength={LIMITS.BANNER_CTA_TEXT_MAX}
                value={editing.ctaText || ''}
                onChange={(e) => setEditing({ ...editing, ctaText: e.target.value })}
                placeholder="Browse Catalog"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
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
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900"
                />
              </div>
              <label className="flex items-center gap-2 pt-6 cursor-pointer select-none">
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

      <div className="grid sm:grid-cols-2 gap-4">
        {sorted.map((banner) => (
          <div
            key={banner.id}
            className="border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col"
          >
            <div className="relative aspect-[16/9] bg-slate-900">
              <img
                src={banner.desktopImage}
                alt={banner.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent p-4 flex flex-col justify-end">
                <p className="text-sm font-bold text-white line-clamp-1">{banner.title}</p>
                {banner.subtitle && (
                  <p className="text-xs text-slate-200 line-clamp-1 mt-0.5">{banner.subtitle}</p>
                )}
              </div>
            </div>
            <div className="p-3 flex items-center justify-between gap-2 bg-slate-50 border-t border-slate-100">
              <span className={`text-xs font-semibold ${banner.active ? 'text-emerald-700' : 'text-amber-700'}`}>
                Slide #{banner.order} · {banner.active ? 'Active' : 'Hidden'}
              </span>
              <div className="flex items-center gap-1.5">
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
                  onClick={() => setEditing(banner)}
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
        ))}
      </div>
    </div>
  );
};
