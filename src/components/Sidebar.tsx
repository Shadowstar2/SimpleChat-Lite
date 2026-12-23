import { Hash, LogOut } from 'lucide-react';
import { User } from '../lib/api';
import Brand from './Brand';

type SidebarProps = {
  user: User;
  mobileOpen: boolean;
  setMobileOpen: (value: boolean) => void;
  onLogout: () => void;
};

export default function Sidebar({ user, mobileOpen, setMobileOpen, onLogout }: SidebarProps) {
  return (
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="workspace">
        <button
          className="workspace-home"
          onClick={() => setMobileOpen(false)}
          aria-label="SimpleChat Lite"
        >
          <Brand className="workspace-logo" />
          <span>
            SimpleChat
            <small>your class space</small>
          </span>
        </button>
      </div>
      <div className="side-scroll">
        <section className="side-section">
          <div className="section-head">
            <span>CHANNELS</span>
          </div>
          <button
            type="button"
            className="nav-item selected"
            onClick={() => setMobileOpen(false)}
          >
            <Hash size={16} />
            <span>general</span>
          </button>
        </section>
      </div>
      <div className="user-panel">
        <div className="avatar">{user.username.slice(0, 1).toUpperCase()}</div>
        <div className="user-meta">
          <strong>{user.username}</strong>
          <span>@{user.username}</span>
        </div>
        <button type="button" title="Sign out" onClick={onLogout}>
          <LogOut size={17} />
        </button>
      </div>
    </aside>
  );
}
