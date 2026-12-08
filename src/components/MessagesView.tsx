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
import { Lock, MessageSquare, Send, UserPlus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ChatMessage, Conversation, SCHEMA_LIMITS, UserProfile } from '../types';

interface MessagesViewProps {
  profile: UserProfile;
  isAdmin: boolean;
  initialTargetUser?: { uid: string; fullName: string; email: string } | null;
  onClearInitialTarget?: () => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  profile,
  isAdmin,
  initialTargetUser,
  onClearInitialTarget,
}) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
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

  // Admin: load user directory so admin can initiate message with any registered user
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
    if (!isAdmin) return { uid: profile.uid, fullName: 'Administración', email: '' };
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
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
      {/* Admin Left Sidebar: Recent Users Who Replied / Messaged */}
      {isAdmin && (
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Conversaciones recientes</h2>
              <p className="text-xs text-slate-500">Ordenadas por respuesta más reciente</p>
            </div>
            <button
              type="button"
              onClick={() => setShowUserPicker((s) => !s)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Nuevo</span>
            </button>
          </div>

          {showUserPicker && (
            <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2 max-h-48 overflow-y-auto">
              <div className="text-xs font-medium text-slate-600">
                Selecciona un usuario para escribirle:
              </div>
              {allUsers.length === 0 ? (
                <p className="text-xs text-slate-500">No hay otros usuarios registrados aún.</p>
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
                    className="w-full text-left px-3 py-2 rounded-lg bg-white border border-slate-200 hover:border-blue-500 text-xs"
                  >
                    <div className="font-semibold text-slate-900">{u.fullName}</div>
                    <div className="text-slate-500 truncate">{u.email}</div>
                  </button>
                ))
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Aún no has iniciado conversaciones. Haz clic en <strong>Nuevo</strong> o abre una
                solicitud para escribir a un cliente.
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.userId === selectedUserId;
                return (
                  <button
                    key={conv.userId}
                    type="button"
                    onClick={() => setSelectedUserId(conv.userId)}
                    className={`w-full text-left p-4 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {conv.userName}
                      </span>
                      {conv.unreadByAdmin && (
                        <span className="text-[11px] font-semibold text-blue-700 whitespace-nowrap">
                          Nuevo mensaje
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{conv.userEmail}</div>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-1">
                      <span className="font-medium">
                        {conv.lastMessageSender === 'admin' ? 'Tú: ' : 'Cliente: '}
                      </span>
                      {conv.lastMessageText}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Message Thread Area */}
      <div className={`${isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'} flex flex-col`}>
        {/* Thread Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {isAdmin
                  ? activeParticipant
                    ? activeParticipant.fullName
                    : 'Selecciona una conversación'
                  : 'Mensajes con Administración'}
              </h3>
              <p className="text-xs text-slate-500">
                {isAdmin
                  ? activeParticipant?.email || 'Elige un usuario en la lista para ver el historial.'
                  : clientCanReply
                    ? 'Historial activo · Puedes responder al administrador.'
                    : 'Solo el administrador puede iniciar la conversación.'}
              </p>
            </div>
          </div>
        </div>

        {/* Message History */}
        <div className="flex-1 p-6 space-y-3 overflow-y-auto max-h-[420px] bg-slate-50/50">
          {!isAdmin && !clientCanReply ? (
            <div className="h-full flex items-center justify-center py-12">
              <div className="max-w-md text-center space-y-3 bg-white border border-slate-200 rounded-xl p-6">
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Bandeja en espera del administrador
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Los clientes no pueden iniciar conversaciones nuevas. Si el administrador te
                  escribe respecto a tu proyecto o pago, podrás ver el historial y responder aquí
                  mismo.
                </p>
              </div>
            </div>
          ) : isAdmin && !activeParticipant ? (
            <div className="h-full flex items-center justify-center py-12 text-sm text-slate-500">
              Elige una conversación existente o inicia una nueva con el botón <strong>Nuevo</strong>.
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex items-center justify-center py-12 text-sm text-slate-500">
              No hay mensajes todavía. Escribe el primer mensaje abajo para iniciar el historial.
            </div>
          ) : (
            messages.map((msg) => {
              const isMine =
                (isAdmin && msg.senderRole === 'admin') ||
                (!isAdmin && msg.senderRole === 'client');
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div className="text-[11px] text-slate-500 mb-1 px-1">
                    {msg.senderRole === 'admin' ? 'Administrador' : msg.senderName}
                  </div>
                  <div
                    className={`max-w-[80%] px-4 py-2.5 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                      isMine
                        ? 'bg-blue-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-900'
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
          className="p-4 border-t border-slate-200 bg-white flex items-center gap-2.5"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={(!isAdmin && !clientCanReply) || (isAdmin && !activeParticipant) || sending}
            maxLength={SCHEMA_LIMITS.messageMax}
            placeholder={
              !isAdmin && !clientCanReply
                ? 'Podrás responder cuando el administrador te escriba...'
                : 'Escribe un mensaje...'
            }
            className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
          />
          <button
            type="submit"
            disabled={
              !draft.trim() ||
              sending ||
              (!isAdmin && !clientCanReply) ||
              (isAdmin && !activeParticipant)
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Enviando...' : 'Enviar'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
