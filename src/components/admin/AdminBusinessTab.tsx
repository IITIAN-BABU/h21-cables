import React, { useEffect, useState } from 'react';
import { Crosshair, ExternalLink, MapPin, Save } from 'lucide-react';
import {
  getDirectionsUrl,
  getSafeHttpUrl,
  saveBusinessSettings,
} from '../../lib/catalogService';
import { BusinessSettings, LIMITS } from '../../types/catalog';

interface AdminBusinessTabProps {
  settings: BusinessSettings;
  isCloudReady: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminBusinessTab: React.FC<AdminBusinessTabProps> = ({
  settings,
  isCloudReady,
  onNotify,
}) => {
  const [form, setForm] = useState<BusinessSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleLockLiveLocation = () => {
    if (!navigator.geolocation) {
      onNotify('Geolocation is not supported by this browser.', 'error');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        setGpsAccuracy(Math.round(position.coords.accuracy));

        const updated: BusinessSettings = {
          ...form,
          latitude: lat,
          longitude: lng,
        };
        setForm(updated);

        if (isCloudReady) {
          try {
            await saveBusinessSettings(updated);
            onNotify(`Live GPS location locked and saved (${lat}, ${lng}).`);
          } catch {
            onNotify('GPS captured locally, click Save Settings to persist to Firestore.', 'error');
          }
        } else {
          onNotify(`GPS captured (${lat}, ${lng}). Initialize cloud catalog to save.`);
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Please allow GPS access in your browser.'
            : 'Unable to fetch GPS location. Try again outdoors or paste a Google Maps link.';
        onNotify(msg, 'error');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.businessName.trim() || !form.phone.trim() || !form.whatsapp.trim()) {
      onNotify('Business Name, Phone, and WhatsApp numbers are required.', 'error');
      return;
    }
    const rawMapsLink = (form.mapsLink || '').trim();
    if (rawMapsLink && !getSafeHttpUrl(rawMapsLink)) {
      onNotify('Google Maps link must start with https:// or http://.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveBusinessSettings(form);
      onNotify('Business profile & contact settings saved.');
    } catch {
      onNotify('Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-8">
      {/* Live GPS Location Locker Card */}
      <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-900 text-white flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Factory Live Location Locker (GPS)</h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Stand at your factory or shop entrance and click once to capture exact GPS coordinates for the buyer &ldquo;Get Directions&rdquo; button.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={locating}
            onClick={handleLockLiveLocation}
            className="inline-flex items-center justify-center gap-2 px-4 h-11 rounded-lg bg-blue-900 text-white text-xs font-bold hover:bg-blue-800 disabled:bg-blue-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Crosshair className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
            <span>{locating ? 'Capturing GPS...' : 'Lock Current Live Location (GPS)'}</span>
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t border-blue-200/70">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Latitude</label>
            <input
              type="number"
              step="0.000001"
              min={-90}
              max={90}
              value={form.latitude ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  latitude: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Longitude</label>
            <input
              type="number"
              step="0.000001"
              min={-180}
              max={180}
              value={form.longitude ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  longitude: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900 tabular-nums"
            />
          </div>
          <div className="flex flex-col justify-end">
            <a
              href={getDirectionsUrl(form)}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-3 rounded-lg border border-blue-300 bg-white text-blue-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-blue-50 transition-colors"
            >
              <span>Test Google Maps Pin</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
        {gpsAccuracy !== null && (
          <p className="text-[11px] font-medium text-emerald-800">
            Last GPS lock accuracy: ±{gpsAccuracy} meters.
          </p>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Backup Google Maps Link (optional)
          </label>
          <input
            type="url"
            maxLength={LIMITS.MAPS_LINK_MAX}
            value={form.mapsLink || ''}
            onChange={(e) => setForm({ ...form, mapsLink: e.target.value })}
            placeholder="https://maps.app.goo.gl/..."
            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Business Identity & Contact */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name *</label>
          <input
            type="text"
            required
            maxLength={LIMITS.BUSINESS_NAME_MAX}
            value={form.businessName}
            onChange={(e) => setForm({ ...form, businessName: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Short Name *</label>
          <input
            type="text"
            required
            maxLength={LIMITS.SHORT_NAME_MAX}
            value={form.shortName}
            onChange={(e) => setForm({ ...form, shortName: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline</label>
          <input
            type="text"
            maxLength={LIMITS.TAGLINE_MAX}
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Owner / Contact Person Name</label>
          <input
            type="text"
            maxLength={LIMITS.OWNER_NAME_MAX}
            value={form.ownerName || ''}
            onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Domain</label>
          <input
            type="text"
            maxLength={LIMITS.DOMAIN_MAX}
            value={form.domain || ''}
            onChange={(e) => setForm({ ...form, domain: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Call Phone Number *
          </label>
          <input
            type="tel"
            required
            maxLength={LIMITS.PHONE_MAX}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="+91 98765 43210"
            className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            WhatsApp Order Number (with country code) *
          </label>
          <input
            type="tel"
            required
            maxLength={LIMITS.PHONE_MAX}
            value={form.whatsapp}
            onChange={(e) => setForm({ ...form, whatsapp: e.target.value.replace(/[^\d+]/g, '') })}
            placeholder="919876543210"
            className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Full Factory / Business Address</label>
          <textarea
            rows={2}
            maxLength={LIMITS.ADDRESS_MAX}
            value={form.address || ''}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full p-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Working Hours</label>
          <input
            type="text"
            maxLength={LIMITS.HOURS_MAX}
            value={form.workingHours || ''}
            onChange={(e) => setForm({ ...form, workingHours: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">GST / Pricing Note</label>
          <input
            type="text"
            maxLength={LIMITS.GST_NOTE_MAX}
            value={form.gstNote || ''}
            onChange={(e) => setForm({ ...form, gstNote: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">About Us Description</label>
          <textarea
            rows={3}
            maxLength={LIMITS.BUSINESS_DESC_MAX}
            value={form.description || ''}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full p-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-slate-200">
        <button
          type="submit"
          disabled={!isCloudReady || saving}
          className="inline-flex items-center gap-2 px-6 h-11 rounded-lg bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:bg-emerald-300 transition-colors"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving Settings...' : 'Save Business Settings'}</span>
        </button>
      </div>
    </form>
  );
};
