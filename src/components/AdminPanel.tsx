import React, { useState } from 'react';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  FolderKanban,
  Image as ImageIcon,
  LogOut,
  Package,
  Settings,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { seedStarterCatalogToCloud } from '../lib/catalogService';
import {
  ADMIN_OWNER_EMAIL,
  Banner,
  BusinessSettings,
  Category,
  Product,
} from '../types/catalog';
import { AdminBannersTab } from './admin/AdminBannersTab';
import { AdminBusinessTab } from './admin/AdminBusinessTab';
import { AdminCategoriesTab } from './admin/AdminCategoriesTab';
import { AdminProductsTab } from './admin/AdminProductsTab';

interface AdminPanelProps {
  user: User | null;
  authReady: boolean;
  isAuthorizedAdmin: boolean;
  isCloudSeeded: boolean;
  categories: Category[];
  products: Product[];
  banners: Banner[];
  settings: BusinessSettings;
  onBack: () => void;
}

type AdminTab = 'products' | 'categories' | 'banners' | 'business';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  authReady,
  isAuthorizedAdmin,
  isCloudSeeded,
  categories,
  products,
  banners,
  settings,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [signingIn, setSigningIn] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const notify = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 4500);
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      notify('Sign-in was cancelled or blocked. Please allow popups and try again.', 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSeedCloud = async () => {
    setSeeding(true);
    try {
      await seedStarterCatalogToCloud();
      notify('Starter data cable catalog saved to Firebase Firestore.');
    } catch {
      notify('Failed to initialize catalog in Firestore. Check permissions and try again.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const productCounts = products.reduce<Record<string, number>>((acc, p) => {
    acc[p.categoryId] = (acc[p.categoryId] || 0) + 1;
    return acc;
  }, {});

  // Loading auth state
  if (!authReady) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center text-sm text-slate-500">
        Checking admin session...
      </div>
    );
  }

  // Not signed in
  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-20">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Catalog
        </button>
        <div className="bg-white border border-slate-200 rounded-2xl p-7 text-center shadow-xs">
          <div className="mx-auto w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-4">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Owner Admin Panel</h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Sign in with your authorized Google account to manage categories, products, banners, wholesale pricing, and lock your live factory GPS location.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="mt-6 w-full h-12 px-5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-blue-900 disabled:bg-slate-400 transition-colors"
          >
            {signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
          </button>
        </div>
      </div>
    );
  }

  // Signed in but unauthorized
  if (!isAuthorizedAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-7 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-900">Access Restricted</h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            You are signed in as <strong className="text-slate-900">{user.email}</strong>, which is not authorized to edit {settings.businessName}. Please sign in with the owner account ({ADMIN_OWNER_EMAIL}).
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-4 h-10 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Back to Catalog
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="px-4 h-10 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
            >
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'products', label: `Products (${products.length})`, icon: <Package className="w-4 h-4" /> },
    { id: 'categories', label: `Categories (${categories.length})`, icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'banners', label: `Banners (${banners.length})`, icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'business', label: 'Business & GPS', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center justify-center shrink-0"
            aria-label="Back to catalog"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
              {settings.businessName} — Admin
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed in as {user.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => signOut(auth)}
          className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      {/* One-time starter cloud seed banner */}
      {!isCloudSeeded && (
        <div className="mt-6 bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-amber-950">Initialize Your Cloud Catalog</h2>
            <p className="text-xs text-amber-900/80 leading-relaxed max-w-2xl">
              Your storefront is currently displaying the starter data cable preview. Click once to save the 5 data cable categories, 4 sample products, 2 banners, and business profile to Firebase Firestore so you can edit everything live.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedCloud}
            className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 disabled:bg-slate-400 transition-colors whitespace-nowrap shrink-0"
          >
            <CloudUpload className="w-4 h-4" />
            <span>{seeding ? 'Saving to Firestore...' : 'Save Starter Catalog to Cloud'}</span>
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg flex items-center gap-2 max-w-[92vw] ${
            toast.type === 'error'
              ? 'bg-rose-700 text-white'
              : 'bg-slate-900 text-white'
          }`}
        >
          {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="mt-6 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap border-b-2 transition-colors shrink-0 ${
              activeTab === t.id
                ? 'border-blue-900 text-blue-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Active Tab Content */}
      <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6">
        {activeTab === 'products' && (
          <AdminProductsTab
            products={products}
            categories={categories}
            isCloudReady={isCloudSeeded}
            onNotify={notify}
          />
        )}
        {activeTab === 'categories' && (
          <AdminCategoriesTab
            categories={categories}
            productCounts={productCounts}
            isCloudReady={isCloudSeeded}
            onNotify={notify}
          />
        )}
        {activeTab === 'banners' && (
          <AdminBannersTab
            banners={banners}
            settings={settings}
            isCloudReady={isCloudSeeded}
            onNotify={notify}
          />
        )}
        {activeTab === 'business' && (
          <AdminBusinessTab
            settings={settings}
            isCloudReady={isCloudSeeded}
            onNotify={notify}
          />
        )}
      </div>
    </div>
  );
};
