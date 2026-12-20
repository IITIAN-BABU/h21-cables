import React, { useRef, useState } from 'react';
import { Cable, Minus, Pencil, Plus, ShoppingBag, X } from 'lucide-react';
import { formatINR, getEffectiveUnitPrice } from '../lib/catalogService';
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
  const [qty, setQty] = useState<number>(product?.moq ?? 1);
  const [qtyHint, setQtyHint] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (product) {
      setQty(product.moq);
      setQtyHint(null);
      setImgError(false);
    }
  }, [product]);

  if (!product) return null;

  const effectivePrice = getEffectiveUnitPrice(product, qty);
  const subtotal = effectivePrice * qty;
  const isOut = product.stockStatus === 'out_of_stock';
  const step = product.moq >= 25 ? 5 : 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div
        className="w-full max-w-4xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col lg:grid lg:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Zoomed Studio Image */}
        <div className="relative bg-slate-100 aspect-[4/3] lg:aspect-auto lg:h-full flex items-center justify-center">
          {!imgError && product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-slate-400 p-8">
              <Cable className="w-16 h-16 mb-2" />
              <span className="font-mono text-sm">{product.sku}</span>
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
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <span className="font-mono font-semibold text-slate-700">{product.sku}</span>
              {categoryName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{categoryName}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="hidden lg:flex w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 items-center justify-center"
              aria-label="Close product view"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <h2 className="mt-2 text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
            {product.name}
          </h2>

          {product.description && (
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">{product.description}</p>
          )}

          {/* Price & MOQ */}
          <div className="mt-5 flex items-baseline justify-between gap-3 py-3 border-y border-slate-100">
            <div>
              <span className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
                {formatINR(effectivePrice)}
              </span>
              <span className="ml-1.5 text-sm text-slate-500">per {product.unit.replace(/s$/, '')}</span>
            </div>
            <button
              type="button"
              disabled={isOut}
              onClick={() => {
                qtyInputRef.current?.focus();
                qtyInputRef.current?.select();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 disabled:opacity-60 text-xs font-bold whitespace-nowrap tabular-nums transition-colors"
            >
              <span>Min. Order: {product.moq} {product.unit}</span>
              {!isOut && <Pencil className="w-3 h-3 opacity-75" />}
            </button>
          </div>

          {/* Specs grid */}
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            {product.length && (
              <div>
                <dt className="text-slate-500">Cable Length</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{product.length}</dd>
              </div>
            )}
            {product.warranty && (
              <div>
                <dt className="text-slate-500">Factory Warranty</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{product.warranty}</dd>
              </div>
            )}
            <div className="col-span-2">
              <dt className="text-slate-500">Key Features</dt>
              <dd className="font-medium text-slate-800 mt-0.5">{product.specs.join(' · ')}</dd>
            </div>
          </dl>

          {/* Bulk Tier Pricing Table */}
          {product.bulkTiers && product.bulkTiers.length > 0 && (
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
                    <tr className={qty < product.bulkTiers[0].minQty ? 'bg-blue-50/60 font-semibold' : ''}>
                      <td className="px-3 py-2 tabular-nums">
                        {product.moq} – {product.bulkTiers[0].minQty - 1} {product.unit}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatINR(product.price)}
                      </td>
                    </tr>
                    {product.bulkTiers.map((tier, idx) => {
                      const nextTier = product.bulkTiers[idx + 1];
                      const isActive =
                        qty >= tier.minQty && (!nextTier || qty < nextTier.minQty);
                      return (
                        <tr
                          key={tier.minQty}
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
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Estimated Subtotal</span>
              <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                {formatINR(subtotal)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div
                className={`flex items-center border rounded-lg h-12 bg-white focus-within:ring-2 focus-within:ring-blue-900/30 focus-within:border-blue-900 transition-colors ${
                  qtyHint ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
                }`}
              >
                <button
                  type="button"
                  disabled={isOut || qty <= product.moq}
                  onClick={() => {
                    setQtyHint(null);
                    setQty((prev) => Math.max(product.moq, prev - step));
                  }}
                  className="w-10 h-full flex items-center justify-center text-slate-600 hover:text-slate-900 disabled:text-slate-300"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <EditableQuantityInput
                  inputRef={qtyInputRef}
                  value={qty}
                  moq={product.moq}
                  unit={product.unit}
                  disabled={isOut}
                  onCommit={(nextQty) => setQty(nextQty)}
                  onInvalidHint={setQtyHint}
                  ariaLabel={`Order quantity for ${product.name}`}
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
                  onAddToOrder(product, Math.max(product.moq, qty));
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
