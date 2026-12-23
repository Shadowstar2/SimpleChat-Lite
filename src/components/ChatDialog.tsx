import { FormEvent } from 'react';
import { X } from 'lucide-react';

type Modal = 'group' | 'dm' | 'settings' | null;

type ChatDialogProps = {
  modal: Exclude<Modal, null>;
  setModal: (modal: Modal) => void;
  username: string;
  setUsername: (value: string) => void;
  displayName: string;
  setDisplayName: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  modalError: string;
  busy: boolean;
  onSaveSettings: (event: FormEvent) => void;
  onCreateConversation: (event: FormEvent) => void;
};

export default function ChatDialog({
  modal,
  setModal,
  username,
  setUsername,
  displayName,
  setDisplayName,
  password,
  setPassword,
  modalError,
  busy,
  onSaveSettings,
  onCreateConversation,
}: ChatDialogProps) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={event => event.target === event.currentTarget && setModal(null)}
    >
      <section className="modal">
        <div className="modal-head">
          <div>
            <h2>
              {modal === 'group'
                ? 'Bring people together'
                : modal === 'dm'
                  ? 'Start a direct message'
                  : 'Your profile'}
            </h2>
            <p>
              {modal === 'settings'
                ? 'Make your name yours and manage sign-in.'
                : modal === 'dm'
                  ? 'Look up a user by their username.'
                  : 'Start a new place to chat.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={() => setModal(null)}>
            <X size={18} />
          </button>
        </div>

        {modal === 'settings' ? (
          <form className="stack" onSubmit={onSaveSettings} noValidate>
            <label>
              Username
              <input
                required
                value={username}
                onChange={event => setUsername(event.target.value)}
                maxLength={20}
              />
              <small>Letters, numbers, and underscores · 3–20 characters</small>
            </label>
            <label>
              Display name
              <input
                required
                value={displayName}
                onChange={event => setDisplayName(event.target.value)}
                maxLength={32}
              />
              <small>Shown to people in your chats</small>
            </label>
            <div className="form-rule" />
            <div className="setting-note">Update your password below if you want to change it.</div>
            <label>
              New password
              <input
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                minLength={6}
                placeholder="Leave blank to keep current password"
              />
            </label>
            {modalError && (
              <div className="notice" role="alert">
                {modalError}
              </div>
            )}
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button className="primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save changes'}
              </button>
            </div>
            <div className="modal-version">SimpleChat Lite v1.0.0</div>
          </form>
        ) : (
          <form className="stack" onSubmit={onCreateConversation} noValidate>
            <label>
              {modal === 'dm' ? 'Username' : 'Group name'}
              <input
                name={modal === 'dm' ? 'target' : 'name'}
                required
                placeholder={modal === 'dm' ? 'e.g. alex_2' : 'e.g. Weekend hangout'}
                autoFocus
              />
            </label>
            {modal === 'group' && (
              <label>
                Invite by username <span className="optional">optional</span>
                <input name="members" placeholder="@alex, @sam, @jordan" />
                <small>Separate usernames with commas.</small>
              </label>
            )}
            {modalError && (
              <div className="notice" role="alert">
                {modalError}
              </div>
            )}
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button className="primary" disabled={busy}>
                {busy ? 'Working…' : modal === 'dm' ? 'Start conversation' : 'Create group'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
