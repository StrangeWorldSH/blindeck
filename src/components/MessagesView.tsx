import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Lock, MessageSquare, Search, Send, UserPlus, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ChatMessage, Conversation, SCHEMA_LIMITS, UserProfile } from '../types';

interface MessagesViewProps {
  profile: UserProfile;
  isAdmin: boolean;
  initialTargetUser?: { uid: string; fullName: string; email: string } | null;
  onClearInitialTarget?: () => void;
}

function getInitials(name?: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0][0] || 'U').toUpperCase();
}

function formatTime(ts: unknown): string {
  const millis = (ts as { toMillis?: () => number } | undefined)?.toMillis?.();
  if (!millis) return '';
  return new Date(millis).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  profile,
  isAdmin,
  initialTargetUser,
  onClearInitialTarget,
}) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [threadSearch, setThreadSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    isAdmin ? initialTargetUser?.uid || null : profile.uid
  );
  const [pendingTarget, setPendingTarget] = useState<{
    uid: string;
    fullName: string;
    email: string;
  } | null>(initialTargetUser || null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showUserPicker, setShowUserPicker] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isAdmin && initialTargetUser) {
      setSelectedUserId(initialTargetUser.uid);
      setPendingTarget(initialTargetUser);
      onClearInitialTarget?.();
    }
  }, [isAdmin, initialTargetUser, onClearInitialTarget]);

  // Subscribe to conversations
  useEffect(() => {
    if (isAdmin) {
      const q = query(
        collection(db, 'conversations'),
        orderBy('lastMessageAt', 'desc'),
        limit(100)
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as Conversation);
          setConversations(list);
          if (!selectedUserId && list.length > 0) {
            setSelectedUserId(list[0].userId);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
      );
      return unsub;
    } else {
      const convRef = doc(db, 'conversations', profile.uid);
      const unsub = onSnapshot(
        convRef,
        (snap) => {
          if (snap.exists()) {
            setConversations([snap.data() as Conversation]);
          } else {
            setConversations([]);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `conversations/${profile.uid}`)
      );
      return unsub;
    }
  }, [isAdmin, profile.uid]);

  // Admin: load user directory
  useEffect(() => {
    if (!isAdmin) return;
    const q = query(collection(db, 'users'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setAllUsers(
          snap.docs
            .map((d) => d.data() as UserProfile)
            .filter((u) => u.uid !== profile.uid)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );
    return unsub;
  }, [isAdmin, profile.uid]);

  const activeConversationId = isAdmin ? selectedUserId : profile.uid;

  const activeConversation = useMemo(
    () => conversations.find((c) => c.userId === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const filteredConversations = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.userName.toLowerCase().includes(q) ||
        c.userEmail.toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
    );
  }, [conversations, threadSearch]);

  // Subscribe to messages for the active conversation
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'conversations', activeConversationId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(snap.docs.map((d) => d.data() as ChatMessage));
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `conversations/${activeConversationId}/messages`)
    );
    return unsub;
  }, [activeConversationId]);

  // Mark unread as read when opened
  useEffect(() => {
    if (!activeConversation) return;
    if (isAdmin && activeConversation.unreadByAdmin) {
      void updateDoc(doc(db, 'conversations', activeConversation.userId), {
        unreadByAdmin: false,
      }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConversation.userId}`)
      );
    } else if (!isAdmin && activeConversation.unreadByClient) {
      void updateDoc(doc(db, 'conversations', activeConversation.userId), {
        unreadByClient: false,
      }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConversation.userId}`)
      );
    }
  }, [activeConversation, isAdmin]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const clientCanReply = !isAdmin && Boolean(activeConversation?.adminInitiated);

  const activeParticipant = useMemo(() => {
    if (!isAdmin) return { uid: profile.uid, fullName: 'Administración Blindeck', email: 'Soporte y entregas' };
    if (activeConversation) {
      return {
        uid: activeConversation.userId,
        fullName: activeConversation.userName,
        email: activeConversation.userEmail,
      };
    }
    if (pendingTarget && pendingTarget.uid === selectedUserId) {
      return pendingTarget;
    }
    const fromUsers = allUsers.find((u) => u.uid === selectedUserId);
    if (fromUsers) {
      return { uid: fromUsers.uid, fullName: fromUsers.fullName, email: fromUsers.email };
    }
    return null;
  }, [isAdmin, profile.uid, activeConversation, pendingTarget, selectedUserId, allUsers]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || text.length > SCHEMA_LIMITS.messageMax) return;
    if (!activeConversationId) return;
    if (!isAdmin && !clientCanReply) return;

    setSending(true);
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const convRef = doc(db, 'conversations', activeConversationId);
    const msgRef = doc(db, 'conversations', activeConversationId, 'messages', msgId);

    try {
      const batch = writeBatch(db);
      if (isAdmin) {
        const targetInfo = activeParticipant || {
          uid: activeConversationId,
          fullName: 'Usuario',
          email: 'usuario@correo.com',
        };
        if (activeConversation) {
          batch.update(convRef, {
            adminInitiated: true,
            lastMessageText: text.slice(0, 500),
            lastMessageSender: 'admin',
            lastMessageAt: serverTimestamp(),
            unreadByAdmin: false,
            unreadByClient: true,
          });
        } else {
          batch.set(convRef, {
            userId: targetInfo.uid,
            userName: targetInfo.fullName,
            userEmail: targetInfo.email,
            adminInitiated: true,
            lastMessageText: text.slice(0, 500),
            lastMessageSender: 'admin',
            lastMessageAt: serverTimestamp(),
            unreadByAdmin: false,
            unreadByClient: true,
          });
        }
        batch.set(msgRef, {
          id: msgId,
          senderId: profile.uid,
          senderRole: 'admin',
          senderName: profile.fullName || 'Administrador',
          text,
          createdAt: serverTimestamp(),
        });
      } else {
        batch.update(convRef, {
          lastMessageText: text.slice(0, 500),
          lastMessageSender: 'client',
          lastMessageAt: serverTimestamp(),
          unreadByAdmin: true,
          unreadByClient: false,
        });
        batch.set(msgRef, {
          id: msgId,
          senderId: profile.uid,
          senderRole: 'client',
          senderName: profile.fullName,
          text,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setDraft('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `conversations/${activeConversationId}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-9.5rem)] min-h-[540px] max-h-[820px] shadow-xs">
      {/* Admin Left Directory */}
      {isAdmin && (
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col min-h-0 bg-white">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Conversaciones</h2>
                <p className="text-[11px] text-slate-500">Ordenadas por respuesta reciente</p>
              </div>
              <button
                type="button"
                onClick={() => setShowUserPicker((s) => !s)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 whitespace-nowrap transition-colors"
              >
                {showUserPicker ? (
                  <>
                    <X className="w-3.5 h-3.5" />
                    <span>Cerrar</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Nuevo</span>
                  </>
                )}
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Buscar conversación..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {showUserPicker && (
            <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2 max-h-52 overflow-y-auto">
              <div className="text-[11px] font-semibold text-slate-600 px-1">
                Selecciona un usuario registrado:
              </div>
              {allUsers.length === 0 ? (
                <p className="text-xs text-slate-500 px-1">No hay usuarios registrados aún.</p>
              ) : (
                allUsers.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      setSelectedUserId(u.uid);
                      setPendingTarget({ uid: u.uid, fullName: u.fullName, email: u.email });
                      setShowUserPicker(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-600 text-xs transition-colors flex items-center gap-2.5"
                  >
                    <div className="w-7 h-7 rounded-lg bg-slate-900 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                      {getInitials(u.fullName)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{u.fullName}</div>
                      <div className="text-slate-500 truncate">{u.email}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {conversations.length === 0
                  ? 'Aún no has iniciado conversaciones. Pulsa Nuevo o abre una solicitud.'
                  : 'Ninguna conversación coincide con tu búsqueda.'}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.userId === selectedUserId;
                const timeStr = formatTime(conv.lastMessageAt);
                return (
                  <button
                    key={conv.userId}
                    type="button"
                    onClick={() => setSelectedUserId(conv.userId)}
                    className={`w-full text-left p-4 transition-colors flex items-start gap-3 ${
                      isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {getInitials(conv.userName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {conv.userName}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                          {timeStr}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-slate-600 line-clamp-1">
                          <span className="font-medium">
                            {conv.lastMessageSender === 'admin' ? 'Tú: ' : ''}
                          </span>
                          {conv.lastMessageText}
                        </p>
                        {conv.unreadByAdmin && (
                          <span className="text-[11px] font-bold text-blue-700 whitespace-nowrap shrink-0">
                            Nuevo
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Message Thread Desk */}
      <div className={`${isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'} flex flex-col min-h-0`}>
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-slate-200/80 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0b1120] text-white font-bold text-xs flex items-center justify-center shrink-0">
              {activeParticipant ? (
                getInitials(activeParticipant.fullName)
              ) : (
                <MessageSquare className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                {isAdmin
                  ? activeParticipant
                    ? activeParticipant.fullName
                    : 'Selecciona una conversación'
                  : 'Mensajes con Administración'}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {isAdmin
                  ? activeParticipant?.email || 'Elige un usuario en la lista para ver el historial.'
                  : clientCanReply
                    ? 'Historial activo · Puedes responder al administrador en tiempo real.'
                    : 'Bandeja protegida · Solo administración inicia nuevos hilos.'}
              </p>
            </div>
          </div>
        </div>

        {/* Message History Canvas */}
        <div className="flex-1 p-5 sm:p-6 space-y-4 overflow-y-auto bg-[#f6f8fc] studio-grid-bg min-h-0">
          {!isAdmin && !clientCanReply ? (
            <div className="h-full flex items-center justify-center">
              <div className="max-w-md text-center space-y-3 bg-white border border-slate-200/90 rounded-2xl p-7 shadow-xs">
                <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <h4 className="text-base font-bold text-slate-900">
                  En espera de contacto inicial
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Los clientes no pueden iniciar conversaciones nuevas. Cuando administración te
                  escriba sobre tu proyecto o pago, este chat se activará automáticamente para
                  responder y ver todo el historial.
                </p>
              </div>
            </div>
          ) : isAdmin && !activeParticipant ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              Elige una conversación existente o inicia una nueva con <strong>Nuevo</strong>.
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              No hay mensajes todavía. Escribe el primer mensaje abajo para iniciar el historial.
            </div>
          ) : (
            messages.map((msg) => {
              const isMine =
                (isAdmin && msg.senderRole === 'admin') ||
                (!isAdmin && msg.senderRole === 'client');
              const msgTime = formatTime(msg.createdAt);
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1 px-1">
                    <span className="font-medium">
                      {msg.senderRole === 'admin' ? 'Administrador' : msg.senderName}
                    </span>
                    {msgTime && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{msgTime}</span>
                      </>
                    )}
                  </div>
                  <div
                    className={`max-w-[82%] sm:max-w-[70%] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isMine
                        ? 'bg-blue-700 text-white rounded-2xl rounded-br-sm shadow-xs'
                        : 'bg-white border border-slate-200/90 text-slate-900 rounded-2xl rounded-bl-sm shadow-2xs'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="p-4 border-t border-slate-200/80 bg-white flex items-center gap-3 shrink-0"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={(!isAdmin && !clientCanReply) || (isAdmin && !activeParticipant) || sending}
            maxLength={SCHEMA_LIMITS.messageMax}
            placeholder={
              !isAdmin && !clientCanReply
                ? 'Podrás responder cuando administración te escriba...'
                : 'Escribe un mensaje...'
            }
            className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white disabled:bg-slate-100 disabled:text-slate-400 transition-colors"
          />
          <button
            type="submit"
            disabled={
              !draft.trim() ||
              sending ||
              (!isAdmin && !clientCanReply) ||
              (isAdmin && !activeParticipant)
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Enviando...' : 'Enviar'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
