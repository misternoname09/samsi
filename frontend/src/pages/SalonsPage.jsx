import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  ChevronUp,
  CornerUpLeft,
  Download,
  Eye,
  EyeOff,
  Flame,
  FolderKanban,
  FolderOpen,
  Hash,
  Paperclip,
  Plus,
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
import MessageText from '../components/MessageText.jsx';
import Avatar from '../components/Avatar.jsx';
import AuthenticatedImage from '../components/AuthenticatedImage.jsx';
import ReactionBar from '../components/ReactionBar.jsx';
import FlammeMedia from '../components/FlammeMedia.jsx';

const SALON_ICON = {
  GENERAL: Hash,
  MATIERE: BookOpen,
  PROJET: FolderKanban,
};

const SALON_TYPE_LABEL = {
  GENERAL: 'Général',
  MATIERE: 'Matière',
  PROJET: 'Projet',
};

function formatMessageTime(iso) {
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

export default function SalonsPage() {
  const { user } = useAuth();
  const onlineIds = useOnlineUsers();
  const { salonId: routeSalonId } = useParams();
  const navigate = useNavigate();

  const canCreateSalon = user.role === 'DELEGUE' || user.role === 'ADMIN';
  const isAdmin = user.role === 'ADMIN';

  const [salons, setSalons] = useState([]);
  const [membres, setMembres] = useState([]);
  const [loadingSalons, setLoadingSalons] = useState(true);

  const [chatState, setChatState] = useState({
    salonId: null,
    messages: [],
    hasMore: false,
    nextCursor: null,
    error: '',
  });
  const [loadingOlder, setLoadingOlder] = useState(false);

  const isCurrentChatLoaded = chatState.salonId === routeSalonId;
  const messages = isCurrentChatLoaded ? chatState.messages : [];
  const hasMore = isCurrentChatLoaded ? chatState.hasMore : false;
  const nextCursor = isCurrentChatLoaded ? chatState.nextCursor : null;
  const loadingMessages = Boolean(routeSalonId) && !isCurrentChatLoaded;
  const [actionError, setActionError] = useState('');
  const error = actionError || (isCurrentChatLoaded ? chatState.error : '');

  // Formulaire nouveau salon
  const [showNewSalon, setShowNewSalon] = useState(false);
  const [newSalonNom, setNewSalonNom] = useState('');
  const [newSalonType, setNewSalonType] = useState('MATIERE');
  const [creatingSalon, setCreatingSalon] = useState(false);
  const [salonFormError, setSalonFormError] = useState('');

  // Rédaction de message
  const [texte, setTexte] = useState('');
  const [anonyme, setAnonyme] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [attachedFile, setAttachedFile] = useState(null);
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState(null);
  const [sendAsFlamme, setSendAsFlamme] = useState(false);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});

  // Autocomplétion @mention
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const messagesContainerRef = useRef(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);
  const typingTimerRef = useRef(null);
  const isTypingRef = useRef(false);

  const activeSalon = useMemo(
    () => salons.find((s) => s.id === routeSalonId) ?? null,
    [salons, routeSalonId],
  );

  const memberNames = useMemo(() => membres.map((m) => m.nom), [membres]);

  const mentionSuggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return membres
      .filter((m) => m.nom.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, membres]);

  // Chargement initial des salons et membres
  useEffect(() => {
    let active = true;
    Promise.all([api('/salons'), api('/classe/membres')])
      .then(([salonsRes, membresRes]) => {
        if (!active) return;
        setSalons(salonsRes.salons);
        setMembres(membresRes.membres);
        // Sur grand écran, ouvre automatiquement le premier salon (Général) si aucun n'est choisi
        if (!routeSalonId && salonsRes.salons.length > 0 && window.innerWidth >= 768) {
          navigate(`/salons/${salonsRes.salons[0].id}`, { replace: true });
        }
      })
      .catch((err) => {
        if (active) setActionError(err.message);
      })
      .finally(() => {
        if (active) setLoadingSalons(false);
      });

    return () => {
      active = false;
    };
  }, [navigate, routeSalonId]);

  // Événements temps réel au niveau de la classe (création / suppression de salon)
  useEffect(() => {
    const onSalonCreated = (salon) => {
      setSalons((prev) => (prev.some((s) => s.id === salon.id) ? prev : [...prev, salon]));
    };
    const onSalonDeleted = ({ id }) => {
      setSalons((prev) => prev.filter((s) => s.id !== id));
      if (routeSalonId === id) {
        navigate('/salons', { replace: true });
      }
    };

    socket.on('salon:created', onSalonCreated);
    socket.on('salon:deleted', onSalonDeleted);
    return () => {
      socket.off('salon:created', onSalonCreated);
      socket.off('salon:deleted', onSalonDeleted);
    };
  }, [navigate, routeSalonId]);

  // Chargement de l'historique + abonnement Socket.IO au salon actif
  useEffect(() => {
    if (!routeSalonId) return undefined;

    let active = true;

    api(`/salons/${routeSalonId}/messages?limit=30`)
      .then((data) => {
        if (!active) return;
        setChatState({
          salonId: routeSalonId,
          messages: data.messages,
          hasMore: data.hasMore,
          nextCursor: data.nextCursor,
          error: '',
        });
        setActionError('');
        setReplyTo(null);
        setTypingUsers({});
        requestAnimationFrame(() => {
          bottomRef.current?.scrollIntoView({ behavior: 'auto' });
        });
      })
      .catch((err) => {
        if (!active) return;
        setChatState({
          salonId: routeSalonId,
          messages: [],
          hasMore: false,
          nextCursor: null,
          error: err.message,
        });
      });

    const joinRoom = () => {
      socket.emit('salon:join', routeSalonId);
    };

    if (socket.connected) joinRoom();
    socket.on('connect', joinRoom);

    const onNewMessage = (msg) => {
      if (msg.salonId !== routeSalonId) return;
      setChatState((prev) => {
        if (prev.salonId !== routeSalonId) return prev;
        const existingIndex = prev.messages.findIndex((m) => m.id === msg.id);
        if (existingIndex !== -1) {
          const updated = [...prev.messages];
          updated[existingIndex] = {
            ...updated[existingIndex],
            ...msg,
            estMoi: updated[existingIndex].estMoi || msg.estMoi,
          };
          return { ...prev, messages: updated };
        }
        return { ...prev, messages: [...prev.messages, msg] };
      });
      setSalons((prev) =>
        prev.map((s) => (s.id === routeSalonId ? { ...s, nbMessages: (s.nbMessages ?? 0) + 1 } : s)),
      );
      requestAnimationFrame(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      });
    };

    const onDeletedMessage = ({ id, salonId }) => {
      if (salonId !== routeSalonId) return;
      setChatState((prev) =>
        prev.salonId === routeSalonId
          ? { ...prev, messages: prev.messages.filter((m) => m.id !== id) }
          : prev,
      );
      setSalons((prev) =>
        prev.map((s) => (s.id === routeSalonId ? { ...s, nbMessages: Math.max(0, (s.nbMessages ?? 1) - 1) } : s)),
      );
    };

    const onTyping = ({ salonId, userId, nom, typing }) => {
      if (salonId !== routeSalonId || userId === user.id) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (typing) {
          next[userId] = nom;
        } else {
          delete next[userId];
        }
        return next;
      });
    };

    const onReactions = ({ messageId, salonId, reactions }) => {
      if (salonId !== routeSalonId) return;
      setChatState((prev) =>
        prev.salonId === routeSalonId
          ? {
              ...prev,
              messages: prev.messages.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
            }
          : prev,
      );
    };

    socket.on('message:new', onNewMessage);
    socket.on('message:deleted', onDeletedMessage);
    socket.on('message:reactions', onReactions);
    socket.on('salon:typing', onTyping);

    return () => {
      active = false;
      socket.off('connect', joinRoom);
      socket.off('message:new', onNewMessage);
      socket.off('message:deleted', onDeletedMessage);
      socket.off('message:reactions', onReactions);
      socket.off('salon:typing', onTyping);
      socket.emit('salon:leave', routeSalonId);
      if (isTypingRef.current) {
        socket.emit('salon:typing', { salonId: routeSalonId, typing: false });
        isTypingRef.current = false;
      }
      clearTimeout(typingTimerRef.current);
    };
  }, [routeSalonId, user.id]);

  // Chargement progressif de l'historique plus ancien
  const handleLoadOlder = useCallback(async () => {
    if (!routeSalonId || !nextCursor || loadingOlder) return;
    const container = messagesContainerRef.current;
    const prevHeight = container?.scrollHeight ?? 0;

    setLoadingOlder(true);
    try {
      const data = await api(`/salons/${routeSalonId}/messages?limit=30&cursor=${encodeURIComponent(nextCursor)}`);
      setChatState((prev) => {
        if (prev.salonId !== routeSalonId) return prev;
        const existingIds = new Set(prev.messages.map((m) => m.id));
        const older = data.messages.filter((m) => !existingIds.has(m.id));
        return {
          ...prev,
          messages: [...older, ...prev.messages],
          hasMore: data.hasMore,
          nextCursor: data.nextCursor,
        };
      });
      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevHeight;
        }
      });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }, [routeSalonId, nextCursor, loadingOlder]);

  async function handleCreateSalon(e) {
    e.preventDefault();
    setSalonFormError('');
    setCreatingSalon(true);
    try {
      const data = await api('/salons', {
        method: 'POST',
        body: { nom: newSalonNom, type: newSalonType },
      });
      setSalons((prev) => (prev.some((s) => s.id === data.salon.id) ? prev : [...prev, data.salon]));
      setNewSalonNom('');
      setNewSalonType('MATIERE');
      setShowNewSalon(false);
      navigate(`/salons/${data.salon.id}`);
    } catch (err) {
      setSalonFormError(err.message);
    } finally {
      setCreatingSalon(false);
    }
  }

  async function handleDeleteSalon(salon) {
    if (!window.confirm(`Supprimer le salon « ${salon.nom} » et tous ses messages ?`)) return;
    try {
      await api(`/salons/${salon.id}`, { method: 'DELETE' });
      setSalons((prev) => prev.filter((s) => s.id !== salon.id));
      if (routeSalonId === salon.id) {
        navigate('/salons', { replace: true });
      }
    } catch (err) {
      setActionError(err.message);
    }
  }

  function updateMentionState(value, cursorPos) {
    const beforeCursor = value.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([^\s@]{0,30})$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  }

  function insertMention(member) {
    const input = inputRef.current;
    const cursorPos = input?.selectionStart ?? texte.length;
    const beforeCursor = texte.slice(0, cursorPos);
    const afterCursor = texte.slice(cursorPos);
    const replaced = beforeCursor.replace(/(^|\s)@[^\s@]*$/, `$1@${member.nom} `);
    setTexte(replaced + afterCursor);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      if (input) {
        input.focus();
        input.setSelectionRange(replaced.length, replaced.length);
      }
    });
  }

  function emitTypingSignal(active) {
    if (!routeSalonId || anonyme || !socket.connected) return;
    if (active && !isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit('salon:typing', { salonId: routeSalonId, typing: true });
    }
    clearTimeout(typingTimerRef.current);
    if (active) {
      typingTimerRef.current = setTimeout(() => {
        if (isTypingRef.current) {
          isTypingRef.current = false;
          socket.emit('salon:typing', { salonId: routeSalonId, typing: false });
        }
      }, 2000);
    } else if (isTypingRef.current) {
      isTypingRef.current = false;
      socket.emit('salon:typing', { salonId: routeSalonId, typing: false });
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
      const nextUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextUrl;
      setAttachedPreviewUrl(nextUrl);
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
      setChatState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.id === messageId ? { ...message, flammeViewed: true } : message,
        ),
      }));
    }
  }

  async function handleSendMessage(e) {
    e?.preventDefault();
    const trimmed = texte.trim();
    if ((!trimmed && !attachedFile) || !routeSalonId || sending) return;

    setSending(true);
    setActionError('');
    emitTypingSignal(false);

    try {
      let createdMsg;
      if (attachedFile) {
        const formData = new FormData();
        formData.append('fichier', attachedFile);
        if (trimmed) formData.append('texte', trimmed);
        if (anonyme) formData.append('anonyme', 'true');
        if (sendAsFlamme) formData.append('flamme', 'true');
        const data = await api(`/fichiers/salon/${routeSalonId}`, {
          method: 'POST',
          body: formData,
        });
        createdMsg = data.message;
        clearAttachment();
      } else {
        const payload = {
          salonId: routeSalonId,
          texte: trimmed,
          parentId: replyTo?.id ?? null,
          anonyme,
        };
        if (socket.connected) {
          const ack = await new Promise((resolve) => {
            socket.timeout(4000).emit('message:send', payload, (err, res) => {
              if (err) resolve({ ok: false, fallback: true });
              else resolve(res);
            });
          });
          if (ack?.ok) {
            createdMsg = ack.message;
          } else if (ack?.fallback) {
            const data = await api(`/salons/${routeSalonId}/messages`, { method: 'POST', body: payload });
            createdMsg = data.message;
          } else {
            throw new Error(ack?.error ?? "Impossible d'envoyer le message.");
          }
        } else {
          const data = await api(`/salons/${routeSalonId}/messages`, { method: 'POST', body: payload });
          createdMsg = data.message;
        }
      }

      if (createdMsg) {
        setChatState((prev) =>
          prev.salonId === routeSalonId && !prev.messages.some((m) => m.id === createdMsg.id)
            ? { ...prev, messages: [...prev.messages, createdMsg] }
            : prev,
        );
      }
      setTexte('');
      setReplyTo(null);
      setMentionQuery(null);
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

  async function handleDeleteMessage(msg) {
    if (!routeSalonId) return;
    try {
      await api(`/salons/${routeSalonId}/messages/${msg.id}`, { method: 'DELETE' });
      setChatState((prev) =>
        prev.salonId === routeSalonId
          ? { ...prev, messages: prev.messages.filter((m) => m.id !== msg.id) }
          : prev,
      );
    } catch (err) {
      setActionError(err.message);
    }
  }

  function handleKeyDown(e) {
    if (mentionSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((i) => (i + 1) % mentionSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((i) => (i - 1 + mentionSuggestions.length) % mentionSuggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(mentionSuggestions[mentionIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setMentionQuery(null);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  }

  const typingNames = Object.values(typingUsers);

  return (
    <div className="animate-fade-up mx-auto flex h-[calc(100dvh-4rem)] max-w-6xl overflow-hidden md:px-4 md:py-4">
      <div className="flex h-full w-full overflow-hidden border-slate-200/80 bg-white/90 backdrop-blur-sm md:rounded-3xl md:border md:shadow-lg md:shadow-slate-900/[0.04] dark:border-slate-800/80 dark:bg-slate-900/90 dark:md:shadow-black/30">
        {/* Barre latérale des salons */}
        <aside
          className={`${
            routeSalonId ? 'hidden md:flex' : 'flex'
          } w-full shrink-0 flex-col border-r border-slate-200 bg-slate-50/70 md:w-72 dark:border-slate-800 dark:bg-slate-950/50`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h1 className="text-sm font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Salons de la classe
            </h1>
            {canCreateSalon && (
              <button
                type="button"
                onClick={() => {
                  setShowNewSalon((v) => !v);
                  setSalonFormError('');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Nouveau
              </button>
            )}
          </div>

          {canCreateSalon && showNewSalon && (
            <form
              onSubmit={handleCreateSalon}
              className="space-y-2.5 border-b border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              {salonFormError && (
                <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {salonFormError}
                </p>
              )}
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={newSalonNom}
                onChange={(e) => setNewSalonNom(e.target.value)}
                placeholder="Nom du salon (ex. Vision IA)"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="flex items-center gap-2">
                <select
                  value={newSalonType}
                  onChange={(e) => setNewSalonType(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="MATIERE">Matière</option>
                  <option value="PROJET">Projet</option>
                </select>
                <button
                  type="submit"
                  disabled={creatingSalon}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  Créer
                </button>
              </div>
            </form>
          )}

          <div className="flex-1 overflow-y-auto p-2">
            {loadingSalons ? (
              <p className="px-3 py-4 text-xs text-slate-500">Chargement des salons…</p>
            ) : (
              <ul className="space-y-1">
                {salons.map((salon) => {
                  const Icon = SALON_ICON[salon.type] ?? Hash;
                  const active = salon.id === routeSalonId;
                  return (
                    <li key={salon.id} className="group flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/salons/${salon.id}`)}
                        className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition ${
                          active
                            ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/25'
                            : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{salon.nom}</p>
                          <p
                            className={`text-[11px] ${
                              active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {SALON_TYPE_LABEL[salon.type] ?? salon.type} · {salon.nbMessages ?? 0} msg
                          </p>
                        </div>
                      </button>
                      {isAdmin && salon.type !== 'GENERAL' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSalon(salon)}
                          title="Supprimer ce salon"
                          aria-label={`Supprimer le salon ${salon.nom}`}
                          className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 group-hover:inline-flex dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Zone principale du salon */}
        <section className={`${routeSalonId ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>
          {!activeSalon ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-slate-500 dark:text-slate-400">
              <Hash className="mb-3 h-10 w-10 opacity-40" />
              <p className="text-sm font-medium">Sélectionnez un salon pour commencer à discuter.</p>
            </div>
          ) : (
            <>
              {/* En-tête du salon actif */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate('/salons')}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 md:hidden dark:text-slate-300 dark:hover:bg-slate-800"
                    aria-label="Retour aux salons"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold">{activeSalon.nom}</h2>
                    <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Salon {SALON_TYPE_LABEL[activeSalon.type]?.toLowerCase()} · {membres.length} membres
                      </span>
                      {onlineIds.size > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          · <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {onlineIds.size} en ligne
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/fichiers/${activeSalon.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Fichiers</span>
                  </Link>
                  {isAdmin && (
                    <span className="hidden items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900 lg:inline-flex dark:bg-amber-950/60 dark:text-amber-300">
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Vue admin
                    </span>
                  )}
                </div>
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

              {/* Liste des messages */}
              <div ref={messagesContainerRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {hasMore && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={handleLoadOlder}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                      {loadingOlder ? 'Chargement…' : 'Charger les messages précédents'}
                    </button>
                  </div>
                )}

                {loadingMessages ? (
                  <p className="py-8 text-center text-sm text-slate-500">Chargement de l’historique…</p>
                ) : messages.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    Aucun message dans ce salon pour le moment. Lancez la discussion !
                  </p>
                ) : (
                  messages.map((msg, idx) => {
                    const isMine = msg.estMoi || (msg.auteurId && msg.auteurId === user.id);
                    const canDelete = isMine || isAdmin;
                    const roleMeta = msg.auteur?.role ? getRoleMeta(msg.auteur.role) : null;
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
                        <article
                          className={`group flex gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-slate-50/90 dark:hover:bg-slate-800/50 ${
                            msg.anonyme
                              ? 'border border-dashed border-slate-200/90 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/35'
                              : ''
                          }`}
                        >
                          {/* Avatar */}
                          <Avatar
                            nom={msg.auteur?.nom}
                            anonyme={msg.anonyme && !isAdmin}
                            online={!msg.anonyme && Boolean(msg.auteurId) && onlineIds.has(msg.auteurId)}
                            size="md"
                          />

                        {/* Contenu */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {msg.anonyme ? (
                              <>
                                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                  Anonyme
                                </span>
                                {isMine && (
                                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    vous
                                  </span>
                                )}
                                {isAdmin && msg.auteur?.nom && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                                    <Eye className="h-3 w-3" aria-hidden="true" />
                                    Admin : {msg.auteur.nom}
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <span className="text-sm font-semibold">{msg.auteur?.nom}</span>
                                {roleMeta && msg.auteur.role !== 'ETUDIANT' && (
                                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}>
                                    {roleMeta.label}
                                  </span>
                                )}
                              </>
                            )}
                            <time className="text-xs text-slate-400 dark:text-slate-500">
                              {formatMessageTime(msg.createdAt)}
                            </time>
                          </div>

                          {msg.parent && (
                            <div className="mt-1 mb-1.5 flex items-start gap-2 rounded-lg border-l-2 border-indigo-400 bg-slate-100/80 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                              <CornerUpLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-70" />
                              <div className="min-w-0">
                                <span className="font-semibold">
                                  {msg.parent.anonyme && !isAdmin
                                    ? 'Anonyme'
                                    : msg.parent.anonyme && isAdmin
                                      ? `Anonyme (${msg.parent.auteur?.nom})`
                                      : msg.parent.auteur?.nom}
                                </span>
                                <p className="truncate opacity-90">{msg.parent.texte}</p>
                              </div>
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
                                  <div className="mt-0.5">
                                    <MessageText
                                      texte={msg.texte}
                                      memberNames={memberNames}
                                      currentUserName={user.nom}
                                    />
                                  </div>
                                )}

                                {msg.fichiers?.length > 0 && (
                                  <div className="mt-2 flex flex-col items-start gap-2">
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
                                          className="inline-flex max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-700"
                                        >
                                          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${badge.className}`}>
                                            {badge.label}
                                          </span>
                                          <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                                            {f.nom}
                                          </span>
                                          <span className="shrink-0 text-slate-400">({formatFileSize(f.taille)})</span>
                                          <Download className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </>
                            );
                          })()}

                          <ReactionBar
                            messageId={msg.id}
                            reactions={msg.reactions}
                            currentUserId={user.id}
                            onUpdated={(id, reactions) => {
                              setChatState((prev) =>
                                prev.salonId === routeSalonId
                                  ? {
                                      ...prev,
                                      messages: prev.messages.map((m) => (m.id === id ? { ...m, reactions } : m)),
                                    }
                                  : prev,
                              );
                            }}
                          />
                        </div>

                        {/* Actions message */}
                        <div className="flex shrink-0 items-start gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(msg);
                              inputRef.current?.focus();
                            }}
                            title="Répondre à ce message"
                            aria-label="Répondre"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                          >
                            <CornerUpLeft className="h-4 w-4" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg)}
                              title="Supprimer ce message"
                              aria-label="Supprimer le message"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        </article>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Indicateur de frappe */}
              {typingNames.length > 0 && (
                <div className="flex items-center gap-2 px-5 pb-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </span>
                  <span>
                    {typingNames.join(', ')} {typingNames.length > 1 ? 'sont' : 'est'} en train d’écrire…
                  </span>
                </div>
              )}

              {/* Zone de saisie */}
              <div className="relative border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                {/* Liste d'autocomplétion des mentions @nom */}
                {mentionSuggestions.length > 0 && (
                  <div className="absolute bottom-full left-3 right-3 mb-1 max-w-xs overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    <p className="border-b border-slate-100 px-3 py-1.5 text-[11px] font-semibold uppercase text-slate-400 dark:border-slate-800">
                      Mentionner un membre
                    </p>
                    <ul>
                      {mentionSuggestions.map((m, idx) => (
                        <li key={m.id}>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              insertMention(m);
                            }}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${
                              idx === mentionIndex
                                ? 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="font-medium">{m.nom}</span>
                            <span className="text-[11px] text-slate-400">{getRoleMeta(m.role).label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {replyTo && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/40">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-indigo-800 dark:text-indigo-300">
                        Réponse à {replyTo.anonyme && !isAdmin ? 'Anonyme' : replyTo.auteur?.nom} :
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

                {anonyme && (
                  <div className="mb-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Mode anonyme actif : affiché comme « Anonyme » aux étudiants et délégués (visible par
                      l’administrateur).
                    </span>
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

                <form onSubmit={handleSendMessage} className="flex items-end gap-2">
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
                    title="Joindre un fichier (PDF, Word, PowerPoint, image — 20 Mo max)"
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

                  <button
                    type="button"
                    onClick={() => {
                      setAnonyme((v) => {
                        const next = !v;
                        if (next) emitTypingSignal(false);
                        return next;
                      });
                    }}
                    title={anonyme ? 'Désactiver le mode anonyme' : 'Envoyer ce message anonymement'}
                    aria-pressed={anonyme}
                    className={`shrink-0 rounded-xl border p-2.5 transition ${
                      anonyme
                        ? 'border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200'
                        : 'border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={texte}
                    onChange={(e) => {
                      setTexte(e.target.value);
                      updateMentionState(e.target.value, e.target.selectionStart);
                      emitTypingSignal(Boolean(e.target.value.trim()));
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      anonyme
                        ? `Écrire anonymement dans #${activeSalon.nom}…`
                        : `Écrire dans #${activeSalon.nom}… (@nom, liens ou \`\`\`python)`
                    }
                    className="max-h-32 min-h-[2.625rem] flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
                  />

                  <button
                    type="submit"
                    disabled={(!texte.trim() && !attachedFile) || sending}
                    aria-label="Envoyer le message"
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
