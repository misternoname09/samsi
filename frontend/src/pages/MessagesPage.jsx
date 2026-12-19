import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronUp,
  CornerUpLeft,
  Download,
  Flame,
  Mail,
  Paperclip,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useOnlineUsers } from '../hooks/useOnlineUsers.js';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import { getRoleMeta } from '../lib/roles.js';
import {
  ACCEPT_FLAMMES,
  ACCEPT_FILES,
  downloadAuthenticatedFile,
  formatFileSize,
  getFileBadge,
  isImageFile,
  validateFileClient,
  validateFlammeClient,
} from '../lib/files.js';
import Avatar from '../components/Avatar.jsx';
import MessageText from '../components/MessageText.jsx';
import AuthenticatedImage from '../components/AuthenticatedImage.jsx';
import ReactionBar from '../components/ReactionBar.jsx';
import FlammeMedia from '../components/FlammeMedia.jsx';

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function getDayLabel(iso) {
  const date = new Date(iso);
  const now = new Date();
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (diffDays === 0) return 'Aujourd’hui';
  if (diffDays === 1) return 'Hier';
  return date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function getDayStamp(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export default function MessagesPage() {
  const { user } = useAuth();
  const onlineIds = useOnlineUsers();
  const { peerId: routePeerId } = useParams();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');

  const [threadState, setThreadState] = useState({
    peerId: null,
    peer: null,
    messages: [],
    hasMore: false,
    nextCursor: null,
    error: '',
  });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [actionError, setActionError] = useState('');

  const [texte, setTexte] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [attachedFile, setAttachedFile] = useState(null);
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState(null);
  const [sendAsFlamme, setSendAsFlamme] = useState(false);
  const [sending, setSending] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);

  const containerRef = useRef(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);
  const typingTimerRef = useRef(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const isThreadLoaded = threadState.peerId === routePeerId;
  const messages = isThreadLoaded ? threadState.messages : [];
  const activePeer = isThreadLoaded
    ? threadState.peer
    : conversations.find((c) => c.peer.id === routePeerId)?.peer ?? null;
  const hasMore = isThreadLoaded ? threadState.hasMore : false;
  const nextCursor = isThreadLoaded ? threadState.nextCursor : null;
  const loadingThread = Boolean(routePeerId) && !isThreadLoaded;
  const error = actionError || (isThreadLoaded ? threadState.error : '');

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.peer.nom.toLowerCase().includes(q));
  }, [conversations, search]);

  const loadConversations = useCallback(async () => {
    const data = await api('/messages-prives/conversations');
    setConversations(data.conversations);
    return data.conversations;
  }, []);

  // Chargement initial de la liste des conversations
  useEffect(() => {
    let active = true;
    api('/messages-prives/conversations')
      .then((data) => {
        if (!active) return;
        const list = data.conversations;
        setConversations(list);
        if (!routePeerId && list.length > 0 && window.innerWidth >= 768) {
          navigate(`/messages/${list[0].peer.id}`, { replace: true });
        }
      })
      .catch((err) => {
        if (active) setActionError(err.message);
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, [navigate, routePeerId]);

  // Chargement du fil actif + marquage automatique comme lu
  useEffect(() => {
    if (!routePeerId) return undefined;

    let active = true;

    api(`/messages-prives/avec/${routePeerId}?limit=30`)
      .then((data) => {
        if (!active) return;
        setThreadState({
          peerId: routePeerId,
          peer: data.peer,
          messages: data.messages,
          hasMore: data.hasMore,
          nextCursor: data.nextCursor,
          error: '',
        });
        setActionError('');
        setReplyTo(null);
        setPeerTyping(false);

        // Marque les messages reçus comme lus
        const hasUnreadFromPeer = data.messages.some(
          (m) => m.auteurId === routePeerId && m.destinataireId === user.id && !m.luAt,
        );
        if (hasUnreadFromPeer) {
          api(`/messages-prives/avec/${routePeerId}/lu`, { method: 'POST' })
            .then(() => {
              if (!active) return;
              setConversations((prev) =>
                prev.map((c) => (c.peer.id === routePeerId ? { ...c, nonLus: 0 } : c)),
              );
            })
            .catch(() => {});
        }

        requestAnimationFrame(() => {
          bottomRef.current?.scrollIntoView({ behavior: 'auto' });
        });
      })
      .catch((err) => {
        if (!active) return;
        setThreadState({
          peerId: routePeerId,
          peer: null,
          messages: [],
          hasMore: false,
          nextCursor: null,
          error: err.message,
        });
      });

    return () => {
      active = false;
      if (isTypingRef.current) {
        socket.emit('dm:typing', { destinataireId: routePeerId, typing: false });
        isTypingRef.current = false;
      }
      clearTimeout(typingTimerRef.current);
    };
  }, [routePeerId, user.id]);

  // Événements temps réel Socket.IO (nouveaux MP, lus, supprimés, frappe)
  useEffect(() => {
    const onNewDm = (msg) => {
      const otherPeerId = msg.auteurId === user.id ? msg.destinataireId : msg.auteurId;
      const isActiveConv = routePeerId && otherPeerId === routePeerId;
      const isIncoming = msg.destinataireId === user.id;

      // Met à jour la barre latérale des conversations
      setConversations((prev) => {
        const updated = prev.map((c) => {
          if (c.peer.id !== otherPeerId) return c;
          return {
            ...c,
            nonLus: isIncoming && !isActiveConv ? c.nonLus + 1 : isActiveConv ? 0 : c.nonLus,
            dernierMessage: {
              id: msg.id,
              texte: msg.texte,
              estMoi: msg.auteurId === user.id,
              luAt: msg.luAt,
              createdAt: msg.createdAt,
            },
          };
        });
        return [...updated].sort((a, b) => {
          if (a.dernierMessage && b.dernierMessage) {
            return new Date(b.dernierMessage.createdAt) - new Date(a.dernierMessage.createdAt);
          }
          if (a.dernierMessage) return -1;
          if (b.dernierMessage) return 1;
          return a.peer.nom.localeCompare(b.peer.nom, 'fr');
        });
      });

      if (isActiveConv) {
        setThreadState((prev) => {
          if (prev.peerId !== routePeerId) return prev;
          if (prev.messages.some((m) => m.id === msg.id)) return prev;
          return { ...prev, messages: [...prev.messages, msg] };
        });
        setPeerTyping(false);

        if (isIncoming) {
          socket.emit('dm:read', { peerId: routePeerId });
        }

        requestAnimationFrame(() => {
          bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        });
      }
    };

    const onDmRead = ({ parUserId, luAt }) => {
      if (parUserId !== routePeerId) return;
      setThreadState((prev) => {
        if (prev.peerId !== routePeerId) return prev;
        return {
          ...prev,
          messages: prev.messages.map((m) =>
            m.auteurId === user.id && !m.luAt ? { ...m, luAt } : m,
          ),
        };
      });
    };

    const onDmDeleted = ({ id }) => {
      setThreadState((prev) =>
        prev.peerId
          ? { ...prev, messages: prev.messages.filter((m) => m.id !== id) }
          : prev,
      );
      loadConversations().catch(() => {});
    };

    const onDmTyping = ({ userId, typing }) => {
      if (userId === routePeerId) {
        setPeerTyping(Boolean(typing));
      }
    };

    const onReactions = ({ messageId, salonId, reactions }) => {
      if (salonId !== null) return;
      setThreadState((prev) =>
        prev.peerId
          ? {
              ...prev,
              messages: prev.messages.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
            }
          : prev,
      );
    };

    socket.on('dm:new', onNewDm);
    socket.on('dm:read', onDmRead);
    socket.on('dm:deleted', onDmDeleted);
    socket.on('dm:typing', onDmTyping);
    socket.on('message:reactions', onReactions);

    return () => {
      socket.off('dm:new', onNewDm);
      socket.off('dm:read', onDmRead);
      socket.off('dm:deleted', onDmDeleted);
      socket.off('dm:typing', onDmTyping);
      socket.off('message:reactions', onReactions);
    };
  }, [routePeerId, user.id, loadConversations]);

  const handleLoadOlder = useCallback(async () => {
    if (!routePeerId || !nextCursor || loadingOlder) return;
    const container = containerRef.current;
    const prevHeight = container?.scrollHeight ?? 0;

    setLoadingOlder(true);
    try {
      const data = await api(
        `/messages-prives/avec/${routePeerId}?limit=30&cursor=${encodeURIComponent(nextCursor)}`,
      );
      setThreadState((prev) => {
        if (prev.peerId !== routePeerId) return prev;
        const existing = new Set(prev.messages.map((m) => m.id));
        const older = data.messages.filter((m) => !existing.has(m.id));
        return {
          ...prev,
          messages: [...older, ...prev.messages],
          hasMore: data.hasMore,
          nextCursor: data.nextCursor,
        };
      });
      requestAnimationFrame(() => {
        if (container) container.scrollTop = container.scrollHeight - prevHeight;
      });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }, [routePeerId, nextCursor, loadingOlder]);

  function emitTyping(active) {
    if (!routePeerId || !socket.connected) return;
    if (active && !isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit('dm:typing', { destinataireId: routePeerId, typing: true });
    }
    clearTimeout(typingTimerRef.current);
    if (active) {
      typingTimerRef.current = setTimeout(() => {
        if (isTypingRef.current) {
          isTypingRef.current = false;
          socket.emit('dm:typing', { destinataireId: routePeerId, typing: false });
        }
      }, 2000);
    } else if (isTypingRef.current) {
      isTypingRef.current = false;
      socket.emit('dm:typing', { destinataireId: routePeerId, typing: false });
    }
  }

  function clearAttachment() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setAttachedPreviewUrl(null);
    setAttachedFile(null);
    setSendAsFlamme(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleAttachChange(e) {
    const file = e.target.files?.[0] ?? null;
    setActionError('');
    if (!file) {
      clearAttachment();
      return;
    }
    const validationErr = sendAsFlamme
      ? await validateFlammeClient(file)
      : validateFileClient(file);
    if (validationErr) {
      setActionError(validationErr);
      clearAttachment();
      return;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (isImageFile(file.type, file.name)) {
      const url = URL.createObjectURL(file);
      previewUrlRef.current = url;
      setAttachedPreviewUrl(url);
    } else {
      setAttachedPreviewUrl(null);
    }
    setAttachedFile(file);
  }

  function handleToggleFlamme() {
    if (attachedFile) clearAttachment();
    setSendAsFlamme((current) => !current);
  }

  async function handleDownloadFile(fichier) {
    setActionError('');
    try {
      await downloadAuthenticatedFile(fichier.id, fichier.nom);
    } catch (err) {
      setActionError(err.message);
    }

    function handleFlammeViewed(messageId) {
      setThreadState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.id === messageId ? { ...message, flammeViewed: true } : message,
        ),
      }));
    }
  }

  async function handleSend(e) {
    e?.preventDefault();
    const trimmed = texte.trim();
    if ((!trimmed && !attachedFile) || !routePeerId || sending) return;

    setSending(true);
    setActionError('');
    emitTyping(false);

    try {
      let created;
      if (attachedFile) {
        const formData = new FormData();
        formData.append('fichier', attachedFile);
        if (trimmed) formData.append('texte', trimmed);
        if (replyTo?.id) formData.append('parentId', replyTo.id);
        if (sendAsFlamme) formData.append('flamme', 'true');
        const data = await api(`/fichiers/mp/${routePeerId}`, {
          method: 'POST',
          body: formData,
        });
        created = data.message;
        clearAttachment();
      } else {
        const payload = {
          destinataireId: routePeerId,
          texte: trimmed,
          parentId: replyTo?.id ?? null,
        };
        if (socket.connected) {
          const ack = await new Promise((resolve) => {
            socket.timeout(4000).emit('dm:send', payload, (err, res) => {
              if (err) resolve({ ok: false, fallback: true });
              else resolve(res);
            });
          });
          if (ack?.ok) {
            created = ack.message;
          } else if (ack?.fallback) {
            const data = await api(`/messages-prives/avec/${routePeerId}`, { method: 'POST', body: payload });
            created = data.message;
          } else {
            throw new Error(ack?.error ?? "Impossible d'envoyer le message privé.");
          }
        } else {
          const data = await api(`/messages-prives/avec/${routePeerId}`, { method: 'POST', body: payload });
          created = data.message;
        }
      }

      if (created) {
        setThreadState((prev) =>
          prev.peerId === routePeerId && !prev.messages.some((m) => m.id === created.id)
            ? { ...prev, messages: [...prev.messages, created] }
            : prev,
        );
      }
      setTexte('');
      setReplyTo(null);
      requestAnimationFrame(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        inputRef.current?.focus();
      });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(msg) {
    try {
      await api(`/messages-prives/message/${msg.id}`, { method: 'DELETE' });
      setThreadState((prev) =>
        prev.peerId === routePeerId
          ? { ...prev, messages: prev.messages.filter((m) => m.id !== msg.id) }
          : prev,
      );
      loadConversations().catch(() => {});
    } catch (err) {
      setActionError(err.message);
    }
  }

  return (
    <div className="animate-fade-up mx-auto flex h-[calc(100dvh-4rem)] max-w-6xl overflow-hidden md:px-4 md:py-4">
      <div className="flex h-full w-full overflow-hidden border-slate-200/80 bg-white/90 backdrop-blur-sm md:rounded-3xl md:border md:shadow-lg md:shadow-slate-900/[0.04] dark:border-slate-800/80 dark:bg-slate-900/90 dark:md:shadow-black/30">
        {/* Barre latérale des conversations */}
        <aside
          className={`${
            routePeerId ? 'hidden md:flex' : 'flex'
          } w-full shrink-0 flex-col border-r border-slate-200 bg-slate-50/70 md:w-80 dark:border-slate-800 dark:bg-slate-950/50`}
        >
          <div className="border-b border-slate-200 p-3 dark:border-slate-800">
            <h1 className="mb-2.5 text-sm font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Messages privés
            </h1>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un camarade…"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {loadingList ? (
              <p className="px-3 py-4 text-xs text-slate-500">Chargement des conversations…</p>
            ) : filteredConversations.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-500">Aucun membre trouvé.</p>
            ) : (
              <ul className="space-y-1">
                {filteredConversations.map(({ peer, nonLus, dernierMessage }) => {
                  const active = peer.id === routePeerId;
                  return (
                    <li key={peer.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/messages/${peer.id}`)}
                        className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                          active
                            ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/25'
                            : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <Avatar nom={peer.nom} online={onlineIds.has(peer.id)} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className={`truncate text-sm ${nonLus > 0 && !active ? 'font-bold' : 'font-medium'}`}>
                              {peer.nom}
                            </p>
                            {dernierMessage && (
                              <span
                                className={`shrink-0 text-[11px] ${
                                  active ? 'text-indigo-100' : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {formatTime(dernierMessage.createdAt)}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <p
                              className={`truncate text-xs ${
                                active
                                  ? 'text-indigo-100'
                                  : nonLus > 0
                                    ? 'font-medium text-slate-900 dark:text-slate-100'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {dernierMessage
                                ? `${dernierMessage.estMoi ? 'Vous : ' : ''}${dernierMessage.texte}`
                                : getRoleMeta(peer.role).label}
                            </p>
                            {nonLus > 0 && (
                              <span
                                className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                                  active ? 'bg-white text-indigo-700' : 'bg-rose-600 text-white'
                                }`}
                              >
                                {nonLus}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Zone de conversation 1-à-1 */}
        <section className={`${routePeerId ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>
          {!activePeer && !loadingThread ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-slate-500 dark:text-slate-400">
              <Mail className="mb-3 h-10 w-10 opacity-40" />
              <p className="text-sm font-medium">Sélectionnez un camarade pour ouvrir une conversation privée.</p>
            </div>
          ) : (
            <>
              {/* En-tête de la conversation */}
              <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => navigate('/messages')}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 md:hidden dark:text-slate-300 dark:hover:bg-slate-800"
                  aria-label="Retour aux conversations"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                {activePeer && (
                  <>
                    <Avatar nom={activePeer.nom} online={onlineIds.has(activePeer.id)} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-base font-bold">{activePeer.nom}</h2>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getRoleMeta(activePeer.role).badgeClass}`}
                        >
                          {getRoleMeta(activePeer.role).label}
                        </span>
                      </div>
                      <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {peerTyping ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-400">
                            <span className="inline-flex gap-0.5">
                              <span className="typing-dot" />
                              <span className="typing-dot" />
                              <span className="typing-dot" />
                            </span>
                            En train d’écrire…
                          </span>
                        ) : onlineIds.has(activePeer.id) ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            En ligne
                          </span>
                        ) : (
                          'Conversation privée'
                        )}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Fil des messages */}
              <div ref={containerRef} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
                {hasMore && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={handleLoadOlder}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                      {loadingOlder ? 'Chargement…' : 'Charger les messages précédents'}
                    </button>
                  </div>
                )}

                {loadingThread ? (
                  <p className="py-8 text-center text-sm text-slate-500">Chargement de la conversation…</p>
                ) : messages.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    Aucun message avec {activePeer?.nom} pour le moment. Dites bonjour !
                  </p>
                ) : (
                  messages.map((msg, idx) => {
                    const isMine = msg.auteurId === user.id || msg.estMoi;
                    const canDelete = isMine || user.role === 'ADMIN';
                    const showDayDivider =
                      idx === 0 || getDayStamp(messages[idx - 1].createdAt) !== getDayStamp(msg.createdAt);

                    return (
                      <div key={msg.id}>
                        {showDayDivider && (
                          <div className="my-3 flex items-center gap-3">
                            <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                            <span className="rounded-full border border-slate-200/80 bg-slate-50 px-3 py-0.5 text-[11px] font-semibold capitalize text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                              {getDayLabel(msg.createdAt)}
                            </span>
                            <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                          </div>
                        )}
                        <div className={`group flex items-end gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}>
                        {isMine && (
                          <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTo(msg);
                                inputRef.current?.focus();
                              }}
                              title="Répondre"
                              aria-label="Répondre"
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <CornerUpLeft className="h-3.5 w-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(msg)}
                                title="Supprimer"
                                aria-label="Supprimer le message"
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        <div className={`max-w-[82%] sm:max-w-[70%] ${isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                          <div
                            className={`w-full rounded-2xl px-4 py-2.5 shadow-2xs ${
                              isMine
                                ? 'rounded-br-sm bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-indigo-600/20'
                                : 'rounded-bl-sm border border-slate-200/80 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-800/90 dark:text-slate-100'
                            }`}
                          >
                            {msg.parent && (
                              <div
                                className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-xs ${
                                  isMine
                                    ? 'border-indigo-200 bg-indigo-700/60 text-indigo-100'
                                    : 'border-indigo-400 bg-white/70 text-slate-600 dark:bg-slate-900/60 dark:text-slate-300'
                                }`}
                              >
                                <span className="font-semibold">{msg.parent.auteur?.nom}</span>
                                <p className="truncate opacity-90">{msg.parent.texte}</p>
                              </div>
                            )}

                            {(() => {
                              const hasInlineImage = msg.fichiers?.some((f) => isImageFile(f.type, f.nom));
                              const isDefaultFileLabel =
                                (hasInlineImage || msg.flamme) &&
                                msg.fichiers.length === 1 &&
                                msg.texte === `Fichier partagé : ${msg.fichiers[0].nom}`;
                              return (
                                <>
                                  {!isDefaultFileLabel && (
                                    <MessageText texte={msg.texte} inverted={isMine} />
                                  )}

                                  {msg.fichiers?.length > 0 && (
                                    <div className="mt-2 flex flex-col gap-2">
                                      {msg.fichiers.map((f) => {
                                        if (msg.flamme) {
                                          return (
                                            <FlammeMedia
                                              key={f.id}
                                              message={msg}
                                              fichier={f}
                                              onViewed={handleFlammeViewed}
                                            />
                                          );
                                        }
                                        if (isImageFile(f.type, f.nom)) {
                                          return <AuthenticatedImage key={f.id} fichier={f} variant="chat" />;
                                        }
                                        const badge = getFileBadge(f.type, f.nom);
                                        return (
                                          <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => handleDownloadFile(f)}
                                            className={`inline-flex max-w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                                              isMine
                                                ? 'border-white/25 bg-white/15 text-white hover:bg-white/25'
                                                : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                                            }`}
                                          >
                                            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${badge.className}`}>
                                              {badge.label}
                                            </span>
                                            <span className="min-w-0 truncate font-medium">{f.nom}</span>
                                            <span className="shrink-0 opacity-75">({formatFileSize(f.taille)})</span>
                                            <Download className="h-3.5 w-3.5 shrink-0" />
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </>
                              );
                            })()}

                            <div
                              className={`mt-1 flex items-center justify-end gap-1 text-[11px] ${
                                isMine ? 'text-indigo-100/90' : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              <time>{formatTime(msg.createdAt)}</time>
                              {isMine &&
                                (msg.luAt ? (
                                  <CheckCheck className="h-3.5 w-3.5 text-emerald-200" aria-label="Lu" title="Lu" />
                                ) : (
                                  <Check className="h-3.5 w-3.5 opacity-80" aria-label="Envoyé" title="Envoyé" />
                                ))}
                            </div>
                          </div>

                          <ReactionBar
                            messageId={msg.id}
                            reactions={msg.reactions}
                            currentUserId={user.id}
                            alignRight={isMine}
                            onUpdated={(id, reactions) => {
                              setThreadState((prev) =>
                                prev.peerId === routePeerId
                                  ? {
                                      ...prev,
                                      messages: prev.messages.map((m) => (m.id === id ? { ...m, reactions } : m)),
                                    }
                                  : prev,
                              );
                            }}
                          />
                        </div>

                        {!isMine && (
                          <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTo(msg);
                                inputRef.current?.focus();
                              }}
                              title="Répondre"
                              aria-label="Répondre"
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <CornerUpLeft className="h-3.5 w-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(msg)}
                                title="Supprimer"
                                aria-label="Supprimer le message"
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Zone d'envoi */}
              <div className="border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                {replyTo && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/40">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-indigo-800 dark:text-indigo-300">
                        Réponse à {replyTo.auteur?.nom} :
                      </span>{' '}
                      <span className="text-slate-600 dark:text-slate-300">{replyTo.texte}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      className="rounded p-0.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      aria-label="Annuler la réponse"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {attachedFile && (
                  <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/40">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {attachedPreviewUrl ? (
                        <img
                          src={attachedPreviewUrl}
                          alt={attachedFile.name}
                          className="h-12 w-12 shrink-0 rounded-lg border border-emerald-200 object-cover dark:border-emerald-800"
                        />
                      ) : (
                        <Paperclip className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-emerald-900 dark:text-emerald-200">
                          {attachedFile.name}
                        </p>
                        <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                          {formatFileSize(attachedFile.size)}
                          {attachedPreviewUrl ? ' · Aperçu photo prêt' : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearAttachment}
                      className="rounded-lg p-1 text-slate-500 hover:bg-white/70 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      aria-label="Retirer la pièce jointe"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <form onSubmit={handleSend} className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={sendAsFlamme ? ACCEPT_FLAMMES : ACCEPT_FILES}
                    onChange={handleAttachChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Joindre une photo ou un document (20 Mo max)"
                    aria-label="Joindre un fichier"
                    className={`shrink-0 rounded-xl border p-2.5 transition ${
                      attachedFile
                        ? 'border-emerald-400 bg-emerald-100 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200'
                        : 'border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Paperclip className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFlamme}
                    title={sendAsFlamme ? 'Annuler le mode flamme' : 'Envoyer une flamme (vue une fois)'}
                    aria-label={sendAsFlamme ? 'Annuler le mode flamme' : 'Envoyer une flamme'}
                    className={`shrink-0 rounded-xl border p-2.5 transition ${
                      sendAsFlamme
                        ? 'border-orange-400 bg-orange-100 text-orange-800 dark:border-orange-700 dark:bg-orange-950/70 dark:text-orange-200'
                        : 'border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Flame className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={texte}
                    onChange={(e) => {
                      setTexte(e.target.value);
                      emitTyping(Boolean(e.target.value.trim()));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={`Écrire un message privé à ${activePeer?.nom ?? '…'}`}
                    className="max-h-32 min-h-[2.625rem] flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    disabled={(!texte.trim() && !attachedFile) || sending}
                    aria-label="Envoyer le message privé"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Envoyer</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
