import React, { useEffect, useRef, useState } from 'react';
import { Cable, MessageCircle, Minus, Pencil, Plus, ShoppingBag, X } from 'lucide-react';
import {
  buildWhatsAppOrderMessage,
  formatINR,
  getEffectiveUnitPrice,
  getSafeImageUrl,
  getWhatsAppDirectUrl,
} from '../lib/catalogService';
import { BusinessSettings, BuyerDetails, CartItem } from '../types/catalog';
import { EditableQuantityInput } from './EditableQuantityInput';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  settings: BusinessSettings;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
}

const BUYER_STORAGE_KEY = 'h21_buyer_details';

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  onClose,
  items,
  settings,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}) => {
  const [buyer, setBuyer] = useState<BuyerDetails>(() => {
    try {
      const saved = localStorage.getItem(BUYER_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return { shopName: '', phone: '', cityAddress: '' };
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [itemHints, setItemHints] = useState<Record<string, string | null>>({});
  const itemInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const hintTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    try {
      localStorage.setItem(BUYER_STORAGE_KEY, JSON.stringify(buyer));
    } catch {
      // ignore
    }
  }, [buyer]);

  useEffect(() => {
    return () => {
      Object.values(hintTimersRef.current).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const setItemHint = (productId: string, msg: string | null) => {
    if (hintTimersRef.current[productId]) {
      window.clearTimeout(hintTimersRef.current[productId]);
      delete hintTimersRef.current[productId];
    }
    setItemHints((prev) => ({ ...prev, [productId]: msg }));
    if (msg) {
      hintTimersRef.current[productId] = window.setTimeout(() => {
        setItemHints((prev) => ({ ...prev, [productId]: null }));
        delete hintTimersRef.current[productId];
      }, 3200);
    }
  };

  if (!open) return null;

  const grandTotal = items.reduce(
    (sum, item) => sum + getEffectiveUnitPrice(item.product, item.quantity) * item.quantity,
    0
  );
  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0);

  const message =
    items.length > 0 ? buildWhatsAppOrderMessage(settings, items, buyer) : '';
  const whatsappUrl = message ? getWhatsAppDirectUrl(settings.whatsapp, message) : '#';
  const isFormValid =
    buyer.shopName.trim().length > 0 && buyer.phone.replace(/\D/g, '').length >= 8;

  const handleCopyOrder = async () => {
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setErrorMsg('Could not copy automatically. Please open WhatsApp directly.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Bulk order summary"
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">Bulk Order Summary</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {items.length} {items.length === 1 ? 'model' : 'models'} · {totalPieces} total units
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors"
            aria-label="Close order drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {items.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Your order list is empty</h3>
              <p className="mt-1 text-xs text-slate-500 max-w-xs leading-relaxed">
                Select cables from the catalog at or above their Minimum Order Quantity (MOQ) to build your WhatsApp order sheet.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 transition-colors"
              >
                Browse Data Cables
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700">Selected Models</h3>
                <button
                  type="button"
                  onClick={onClearCart}
                  className="px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors"
                >
                  Clear All
                </button>
              </div>

              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                {items.map(({ product, quantity }) => {
                  const safeMoq =
                    Number.isFinite(product.moq) && product.moq >= 1
                      ? Math.round(product.moq)
                      : 1;
                  const unitRate = getEffectiveUnitPrice(product, quantity);
                  const hasPrice = Number.isFinite(unitRate) && unitRate > 0;
                  const subtotal = hasPrice ? unitRate * quantity : 0;
                  const discounted = hasPrice && product.price > 0 && unitRate < product.price;
                  const step = safeMoq >= 25 ? 5 : 1;
                  const displayTitle = product.name?.trim() || '';
                  const displaySku = product.sku?.trim() || '';
                  const accessibleName = displayTitle || displaySku || 'Product Item';
                  const safeImageSrc = getSafeImageUrl(product.imageUrl);
                  return (
                    <li key={product.id} className="p-3.5 flex gap-3">
                      {safeImageSrc ? (
                        <img
                          src={safeImageSrc}
                          alt={accessibleName}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200/70"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-400 shrink-0">
                          <Cable className="w-6 h-6" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {displaySku && (
                              <p className="text-[11px] font-mono font-semibold text-slate-500">
                                {displaySku}
                              </p>
                            )}
                            <h4 className="text-sm font-bold text-slate-900 truncate">
                              {displayTitle || displaySku || 'Product Item'}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(product.id)}
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 transition-colors shrink-0"
                            aria-label={`Remove ${accessibleName}`}
                          >
                            <span>Remove</span>
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                          {hasPrice ? (
                            <span className="font-mono font-semibold text-slate-800">
                              {formatINR(unitRate)}/{product.unit.replace(/s$/, '')}
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400">
                              Rate on inquiry
                            </span>
                          )}
                          {discounted && (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              Bulk rate applied
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <div
                            className={`flex items-center border rounded-lg h-9 bg-slate-50 focus-within:ring-2 focus-within:ring-blue-900/30 focus-within:border-blue-900 transition-colors ${
                              itemHints[product.id] ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={quantity <= safeMoq}
                              onClick={() => {
                                setItemHint(product.id, null);
                                onUpdateQty(product.id, Math.max(safeMoq, quantity - step));
                              }}
                              className="w-8 h-full flex items-center justify-center text-slate-600 hover:text-slate-900 disabled:text-slate-300"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <EditableQuantityInput
                              inputRef={{
                                get current() {
                                  return itemInputRefs.current[product.id] ?? null;
                                },
                                set current(el: HTMLInputElement | null) {
                                  itemInputRefs.current[product.id] = el;
                                },
                              }}
                              value={quantity}
                              moq={safeMoq}
                              unit={product.unit}
                              onCommit={(nextQty) => onUpdateQty(product.id, nextQty)}
                              onInvalidHint={(msg) => setItemHint(product.id, msg)}
                              ariaLabel={`Quantity for ${accessibleName}`}
                              className="w-12 text-center font-mono text-xs font-bold text-slate-900 tabular-nums focus:outline-none bg-transparent"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setItemHint(product.id, null);
                                onUpdateQty(product.id, quantity + step);
                              }}
                              className="w-8 h-full flex items-center justify-center text-slate-600 hover:text-slate-900"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {hasPrice && (
                            <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                              {formatINR(subtotal)}
                            </span>
                          )}
                        </div>
                        {(safeMoq > 1 || itemHints[product.id]) && (
                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                            {safeMoq > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const input = itemInputRefs.current[product.id];
                                  input?.focus();
                                  input?.select();
                                }}
                                title="Tap to edit quantity"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/80 text-[10px] font-bold text-amber-800 hover:bg-amber-100 tabular-nums transition-colors"
                              >
                                <span>Min. {safeMoq} {product.unit}</span>
                                <Pencil className="w-2.5 h-2.5 opacity-75" />
                              </button>
                            )}
                            {itemHints[product.id] && (
                              <span className="text-[11px] font-semibold text-amber-800 tabular-nums">
                                {itemHints[product.id]}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Buyer Details Form */}
              <div className="space-y-3 pt-1">
                <h3 className="text-xs font-bold text-slate-700">Your Shop / Buyer Details</h3>

                <div>
                  <label htmlFor="buyer-shop" className="block text-xs font-medium text-slate-600 mb-1">
                    Shop / Business Name *
                  </label>
                  <input
                    id="buyer-shop"
                    type="text"
                    required
                    value={buyer.shopName}
                    onChange={(e) => {
                      setBuyer((prev) => ({ ...prev, shopName: e.target.value }));
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="e.g. Sharma Mobile Point"
                    className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label htmlFor="buyer-phone" className="block text-xs font-medium text-slate-600 mb-1">
                    Phone / WhatsApp Number *
                  </label>
                  <input
                    id="buyer-phone"
                    type="tel"
                    required
                    value={buyer.phone}
                    onChange={(e) => {
                      setBuyer((prev) => ({ ...prev, phone: e.target.value }));
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="e.g. +91 98XXXXXXXX"
                    className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label htmlFor="buyer-city" className="block text-xs font-medium text-slate-600 mb-1">
                    City / Delivery Address
                  </label>
                  <input
                    id="buyer-city"
                    type="text"
                    value={buyer.cityAddress}
                    onChange={(e) => setBuyer((prev) => ({ ...prev, cityAddress: e.target.value }))}
                    placeholder="e.g. Karol Bagh, New Delhi"
                    className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-blue-900"
                  />
                </div>

                {errorMsg && (
                  <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Sticky Footer Summary & WhatsApp Checkout */}
        {items.length > 0 && (
          <div className="p-5 pb-safe border-t border-slate-200 bg-slate-50 space-y-3 shrink-0">
            {grandTotal > 0 ? (
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-slate-700">Estimated Grand Total</span>
                <span className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                  {formatINR(grandTotal)}
                </span>
              </div>
            ) : (
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-slate-700">Pricing</span>
                <span className="text-sm font-bold text-slate-600">Quote on WhatsApp</span>
              </div>
            )}
            {settings.gstNote && (
              <p className="text-[11px] text-slate-500 leading-snug">{settings.gstNote}</p>
            )}
            <div className="flex gap-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  (document.activeElement as HTMLElement | null)?.blur?.();
                  if (!isFormValid) {
                    e.preventDefault();
                    setErrorMsg(
                      !buyer.shopName.trim()
                        ? 'Please enter your Shop or Business Name.'
                        : 'Please enter a valid contact phone number.'
                    );
                  }
                }}
                className="flex-1 h-12 px-4 rounded-xl bg-emerald-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:scale-[0.99] transition-all shadow-sm"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>Send Order on WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  (document.activeElement as HTMLElement | null)?.blur?.();
                  void handleCopyOrder();
                }}
                className="h-12 px-3.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                title="Copy formatted order summary"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
