import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import { Search, ShoppingBag, X } from 'lucide-react';
import { AboutLocationSection } from './components/AboutLocationSection';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { Header } from './components/Header';
import { HeroCarousel } from './components/HeroCarousel';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ProductCard } from './components/ProductCard';
import { ProductZoomModal } from './components/ProductZoomModal';
import {
  DEFAULT_BANNERS,
  DEFAULT_BUSINESS_SETTINGS,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
} from './data/defaultCatalog';
import { formatINR, getEffectiveUnitPrice } from './lib/catalogService';
import { auth, db, testConnection } from './lib/firebase';
import {
  Banner,
  BusinessSettings,
  CartItem,
  Category,
  Product,
} from './types/catalog';

const CART_STORAGE_KEY = 'h21_wholesale_cart';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);

  const [cloudCategories, setCloudCategories] = useState<Category[] | null>(null);
  const [cloudProducts, setCloudProducts] = useState<Product[] | null>(null);
  const [cloudBanners, setCloudBanners] = useState<Banner[] | null>(null);
  const [cloudSettings, setCloudSettings] = useState<BusinessSettings | null>(null);
  const [cloudPermissionIssue, setCloudPermissionIssue] = useState(false);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [zoomProduct, setZoomProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [isAdminView, setIsAdminView] = useState(false);
  const [mobileTab, setMobileTab] = useState<'catalog' | 'categories' | 'factory'>('catalog');
  const [cartNotice, setCartNotice] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Cart persisted in localStorage
  const [cart, setCart] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  // Startup connectivity check + Auth listener (Email/Password admin users)
  useEffect(() => {
    void testConnection();
    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setIsAuthorizedAdmin(Boolean(nextUser));
      setAuthReady(true);
    });
    return unsubAuth;
  }, []);

  // Realtime Firestore listeners (public catalog collections, bounded with limit)
  useEffect(() => {
    const handleSnapshotIssue = (err: { code?: string; message?: string }) => {
      if (err?.code === 'permission-denied' || err?.code === 'unauthenticated') {
        setCloudPermissionIssue(true);
      }
    };

    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), limit(50)),
      (snap) => {
        setCloudPermissionIssue(false);
        const list: Category[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<Category, 'id'>),
          id: d.id,
        }));
        setCloudCategories(list);
      },
      (err) => {
        handleSnapshotIssue(err);
        setCloudCategories([]);
      }
    );

    const unsubProds = onSnapshot(
      query(collection(db, 'products'), limit(150)),
      (snap) => {
        setCloudPermissionIssue(false);
        const list: Product[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<Product, 'id'>),
          id: d.id,
        }));
        setCloudProducts(list);
      },
      (err) => {
        handleSnapshotIssue(err);
        setCloudProducts([]);
      }
    );

    const unsubBanners = onSnapshot(
      query(collection(db, 'banners'), limit(10)),
      (snap) => {
        setCloudPermissionIssue(false);
        const list: Banner[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<Banner, 'id'>),
          id: d.id,
        }));
        setCloudBanners(list);
      },
      (err) => {
        handleSnapshotIssue(err);
        setCloudBanners([]);
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'businessSettings', 'default'),
      (snap) => {
        setCloudPermissionIssue(false);
        if (snap.exists()) {
          setCloudSettings(snap.data() as BusinessSettings);
        } else {
          setCloudSettings(null);
        }
      },
      (err) => {
        handleSnapshotIssue(err);
        setCloudSettings(null);
      }
    );

    return () => {
      unsubCats();
      unsubProds();
      unsubBanners();
      unsubSettings();
    };
  }, []);

  // Determine whether Firestore has any saved records yet
  const isCloudSeeded = Boolean(
    cloudSettings ||
      (cloudCategories && cloudCategories.length > 0) ||
      (cloudProducts && cloudProducts.length > 0) ||
      (cloudBanners && cloudBanners.length > 0)
  );

  // Active data: loads live from Firestore collections, falling back to starter sample data when empty
  const categories = useMemo(
    () =>
      (cloudCategories && cloudCategories.length > 0
        ? cloudCategories
        : isCloudSeeded
        ? []
        : DEFAULT_CATEGORIES
      ).sort((a, b) => a.order - b.order),
    [cloudCategories, isCloudSeeded]
  );

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.visible),
    [categories]
  );

  const products = useMemo(
    () =>
      (cloudProducts && cloudProducts.length > 0
        ? cloudProducts
        : isCloudSeeded
        ? []
        : DEFAULT_PRODUCTS
      ).sort((a, b) => a.order - b.order),
    [cloudProducts, isCloudSeeded]
  );

  const banners = useMemo(
    () =>
      (cloudBanners && cloudBanners.length > 0
        ? cloudBanners
        : isCloudSeeded
        ? []
        : DEFAULT_BANNERS
      ).sort((a, b) => a.order - b.order),
    [cloudBanners, isCloudSeeded]
  );

  const settings = cloudSettings || DEFAULT_BUSINESS_SETTINGS;

  const categoryNameMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  // Filtered product listing
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      const catName = (categoryNameMap[p.categoryId] || '').toLowerCase();
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        catName.includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.specs || []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [products, selectedCategoryId, searchQuery, categoryNameMap]);

  // Cart items resolved against live product prices
  const cartItems: CartItem[] = useMemo(() => {
    return Object.entries(cart)
      .map(([productId, qty]) => {
        const product = products.find((p) => p.id === productId);
        if (!product) return null;
        const safeMoq =
          Number.isFinite(product.moq) && product.moq >= 1 ? Math.round(product.moq) : 1;
        return { product, quantity: Math.max(safeMoq, qty) };
      })
      .filter((item): item is CartItem => item !== null);
  }, [cart, products]);

  const cartTotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + getEffectiveUnitPrice(item.product, item.quantity) * item.quantity,
        0
      ),
    [cartItems]
  );

  const handleAddToOrder = (product: Product, qty: number) => {
    const safeMoq =
      Number.isFinite(product.moq) && product.moq >= 1 ? Math.round(product.moq) : 1;
    const safeQty = Math.max(safeMoq, qty);
    const label = product.sku?.trim() || product.name?.trim() || 'item';
    setCart((prev) => ({
      ...prev,
      [product.id]: safeQty,
    }));
    const msg = `Added ${safeQty} ${product.unit} of ${label} to order`;
    setCartNotice(msg);
    window.setTimeout(() => {
      setCartNotice((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const handleUpdateCartQty = (productId: string, qty: number) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const safeMoq = Number.isFinite(prod.moq) && prod.moq >= 1 ? Math.round(prod.moq) : 1;
    setCart((prev) => ({
      ...prev,
      [productId]: Math.max(safeMoq, qty),
    }));
  };

  const handleRemoveCartItem = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setCart((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    if (prod) {
      const label = prod.sku?.trim() || prod.name?.trim() || 'item';
      const msg = `Removed ${label} from order`;
      setCartNotice(msg);
      window.setTimeout(() => {
        setCartNotice((curr) => (curr === msg ? null : curr));
      }, 2200);
    }
  };

  const handleClearCart = () => setCart({});

  const handleHeroCta = (target?: string) => {
    if (target && target.startsWith('#')) {
      document.getElementById(target.slice(1))?.scrollIntoView({ behavior: 'smooth' });
    } else {
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        settings={settings}
        cartCount={cartItems.length}
        onOpenCart={() => {
          (document.activeElement as HTMLElement | null)?.blur?.();
          window.setTimeout(() => setCartOpen(true), 0);
        }}
        onOpenAdmin={() => {
          setIsAdminView(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        isAdminView={isAdminView}
        onBackToCatalog={() => setIsAdminView(false)}
      />

      <main className="flex-1">
        {isAdminView ? (
          <AdminPanel
            user={user}
            authReady={authReady}
            isAuthorizedAdmin={isAuthorizedAdmin}
            isCloudSeeded={isCloudSeeded}
            cloudPermissionIssue={cloudPermissionIssue}
            categories={categories}
            products={products}
            banners={banners}
            settings={settings}
            onBack={() => setIsAdminView(false)}
          />
        ) : (
          <>
            {/* Hero Banner Carousel */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
              <HeroCarousel
                banners={banners}
                autoSlide={settings.autoSlideBanners}
                intervalSeconds={settings.bannerIntervalSeconds ?? 4}
                onCtaClick={handleHeroCta}
              />
            </div>

            {/* Catalog Section */}
            <section
              id="catalog"
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 scroll-mt-16"
            >
              {/* Search & Title Row */}
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                    Wholesale Data Cable Catalog
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
                    {filteredProducts.length} {filteredProducts.length === 1 ? 'model' : 'models'} available · Direct factory rates in ₹ (INR)
                  </p>
                </div>

                {/* Smart Instant Search */}
                <div className="relative w-full lg:w-96">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search model code, Type-C, 65W, braided..."
                    className="w-full h-11 pl-10 pr-9 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-blue-900 transition-shadow"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Dynamic Category Filter Bar */}
              <div
                id="categories-bar"
                className="mt-5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 scroll-mt-20"
                role="tablist"
                aria-label="Product categories"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategoryId === 'all'}
                  onClick={() => setSelectedCategoryId('all')}
                  className={`px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategoryId === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  All Cables
                </button>
                {visibleCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategoryId === cat.id}
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      selectedCategoryId === cat.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {/* Product Grid */}
              {filteredProducts.length > 0 ? (
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      categoryName={categoryNameMap[product.categoryId]}
                      cartQuantity={cart[product.id] || 0}
                      onAddToOrder={handleAddToOrder}
                      onRemoveFromOrder={handleRemoveCartItem}
                      onUpdateCartQty={handleUpdateCartQty}
                      onZoom={setZoomProduct}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-10 text-center">
                  <p className="text-base font-bold text-slate-900">No matching cables found</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Try clearing your search or selecting &ldquo;All Cables&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategoryId('all');
                    }}
                    className="mt-4 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 transition-colors"
                  >
                    Show All Products
                  </button>
                </div>
              )}

              {/* Subtle Desktop Cart Strip when items exist */}
              {cartItems.length > 0 && (
                <div className="mt-8 bg-slate-900 text-white rounded-2xl p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-sm font-bold tabular-nums">
                        {cartItems.length} {cartItems.length === 1 ? 'model' : 'models'} in your bulk order
                        {cartTotal > 0 && (
                          <>
                            {' · Est. '}
                            <span className="font-mono text-emerald-300">{formatINR(cartTotal)}</span>
                          </>
                        )}
                      </p>
                      <p className="text-xs text-slate-300">
                        Open order summary to review MOQ quantities and send on WhatsApp.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="px-5 h-11 rounded-lg bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
                  >
                    Review & Send on WhatsApp
                  </button>
                </div>
              )}
            </section>

            {/* About Us & Live Location Section */}
            <AboutLocationSection settings={settings} />
          </>
        )}
      </main>

      {/* Clean Footer */}
      {!isAdminView && (
        <footer className="bg-slate-900 text-slate-300 pb-20 md:pb-8 pt-8 border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <div className="text-center sm:text-left">
              <p className="font-bold text-white">{settings.businessName}</p>
              <p className="text-slate-400 mt-0.5">
                {settings.tagline} · {settings.domain || 'h21.in'}
              </p>
            </div>
            <div className="flex items-center gap-5 text-slate-400">
              <button
                type="button"
                onClick={() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })}
                className="hover:text-white transition-colors"
              >
                Catalog
              </button>
              <button
                type="button"
                onClick={() => document.getElementById('location')?.scrollIntoView({ behavior: 'smooth' })}
                className="hover:text-white transition-colors"
              >
                Directions
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAdminView(true);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="hover:text-white transition-colors"
              >
                Admin Login
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Brief feedback toast on add-to-order */}
      {cartNotice && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-lg whitespace-nowrap">
          {cartNotice}
        </div>
      )}

      {/* Mobile Bottom Navigation & Quick Contact FABs */}
      {!isAdminView && (
        <MobileBottomNav
          settings={settings}
          cartCount={cartItems.length}
          activeTab={mobileTab}
          onGoHome={() => {
            setMobileTab('catalog');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onFocusCategories={() => {
            setMobileTab('categories');
            document.getElementById('categories-bar')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onOpenCart={() => setCartOpen(true)}
          onGoFactory={() => {
            setMobileTab('factory');
            document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
      )}

      {/* Zoom & Spec Modal */}
      <ProductZoomModal
        product={zoomProduct}
        categoryName={zoomProduct ? categoryNameMap[zoomProduct.categoryId] : undefined}
        onClose={() => setZoomProduct(null)}
        onAddToOrder={handleAddToOrder}
      />

      {/* Order / WhatsApp Checkout Drawer */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        settings={settings}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={handleClearCart}
      />
    </div>
  );
}
