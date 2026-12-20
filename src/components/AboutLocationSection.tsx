import React from 'react';
import {
  Clock,
  ExternalLink,
  Factory,
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  Phone,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import { getDirectionsUrl, getTelUrl, getWhatsAppDirectUrl } from '../lib/catalogService';
import { BusinessSettings } from '../types/catalog';

interface AboutLocationSectionProps {
  settings: BusinessSettings;
}

export const AboutLocationSection: React.FC<AboutLocationSectionProps> = ({ settings }) => {
  const directionsUrl = getDirectionsUrl(settings);
  const hasGps =
    typeof settings.latitude === 'number' &&
    typeof settings.longitude === 'number' &&
    Number.isFinite(settings.latitude) &&
    Number.isFinite(settings.longitude);

  return (
    <section id="about" className="py-12 sm:py-16 border-t border-slate-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* About Us & Trust */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-xs font-bold text-blue-900 tracking-wide">
                Direct Factory Wholesale
              </p>
              <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                About {settings.businessName}
              </h2>
              {settings.description && (
                <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  {settings.description}
                </p>
              )}
            </div>

            {settings.ownerName && (
              <div className="inline-flex items-center gap-2.5 text-sm text-slate-700 pt-1">
                <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                  <User className="w-4 h-4" />
                </span>
                <div>
                  <span className="block text-[11px] text-slate-500 leading-tight">Contact Person / Owner</span>
                  <span className="font-bold text-slate-900">{settings.ownerName}</span>
                </div>
              </div>
            )}

            {/* Trust Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
              <div className="flex items-start gap-3">
                <Factory className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Factory Pricing</h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                    No distributor markups. Direct bulk rates from the production line.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">QC Tested Batches</h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                    Current output, data sync, and connector fit tested before packing.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Truck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">All-India Dispatch</h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                    Fast courier and transport booking for bulk cartons and box orders.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Live Factory Location Card */}
          <div
            id="location"
            className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Factory & Dispatch Desk</h3>
                  <p className="text-xs text-slate-500">{settings.domain || 'h21.in'}</p>
                </div>
              </div>
              <PackageCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            </div>

            <div className="space-y-3 text-sm">
              {settings.address && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  <p className="text-slate-700 leading-relaxed">{settings.address}</p>
                </div>
              )}

              {settings.workingHours && (
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <p className="text-slate-700">{settings.workingHours}</p>
                </div>
              )}

              {hasGps && (
                <div className="flex items-center gap-2 pt-1 text-xs font-mono text-slate-500 tabular-nums">
                  <Navigation className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                  <span>
                    GPS Locked: {settings.latitude?.toFixed(5)}, {settings.longitude?.toFixed(5)}
                  </span>
                </div>
              )}
            </div>

            {/* Primary Directions Button */}
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-12 px-4 rounded-xl bg-blue-900 text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-blue-800 transition-colors"
            >
              <Navigation className="w-4 h-4 shrink-0" />
              <span>Get Directions (Google Maps)</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
            </a>

            {/* Secondary Call / WhatsApp Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={getTelUrl(settings.phone)}
                className="h-11 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Call Factory</span>
              </a>
              <a
                href={getWhatsAppDirectUrl(
                  settings.whatsapp,
                  `Hello ${settings.businessName}, I would like to inquire about wholesale data cable rates.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-700 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp Us</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
