import React, { useState } from 'react';
import { Download, Phone, Share, ShieldCheck, ShoppingBag, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getTelUrl } from '../lib/catalogService';
import { BusinessSettings } from '../types/catalog';

interface HeaderProps {
  settings: BusinessSettings;
  cartCount: number;
  onOpenCart: () => void;
  onOpenAdmin: () => void;
  isAdminView: boolean;
  onBackToCatalog: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  cartCount,
  onOpenCart,
  onOpenAdmin,
  isAdminView,
  onBackToCatalog,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const hasSelectedItems = !isAdminView && cartCount > 0;

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand lockup */}
          <button
            type="button"
            onClick={() => {
              onBackToCatalog();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 shrink focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-900 rounded-lg"
            aria-label={settings.businessName}
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-900 flex items-center justify-center shrink-0">
              <span className="font-mono font-bold text-xs sm:text-sm tracking-tight text-white">
                H<span className="text-emerald-400">21</span>
              </span>
            </div>
            <div className="leading-tight min-w-0">
              <span className="block text-xs min-[390px]:text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap truncate">
                <span className="sm:hidden">{settings.shortName}</span>
                <span className="hidden sm:inline">{settings.businessName}</span>
              </span>
              <span className="hidden lg:block text-[11px] font-medium text-slate-500 whitespace-nowrap truncate max-w-[260px]">
                {settings.tagline}
              </span>
            </div>
          </button>

          {/* Zone 2: Clean single-line navigation links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 shrink-0">
            <button
              type="button"
              onClick={() => {
                onBackToCatalog();
                setTimeout(() => {
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                !isAdminView ? 'text-slate-900 font-semibold' : ''
              }`}
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => {
                onBackToCatalog();
                setTimeout(() => {
                  document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              About Factory
            </button>
            <button
              type="button"
              onClick={() => {
                onBackToCatalog();
                setTimeout(() => {
                  document.getElementById('location')?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              Location
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors hover:text-blue-900 ${
                isAdminView ? 'text-blue-900 font-semibold' : ''
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Admin
            </button>
          </nav>

          {/* Zone 3: Actions (Call + conditional high-contrast ORDER NOW) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isInstalled && (isInstallable || isIOS) && (
              <button
                type="button"
                onClick={() => {
                  if (isInstallable) {
                    void install();
                  } else {
                    setShowIOSGuide(true);
                  }
                }}
                className={`${
                  hasSelectedItems ? 'hidden sm:inline-flex' : 'inline-flex'
                } items-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-h-[38px] sm:min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 text-slate-800 text-xs font-semibold hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0`}
                title="Install H21 Cables App"
              >
                <Download className="w-4 h-4 text-blue-900 shrink-0" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            <a
              href={getTelUrl(settings.phone)}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                hasSelectedItems
                  ? 'px-2.5 sm:px-3.5 border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                  : 'px-3 sm:px-4 bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
              aria-label={`Call ${settings.phone}`}
            >
              <Phone
                className={`w-4 h-4 shrink-0 ${hasSelectedItems ? 'text-emerald-700' : 'text-white'}`}
              />
              <span className={hasSelectedItems ? 'hidden sm:inline' : 'inline'}>
                <span className="sm:hidden">Call</span>
                <span className="hidden sm:inline">Call Now</span>
              </span>
            </a>

            {hasSelectedItems && (
              <button
                type="button"
                onClick={onOpenCart}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 min-h-[38px] sm:min-h-[40px] rounded-lg bg-emerald-600 text-white text-[11px] sm:text-xs font-extrabold tracking-wide hover:bg-emerald-700 active:scale-[0.98] transition-all shadow-sm whitespace-nowrap shrink-0 tabular-nums"
                aria-label={`Order now, ${cartCount} selected`}
              >
                <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>ORDER NOW ({cartCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAdmin}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              aria-label="Admin Panel"
              title="Admin Panel"
            >
              <ShieldCheck className={`w-4 h-4 ${isAdminView ? 'text-blue-900' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* iOS Install Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Install {settings.shortName}</h3>
                <p className="mt-1 text-xs text-slate-500">Add this catalog to your iPhone or iPad home screen.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-900 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Tap the <Share className="inline w-4 h-4 mx-0.5 text-blue-900" /> <strong>Share</strong> button in Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-900 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Scroll down and select <strong>Add to Home Screen</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
