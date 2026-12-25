import { FormEvent, Fragment, ReactNode, RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AtSign, Check, CornerUpLeft, Hash, LogOut, Menu, MessageCircle, Pencil, Plus, Reply, Send, Settings, Trash2, Users, X } from 'lucide-react';
import { ChatMessage, Conversation } from '../lib/api';

function getLocalDateKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function formatDateDivider(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const key = getLocalDateKey(iso);
  if (key === todayKey) return 'Today';
  if (key === yesterdayKey) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
}

const MENTION_SPLIT_REGEX = /(@(?:everyone|[a-z0-9_]{3,20}))/gi;

function findMentionQuery(text: string, cursor: number): { start: number; end: number; query: string } | null {
  const before = text.slice(0, cursor);
  const match = before.match(/(^|\s)@([a-z0-9_]*)$/i);
  if (!match) return null;
  const start = before.length - match[2].length - 1;
  return { start, end: cursor, query: match[2].toLowerCase() };
}

function isUserMentioned(body: string, currentUsername: string): boolean {
  const parts = body.split(MENTION_SPLIT_REGEX);
  const selfLower = currentUsername.toLowerCase();
  for (let i = 1; i < parts.length; i += 2) {
    const handle = parts[i].slice(1).toLowerCase();
    if (handle === 'everyone' || handle === selfLower) {
      return true;
    }
  }
  return false;
}

function renderMessageBody(body: string, currentUsername: string): ReactNode {
  const parts = body.split(MENTION_SPLIT_REGEX);
  if (parts.length === 1) return body;
  const selfLower = currentUsername.toLowerCase();
  return parts.map((part, index) => {
    if (index % 2 === 1) {
      const handle = part.slice(1).toLowerCase();
      const isSelfOrEveryone = handle === 'everyone' || handle === selfLower;
      return (
        <span key={index} className={`mention ${isSelfOrEveryone ? 'self' : ''}`}>
          {part}
        </span>
      );
    }
    return part;
  });
}

type MentionOption = {
  id: string;
  handle: string;
  label: string;
  subtitle: string;
  avatarUrl: string | null;
  isEveryone: boolean;
};

type MessageInputProps = {
  active: Conversation;
  title: string;
  draft: string;
  setDraft: (draft: string) => void;
  replyingTo: ChatMessage | null;
  onCancelReply: () => void;
  onEditLastMessage?: () => void;
  inputRef: RefObject<HTMLInputElement>;
  onSubmit: (event: FormEvent) => void;
  onNewChat: () => void;
};

export function MessageInput({
  active,
  title,
  draft,
  setDraft,
  replyingTo,
  onCancelReply,
  onEditLastMessage,
  inputRef,
  onSubmit,
  onNewChat,
}: MessageInputProps) {
  const [cursorPos, setCursorPos] = useState(0);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [dismissedAtStart, setDismissedAtStart] = useState<number | null>(null);

  const mention = useMemo(() => findMentionQuery(draft, cursorPos), [draft, cursorPos]);

  const mentionOptions = useMemo<MentionOption[]>(() => {
    if (!mention || dismissedAtStart === mention.start) return [];
    const q = mention.query;
    const all: MentionOption[] = [
      {
        id: 'everyone',
        handle: 'everyone',
        label: '@everyone',
        subtitle: 'Notify everyone in this conversation',
        avatarUrl: null,
        isEveryone: true,
      },
      ...active.members.map(member => ({
        id: member.user_id,
        handle: member.username,
        label: member.display_name || member.username,
        subtitle: `@${member.username}`,
        avatarUrl: member.avatar_url ?? null,
        isEveryone: false,
      })),
    ];
    return all
      .filter(opt => !q || opt.handle.toLowerCase().includes(q) || opt.label.toLowerCase().includes(q))
      .slice(0, 8);
  }, [mention, dismissedAtStart, active.members]);

  useEffect(() => {
    setMentionIndex(0);
  }, [mention?.start, mention?.query]);

  useEffect(() => {
    if (!mention) {
      setDismissedAtStart(null);
    }
  }, [mention]);

  const showMentions = mention !== null && mentionOptions.length > 0 && dismissedAtStart !== mention.start;

  const insertMention = (handle: string) => {
    if (!mention) return;
    const inserted = `@${handle} `;
    const nextDraft = `${draft.slice(0, mention.start)}${inserted}${draft.slice(mention.end)}`;
    const nextCursor = mention.start + inserted.length;
    setDraft(nextDraft);
    setCursorPos(nextCursor);
    setDismissedAtStart(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const syncCursor = () => {
    const pos = inputRef.current?.selectionStart;
    if (typeof pos === 'number') setCursorPos(pos);
  };

  return (
    <div className="composer-wrap">
      {showMentions && (
        <div className="mention-popover" role="listbox" aria-label="Mention suggestions">
          {mentionOptions.map((option, index) => (
            <button
              key={option.id}
              type="button"
              role="option"
              aria-selected={index === mentionIndex}
              className={`mention-option ${index === mentionIndex ? 'selected' : ''}`}
              onMouseDown={event => {
                event.preventDefault();
                insertMention(option.handle);
              }}
              onMouseEnter={() => setMentionIndex(index)}
            >
              {option.isEveryone ? (
                <span className="avatar tiny mention-everyone-icon">
                  <AtSign size={13} />
                </span>
              ) : (
                <span className="avatar tiny">
                  {option.avatarUrl ? <img src={option.avatarUrl} alt="" /> : option.label.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="mention-option-label">{option.label}</span>
              <span className="mention-option-sub">{option.subtitle}</span>
            </button>
          ))}
        </div>
      )}
      {replyingTo && (
        <div className="reply-banner">
          <CornerUpLeft size={13} />
          <span className="reply-banner-text">
            Replying to <strong>{replyingTo.sender_display_name || replyingTo.sender_username}</strong>{' '}
            <span className="reply-banner-username">@{replyingTo.sender_username}</span>
            <span className="reply-banner-snippet"> — {replyingTo.body}</span>
          </span>
          <button type="button" className="reply-banner-close" onClick={onCancelReply} aria-label="Cancel reply" title="Cancel reply">
            <X size={14} />
          </button>
        </div>
      )}
      <form className={`composer ${replyingTo ? 'has-reply' : ''}`} onSubmit={onSubmit}>
        <button type="button" className="composer-plus" onClick={onNewChat} title="Start another chat">
          <Plus size={19} />
        </button>
        <input
          ref={inputRef}
          value={draft}
          onChange={event => {
            setDraft(event.target.value);
            setCursorPos(event.target.selectionStart ?? event.target.value.length);
            setDismissedAtStart(null);
          }}
          onClick={syncCursor}
          onKeyUp={syncCursor}
          onKeyDown={event => {
            if (showMentions) {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setMentionIndex(prev => (prev + 1) % mentionOptions.length);
                return;
              }
              if (event.key === 'ArrowUp') {
                event.preventDefault();
                setMentionIndex(prev => (prev - 1 + mentionOptions.length) % mentionOptions.length);
                return;
              }
              if (event.key === 'Enter' || event.key === 'Tab') {
                event.preventDefault();
                const chosen = mentionOptions[mentionIndex] ?? mentionOptions[0];
                if (chosen) insertMention(chosen.handle);
                return;
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                if (mention) setDismissedAtStart(mention.start);
                return;
              }
            }
            if (event.key === 'ArrowUp' && !draft && onEditLastMessage) {
              event.preventDefault();
              onEditLastMessage();
              return;
            }
            if (event.key === 'Escape' && replyingTo) {
              event.preventDefault();
              onCancelReply();
            }
          }}
          placeholder={`Message ${active.is_group ? '#' + active.name : title} · type @ to mention`}
          aria-label="Message"
          maxLength={2000}
        />
        <button className="send-button" disabled={!draft.trim()} title="Send message">
          <Send size={17} />
        </button>
      </form>
      <div className="composer-hint">Press Enter to send.</div>
    </div>
  );
}

type MessagePaneProps = {
  active: Conversation | null;
  title: string;
  messages: ChatMessage[];
  currentUserId: string;
  currentUsername: string;
  isSuperAdmin: boolean;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  draft: string;
  setDraft: (draft: string) => void;
  replyingTo: ChatMessage | null;
  onCancelReply: () => void;
  onReply: (message: ChatMessage) => void;
  onEditMessage: (messageId: string, body: string) => Promise<void> | void;
  onDeleteMessage: (messageId: string) => Promise<void> | void;
  onSend: (event: FormEvent) => void;
  onNewChat: () => void;
  onNewGroup: () => void;
  onNewDm: () => void;
  onOpenGroupSettings: () => void;
  onLeaveGroup: () => void;
  onViewProfile: (username: string) => void;
  chatError: string;
};

export default function MessagePane({
  active,
  title,
  messages,
  currentUserId,
  currentUsername,
  isSuperAdmin,
  mobileOpen,
  setMobileOpen,
  draft,
  setDraft,
  replyingTo,
  onCancelReply,
  onReply,
  onEditMessage,
  onDeleteMessage,
  onSend,
  onNewChat,
  onNewGroup,
  onNewDm,
  onOpenGroupSettings,
  onLeaveGroup,
  onViewProfile,
  chatError,
}: MessagePaneProps) {
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const composerWrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isAtBottomRef = useRef(true);
  const restoredForChatRef = useRef<string | null>(null);
  const isInitialMountRef = useRef(true);
  const prevLastMessageIdRef = useRef<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  useEffect(() => {
    setEditingId(null);
    setEditDraft('');
    setConfirmDeleteId(null);
    setHighlightedId(null);
  }, [active?.id]);

  useEffect(() => {
    if (replyingTo) {
      inputRef.current?.focus();
    }
  }, [replyingTo]);

  const jumpToMessage = (messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(messageId);
    window.setTimeout(() => {
      setHighlightedId(prev => (prev === messageId ? null : prev));
    }, 1400);
  };

  const editLastMessage = () => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const candidate = messages[i];
      if (candidate.sender_username === currentUsername && !candidate.pending) {
        setConfirmDeleteId(null);
        setEditingId(candidate.id);
        setEditDraft(candidate.body);
        requestAnimationFrame(() => {
          document.getElementById(`msg-${candidate.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
        return;
      }
    }
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = messagesRef.current;
    if (!el) return;
    if (behavior === 'auto') {
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior });
    }
  };

  const handleScroll = () => {
    const el = messagesRef.current;
    if (!el || !active) return;
    isAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
    try {
      sessionStorage.setItem(`scroll:${active.id}`, String(el.scrollTop));
    } catch {
      // Ignore storage errors
    }
  };

  useLayoutEffect(() => {
    if (!active) {
      restoredForChatRef.current = null;
      prevLastMessageIdRef.current = null;
      return;
    }

    const lastMessage = messages[messages.length - 1];
    const lastMessageId = lastMessage?.id ?? null;

    if (restoredForChatRef.current !== active.id) {
      if (messages.length === 0 || messages[0]?.conversation_id !== active.id) {
        prevLastMessageIdRef.current = null;
        return;
      }

      restoredForChatRef.current = active.id;
      prevLastMessageIdRef.current = lastMessageId;

      const el = messagesRef.current;
      let savedTop: number | null = null;
      if (isInitialMountRef.current) {
        isInitialMountRef.current = false;
        try {
          const raw = sessionStorage.getItem(`scroll:${active.id}`);
          if (raw !== null) {
            const parsed = Number(raw);
            if (Number.isFinite(parsed)) savedTop = parsed;
          }
        } catch {
          // Ignore storage errors
        }
      }

      if (el && savedTop !== null) {
        el.scrollTop = savedTop;
        isAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
      } else {
        isAtBottomRef.current = true;
        scrollToBottom('auto');
      }
      return;
    }

    isInitialMountRef.current = false;

    if (lastMessageId !== prevLastMessageIdRef.current) {
      prevLastMessageIdRef.current = lastMessageId;
      if (isAtBottomRef.current || lastMessage?.pending) {
        isAtBottomRef.current = true;
        scrollToBottom('smooth');
      }
    }
  }, [active?.id, messages]);

  useEffect(() => {
    if (!active || !isAtBottomRef.current) return;
    scrollToBottom('auto');
  }, [draft]);

  useEffect(() => {
    if (!active || !composerWrapRef.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (isAtBottomRef.current) {
        scrollToBottom('auto');
      }
    });
    observer.observe(composerWrapRef.current);
    return () => observer.disconnect();
  }, [active?.id]);

  const currentMember = active?.members.find(member => member.user_id === currentUserId);
  const currentUserRole = currentMember?.role || 'member';
  const memberRoleByUsername = useMemo(
    () => new Map(active?.members.map(member => [member.username, member.role || 'member']) ?? []),
    [active?.members],
  );

  const dmPeers = active && !active.is_group
    ? active.members.filter(member => member.username !== currentUsername)
    : [];
  const dmPeerStatus = dmPeers[0]?.status || 'online';

  return (
    <main className="chat">
      <header className="topbar">
        <button
          type="button"
          className="mobile-menu"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle menu"
        >
          <Menu size={19} />
        </button>
        <div className="channel-title">
          {active?.is_group ? <Hash size={19} /> : <MessageCircle size={18} />}
          {active && !active.is_group && dmPeers[0] ? (
            <button
              type="button"
              className="profile-trigger topbar-profile-trigger"
              onClick={() => onViewProfile(dmPeers[0].username)}
              title="View profile"
            >
              <strong>{title}</strong>
            </button>
          ) : (
            <strong>{title}</strong>
          )}
          {active && (
            <span
              className={`online-dot ${!active.is_group ? `status-${dmPeerStatus}` : ''}`}
              title={!active.is_group ? (dmPeerStatus === 'dnd' ? 'Do Not Disturb' : dmPeerStatus === 'offline' ? 'Offline' : 'Online') : undefined}
            />
          )}
          {active?.is_group && (
            <button
              type="button"
              className="topbar-btn"
              onClick={onOpenGroupSettings}
              title="Chat settings and members"
            >
              <Settings size={14} />
              <span>Chat settings</span>
            </button>
          )}
        </div>
        <div className="top-actions">
          {(active?.is_group || (active && isSuperAdmin)) && (
            <button type="button" className="topbar-btn danger" onClick={onLeaveGroup}>
              <LogOut size={14} />
              <span>{active.is_group ? 'Leave group' : 'Leave DM'}</span>
            </button>
          )}
        </div>
      </header>

      {active ? (
        <>
          <div className="messages" ref={messagesRef} onScroll={handleScroll} key={active.id}>
            {chatError && (
              <div className="notice" role="alert">
                {chatError}
              </div>
            )}
            {messages.length === 0 && (
              <div className="welcome-channel">
                <div className="welcome-icon">{active.is_group ? <Hash /> : <MessageCircle />}</div>
                <h2>{active.is_group ? 'A fresh start.' : 'Say hello.'}</h2>
                <p>
                  {active.is_group ? (
                    <>
                      This is the beginning of <b>#{active.name}</b>. Share the first thought.
                    </>
                  ) : (
                    'Every good conversation starts somewhere.'
                  )}
                </p>
              </div>
            )}
            {messages.map((message, index) => {
              const prevMessage = index > 0 ? messages[index - 1] : null;
              const isNewDay = !prevMessage || getLocalDateKey(prevMessage.created_at) !== getLocalDateKey(message.created_at);
              const isFirstInGroup = isNewDay || prevMessage.sender_username !== message.sender_username;
              const mine = message.sender_username === currentUsername;
              const senderRole = memberRoleByUsername.get(message.sender_username) || 'member';
              const canDelete =
                mine ||
                isSuperAdmin ||
                Boolean(
                  active.is_group &&
                    (currentUserRole === 'owner' || (currentUserRole === 'admin' && senderRole === 'member')),
                );
              const senderName = message.sender_display_name || message.sender_username;
              const isEditing = editingId === message.id;
              const isConfirmingDelete = confirmDeleteId === message.id;
              const mentioned = !mine && isUserMentioned(message.body, currentUsername);
              return (
                <Fragment key={message.id}>
                  {isNewDay && (
                    <div className="date-divider" role="separator">
                      <span>{formatDateDivider(message.created_at)}</span>
                    </div>
                  )}
                  <article
                    id={`msg-${message.id}`}
                    className={`message ${mine ? 'mine' : ''} ${!isFirstInGroup ? 'grouped' : ''} ${highlightedId === message.id ? 'highlighted' : ''} ${mentioned ? 'mentioned' : ''}`}
                  >
                  {isFirstInGroup ? (
                    <button
                      type="button"
                      className="avatar message-avatar profile-trigger"
                      onClick={() => onViewProfile(message.sender_username)}
                      title="View profile"
                    >
                      {message.sender_avatar_url ? (
                        <img src={message.sender_avatar_url} alt="" />
                      ) : (
                        senderName.slice(0, 1).toUpperCase()
                      )}
                    </button>
                  ) : !mine ? (
                    <div className="message-avatar-spacer" aria-hidden="true" />
                  ) : null}
                  <div className="message-content">
                    <div className="message-by">
                      {isFirstInGroup && (
                        <button
                          type="button"
                          className="profile-trigger message-author-trigger"
                          onClick={() => onViewProfile(message.sender_username)}
                          title="View profile"
                        >
                          <strong>{senderName}</strong>
                        </button>
                      )}
                      <span>
                        {new Date(message.created_at).toLocaleTimeString([], {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                      {message.edited_at && <span className="message-edited">(edited)</span>}
                      {index === messages.length - 1 && <em>NEW</em>}
                    </div>
                    {!message.pending && !isEditing && (
                      <div className={`message-actions ${isConfirmingDelete ? 'confirming' : ''}`}>
                          {isConfirmingDelete ? (
                            <>
                              <span className="message-confirm-label">Delete?</span>
                              <button
                                type="button"
                                className="message-action-btn danger"
                                title="Confirm delete"
                                aria-label="Confirm delete"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  void onDeleteMessage(message.id);
                                }}
                              >
                                <Check size={13} />
                              </button>
                              <button
                                type="button"
                                className="message-action-btn"
                                title="Cancel delete"
                                aria-label="Cancel delete"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                <X size={13} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="message-action-btn"
                                title="Reply"
                                aria-label="Reply to message"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  onReply(message);
                                }}
                              >
                                <Reply size={14} />
                              </button>
                              {mine && (
                                <button
                                  type="button"
                                  className="message-action-btn"
                                  title="Edit"
                                  aria-label="Edit message"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    setEditingId(message.id);
                                    setEditDraft(message.body);
                                  }}
                                >
                                  <Pencil size={13} />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  className="message-action-btn danger"
                                  title="Delete"
                                  aria-label="Delete message"
                                  onClick={() => setConfirmDeleteId(message.id)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    {message.reply_to && (
                      message.reply_to.deleted ? (
                        <div className="message-reply deleted">
                          <CornerUpLeft size={12} />
                          <em>Original message was deleted</em>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="message-reply"
                          onClick={() => jumpToMessage(message.reply_to!.id)}
                          title="Jump to replied message"
                        >
                          <CornerUpLeft size={12} />
                          <strong>{message.reply_to.sender_display_name || `@${message.reply_to.sender_username}`}</strong>
                          <span>{message.reply_to.body}</span>
                        </button>
                      )
                    )}
                    {isEditing ? (
                      <form
                        className="message-edit-form"
                        onSubmit={event => {
                          event.preventDefault();
                          const trimmed = editDraft.trim();
                          if (!trimmed) return;
                          setEditingId(null);
                          if (trimmed !== message.body) {
                            void onEditMessage(message.id, trimmed);
                          }
                          inputRef.current?.focus();
                        }}
                      >
                        <input
                          value={editDraft}
                          onChange={event => setEditDraft(event.target.value)}
                          onKeyDown={event => {
                            if (event.key === 'Escape') {
                              event.preventDefault();
                              setEditingId(null);
                              inputRef.current?.focus();
                            }
                          }}
                          maxLength={2000}
                          autoFocus
                          aria-label="Edit message"
                        />
                        <div className="message-edit-controls">
                          <span className="message-edit-hint">escape to cancel • enter to save</span>
                          <div className="message-edit-buttons">
                            <button
                              type="button"
                              className="message-edit-cancel"
                              onClick={() => {
                                setEditingId(null);
                                inputRef.current?.focus();
                              }}
                            >
                              Cancel
                            </button>
                            <button type="submit" className="message-edit-save" disabled={!editDraft.trim()}>
                              Save
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      <p>{renderMessageBody(message.body, currentUsername)}</p>
                    )}
                  </div>
                </article>
                </Fragment>
              );
            })}
          </div>
          <div ref={composerWrapRef}>
            <MessageInput
              active={active}
              title={title}
              draft={draft}
              setDraft={setDraft}
              replyingTo={replyingTo}
              onCancelReply={onCancelReply}
              onEditLastMessage={editLastMessage}
              inputRef={inputRef}
              onSubmit={onSend}
              onNewChat={onNewChat}
            />
          </div>
        </>
      ) : (
        <div className="no-channel">
          <div className="welcome-icon">
            <Users />
          </div>
          <h2>Your space, your people.</h2>
          <p>Pick a conversation from the sidebar, or start a new one.</p>
          <div>
            <button type="button" className="primary" onClick={onNewGroup}>
              <Plus size={16} /> New group chat
            </button>
            <button type="button" className="secondary" onClick={onNewDm}>
              <MessageCircle size={16} /> New DM
            </button>
          </div>
        </div>
      )}

      <footer className="version">
        simplechat-lite <span>v1.0.0</span>
      </footer>
    </main>
  );
}
