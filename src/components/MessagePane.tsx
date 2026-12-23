import { FormEvent, useEffect, useLayoutEffect, useRef } from 'react';
import { Hash, LogOut, Menu, MessageCircle, Plus, Send, Users } from 'lucide-react';
import { ChatMessage, Conversation } from '../lib/api';

type MessageInputProps = {
  active: Conversation;
  title: string;
  draft: string;
  setDraft: (draft: string) => void;
  onSubmit: (event: FormEvent) => void;
  onNewChat: () => void;
};

export function MessageInput({ active, title, draft, setDraft, onSubmit, onNewChat }: MessageInputProps) {
  return (
    <div className="composer-wrap">
      <form className="composer" onSubmit={onSubmit}>
        <button type="button" className="composer-plus" onClick={onNewChat} title="Start another chat">
          <Plus size={19} />
        </button>
        <input
          value={draft}
          onChange={event => setDraft(event.target.value)}
          placeholder={`Message ${active.is_group ? '#' + active.name : title}`}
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
  currentUsername: string;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  draft: string;
  setDraft: (draft: string) => void;
  onSend: (event: FormEvent) => void;
  onNewChat: () => void;
  onNewGroup: () => void;
  onNewDm: () => void;
  onLeaveGroup: () => void;
  chatError: string;
};

export default function MessagePane({
  active,
  title,
  messages,
  currentUsername,
  mobileOpen,
  setMobileOpen,
  draft,
  setDraft,
  onSend,
  onNewChat,
  onNewGroup,
  onNewDm,
  onLeaveGroup,
  chatError,
}: MessagePaneProps) {
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const composerWrapRef = useRef<HTMLDivElement | null>(null);
  const isAtBottomRef = useRef(true);
  const restoredForChatRef = useRef<string | null>(null);
  const isInitialMountRef = useRef(true);
  const prevLastMessageIdRef = useRef<string | null>(null);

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
          <strong>{title}</strong>
          <span className="online-dot" />
        </div>
        <div className="top-actions">
          {active?.is_group && (
            <button type="button" className="icon-btn" title="Leave group" onClick={onLeaveGroup}>
              <LogOut size={16} />
            </button>
          )}
          <span className="secure-label">
            <span className="online-dot" /> Online
          </span>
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
              const mine = message.sender_username === currentUsername;
              const senderName = mine ? 'You' : message.sender_display_name || `@${message.sender_username}`;
              return (
                <article
                  className={`message ${mine ? 'mine' : ''}`}
                  key={message.id}
                >
                  <div className="avatar message-avatar">
                    {(message.sender_display_name || message.sender_username).slice(0, 1).toUpperCase()}
                  </div>
                  <div className="message-content">
                    <div className="message-by">
                      <strong>{senderName}</strong>
                      <span>
                        {new Date(message.created_at).toLocaleTimeString([], {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                      {index === messages.length - 1 && <em>NEW</em>}
                    </div>
                    <p>{message.body}</p>
                  </div>
                </article>
              );
            })}
          </div>
          <div ref={composerWrapRef}>
            <MessageInput
              active={active}
              title={title}
              draft={draft}
              setDraft={setDraft}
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
