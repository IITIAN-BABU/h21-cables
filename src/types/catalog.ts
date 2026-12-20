export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type ProductUnit = 'pcs' | 'box' | 'carton';

export interface BulkTier {
  minQty: number;
  price: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  order: number;
  visible: boolean;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  categoryId: string;
  price: number;
  moq: number;
  unit: ProductUnit;
  imageUrl: string;
  length?: string;
  warranty?: string;
  description?: string;
  specs: string[];
  stockStatus: StockStatus;
  bulkTiers: BulkTier[];
  featured: boolean;
  order: number;
  updatedAt?: unknown;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  ctaText?: string;
  ctaTarget?: string;
  linkUrl?: string;
  desktopImageUrl: string;
  mobileImageUrl?: string;
  /** @deprecated Legacy alias supported when reading older Firestore documents */
  desktopImage?: string;
  /** @deprecated Legacy alias supported when reading older Firestore documents */
  mobileImage?: string;
  order: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface BusinessSettings {
  businessName: string;
  shortName: string;
  tagline: string;
  domain?: string;
  ownerName?: string;
  description?: string;
  phone: string;
  whatsapp: string;
  address?: string;
  workingHours?: string;
  gstNote?: string;
  latitude?: number;
  longitude?: number;
  mapsLink?: string;
  autoSlideBanners: boolean;
  bannerIntervalSeconds?: number;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface BuyerDetails {
  shopName: string;
  phone: string;
  cityAddress: string;
}

// Blueprint validation constants synced with firestore.rules
export const LIMITS = {
  CATEGORY_NAME_MAX: 60,
  CATEGORY_SLUG_MAX: 60,
  CATEGORY_DESC_MAX: 160,
  PRODUCT_NAME_MAX: 120,
  PRODUCT_SKU_MAX: 40,
  PRODUCT_IMAGE_MAX: 200000,
  PRODUCT_LENGTH_MAX: 40,
  PRODUCT_WARRANTY_MAX: 60,
  PRODUCT_DESC_MAX: 800,
  PRODUCT_SPECS_MAX: 6,
  PRODUCT_SPEC_ITEM_MAX: 60,
  PRODUCT_BULK_TIERS_MAX: 5,
  PRODUCT_COUNT_MAX: 50,
  BANNER_TITLE_MAX: 100,
  BANNER_SUBTITLE_MAX: 200,
  BANNER_CTA_TEXT_MAX: 40,
  BANNER_CTA_TARGET_MAX: 120,
  BANNER_LINK_MAX: 500,
  BANNER_DESKTOP_IMAGE_MAX: 400000,
  BANNER_MOBILE_IMAGE_MAX: 250000,
  IMAGE_URL_INPUT_MAX: 1000,
  BANNER_COUNT_MAX: 6,
  BUSINESS_NAME_MAX: 100,
  SHORT_NAME_MAX: 30,
  TAGLINE_MAX: 120,
  DOMAIN_MAX: 60,
  OWNER_NAME_MAX: 80,
  BUSINESS_DESC_MAX: 800,
  PHONE_MAX: 25,
  ADDRESS_MAX: 300,
  HOURS_MAX: 120,
  GST_NOTE_MAX: 160,
  MAPS_LINK_MAX: 500,
} as const;

export const PATTERNS = {
  ID: /^[a-zA-Z0-9_\-]+$/,
  SLUG: /^[a-z0-9\-]+$/,
  SKU: /^[A-Za-z0-9_\-\/]+$/,
} as const;
