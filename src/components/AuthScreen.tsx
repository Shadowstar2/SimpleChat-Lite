import { FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import Brand from './Brand';

type AuthMode = 'login' | 'signup';

type AuthScreenProps = {
  authMode: AuthMode;
  setAuthMode: (mode: AuthMode) => void;
  username: string;
  setUsername: (username: string) => void;
  password: string;
  setPassword: (password: string) => void;
  authError: string;
  busy: boolean;
  onSubmit: (event: FormEvent) => void;
  clearError: () => void;
};

export default function AuthScreen({
  authMode,
  setAuthMode,
  username,
  setUsername,
  password,
  setPassword,
  authError,
  busy,
  onSubmit,
  clearError,
}: AuthScreenProps) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="brand">
          <Brand className="brand-logo" />
          <b>simplechat</b>
        </div>
        <div className="welcome">
          <div className="eyebrow">
            <Sparkles size={14} /> YOUR PEOPLE, IN ONE PLACE
          </div>
          <h1>{authMode === 'signup' ? 'Make yourself at home.' : 'Good to see you.'}</h1>
          <p>Sign in or create an account to join the conversation.</p>
        </div>
        <form onSubmit={onSubmit} className="stack" noValidate>
          <label>
            Username
            <input
              required
              value={username}
              onChange={event => {
                setUsername(event.target.value);
                if (authError) clearError();
              }}
              placeholder="your_handle"
              autoComplete="username"
              minLength={3}
              maxLength={20}
            />
            <small>3–20 characters: letters, numbers, underscores</small>
          </label>
          <label>
            Password
            <input
              required
              type="password"
              value={password}
              onChange={event => {
                setPassword(event.target.value);
                if (authError) clearError();
              }}
              placeholder="At least 6 characters"
              autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
              minLength={6}
            />
          </label>
          {authError && (
            <div className="notice" role="alert">
              {authError}
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy ? 'Working…' : authMode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <div className="auth-links">
          {authMode === 'login' ? (
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                clearError();
              }}
            >
              Create an account
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                clearError();
              }}
            >
              Back to sign in
            </button>
          )}
        </div>
        <small>By continuing, you agree to keep conversations respectful.</small>
        <nav className="legal-links" aria-label="Site information">
          <a href="/terms">Terms</a>
          <a href="/changelog">Changelog</a>
        </nav>
      </div>
    </main>
  );
}
