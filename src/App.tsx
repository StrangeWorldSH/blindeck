import React, { useEffect, useMemo, useState } from 'react';
import { applyActionCode, onAuthStateChanged, reload, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  DollarSign,
  FolderKanban,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  ADMIN_EMAIL,
  Conversation,
  DEFAULT_PRICING,
  PricingConfig,
  ProjectRequest,
  UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthView, PENDING_PHONE_STORAGE_KEY } from './components/AuthView';
import { EmailVerificationView } from './components/EmailVerificationView';
import { OnboardingWizard } from './components/OnboardingWizard';
import { ClientHomeView } from './components/ClientHomeView';
import { NewRequestModal } from './components/NewRequestModal';
import { AdminRequestsView } from './components/AdminRequestsView';
import { AdminPricingView } from './components/AdminPricingView';
import { MessagesView } from './components/MessagesView';

type ActiveTab = 'home' | 'messages' | 'solicitudes' | 'pricing';

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const [pricing, setPricing] = useState<PricingConfig>(DEFAULT_PRICING);
  const [myRequests, setMyRequests] = useState<ProjectRequest[]>([]);
  const [myRequestsLoading, setMyRequestsLoading] = useState(true);

  const [adminRequests, setAdminRequests] = useState<ProjectRequest[]>([]);
  const [adminRequestsLoading, setAdminRequestsLoading] = useState(true);

  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [messageTarget, setMessageTarget] = useState<{
    uid: string;
    fullName: string;
    email: string;
  } | null>(null);

  const isAdmin = useMemo(
    () => Boolean(isEmailVerified && user?.email?.toLowerCase() === ADMIN_EMAIL),
    [user?.email, isEmailVerified]
  );

  // Handle Firebase email verification redirect link (?mode=verifyEmail&oobCode=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    if (mode === 'verifyEmail' && oobCode) {
      applyActionCode(auth, oobCode)
        .then(async () => {
          if (auth.currentUser) {
            await reload(auth.currentUser);
            await auth.currentUser.getIdToken(true);
            setIsEmailVerified(Boolean(auth.currentUser.emailVerified));
          } else {
            setAuthNotice('Tu correo ha sido verificado. Ahora puedes iniciar sesión.');
          }
        })
        .catch(() => {
          setAuthNotice('El enlace de verificación ya fue usado o expiró.');
        })
        .finally(() => {
          window.history.replaceState({}, document.title, window.location.pathname);
        });
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setIsEmailVerified(Boolean(firebaseUser?.emailVerified));
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setProfileLoading(false);
        setMyRequests([]);
        setAdminRequests([]);
        setUnreadMessagesCount(0);
        setActiveTab('home');
      }
    });
    return unsub;
  }, []);

  // Load or bootstrap user profile once verified
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) {
      setProfileLoading(false);
      return;
    }

    let cancelled = false;
    setProfileLoading(true);
    const userPath = `users/${user.uid}`;

    const initProfile = async () => {
      try {
        const ref = doc(db, 'users', user.uid);
        const snap = await getDoc(ref);
        if (cancelled) return;
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          const email = (user.email || '').toLowerCase();
          let savedPhone = '';
          try {
            const raw = localStorage.getItem(PENDING_PHONE_STORAGE_KEY);
            if (raw) {
              const parsed = JSON.parse(raw) as { email?: string; phone?: string };
              if (parsed.email === email && parsed.phone) {
                savedPhone = parsed.phone.slice(0, 30);
                localStorage.removeItem(PENDING_PHONE_STORAGE_KEY);
              }
            }
          } catch {
            // ignore storage errors
          }

          const newProfile: UserProfile = {
            uid: user.uid,
            fullName: user.displayName?.trim() || email.split('@')[0] || 'Usuario',
            email,
            phone: savedPhone,
            role: email === ADMIN_EMAIL ? 'admin' : 'user',
            accountType: 'pendiente',
            subjectOrYear: '',
            preferredDeliverables: '',
            onboardingCompleted: false,
          };
          await setDoc(ref, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) {
            setProfile(newProfile);
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, userPath);
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    };

    void initProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, isEmailVerified]);

  // Subscribe to pricing config
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) return;
    const unsub = onSnapshot(
      doc(db, 'settings', 'pricing'),
      (snap) => {
        if (snap.exists()) {
          setPricing(snap.data() as PricingConfig);
        } else {
          setPricing(DEFAULT_PRICING);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/pricing')
    );
    return unsub;
  }, [authReady, user?.uid, isEmailVerified]);

  // Subscribe to client's own requests
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) return;
    setMyRequestsLoading(true);
    const q = query(collection(db, 'requests'), where('userId', '==', user.uid), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as ProjectRequest);
        items.sort((a, b) => {
          const ta =
            (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? Date.now();
          const tb =
            (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? Date.now();
          return tb - ta;
        });
        setMyRequests(items);
        setMyRequestsLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'requests')
    );
    return unsub;
  }, [authReady, user?.uid, isEmailVerified]);

  // Subscribe to ALL requests for Admin ("Solicitudes")
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !isAdmin) return;
    setAdminRequestsLoading(true);
    const q = query(collection(db, 'requests'), orderBy('createdAt', 'desc'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setAdminRequests(snap.docs.map((d) => d.data() as ProjectRequest));
        setAdminRequestsLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'requests')
    );
    return unsub;
  }, [authReady, user?.uid, isEmailVerified, isAdmin]);

  // Subscribe to unread conversation indicator
  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) return;
    if (isAdmin) {
      const q = query(
        collection(db, 'conversations'),
        where('unreadByAdmin', '==', true),
        limit(50)
      );
      const unsub = onSnapshot(
        q,
        (snap) => setUnreadMessagesCount(snap.size),
        (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
      );
      return unsub;
    } else {
      const unsub = onSnapshot(
        doc(db, 'conversations', user.uid),
        (snap) => {
          if (snap.exists()) {
            const conv = snap.data() as Conversation;
            setUnreadMessagesCount(conv.unreadByClient ? 1 : 0);
          } else {
            setUnreadMessagesCount(0);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `conversations/${user.uid}`)
      );
      return unsub;
    }
  }, [authReady, user?.uid, isEmailVerified, isAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Cargando Blindeck...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthView initialNotice={authNotice} />;
  }

  if (!isEmailVerified) {
    return (
      <EmailVerificationView
        user={user}
        onVerified={() => setIsEmailVerified(true)}
      />
    );
  }

  if (profileLoading || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Preparando tu espacio en Blindeck...</div>
      </div>
    );
  }

  if (!profile.onboardingCompleted) {
    return (
      <OnboardingWizard
        profile={profile}
        onCompleted={(updated) => setProfile((prev) => (prev ? { ...prev, ...updated } : prev))}
      />
    );
  }

  const pageTitle: Record<ActiveTab, string> = {
    home: 'Inicio · Mis proyectos',
    messages: 'Mensajes',
    solicitudes: 'Solicitudes (Privado)',
    pricing: 'Precios y Códigos de Descuento',
  };

  const pendingSolicitudesCount = adminRequests.filter(
    (r) => r.status === 'pendiente' || r.status === 'pago_pendiente'
  ).length;

  const NavItems = () => (
    <div className="flex flex-col h-full justify-between">
      <div className="space-y-6">
        <div className="px-2 pt-1 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-700 text-white font-display font-extrabold text-base flex items-center justify-center shrink-0">
            B
          </div>
          <span className="text-lg font-extrabold tracking-tight text-slate-900 font-display whitespace-nowrap">
            Blindeck
          </span>
        </div>

        <nav className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'home'
                ? 'bg-blue-50 text-blue-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Home className="w-4 h-4 shrink-0" />
              <span>Inicio</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('messages');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
              activeTab === 'messages'
                ? 'bg-blue-50 text-blue-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Mensajes</span>
            </span>
            {unreadMessagesCount > 0 && (
              <span className="font-mono tabular-nums text-xs font-bold text-blue-700">
                {unreadMessagesCount}
              </span>
            )}
          </button>

          {isAdmin && (
            <div className="pt-5 space-y-1">
              <div className="px-3 pb-1 text-xs font-medium text-slate-400">Administración</div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('solicitudes');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
                  activeTab === 'solicitudes'
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FolderKanban className="w-4 h-4 shrink-0" />
                  <span>Solicitudes</span>
                </span>
                {pendingSolicitudesCount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-bold text-amber-700">
                    {pendingSolicitudesCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('pricing');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
                  activeTab === 'pricing'
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <DollarSign className="w-4 h-4 shrink-0" />
                  <span>Precios y Códigos</span>
                </span>
              </button>
            </div>
          )}
        </nav>
      </div>

      {/* User Account Footer */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="px-2">
          <div className="text-sm font-semibold text-slate-900 truncate">{profile.fullName}</div>
          <div className="text-xs text-slate-500 truncate">{profile.email}</div>
          <div className="text-xs text-slate-500 capitalize mt-0.5 truncate">
            {profile.accountType} · {profile.subjectOrYear}
          </div>
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-slate-200 p-4 flex-col">
        <NavItems />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 p-4 flex flex-col z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú"
              className="absolute right-3 top-3 p-1.5 text-slate-500 hover:text-slate-900"
            >
              <X className="w-5 h-5" />
            </button>
            <NavItems />
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {pageTitle[activeTab]}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setShowNewRequestModal(true)}
            aria-label="Crear nueva solicitud"
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nueva solicitud</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'home' && (
            <ClientHomeView
              requests={myRequests}
              loading={myRequestsLoading}
              pricing={pricing}
              onOpenNewRequest={() => setShowNewRequestModal(true)}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesView
              profile={profile}
              isAdmin={isAdmin}
              initialTargetUser={messageTarget}
              onClearInitialTarget={() => setMessageTarget(null)}
            />
          )}

          {activeTab === 'solicitudes' && isAdmin && (
            <AdminRequestsView
              requests={adminRequests}
              loading={adminRequestsLoading}
              onMessageClient={(targetUser) => {
                setMessageTarget(targetUser);
                setActiveTab('messages');
              }}
            />
          )}

          {activeTab === 'pricing' && isAdmin && <AdminPricingView pricing={pricing} />}
        </main>
      </div>

      {showNewRequestModal && (
        <NewRequestModal
          profile={profile}
          pricing={pricing}
          onClose={() => setShowNewRequestModal(false)}
          onCreated={() => {
            setShowNewRequestModal(false);
            setActiveTab('home');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
