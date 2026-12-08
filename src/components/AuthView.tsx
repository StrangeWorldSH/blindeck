import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { auth } from '../firebase';
import { SCHEMA_LIMITS } from '../types';
import heroWorkspaceImg from '../assets/images/blindeck_hero_workspace_1796689029882.jpg';

interface AuthViewProps {
  initialNotice?: string | null;
}

export const PENDING_PHONE_STORAGE_KEY = 'blindeck_pending_phone';

export const AuthView: React.FC<AuthViewProps> = ({ initialNotice }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [needsConsoleEnable, setNeedsConsoleEnable] = useState(false);
  const [heroLoaded, setHeroLoaded] = useState(true);

  const mapFirebaseAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      setNeedsConsoleEnable(true);
      return 'El método Correo/Contraseña aún no está habilitado en la consola de Firebase. Habilítalo en Authentication > Sign-in method > Email/Password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Este correo electrónico ya está registrado. Intenta iniciar sesión.';
    }
    if (code === 'auth/invalid-email') {
      return 'El formato del correo electrónico no es válido.';
    }
    if (code === 'auth/weak-password') {
      return 'La contraseña debe tener al menos 6 caracteres.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Correo o contraseña incorrectos.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Demasiados intentos seguidos. Espera un momento antes de volver a intentarlo.';
    }
    return err instanceof Error ? err.message : 'No se pudo completar la autenticación.';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setNeedsConsoleEnable(false);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || trimmedEmail.length > SCHEMA_LIMITS.emailMax) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }

    if (mode === 'register') {
      const trimmedName = fullName.trim();
      const trimmedPhone = phone.trim();
      if (
        trimmedName.length < SCHEMA_LIMITS.fullNameMin ||
        trimmedName.length > SCHEMA_LIMITS.fullNameMax
      ) {
        setError(
          `El nombre completo debe tener entre ${SCHEMA_LIMITS.fullNameMin} y ${SCHEMA_LIMITS.fullNameMax} caracteres.`
        );
        return;
      }
      if (
        trimmedPhone.length < SCHEMA_LIMITS.phoneMin ||
        trimmedPhone.length > SCHEMA_LIMITS.phoneMax
      ) {
        setError(
          `Ingresa un número telefónico válido (entre ${SCHEMA_LIMITS.phoneMin} y ${SCHEMA_LIMITS.phoneMax} caracteres).`
        );
        return;
      }
      if (password.length < 6) {
        setError('La contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }

      setLoading(true);
      try {
        try {
          localStorage.setItem(
            PENDING_PHONE_STORAGE_KEY,
            JSON.stringify({ email: trimmedEmail, phone: trimmedPhone })
          );
        } catch {
          // ignore storage quota failures
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: trimmedName });
        await sendEmailVerification(cred.user, {
          url: window.location.origin + window.location.pathname,
        });
      } catch (err) {
        setError(mapFirebaseAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, password);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setError(null);
    setInfoMessage(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setError('Escribe tu correo electrónico arriba para enviarte el enlace de recuperación.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfoMessage(`Te enviamos un correo de recuperación a ${trimmedEmail}.`);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col lg:flex-row">
      {/* Left Immersive Studio Panel */}
      <div className="lg:w-[52%] relative flex flex-col justify-between p-8 sm:p-12 lg:p-16 text-white overflow-hidden">
        {heroLoaded && (
          <img
            src={heroWorkspaceImg}
            alt="Estudio de diseño digital Blindeck"
            referrerPolicy="no-referrer"
            onError={() => setHeroLoaded(false)}
            className="absolute inset-0 w-full h-full object-cover opacity-50 scale-105"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-950/65"
          aria-hidden="true"
        />

        {/* Top Wordmark */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center font-display font-extrabold text-xl text-white shadow-lg shadow-blue-900/40">
            B
          </div>
          <span className="text-2xl font-extrabold tracking-tight font-display">Blindeck</span>
        </div>

        {/* Center Narrative */}
        <div className="relative z-10 my-12 lg:my-0 space-y-8 max-w-xl">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-blue-300">
              1er a 5to año · Estudiantes y profesores
            </p>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-balance">
              Tu estudio digital para proyectos escolares de alto impacto
            </h1>
            <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-lg">
              Solicita diapositivas, páginas web y aplicaciones adaptadas a tu año y materia.
              Revisa vistas previas HTML en vivo, chatea con administración y recibe tu enlace
              final.
            </p>
          </div>

          {/* Transparent Pricing Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-white/[0.06] backdrop-blur-md border border-white/10">
              <div className="text-xs text-slate-300">Web</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-white mt-1">$2</div>
              <div className="text-[11px] text-slate-400 mt-0.5">USD base</div>
            </div>
            <div className="p-4 rounded-2xl bg-white/[0.06] backdrop-blur-md border border-white/10">
              <div className="text-xs text-slate-300">App</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-white mt-1">$3</div>
              <div className="text-[11px] text-slate-400 mt-0.5">USD base</div>
            </div>
            <div className="p-4 rounded-2xl bg-blue-600/25 backdrop-blur-md border border-blue-400/35">
              <div className="text-xs text-blue-200">Web + App</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-white mt-1">$5</div>
              <div className="text-[11px] text-blue-200 mt-0.5">Paquete ambas</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs text-slate-300">
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/10">
              <Layers className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Vista previa HTML integrada en tu inicio</span>
            </div>
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/10">
              <MessageSquare className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Mensajes directos con historial completo</span>
            </div>
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/10">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Verificación por correo en Firebase</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Blindeck · Plataforma académica verificada
        </div>
      </div>

      {/* Right Auth Surface */}
      <div className="flex-1 bg-slate-100 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6"
        >
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfoMessage(null);
              }}
              className={`flex-1 py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setInfoMessage(null);
              }}
              className={`flex-1 py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Registrarse
            </button>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              {mode === 'login' ? 'Accede a Blindeck' : 'Crea tu cuenta'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'login'
                ? 'Ingresa con tu correo electrónico verificado y contraseña.'
                : 'Completa tus datos. Te enviaremos un código de verificación por correo.'}
            </p>
          </div>

          {(initialNotice || infoMessage) && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{infoMessage || initialNotice}</span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div className="space-y-1">
                <p>{error}</p>
                {needsConsoleEnable && (
                  <p className="text-xs text-red-700">
                    Pasos: Consola de Firebase → Authentication → Sign-in method → Correo
                    electrónico/Contraseña → Habilitar.
                  </p>
                )}
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.form
              key={mode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Nombre completo
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ej. María González"
                        maxLength={SCHEMA_LIMITS.fullNameMax}
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Número telefónico / WhatsApp
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Ej. +58 412 1234567"
                        maxLength={SCHEMA_LIMITS.phoneMax}
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    maxLength={SCHEMA_LIMITS.emailMax}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">Contraseña</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => void handleResetPassword()}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full pl-10 pr-11 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Confirmar contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite tu contraseña"
                      className="w-full pl-10 pr-11 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Ocultar confirmación' : 'Ver confirmación'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-xs"
              >
                <span>
                  {loading
                    ? 'Procesando...'
                    : mode === 'login'
                      ? 'Iniciar sesión'
                      : 'Crear cuenta y enviar verificación'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.form>
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
};
