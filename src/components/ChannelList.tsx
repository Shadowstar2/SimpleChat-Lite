import { Hash } from 'lucide-react';
import { Conversation } from '../lib/api';

type ChannelListProps = {
  conversations: Conversation[];
  active: Conversation | null;
  userId: string;
  onSelect: (conversation: Conversation) => void;
  setMobileOpen: (open: boolean) => void;
  emptyText: string;
  search?: string;
};

export default function ChannelList({
  conversations,
  active,
  userId,
  onSelect,
  setMobileOpen,
  emptyText,
  search = '',
}: ChannelListProps) {
  if (!conversations.length) return <div className="side-empty">{emptyText}</div>;

  const filtered = conversations.filter(conversation => {
    if (!search) return true;
    const query = search.toLowerCase();
    if (conversation.is_group) return conversation.name.toLowerCase().includes(query);
    return conversation.members.some(
      member =>
        member.user_id !== userId &&
        (member.username.toLowerCase().includes(query) || member.display_name.toLowerCase().includes(query)),
    );
  });

  if (!filtered.length) return <div className="side-empty">No matching conversations.</div>;

  return (
    <>
      {filtered.map(conversation => {
        const peer = !conversation.is_group
          ? conversation.members.find(member => member.user_id !== userId)
          : undefined;
        const label = conversation.is_group
          ? conversation.name
          : peer?.display_name || peer?.username || 'Direct message';

        return (
          <button
            type="button"
            key={conversation.id}
            className={`nav-item ${!conversation.is_group ? 'dm-item' : ''} ${active?.id === conversation.id ? 'selected' : ''}`}
            onClick={() => {
              onSelect(conversation);
              setMobileOpen(false);
            }}
          >
            {conversation.is_group ? (
              <>
                <Hash size={16} />
                <span>{label}</span>
              </>
            ) : (
              <>
                <span className="avatar tiny">
                  {peer?.avatar_url ? (
                    <img src={peer.avatar_url} alt="" />
                  ) : (
                    label.slice(0, 1).toUpperCase()
                  )}
                </span>
                <span className="dm-label">
                  <span className="dm-display-name">{label}</span>
                  {peer?.username && <span className="dm-username">@{peer.username}</span>}
                </span>
                <i className={`status-${peer?.status || 'online'}`} />
              </>
            )}
          </button>
        );
      })}
    </>
  );
}
