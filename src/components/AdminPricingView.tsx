import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Check, Plus, Tag, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { DiscountCode, PricingConfig, SCHEMA_LIMITS } from '../types';

interface AdminPricingViewProps {
  pricing: PricingConfig;
}

export const AdminPricingView: React.FC<AdminPricingViewProps> = ({ pricing }) => {
  const [slidesPrice, setSlidesPrice] = useState(String(pricing.slidesPrice));
  const [webPrice, setWebPrice] = useState(String(pricing.webPrice));
  const [appPrice, setAppPrice] = useState(String(pricing.appPrice));
  const [bothPrice, setBothPrice] = useState(String(pricing.bothPrice));
  const [allPrice, setAllPrice] = useState(String(pricing.allPrice));
  const [savingPrices, setSavingPrices] = useState(false);
  const [priceSavedMsg, setPriceSavedMsg] = useState<string | null>(null);

  const [codes, setCodes] = useState<DiscountCode[]>([]);
  const [newCode, setNewCode] = useState('');
  const [newPercent, setNewPercent] = useState('20');
  const [newDescription, setNewDescription] = useState('');
  const [creatingCode, setCreatingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  useEffect(() => {
    setSlidesPrice(String(pricing.slidesPrice));
    setWebPrice(String(pricing.webPrice));
    setAppPrice(String(pricing.appPrice));
    setBothPrice(String(pricing.bothPrice));
    setAllPrice(String(pricing.allPrice));
  }, [pricing]);

  useEffect(() => {
    const q = query(collection(db, 'discountCodes'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setCodes(snap.docs.map((d) => d.data() as DiscountCode));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'discountCodes')
    );
    return unsub;
  }, []);

  const handleSavePrices = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrices(true);
    setPriceSavedMsg(null);
    try {
      await setDoc(doc(db, 'settings', 'pricing'), {
        slidesPrice: Math.max(0, Number(slidesPrice) || 0),
        webPrice: Math.max(0, Number(webPrice) || 0),
        appPrice: Math.max(0, Number(appPrice) || 0),
        bothPrice: Math.max(0, Number(bothPrice) || 0),
        allPrice: Math.max(0, Number(allPrice) || 0),
        currency: 'USD',
        updatedAt: serverTimestamp(),
      });
      setPriceSavedMsg('Precios actualizados en la base de datos.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/pricing');
    } finally {
      setSavingPrices(false);
    }
  };

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    const cleaned = newCode.trim().toUpperCase();
    const pct = Number(newPercent);

    if (!SCHEMA_LIMITS.codeRegex.test(cleaned) || cleaned.length < 2 || cleaned.length > 40) {
      setCodeError('El código debe tener entre 2 y 40 caracteres (letras, números, - o _).');
      return;
    }
    if (Number.isNaN(pct) || pct < 1 || pct > 100) {
      setCodeError('El porcentaje debe estar entre 1 y 100.');
      return;
    }

    setCreatingCode(true);
    try {
      await setDoc(doc(db, 'discountCodes', cleaned), {
        code: cleaned,
        discountPercent: Math.round(pct),
        active: true,
        description: newDescription.trim().slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewCode('');
      setNewDescription('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `discountCodes/${cleaned}`);
    } finally {
      setCreatingCode(false);
    }
  };

  const handleToggleCode = async (item: DiscountCode) => {
    try {
      await updateDoc(doc(db, 'discountCodes', item.code), {
        active: !item.active,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `discountCodes/${item.code}`);
    }
  };

  const handleDeleteCode = async (codeId: string) => {
    try {
      await deleteDoc(doc(db, 'discountCodes', codeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `discountCodes/${codeId}`);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Editable Prices */}
      <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Tarifas de proyectos</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Modifica los precios en USD mostrados a todos los clientes.
          </p>
        </div>

        <form onSubmit={handleSavePrices} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Web (USD)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={webPrice}
                onChange={(e) => setWebPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">App (USD)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={appPrice}
                onChange={(e) => setAppPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ambas (Web + App)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={bothPrice}
                onChange={(e) => setBothPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Diapositivas (USD)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={slidesPrice}
                onChange={(e) => setSlidesPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Todas las anteriores (USD)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={allPrice}
                onChange={(e) => setAllPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {priceSavedMsg && (
            <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {priceSavedMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={savingPrices}
            className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            {savingPrices ? 'Guardando...' : 'Guardar precios'}
          </button>
        </form>
      </div>

      {/* Discount Codes */}
      <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Códigos de descuento</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Crea cupones porcentuales que los usuarios pueden aplicar al subir su solicitud.
          </p>
        </div>

        <form onSubmit={handleCreateCode} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <input
              type="text"
              required
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              placeholder="EJ: PROMO20"
              className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="number"
              min="1"
              max="100"
              required
              value={newPercent}
              onChange={(e) => setNewPercent(e.target.value)}
              placeholder="% Desc."
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="sm:col-span-5 flex gap-2">
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Nota (opcional)"
              className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={creatingCode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Crear</span>
            </button>
          </div>
        </form>

        {codeError && <p className="text-xs text-red-600">{codeError}</p>}

        <div className="border-t border-slate-200 pt-4">
          {codes.length === 0 ? (
            <p className="text-sm text-slate-500">No hay códigos de descuento creados todavía.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {codes.map((item) => (
                <div key={item.code} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Tag className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-mono font-bold text-slate-900">{item.code}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-blue-700 font-semibold">
                          -{item.discountPercent}%
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`text-xs font-medium ${
                            item.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {item.active ? 'Activo' : 'Pausado'}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-xs text-slate-500 truncate">{item.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleCode(item)}
                      className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 text-slate-700"
                    >
                      {item.active ? 'Pausar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCode(item.code)}
                      aria-label={`Eliminar código ${item.code}`}
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded-md"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
