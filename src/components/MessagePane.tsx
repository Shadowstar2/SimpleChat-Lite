import { FormEvent } from 'react';
import { Menu, MessageCircle, Send } from 'lucide-react';
import { ChatMessage } from '../lib/api';

type MessagePaneProps = {
  messages: ChatMessage[];
  currentUsername: string;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  draft: string;
  setDraft: (draft: string) => void;
  onSend: (event: FormEvent) => void;
  chatError: string;
  sending: boolean;
};

export default function MessagePane({
  messages,
  currentUsername,
  mobileOpen,
  setMobileOpen,
  draft,
  setDraft,
  onSend,
  chatError,
  sending,
}: MessagePaneProps) {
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
          <MessageCircle size={18} />
          <strong>SimpleChat Lite</strong>
          <span className="online-dot" />
        </div>
        <div className="top-actions">
          <span className="secure-label">
            <span className="online-dot" /> Class space
          </span>
        </div>
      </header>

      <div className="messages">
        {chatError && (
          <div className="notice" role="alert">
            {chatError}
          </div>
        )}
        {messages.length === 0 && (
          <div className="welcome-channel">
            <div className="welcome-icon">
              <MessageCircle />
            </div>
            <h2>A fresh start.</h2>
            <p>Every good conversation starts somewhere. Share the first thought.</p>
          </div>
        )}
        {messages.map((message, index) => {
          const mine = message.sender_username === currentUsername;
          return (
            <article className={`message ${mine ? 'mine' : ''}`} key={message.id}>
              <div className="avatar message-avatar">
                {message.sender_username.slice(0, 1).toUpperCase()}
              </div>
              <div className="message-content">
                <div className="message-by">
                  <strong>{mine ? 'You' : `@${message.sender_username}`}</strong>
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

      <div className="composer-wrap">
        <form className="composer" onSubmit={onSend}>
          <input
            value={draft}
            onChange={event => setDraft(event.target.value)}
            placeholder="Write a message"
            aria-label="Message"
            maxLength={2000}
          />
          <button className="send-button" disabled={!draft.trim() || sending} title="Send message">
            <Send size={17} />
          </button>
        </form>
        <div className="composer-hint">Be thoughtful. Your classmates are here.</div>
      </div>

      <footer className="version">
        simplechat-lite <span>v1.0.0</span>
      </footer>
    </main>
  );
}
