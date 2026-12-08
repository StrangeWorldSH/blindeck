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
import { BlindeckLogo } from './components/BlindeckLogo';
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

  const pageMeta: Record<ActiveTab, { section: string; title: string }> = {
    home: { section: 'Espacio de trabajo', title: 'Mis proyectos' },
    messages: { section: 'Comunicación', title: 'Mensajes' },
    solicitudes: { section: 'Administración', title: 'Solicitudes' },
    pricing: { section: 'Administración', title: 'Precios y Códigos' },
  };

  const pendingSolicitudesCount = adminRequests.filter(
    (r) => r.status === 'pendiente' || r.status === 'pago_pendiente'
  ).length;

  const userInitials = useMemo(() => {
    const parts = (profile.fullName || 'U').trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return (parts[0][0] || 'U').toUpperCase();
  }, [profile.fullName]);

  const NavItems = () => (
    <div className="flex flex-col h-full justify-between text-slate-200">
      <div className="space-y-7">
        <div className="px-2 pt-1 flex items-center justify-between">
          <BlindeckLogo size="md" theme="dark" />
        </div>

        <nav className="space-y-1.5" aria-label="Navegación principal">
          <div className="px-3 pb-1 text-[11px] font-medium text-slate-400">Menú</div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all whitespace-nowrap ${
              activeTab === 'home'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Home className="w-4 h-4 shrink-0" />
              <span>Inicio</span>
            </span>
            {myRequests.length > 0 && (
              <span
                className={`font-mono tabular-nums text-xs ${
                  activeTab === 'home' ? 'text-blue-100' : 'text-slate-400'
                }`}
              >
                {myRequests.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('messages');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all whitespace-nowrap ${
              activeTab === 'messages'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Mensajes</span>
            </span>
            {unreadMessagesCount > 0 && (
              <span
                className={`font-mono tabular-nums text-xs font-bold ${
                  activeTab === 'messages' ? 'text-white' : 'text-blue-400'
                }`}
              >
                {unreadMessagesCount}
              </span>
            )}
          </button>

          {isAdmin && (
            <div className="pt-5 space-y-1.5">
              <div className="px-3 pb-1 text-[11px] font-medium text-slate-400">
                Administración
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('solicitudes');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all whitespace-nowrap ${
                  activeTab === 'solicitudes'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <FolderKanban className="w-4 h-4 shrink-0" />
                  <span>Solicitudes</span>
                </span>
                {pendingSolicitudesCount > 0 && (
                  <span
                    className={`font-mono tabular-nums text-xs font-bold ${
                      activeTab === 'solicitudes' ? 'text-white' : 'text-amber-400'
                    }`}
                  >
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
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all whitespace-nowrap ${
                  activeTab === 'pricing'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <DollarSign className="w-4 h-4 shrink-0" />
                  <span>Precios y Códigos</span>
                </span>
              </button>
            </div>
          )}
        </nav>
      </div>

      {/* User Account Footer (pinned inside sticky sidebar) */}
      <div className="pt-4 border-t border-white/10 space-y-3">
        <div className="flex items-center gap-3 px-1.5">
          <div className="w-9 h-9 rounded-xl bg-blue-600/25 border border-blue-400/30 text-blue-200 font-bold text-xs flex items-center justify-center shrink-0">
            {userInitials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white truncate">{profile.fullName}</div>
            <div className="text-[11px] text-slate-400 truncate">{profile.email}</div>
          </div>
        </div>
        <div className="px-1.5 text-[11px] text-slate-400 capitalize truncate">
          {profile.accountType} · {profile.subjectOrYear}
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.08] border border-white/10 rounded-xl transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f3f5f9] flex">
      {/* Desktop Sticky Obsidian Sidebar */}
      <aside className="hidden lg:flex w-68 shrink-0 bg-[#0b1120] border-r border-slate-900 p-5 flex-col sticky top-0 h-screen overflow-y-auto">
        <NavItems />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-[#0b1120] border-r border-slate-800 p-5 flex flex-col z-10 h-full overflow-y-auto">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú"
              className="absolute right-4 top-4 p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
            <NavItems />
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 font-medium whitespace-nowrap">
                {pageMeta[activeTab].section}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {pageMeta[activeTab].title}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowNewRequestModal(true)}
            aria-label="Crear nueva solicitud"
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nueva solicitud</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'home' && (
            <ClientHomeView
              profile={profile}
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
