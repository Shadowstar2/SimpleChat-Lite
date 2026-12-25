import { FormEvent, useEffect, useRef, useState } from 'react';
import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import MessagePane from './components/MessagePane';
import ChatDialog from './components/ChatDialog';
import OnboardingModal from './components/OnboardingModal';
import {
  AdminOverview,
  ChatMessage,
  Conversation,
  Friend,
  MemberRole,
  User,
  UserProfile,
  UserStatus,
  acceptFriendRequest,
  addGroupMember,
  adminDeleteConversation,
  adminDeleteUser,
  adminJoinConversation,
  cancelOrDeclineFriendRequest,
  createDm,
  createGroup,
  deleteMessage,
  editMessage,
  fetchAdminOverview,
  fetchConversations,
  fetchFriends,
  fetchMessages,
  fetchUserProfile,
  getCurrentUser,
  leaveGroup,
  loginUser,
  logoutUser,
  registerUser,
  removeAvatar,
  removeFriend,
  removeGroupMember,
  renameGroup,
  sendFriendRequest,
  sendMessage,
  updateGroupMemberRole,
  updateProfile,
  uploadAvatar,
} from './lib/api';

type AuthMode = 'login' | 'signup';
type Modal = 'group' | 'dm' | 'settings' | 'group-settings' | 'admin' | null;

const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

function getChatParam(): string | null {
  return new URLSearchParams(window.location.search).get('chat');
}

function syncChatUrl(conversationId: string | null, replace = false) {
  const url = new URL(window.location.href);
  if (conversationId) {
    url.searchParams.set('chat', conversationId);
  } else {
    url.searchParams.delete('chat');
  }
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (currentUrl === nextUrl) return;
  if (replace) {
    window.history.replaceState({}, document.title, nextUrl);
  } else {
    window.history.pushState({}, document.title, nextUrl);
  }
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoaded, setConversationsLoaded] = useState(false);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<Friend[]>([]);
  const [sentRequests, setSentRequests] = useState<Friend[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [active, setActive] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatError, setChatError] = useState('');
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [modalError, setModalError] = useState('');
  const [modalBusy, setModalBusy] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    window.location.pathname === '/register' ? 'signup' : 'login',
  );
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [password, setPassword] = useState('');
  const [profileCard, setProfileCard] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState('');
  const messageCacheRef = useRef<Record<string, ChatMessage[]>>({});
  const resetMessageBackoffRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let mounted = true;
    void getCurrentUser()
      .then(current => {
        if (mounted && current) {
          setUser(current);
          setUsername(current.username);
          setDisplayName(current.display_name);
          setBio(current.bio ?? '');
        }
      })
      .catch(error => {
        if (mounted) {
          setAuthError(error instanceof Error ? error.message : 'Unable to check session.');
        }
      })
      .finally(() => {
        if (mounted) setCheckingSession(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      if (!user) {
        if (window.location.pathname === '/register') {
          setAuthMode('signup');
        } else {
          setAuthMode('login');
        }
        setAuthError('');
        return;
      }
      if (!conversationsLoaded) return;
      const chatParam = getChatParam();
      if (!chatParam) {
        setActive(null);
        setChatError('');
        return;
      }
      const match = conversations.find(c => c.id === chatParam) ?? null;
      setActive(match);
      setChatError('');
      if (!match) syncChatUrl(null, true);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [user, conversations, conversationsLoaded]);

  useEffect(() => {
    if (user && (window.location.pathname === '/login' || window.location.pathname === '/register')) {
      const chatParam = getChatParam();
      window.history.replaceState({}, document.title, chatParam ? `/?chat=${encodeURIComponent(chatParam)}` : '/');
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setConversations([]);
      setConversationsLoaded(false);
      setFriends([]);
      setIncomingRequests([]);
      setSentRequests([]);
      setActive(null);
      setMessages([]);
      setReplyingTo(null);
      messageCacheRef.current = {};
      return;
    }

    let live = true;
    let inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const [list, friendsData] = await Promise.all([
          fetchConversations(),
          fetchFriends().catch(() => null),
        ]);
        if (live) {
          setConversations(list);
          setConversationsLoaded(true);
          if (friendsData) {
            setFriends(friendsData.friends);
            setIncomingRequests(friendsData.incoming_requests);
            setSentRequests(friendsData.sent_requests);
          }
        }
      } catch (error) {
        if (live) setChatError(error instanceof Error ? error.message : 'Failed to load conversations.');
      } finally {
        inFlight = false;
      }
    };
    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void load();
      }
    }, 20000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const onFocus = () => {
      void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      live = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [user]);

  useEffect(() => {
    if (!user || !conversationsLoaded) return;
    const chatParam = getChatParam();
    if (!chatParam) return;
    const match = conversations.find(c => c.id === chatParam);
    if (match) {
      if (active?.id !== match.id) {
        setActive(match);
      }
    } else {
      setActive(null);
      syncChatUrl(null, true);
    }
  }, [user, conversationsLoaded, conversations]);

  useEffect(() => {
    if (!user || !active) {
      setMessages([]);
      return;
    }

    const BACKOFF_MS = [1000, 1500, 2500, 4000, 5000];
    let live = true;
    let inFlight = false;
    let idleStep = 0;
    let timerId: number | null = null;
    const activeId = active.id;
    const controller = new AbortController();
    const cached = messageCacheRef.current[activeId] ?? [];

    const computeCursor = (list: ChatMessage[]): { updated_at: string; id: string } | null => {
      if (list.length === 0) return null;
      let latest = list[0];
      for (const item of list) {
        const itemTs = item.updated_at || item.created_at;
        const latestTs = latest.updated_at || latest.created_at;
        if (itemTs > latestTs || (itemTs === latestTs && item.id > latest.id)) {
          latest = item;
        }
      }
      return { updated_at: latest.updated_at || latest.created_at, id: latest.id };
    };

    let lastCursor: { updated_at: string; id: string } | null = computeCursor(cached);

    setMessages(cached);

    const mergeIncoming = (current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] => {
      const byId = new Map(incoming.map(msg => [msg.id, msg]));
      const deletedIds = new Set(incoming.filter(msg => Boolean(msg.deleted_at)).map(msg => msg.id));

      const updatedExisting = current
        .filter(msg => !deletedIds.has(msg.id))
        .map(msg => {
          const updated = byId.get(msg.id);
          let next = updated && !updated.deleted_at ? updated : msg;
          if (next.reply_to && deletedIds.has(next.reply_to.id)) {
            next = { ...next, reply_to: { ...next.reply_to, body: '', deleted: true } };
          } else if (next.reply_to && byId.has(next.reply_to.id)) {
            const target = byId.get(next.reply_to.id)!;
            if (!target.deleted_at) {
              next = { ...next, reply_to: { ...next.reply_to, body: target.body } };
            }
          }
          return next;
        });

      const existingIds = new Set(updatedExisting.map(msg => msg.id));
      const newMessages = incoming.filter(msg => !msg.deleted_at && !existingIds.has(msg.id));
      return [...updatedExisting, ...newMessages];
    };

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleNext = () => {
      clearTimer();
      if (!live || document.visibilityState === 'hidden') return;
      timerId = window.setTimeout(() => {
        void load();
      }, BACKOFF_MS[idleStep]);
    };

    const load = async () => {
      if (!live || inFlight) return;
      clearTimer();
      inFlight = true;
      const isIncremental = lastCursor !== null;
      try {
        const list = await fetchMessages(
          activeId,
          lastCursor
            ? { after: lastCursor.updated_at, afterId: lastCursor.id, signal: controller.signal }
            : { signal: controller.signal },
        );
        if (!live) return;
        setChatError('');

        if (isIncremental && list.length === 0) {
          idleStep = Math.min(idleStep + 1, BACKOFF_MS.length - 1);
          return;
        }

        idleStep = 0;

        const nextCursor = computeCursor(list);
        if (nextCursor) {
          if (
            !lastCursor ||
            nextCursor.updated_at > lastCursor.updated_at ||
            (nextCursor.updated_at === lastCursor.updated_at && nextCursor.id > lastCursor.id)
          ) {
            lastCursor = nextCursor;
          }
        }

        if (isIncremental) {
          const prevCached = messageCacheRef.current[activeId] ?? [];
          messageCacheRef.current[activeId] = mergeIncoming(prevCached, list).slice(-200);

          setMessages(prev => {
            const incomingIds = new Set(list.map(msg => msg.id));
            const pending = prev.filter(msg => msg.pending && msg.conversation_id === activeId && !incomingIds.has(msg.id));
            const confirmed = prev.filter(msg => !msg.pending);
            return [...mergeIncoming(confirmed, list), ...pending];
          });
        } else {
          messageCacheRef.current[activeId] = list;
          setMessages(prev => {
            const fetchedIds = new Set(list.map(msg => msg.id));
            const pending = prev.filter(msg => msg.pending && msg.conversation_id === activeId && !fetchedIds.has(msg.id));
            return [...list, ...pending];
          });
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (live) {
          setChatError(error instanceof Error ? error.message : 'Failed to load messages.');
        }
      } finally {
        inFlight = false;
        scheduleNext();
      }
    };

    resetMessageBackoffRef.current = () => {
      idleStep = 0;
      scheduleNext();
    };

    void load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        idleStep = 0;
        void load();
      } else {
        clearTimer();
      }
    };
    const onFocus = () => {
      idleStep = 0;
      void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);

    return () => {
      live = false;
      resetMessageBackoffRef.current = null;
      clearTimer();
      controller.abort();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, active]);

  function changeAuthMode(mode: AuthMode) {
    setAuthMode(mode);
    window.history.pushState({}, document.title, mode === 'signup' ? '/register' : '/login');
    setAuthError('');
  }

  async function handleAuthSubmit(event: FormEvent) {
    event.preventDefault();
    setAuthError('');

    const normalizedUsername = username.trim().toLowerCase();
    if (!USERNAME_REGEX.test(normalizedUsername)) {
      setAuthError('Username must be 3–20 characters and use only letters, numbers, or underscores.');
      return;
    }
    if (!password) {
      setAuthError('Please enter a password.');
      return;
    }
    if (authMode === 'signup' && password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    setUsername(normalizedUsername);
    try {
      const authenticated =
        authMode === 'signup'
          ? await registerUser(normalizedUsername, password)
          : await loginUser(normalizedUsername, password);
      setUser(authenticated);
      setUsername(authenticated.username);
      setDisplayName(authenticated.display_name);
      setBio(authenticated.bio ?? '');
      setPassword('');
      if (authMode === 'signup') {
        try {
          if (localStorage.getItem(`onboarding_done:${authenticated.id}`) !== '1') {
            setModalError('');
            setShowOnboarding(true);
          }
        } catch {
          setModalError('');
          setShowOnboarding(true);
        }
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!active || !user) return;
    const body = draft.trim();
    if (!body) return;

    const conversationId = active.id;
    const replyTarget = replyingTo && replyingTo.conversation_id === conversationId ? replyingTo : null;
    const tempId = `temp-${crypto.randomUUID()}`;
    const optimisticMessage: ChatMessage = {
      id: tempId,
      conversation_id: conversationId,
      sender_username: user.username,
      sender_display_name: user.display_name,
      sender_avatar_url: user.avatar_url ?? null,
      body,
      reply_to: replyTarget
        ? {
            id: replyTarget.id,
            sender_username: replyTarget.sender_username,
            sender_display_name: replyTarget.sender_display_name,
            body: replyTarget.body,
          }
        : null,
      created_at: new Date().toISOString(),
      pending: true,
    };

    setDraft('');
    setReplyingTo(null);
    setChatError('');
    setMessages(prev => [...prev, optimisticMessage]);

    try {
      const created = await sendMessage(conversationId, body, replyTarget?.id);
      const cached = messageCacheRef.current[conversationId];
      if (cached && !cached.some(msg => msg.id === created.id)) {
        messageCacheRef.current[conversationId] = [...cached, created].slice(-200);
      }
      setMessages(prev => {
        const alreadyInList = prev.some(msg => msg.id === created.id);
        if (alreadyInList) {
          return prev.filter(msg => msg.id !== tempId);
        }
        return prev.map(msg => (msg.id === tempId ? created : msg));
      });
      resetMessageBackoffRef.current?.();
    } catch (error) {
      setMessages(prev => prev.filter(msg => msg.id !== tempId));
      setChatError(error instanceof Error ? error.message : 'Failed to send message.');
    }
  }

  async function handleEditMessage(messageId: string, nextBody: string) {
    if (!active) return;
    const conversationId = active.id;
    const trimmed = nextBody.trim();
    if (!trimmed) return;

    const prevMessages = messages;
    const prevCached = messageCacheRef.current[conversationId];
    const optimisticEditedAt = new Date().toISOString();

    const applyEdit = (list: ChatMessage[]) =>
      list.map(msg => {
        let updated = msg.id === messageId ? { ...msg, body: trimmed, edited_at: optimisticEditedAt } : msg;
        if (updated.reply_to?.id === messageId) {
          updated = { ...updated, reply_to: { ...updated.reply_to, body: trimmed } };
        }
        return updated;
      });

    setChatError('');
    setMessages(applyEdit);
    if (prevCached) {
      messageCacheRef.current[conversationId] = applyEdit(prevCached);
    }

    try {
      const saved = await editMessage(messageId, trimmed);
      const applySaved = (list: ChatMessage[]) =>
        list.map(msg =>
          msg.id === messageId
            ? { ...msg, body: saved.body, edited_at: saved.edited_at, updated_at: saved.updated_at }
            : msg,
        );
      setMessages(applySaved);
      if (messageCacheRef.current[conversationId]) {
        messageCacheRef.current[conversationId] = applySaved(messageCacheRef.current[conversationId]);
      }
      resetMessageBackoffRef.current?.();
    } catch (error) {
      setMessages(prevMessages);
      if (prevCached) {
        messageCacheRef.current[conversationId] = prevCached;
      }
      setChatError(error instanceof Error ? error.message : 'Failed to edit message.');
    }
  }

  async function handleDeleteMessage(messageId: string) {
    if (!active) return;
    const conversationId = active.id;
    const prevMessages = messages;
    const prevCached = messageCacheRef.current[conversationId];

    const applyDelete = (list: ChatMessage[]) =>
      list
        .filter(msg => msg.id !== messageId)
        .map(msg =>
          msg.reply_to?.id === messageId
            ? { ...msg, reply_to: { ...msg.reply_to, body: '', deleted: true } }
            : msg,
        );

    if (replyingTo?.id === messageId) {
      setReplyingTo(null);
    }
    setChatError('');
    setMessages(applyDelete);
    if (prevCached) {
      messageCacheRef.current[conversationId] = applyDelete(prevCached);
    }

    try {
      await deleteMessage(messageId);
      resetMessageBackoffRef.current?.();
    } catch (error) {
      setMessages(prevMessages);
      if (prevCached) {
        messageCacheRef.current[conversationId] = prevCached;
      }
      setChatError(error instanceof Error ? error.message : 'Failed to delete message.');
    }
  }

  async function handleCreateConversation(event: FormEvent) {
    event.preventDefault();
    if (!modal || modal === 'settings' || modalBusy) return;
    setModalError('');

    const form = new FormData(event.currentTarget as HTMLFormElement);
    setModalBusy(true);
    try {
      let conversation: Conversation;
      if (modal === 'dm') {
        const target = String(form.get('target') || '').trim().replace(/^@+/, '').toLowerCase();
        conversation = await createDm(target);
      } else {
        const name = String(form.get('name') || '').trim();
        const members = String(form.get('members') || '')
          .split(',')
          .map(value => value.trim().replace(/^@+/, '').toLowerCase())
          .filter(Boolean);
        conversation = await createGroup(name, members);
      }
      const list = await fetchConversations();
      setConversations(list);
      const selected = list.find(c => c.id === conversation.id) || conversation;
      selectConversation(selected);
      setModal(null);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to create conversation.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleLeaveGroup() {
    if (!active || (!active.is_group && !user?.is_superadmin)) return;
    setChatError('');
    try {
      await leaveGroup(active.id);
      const list = await fetchConversations();
      setConversations(list);
      selectConversation(list[0] || null, true);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Failed to leave conversation.');
    }
  }

  function syncUpdatedConversation(updated: Conversation) {
    setConversations(prev => prev.map(c => (c.id === updated.id ? updated : c)));
    setActive(prev => (prev?.id === updated.id ? updated : prev));
  }

  async function handleRenameGroup(name: string) {
    if (!active || !active.is_group || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      const updated = await renameGroup(active.id, name);
      syncUpdatedConversation(updated);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to rename group.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleAddGroupMember(memberUsername: string): Promise<boolean> {
    if (!active || !active.is_group || modalBusy) return false;
    setModalError('');
    setModalBusy(true);
    try {
      const updated = await addGroupMember(active.id, memberUsername);
      syncUpdatedConversation(updated);
      return true;
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to add member.');
      return false;
    } finally {
      setModalBusy(false);
    }
  }

  async function handleUpdateMemberRole(userId: string, role: MemberRole) {
    if (!active || !active.is_group || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      const updated = await updateGroupMemberRole(active.id, userId, role);
      syncUpdatedConversation(updated);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to update role.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleRemoveGroupMember(userId: string) {
    if (!active || !active.is_group || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      const updated = await removeGroupMember(active.id, userId);
      syncUpdatedConversation(updated);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to remove member.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleSendFriendRequest(friendUsername: string): Promise<boolean> {
    if (modalBusy) return false;
    setModalError('');
    setModalBusy(true);
    try {
      const result = await sendFriendRequest(friendUsername);
      if (result.accepted && result.friend) {
        const acceptedFriend = result.friend;
        setIncomingRequests(prev => prev.filter(r => r.user_id !== acceptedFriend.user_id));
        setFriends(prev => {
          if (prev.some(f => f.user_id === acceptedFriend.user_id)) return prev;
          return [...prev, acceptedFriend].sort((a, b) => a.display_name.localeCompare(b.display_name));
        });
      } else if (result.request) {
        const req = result.request;
        setSentRequests(prev => [req, ...prev.filter(r => r.user_id !== req.user_id)]);
      }
      return true;
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to send friend request.');
      return false;
    } finally {
      setModalBusy(false);
    }
  }

  async function handleAcceptFriendRequest(senderId: string) {
    if (modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      const friend = await acceptFriendRequest(senderId);
      setIncomingRequests(prev => prev.filter(r => r.user_id !== senderId));
      setFriends(prev => {
        if (prev.some(f => f.user_id === friend.user_id)) return prev;
        return [...prev, friend].sort((a, b) => a.display_name.localeCompare(b.display_name));
      });
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to accept friend request.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleDeclineOrCancelRequest(otherId: string) {
    if (modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      await cancelOrDeclineFriendRequest(otherId);
      setIncomingRequests(prev => prev.filter(r => r.user_id !== otherId));
      setSentRequests(prev => prev.filter(r => r.user_id !== otherId));
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to update friend request.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleRemoveFriend(friendId: string) {
    if (modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      await removeFriend(friendId);
      setFriends(prev => prev.filter(f => f.user_id !== friendId));
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to remove friend.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleStatusChange(nextStatus: UserStatus) {
    if (!user || user.status === nextStatus) return;
    const prevUser = user;
    setUser({ ...user, status: nextStatus });
    try {
      const updated = await updateProfile({
        username: user.username,
        display_name: user.display_name,
        status: nextStatus,
      });
      setUser(updated);
    } catch (error) {
      setUser(prevUser);
      setChatError(error instanceof Error ? error.message : 'Failed to update status.');
    }
  }

  async function handleMessageFriend(friendUsername: string) {
    if (modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      const conversation = await createDm(friendUsername);
      const list = await fetchConversations();
      setConversations(list);
      const selected = list.find(c => c.id === conversation.id) || conversation;
      selectConversation(selected);
      setModal(null);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to open DM.');
    } finally {
      setModalBusy(false);
    }
  }

  async function loadAdminOverview() {
    if (!user?.is_superadmin) return;
    setModalError('');
    setModalBusy(true);
    try {
      const overview = await fetchAdminOverview();
      setAdminOverview(overview);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to load admin overview.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleAdminJoinConversation(conversationId: string) {
    if (!user?.is_superadmin || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      const joined = await adminJoinConversation(conversationId);
      const list = await fetchConversations();
      setConversations(list);
      const selected = list.find(c => c.id === joined.id) || joined;
      selectConversation(selected);
      setModal(null);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to join conversation.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleAdminLeaveConversation(conversationId: string) {
    if (!user?.is_superadmin || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      await leaveGroup(conversationId);
      const list = await fetchConversations();
      setConversations(list);
      if (active?.id === conversationId && !list.some(c => c.id === conversationId)) {
        selectConversation(list[0] || null, true);
      }
      setAdminOverview(prev =>
        prev
          ? {
              ...prev,
              conversations: prev.conversations.map(c =>
                c.id === conversationId
                  ? { ...c, is_member: false, member_count: Math.max(0, c.member_count - 1) }
                  : c,
              ),
            }
          : prev,
      );
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to leave conversation.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleAdminDeleteConversation(conversationId: string) {
    if (!user?.is_superadmin || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      await adminDeleteConversation(conversationId);
      setConversations(prev => prev.filter(c => c.id !== conversationId));
      if (active?.id === conversationId) {
        selectConversation(null, true);
      }
      setAdminOverview(prev =>
        prev ? { ...prev, conversations: prev.conversations.filter(c => c.id !== conversationId) } : prev,
      );
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to delete conversation.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleAdminDeleteUser(userId: string) {
    if (!user?.is_superadmin || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      await adminDeleteUser(userId);
      setAdminOverview(prev => (prev ? { ...prev, users: prev.users.filter(u => u.id !== userId) } : prev));
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to delete user.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault();
    if (!user || modalBusy) return;
    setModalError('');

    const normalized = username.trim().toLowerCase();
    if (!USERNAME_REGEX.test(normalized)) {
      setModalError('Username must be 3–20 characters: letters, numbers, underscores.');
      return;
    }
    if (!displayName.trim() || displayName.trim().length > 32) {
      setModalError('Display name must be 1–32 characters.');
      return;
    }
    if (bio.trim().length > 190) {
      setModalError('Bio must be 190 characters or fewer.');
      return;
    }
    if (password && password.length < 6) {
      setModalError('Password must be at least 6 characters.');
      return;
    }

    setModalBusy(true);
    try {
      const updated = await updateProfile({
        username: normalized,
        display_name: displayName.trim(),
        bio: bio.trim(),
        ...(password ? { password } : {}),
      });
      setUser(updated);
      setUsername(updated.username);
      setDisplayName(updated.display_name);
      setBio(updated.bio ?? '');
      setPassword('');
      setModal(null);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to save settings.');
    } finally {
      setModalBusy(false);
    }
  }

  function applyUserAvatarUpdate(updated: User) {
    setUser(updated);
    setConversations(prev =>
      prev.map(conv => ({
        ...conv,
        members: conv.members.map(m => (m.user_id === updated.id ? { ...m, avatar_url: updated.avatar_url ?? null } : m)),
      })),
    );
    setMessages(prev =>
      prev.map(msg =>
        msg.sender_username === updated.username ? { ...msg, sender_avatar_url: updated.avatar_url ?? null } : msg,
      ),
    );
    for (const convId of Object.keys(messageCacheRef.current)) {
      messageCacheRef.current[convId] = messageCacheRef.current[convId].map(msg =>
        msg.sender_username === updated.username ? { ...msg, sender_avatar_url: updated.avatar_url ?? null } : msg,
      );
    }
  }

  async function handleUploadAvatar(file: File) {
    if (!user || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      const updated = await uploadAvatar(file);
      applyUserAvatarUpdate(updated);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to upload avatar.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!user || modalBusy) return;
    setModalError('');
    setModalBusy(true);
    try {
      const updated = await removeAvatar();
      applyUserAvatarUpdate(updated);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to remove avatar.');
    } finally {
      setModalBusy(false);
    }
  }

  async function handleSaveOnboardingDisplayName(nextDisplayName: string): Promise<boolean> {
    if (!user || modalBusy) return false;
    setModalError('');
    setModalBusy(true);
    try {
      const updated = await updateProfile({
        username: user.username,
        display_name: nextDisplayName,
      });
      setUser(updated);
      setDisplayName(updated.display_name);
      return true;
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Failed to save display name.');
      return false;
    } finally {
      setModalBusy(false);
    }
  }

  function finishOnboarding() {
    if (user) {
      try {
        localStorage.setItem(`onboarding_done:${user.id}`, '1');
      } catch {
        // Ignore storage errors
      }
    }
    setModalError('');
    setShowOnboarding(false);
  }

  async function handleLogout() {
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setShowOnboarding(false);
      setConversations([]);
      setConversationsLoaded(false);
      setFriends([]);
      setIncomingRequests([]);
      setSentRequests([]);
      setActive(null);
      setMessages([]);
      setReplyingTo(null);
      messageCacheRef.current = {};
      setDraft('');
      setChatError('');
      setMobileOpen(false);
      syncChatUrl(null, true);
    }
  }

  if (checkingSession) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <p>Loading…</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        authMode={authMode}
        setAuthMode={changeAuthMode}
        username={username}
        setUsername={setUsername}
        password={password}
        setPassword={setPassword}
        authError={authError}
        busy={busy}
        onSubmit={handleAuthSubmit}
        clearError={() => setAuthError('')}
      />
    );
  }

  const groups = conversations.filter(conversation => conversation.is_group);
  const dms = conversations.filter(conversation => !conversation.is_group);
  const title =
    active && !active.is_group
      ? active.members
          .filter(member => member.user_id !== user.id)
          .map(member => member.display_name || member.username)
          .join(', ') || 'Direct message'
      : active?.name || 'Choose a channel';

  const openModal = (nextModal: Modal) => {
    setModalError('');
    if (nextModal === 'settings') {
      setUsername(user.username);
      setDisplayName(user.display_name);
      setBio(user.bio ?? '');
      setPassword('');
    }
    if (nextModal === 'admin') {
      void loadAdminOverview();
    }
    setModal(nextModal);
  };

  const openUserProfile = async (targetUsername: string) => {
    const normalized = targetUsername.trim().toLowerCase();
    if (!normalized) return;

    if (normalized === user.username) {
      setProfileCard({
        user_id: user.id,
        username: user.username,
        display_name: user.display_name,
        avatar_url: user.avatar_url ?? null,
        status: user.status === 'dnd' ? 'dnd' : user.status === 'invisible' ? 'offline' : 'online',
        bio: user.bio ?? '',
        is_superadmin: user.is_superadmin,
      });
      return;
    }

    const fromMember = active?.members.find(m => m.username === normalized);
    if (fromMember) {
      setProfileCard({
        user_id: fromMember.user_id,
        username: fromMember.username,
        display_name: fromMember.display_name,
        avatar_url: fromMember.avatar_url ?? null,
        status: fromMember.status || 'online',
        bio: fromMember.bio ?? '',
        is_superadmin: fromMember.is_superadmin,
      });
      return;
    }

    const fromFriends = [...friends, ...incomingRequests, ...sentRequests].find(f => f.username === normalized);
    if (fromFriends) {
      setProfileCard({
        user_id: fromFriends.user_id,
        username: fromFriends.username,
        display_name: fromFriends.display_name,
        avatar_url: fromFriends.avatar_url ?? null,
        status: fromFriends.status || 'online',
        bio: fromFriends.bio ?? '',
      });
      return;
    }

    try {
      const fetched = await fetchUserProfile(normalized);
      setProfileCard(fetched);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Unable to load profile.');
    }
  };

  const selectConversation = (conversation: Conversation | null, replace = false) => {
    setActive(conversation);
    setMessages(conversation ? (messageCacheRef.current[conversation.id] ?? []) : []);
    setReplyingTo(null);
    setChatError('');
    syncChatUrl(conversation?.id ?? null, replace);
  };

  const goHome = () => {
    setActive(null);
    setMessages([]);
    setReplyingTo(null);
    setChatError('');
    setMobileOpen(false);
    syncChatUrl(null);
  };

  return (
    <div className="app-shell">
      <Sidebar
        groups={groups}
        dms={dms}
        active={active}
        user={user}
        friendCount={friends.length}
        incomingRequestCount={incomingRequests.length}
        search={search}
        setSearch={setSearch}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        onSelect={conversation => selectConversation(conversation)}
        onHome={goHome}
        onOpenModal={openModal}
        onChangeStatus={handleStatusChange}
        onLogout={handleLogout}
        clearError={() => setModalError('')}
      />
      <MessagePane
        active={active}
        title={title}
        messages={messages}
        currentUserId={user.id}
        currentUsername={user.username}
        isSuperAdmin={Boolean(user.is_superadmin)}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        draft={draft}
        setDraft={setDraft}
        replyingTo={replyingTo}
        onCancelReply={() => setReplyingTo(null)}
        onReply={message => setReplyingTo(message)}
        onEditMessage={handleEditMessage}
        onDeleteMessage={handleDeleteMessage}
        onSend={handleSend}
        onNewChat={() => openModal(active?.is_group ? 'group' : 'dm')}
        onNewGroup={() => openModal('group')}
        onNewDm={() => openModal('dm')}
        onOpenGroupSettings={() => openModal('group-settings')}
        onLeaveGroup={handleLeaveGroup}
        onViewProfile={usernameToView => void openUserProfile(usernameToView)}
        chatError={chatError}
      />
      {profileCard && (
        <div
          className="modal-backdrop"
          onMouseDown={event => event.target === event.currentTarget && setProfileCard(null)}
        >
          <section className="modal profile-card-modal" aria-label="User profile">
            <div className="profile-card-head">
              <div className="user-avatar-wrap">
                <div className="avatar avatar-lg">
                  {profileCard.avatar_url ? (
                    <img src={profileCard.avatar_url} alt="" />
                  ) : (
                    (profileCard.display_name || profileCard.username).slice(0, 1).toUpperCase()
                  )}
                </div>
                <span className={`presence-dot status-${profileCard.status}`} />
              </div>
              <div className="profile-card-titles">
                <div className="profile-card-name-row">
                  <h2>{profileCard.display_name}</h2>
                  {profileCard.is_superadmin && <span className="role-badge role-sudo">sudo</span>}
                </div>
                <span className="profile-card-handle">@{profileCard.username}</span>
              </div>
              <button type="button" className="icon-btn" onClick={() => setProfileCard(null)} aria-label="Close profile">
                ×
              </button>
            </div>

            <div className="profile-card-bio">
              <div className="profile-card-section-label">Bio</div>
              {profileCard.bio ? (
                <p>{profileCard.bio}</p>
              ) : (
                <p className="profile-card-bio-empty">No bio yet.</p>
              )}
            </div>

            <div className="modal-actions">
              {profileCard.user_id === user.id ? (
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setProfileCard(null);
                    openModal('settings');
                  }}
                >
                  Edit profile
                </button>
              ) : (
                <>
                  {friends.some(f => f.user_id === profileCard.user_id) ? (
                    <span className="profile-friend-status">Friends</span>
                  ) : sentRequests.some(r => r.user_id === profileCard.user_id) ? (
                    <span className="profile-friend-status">Request sent</span>
                  ) : incomingRequests.some(r => r.user_id === profileCard.user_id) ? (
                    <button
                      type="button"
                      className="secondary"
                      disabled={modalBusy}
                      onClick={async () => {
                        await handleAcceptFriendRequest(profileCard.user_id);
                      }}
                    >
                      Accept friend request
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="secondary"
                      disabled={modalBusy}
                      onClick={async () => {
                        await handleSendFriendRequest(profileCard.username);
                      }}
                    >
                      Add friend
                    </button>
                  )}
                  <button
                    type="button"
                    className="primary"
                    disabled={modalBusy}
                    onClick={async () => {
                      const targetUsername = profileCard.username;
                      setProfileCard(null);
                      await handleMessageFriend(targetUsername);
                    }}
                  >
                    Message
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {modal && (
        <ChatDialog
          modal={modal}
          setModal={setModal}
          avatarUrl={user.avatar_url ?? null}
          currentUserId={user.id}
          isSuperAdmin={Boolean(user.is_superadmin)}
          activeGroup={active?.is_group ? active : null}
          adminOverview={adminOverview}
          friends={friends}
          incomingRequests={incomingRequests}
          sentRequests={sentRequests}
          username={username}
          setUsername={setUsername}
          displayName={displayName}
          setDisplayName={setDisplayName}
          bio={bio}
          setBio={setBio}
          password={password}
          setPassword={setPassword}
          modalError={modalError}
          busy={modalBusy}
          onSaveSettings={handleSaveSettings}
          onUploadAvatar={handleUploadAvatar}
          onRemoveAvatar={handleRemoveAvatar}
          onSendFriendRequest={handleSendFriendRequest}
          onAcceptFriendRequest={handleAcceptFriendRequest}
          onDeclineOrCancelRequest={handleDeclineOrCancelRequest}
          onRemoveFriend={handleRemoveFriend}
          onMessageFriend={handleMessageFriend}
          onRenameGroup={handleRenameGroup}
          onAddGroupMember={handleAddGroupMember}
          onUpdateMemberRole={handleUpdateMemberRole}
          onRemoveGroupMember={handleRemoveGroupMember}
          onAdminJoinConversation={handleAdminJoinConversation}
          onAdminLeaveConversation={handleAdminLeaveConversation}
          onAdminDeleteConversation={handleAdminDeleteConversation}
          onAdminDeleteUser={handleAdminDeleteUser}
          onCreateConversation={handleCreateConversation}
        />
      )}
      {showOnboarding && (
        <OnboardingModal
          user={user}
          busy={modalBusy}
          error={modalError}
          onSaveDisplayName={handleSaveOnboardingDisplayName}
          onUploadAvatar={handleUploadAvatar}
          onRemoveAvatar={handleRemoveAvatar}
          onFinish={finishOnboarding}
        />
      )}
    </div>
  );
}

export default App;
