import React, { useMemo, useState } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Check, Tag, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DiscountCode,
  extractYearFromDetail,
  getPriceForProjectType,
  getSubjectsForYear,
  parseTeacherSubjects,
  PricingConfig,
  PROJECT_TYPES,
  ProjectType,
  SCHEMA_LIMITS,
  STUDENT_YEARS,
  StudentYear,
  UserProfile,
} from '../types';

interface NewRequestModalProps {
  profile: UserProfile;
  pricing: PricingConfig;
  onClose: () => void;
  onCreated: () => void;
}

export const NewRequestModal: React.FC<NewRequestModalProps> = ({
  profile,
  pricing,
  onClose,
  onCreated,
}) => {
  const isStudent = profile.accountType !== 'profesor';
  const studentYear = useMemo(
    () => extractYearFromDetail(profile.subjectOrYear) || '1er año',
    [profile.subjectOrYear]
  );

  const [teacherYear, setTeacherYear] = useState<StudentYear | 'all'>('all');

  const availableSubjects = useMemo(() => {
    if (isStudent) {
      return getSubjectsForYear(studentYear);
    }
    return getSubjectsForYear(teacherYear === 'all' ? undefined : teacherYear);
  }, [isStudent, studentYear, teacherYear]);

  const teacherSavedSubjects = useMemo(
    () => (isStudent ? [] : parseTeacherSubjects(profile.subjectOrYear)),
    [isStudent, profile.subjectOrYear]
  );

  const initialSubject = useMemo(() => {
    const matched = teacherSavedSubjects.find((s) => availableSubjects.includes(s));
    if (matched) return matched;
    return availableSubjects[0] || 'Matemáticas';
  }, [teacherSavedSubjects, availableSubjects]);

  const [selectedSubject, setSelectedSubject] = useState(initialSubject);
  const [projectType, setProjectType] = useState<ProjectType>('Web');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [topic, setTopic] = useState('');
  const [style, setStyle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [phone, setPhone] = useState(profile.phone || '');
  const [notes, setNotes] = useState('');

  const [codeInput, setCodeInput] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<DiscountCode | null>(null);
  const [discountFeedback, setDiscountFeedback] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTeacherYearChange = (nextYear: StudentYear | 'all') => {
    setTeacherYear(nextYear);
    const valid = getSubjectsForYear(nextYear === 'all' ? undefined : nextYear);
    if (!valid.includes(selectedSubject)) {
      setSelectedSubject(valid[0] || 'Matemáticas');
    }
  };

  const basePrice = useMemo(
    () => getPriceForProjectType(projectType, pricing),
    [projectType, pricing]
  );

  const discountPercent = appliedDiscount ? appliedDiscount.discountPercent : 0;
  const finalPrice = useMemo(() => {
    const raw = basePrice * (1 - discountPercent / 100);
    return Math.max(0, Math.round(raw * 100) / 100);
  }, [basePrice, discountPercent]);

  const handleApplyDiscount = async () => {
    const normalized = codeInput.trim().toUpperCase();
    setDiscountFeedback(null);
    if (!normalized) {
      setAppliedDiscount(null);
      return;
    }
    if (!SCHEMA_LIMITS.codeRegex.test(normalized) || normalized.length > SCHEMA_LIMITS.discountCodeMax) {
      setDiscountFeedback('El código contiene caracteres no válidos.');
      setAppliedDiscount(null);
      return;
    }

    setCheckingCode(true);
    try {
      const snap = await getDoc(doc(db, 'discountCodes', normalized));
      if (!snap.exists()) {
        setAppliedDiscount(null);
        setDiscountFeedback('Código de descuento no encontrado.');
        return;
      }
      const data = snap.data() as DiscountCode;
      if (!data.active) {
        setAppliedDiscount(null);
        setDiscountFeedback('Este código de descuento ya no está activo.');
        return;
      }
      setAppliedDiscount(data);
      setDiscountFeedback(`Descuento aplicado: ${data.discountPercent}% (${data.code})`);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `discountCodes/${normalized}`);
    } finally {
      setCheckingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const tTitle = title.trim();
    const tDesc = description.trim();
    const tTopic = topic.trim();
    const tStyle = style.trim();
    const tPhone = phone.trim();
    const tNotes = notes.trim();

    if (tTitle.length < SCHEMA_LIMITS.titleMin || tTitle.length > SCHEMA_LIMITS.titleMax) {
      setError(`El título debe tener entre ${SCHEMA_LIMITS.titleMin} y ${SCHEMA_LIMITS.titleMax} caracteres.`);
      return;
    }
    if (tDesc.length < SCHEMA_LIMITS.descriptionMin || tDesc.length > SCHEMA_LIMITS.descriptionMax) {
      setError(`La descripción debe tener al menos ${SCHEMA_LIMITS.descriptionMin} caracteres.`);
      return;
    }
    if (tTopic.length < SCHEMA_LIMITS.topicMin || tTopic.length > SCHEMA_LIMITS.topicMax) {
      setError('Indica de qué quieres que trate el proyecto.');
      return;
    }
    if (tStyle.length < SCHEMA_LIMITS.styleMin || tStyle.length > SCHEMA_LIMITS.styleMax) {
      setError('Describe el estilo que deseas.');
      return;
    }
    if (!SCHEMA_LIMITS.dateRegex.test(dueDate)) {
      setError('Selecciona una fecha válida.');
      return;
    }
    if (tPhone.length < SCHEMA_LIMITS.phoneMin || tPhone.length > SCHEMA_LIMITS.phoneMax) {
      setError('Ingresa un número de teléfono o WhatsApp válido (mínimo 5 caracteres).');
      return;
    }

    const academicSummary = isStudent
      ? `${studentYear} · ${selectedSubject}`
      : teacherYear === 'all'
        ? selectedSubject
        : `${teacherYear} · ${selectedSubject}`;

    setSubmitting(true);
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const reqRef = doc(db, 'requests', requestId);

    try {
      const batch = writeBatch(db);
      batch.set(reqRef, {
        id: requestId,
        userId: profile.uid,
        userName: profile.fullName,
        userEmail: profile.email,
        userPhone: tPhone,
        userAccountType: isStudent ? 'estudiante' : 'profesor',
        userSubjectOrYear: academicSummary.slice(0, SCHEMA_LIMITS.subjectOrYearMax),
        projectType,
        title: tTitle,
        description: tDesc,
        topic: tTopic,
        style: tStyle,
        dueDate,
        notes: tNotes,
        status: 'pendiente',
        basePrice,
        discountCode: appliedDiscount ? appliedDiscount.code : '',
        discountPercent,
        finalPrice,
        deliveryLink: '',
        customHtml: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (tPhone !== profile.phone) {
        batch.update(doc(db, 'users', profile.uid), {
          phone: tPhone,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      onCreated();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `requests/${requestId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl my-8 overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
          <div>
            <h2 className="text-lg font-bold text-slate-900">¿Qué quieres crear?</h2>
            <p className="text-xs text-slate-500">
              Blindeck · Configura el formato, materia y detalles de entrega.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Selector de Tipo de Proyecto */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Tipo de proyecto
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {PROJECT_TYPES.map((type) => {
                const price = getPriceForProjectType(type, pricing);
                const selected = projectType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setProjectType(type)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selected
                        ? 'border-blue-700 bg-blue-50 text-blue-950 ring-1 ring-blue-700'
                        : 'border-slate-200 hover:border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-snug">{type}</div>
                    <div className="font-mono tabular-nums text-sm font-bold text-blue-700 mt-1">
                      ${price.toFixed(2)} {pricing.currency}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selector de Año (Profesores) y Materia filtrada */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Materia del proyecto ({isStudent ? studentYear : 'según año seleccionado'})
              </label>
              {!isStudent && (
                <select
                  value={teacherYear}
                  onChange={(e) => handleTeacherYearChange(e.target.value as StudentYear | 'all')}
                  className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="all">Todos los años</option>
                  {STUDENT_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {availableSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          {/* Campos de texto */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Título del proyecto
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={SCHEMA_LIMITS.titleMax}
                placeholder="Ej. Simulador de Leyes de Newton"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={SCHEMA_LIMITS.descriptionMax}
                placeholder="Explica qué secciones, ejercicios o funciones debe incluir..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                ¿De qué quieres que trate?
              </label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={SCHEMA_LIMITS.topicMax}
                placeholder="Ej. Movimiento rectilíneo uniforme"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                ¿Cómo quieres el estilo?
              </label>
              <input
                type="text"
                required
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                maxLength={SCHEMA_LIMITS.styleMax}
                placeholder="Ej. Moderno, limpio, azul y blanco"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                ¿Para cuándo lo quieres?
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Número de teléfono / WhatsApp
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={SCHEMA_LIMITS.phoneMax}
                placeholder="Ej. +58 412 1234567"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Detalles adicionales (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={SCHEMA_LIMITS.notesMax}
                placeholder="Referencias, cantidad de láminas o instrucciones extra"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Código de descuento y Resumen */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Código de descuento (opcional)"
                  maxLength={SCHEMA_LIMITS.discountCodeMax}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleApplyDiscount()}
                disabled={checkingCode}
                className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 whitespace-nowrap"
              >
                {checkingCode ? 'Validando...' : 'Aplicar código'}
              </button>
            </div>
            {discountFeedback && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  appliedDiscount ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {appliedDiscount && <Check className="w-3.5 h-3.5" />}
                {discountFeedback}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="text-sm text-slate-600">
                <span>Total estimado: </span>
                {discountPercent > 0 && (
                  <span className="font-mono tabular-nums line-through text-slate-400 mr-2">
                    ${basePrice.toFixed(2)}
                  </span>
                )}
                <span className="font-mono tabular-nums text-lg font-bold text-slate-900">
                  ${finalPrice.toFixed(2)} {pricing.currency}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                {submitting ? 'Enviando...' : 'Subir solicitud a la IA'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
