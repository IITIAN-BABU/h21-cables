import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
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
import { db, handleFirestoreError, OperationType } from './firebase';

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

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

export function getSafeHttpUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function getSafeImageUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return trimmed;
  }
  if (/^data:image\/(webp|jpeg|jpg|png|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return getSafeHttpUrl(trimmed);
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
  const safeMapsLink = getSafeHttpUrl(settings.mapsLink);
  if (safeMapsLink) {
    return safeMapsLink;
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
  let hasPricedItem = false;
  items.forEach((item, idx) => {
    const unitRate = getEffectiveUnitPrice(item.product, item.quantity);
    const title = item.product.name.trim() || item.product.sku.trim() || 'Product Item';
    const sku = item.product.sku.trim();
    const linesForItem: string[] = [`${idx + 1}. *${title}*`];
    if (sku && sku !== title) {
      linesForItem.push(`   Model: ${sku}`);
    }
    if (unitRate > 0) {
      const subtotal = unitRate * item.quantity;
      grandTotal += subtotal;
      hasPricedItem = true;
      linesForItem.push(
        `   Qty: ${item.quantity} ${item.product.unit} × ${formatINR(unitRate)} = *${formatINR(subtotal)}*`
      );
    } else {
      linesForItem.push(`   Qty: ${item.quantity} ${item.product.unit}`);
    }
    lines.push(...linesForItem);
  });

  lines.push(`--------------------------------`);
  if (hasPricedItem) {
    lines.push(`*Estimated Total: ${formatINR(grandTotal)}*`);
    if (settings.gstNote) {
      lines.push(`_(${settings.gstNote})_`);
    }
  } else {
    lines.push(`_Please share latest wholesale pricing for these items._`);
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
  const cleanSku = (prod.sku || '')
    .trim()
    .replace(/[^A-Za-z0-9_\-\/]/g, '-')
    .slice(0, LIMITS.PRODUCT_SKU_MAX);

  const cleanSpecs = (prod.specs || [])
    .map((s) => clamp(s, LIMITS.PRODUCT_SPEC_ITEM_MAX))
    .filter(Boolean)
    .slice(0, LIMITS.PRODUCT_SPECS_MAX);

  const cleanTiers: BulkTier[] = (prod.bulkTiers || [])
    .filter((t) => Number(t.minQty) >= 1 && Number(t.price) > 0)
    .map((t) => ({
      minQty: Math.round(Number(t.minQty)),
      price: Number(Number(t.price).toFixed(2)),
    }))
    .sort((a, b) => a.minQty - b.minQty)
    .slice(0, LIMITS.PRODUCT_BULK_TIERS_MAX);

  const safePrice = Number(prod.price);
  const clampedPrice = Number.isFinite(safePrice) && safePrice > 0
    ? Math.min(1000000, Number(safePrice.toFixed(2)))
    : 0;

  const safeMoq = Number(prod.moq);
  const clampedMoq = Number.isFinite(safeMoq) && safeMoq >= 1
    ? Math.min(100000, Math.round(safeMoq))
    : 1;

  const payload: Record<string, unknown> = {
    name: clamp(prod.name, LIMITS.PRODUCT_NAME_MAX),
    sku: cleanSku,
    categoryId: clamp(prod.categoryId, 128),
    price: clampedPrice,
    moq: clampedMoq,
    unit: ['pcs', 'box', 'carton'].includes(prod.unit) ? prod.unit : 'pcs',
    imageUrl: getSafeImageUrl(prod.imageUrl).slice(0, LIMITS.PRODUCT_IMAGE_MAX),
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
  return getSafeImageUrl(
    banner.desktopImageUrl?.trim() ||
      banner.desktopImage?.trim() ||
      banner.mobileImageUrl?.trim() ||
      banner.mobileImage?.trim() ||
      ''
  );
}

export function getBannerMobileImage(banner: Partial<Banner>): string {
  return getSafeImageUrl(
    banner.mobileImageUrl?.trim() ||
      banner.mobileImage?.trim() ||
      banner.desktopImageUrl?.trim() ||
      banner.desktopImage?.trim() ||
      ''
  );
}

export function getSafeBannerLink(banner: Partial<Banner>): string {
  const raw = (banner.linkUrl ?? '').trim();
  if (!raw || CONTROL_CHARS_RE.test(raw)) return '';
  if (raw.startsWith('#')) return raw;
  if (raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\')) return raw;
  return getSafeHttpUrl(raw);
}

function buildBannerPayload(banner: Omit<Banner, 'id' | 'updatedAt'>) {
  const desktopRaw = (
    banner.desktopImageUrl ||
    banner.desktopImage ||
    banner.mobileImageUrl ||
    banner.mobileImage ||
    ''
  ).trim();
  const mobileRaw = (banner.mobileImageUrl || banner.mobileImage || '').trim();

  if (desktopRaw.length > LIMITS.BANNER_DESKTOP_IMAGE_MAX) {
    throw new Error(
      'Desktop banner image exceeds the safe Firestore size limit (250 KB compressed). Please upload a smaller image or use an HTTPS URL.'
    );
  }
  if (mobileRaw.length > LIMITS.BANNER_MOBILE_IMAGE_MAX) {
    throw new Error(
      'Mobile banner image exceeds the safe Firestore size limit (150 KB compressed). Please upload a smaller image or use an HTTPS URL.'
    );
  }

  const desktop = getSafeImageUrl(desktopRaw);
  const mobile = getSafeImageUrl(mobileRaw);
  const linkUrl = getSafeBannerLink({ linkUrl: clamp(banner.linkUrl, LIMITS.BANNER_LINK_MAX) });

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
  const mapsLink = getSafeHttpUrl(clamp(s.mapsLink, LIMITS.MAPS_LINK_MAX));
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

export const PRODUCT_LIMIT_MESSAGE = `Maximum limit of ${LIMITS.PRODUCT_COUNT_MAX} products reached. Delete an existing product to add a new one.`;

export class ProductLimitError extends Error {
  constructor() {
    super(PRODUCT_LIMIT_MESSAGE);
    this.name = 'ProductLimitError';
  }
}

export async function getProductCount(): Promise<number> {
  const snap = await getCountFromServer(collection(db, 'products'));
  return snap.data().count;
}

export async function saveProduct(
  prod: Product,
  options?: { isNew?: boolean }
): Promise<void> {
  const path = `products/${prod.id}`;
  try {
    const prodRef = doc(db, 'products', prod.id);
    const shouldCheckLimit =
      options?.isNew === true
        ? true
        : options?.isNew === false
        ? false
        : !(await getDoc(prodRef)).exists();

    if (shouldCheckLimit) {
      const currentCount = await getProductCount();
      if (currentCount >= LIMITS.PRODUCT_COUNT_MAX) {
        throw new ProductLimitError();
      }
    }

    if (prod.categoryId) {
      const catRef = doc(db, 'categories', prod.categoryId);
      const catSnap = await getDoc(catRef);
      if (!catSnap.exists()) {
        const defaultCat = DEFAULT_CATEGORIES.find((c) => c.id === prod.categoryId);
        if (defaultCat) {
          await setDoc(catRef, buildCategoryPayload(defaultCat));
        }
      }
    }
    await setDoc(prodRef, buildProductPayload(prod));
  } catch (error) {
    if (error instanceof ProductLimitError) {
      throw error;
    }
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
