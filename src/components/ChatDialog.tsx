import { FormEvent, useEffect, useRef, useState } from 'react';
import { Camera, Check, Crown, MessageCircle, Shield, Trash2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { Conversation, Friend } from '../lib/api';

type Modal = 'group' | 'dm' | 'settings' | 'group-settings' | null;

type ChatDialogProps = {
  modal: Exclude<Modal, null>;
  setModal: (modal: Modal) => void;
  avatarUrl: string | null;
  currentUserId: string;
  activeGroup: Conversation | null;
  friends: Friend[];
  incomingRequests: Friend[];
  sentRequests: Friend[];
  username: string;
  setUsername: (value: string) => void;
  displayName: string;
  setDisplayName: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  modalError: string;
  busy: boolean;
  onSaveSettings: (event: FormEvent) => void;
  onUploadAvatar: (file: File) => void;
  onRemoveAvatar: () => void;
  onSendFriendRequest: (username: string) => Promise<boolean>;
  onAcceptFriendRequest: (senderId: string) => void;
  onDeclineOrCancelRequest: (otherId: string) => void;
  onRemoveFriend: (friendId: string) => void;
  onMessageFriend: (username: string) => void;
  onRenameGroup: (name: string) => void;
  onAddGroupMember: (username: string) => Promise<boolean>;
  onUpdateMemberRole: (userId: string, role: 'admin' | 'member') => void;
  onRemoveGroupMember: (userId: string) => void;
  onCreateConversation: (event: FormEvent) => void;
};

export default function ChatDialog({
  modal,
  setModal,
  avatarUrl,
  currentUserId,
  activeGroup,
  friends,
  incomingRequests,
  sentRequests,
  username,
  setUsername,
  displayName,
  setDisplayName,
  password,
  setPassword,
  modalError,
  busy,
  onSaveSettings,
  onUploadAvatar,
  onRemoveAvatar,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineOrCancelRequest,
  onRemoveFriend,
  onMessageFriend,
  onRenameGroup,
  onAddGroupMember,
  onUpdateMemberRole,
  onRemoveGroupMember,
  onCreateConversation,
}: ChatDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [profileTab, setProfileTab] = useState<'profile' | 'friends'>('profile');
  const [friendUsername, setFriendUsername] = useState('');
  const [groupNameDraft, setGroupNameDraft] = useState(activeGroup?.name || '');
  const [memberUsernameDraft, setMemberUsernameDraft] = useState('');

  useEffect(() => {
    setProfileTab('profile');
    setFriendUsername('');
    setMemberUsernameDraft('');
  }, [modal]);

  useEffect(() => {
    setGroupNameDraft(activeGroup?.name || '');
  }, [activeGroup?.id, activeGroup?.name]);

  const selfGroupRole = activeGroup?.members.find(m => m.user_id === currentUserId)?.role || 'member';
  const canManageGroup = selfGroupRole === 'owner' || selfGroupRole === 'admin';
  const isGroupOwner = selfGroupRole === 'owner';

  const groupMemberIds = new Set(activeGroup?.members.map(m => m.user_id) ?? []);
  const inviteableFriends = friends.filter(f => !groupMemberIds.has(f.user_id));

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
                  : modal === 'group-settings'
                    ? `#${activeGroup?.name || 'Group'} settings`
                    : 'Your profile'}
            </h2>
            <p>
              {modal === 'settings'
                ? 'Manage your profile, avatar, and friends list.'
                : modal === 'group-settings'
                  ? `${activeGroup?.members.length || 0} members · Your role: ${selfGroupRole}`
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
          <div className="stack">
            <div className="dialog-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={profileTab === 'profile'}
                className={`dialog-tab ${profileTab === 'profile' ? 'active' : ''}`}
                onClick={() => setProfileTab('profile')}
              >
                Profile
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={profileTab === 'friends'}
                className={`dialog-tab ${profileTab === 'friends' ? 'active' : ''}`}
                onClick={() => setProfileTab('friends')}
              >
                <Users size={13} /> Friends ({friends.length})
                {incomingRequests.length > 0 && <span className="request-pill">{incomingRequests.length}</span>}
              </button>
            </div>

            {profileTab === 'profile' ? (
              <form className="stack" onSubmit={onSaveSettings} noValidate>
                <div className="avatar-setting">
                  <div className="avatar avatar-lg">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="" />
                    ) : (
                      (displayName || username || '?').slice(0, 1).toUpperCase()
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
                      <Camera size={14} /> {avatarUrl ? 'Change photo' : 'Upload photo'}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        className="secondary avatar-remove-btn"
                        disabled={busy}
                        onClick={onRemoveAvatar}
                        title="Remove profile picture"
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    )}
                    <small>Square-cropped to 128×128 WebP</small>
                  </div>
                </div>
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
              <div className="stack">
                <form
                  className="inline-add-form"
                  onSubmit={async event => {
                    event.preventDefault();
                    if (!friendUsername.trim()) return;
                    const ok = await onSendFriendRequest(friendUsername);
                    if (ok) setFriendUsername('');
                  }}
                >
                  <input
                    value={friendUsername}
                    onChange={event => setFriendUsername(event.target.value)}
                    placeholder="Send friend request by @username"
                    maxLength={21}
                    aria-label="Friend username"
                  />
                  <button type="submit" className="primary" disabled={busy || !friendUsername.trim()}>
                    <UserPlus size={14} /> Send
                  </button>
                </form>

                {modalError && (
                  <div className="notice" role="alert">
                    {modalError}
                  </div>
                )}

                <div className="friends-sections">
                  {incomingRequests.length > 0 && (
                    <div className="friends-group">
                      <div className="friends-group-title">Incoming Requests ({incomingRequests.length})</div>
                      <div className="member-list">
                        {incomingRequests.map(req => (
                          <div key={req.user_id} className="member-row">
                            <div className="avatar tiny">
                              {req.avatar_url ? (
                                <img src={req.avatar_url} alt="" />
                              ) : (
                                (req.display_name || req.username).slice(0, 1).toUpperCase()
                              )}
                            </div>
                            <div className="member-meta">
                              <strong>{req.display_name}</strong>
                              <span>@{req.username}</span>
                            </div>
                            <div className="member-row-actions">
                              <button
                                type="button"
                                className="primary compact-btn"
                                disabled={busy}
                                onClick={() => onAcceptFriendRequest(req.user_id)}
                              >
                                <Check size={13} /> Accept
                              </button>
                              <button
                                type="button"
                                className="secondary compact-btn danger"
                                disabled={busy}
                                onClick={() => onDeclineOrCancelRequest(req.user_id)}
                                title="Decline request"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {sentRequests.length > 0 && (
                    <div className="friends-group">
                      <div className="friends-group-title">Sent Friend Requests ({sentRequests.length})</div>
                      <div className="member-list">
                        {sentRequests.map(req => (
                          <div key={req.user_id} className="member-row">
                            <div className="avatar tiny">
                              {req.avatar_url ? (
                                <img src={req.avatar_url} alt="" />
                              ) : (
                                (req.display_name || req.username).slice(0, 1).toUpperCase()
                              )}
                            </div>
                            <div className="member-meta">
                              <strong>{req.display_name}</strong>
                              <span>@{req.username}</span>
                            </div>
                            <div className="member-row-actions">
                              <button
                                type="button"
                                className="secondary compact-btn danger"
                                disabled={busy}
                                onClick={() => onDeclineOrCancelRequest(req.user_id)}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="friends-group">
                    <div className="friends-group-title">Friends ({friends.length})</div>
                    <div className="member-list">
                      {friends.length === 0 ? (
                        <div className="side-empty">No friends yet. Send a friend request by @username above.</div>
                      ) : (
                        friends.map(friend => (
                          <div key={friend.user_id} className="member-row">
                            <div className="user-avatar-wrap">
                              <div className="avatar tiny">
                                {friend.avatar_url ? (
                                  <img src={friend.avatar_url} alt="" />
                                ) : (
                                  (friend.display_name || friend.username).slice(0, 1).toUpperCase()
                                )}
                              </div>
                              <span className={`presence-dot small status-${friend.status || 'online'}`} />
                            </div>
                            <div className="member-meta">
                              <strong>{friend.display_name}</strong>
                              <span>@{friend.username}</span>
                            </div>
                            <div className="member-row-actions">
                              <button
                                type="button"
                                className="secondary compact-btn"
                                disabled={busy}
                                onClick={() => onMessageFriend(friend.username)}
                                title="Send direct message"
                              >
                                <MessageCircle size={13} /> Message
                              </button>
                              <button
                                type="button"
                                className="secondary compact-btn danger"
                                disabled={busy}
                                onClick={() => onRemoveFriend(friend.user_id)}
                                title="Remove friend"
                              >
                                <UserMinus size={13} />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : modal === 'group-settings' && activeGroup ? (
          <div className="stack">
            {canManageGroup && (
              <>
                <form
                  className="inline-add-form"
                  onSubmit={event => {
                    event.preventDefault();
                    const trimmed = groupNameDraft.trim();
                    if (!trimmed || trimmed === activeGroup.name) return;
                    onRenameGroup(trimmed);
                  }}
                >
                  <input
                    value={groupNameDraft}
                    onChange={event => setGroupNameDraft(event.target.value)}
                    placeholder="Group name"
                    maxLength={64}
                    aria-label="Group name"
                  />
                  <button
                    type="submit"
                    className="secondary"
                    disabled={busy || !groupNameDraft.trim() || groupNameDraft.trim() === activeGroup.name}
                  >
                    Rename
                  </button>
                </form>

                <form
                  className="inline-add-form"
                  onSubmit={async event => {
                    event.preventDefault();
                    if (!memberUsernameDraft.trim()) return;
                    const ok = await onAddGroupMember(memberUsernameDraft);
                    if (ok) setMemberUsernameDraft('');
                  }}
                >
                  <input
                    value={memberUsernameDraft}
                    onChange={event => setMemberUsernameDraft(event.target.value)}
                    placeholder="Add member by @username"
                    maxLength={21}
                    aria-label="Add member username"
                  />
                  <button type="submit" className="primary" disabled={busy || !memberUsernameDraft.trim()}>
                    <UserPlus size={14} /> Add
                  </button>
                </form>

                {inviteableFriends.length > 0 && (
                  <div className="friend-quick-add">
                    <span>Quick add friends:</span>
                    <div className="friend-quick-chips">
                      {inviteableFriends.slice(0, 6).map(friend => (
                        <button
                          key={friend.user_id}
                          type="button"
                          className="secondary compact-btn"
                          disabled={busy}
                          onClick={() => void onAddGroupMember(friend.username)}
                        >
                          <UserPlus size={12} /> {friend.display_name} (@{friend.username})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {modalError && (
              <div className="notice" role="alert">
                {modalError}
              </div>
            )}

            <div className="member-list">
              {activeGroup.members.map(member => {
                const role = member.role || 'member';
                const isSelf = member.user_id === currentUserId;
                const canRemove =
                  !isSelf &&
                  (isGroupOwner || (selfGroupRole === 'admin' && role === 'member'));
                return (
                  <div key={member.user_id} className="member-row">
                    <div className="avatar tiny">
                      {member.avatar_url ? (
                        <img src={member.avatar_url} alt="" />
                      ) : (
                        (member.display_name || member.username).slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div className="member-meta">
                      <strong>
                        {member.display_name}
                        {isSelf ? ' (you)' : ''}
                      </strong>
                      <span>@{member.username}</span>
                    </div>
                    <span className={`role-badge role-${role}`}>
                      {role === 'owner' ? <Crown size={11} /> : role === 'admin' ? <Shield size={11} /> : null}
                      {role}
                    </span>
                    <div className="member-row-actions">
                      {isGroupOwner && !isSelf && role !== 'owner' && (
                        <button
                          type="button"
                          className="secondary compact-btn"
                          disabled={busy}
                          onClick={() => onUpdateMemberRole(member.user_id, role === 'admin' ? 'member' : 'admin')}
                          title={role === 'admin' ? 'Demote to member' : 'Promote to admin'}
                        >
                          {role === 'admin' ? 'Demote' : 'Make admin'}
                        </button>
                      )}
                      {canRemove && (
                        <button
                          type="button"
                          className="secondary compact-btn danger"
                          disabled={busy}
                          onClick={() => onRemoveGroupMember(member.user_id)}
                          title="Remove from group"
                        >
                          <UserMinus size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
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
