import { ChevronDown, LogOut, Plus, Search, Settings, Shield, User as UserIcon } from 'lucide-react';
import { Conversation, User, UserStatus } from '../lib/api';
import Brand from './Brand';
import ChannelList from './ChannelList';
import CustomSelect, { SelectOption } from './CustomSelect';

const STATUS_OPTIONS: SelectOption<UserStatus>[] = [
  { value: 'online', label: 'Online', dotClass: 'status-online', textClass: 'status-text-online' },
  { value: 'dnd', label: 'Do Not Disturb', dotClass: 'status-dnd', textClass: 'status-text-dnd' },
  { value: 'invisible', label: 'Offline / Invisible', dotClass: 'status-invisible', textClass: 'status-text-invisible' },
];

type SidebarProps = {
  groups: Conversation[];
  dms: Conversation[];
  active: Conversation | null;
  user: User;
  friendCount: number;
  incomingRequestCount: number;
  search: string;
  setSearch: (value: string) => void;
  mobileOpen: boolean;
  setMobileOpen: (value: boolean) => void;
  onSelect: (conversation: Conversation) => void;
  onHome: () => void;
  onOpenModal: (modal: 'group' | 'dm' | 'settings' | 'admin') => void;
  onChangeStatus: (status: UserStatus) => void;
  onLogout: () => void;
  clearError: () => void;
};

export default function Sidebar({
  groups,
  dms,
  active,
  user,
  friendCount,
  incomingRequestCount,
  search,
  setSearch,
  mobileOpen,
  setMobileOpen,
  onSelect,
  onHome,
  onOpenModal,
  onChangeStatus,
  onLogout,
  clearError,
}: SidebarProps) {
  const open = (modal: 'group' | 'dm' | 'settings' | 'admin') => {
    clearError();
    onOpenModal(modal);
  };

  return (
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="workspace">
        <a className="workspace-home" href="/" onClick={event => { event.preventDefault(); onHome(); }} aria-label="Go to SimpleChat home">
          <Brand className="workspace-logo" />
          <span>
            SimpleChat
            <small>Lite v1.0.0</small>
          </span>
          <ChevronDown size={15} />
        </a>
      </div>
      <div className="side-scroll">
        <button
          type="button"
          className="profile-shortcut-btn"
          onClick={() => {
            open('settings');
            setMobileOpen(false);
          }}
        >
          <UserIcon size={15} />
          <span>Your profile</span>
          {incomingRequestCount > 0 ? (
            <span className="request-pill">{incomingRequestCount} {incomingRequestCount === 1 ? 'request' : 'requests'}</span>
          ) : (
            <span className="profile-shortcut-meta">{friendCount} {friendCount === 1 ? 'friend' : 'friends'}</span>
          )}
        </button>
        {user.is_superadmin && (
          <button
            type="button"
            className="profile-shortcut-btn"
            onClick={() => {
              open('admin');
              setMobileOpen(false);
            }}
          >
            <Shield size={15} />
            <span>Developer Console</span>
            <span className="profile-shortcut-meta">All access</span>
          </button>
        )}
        <nav className="sidebar-legal-links" aria-label="Site information">
          <a href="/terms"><span>Terms of Service</span><span aria-hidden="true">↗</span></a>
          <a href="/changelog"><span>Changelog</span><span aria-hidden="true">↗</span></a>
        </nav>
        <section className="side-section">
          <div className="section-head">
            <span>DIRECT MESSAGES</span>
            <button type="button" title="New DM" onClick={() => open('dm')}>
              <Plus size={16} />
            </button>
          </div>
          <div className="searchbox">
            <Search size={14} />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Find a conversation"
            />
          </div>
          <ChannelList
            conversations={dms}
            active={active}
            userId={user.id}
            onSelect={onSelect}
            setMobileOpen={setMobileOpen}
            emptyText="Start a conversation with someone."
            search={search}
          />
        </section>
        <section className="side-section">
          <div className="section-head">
            <span>GROUP CHATS</span>
            <button type="button" title="New group" onClick={() => open('group')}>
              <Plus size={16} />
            </button>
          </div>
          <ChannelList
            conversations={groups}
            active={active}
            userId={user.id}
            onSelect={onSelect}
            setMobileOpen={setMobileOpen}
            emptyText="Your group chats will show up here."
          />
        </section>
      </div>
      <div className="user-status-bar">
        <span className="user-status-label">Status</span>
        <CustomSelect
          value={user.status || 'online'}
          options={STATUS_OPTIONS}
          onChange={onChangeStatus}
          ariaLabel="Your status"
          placement="up"
        />
      </div>
      <div className="user-panel">
        <div className="user-avatar-wrap">
          <div className="avatar">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt="" />
            ) : (
              (user.display_name || user.username).slice(0, 1).toUpperCase()
            )}
          </div>
          <span className={`presence-dot status-${user.status || 'online'}`} />
        </div>
        <div className="user-meta">
          <strong>{user.display_name || user.username}</strong>
          <span>@{user.username}</span>
        </div>
        <button type="button" title="Settings" onClick={() => open('settings')}>
          <Settings size={17} />
        </button>
        <button type="button" title="Sign out" onClick={onLogout}>
          <LogOut size={17} />
        </button>
      </div>
    </aside>
  );
}
