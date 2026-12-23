CREATE TABLE IF NOT EXISTS users (
  id text primary key,
  username text not null unique,
  password_hash text not null,
  created_at text not null
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at text not null
);

CREATE TABLE IF NOT EXISTS messages (
  id text primary key,
  sender_username text not null,
  body text not null,
  created_at text not null
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);
