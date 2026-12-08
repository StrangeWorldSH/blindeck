import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  Check,
  Code2,
  ExternalLink,
  Maximize2,
  Minimize2,
  Plus,
  Search,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { PricingConfig, ProjectRequest, RequestStatus, UserProfile } from '../types';
import { StatusIndicator } from './StatusIndicator';
import academicBannerImg from '../assets/images/blindeck_academic_banner_1796689029785.jpg';

interface ClientHomeViewProps {
  profile: UserProfile;
  requests: ProjectRequest[];
  loading: boolean;
  pricing: PricingConfig;
  onOpenNewRequest: () => void;
}

const isSafeHttpUrl = (url: string) => /^https?:\/\//i.test(url.trim());

export const ClientHomeView: React.FC<ClientHomeViewProps> = ({
  profile,
  requests,
  loading,
  pricing,
  onOpenNewRequest,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | RequestStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedPreview, setExpandedPreview] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [bannerLoaded, setBannerLoaded] = useState(true);

  const firstName = useMemo(
    () => (profile.fullName || 'Usuario').trim().split(/\s+/)[0],
    [profile.fullName]
  );

  const counts = useMemo(() => {
    return {
      total: requests.length,
      pendiente: requests.filter((r) => r.status === 'pendiente').length,
      pago: requests.filter((r) => r.status === 'pago_pendiente').length,
      confirmado: requests.filter((r) => r.status === 'confirmado').length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter !== 'all' && req.status !== statusFilter) return false;
      if (!q) return true;
      return (
        req.title.toLowerCase().includes(q) ||
        req.projectType.toLowerCase().includes(q) ||
        req.topic.toLowerCase().includes(q) ||
        req.userSubjectOrYear.toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, searchQuery]);

  const selectedRequest = useMemo(
    () => filteredRequests.find((r) => r.id === selectedId) || filteredRequests[0] || null,
    [filteredRequests, selectedId]
  );

  const handleCancelPending = async (req: ProjectRequest) => {
    if (req.status !== 'pendiente') return;
    setCancellingId(req.id);
    try {
      await updateDoc(doc(db, 'requests', req.id), {
        status: 'cancelado',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `requests/${req.id}`);
    } finally {
      setCancellingId(null);
    }
  };

  const getStageIndex = (status: RequestStatus) => {
    if (status === 'pendiente') return 1;
    if (status === 'pago_pendiente') return 2;
    if (status === 'confirmado') return 3;
    return 0;
  };

  return (
    <div className="space-y-6">
      {/* Unified Dark Obsidian Studio Hero */}
      <section className="relative bg-[#0b1120] text-white rounded-3xl p-6 sm:p-8 overflow-hidden shadow-lg">
        {bannerLoaded && (
          <img
            src={academicBannerImg}
            alt="Estudio Blindeck"
            referrerPolicy="no-referrer"
            onError={() => setBannerLoaded(false)}
            className="absolute inset-0 w-full h-full object-cover opacity-25"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0b1120] via-[#0b1120]/90 to-[#0f172a]/75"
          aria-hidden="true"
        />

        <div className="relative z-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-blue-300 capitalize">
                {profile.accountType} · {profile.subjectOrYear}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
                Hola, {firstName}
              </h2>
              <p className="text-sm text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>Tarifas vigentes:</span>
                <span className="font-mono tabular-nums text-white font-semibold">
                  Web ${pricing.webPrice.toFixed(0)}
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-white font-semibold">
                  App ${pricing.appPrice.toFixed(0)}
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-blue-300 font-semibold">
                  Ambas ${pricing.bothPrice.toFixed(0)}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenNewRequest}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-2xl transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Crear proyecto</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-white/10">
            <div>
              <div className="text-xs text-slate-400">Total solicitudes</div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white mt-1">
                {counts.total}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Pendientes</div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-amber-400 mt-1">
                {counts.pendiente}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Pago pendiente</div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-indigo-300 mt-1">
                {counts.pago}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Confirmados</div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-emerald-400 mt-1">
                {counts.confirmado}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Filters & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-xl overflow-x-auto shadow-2xs">
          {(
            [
              { key: 'all', label: 'Todos' },
              { key: 'pendiente', label: 'Pendiente' },
              { key: 'pago_pendiente', label: 'Pago pendiente' },
              { key: 'confirmado', label: 'Confirmado' },
              { key: 'cancelado', label: 'Cancelado' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.key
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-76">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar proyecto o materia..."
            className="w-full pl-10 pr-3.5 py-2 text-sm bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 shadow-2xs"
          />
        </div>
      </div>

      {/* Content Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 bg-white border border-slate-200/80 rounded-2xl animate-pulse"
              />
            ))}
          </div>
          <div className="lg:col-span-7 h-[420px] bg-white border border-slate-200/80 rounded-2xl animate-pulse" />
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            <Plus className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-bold text-slate-900">
              {requests.length === 0
                ? 'Aún no tienes proyectos en Blindeck'
                : 'Ningún proyecto coincide con este filtro'}
            </h3>
            <p className="text-sm text-slate-500">
              {requests.length === 0
                ? 'Presiona Crear proyecto para describir tu idea, elegir el formato y recibir tu vista previa.'
                : 'Prueba cambiando el estado seleccionado o limpiando el buscador.'}
            </p>
          </div>
          {requests.length === 0 && (
            <button
              type="button"
              onClick={onOpenNewRequest}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Crear proyecto</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Request List */}
          <div className="lg:col-span-5 space-y-3">
            {filteredRequests.map((req) => {
              const isSelected = selectedRequest?.id === req.id;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedId(req.id)}
                  className={`w-full text-left p-5 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-white border-blue-600 ring-1 ring-blue-600 shadow-sm'
                      : 'bg-white border-slate-200/90 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-medium text-slate-500 truncate">
                      {req.projectType} · {req.userSubjectOrYear}
                    </span>
                    <StatusIndicator status={req.status} />
                  </div>

                  <h3 className="text-base font-bold text-slate-900 line-clamp-1 mt-1.5">
                    {req.title}
                  </h3>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {req.dueDate}
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      ${req.finalPrice.toFixed(2)} {pricing.currency}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Project Dossier */}
          {selectedRequest && (
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedRequest.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-7 bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 space-y-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                      <span className="font-medium text-slate-700">
                        {selectedRequest.projectType}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedRequest.userSubjectOrYear}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Entrega: {selectedRequest.dueDate}
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                      {selectedRequest.title}
                    </h2>
                  </div>
                  <StatusIndicator status={selectedRequest.status} />
                </div>

                {/* Progress Stepper (for active non-cancelled requests) */}
                {selectedRequest.status !== 'cancelado' && (
                  <div className="grid grid-cols-3 gap-2 sm:gap-3 py-1">
                    {[
                      { step: 1, label: 'Solicitud recibida' },
                      { step: 2, label: 'Pago pendiente' },
                      { step: 3, label: 'Confirmado' },
                    ].map((item) => {
                      const current = getStageIndex(selectedRequest.status);
                      const reached = current >= item.step;
                      return (
                        <div key={item.step} className="space-y-2">
                          <div
                            className={`h-1.5 rounded-full transition-colors ${
                              reached ? 'bg-blue-600' : 'bg-slate-200'
                            }`}
                          />
                          <div className="flex items-center gap-1.5 text-[11px] font-medium">
                            {reached && (
                              <Check className="w-3 h-3 text-blue-700 shrink-0" />
                            )}
                            <span className={reached ? 'text-slate-900' : 'text-slate-400'}>
                              {item.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Confirmed Delivery Banner */}
                {selectedRequest.status === 'confirmado' &&
                  selectedRequest.deliveryLink &&
                  isSafeHttpUrl(selectedRequest.deliveryLink) && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-emerald-950">
                          Proyecto confirmado y entregado
                        </div>
                        <p className="text-xs text-emerald-800 mt-0.5 break-all">
                          {selectedRequest.deliveryLink}
                        </p>
                      </div>
                      <a
                        href={selectedRequest.deliveryLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Abrir enlace</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}

                {selectedRequest.status === 'pago_pendiente' && (
                  <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-sm text-indigo-950">
                    Tu solicitud está en estado <strong>Pago pendiente</strong>. Revisa la sección{' '}
                    <strong>Mensajes</strong> para coordinar el pago con administración.
                  </div>
                )}

                {/* Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm pt-1">
                  <div>
                    <div className="text-xs font-medium text-slate-400">Temática</div>
                    <div className="text-slate-900 font-medium mt-1">{selectedRequest.topic}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-400">Estilo solicitado</div>
                    <div className="text-slate-900 font-medium mt-1">{selectedRequest.style}</div>
                  </div>
                  <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                    <div className="text-xs font-medium text-slate-400">Descripción</div>
                    <p className="text-slate-800 mt-1 whitespace-pre-line leading-relaxed">
                      {selectedRequest.description}
                    </p>
                  </div>
                  {selectedRequest.notes && (
                    <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                      <div className="text-xs font-medium text-slate-400">Notas adicionales</div>
                      <p className="text-slate-700 mt-1">{selectedRequest.notes}</p>
                    </div>
                  )}
                </div>

                {/* Price Breakdown & Actions */}
                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-4 text-slate-600">
                    <span>
                      Total:{' '}
                      <strong className="font-mono tabular-nums text-base text-slate-900">
                        ${selectedRequest.finalPrice.toFixed(2)} {pricing.currency}
                      </strong>
                    </span>
                    {selectedRequest.discountCode && (
                      <span className="text-xs text-emerald-700 font-mono">
                        Código {selectedRequest.discountCode} (-{selectedRequest.discountPercent}%)
                      </span>
                    )}
                  </div>

                  {selectedRequest.status === 'pendiente' && (
                    <button
                      type="button"
                      disabled={cancellingId === selectedRequest.id}
                      onClick={() => void handleCancelPending(selectedRequest)}
                      className="px-4 py-2 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-xl transition-colors"
                    >
                      {cancellingId === selectedRequest.id
                        ? 'Cancelando...'
                        : 'Cancelar solicitud'}
                    </button>
                  )}
                </div>

                {/* Custom HTML Preview placed by Admin */}
                {selectedRequest.customHtml.trim() !== '' && (
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div
                      className={
                        expandedPreview
                          ? 'fixed inset-4 z-50 bg-white border border-slate-300 rounded-2xl shadow-2xl flex flex-col overflow-hidden'
                          : 'border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs'
                      }
                    >
                      <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <Code2 className="w-4 h-4 text-blue-400" />
                          <span>Vista previa entregada · {selectedRequest.title}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExpandedPreview((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 hover:text-white border border-white/15 rounded-lg hover:bg-white/10 transition-colors"
                        >
                          {expandedPreview ? (
                            <>
                              <Minimize2 className="w-3.5 h-3.5" />
                              <span>Contraer</span>
                            </>
                          ) : (
                            <>
                              <Maximize2 className="w-3.5 h-3.5" />
                              <span>Ampliar</span>
                            </>
                          )}
                        </button>
                      </div>
                      <iframe
                        title={`Vista previa HTML - ${selectedRequest.title}`}
                        srcDoc={selectedRequest.customHtml}
                        sandbox="allow-scripts allow-forms"
                        className={expandedPreview ? 'w-full flex-1 bg-white' : 'w-full h-[440px] bg-white'}
                      />
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      )}
    </div>
  );
};
