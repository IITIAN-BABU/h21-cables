import React, { useEffect, useRef, useState } from 'react';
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
  removeProduct,
  sanitizeId,
  saveProduct,
} from '../../lib/catalogService';
import { formatFileSize } from '../../lib/imageCompression';
import {
  FormattedStorageError,
  formatStorageError,
  uploadImageToStorage,
} from '../../lib/storageUploader';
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
  const [saving, setSaving] = useState(false);
  const [imagePhase, setImagePhase] = useState<'idle' | 'compressing' | 'uploading' | 'uploaded' | 'error'>('idle');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<FormattedStorageError | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [compressionStats, setCompressionStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
    width: number;
    height: number;
    format: string;
  } | null>(null);
  const localPreviewRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isBusyImage = imagePhase === 'compressing' || imagePhase === 'uploading';

  const resetImageUploadState = () => {
    if (localPreviewRef.current) {
      URL.revokeObjectURL(localPreviewRef.current);
      localPreviewRef.current = null;
    }
    setLocalPreviewUrl(null);
    setCompressionStats(null);
    setUploadError(null);
    setUploadProgress(0);
    setImagePhase('idle');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    return () => {
      if (localPreviewRef.current) {
        URL.revokeObjectURL(localPreviewRef.current);
        localPreviewRef.current = null;
      }
    };
  }, []);

  const sortedCategories = [...categories].sort((a, b) => a.order - b.order);
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  const filtered = [...products]
    .sort((a, b) => a.order - b.order)
    .filter((p) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (catMap[p.categoryId] || '').toLowerCase().includes(q)
      );
    });

  const openNew = () => {
    const prod: Product = {
      id: '',
      name: '',
      sku: 'H21-',
      categoryId: sortedCategories[0]?.id || '',
      price: 40,
      moq: 20,
      unit: 'pcs',
      imageUrl: '',
      length: '1 Meter',
      warranty: '6 Months',
      description: '',
      specs: ['Fast Charge', 'Data Sync', '1 Meter'],
      stockStatus: 'in_stock',
      bulkTiers: [],
      featured: false,
      order: products.length + 1,
    };
    resetImageUploadState();
    setEditing(prod);
    setSpecsText(prod.specs.join(', '));
  };

  const openEdit = (prod: Product) => {
    resetImageUploadState();
    setEditing({
      ...prod,
      bulkTiers: (prod.bulkTiers || []).map((t) => ({ ...t })),
      specs: [...(prod.specs || [])],
    });
    setSpecsText((prod.specs || []).join(', '));
  };

  const handleDuplicate = async (prod: Product) => {
    setSaving(true);
    try {
      const newId = sanitizeId('prod', `${prod.sku}-copy-${Date.now().toString(36)}`);
      await saveProduct({
        ...prod,
        id: newId,
        name: `${prod.name} (Copy)`.slice(0, LIMITS.PRODUCT_NAME_MAX),
        sku: `${prod.sku}-C`.slice(0, LIMITS.PRODUCT_SKU_MAX),
        order: products.length + 1,
      });
      onNotify(`Duplicated ${prod.sku}.`);
    } catch {
      onNotify('Failed to duplicate product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (prod: Product) => {
    setSaving(true);
    try {
      await removeProduct(prod.id);
      onNotify(`Deleted ${prod.sku}.`);
    } catch {
      onNotify('Failed to delete product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (file: File) => {
    setUploadError(null);
    setCompressionStats(null);
    setUploadProgress(0);
    setImagePhase('compressing');

    try {
      const result = await uploadImageToStorage(file, 'products', 800, 800, 100, {
        onStageChange: (stage) => {
          setImagePhase(stage);
        },
        onCompressed: (compressed) => {
          if (localPreviewRef.current) {
            URL.revokeObjectURL(localPreviewRef.current);
          }
          localPreviewRef.current = compressed.previewUrl;
          setLocalPreviewUrl(compressed.previewUrl);
          setCompressionStats({
            originalBytes: compressed.originalBytes,
            compressedBytes: compressed.compressedBytes,
            width: compressed.width,
            height: compressed.height,
            format: compressed.mimeType === 'image/webp' ? 'WebP' : 'JPEG',
          });
        },
        onProgress: (percent) => {
          setUploadProgress(percent);
        },
      });

      setEditing((prev) => (prev ? { ...prev, imageUrl: result.url } : null));
      setUploadProgress(100);
      setImagePhase('uploaded');
      onNotify(
        `Product image uploaded (${formatFileSize(result.compressedBytes)} ${
          result.mimeType === 'image/webp' ? 'WebP' : 'JPEG'
        }).`
      );
    } catch (err) {
      const formatted = formatStorageError(err, 'products');
      setUploadError(formatted);
      setUploadProgress(0);
      setImagePhase('error');
      onNotify(`Product upload failed (${formatted.code}).`, 'error');
    }
  };

  const addTier = () => {
    if (!editing || editing.bulkTiers.length >= LIMITS.PRODUCT_BULK_TIERS_MAX) return;
    const lastQty = editing.bulkTiers[editing.bulkTiers.length - 1]?.minQty || editing.moq;
    const nextTier: BulkTier = {
      minQty: lastQty + 50,
      price: Math.max(1, editing.price - 5),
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
    if (!editing) return;
    if (!editing.name.trim() || !editing.sku.trim() || !editing.categoryId) {
      onNotify('Name, Model SKU, and Category are required.', 'error');
      return;
    }

    const parsedSpecs = specsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, LIMITS.PRODUCT_SPECS_MAX);

    setSaving(true);
    try {
      const id = editing.id || sanitizeId('prod', editing.sku);
      await saveProduct({
        ...editing,
        id,
        specs: parsedSpecs,
      });
      onNotify(editing.id ? 'Product updated.' : 'New product added.');
      resetImageUploadState();
      setEditing(null);
    } catch {
      onNotify('Failed to save product. Check all required fields and category.', 'error');
    } finally {
      setSaving(false);
    }
  };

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
        <button
          type="button"
          onClick={openNew}
          disabled={!isCloudReady || sortedCategories.length === 0}
          className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 disabled:bg-slate-300 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {/* Product Editor */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="bg-slate-50 border border-slate-300 rounded-xl p-5 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {editing.id ? `Edit Product (${editing.sku})` : 'Add New Wholesale Product'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetImageUploadState();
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name *</label>
              <input
                type="text"
                required
                maxLength={LIMITS.PRODUCT_NAME_MAX}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. H21-TC65 65W Type-C Data Cable"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Model / SKU *</label>
              <input
                type="text"
                required
                maxLength={LIMITS.PRODUCT_SKU_MAX}
                value={editing.sku}
                onChange={(e) => setEditing({ ...editing, sku: e.target.value.toUpperCase() })}
                placeholder="H21-TC65"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <select
                required
                value={editing.categoryId}
                onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
              >
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Wholesale Price (₹) *</label>
              <input
                type="number"
                required
                min={0}
                step="0.5"
                value={editing.price}
                onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">MOQ *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editing.moq}
                  onChange={(e) => setEditing({ ...editing, moq: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900"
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
                placeholder="1 Meter"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Warranty</label>
              <input
                type="text"
                maxLength={LIMITS.PRODUCT_WARRANTY_MAX}
                value={editing.warranty || ''}
                onChange={(e) => setEditing({ ...editing, warranty: e.target.value })}
                placeholder="6 Months"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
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

            <div className="sm:col-span-2 lg:col-span-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Product Image (Direct Upload)
                </label>
                <span className="inline-flex items-center px-2.5 py-1 rounded-md border border-blue-200 bg-blue-50 text-[11px] font-semibold text-blue-950">
                  Recommended: 800 × 800 px (1:1 Square) | Max Size: 100 KB (auto-compressed)
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-start gap-4">
                {/* Instant 1:1 Square Preview */}
                <div className="relative w-28 h-28 sm:w-32 sm:h-32 mx-auto sm:mx-0 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                  {localPreviewUrl || editing.imageUrl ? (
                    <img
                      src={localPreviewUrl || editing.imageUrl}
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
                  {isBusyImage && (
                    <div className="absolute inset-0 bg-slate-950/55 flex flex-col items-center justify-center text-white">
                      <Loader2 className="w-5 h-5 animate-spin mb-1" />
                      <span className="text-[10px] font-semibold">
                        {imagePhase === 'compressing' ? 'Compressing' : 'Uploading'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Upload Controls + Size Stats + Backup URL */}
                <div className="flex-1 min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label
                      className={`inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                        isBusyImage
                          ? 'bg-slate-200 text-slate-500 cursor-wait'
                          : 'bg-slate-900 text-white hover:bg-blue-900 cursor-pointer'
                      }`}
                    >
                      {isBusyImage ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>
                        {imagePhase === 'compressing'
                          ? 'Compressing under 100 KB...'
                          : imagePhase === 'uploading'
                          ? `Uploading ${uploadProgress}%...`
                          : localPreviewUrl || editing.imageUrl
                          ? 'Change Image'
                          : 'Upload from Device'}
                      </span>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        disabled={isBusyImage}
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleUploadImage(file);
                        }}
                      />
                    </label>

                    {(localPreviewUrl || editing.imageUrl) && !isBusyImage && (
                      <button
                        type="button"
                        onClick={() => {
                          resetImageUploadState();
                          setEditing((prev) => (prev ? { ...prev, imageUrl: '' } : null));
                        }}
                        className="px-3 min-h-[42px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-rose-600 transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {/* Live Upload Progress Bar */}
                  {imagePhase === 'uploading' && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-blue-900 transition-all duration-150"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                      <p className="text-[11px] font-mono text-blue-900 tabular-nums">
                        Uploading to products/... {uploadProgress}%
                      </p>
                    </div>
                  )}

                  {/* Live Original vs Compressed Size Readout */}
                  {compressionStats && (
                    <div
                      className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium tabular-nums ${
                        imagePhase === 'uploaded'
                          ? 'text-emerald-700'
                          : imagePhase === 'error'
                          ? 'text-slate-600'
                          : 'text-blue-900'
                      }`}
                    >
                      {imagePhase === 'uploaded' && (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                      )}
                      <span>Original: {formatFileSize(compressionStats.originalBytes)}</span>
                      <span className="text-slate-300">→</span>
                      <span className="font-bold">
                        Compressed: {formatFileSize(compressionStats.compressedBytes)}
                      </span>
                      <span className="text-slate-400">
                        ({compressionStats.width}×{compressionStats.height} {compressionStats.format})
                      </span>
                    </div>
                  )}

                  {/* Specific Storage / Compression Error Message (code + message + hint) */}
                  {uploadError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 space-y-1"
                    >
                      <div className="flex items-start gap-2 font-bold">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span className="font-mono break-words">{uploadError.code}</span>
                      </div>
                      <p className="pl-6 text-[11px] text-rose-800 break-words leading-relaxed">
                        {uploadError.message}
                      </p>
                      <p className="pl-6 text-[11px] text-rose-700 leading-relaxed">
                        {uploadError.hint}
                      </p>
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
                      maxLength={LIMITS.PRODUCT_IMAGE_MAX}
                      value={editing.imageUrl}
                      onChange={(e) => {
                        const nextUrl = e.target.value;
                        if (localPreviewRef.current) {
                          URL.revokeObjectURL(localPreviewRef.current);
                          localPreviewRef.current = null;
                        }
                        setLocalPreviewUrl(null);
                        setCompressionStats(null);
                        setUploadError(null);
                        setUploadProgress(0);
                        if (imagePhase !== 'idle') setImagePhase('idle');
                        setEditing({ ...editing, imageUrl: nextUrl });
                      }}
                      placeholder="https://... (paste direct link if not uploading)"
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
                placeholder="65W PD, Fast Charge + Data Sync, 1 Meter, 6 Months Warranty"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                maxLength={LIMITS.PRODUCT_DESC_MAX}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Technical details, copper core specs, packaging options..."
                className="w-full p-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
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
                  resetImageUploadState();
                  setEditing(null);
                }}
                className="px-4 h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || isBusyImage}
                className="inline-flex items-center gap-1.5 px-5 h-10 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:bg-emerald-300"
              >
                <Save className="w-4 h-4" />
                {isBusyImage ? 'Uploading Image...' : saving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Products Table / Cards */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white divide-y divide-slate-100">
        {filtered.map((prod) => (
          <div
            key={prod.id}
            className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              {prod.imageUrl ? (
                <img
                  src={prod.imageUrl}
                  alt={prod.name}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200/70"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-400 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-slate-600">{prod.sku}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500 truncate">{catMap[prod.categoryId] || 'Uncategorized'}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 truncate">{prod.name}</h3>
                <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                  {formatINR(prod.price)}/{prod.unit.replace(/s$/, '')} · MOQ: {prod.moq} {prod.unit} ·{' '}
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
                disabled={!isCloudReady || saving}
                onClick={() => handleDuplicate(prod)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center"
                title="Duplicate"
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
        ))}
        {filtered.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            No products matched your filter.
          </div>
        )}
      </div>
    </div>
  );
};
