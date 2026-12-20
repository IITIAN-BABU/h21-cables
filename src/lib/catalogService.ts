import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  DEFAULT_BANNERS,
  DEFAULT_BUSINESS_SETTINGS,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
} from '../data/defaultCatalog';
import {
  Banner,
  BulkTier,
  BusinessSettings,
  BuyerDetails,
  CartItem,
  Category,
  LIMITS,
  Product,
} from '../types/catalog';
import { db, handleFirestoreError, OperationType, storage } from './firebase';

export function slugify(text: string): string {
  const cleaned = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.CATEGORY_SLUG_MAX);
  return cleaned || 'item';
}

export function sanitizeId(prefix: string, raw: string): string {
  const base = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${prefix}-${base || Date.now().toString(36)}`;
}

function clamp(str: string | undefined, max: number): string {
  return (str ?? '').trim().slice(0, max);
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function getEffectiveUnitPrice(product: Product, quantity: number): number {
  const sortedTiers = [...(product.bulkTiers || [])].sort((a, b) => b.minQty - a.minQty);
  for (const tier of sortedTiers) {
    if (quantity >= tier.minQty) {
      return tier.price;
    }
  }
  return product.price;
}

export function getTelUrl(phone: string): string {
  const digits = phone.replace(/[^+\d]/g, '');
  return `tel:${digits}`;
}

export function getWhatsAppDirectUrl(whatsapp: string, text?: string): string {
  const digits = whatsapp.replace(/\D/g, '');
  const base = `https://wa.me/${digits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function getDirectionsUrl(settings: BusinessSettings): string {
  if (
    typeof settings.latitude === 'number' &&
    typeof settings.longitude === 'number' &&
    Number.isFinite(settings.latitude) &&
    Number.isFinite(settings.longitude)
  ) {
    return `https://www.google.com/maps/dir/?api=1&destination=${settings.latitude},${settings.longitude}`;
  }
  if (settings.mapsLink && settings.mapsLink.trim()) {
    return settings.mapsLink.trim();
  }
  const q = encodeURIComponent(settings.address || settings.businessName);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function buildWhatsAppOrderMessage(
  settings: BusinessSettings,
  items: CartItem[],
  buyer: BuyerDetails
): string {
  const lines: string[] = [];
  lines.push(`*Wholesale Order Request — ${settings.businessName}*`);
  lines.push(`--------------------------------`);

  let grandTotal = 0;
  items.forEach((item, idx) => {
    const unitRate = getEffectiveUnitPrice(item.product, item.quantity);
    const subtotal = unitRate * item.quantity;
    grandTotal += subtotal;
    lines.push(
      `${idx + 1}. *${item.product.name}*`,
      `   Model: ${item.product.sku}`,
      `   Qty: ${item.quantity} ${item.product.unit} × ${formatINR(unitRate)} = *${formatINR(subtotal)}*`
    );
  });

  lines.push(`--------------------------------`);
  lines.push(`*Estimated Total: ${formatINR(grandTotal)}*`);
  if (settings.gstNote) {
    lines.push(`_(${settings.gstNote})_`);
  }
  lines.push('');
  lines.push(`*Buyer Details:*`);
  lines.push(`Shop / Firm: ${buyer.shopName.trim() || 'Not specified'}`);
  lines.push(`Phone: ${buyer.phone.trim() || 'Not specified'}`);
  lines.push(`City / Address: ${buyer.cityAddress.trim() || 'Not specified'}`);
  lines.push('');
  lines.push(`Please confirm stock availability & final dispatch quote.`);

  return lines.join('\n');
}

export async function uploadCatalogImage(file: File, folder: 'products' | 'banners'): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
  const path =
    folder === 'products'
      ? `products/${Date.now()}-${safeName}`
      : `catalog/${folder}/${Date.now()}-${safeName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, {
    contentType: file.type || 'image/jpeg',
    cacheControl: 'public,max-age=31536000,immutable',
  });
  return getDownloadURL(storageRef);
}

export function getStorageUploadErrorMessage(error: unknown): string {
  const err = error as { code?: string; message?: string } | null;
  const code = err?.code || '';

  switch (code) {
    case 'storage/unauthorized':
      return 'Permission denied (storage/unauthorized). In Firebase Console (h21-cables) → Storage → Rules, allow signed-in admin users to write to /products/{fileName}.';
    case 'storage/unauthenticated':
      return 'Session expired (storage/unauthenticated). Please sign in to the Admin Panel again before uploading.';
    case 'storage/bucket-not-found':
      return 'Storage bucket not found (storage/bucket-not-found). Enable Firebase Storage in your h21-cables Firebase Console.';
    case 'storage/project-not-found':
      return 'Firebase project not found (storage/project-not-found). Verify your h21-cables configuration.';
    case 'storage/quota-exceeded':
      return 'Firebase Storage quota exceeded (storage/quota-exceeded). Free up space or upgrade the Storage plan.';
    case 'storage/retry-limit-exceeded':
      return 'Upload timed out (storage/retry-limit-exceeded). Check your internet connection and try again.';
    case 'storage/canceled':
      return 'Image upload was canceled (storage/canceled).';
    case 'storage/invalid-argument':
      return 'Invalid image file (storage/invalid-argument). Please select another JPG, PNG, or WebP photo.';
    default: {
      const detail = code ? ` (${code})` : err?.message ? `: ${err.message}` : '';
      return `Firebase Storage upload failed${detail}. Verify Storage is enabled and rules allow uploads for h21-cables.`;
    }
  }
}

// Strict payload builders matching firestore.rules schemas verbatim
function buildCategoryPayload(cat: Omit<Category, 'id' | 'updatedAt'>) {
  const payload: Record<string, unknown> = {
    name: clamp(cat.name, LIMITS.CATEGORY_NAME_MAX),
    slug: slugify(cat.slug || cat.name),
    order: Math.max(0, Math.min(9999, Math.round(Number(cat.order) || 0))),
    visible: Boolean(cat.visible),
    updatedAt: serverTimestamp(),
  };
  const desc = clamp(cat.description, LIMITS.CATEGORY_DESC_MAX);
  if (desc) payload.description = desc;
  return payload;
}

function buildProductPayload(prod: Omit<Product, 'id' | 'updatedAt'>) {
  const cleanSku = (prod.sku || 'H21-001')
    .trim()
    .replace(/[^A-Za-z0-9_\-\/]/g, '-')
    .slice(0, LIMITS.PRODUCT_SKU_MAX);

  const cleanSpecs = (prod.specs || [])
    .map((s) => clamp(s, LIMITS.PRODUCT_SPEC_ITEM_MAX))
    .filter(Boolean)
    .slice(0, LIMITS.PRODUCT_SPECS_MAX);

  const cleanTiers: BulkTier[] = (prod.bulkTiers || [])
    .filter((t) => Number(t.minQty) >= 1 && Number(t.price) >= 0)
    .map((t) => ({
      minQty: Math.round(Number(t.minQty)),
      price: Number(Number(t.price).toFixed(2)),
    }))
    .sort((a, b) => a.minQty - b.minQty)
    .slice(0, LIMITS.PRODUCT_BULK_TIERS_MAX);

  const payload: Record<string, unknown> = {
    name: clamp(prod.name, LIMITS.PRODUCT_NAME_MAX),
    sku: cleanSku || 'H21-ITEM',
    categoryId: clamp(prod.categoryId, 128),
    price: Math.max(0, Math.min(1000000, Number(Number(prod.price || 0).toFixed(2)))),
    moq: Math.max(1, Math.min(100000, Math.round(Number(prod.moq) || 1))),
    unit: ['pcs', 'box', 'carton'].includes(prod.unit) ? prod.unit : 'pcs',
    imageUrl: clamp(prod.imageUrl, LIMITS.PRODUCT_IMAGE_MAX),
    specs: cleanSpecs,
    stockStatus: ['in_stock', 'low_stock', 'out_of_stock'].includes(prod.stockStatus)
      ? prod.stockStatus
      : 'in_stock',
    bulkTiers: cleanTiers,
    featured: Boolean(prod.featured),
    order: Math.max(0, Math.min(9999, Math.round(Number(prod.order) || 0))),
    updatedAt: serverTimestamp(),
  };

  const len = clamp(prod.length, LIMITS.PRODUCT_LENGTH_MAX);
  if (len) payload.length = len;
  const war = clamp(prod.warranty, LIMITS.PRODUCT_WARRANTY_MAX);
  if (war) payload.warranty = war;
  const desc = clamp(prod.description, LIMITS.PRODUCT_DESC_MAX);
  if (desc) payload.description = desc;

  return payload;
}

export function getBannerDesktopImage(banner: Partial<Banner>): string {
  return (
    banner.desktopImageUrl?.trim() ||
    banner.desktopImage?.trim() ||
    banner.mobileImageUrl?.trim() ||
    banner.mobileImage?.trim() ||
    ''
  );
}

export function getBannerMobileImage(banner: Partial<Banner>): string {
  return (
    banner.mobileImageUrl?.trim() ||
    banner.mobileImage?.trim() ||
    banner.desktopImageUrl?.trim() ||
    banner.desktopImage?.trim() ||
    ''
  );
}

export function getSafeBannerLink(banner: Partial<Banner>): string {
  const raw = (banner.linkUrl ?? '').trim();
  if (!raw) return '';
  if (raw.startsWith('#')) return raw;
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function buildBannerPayload(banner: Omit<Banner, 'id' | 'updatedAt'>) {
  const desktop = clamp(
    banner.desktopImageUrl || banner.desktopImage || banner.mobileImageUrl || banner.mobileImage,
    LIMITS.PRODUCT_IMAGE_MAX
  );
  const mobile = clamp(banner.mobileImageUrl || banner.mobileImage, LIMITS.PRODUCT_IMAGE_MAX);
  const linkUrl = clamp(banner.linkUrl, LIMITS.BANNER_LINK_MAX);

  const payload: Record<string, unknown> = {
    title: clamp(banner.title, LIMITS.BANNER_TITLE_MAX) || 'Banner',
    desktopImageUrl: desktop,
    order: Math.max(0, Math.min(99, Math.round(Number(banner.order) || 0))),
    active: Boolean(banner.active),
    updatedAt: serverTimestamp(),
  };
  const subtitle = clamp(banner.subtitle, LIMITS.BANNER_SUBTITLE_MAX);
  if (subtitle) payload.subtitle = subtitle;
  const ctaText = clamp(banner.ctaText, LIMITS.BANNER_CTA_TEXT_MAX);
  if (ctaText) payload.ctaText = ctaText;
  const ctaTarget = clamp(banner.ctaTarget, LIMITS.BANNER_CTA_TARGET_MAX);
  if (ctaTarget) payload.ctaTarget = ctaTarget;
  if (linkUrl) payload.linkUrl = linkUrl;
  if (mobile) payload.mobileImageUrl = mobile;

  return payload;
}

function buildSettingsPayload(s: BusinessSettings) {
  const intervalRaw = Number(s.bannerIntervalSeconds ?? 4);
  const intervalSeconds = Number.isFinite(intervalRaw)
    ? Math.max(3, Math.min(10, Math.round(intervalRaw)))
    : 4;

  const payload: Record<string, unknown> = {
    businessName: clamp(s.businessName, LIMITS.BUSINESS_NAME_MAX) || 'H21 Cable Factory',
    shortName: clamp(s.shortName, LIMITS.SHORT_NAME_MAX) || 'H21 Cables',
    tagline: clamp(s.tagline, LIMITS.TAGLINE_MAX),
    phone: clamp(s.phone, LIMITS.PHONE_MAX),
    whatsapp: clamp(s.whatsapp, LIMITS.PHONE_MAX),
    autoSlideBanners: Boolean(s.autoSlideBanners),
    bannerIntervalSeconds: intervalSeconds,
    updatedAt: serverTimestamp(),
  };

  const domain = clamp(s.domain, LIMITS.DOMAIN_MAX);
  if (domain) payload.domain = domain;
  const ownerName = clamp(s.ownerName, LIMITS.OWNER_NAME_MAX);
  if (ownerName) payload.ownerName = ownerName;
  const description = clamp(s.description, LIMITS.BUSINESS_DESC_MAX);
  if (description) payload.description = description;
  const address = clamp(s.address, LIMITS.ADDRESS_MAX);
  if (address) payload.address = address;
  const workingHours = clamp(s.workingHours, LIMITS.HOURS_MAX);
  if (workingHours) payload.workingHours = workingHours;
  const gstNote = clamp(s.gstNote, LIMITS.GST_NOTE_MAX);
  if (gstNote) payload.gstNote = gstNote;
  const mapsLink = clamp(s.mapsLink, LIMITS.MAPS_LINK_MAX);
  if (mapsLink) payload.mapsLink = mapsLink;

  if (typeof s.latitude === 'number' && Number.isFinite(s.latitude) && s.latitude >= -90 && s.latitude <= 90) {
    payload.latitude = Number(s.latitude.toFixed(6));
  }
  if (typeof s.longitude === 'number' && Number.isFinite(s.longitude) && s.longitude >= -180 && s.longitude <= 180) {
    payload.longitude = Number(s.longitude.toFixed(6));
  }

  return payload;
}

export async function saveCategory(cat: Category): Promise<void> {
  const path = `categories/${cat.id}`;
  try {
    await setDoc(doc(db, 'categories', cat.id), buildCategoryPayload(cat));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCategory(id: string): Promise<void> {
  const path = `categories/${id}`;
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveProduct(prod: Product): Promise<void> {
  const path = `products/${prod.id}`;
  try {
    const catRef = doc(db, 'categories', prod.categoryId);
    const catSnap = await getDoc(catRef);
    if (!catSnap.exists()) {
      const defaultCat = DEFAULT_CATEGORIES.find((c) => c.id === prod.categoryId);
      if (defaultCat) {
        await setDoc(catRef, buildCategoryPayload(defaultCat));
      }
    }
    await setDoc(doc(db, 'products', prod.id), buildProductPayload(prod));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeProduct(id: string): Promise<void> {
  const path = `products/${id}`;
  try {
    await deleteDoc(doc(db, 'products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBanner(banner: Banner): Promise<void> {
  const path = `banners/${banner.id}`;
  try {
    await setDoc(doc(db, 'banners', banner.id), buildBannerPayload(banner));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeBanner(id: string): Promise<void> {
  const path = `banners/${id}`;
  try {
    await deleteDoc(doc(db, 'banners', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBusinessSettings(settings: BusinessSettings): Promise<void> {
  const path = 'businessSettings/default';
  try {
    await setDoc(doc(db, 'businessSettings', 'default'), buildSettingsPayload(settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Explicit one-time admin action to seed the starter H21 Cable Factory data into Firestore.
 * Commits categories first so referential integrity rules on products pass immediately.
 */
export async function seedStarterCatalogToCloud(): Promise<void> {
  try {
    const catBatch = writeBatch(db);
    for (const cat of DEFAULT_CATEGORIES) {
      catBatch.set(doc(db, 'categories', cat.id), buildCategoryPayload(cat));
    }
    catBatch.set(doc(db, 'businessSettings', 'default'), buildSettingsPayload(DEFAULT_BUSINESS_SETTINGS));
    await catBatch.commit();

    const prodBatch = writeBatch(db);
    for (const prod of DEFAULT_PRODUCTS) {
      prodBatch.set(doc(db, 'products', prod.id), buildProductPayload(prod));
    }
    for (const banner of DEFAULT_BANNERS) {
      prodBatch.set(doc(db, 'banners', banner.id), buildBannerPayload(banner));
    }
    await prodBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'starter_seed');
  }
}
