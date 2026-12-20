import React, { useRef, useState } from 'react';
import { Cable, Minus, Pencil, Plus, ShoppingBag, X } from 'lucide-react';
import { formatINR, getEffectiveUnitPrice, getSafeImageUrl } from '../lib/catalogService';
import { Product } from '../types/catalog';
import { EditableQuantityInput } from './EditableQuantityInput';

interface ProductZoomModalProps {
  product: Product | null;
  categoryName?: string;
  onClose: () => void;
  onAddToOrder: (product: Product, qty: number) => void;
}

export const ProductZoomModal: React.FC<ProductZoomModalProps> = ({
  product,
  categoryName,
  onClose,
  onAddToOrder,
}) => {
  const safeMoq =
    product && Number.isFinite(product.moq) && product.moq >= 1
      ? Math.round(product.moq)
      : 1;
  const [qty, setQty] = useState<number>(safeMoq);
  const [qtyHint, setQtyHint] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (product) {
      const nextMoq =
        Number.isFinite(product.moq) && product.moq >= 1 ? Math.round(product.moq) : 1;
      setQty(nextMoq);
      setQtyHint(null);
      setImgError(false);
    }
  }, [product]);

  if (!product) return null;

  const effectivePrice = getEffectiveUnitPrice(product, qty);
  const hasPrice = Number.isFinite(effectivePrice) && effectivePrice > 0;
  const subtotal = hasPrice ? effectivePrice * qty : 0;
  const isOut = product.stockStatus === 'out_of_stock';
  const step = safeMoq >= 25 ? 5 : 1;
  const displayTitle = product.name?.trim() || '';
  const displaySku = product.sku?.trim() || '';
  const accessibleName = displayTitle || displaySku || 'Product';
  const safeImageSrc = getSafeImageUrl(product.imageUrl);
  const specItems = (product.specs || []).map((s) => s.trim()).filter(Boolean);
  const hasMetaSpecs = Boolean(product.length?.trim() || product.warranty?.trim() || specItems.length > 0);
  const validTiers = (product.bulkTiers || []).filter((t) => t.price > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={accessibleName}
    >
      <div
        className="w-full max-w-4xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col lg:grid lg:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Zoomed Studio Image */}
        <div className="relative bg-slate-100 aspect-[4/3] lg:aspect-auto lg:h-full flex items-center justify-center">
          {!imgError && safeImageSrc ? (
            <img
              src={safeImageSrc}
              alt={accessibleName}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-slate-400 p-8">
              <Cable className="w-16 h-16 mb-2" />
              {displaySku && <span className="font-mono text-sm">{displaySku}</span>}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 text-slate-800 shadow-sm flex items-center justify-center hover:bg-white transition-colors lg:hidden"
            aria-label="Close product view"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Right: Specifications & Purchase Module */}
        <div className="flex flex-col p-5 sm:p-7 overflow-y-auto">
          <div className="flex items-start justify-between gap-4">
            <div className="text-xs text-slate-500 flex items-center gap-2 min-w-0">
              {displaySku && (
                <span className="font-mono font-semibold text-slate-700">{displaySku}</span>
              )}
              {displaySku && categoryName && <span aria-hidden="true">·</span>}
              {categoryName && <span>{categoryName}</span>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="hidden lg:flex w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 items-center justify-center shrink-0"
              aria-label="Close product view"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {displayTitle && (
            <h2 className="mt-2 text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
              {displayTitle}
            </h2>
          )}

          {product.description?.trim() && (
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">{product.description}</p>
          )}

          {/* Price & MOQ */}
          {(hasPrice || safeMoq > 1) && (
            <div className="mt-5 flex items-baseline justify-between gap-3 py-3 border-y border-slate-100">
              {hasPrice ? (
                <div>
                  <span className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
                    {formatINR(effectivePrice)}
                  </span>
                  <span className="ml-1.5 text-sm text-slate-500">
                    per {product.unit.replace(/s$/, '')}
                  </span>
                </div>
              ) : (
                <span className="text-sm font-semibold text-slate-500">Rate on inquiry</span>
              )}
              {safeMoq > 1 && (
                <button
                  type="button"
                  disabled={isOut}
                  onClick={() => {
                    qtyInputRef.current?.focus();
                    qtyInputRef.current?.select();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 disabled:opacity-60 text-xs font-bold whitespace-nowrap tabular-nums transition-colors"
                >
                  <span>Min. Order: {safeMoq} {product.unit}</span>
                  {!isOut && <Pencil className="w-3 h-3 opacity-75" />}
                </button>
              )}
            </div>
          )}

          {/* Specs grid */}
          {hasMetaSpecs && (
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              {product.length?.trim() && (
                <div>
                  <dt className="text-slate-500">Cable Length</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">{product.length}</dd>
                </div>
              )}
              {product.warranty?.trim() && (
                <div>
                  <dt className="text-slate-500">Factory Warranty</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">{product.warranty}</dd>
                </div>
              )}
              {specItems.length > 0 && (
                <div className="col-span-2">
                  <dt className="text-slate-500">Key Features</dt>
                  <dd className="font-medium text-slate-800 mt-0.5">{specItems.join(' · ')}</dd>
                </div>
              )}
            </dl>
          )}

          {/* Bulk Tier Pricing Table */}
          {validTiers.length > 0 && product.price > 0 && (
            <div className="mt-5">
              <h3 className="text-xs font-bold text-slate-700 mb-2">Bulk Tier Wholesale Rates</h3>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2">Quantity Slab</th>
                      <th className="text-right font-semibold px-3 py-2">Unit Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className={qty < validTiers[0].minQty ? 'bg-blue-50/60 font-semibold' : ''}>
                      <td className="px-3 py-2 tabular-nums">
                        {safeMoq} – {Math.max(safeMoq, validTiers[0].minQty - 1)} {product.unit}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatINR(product.price)}
                      </td>
                    </tr>
                    {validTiers.map((tier, idx) => {
                      const nextTier = validTiers[idx + 1];
                      const isActive =
                        qty >= tier.minQty && (!nextTier || qty < nextTier.minQty);
                      return (
                        <tr
                          key={`${tier.minQty}-${idx}`}
                          className={isActive ? 'bg-emerald-50 font-semibold text-emerald-900' : ''}
                        >
                          <td className="px-3 py-2 tabular-nums">
                            {nextTier
                              ? `${tier.minQty} – ${nextTier.minQty - 1} ${product.unit}`
                              : `${tier.minQty}+ ${product.unit}`}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {formatINR(tier.price)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Add to Order Action */}
          <div className="mt-6 pt-4 border-t border-slate-100 space-y-3">
            {hasPrice && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Estimated Subtotal</span>
                <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>
            )}
            <div className="flex items-center gap-3">
              <div
                className={`flex items-center border rounded-lg h-12 bg-white focus-within:ring-2 focus-within:ring-blue-900/30 focus-within:border-blue-900 transition-colors ${
                  qtyHint ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
                }`}
              >
                <button
                  type="button"
                  disabled={isOut || qty <= safeMoq}
                  onClick={() => {
                    setQtyHint(null);
                    setQty((prev) => Math.max(safeMoq, prev - step));
                  }}
                  className="w-10 h-full flex items-center justify-center text-slate-600 hover:text-slate-900 disabled:text-slate-300"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <EditableQuantityInput
                  inputRef={qtyInputRef}
                  value={qty}
                  moq={safeMoq}
                  unit={product.unit}
                  disabled={isOut}
                  onCommit={(nextQty) => setQty(nextQty)}
                  onInvalidHint={setQtyHint}
                  ariaLabel={`Order quantity for ${accessibleName}`}
                  className="w-14 text-center font-mono font-bold text-slate-900 tabular-nums focus:outline-none bg-transparent"
                />
                <button
                  type="button"
                  disabled={isOut}
                  onClick={() => {
                    setQtyHint(null);
                    setQty((prev) => prev + step);
                  }}
                  className="w-10 h-full flex items-center justify-center text-slate-600 hover:text-slate-900 disabled:text-slate-300"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                disabled={isOut}
                onClick={() => {
                  (document.activeElement as HTMLElement | null)?.blur?.();
                  onAddToOrder(product, Math.max(safeMoq, qty));
                  onClose();
                }}
                className="flex-1 h-12 px-5 rounded-lg bg-slate-900 text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{isOut ? 'Out of Stock' : 'Add to Bulk Order'}</span>
              </button>
            </div>
            {qtyHint && (
              <p className="text-[11px] font-semibold text-amber-800 tabular-nums">{qtyHint}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
