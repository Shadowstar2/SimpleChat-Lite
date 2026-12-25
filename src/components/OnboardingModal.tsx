import { FormEvent, useRef, useState } from 'react';
import { Camera, Check, Hash, Keyboard, MessageCircle, Reply, Settings, Sparkles, Trash2, X } from 'lucide-react';
import { User } from '../lib/api';

type OnboardingModalProps = {
  user: User;
  busy: boolean;
  error: string;
  onSaveDisplayName: (displayName: string) => Promise<boolean>;
  onUploadAvatar: (file: File) => void;
  onRemoveAvatar: () => void;
  onFinish: () => void;
};

export default function OnboardingModal({
  user,
  busy,
  error,
  onSaveDisplayName,
  onUploadAvatar,
  onRemoveAvatar,
  onFinish,
}: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [displayName, setDisplayName] = useState(user.display_name || user.username);
  const [localError, setLocalError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const combinedError = localError || error;

  async function handleStepOneSubmit(event: FormEvent) {
    event.preventDefault();
    setLocalError('');
    const trimmed = displayName.trim();
    if (!trimmed || trimmed.length > 32) {
      setLocalError('Display name must be 1–32 characters.');
      return;
    }
    if (trimmed !== user.display_name) {
      const ok = await onSaveDisplayName(trimmed);
      if (!ok) return;
    }
    setStep(2);
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onFinish();
      }}
    >
      <section className="modal onboarding-modal" aria-labelledby="onboarding-title">
        <div className="modal-head">
          <div>
            <div className="onboarding-step-pill">
              <Sparkles size={12} /> Step {step} of 3
            </div>
            <h2 id="onboarding-title">
              {step === 1
                ? 'Set your display name'
                : step === 2
                  ? 'Choose a custom avatar'
                  : 'You’re all set'}
            </h2>
            <p>
              {step === 1
                ? 'Choose how your name appears in chats. People can still find you by @username.'
                : step === 2
                  ? 'Upload a profile picture so people recognize you in chats, or skip for now.'
                  : 'Here are a few quick tips to help you get around SimpleChat Lite.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onFinish} aria-label="Close onboarding">
            <X size={18} />
          </button>
        </div>

        {step === 1 ? (
          <form className="stack" onSubmit={handleStepOneSubmit} noValidate>
            <label>
              Display name
              <input
                required
                value={displayName}
                onChange={event => {
                  setDisplayName(event.target.value);
                  setLocalError('');
                }}
                maxLength={32}
                placeholder="e.g. Alex"
                autoFocus
              />
              <small>Shown on your messages · your handle is @{user.username}</small>
            </label>

            {combinedError && (
              <div className="notice" role="alert">
                {combinedError}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="secondary" onClick={onFinish} disabled={busy}>
                Skip
              </button>
              <button className="primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save & continue'}
              </button>
            </div>
          </form>
        ) : step === 2 ? (
          <div className="stack">
            <div className="onboarding-avatar-box">
              <div className="avatar avatar-lg">
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt="" />
                ) : (
                  (displayName.trim() || user.username).slice(0, 1).toUpperCase()
                )}
              </div>
              <div className="avatar-setting-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={event => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) onUploadAvatar(file);
                  }}
                />
                <button
                  type="button"
                  className="secondary avatar-upload-btn"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera size={14} /> {user.avatar_url ? 'Change avatar' : 'Choose custom avatar'}
                </button>
                {user.avatar_url && (
                  <button
                    type="button"
                    className="secondary avatar-remove-btn"
                    disabled={busy}
                    onClick={onRemoveAvatar}
                    title="Remove avatar"
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                )}
                <small>Optional — you can always upload or change your avatar later in Settings.</small>
              </div>
            </div>

            {combinedError && (
              <div className="notice" role="alert">
                {combinedError}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setStep(1)} disabled={busy}>
                Back
              </button>
              <button type="button" className="primary" onClick={() => setStep(3)} disabled={busy}>
                {user.avatar_url ? 'Continue' : 'Skip for now'}
              </button>
            </div>
          </div>
        ) : (
          <div className="stack">
            <ul className="onboarding-tips">
              <li>
                <span className="onboarding-tip-icon">
                  <MessageCircle size={15} />
                </span>
                <div>
                  <strong>Start a chat</strong>
                  <p>
                    Click <b>+</b> next to <b>Direct Messages</b> (search by <code>@username</code>) or{' '}
                    <b>Group Chats</b> <Hash size={12} style={{ display: 'inline', verticalAlign: '-1px' }} /> in the sidebar.
                  </p>
                </div>
              </li>
              <li>
                <span className="onboarding-tip-icon">
                  <Reply size={15} />
                </span>
                <div>
                  <strong>Reply, edit & delete</strong>
                  <p>Hover any message to reply, or edit and delete your own messages.</p>
                </div>
              </li>
              <li>
                <span className="onboarding-tip-icon">
                  <Keyboard size={15} />
                </span>
                <div>
                  <strong>Quick keyboard shortcuts</strong>
                  <p>
                    Press <b>↑</b> in an empty message box to edit your last message, and <b>Esc</b> to cancel a reply or edit.
                  </p>
                </div>
              </li>
              <li>
                <span className="onboarding-tip-icon">
                  <Settings size={15} />
                </span>
                <div>
                  <strong>Update anytime</strong>
                  <p>Click the gear icon in the bottom-left panel to change your avatar, display name, or password.</p>
                </div>
              </li>
            </ul>

            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setStep(2)}>
                Back
              </button>
              <button type="button" className="primary" onClick={onFinish}>
                <Check size={15} /> Start chatting
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
