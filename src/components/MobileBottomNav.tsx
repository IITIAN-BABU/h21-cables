import React from 'react';
import { Factory, Grid2x2, Home, MessageCircle, Phone, ShoppingBag, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { getTelUrl, getWhatsAppDirectUrl } from '../lib/catalogService';
import { BusinessSettings } from '../types/catalog';

interface MobileBottomNavProps {
  settings: BusinessSettings;
  cartCount: number;
  activeTab: 'catalog' | 'categories' | 'factory';
  onGoHome: () => void;
  onFocusCategories: () => void;
  onOpenCart: () => void;
  onGoFactory: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  settings,
  cartCount,
  activeTab,
  onGoHome,
  onFocusCategories,
  onOpenCart,
  onGoFactory,
}) => {
  const isOnline = useOnlineStatus();

  return (
    <>
      {/* Offline banner */}
      {!isOnline && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold shadow-lg flex items-center gap-2 whitespace-nowrap">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline Mode — Showing cached catalog</span>
        </div>
      )}

      {/* Floating Call & WhatsApp quick buttons */}
      <div className="fixed right-3 sm:right-6 bottom-20 md:bottom-6 z-30 flex flex-col gap-2.5">
        <a
          href={getTelUrl(settings.phone)}
          className="md:hidden w-11 h-11 rounded-full bg-slate-900 text-white shadow-lg flex items-center justify-center hover:bg-blue-900 active:scale-95 transition-all"
          aria-label="Call factory now"
          title="Call Now"
        >
          <Phone className="w-5 h-5" />
        </a>
        <a
          href={getWhatsAppDirectUrl(
            settings.whatsapp,
            `Hello ${settings.businessName}, I am interested in wholesale mobile data cables.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="w-12 h-12 md:w-14 md:h-14 rounded-full bg-emerald-600 text-white shadow-lg flex items-center justify-center hover:bg-emerald-700 active:scale-95 transition-all"
          aria-label="Chat on WhatsApp"
          title="WhatsApp Order Inquiry"
        >
          <MessageCircle className="w-6 h-6" />
        </a>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-4 h-15">
          <button
            type="button"
            onClick={onGoHome}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              activeTab === 'catalog' ? 'text-blue-900' : 'text-slate-500'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Catalog</span>
          </button>

          <button
            type="button"
            onClick={onFocusCategories}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              activeTab === 'categories' ? 'text-blue-900' : 'text-slate-500'
            }`}
          >
            <Grid2x2 className="w-5 h-5" />
            <span>Categories</span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-600 hover:text-blue-900 transition-colors"
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </div>
            <span>Order</span>
          </button>

          <button
            type="button"
            onClick={onGoFactory}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              activeTab === 'factory' ? 'text-blue-900' : 'text-slate-500'
            }`}
          >
            <Factory className="w-5 h-5" />
            <span>Factory</span>
          </button>
        </div>
      </nav>
    </>
  );
};
