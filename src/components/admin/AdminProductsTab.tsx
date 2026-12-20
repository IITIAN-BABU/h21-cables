import React, { useState } from 'react';
import { Copy, Pencil, Plus, Save, Search, Trash2, Upload, X } from 'lucide-react';
import {
  formatINR,
  removeProduct,
  sanitizeId,
  saveProduct,
  uploadCatalogImage,
} from '../../lib/catalogService';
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
  const [uploading, setUploading] = useState(false);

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
    setEditing(prod);
    setSpecsText(prod.specs.join(', '));
  };

  const openEdit = (prod: Product) => {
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
    setUploading(true);
    try {
      const url = await uploadCatalogImage(file, 'products');
      setEditing((prev) => (prev ? { ...prev, imageUrl: url } : null));
      onNotify('Product image uploaded.');
    } catch {
      onNotify('Image upload failed. You can also paste a direct HTTPS image URL.', 'error');
    } finally {
      setUploading(false);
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
              onClick={() => setEditing(null)}
              className="p-1 text-slate-400 hover:text-slate-700"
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

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Product Image URL or Upload
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={LIMITS.PRODUCT_IMAGE_MAX}
                  value={editing.imageUrl}
                  onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                  placeholder="https://... or upload image file"
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                />
                <label className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                  <Upload className="w-4 h-4" />
                  <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadImage(file);
                    }}
                  />
                </label>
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
                onClick={() => setEditing(null)}
                className="px-4 h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 h-10 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:bg-emerald-300"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Product'}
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
              <img
                src={prod.imageUrl}
                alt={prod.name}
                referrerPolicy="no-referrer"
                className="w-14 h-12 rounded-lg object-cover bg-slate-100 shrink-0"
              />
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
