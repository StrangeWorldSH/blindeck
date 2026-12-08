import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Calendar,
  ExternalLink,
  Maximize2,
  Minimize2,
  Plus,
  Search,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { PricingConfig, ProjectRequest, RequestStatus } from '../types';
import { StatusIndicator } from './StatusIndicator';
import academicBannerImg from '../assets/images/blindeck_academic_banner_1796689029785.jpg';

interface ClientHomeViewProps {
  requests: ProjectRequest[];
  loading: boolean;
  pricing: PricingConfig;
  onOpenNewRequest: () => void;
}

const isSafeHttpUrl = (url: string) => /^https?:\/\//i.test(url.trim());

export const ClientHomeView: React.FC<ClientHomeViewProps> = ({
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

  return (
    <div className="space-y-6">
      {/* Immersive Studio Banner + Pricing & Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Resumen de proyectos</h2>
              <p className="text-xs text-slate-500">
                Estado en tiempo real de todas tus solicitudes enviadas
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewRequest}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva solicitud</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">Total</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-0.5">
                {counts.total}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Pendientes</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-amber-700 mt-0.5">
                {counts.pendiente}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Pago pendiente</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-indigo-700 mt-0.5">
                {counts.pago}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Confirmados</div>
              <div className="font-mono tabular-nums text-2xl font-bold text-emerald-700 mt-0.5">
                {counts.confirmado}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative bg-slate-950 text-white rounded-2xl p-6 overflow-hidden flex flex-col justify-between gap-4">
          {bannerLoaded && (
            <img
              src={academicBannerImg}
              alt="Tarifas Blindeck"
              referrerPolicy="no-referrer"
              onError={() => setBannerLoaded(false)}
              className="absolute inset-0 w-full h-full object-cover opacity-35"
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-slate-950/65"
            aria-hidden="true"
          />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-blue-300 font-medium">Tarifas vigentes</div>
              <div className="text-base font-bold mt-0.5">Crea con descuentos activos</div>
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-3 pt-2 border-t border-white/15">
            <div>
              <div className="text-[11px] text-slate-300">Web</div>
              <div className="font-mono tabular-nums text-xl font-bold mt-0.5">
                ${pricing.webPrice.toFixed(0)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-300">App</div>
              <div className="font-mono tabular-nums text-xl font-bold mt-0.5">
                ${pricing.appPrice.toFixed(0)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-blue-200">Ambas</div>
              <div className="font-mono tabular-nums text-xl font-bold text-blue-300 mt-0.5">
                ${pricing.bothPrice.toFixed(0)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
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
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar proyecto o materia..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Content Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-white border border-slate-200 rounded-2xl animate-pulse" />
            ))}
          </div>
          <div className="lg:col-span-7 h-96 bg-white border border-slate-200 rounded-2xl animate-pulse" />
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-4">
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
                ? 'Presiona el botón + para elegir qué quieres crear y enviar tu primera solicitud.'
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
              <span>Nueva solicitud</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Request List */}
          <div className="lg:col-span-5 space-y-2.5">
            {filteredRequests.map((req) => {
              const isSelected = selectedRequest?.id === req.id;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedId(req.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-white border-blue-700 ring-1 ring-blue-700 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                      {req.title}
                    </h3>
                    <StatusIndicator status={req.status} />
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600 truncate">
                    {req.userSubjectOrYear}
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                    <span>{req.projectType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-medium text-slate-700">
                      ${req.finalPrice.toFixed(2)} {pricing.currency}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="w-3 h-3" />
                      {req.dueDate}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Project Detail + HTML Preview */}
          {selectedRequest && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                    <span>{selectedRequest.projectType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedRequest.userSubjectOrYear}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Entrega: {selectedRequest.dueDate}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">
                    {selectedRequest.title}
                  </h2>
                </div>
                <StatusIndicator status={selectedRequest.status} />
              </div>

              {/* Confirmed Link Action */}
              {selectedRequest.status === 'confirmado' &&
                selectedRequest.deliveryLink &&
                isSafeHttpUrl(selectedRequest.deliveryLink) && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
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
                      className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Abrir enlace</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

              {selectedRequest.status === 'pago_pendiente' && (
                <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-sm text-indigo-900">
                  Tu solicitud está en estado <strong>Pago pendiente</strong>. Revisa la sección{' '}
                  <strong>Mensajes</strong> para coordinar el pago con administración.
                </div>
              )}

              {/* Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Temática</div>
                  <div className="text-slate-900 mt-0.5">{selectedRequest.topic}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Estilo solicitado</div>
                  <div className="text-slate-900 mt-0.5">{selectedRequest.style}</div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-xs text-slate-500">Descripción</div>
                  <p className="text-slate-800 mt-0.5 whitespace-pre-line leading-relaxed">
                    {selectedRequest.description}
                  </p>
                </div>
                {selectedRequest.notes && (
                  <div className="sm:col-span-2">
                    <div className="text-xs text-slate-500">Notas adicionales</div>
                    <p className="text-slate-700 mt-0.5">{selectedRequest.notes}</p>
                  </div>
                )}
              </div>

              {/* Price Breakdown */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-4 text-slate-600">
                  <span>
                    Total:{' '}
                    <strong className="font-mono tabular-nums text-slate-900">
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
                    className="px-3.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-xl transition-colors"
                  >
                    {cancellingId === selectedRequest.id
                      ? 'Cancelando...'
                      : 'Cancelar solicitud'}
                  </button>
                )}
              </div>

              {/* Custom HTML Preview placed by Admin */}
              {selectedRequest.customHtml.trim() !== '' && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Vista previa entregada
                      </h3>
                      <p className="text-xs text-slate-500">
                        Cargada directamente para este proyecto.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedPreview((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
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

                  <div
                    className={
                      expandedPreview
                        ? 'fixed inset-4 z-50 bg-white border border-slate-300 rounded-2xl shadow-2xl flex flex-col overflow-hidden'
                        : 'border border-slate-200 rounded-xl overflow-hidden bg-white'
                    }
                  >
                    {expandedPreview && (
                      <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                        <span className="text-sm font-semibold text-slate-900">
                          Vista previa · {selectedRequest.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedPreview(false)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-700 border border-slate-200 bg-white rounded-md hover:bg-slate-100"
                        >
                          <Minimize2 className="w-3.5 h-3.5" />
                          Cerrar pantalla completa
                        </button>
                      </div>
                    )}
                    <iframe
                      title={`Vista previa HTML - ${selectedRequest.title}`}
                      srcDoc={selectedRequest.customHtml}
                      sandbox="allow-scripts allow-forms"
                      className={expandedPreview ? 'w-full flex-1 bg-white' : 'w-full h-[420px] bg-white'}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
