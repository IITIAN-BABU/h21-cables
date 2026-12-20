import React, { useEffect, useRef, useState } from 'react';
import { Cable, Check, Minus, Pencil, Plus, ShoppingBag, ZoomIn } from 'lucide-react';
import { formatINR, getEffectiveUnitPrice, getSafeImageUrl } from '../lib/catalogService';
import { Product } from '../types/catalog';
import { EditableQuantityInput } from './EditableQuantityInput';

interface ProductCardProps {
  product: Product;
  categoryName?: string;
  cartQuantity?: number;
  onAddToOrder: (product: Product, qty: number) => void;
  onRemoveFromOrder: (productId: string) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onZoom: (product: Product) => void;
}

const STOCK_CONFIG = {
  in_stock: { label: 'In Stock', className: 'text-emerald-700' },
  low_stock: { label: 'Low Stock', className: 'text-amber-700' },
  out_of_stock: { label: 'Out of Stock', className: 'text-rose-700' },
} as const;

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  categoryName,
  cartQuantity = 0,
  onAddToOrder,
  onRemoveFromOrder,
  onUpdateCartQty,
  onZoom,
}) => {
  const safeMoq = Number.isFinite(product.moq) && product.moq >= 1 ? Math.round(product.moq) : 1;
  const [imgError, setImgError] = useState(false);
  const [draftQty, setDraftQty] = useState<number>(safeMoq);
  const [qtyHint, setQtyHint] = useState<string | null>(null);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDraftQty((prev) => (prev < safeMoq ? safeMoq : prev));
  }, [safeMoq]);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const showHint = (message: string | null) => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setQtyHint(message);
    if (message) {
      hintTimerRef.current = window.setTimeout(() => {
        setQtyHint(null);
        hintTimerRef.current = null;
      }, 3200);
    }
  };

  const isSelected = cartQuantity > 0;
  const activeQty = isSelected ? cartQuantity : Math.max(safeMoq, draftQty);
  const effectivePrice = getEffectiveUnitPrice(product, activeQty);
  const hasPrice = Number.isFinite(effectivePrice) && effectivePrice > 0;
  const hasDiscount = hasPrice && product.price > 0 && effectivePrice < product.price;
  const stock = STOCK_CONFIG[product.stockStatus] || STOCK_CONFIG.in_stock;
  const isOutOfStock = product.stockStatus === 'out_of_stock';
  const step = safeMoq >= 25 ? 5 : 1;
  const displayTitle = product.name?.trim() || '';
  const displaySku = product.sku?.trim() || '';
  const accessibleName = displayTitle || displaySku || 'Product';
  const safeImageSrc = getSafeImageUrl(product.imageUrl);
  const specItems = (product.specs || []).map((s) => s.trim()).filter(Boolean);
  const metaLine = [categoryName?.trim() || '', ...specItems].filter(Boolean).join(' · ');

  const commitQuantity = (nextQty: number) => {
    const safe = Math.max(safeMoq, nextQty);
    if (isSelected) {
      onUpdateCartQty(product.id, safe);
    } else {
      setDraftQty(safe);
    }
  };

  const decrease = () => {
    showHint(null);
    commitQuantity(activeQty - step);
  };

  const increase = () => {
    showHint(null);
    commitQuantity(activeQty + step);
  };

  const focusQtyEditor = () => {
    if (isOutOfStock) return;
    qtyInputRef.current?.focus();
    qtyInputRef.current?.select();
  };

  const handleToggleSelect = () => {
    if (isOutOfStock) return;
    showHint(null);
    if (isSelected) {
      setDraftQty(Math.max(safeMoq, cartQuantity));
      onRemoveFromOrder(product.id);
    } else {
      onAddToOrder(product, Math.max(safeMoq, activeQty));
    }
  };

  return (
    <article
      className={`group flex flex-col rounded-xl border overflow-hidden transition-all duration-150 ${
        isSelected
          ? 'bg-emerald-50/20 border-emerald-600 ring-2 ring-emerald-500/20 shadow-sm'
          : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-md'
      }`}
    >
      {/* Image area (tap/click to zoom) */}
      <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
        <button
          type="button"
          onClick={() => onZoom(product)}
          className="block w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-900"
          aria-label={`View details and zoom ${accessibleName}`}
        >
          {!imgError && safeImageSrc ? (
            <img
              src={safeImageSrc}
              alt={accessibleName}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400 p-4">
              <Cable className="w-10 h-10 mb-2" />
              {displaySku && (
                <span className="font-mono text-xs text-slate-500">{displaySku}</span>
              )}
            </div>
          )}
        </button>

        {/* Subtle checkmark toggle badge when selected */}
        {isSelected && (
          <button
            type="button"
            onClick={handleToggleSelect}
            className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-bold shadow-sm hover:bg-emerald-700 transition-colors"
            aria-label={`Unselect ${accessibleName}`}
            title="Tap to unselect"
          >
            <Check className="w-3.5 h-3.5 stroke-[3]" />
            <span>Selected</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onZoom(product)}
          className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-lg bg-white/90 text-slate-700 flex items-center justify-center shadow-xs opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          aria-label={`Zoom ${accessibleName}`}
        >
          <ZoomIn className="w-4 h-4" />
        </button>
      </div>

      {/* Card Body */}
      <div className="flex flex-col flex-1 p-4">
        {/* Quiet unboxed kicker line */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          {displaySku ? (
            <span className="font-mono font-medium text-slate-600 truncate">{displaySku}</span>
          ) : (
            <span />
          )}
          <span className={`font-semibold whitespace-nowrap shrink-0 ${stock.className}`}>
            {stock.label}
          </span>
        </div>

        {/* Title (tapping toggles selection cleanly on mobile & desktop) */}
        {displayTitle && (
          <h3 className="mt-1.5 text-[15px] sm:text-base font-bold text-slate-900 leading-snug line-clamp-2">
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleToggleSelect}
              className="text-left hover:text-blue-900 disabled:hover:text-slate-900 transition-colors cursor-pointer disabled:cursor-default"
            >
              {displayTitle}
            </button>
          </h3>
        )}

        {/* Quick Specs as clean inline metadata */}
        {metaLine && (
          <p className="mt-1.5 text-xs text-slate-500 leading-relaxed line-clamp-2">
            {metaLine}
          </p>
        )}

        {/* Price + Clickable MOQ / Quantity badge */}
        <div className="mt-auto pt-3.5 flex items-end justify-between gap-2 border-t border-slate-100">
          <div className="min-w-0">
            {hasPrice ? (
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums tracking-tight">
                  {formatINR(effectivePrice)}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  / {product.unit.replace(/s$/, '')}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-slate-400 line-through font-mono tabular-nums">
                    {formatINR(product.price)}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-xs font-semibold text-slate-400">Rate on inquiry</span>
            )}
            {product.bulkTiers && product.bulkTiers.length > 0 && (
              <p className="text-[11px] font-medium text-emerald-700 mt-0.5 tabular-nums">
                Bulk: {product.bulkTiers[product.bulkTiers.length - 1].minQty}+ @{' '}
                {formatINR(product.bulkTiers[product.bulkTiers.length - 1].price)}
              </p>
            )}
          </div>

          {(isSelected || safeMoq > 1) && (
            <div className="text-right shrink-0">
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={focusQtyEditor}
                title={isOutOfStock ? 'Unavailable' : 'Tap to edit quantity'}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-bold whitespace-nowrap tabular-nums transition-colors ${
                  isOutOfStock
                    ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                    : isSelected
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 cursor-pointer'
                    : 'bg-amber-50 text-amber-800 border-amber-200/80 hover:bg-amber-100 cursor-pointer'
                }`}
              >
                <span>
                  {isSelected
                    ? `Qty: ${activeQty} ${product.unit}`
                    : `Min. ${safeMoq} ${product.unit}`}
                </span>
                {!isOutOfStock && <Pencil className="w-3 h-3 opacity-70" />}
              </button>
            </div>
          )}
        </div>

        {/* Quantity Stepper + Select / Unselect Toggle CTA */}
        <div className="mt-3 flex items-center gap-2">
          <div
            className={`flex items-center border rounded-lg h-11 shrink-0 transition-colors focus-within:ring-2 focus-within:ring-blue-900/30 focus-within:border-blue-900 ${
              isOutOfStock
                ? 'border-slate-200 bg-slate-50 opacity-60'
                : qtyHint
                ? 'border-amber-400 bg-amber-50/40'
                : isSelected
                ? 'border-emerald-300 bg-white'
                : 'border-slate-300 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={decrease}
              disabled={isOutOfStock || activeQty <= safeMoq}
              className="w-9 h-full flex items-center justify-center text-slate-600 hover:text-slate-900 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
              aria-label="Decrease quantity"
            >
              <Minus className="w-4 h-4" />
            </button>
            <EditableQuantityInput
              inputRef={qtyInputRef}
              value={activeQty}
              moq={safeMoq}
              unit={product.unit}
              disabled={isOutOfStock}
              onCommit={commitQuantity}
              onInvalidHint={showHint}
              ariaLabel={`Order quantity for ${accessibleName}`}
              className="w-12 text-center font-mono text-sm font-bold text-slate-900 tabular-nums focus:outline-none bg-transparent"
            />
            <button
              type="button"
              onClick={increase}
              disabled={isOutOfStock}
              className="w-9 h-full flex items-center justify-center text-slate-600 hover:text-slate-900 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
              aria-label="Increase quantity"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={isOutOfStock}
            aria-pressed={isSelected}
            onClick={handleToggleSelect}
            className={`flex-1 h-11 px-3 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98] ${
              isOutOfStock
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : isSelected
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-slate-900 text-white hover:bg-blue-900'
            }`}
          >
            {isSelected ? (
              <Check className="w-4 h-4 stroke-[2.75] shrink-0" />
            ) : (
              <ShoppingBag className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isOutOfStock ? 'Unavailable' : isSelected ? 'Selected' : 'Add to Order'}
            </span>
          </button>
        </div>

        {/* Subtle inline MOQ helper hint when user enters < MOQ, 0, negative, or blank */}
        {qtyHint && (
          <p className="mt-1.5 text-[11px] font-semibold text-amber-800 tabular-nums">
            {qtyHint}
          </p>
        )}
      </div>
    </article>
  );
};
