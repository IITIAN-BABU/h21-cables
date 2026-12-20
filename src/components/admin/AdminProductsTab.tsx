import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatINR,
  PRODUCT_LIMIT_MESSAGE,
  ProductLimitError,
  removeProduct,
  sanitizeId,
  saveProduct,
} from '../../lib/catalogService';
import {
  compressImageToBase64,
  formatFileSize,
  getStringByteSize,
  isDataUrl,
  PRODUCT_IMAGE_PRESET,
} from '../../lib/imageCompression';
import {
  BulkTier,
  Category,
  LIMITS,
  Product,
  ProductUnit,
  StockStatus,
} from '../../types/catalog';

interface AdminProductsTabProps {
  products: Product[];
  categories: Category[];
  isCloudReady: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminProductsTab: React.FC<AdminProductsTabProps> = ({
  products,
  categories,
  isCloudReady,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Product | null>(null);
  const [specsText, setSpecsText] = useState('');
  const [priceText, setPriceText] = useState('');
  const [moqText, setMoqText] = useState('');
  const [saving, setSaving] = useState(false);
  const [imagePhase, setImagePhase] = useState<'idle' | 'compressing' | 'ready' | 'error'>('idle');
  const [imageError, setImageError] = useState<string | null>(null);
  const [compressionStats, setCompressionStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
    base64Bytes: number;
    width: number;
    height: number;
    format: string;
  } | null>(null);

  const savingRef = useRef(false);
  const isCompressing = imagePhase === 'compressing';
  const productCount = products.length;
  const isAtLimit = productCount >= LIMITS.PRODUCT_COUNT_MAX;

  const resetImageState = () => {
    setImagePhase('idle');
    setImageError(null);
    setCompressionStats(null);
  };

  const sortedCategories = [...categories].sort((a, b) => a.order - b.order);
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  const filtered = [...products]
    .sort((a, b) => a.order - b.order)
    .filter((p) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (catMap[p.categoryId] || '').toLowerCase().includes(q)
      );
    });

  const openNew = () => {
    if (isAtLimit) {
      onNotify(PRODUCT_LIMIT_MESSAGE, 'error');
      return;
    }
    const prod: Product = {
      id: '',
      name: '',
      sku: '',
      categoryId: '',
      price: 0,
      moq: 1,
      unit: 'pcs',
      imageUrl: '',
      length: '',
      warranty: '',
      description: '',
      specs: [],
      stockStatus: 'in_stock',
      bulkTiers: [],
      featured: false,
      order: products.length + 1,
    };
    resetImageState();
    setEditing(prod);
    setSpecsText('');
    setPriceText('');
    setMoqText('');
  };

  const openEdit = (prod: Product) => {
    resetImageState();
    setEditing({
      ...prod,
      bulkTiers: (prod.bulkTiers || []).map((t) => ({ ...t })),
      specs: [...(prod.specs || [])],
    });
    setSpecsText((prod.specs || []).join(', '));
    setPriceText(prod.price > 0 ? String(prod.price) : '');
    setMoqText(prod.moq >= 1 ? String(prod.moq) : '');
  };

  const handleDuplicate = async (prod: Product) => {
    if (savingRef.current) return;
    if (isAtLimit) {
      onNotify(PRODUCT_LIMIT_MESSAGE, 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const seed = prod.sku || prod.name || Date.now().toString(36);
      const newId = sanitizeId('prod', `${seed}-copy-${Date.now().toString(36)}`);
      await saveProduct(
        {
          ...prod,
          id: newId,
          name: prod.name ? `${prod.name} (Copy)`.slice(0, LIMITS.PRODUCT_NAME_MAX) : '',
          sku: prod.sku ? `${prod.sku}-C`.slice(0, LIMITS.PRODUCT_SKU_MAX) : '',
          order: products.length + 1,
        },
        { isNew: true }
      );
      onNotify(`Duplicated ${prod.sku || prod.name || 'product'}.`);
    } catch (err) {
      if (err instanceof ProductLimitError) {
        onNotify(err.message, 'error');
      } else {
        onNotify('Failed to duplicate product.', 'error');
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async (prod: Product) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await removeProduct(prod.id);
      if (editing?.id === prod.id) {
        resetImageState();
        setEditing(null);
      }
      onNotify(`Deleted ${prod.sku || prod.name || 'product'}.`);
    } catch {
      onNotify('Failed to delete product.', 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleSelectImage = async (file: File) => {
    setImageError(null);
    setCompressionStats(null);
    setImagePhase('compressing');

    try {
      const result = await compressImageToBase64(file, PRODUCT_IMAGE_PRESET);
      setEditing((prev) => (prev ? { ...prev, imageUrl: result.dataUrl } : null));
      setCompressionStats({
        originalBytes: result.originalBytes,
        compressedBytes: result.compressedBytes,
        base64Bytes: result.base64Bytes,
        width: result.width,
        height: result.height,
        format: result.mimeType === 'image/webp' ? 'WebP' : 'JPEG',
      });
      setImagePhase('ready');
      onNotify(
        `Image compressed to ${formatFileSize(result.compressedBytes)}. Click Save Product to store in Firestore.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not compress this image. Please try another JPG, PNG, or WebP photo.';
      setImageError(msg);
      setImagePhase('error');
      onNotify(msg, 'error');
    }
  };

  const addTier = () => {
    if (!editing || editing.bulkTiers.length >= LIMITS.PRODUCT_BULK_TIERS_MAX) return;
    const baseMoq = moqText.trim() === '' ? 1 : Math.max(1, Math.round(Number(moqText) || 1));
    const basePrice = priceText.trim() === '' ? 0 : Math.max(0, Number(priceText) || 0);
    const lastQty = editing.bulkTiers[editing.bulkTiers.length - 1]?.minQty || baseMoq;
    const nextTier: BulkTier = {
      minQty: lastQty + 50,
      price: basePrice > 5 ? basePrice - 5 : basePrice,
    };
    setEditing({ ...editing, bulkTiers: [...editing.bulkTiers, nextTier] });
  };

  const updateTier = (idx: number, field: keyof BulkTier, val: number) => {
    if (!editing) return;
    const next = editing.bulkTiers.map((t, i) => (i === idx ? { ...t, [field]: val } : t));
    setEditing({ ...editing, bulkTiers: next });
  };

  const removeTier = (idx: number) => {
    if (!editing) return;
    setEditing({
      ...editing,
      bulkTiers: editing.bulkTiers.filter((_, i) => i !== idx),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || isCompressing || savingRef.current) return;

    const isNew = !editing.id;
    if (isNew && isAtLimit) {
      onNotify(PRODUCT_LIMIT_MESSAGE, 'error');
      return;
    }

    const parsedSpecs = specsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, LIMITS.PRODUCT_SPECS_MAX);

    const parsedPrice = priceText.trim() === '' ? 0 : Math.max(0, Number(priceText) || 0);
    const parsedMoq = moqText.trim() === '' ? 1 : Math.max(1, Math.round(Number(moqText) || 1));

    savingRef.current = true;
    setSaving(true);
    try {
      const seed = editing.sku.trim() || editing.name.trim() || Date.now().toString(36);
      const id = editing.id || sanitizeId('prod', `${seed}-${Date.now().toString(36)}`);
      await saveProduct(
        {
          ...editing,
          id,
          name: editing.name.trim(),
          sku: editing.sku.trim(),
          price: parsedPrice,
          moq: parsedMoq,
          specs: parsedSpecs,
        },
        { isNew }
      );
      onNotify(isNew ? 'New product saved to Firestore.' : 'Product updated in Firestore.');
      resetImageState();
      setEditing(null);
    } catch (err) {
      if (err instanceof ProductLimitError) {
        onNotify(err.message, 'error');
      } else {
        onNotify(
          'Failed to save product. Verify updated firestore.rules are published in h21-cables Console.',
          'error'
        );
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const hasInlineImage = editing ? isDataUrl(editing.imageUrl) : false;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by model code or name..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
          <span
            className={`inline-flex items-center px-2.5 h-10 rounded-lg border font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
              isAtLimit
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {productCount} / {LIMITS.PRODUCT_COUNT_MAX} products
          </span>
          {!isAtLimit ? (
            <button
              type="button"
              onClick={openNew}
              disabled={!isCloudReady}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 disabled:bg-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg bg-slate-200 text-slate-500 text-xs font-bold cursor-not-allowed whitespace-nowrap shrink-0"
            >
              Limit reached
            </button>
          )}
        </div>
      </div>

      {isAtLimit && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{PRODUCT_LIMIT_MESSAGE}</span>
        </div>
      )}

      {/* Product Editor */}
      {editing && (
        <form
          onSubmit={handleSave}
          noValidate
          className="bg-slate-50 border border-slate-300 rounded-xl p-4 sm:p-5 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {editing.id
                ? `Edit Product${editing.sku ? ` (${editing.sku})` : ''}`
                : 'Add New Wholesale Product'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetImageState();
                setEditing(null);
              }}
              className="p-1 text-slate-400 hover:text-slate-700"
              aria-label="Close product editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name</label>
              <input
                type="text"
                maxLength={LIMITS.PRODUCT_NAME_MAX}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Optional product name"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Model / SKU</label>
              <input
                type="text"
                maxLength={LIMITS.PRODUCT_SKU_MAX}
                value={editing.sku}
                onChange={(e) => setEditing({ ...editing, sku: e.target.value.toUpperCase() })}
                placeholder="Optional model / SKU"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 placeholder:text-slate-400 placeholder:font-sans"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={editing.categoryId}
                onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
              >
                <option value="">None (Optional)</option>
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Wholesale Price (₹)</label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={priceText}
                onChange={(e) => setPriceText(e.target.value)}
                placeholder="Optional rate in ₹"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 placeholder:text-slate-400 placeholder:font-sans"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">MOQ</label>
                <input
                  type="number"
                  min={1}
                  value={moqText}
                  onChange={(e) => setMoqText(e.target.value)}
                  placeholder="Optional (defaults to 1)"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 placeholder:text-slate-400 placeholder:font-sans"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
                <select
                  value={editing.unit}
                  onChange={(e) => setEditing({ ...editing, unit: e.target.value as ProductUnit })}
                  className="w-full h-10 px-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
                >
                  <option value="pcs">pcs</option>
                  <option value="box">box</option>
                  <option value="carton">carton</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Length</label>
              <input
                type="text"
                maxLength={LIMITS.PRODUCT_LENGTH_MAX}
                value={editing.length || ''}
                onChange={(e) => setEditing({ ...editing, length: e.target.value })}
                placeholder="Optional (e.g. 1 Meter)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Warranty</label>
              <input
                type="text"
                maxLength={LIMITS.PRODUCT_WARRANTY_MAX}
                value={editing.warranty || ''}
                onChange={(e) => setEditing({ ...editing, warranty: e.target.value })}
                placeholder="Optional (e.g. 6 Months)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Status</label>
              <select
                value={editing.stockStatus}
                onChange={(e) =>
                  setEditing({ ...editing, stockStatus: e.target.value as StockStatus })
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
              >
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>

            {/* Direct Auto-Compressed Base64 Product Image Box */}
            <div className="sm:col-span-2 lg:col-span-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Product Image (Direct Upload — Saved in Firestore)
                </label>
                <span className="inline-flex items-center px-2.5 py-1 rounded-md border border-blue-200 bg-blue-50 text-[11px] font-semibold text-blue-950">
                  Recommended: {PRODUCT_IMAGE_PRESET.maxWidth} × {PRODUCT_IMAGE_PRESET.maxHeight} px (1:1 Square) | Max Size: {PRODUCT_IMAGE_PRESET.maxKB} KB (auto-compressed)
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-start gap-4">
                {/* Instant 1:1 Square Preview */}
                <div className="relative w-28 h-28 sm:w-32 sm:h-32 mx-auto sm:mx-0 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                  {editing.imageUrl ? (
                    <img
                      src={editing.imageUrl}
                      alt={editing.name || 'Product image preview'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400 px-2 text-center">
                      <ImageIcon className="w-6 h-6 mb-1" />
                      <span className="text-[10px] font-medium">1:1 Preview</span>
                    </div>
                  )}
                  {isCompressing && (
                    <div className="absolute inset-0 bg-slate-950/55 flex flex-col items-center justify-center text-white">
                      <Loader2 className="w-5 h-5 animate-spin mb-1" />
                      <span className="text-[10px] font-semibold">Compressing</span>
                    </div>
                  )}
                </div>

                {/* Controls + Size Readout + Backup URL */}
                <div className="flex-1 min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label
                      className={`inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                        isCompressing
                          ? 'bg-slate-200 text-slate-500 cursor-wait'
                          : 'bg-slate-900 text-white hover:bg-blue-900 cursor-pointer'
                      }`}
                    >
                      {isCompressing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>
                        {isCompressing
                          ? 'Compressing under 100 KB...'
                          : editing.imageUrl
                          ? 'Change Image'
                          : 'Upload from Device'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isCompressing}
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleSelectImage(file);
                        }}
                      />
                    </label>

                    {editing.imageUrl && !isCompressing && (
                      <button
                        type="button"
                        onClick={() => {
                          resetImageState();
                          setEditing((prev) => (prev ? { ...prev, imageUrl: '' } : null));
                        }}
                        className="px-3 min-h-[42px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-rose-600 transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {/* Live Original vs Compressed Size Readout */}
                  {compressionStats ? (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-emerald-700 tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                      <span>Original: {formatFileSize(compressionStats.originalBytes)}</span>
                      <span className="text-slate-300">→</span>
                      <span className="font-bold">
                        Compressed: {formatFileSize(compressionStats.compressedBytes)}
                      </span>
                      <span className="text-slate-400">
                        ({compressionStats.width}×{compressionStats.height} {compressionStats.format} · saved in Firestore)
                      </span>
                    </div>
                  ) : hasInlineImage ? (
                    <p className="text-[11px] font-medium text-slate-500 tabular-nums">
                      Stored directly in Firestore ({formatFileSize(getStringByteSize(editing.imageUrl))} Base64).
                    </p>
                  ) : null}

                  {/* Compression Error Alert */}
                  {imageError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{imageError}</span>
                    </div>
                  )}

                  {/* Optional Image URL Backup Input */}
                  <div>
                    <label
                      htmlFor="product-image-url-input"
                      className="block text-[11px] font-semibold text-slate-500 mb-1"
                    >
                      Image URL (Optional backup)
                    </label>
                    <input
                      id="product-image-url-input"
                      type="text"
                      maxLength={LIMITS.IMAGE_URL_INPUT_MAX}
                      value={hasInlineImage ? '' : editing.imageUrl}
                      onChange={(e) => {
                        const nextUrl = e.target.value;
                        resetImageState();
                        setEditing({ ...editing, imageUrl: nextUrl });
                      }}
                      placeholder={
                        hasInlineImage
                          ? 'Using compressed photo above (paste https:// URL to replace)'
                          : 'https://... (paste direct link if not uploading)'
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quick Specs (comma separated, max {LIMITS.PRODUCT_SPECS_MAX})
              </label>
              <input
                type="text"
                value={specsText}
                onChange={(e) => setSpecsText(e.target.value)}
                placeholder="Optional, e.g. 65W PD, Fast Charge, Braided"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                maxLength={LIMITS.PRODUCT_DESC_MAX}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Optional details, packaging info, or notes..."
                className="w-full p-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Bulk Pricing Tiers */}
          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-800">Bulk Tier Pricing (Optional)</h4>
                <p className="text-[11px] text-slate-500">
                  Reward larger orders automatically in the cart & WhatsApp estimate.
                </p>
              </div>
              <button
                type="button"
                onClick={addTier}
                disabled={editing.bulkTiers.length >= LIMITS.PRODUCT_BULK_TIERS_MAX}
                className="text-xs font-bold text-blue-900 hover:underline disabled:opacity-40"
              >
                + Add Slab
              </button>
            </div>

            {editing.bulkTiers.map((tier, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="text-xs text-slate-500 w-10">Min:</span>
                <input
                  type="number"
                  min={1}
                  value={tier.minQty}
                  onChange={(e) => updateTier(idx, 'minQty', Number(e.target.value))}
                  className="w-24 h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                />
                <span className="text-xs text-slate-500">{editing.unit} @ ₹</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={tier.price}
                  onChange={(e) => updateTier(idx, 'price', Number(e.target.value))}
                  className="w-24 h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => removeTier(idx)}
                  className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={editing.featured}
                onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                className="w-4 h-4 accent-blue-900 rounded"
              />
              Featured Item
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetImageState();
                  setEditing(null);
                }}
                className="px-4 h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || isCompressing}
                className="inline-flex items-center gap-1.5 px-5 h-10 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:bg-emerald-300"
              >
                <Save className="w-4 h-4" />
                {isCompressing ? 'Compressing...' : saving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Products Table / Cards */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white divide-y divide-slate-100">
        {filtered.map((prod) => {
          const displaySku = prod.sku?.trim() || '';
          const displayName = prod.name?.trim() || '';
          const displayCat = catMap[prod.categoryId] || '';
          const hasPrice = Number.isFinite(prod.price) && prod.price > 0;
          const safeMoq = Number.isFinite(prod.moq) && prod.moq >= 1 ? Math.round(prod.moq) : 1;
          const altLabel = displayName || displaySku || 'Product';
          return (
          <div
            key={prod.id}
            className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              {prod.imageUrl ? (
                <img
                  src={prod.imageUrl}
                  alt={altLabel}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200/70"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-400 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                {(displaySku || displayCat) && (
                  <div className="flex items-center gap-2 text-xs">
                    {displaySku && (
                      <span className="font-mono font-bold text-slate-600">{displaySku}</span>
                    )}
                    {displaySku && displayCat && <span className="text-slate-300">·</span>}
                    {displayCat && (
                      <span className="text-slate-500 truncate">{displayCat}</span>
                    )}
                  </div>
                )}
                <h3
                  className={`text-sm font-bold truncate ${
                    displayName ? 'text-slate-900' : 'text-slate-400 italic font-medium'
                  }`}
                >
                  {displayName || displaySku || 'Untitled product'}
                </h3>
                <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-x-1.5">
                  {hasPrice && (
                    <>
                      <span>
                        {formatINR(prod.price)}/{prod.unit.replace(/s$/, '')}
                      </span>
                      <span className="text-slate-300">·</span>
                    </>
                  )}
                  {safeMoq > 1 && (
                    <>
                      <span>
                        MOQ: {safeMoq} {prod.unit}
                      </span>
                      <span className="text-slate-300">·</span>
                    </>
                  )}
                  <span
                    className={
                      prod.stockStatus === 'in_stock'
                        ? 'text-emerald-700 font-sans font-semibold'
                        : prod.stockStatus === 'low_stock'
                        ? 'text-amber-700 font-sans font-semibold'
                        : 'text-rose-700 font-sans font-semibold'
                    }
                  >
                    {prod.stockStatus.replace('_', ' ')}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!isCloudReady || saving}
                onClick={() => openEdit(prod)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-blue-900 hover:bg-blue-50 disabled:opacity-40 flex items-center justify-center"
                title="Edit"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!isCloudReady || saving || isAtLimit}
                onClick={() => handleDuplicate(prod)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center"
                title={isAtLimit ? PRODUCT_LIMIT_MESSAGE : 'Duplicate'}
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!isCloudReady || saving}
                onClick={() => handleDelete(prod)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-40 flex items-center justify-center"
                title="Delete"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            No products matched your filter.
          </div>
        )}
      </div>
    </div>
  );
};
