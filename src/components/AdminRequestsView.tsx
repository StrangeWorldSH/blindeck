import React, { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Check,
  Code2,
  Eye,
  Link as LinkIcon,
  Mail,
  MessageSquare,
  Phone,
  Search,
  User,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ProjectRequest, RequestStatus } from '../types';
import { StatusIndicator } from './StatusIndicator';

interface AdminRequestsViewProps {
  requests: ProjectRequest[];
  loading: boolean;
  onMessageClient: (user: { uid: string; fullName: string; email: string }) => void;
}

const isValidHttpUrl = (val: string) => /^https?:\/\/.+/i.test(val.trim());

export const AdminRequestsView: React.FC<AdminRequestsViewProps> = ({
  requests,
  loading,
  onMessageClient,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | RequestStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // HTML Editor state
  const [htmlDraft, setHtmlDraft] = useState('');
  const [previewHtml, setPreviewHtml] = useState(false);
  const [savingHtml, setSavingHtml] = useState(false);
  const [htmlFeedback, setHtmlFeedback] = useState<string | null>(null);

  // Confirm status modal (requires link first!)
  const [confirmModalReq, setConfirmModalReq] = useState<ProjectRequest | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const adminStats = useMemo(() => {
    const active = requests.filter(
      (r) => r.status === 'pendiente' || r.status === 'pago_pendiente'
    ).length;
    const confirmed = requests.filter((r) => r.status === 'confirmado');
    const confirmedRevenue = confirmed.reduce((sum, r) => sum + (r.finalPrice || 0), 0);
    return {
      total: requests.length,
      active,
      confirmedCount: confirmed.length,
      confirmedRevenue,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.userName.toLowerCase().includes(q) ||
        r.userEmail.toLowerCase().includes(q) ||
        r.userPhone.toLowerCase().includes(q) ||
        r.userSubjectOrYear.toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, search]);

  const selected = useMemo(
    () => filteredRequests.find((r) => r.id === selectedId) || filteredRequests[0] || null,
    [filteredRequests, selectedId]
  );

  useEffect(() => {
    if (selected) {
      setHtmlDraft(selected.customHtml || '');
      setHtmlFeedback(null);
    }
  }, [selected?.id]);

  const handleStatusChange = async (req: ProjectRequest, nextStatus: RequestStatus) => {
    if (nextStatus === 'confirmado') {
      setConfirmModalReq(req);
      setLinkInput(req.deliveryLink || '');
      setLinkError(null);
      return;
    }

    setUpdatingStatus(true);
    try {
      await updateDoc(doc(db, 'requests', req.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `requests/${req.id}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleConfirmWithLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmModalReq) return;
    const trimmed = linkInput.trim();
    if (!isValidHttpUrl(trimmed) || trimmed.length > 500) {
      setLinkError('Debes ingresar un enlace válido que comience con https:// o http://');
      return;
    }
    setUpdatingStatus(true);
    try {
      await updateDoc(doc(db, 'requests', confirmModalReq.id), {
        status: 'confirmado',
        deliveryLink: trimmed,
        updatedAt: serverTimestamp(),
      });
      setConfirmModalReq(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `requests/${confirmModalReq.id}`);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveHtml = async () => {
    if (!selected) return;
    if (htmlDraft.length > 100000) {
      setHtmlFeedback('El HTML supera el límite máximo permitido (100,000 caracteres).');
      return;
    }
    setSavingHtml(true);
    setHtmlFeedback(null);
    try {
      await updateDoc(doc(db, 'requests', selected.id), {
        customHtml: htmlDraft,
        updatedAt: serverTimestamp(),
      });
      setHtmlFeedback('HTML guardado. El cliente ya puede visualizarlo en su panel.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `requests/${selected.id}`);
    } finally {
      setSavingHtml(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Summary Strip */}
      <section className="bg-[#0b1120] text-white rounded-3xl p-6 grid grid-cols-2 sm:grid-cols-4 gap-5 shadow-md">
        <div>
          <div className="text-xs text-slate-400">Solicitudes totales</div>
          <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold mt-1">
            {adminStats.total}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-400">Por atender</div>
          <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-amber-400 mt-1">
            {adminStats.active}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-400">Confirmadas</div>
          <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-emerald-400 mt-1">
            {adminStats.confirmedCount}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-400">Confirmado (USD)</div>
          <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-blue-300 mt-1">
            ${adminStats.confirmedRevenue.toFixed(2)}
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-xl overflow-x-auto shadow-2xs">
          {(
            [
              { key: 'all', label: `Todas (${requests.length})` },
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

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, correo, teléfono o título..."
            className="w-full pl-10 pr-3.5 py-2 text-sm bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 shadow-2xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 bg-white border border-slate-200/80 rounded-2xl animate-pulse"
              />
            ))}
          </div>
          <div className="lg:col-span-8 h-[520px] bg-white border border-slate-200/80 rounded-3xl animate-pulse" />
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-12 text-center text-sm text-slate-500">
          No hay solicitudes en esta categoría todavía.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* List of Requests */}
          <div className="lg:col-span-4 space-y-3">
            {filteredRequests.map((req) => {
              const isSelected = selected?.id === req.id;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedId(req.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-white border-blue-600 ring-1 ring-blue-600 shadow-sm'
                      : 'bg-white border-slate-200/90 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900 line-clamp-1">
                      {req.title}
                    </div>
                    <StatusIndicator status={req.status} />
                  </div>
                  <div className="text-xs text-slate-700 font-medium mt-1.5">
                    {req.userName} · <span className="capitalize">{req.userAccountType}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span>{req.projectType}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      ${req.finalPrice.toFixed(2)} · {req.dueDate}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Request Detail */}
          {selected && (
            <div className="lg:col-span-8 bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 space-y-6">
              {/* Header + Client Action */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">
                    {selected.projectType} · Entrega deseada:{' '}
                    <span className="font-mono tabular-nums">{selected.dueDate}</span>
                  </div>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
                    {selected.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onMessageClient({
                      uid: selected.userId,
                      fullName: selected.userName,
                      email: selected.userEmail,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0b1120] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Escribir al cliente</span>
                </button>
              </div>

              {/* Client Contact & Academic Data */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50/90 text-sm">
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-slate-500 shrink-0" />
                  <div>
                    <div className="text-xs text-slate-500">Nombre completo</div>
                    <div className="font-semibold text-slate-900">{selected.userName}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-slate-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">Correo electrónico</div>
                    <div className="font-semibold text-slate-900 truncate">{selected.userEmail}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-slate-500 shrink-0" />
                  <div>
                    <div className="text-xs text-slate-500">Número de contacto</div>
                    <div className="font-mono text-slate-900">{selected.userPhone}</div>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Perfil académico</div>
                  <div className="font-semibold text-slate-900 capitalize">
                    {selected.userAccountType} · {selected.userSubjectOrYear}
                  </div>
                </div>
              </div>

              {/* Request Specifications */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                <div>
                  <div className="text-xs font-medium text-slate-400">Temática</div>
                  <div className="text-slate-900 font-medium mt-1">{selected.topic}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-400">Estilo solicitado</div>
                  <div className="text-slate-900 font-medium mt-1">{selected.style}</div>
                </div>
                <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                  <div className="text-xs font-medium text-slate-400">Descripción</div>
                  <p className="text-slate-800 mt-1 whitespace-pre-line leading-relaxed">
                    {selected.description}
                  </p>
                </div>
                {selected.notes && (
                  <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                    <div className="text-xs font-medium text-slate-400">Notas adicionales</div>
                    <p className="text-slate-700 mt-1">{selected.notes}</p>
                  </div>
                )}
                <div>
                  <div className="text-xs font-medium text-slate-400">Precio final</div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 mt-1">
                    ${selected.finalPrice.toFixed(2)} USD{' '}
                    {selected.discountCode && (
                      <span className="text-xs font-normal text-emerald-700">
                        (Código {selected.discountCode} · -{selected.discountPercent}%)
                      </span>
                    )}
                  </div>
                </div>
                {selected.deliveryLink && (
                  <div>
                    <div className="text-xs font-medium text-slate-400">Enlace de entrega</div>
                    <a
                      href={isValidHttpUrl(selected.deliveryLink) ? selected.deliveryLink : '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 hover:underline text-xs break-all mt-1 inline-block"
                    >
                      {selected.deliveryLink}
                    </a>
                  </div>
                )}
              </div>

              {/* Status Controls */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">
                  Cambiar estado de la solicitud
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { key: 'pendiente', label: 'Pendiente' },
                      { key: 'pago_pendiente', label: 'Pago pendiente' },
                      { key: 'confirmado', label: 'Confirmado (pide enlace)' },
                      { key: 'cancelado', label: 'Cancelado' },
                    ] as const
                  ).map((st) => {
                    const active = selected.status === st.key;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleStatusChange(selected, st.key)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* HTML Injection Field for Client */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-blue-700" />
                      <span>HTML para mostrar al cliente</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Pega el código HTML completo que se cargará en el inicio del cliente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewHtml((p) => !p)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{previewHtml ? 'Ver editor' : 'Previsualizar HTML'}</span>
                  </button>
                </div>

                {previewHtml ? (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    <iframe
                      title="Previsualización Admin HTML"
                      srcDoc={htmlDraft}
                      sandbox="allow-scripts allow-forms"
                      className="w-full h-80 bg-white"
                    />
                  </div>
                ) : (
                  <textarea
                    rows={8}
                    value={htmlDraft}
                    onChange={(e) => setHtmlDraft(e.target.value)}
                    placeholder="<!doctype html><html><body><h1>Vista previa del proyecto</h1></body></html>"
                    className="w-full p-4 text-xs font-mono border border-slate-800 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-600 bg-[#0b1120] text-slate-100 placeholder:text-slate-500"
                  />
                )}

                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs">
                    {htmlFeedback && (
                      <span className="text-emerald-700 font-medium flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        {htmlFeedback}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={savingHtml}
                    onClick={() => void handleSaveHtml()}
                    className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
                  >
                    {savingHtml ? 'Guardando...' : 'Guardar HTML'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirm Link Modal */}
      {confirmModalReq && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Confirmar proyecto</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Antes de marcar <strong>{confirmModalReq.title}</strong> como confirmado, ingresa
                  el enlace de entrega que verá el cliente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmModalReq(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmWithLink} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Enlace del proyecto
                </label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    required
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    placeholder="https://tu-enlace-del-proyecto.com"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                {linkError && <p className="text-xs text-red-600 mt-1.5">{linkError}</p>}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmModalReq(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-xl hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-xl"
                >
                  {updatingStatus ? 'Confirmando...' : 'Guardar enlace y confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
