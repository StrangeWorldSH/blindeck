import React, { useEffect, useState } from 'react';
import { User, applyActionCode, reload, sendEmailVerification, signOut } from 'firebase/auth';
import { CheckCircle2, KeyRound, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { auth } from '../firebase';
import { BlindeckLogo } from './BlindeckLogo';

interface EmailVerificationViewProps {
  user: User;
  onVerified: () => void;
}

export const EmailVerificationView: React.FC<EmailVerificationViewProps> = ({
  user,
  onVerified,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleCheckVerification = async () => {
    setError(null);
    setStatusMessage(null);
    setChecking(true);
    try {
      await reload(user);
      if (auth.currentUser?.emailVerified) {
        await auth.currentUser.getIdToken(true);
        onVerified();
      } else {
        setError(
          'Tu correo aún aparece pendiente. Revisa tu bandeja principal o spam y abre el enlace de verificación enviado.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo comprobar la verificación.');
    } finally {
      setChecking(false);
    }
  };

  const handleVerifyWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim();
    if (!cleaned) return;
    setError(null);
    setStatusMessage(null);
    setChecking(true);
    try {
      let oobCode = cleaned;
      if (cleaned.includes('oobCode=')) {
        const parsed = new URL(cleaned);
        oobCode = parsed.searchParams.get('oobCode') || cleaned;
      }
      await applyActionCode(auth, oobCode);
      await reload(user);
      await user.getIdToken(true);
      onVerified();
    } catch {
      setError('El código o enlace ingresado no es válido o ya expiró.');
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setStatusMessage(null);
    setResending(true);
    try {
      auth.languageCode = 'es';
      await sendEmailVerification(user, {
        url: window.location.origin + window.location.pathname,
      });
      setStatusMessage('Hemos enviado un nuevo correo de verificación en español a tu dirección.');
      setCooldown(45);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos reenviar el correo. Inténtalo en unos segundos.'
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <BlindeckLogo size="md" theme="light" />
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <LogOut className="w-3.5 h-3.5" />
            Salir
          </button>
        </div>

        <div className="flex items-start gap-3.5 pt-2 border-t border-slate-100">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Verifica tu correo electrónico</h1>
            <p className="text-sm text-slate-600 leading-relaxed mt-1">
              Enviamos una solicitud de confirmación a{' '}
              <span className="font-semibold text-slate-900">{user.email}</span>. Abre el mensaje
              (revisa también Spam o Promociones) y confirma tu cuenta.
            </p>
          </div>
        </div>

        {statusMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
            {statusMessage}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleCheckVerification}
            disabled={checking}
            className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{checking ? 'Comprobando...' : 'Ya verifiqué mi correo'}</span>
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending || cooldown > 0}
            className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>
              {cooldown > 0
                ? `Reenviar disponible en ${cooldown}s`
                : resending
                  ? 'Enviando...'
                  : 'Reenviar correo de verificación'}
            </span>
          </button>
        </div>

        <form onSubmit={handleVerifyWithCode} className="pt-4 border-t border-slate-200 space-y-3">
          <label className="block text-xs font-medium text-slate-600">
            ¿Copiaste el código o enlace del correo? Pégalo aquí para validar directamente:
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Pega el código o URL de verificación"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={checking || !codeInput.trim()}
              className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              Validar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
