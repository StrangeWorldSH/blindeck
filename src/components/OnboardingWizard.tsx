import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ArrowLeft, ArrowRight, BookOpen, Check, GraduationCap, Layers } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DELIVERABLE_OPTIONS,
  STUDENT_YEARS,
  TEACHER_SUBJECTS,
  UserProfile,
} from '../types';

interface OnboardingWizardProps {
  profile: UserProfile;
  onCompleted: (updated: Partial<UserProfile>) => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ profile, onCompleted }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [accountType, setAccountType] = useState<'estudiante' | 'profesor' | ''>('');
  const [subjectOrYear, setSubjectOrYear] = useState('');
  const [preferredDeliverables, setPreferredDeliverables] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSelectRole = (role: 'estudiante' | 'profesor') => {
    setAccountType(role);
    setSubjectOrYear('');
    setStep(2);
  };

  const handleSelectSubjectOrYear = (value: string) => {
    setSubjectOrYear(value);
    setStep(3);
  };

  const handleFinish = async (deliverable: string) => {
    if (!accountType || !subjectOrYear) return;
    setPreferredDeliverables(deliverable);
    setSaving(true);
    const path = `users/${profile.uid}`;
    try {
      const payload = {
        accountType,
        subjectOrYear,
        preferredDeliverables: deliverable,
        onboardingCompleted: true,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'users', profile.uid), payload);
      onCompleted({
        accountType,
        subjectOrYear,
        preferredDeliverables: deliverable,
        onboardingCompleted: true,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-8">
        {/* Progress Header */}
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-blue-700">Configuración inicial · Paso {step} de 3</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              {step === 1 && '¿Eres estudiante o profesor?'}
              {step === 2 &&
                (accountType === 'profesor' ? '¿Qué materia impartes?' : '¿Eres de...?')}
              {step === 3 && '¿Qué quieres hacer...?'}
            </h1>
          </div>
          {step > 1 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver
            </button>
          )}
        </div>

        {/* Step 1: Estudiante o Profesor */}
        {step === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => handleSelectRole('estudiante')}
              className={`group text-left p-6 rounded-xl border transition-colors flex flex-col justify-between gap-4 ${
                accountType === 'estudiante'
                  ? 'border-blue-700 bg-blue-50/50'
                  : 'border-slate-200 hover:border-blue-400 bg-white'
              }`}
            >
              <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <div className="text-lg font-semibold text-slate-900 flex items-center justify-between">
                  <span>Estudiante</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  Solicita proyectos, exposiciones, webs o apps según tu año escolar.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectRole('profesor')}
              className={`group text-left p-6 rounded-xl border transition-colors flex flex-col justify-between gap-4 ${
                accountType === 'profesor'
                  ? 'border-blue-700 bg-blue-50/50'
                  : 'border-slate-200 hover:border-blue-400 bg-white'
              }`}
            >
              <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="text-lg font-semibold text-slate-900 flex items-center justify-between">
                  <span>Profesor</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  Crea material didáctico, presentaciones y herramientas web para tu materia.
                </p>
              </div>
            </button>
          </div>
        )}

        {/* Step 2: Materia (Profesor) o Año (Estudiante) */}
        {step === 2 && accountType === 'profesor' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {TEACHER_SUBJECTS.map((subject) => {
              const selected = subjectOrYear === subject;
              return (
                <button
                  key={subject}
                  type="button"
                  onClick={() => handleSelectSubjectOrYear(subject)}
                  className={`text-left px-4 py-3.5 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                    selected
                      ? 'border-blue-700 bg-blue-50 text-blue-950'
                      : 'border-slate-200 hover:border-blue-400 bg-white text-slate-800'
                  }`}
                >
                  <span className="text-sm font-medium">{subject}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        )}

        {step === 2 && accountType === 'estudiante' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {STUDENT_YEARS.map((year) => {
              const selected = subjectOrYear === year;
              return (
                <button
                  key={year}
                  type="button"
                  onClick={() => handleSelectSubjectOrYear(year)}
                  className={`text-left px-5 py-4 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                    selected
                      ? 'border-blue-700 bg-blue-50 text-blue-950'
                      : 'border-slate-200 hover:border-blue-400 bg-white text-slate-800'
                  }`}
                >
                  <span className="text-base font-semibold">{year}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        )}

        {/* Step 3: ¿Qué quieres hacer...? */}
        {step === 3 && (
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
                    className={`text-left p-5 rounded-xl border transition-colors flex items-center justify-between gap-3 disabled:opacity-60 ${
                      selected
                        ? 'border-blue-700 bg-blue-50 text-blue-950'
                        : 'border-slate-200 hover:border-blue-400 bg-white text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                        <Layers className="w-4 h-4" />
                      </div>
                      <span className="text-sm font-semibold">{option}</span>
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
              Tu selección se guardará en tu perfil ({accountType} · {subjectOrYear}) y podrás
              crear solicitudes desde la pantalla de inicio.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
