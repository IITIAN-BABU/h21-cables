import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { removeCategory, sanitizeId, saveCategory, slugify } from '../../lib/catalogService';
import { Category, LIMITS } from '../../types/catalog';

interface AdminCategoriesTabProps {
  categories: Category[];
  productCounts: Record<string, number>;
  isCloudReady: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminCategoriesTab: React.FC<AdminCategoriesTabProps> = ({
  categories,
  productCounts,
  isCloudReady,
  onNotify,
}) => {
  const [editing, setEditing] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);

  const sorted = [...categories].sort((a, b) => a.order - b.order);

  const startNew = () => {
    setEditing({
      id: '',
      name: '',
      slug: '',
      description: '',
      order: sorted.length + 1,
      visible: true,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const name = editing.name.trim();
    if (!name) {
      onNotify('Category name is required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const id = editing.id || sanitizeId('cat', name);
      await saveCategory({
        ...editing,
        id,
        name: name.slice(0, LIMITS.CATEGORY_NAME_MAX),
        slug: slugify(editing.slug || name),
      });
      onNotify(editing.id ? 'Category updated.' : 'New category added.');
      setEditing(null);
    } catch (err) {
      onNotify(err instanceof Error ? 'Failed to save category.' : 'Error saving category.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleVisible = async (cat: Category) => {
    setSaving(true);
    try {
      await saveCategory({ ...cat, visible: !cat.visible });
      onNotify(cat.visible ? `Hidden "${cat.name}".` : `Shown "${cat.name}".`);
    } catch {
      onNotify('Failed to update visibility.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sorted.length) return;
    const current = sorted[idx];
    const swap = sorted[target];
    setSaving(true);
    try {
      await Promise.all([
        saveCategory({ ...current, order: swap.order === current.order ? target + 1 : swap.order }),
        saveCategory({ ...swap, order: swap.order === current.order ? idx + 1 : current.order }),
      ]);
      onNotify('Category order updated.');
    } catch {
      onNotify('Failed to reorder categories.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat: Category) => {
    const count = productCounts[cat.id] || 0;
    if (count > 0) {
      onNotify(
        `Cannot delete "${cat.name}" while ${count} product(s) belong to it. Move or delete those products first.`,
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      await removeCategory(cat.id);
      onNotify(`Deleted "${cat.name}".`);
    } catch {
      onNotify('Failed to delete category.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Dynamic Categories</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Currently focused on mobile data cables. Add Chargers, Adapters, Car Chargers, or Accessories anytime without changing code.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          disabled={!isCloudReady}
          className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 disabled:bg-slate-300 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      {/* Editor Modal / Inline Card */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="bg-slate-50 border border-slate-300 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {editing.id ? 'Edit Category' : 'Add New Category'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1 text-slate-400 hover:text-slate-700"
              aria-label="Cancel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category Name *
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.CATEGORY_NAME_MAX}
                value={editing.name}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    name: e.target.value,
                    slug: editing.id ? editing.slug : slugify(e.target.value),
                  })
                }
                placeholder="e.g. Fast Charging Adapters"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL Slug
              </label>
              <input
                type="text"
                maxLength={LIMITS.CATEGORY_SLUG_MAX}
                value={editing.slug}
                onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                placeholder="fast-charging-adapters"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Short Description (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.CATEGORY_DESC_MAX}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Brief summary shown to buyers"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sort Order
              </label>
              <input
                type="number"
                min={0}
                max={9999}
                value={editing.order}
                onChange={(e) => setEditing({ ...editing, order: Number(e.target.value) || 0 })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>

            <label className="flex items-center gap-2.5 pt-6 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={editing.visible}
                onChange={(e) => setEditing({ ...editing, visible: e.target.checked })}
                className="w-4 h-4 accent-blue-900 rounded"
              />
              <span className="text-sm font-medium text-slate-800">Visible in storefront</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 h-10 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:bg-emerald-300"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Category'}
            </button>
          </div>
        </form>
      )}

      {/* Categories List */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white divide-y divide-slate-100">
        {sorted.map((cat, idx) => (
          <div
            key={cat.id}
            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <h3 className={`text-sm font-bold ${cat.visible ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                  {cat.name}
                </h3>
                {!cat.visible && (
                  <span className="text-[11px] font-semibold text-amber-700">Hidden</span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {productCounts[cat.id] || 0} products · slug: <span className="font-mono">{cat.slug}</span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!isCloudReady || saving || idx === 0}
                onClick={() => move(idx, -1)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center"
                title="Move up"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!isCloudReady || saving || idx === sorted.length - 1}
                onClick={() => move(idx, 1)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center"
                title="Move down"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!isCloudReady || saving}
                onClick={() => toggleVisible(cat)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center"
                title={cat.visible ? 'Hide category' : 'Show category'}
              >
                {cat.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
              <button
                type="button"
                disabled={!isCloudReady}
                onClick={() => setEditing(cat)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-blue-900 hover:bg-blue-50 disabled:opacity-40 flex items-center justify-center"
                title="Edit category"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!isCloudReady || saving}
                onClick={() => handleDelete(cat)}
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-40 flex items-center justify-center"
                title="Delete category"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {sorted.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            No categories yet. Add your first category above.
          </div>
        )}
      </div>
    </div>
  );
};
