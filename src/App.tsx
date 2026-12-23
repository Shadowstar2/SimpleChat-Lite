import { FormEvent, useEffect, useState } from 'react';
import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import MessagePane from './components/MessagePane';
import {
  ChatMessage,
  User,
  fetchMessages,
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  sendMessage,
} from './lib/api';

type AuthMode = 'login' | 'signup';

const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatError, setChatError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    window.location.pathname === '/register' ? 'signup' : 'login',
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void getCurrentUser()
      .then(current => {
        if (active) setUser(current);
      })
      .catch(error => {
        if (active) {
          setAuthError(error instanceof Error ? error.message : 'Unable to check session.');
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname === '/register') {
        setAuthMode('signup');
      } else {
        setAuthMode('login');
      }
      setAuthError('');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (user && (window.location.pathname === '/login' || window.location.pathname === '/register')) {
      window.history.replaceState({}, document.title, '/');
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setMessages([]);
      return;
    }

    let live = true;
    const load = async () => {
      try {
        const list = await fetchMessages();
        if (live) {
          setMessages(list);
          setChatError('');
        }
      } catch (error) {
        if (live) {
          setChatError(error instanceof Error ? error.message : 'Failed to load messages.');
        }
      }
    };

    void load();
    const interval = window.setInterval(() => {
      void load();
    }, 3000);

    return () => {
      live = false;
      window.clearInterval(interval);
    };
  }, [user]);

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
      setPassword('');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;

    setSending(true);
    setChatError('');
    try {
      const created = await sendMessage(body);
      setDraft('');
      setMessages(prev => [...prev, created]);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleLogout() {
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setMessages([]);
      setDraft('');
      setChatError('');
      setMobileOpen(false);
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

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        onLogout={handleLogout}
      />
      <MessagePane
        messages={messages}
        currentUsername={user.username}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        draft={draft}
        setDraft={setDraft}
        onSend={handleSend}
        chatError={chatError}
        sending={sending}
      />
    </div>
  );
}

export default App;
