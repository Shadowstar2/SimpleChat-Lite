CREATE TABLE IF NOT EXISTS users (
  id text primary key,
  username text not null unique,
  display_name text not null default '',
  avatar_key text not null default '',
  status text not null default 'online',
  bio text not null default '',
  password_hash text not null,
  created_at text not null
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at text not null
);

CREATE TABLE IF NOT EXISTS conversations (
  id text primary key,
  is_group integer not null default 0,
  name text not null default '',
  created_by text not null references users(id) on delete cascade,
  created_at text not null
);

CREATE TABLE IF NOT EXISTS conversation_members (
  conversation_id text not null references conversations(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  role text not null default 'member',
  primary key (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS friends (
  user_id text not null references users(id) on delete cascade,
  friend_id text not null references users(id) on delete cascade,
  created_at text not null,
  primary key (user_id, friend_id)
);

CREATE TABLE IF NOT EXISTS friend_requests (
  sender_id text not null references users(id) on delete cascade,
  recipient_id text not null references users(id) on delete cascade,
  created_at text not null,
  primary key (sender_id, recipient_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id text primary key,
  conversation_id text references conversations(id) on delete cascade,
  sender_username text not null,
  body text not null,
  reply_to_id text references messages(id) on delete set null,
  edited_at text,
  deleted_at text,
  updated_at text,
  created_at text not null
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_conversation_members_user_id ON conversation_members(user_id);
CREATE INDEX IF NOT EXISTS idx_friends_user_id ON friends(user_id);
CREATE INDEX IF NOT EXISTS idx_friend_requests_recipient_id ON friend_requests(recipient_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created_at ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_updated_at ON messages(conversation_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);
