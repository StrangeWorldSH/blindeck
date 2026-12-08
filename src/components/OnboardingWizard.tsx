import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Globe,
  GraduationCap,
  Layers,
  Presentation,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DELIVERABLE_OPTIONS,
  getSubjectsForYear,
  SCHEMA_LIMITS,
  STUDENT_YEARS,
  StudentYear,
  UserProfile,
} from '../types';
import { BlindeckLogo } from './BlindeckLogo';
import academicBannerImg from '../assets/images/blindeck_academic_banner_1796689029785.jpg';

interface OnboardingWizardProps {
  profile: UserProfile;
  onCompleted: (updated: Partial<UserProfile>) => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ profile, onCompleted }) => {
  const [step, setStep] = useState<'role' | 'year_or_subject' | 'deliverable'>('role');
  const [accountType, setAccountType] = useState<'estudiante' | 'profesor' | ''>('');
  const [teacherYearFilter, setTeacherYearFilter] = useState<'all' | StudentYear>('all');
  const [selectedTeacherSubjects, setSelectedTeacherSubjects] = useState<string[]>([]);
  const [subjectOrYear, setSubjectOrYear] = useState('');
  const [preferredDeliverables, setPreferredDeliverables] = useState('');
  const [saving, setSaving] = useState(false);
  const [bannerLoaded, setBannerLoaded] = useState(true);

  const visibleTeacherSubjects = useMemo(
    () => getSubjectsForYear(teacherYearFilter === 'all' ? undefined : teacherYearFilter),
    [teacherYearFilter]
  );

  const handleSelectRole = (role: 'estudiante' | 'profesor') => {
    setAccountType(role);
    setSubjectOrYear('');
    setSelectedTeacherSubjects([]);
    setTeacherYearFilter('all');
    setStep('year_or_subject');
  };

  const handleSelectStudentYear = (year: StudentYear) => {
    setSubjectOrYear(year);
    setStep('deliverable');
  };

  const handleToggleTeacherSubject = (subject: string) => {
    setSelectedTeacherSubjects((prev) =>
      prev.includes(subject) ? prev.filter((item) => item !== subject) : [...prev, subject]
    );
  };

  const handleConfirmTeacherSubjects = () => {
    if (selectedTeacherSubjects.length === 0) return;
    const formatted = selectedTeacherSubjects
      .join(', ')
      .slice(0, SCHEMA_LIMITS.subjectOrYearMax);
    setSubjectOrYear(formatted);
    setStep('deliverable');
  };

  const handleFinish = async (deliverable: string) => {
    if (!accountType || !subjectOrYear) return;
    setPreferredDeliverables(deliverable);
    setSaving(true);
    const path = `users/${profile.uid}`;
    try {
      const payload = {
        accountType,
        subjectOrYear: subjectOrYear.slice(0, SCHEMA_LIMITS.subjectOrYearMax),
        preferredDeliverables: deliverable,
        onboardingCompleted: true,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'users', profile.uid), payload);
      onCompleted({
        accountType,
        subjectOrYear: payload.subjectOrYear,
        preferredDeliverables: deliverable,
        onboardingCompleted: true,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    if (step === 'deliverable') {
      setStep('year_or_subject');
    } else {
      setStep('role');
    }
  };

  const stepNumber = step === 'role' ? 1 : step === 'year_or_subject' ? 2 : 3;
  const totalSteps = 3;

  const getDeliverableIcon = (option: string) => {
    if (option === 'Diapositivas') return <Presentation className="w-5 h-5" />;
    if (option === 'Webs') return <Globe className="w-5 h-5" />;
    if (option === 'Apps') return <Smartphone className="w-5 h-5" />;
    if (option === 'Todas las anteriores') return <Sparkles className="w-5 h-5" />;
    return <Layers className="w-5 h-5" />;
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-2xl">
        {/* Atmospheric Studio Header */}
        <div className="relative bg-slate-900 text-white px-6 sm:px-10 py-8 overflow-hidden">
          {bannerLoaded && (
            <img
              src={academicBannerImg}
              alt="Espacio académico Blindeck"
              referrerPolicy="no-referrer"
              onError={() => setBannerLoaded(false)}
              className="absolute inset-0 w-full h-full object-cover opacity-35"
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/80 to-slate-950/60"
            aria-hidden="true"
          />

          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <BlindeckLogo size="sm" theme="dark" />
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-xs font-medium text-blue-300 font-mono tabular-nums">
                  Paso {stepNumber} de {totalSteps}
                </span>
              </div>

              {step !== 'role' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleBack}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white border border-white/20 rounded-lg hover:bg-white/10 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Volver
                </button>
              )}
            </div>

            <div className="h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-300"
                style={{ width: `${Math.round((stepNumber / totalSteps) * 100)}%` }}
              />
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {step === 'role' && '¿Eres estudiante o profesor?'}
                {step === 'year_or_subject' &&
                  (accountType === 'profesor' ? '¿Qué materias impartes?' : '¿Eres de...?')}
                {step === 'deliverable' && '¿Qué quieres hacer...?'}
              </h1>
              <p className="text-sm text-slate-300 mt-1">
                {step === 'role' &&
                  'Personalizaremos tu espacio de trabajo según tu rol académico.'}
                {step === 'year_or_subject' &&
                  (accountType === 'profesor'
                    ? 'Puedes seleccionar una o varias materias. Filtra por año para Física y Química (3er año+) o Arte y Patrimonio (1er y 2do año).'
                    : 'Selecciona tu año actual para continuar al último paso.')}
                {step === 'deliverable' &&
                  'Elige el formato principal de proyectos que deseas crear.'}
              </p>
            </div>
          </div>
        </div>

        {/* Interactive Step Content */}
        <div className="p-6 sm:p-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {step === 'role' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => handleSelectRole('estudiante')}
                    className="group text-left p-6 rounded-2xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 bg-white transition-all flex flex-col justify-between gap-5"
                  >
                    <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center group-hover:bg-blue-700 group-hover:text-white transition-colors">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-lg font-bold text-slate-900 flex items-center justify-between">
                        <span>Estudiante</span>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
                        De 1er a 5to año. Solicita presentaciones, sitios web o aplicaciones para
                        tus proyectos.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectRole('profesor')}
                    className="group text-left p-6 rounded-2xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 bg-white transition-all flex flex-col justify-between gap-5"
                  >
                    <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center group-hover:bg-slate-900 group-hover:text-white transition-colors">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-lg font-bold text-slate-900 flex items-center justify-between">
                        <span>Profesor</span>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
                        Diseña recursos interactivos, guías web y diapositivas para tus materias.
                      </p>
                    </div>
                  </button>
                </div>
              )}

              {/* Teacher Multi-Subject Picker (with year filter) */}
              {step === 'year_or_subject' && accountType === 'profesor' && (
                <div className="space-y-5">
                  <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setTeacherYearFilter('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        teacherYearFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Todos los años
                    </button>
                    {STUDENT_YEARS.map((y) => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setTeacherYearFilter(y)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          teacherYearFilter === y
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {y}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {visibleTeacherSubjects.map((subject) => {
                      const isSelected = selectedTeacherSubjects.includes(subject);
                      return (
                        <button
                          key={subject}
                          type="button"
                          onClick={() => handleToggleTeacherSubject(subject)}
                          aria-pressed={isSelected}
                          className={`group text-left px-4 py-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                            isSelected
                              ? 'border-blue-700 bg-blue-50/70 ring-1 ring-blue-700 text-blue-950'
                              : 'border-slate-200 hover:border-blue-500 hover:bg-slate-50 bg-white text-slate-800'
                          }`}
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900">{subject}</div>
                            {(subject === 'Física' || subject === 'Química') && (
                              <div className="text-[11px] text-slate-500 mt-0.5">3er a 5to año</div>
                            )}
                            {subject === 'Arte y Patrimonio' && (
                              <div className="text-[11px] text-slate-500 mt-0.5">1er y 2do año</div>
                            )}
                          </div>
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-blue-700 border-blue-700 text-white'
                                : 'border-slate-300 bg-white text-transparent group-hover:border-blue-400'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-slate-600">
                      {selectedTeacherSubjects.length === 0 ? (
                        <span>Selecciona al menos una materia para continuar.</span>
                      ) : (
                        <span>
                          <strong className="text-slate-900">
                            {selectedTeacherSubjects.length}{' '}
                            {selectedTeacherSubjects.length === 1
                              ? 'materia seleccionada'
                              : 'materias seleccionadas'}
                            :
                          </strong>{' '}
                          {selectedTeacherSubjects.join(', ')}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={selectedTeacherSubjects.length === 0}
                      onClick={handleConfirmTeacherSubjects}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Continuar</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Student Year Picker (direct to deliverable step!) */}
              {step === 'year_or_subject' && accountType === 'estudiante' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {STUDENT_YEARS.map((year, idx) => (
                    <button
                      key={year}
                      type="button"
                      onClick={() => handleSelectStudentYear(year)}
                      className="group text-left p-5 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 bg-white transition-all flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-mono text-slate-400">0{idx + 1}</div>
                        <div className="text-base font-bold text-slate-900 mt-0.5">{year}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {step === 'deliverable' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {DELIVERABLE_OPTIONS.map((option) => {
                      const selected = preferredDeliverables === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          disabled={saving}
                          onClick={() => void handleFinish(option)}
                          className={`text-left p-5 rounded-xl border transition-all flex items-center justify-between gap-3 disabled:opacity-60 ${
                            selected
                              ? 'border-blue-700 bg-blue-50 text-blue-950'
                              : 'border-slate-200 hover:border-blue-500 hover:bg-slate-50 bg-white text-slate-900'
                          }`}
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                              {getDeliverableIcon(option)}
                            </div>
                            <span className="text-sm font-bold">{option}</span>
                          </div>
                          {selected && saving ? (
                            <span className="text-xs text-blue-700 font-medium">Guardando...</span>
                          ) : (
                            <Check className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-500">
                    Perfil configurado:{' '}
                    <span className="font-medium capitalize">{accountType}</span> ·{' '}
                    <span className="font-medium">{subjectOrYear}</span>
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
