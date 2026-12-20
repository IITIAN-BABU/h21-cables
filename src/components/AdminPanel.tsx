import React, { useState } from 'react';
import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  Eye,
  EyeOff,
  FolderKanban,
  Image as ImageIcon,
  Lock,
  LogOut,
  Mail,
  Package,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { seedStarterCatalogToCloud } from '../lib/catalogService';
import {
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
  cloudPermissionIssue?: boolean;
  categories: Category[];
  products: Product[];
  banners: Banner[];
  settings: BusinessSettings;
  onBack: () => void;
}

type AdminTab = 'products' | 'categories' | 'banners' | 'business';

function formatAuthError(code: string, rawMessage?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This admin account has been disabled in Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console (h21-cables).';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    default:
      return rawMessage || 'Sign-in failed. Please verify your Firebase Auth setup and credentials.';
  }
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  authReady,
  isAuthorizedAdmin,
  isCloudSeeded,
  cloudPermissionIssue = false,
  categories,
  products,
  banners,
  settings,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<{ message: string; code?: string } | null>(null);
  const [resetSent, setResetSent] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const notify = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 4500);
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setResetSent('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || password.length === 0) {
      setAuthError({ message: 'Please enter both your admin email and password.' });
      return;
    }

    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, password);
      setPassword('');
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      const rawMessage =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : '';
      setAuthError({
        code: code || undefined,
        message: formatAuthError(code, rawMessage),
      });
    } finally {
      setSigningIn(false);
    }
  };

  const handlePasswordReset = async () => {
    setAuthError(null);
    setResetSent('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setAuthError({ message: 'Enter your admin email address first, then click Forgot Password.' });
      return;
    }
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setResetSent(`Password reset link sent to ${trimmedEmail}.`);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      const rawMessage =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : '';
      setAuthError({
        code: code || undefined,
        message: formatAuthError(code, rawMessage),
      });
    }
  };

  const handleSeedCloud = async () => {
    if (!user || !isAuthorizedAdmin) return;
    setSeeding(true);
    try {
      await seedStarterCatalogToCloud();
      notify('Starter data cable catalog saved to Firebase Firestore (h21-cables).');
    } catch {
      notify(
        'Failed to save starter catalog. Check Firestore Rules in your h21-cables console.',
        'error'
      );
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

  // Not signed in -> Email/Password Login
  if (!user || !isAuthorizedAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Catalog
        </button>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-4">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">Admin Panel Login</h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              Sign in with your admin email and password to manage {settings.businessName}.
            </p>
          </div>

          <form onSubmit={handleEmailSignIn} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@h21.in"
                  className="w-full h-11 pl-10 pr-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-blue-900"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="text-[11px] font-semibold text-blue-900 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-11 pl-10 pr-11 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900 focus:border-blue-900"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowPassword((prev) => !prev);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5 space-y-1"
              >
                <p className="font-semibold">{authError.message}</p>
                {authError.code && (
                  <p className="font-mono text-[11px] text-rose-700">
                    Code: {authError.code}
                  </p>
                )}
              </div>
            )}

            {resetSent && (
              <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {resetSent}
              </p>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="w-full h-12 px-5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-blue-900 disabled:bg-slate-400 transition-colors"
            >
              {signingIn ? 'Signing in...' : 'Sign In to Admin Panel'}
            </button>
          </form>

          <p className="mt-5 text-[11px] text-center text-slate-500 leading-relaxed">
            Connected to Firebase project <span className="font-mono font-semibold text-slate-700">h21-cables</span>. Create authorized admin accounts in Firebase Authentication &rarr; Users.
          </p>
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
              Signed in as {user.email} · Project: <span className="font-mono">h21-cables</span>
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

      {/* Firestore rules permission notice */}
      {cloudPermissionIssue && (
        <div className="mt-6 bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-900 leading-relaxed">
          <strong className="font-bold">Firestore Rules Setup Needed:</strong> Your{' '}
          <span className="font-mono font-semibold">h21-cables</span> database denied catalog read access. Publish{' '}
          <span className="font-mono font-semibold">firestore.rules</span> inside Firebase Console &rarr; Firestore Database &rarr; Rules, then reload.
        </div>
      )}

      {/* One-time starter cloud seed banner */}
      {!isCloudSeeded && (
        <div className="mt-6 bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-amber-950">Firestore Database is Empty</h2>
            <p className="text-xs text-amber-900/80 leading-relaxed max-w-2xl">
              Your storefront is currently showing the 4 sample data cable products as a fallback. Click once to save the 5 data cable categories, 4 sample products, 2 hero banners, and default business profile directly into your <span className="font-mono font-semibold">h21-cables</span> Firestore database.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedCloud}
            className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-900 disabled:bg-slate-400 transition-colors whitespace-nowrap shrink-0"
          >
            <CloudUpload className="w-4 h-4" />
            <span>{seeding ? 'Saving to Firestore...' : 'Seed Starter Catalog'}</span>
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
            isCloudReady={Boolean(user && isAuthorizedAdmin)}
            onNotify={notify}
          />
        )}
        {activeTab === 'categories' && (
          <AdminCategoriesTab
            categories={categories}
            productCounts={productCounts}
            isCloudReady={Boolean(user && isAuthorizedAdmin)}
            onNotify={notify}
          />
        )}
        {activeTab === 'banners' && (
          <AdminBannersTab
            banners={banners}
            settings={settings}
            isCloudReady={Boolean(user && isAuthorizedAdmin)}
            onNotify={notify}
          />
        )}
        {activeTab === 'business' && (
          <AdminBusinessTab
            settings={settings}
            isCloudReady={Boolean(user && isAuthorizedAdmin)}
            onNotify={notify}
          />
        )}
      </div>
    </div>
  );
};
