interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: { changes?: number };
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

interface R2ObjectBody {
  body: ReadableStream;
  httpMetadata?: {
    contentType?: string;
  };
}

interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(key: string, value: ArrayBuffer | ArrayBufferView | ReadableStream | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

export interface Env {
  DB: D1Database;
  AVATARS?: R2Bucket;
  AVATARS_PUBLIC_URL?: string;
  PASSWORD_PEPPER?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

type UserStatus = 'online' | 'dnd' | 'invisible';

type UserRow = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_key?: string | null;
  status?: string | null;
  bio?: string | null;
  password_hash: string;
  created_at: string;
};

type SessionUserRow = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_key?: string | null;
  status?: string | null;
  bio?: string | null;
  created_at: string;
  expires_at: string;
};

type AuthUser = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  avatar_key: string;
  status: UserStatus;
  bio: string;
  is_superadmin: boolean;
  created_at: string;
};

type ConversationRow = {
  id: string;
  is_group: number;
  name: string;
  created_by: string;
  created_at: string;
};

type MemberRole = 'owner' | 'admin' | 'member';

type ConversationMemberRow = {
  conversation_id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_key?: string | null;
  status?: string | null;
  bio?: string | null;
  role?: string | null;
};

type MessageRow = {
  id: string;
  conversation_id: string | null;
  sender_username: string;
  sender_display_name?: string | null;
  sender_avatar_key?: string | null;
  body: string;
  reply_to_id?: string | null;
  reply_sender_username?: string | null;
  reply_sender_display_name?: string | null;
  reply_body?: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  updated_at?: string | null;
  created_at: string;
};

const SESSION_COOKIE_NAME = 'session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const PBKDF2_ITERATIONS = 100_000;
const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

const textEncoder = new TextEncoder();
let schemaEnsured = false;

const AVATAR_MAX_BYTES = 256 * 1024;
const AVATAR_MIME_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
};

const DEFAULT_SUPERADMINS = ['shadowstardev'];

function isSuperAdmin(username: string): boolean {
  return DEFAULT_SUPERADMINS.includes(username.trim().toLowerCase());
}

function normalizeStatus(value: unknown): UserStatus {
  if (value === 'dnd' || value === 'invisible') return value;
  return 'online';
}

function publicStatus(status: string | null | undefined): 'online' | 'dnd' | 'offline' {
  if (status === 'dnd') return 'dnd';
  if (status === 'invisible') return 'offline';
  return 'online';
}

function buildAvatarUrl(avatarKey: string | null | undefined, env: Env): string | null {
  if (!avatarKey) return null;
  if (env.AVATARS_PUBLIC_URL) {
    return `${env.AVATARS_PUBLIC_URL.replace(/\/+$/, '')}/${avatarKey}`;
  }
  return `/api/avatars/${avatarKey}`;
}

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaEnsured) return;
  const cols = await db
    .prepare(
      `SELECT
         (SELECT count(*) FROM pragma_table_info('messages') WHERE name IN ('reply_to_id', 'edited_at', 'deleted_at', 'updated_at')) +
         (SELECT count(*) FROM pragma_table_info('users') WHERE name IN ('avatar_key', 'status', 'bio')) +
         (SELECT count(*) FROM pragma_table_info('conversation_members') WHERE name = 'role') +
         (SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name IN ('friends', 'friend_requests')) AS count`,
    )
    .first<{ count: number }>();

  if ((cols?.count ?? 0) === 10) {
    schemaEnsured = true;
    return;
  }

  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (id text primary key, username text not null unique, display_name text not null default '', avatar_key text not null default '', status text not null default 'online', bio text not null default '', password_hash text not null, created_at text not null)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS sessions (token_hash text primary key, user_id text not null references users(id) on delete cascade, expires_at text not null)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS conversations (id text primary key, is_group integer not null default 0, name text not null default '', created_by text not null references users(id) on delete cascade, created_at text not null)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS conversation_members (conversation_id text not null references conversations(id) on delete cascade, user_id text not null references users(id) on delete cascade, role text not null default 'member', primary key (conversation_id, user_id))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS friends (user_id text not null references users(id) on delete cascade, friend_id text not null references users(id) on delete cascade, created_at text not null, primary key (user_id, friend_id))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS friend_requests (sender_id text not null references users(id) on delete cascade, recipient_id text not null references users(id) on delete cascade, created_at text not null, primary key (sender_id, recipient_id))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS messages (id text primary key, conversation_id text references conversations(id) on delete cascade, sender_username text not null, body text not null, reply_to_id text references messages(id) on delete set null, edited_at text, deleted_at text, updated_at text, created_at text not null)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_conversation_members_user_id ON conversation_members(user_id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_friends_user_id ON friends(user_id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_friend_requests_recipient_id ON friend_requests(recipient_id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_messages_conversation_created_at ON messages(conversation_id, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at)`),
  ]);

  const alterColumns = [
    `ALTER TABLE users ADD COLUMN display_name text not null default ''`,
    `ALTER TABLE users ADD COLUMN avatar_key text not null default ''`,
    `ALTER TABLE users ADD COLUMN status text not null default 'online'`,
    `ALTER TABLE users ADD COLUMN bio text not null default ''`,
    `ALTER TABLE conversation_members ADD COLUMN role text not null default 'member'`,
    `ALTER TABLE messages ADD COLUMN conversation_id text references conversations(id) on delete cascade`,
    `ALTER TABLE messages ADD COLUMN reply_to_id text references messages(id) on delete set null`,
    `ALTER TABLE messages ADD COLUMN edited_at text`,
    `ALTER TABLE messages ADD COLUMN deleted_at text`,
    `ALTER TABLE messages ADD COLUMN updated_at text`,
  ];
  for (const sql of alterColumns) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }

  await db.batch([
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_messages_conversation_updated_at ON messages(conversation_id, updated_at)`),
    db.prepare(`UPDATE messages SET updated_at = created_at WHERE updated_at IS NULL`),
    db.prepare(
      `UPDATE conversation_members
       SET role = 'owner'
       WHERE role = 'member'
         AND EXISTS (
           SELECT 1 FROM conversations
           WHERE conversations.id = conversation_members.conversation_id
             AND conversations.is_group = 1
             AND conversations.created_by = conversation_members.user_id
         )`,
    ),
  ]);

  schemaEnsured = true;
}

function json(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(body), { status, headers });
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  return toHex(new Uint8Array(digest));
}

async function derivePbkdf2Hash(password: string, pepper: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(`${password}:${pepper}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt as BufferSource,
      iterations,
    },
    keyMaterial,
    256,
  );
  return new Uint8Array(bits);
}

async function hashPassword(password: string, pepper: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2Hash(password, pepper, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`;
}

async function verifyPassword(password: string, pepper: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 100_000) return false;
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (!salt || !expected) return false;
  const derived = await derivePbkdf2Hash(password, pepper, salt, iterations);
  return constantTimeEqual(derived, expected);
}

function isHttpsRequest(request: Request, url: URL): boolean {
  return url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
}

function buildSessionCookie(token: string, request: Request, url: URL, maxAge = SESSION_TTL_SECONDS): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAge}`,
  ];
  if (isHttpsRequest(request, url)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function parseCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      return part.slice(eqIndex + 1).trim();
    }
  }
  return null;
}

async function createSession(env: Env, userId: string): Promise<string> {
  const rawToken = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(tokenHash, userId, expiresAt)
    .run();
  return rawToken;
}

async function getAuthenticatedUser(request: Request, env: Env): Promise<AuthUser | null> {
  const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await env.DB.prepare(
    'SELECT users.id, users.username, users.display_name, users.avatar_key, users.status, users.bio, users.created_at, sessions.expires_at FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ?',
  ).bind(tokenHash).first<SessionUserRow>();

  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  const avatarKey = row.avatar_key || '';
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name || row.username,
    avatar_key: avatarKey,
    avatar_url: buildAvatarUrl(avatarKey, env),
    status: normalizeStatus(row.status),
    bio: row.bio || '',
    is_superadmin: isSuperAdmin(row.username),
    created_at: row.created_at,
  };
}

function normalizeUsername(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/^@+/, '').toLowerCase() : '';
}

async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function loadConversationById(env: Env, conversationId: string) {
  const conv = await env.DB.prepare('SELECT id, is_group, name, created_by, created_at FROM conversations WHERE id = ?')
    .bind(conversationId)
    .first<ConversationRow>();
  if (!conv) return null;
  const { results: members } = await env.DB.prepare(
    'SELECT conversation_members.conversation_id, conversation_members.role, users.id as user_id, users.username, users.display_name, users.avatar_key, users.status, users.bio FROM conversation_members JOIN users ON users.id = conversation_members.user_id WHERE conversation_members.conversation_id = ?',
  ).bind(conversationId).all<ConversationMemberRow>();

  return {
    id: conv.id,
    is_group: Boolean(conv.is_group),
    name: conv.name,
    created_by: conv.created_by,
    created_at: conv.created_at,
    members: members.map(member => ({
      user_id: member.user_id,
      username: member.username,
      display_name: member.display_name || member.username,
      avatar_url: buildAvatarUrl(member.avatar_key, env),
      status: publicStatus(member.status),
      bio: member.bio || '',
      role: (member.role || 'member') as MemberRole,
      is_superadmin: isSuperAdmin(member.username),
    })),
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return json({ ok: true, version: '1.0.0' });
    }

    if (url.pathname.startsWith('/api/')) {
      if (!env.DB) {
        return json({ error: 'Database binding (DB) is not configured.' }, 503);
      }
      await ensureSchema(env.DB);

      if (url.pathname === '/api/auth/register' && request.method === 'POST') {
        const body = await parseJsonBody<{ username?: unknown; password?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const username = normalizeUsername(body.username);
        const password = typeof body.password === 'string' ? body.password : '';

        if (!USERNAME_REGEX.test(username)) {
          return json({ error: 'Username must be 3–20 characters and use only letters, numbers, or underscores.' }, 400);
        }
        if (password.length < 6) {
          return json({ error: 'Password must be at least 6 characters.' }, 400);
        }
        if (password.length > 128) {
          return json({ error: 'Password must be 128 characters or fewer.' }, 400);
        }

        const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
          .bind(username)
          .first<{ id: string }>();
        if (existing) {
          return json({ error: 'That username is already taken.' }, 409);
        }

        const id = crypto.randomUUID();
        const createdAt = new Date().toISOString();
        const passwordHash = await hashPassword(password, env.PASSWORD_PEPPER ?? '');

        try {
          await env.DB.prepare('INSERT INTO users (id, username, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
            .bind(id, username, username, passwordHash, createdAt)
            .run();
        } catch {
          return json({ error: 'That username is already taken.' }, 409);
        }

        const rawToken = await createSession(env, id);
        return json(
          {
            user: {
              id,
              username,
              display_name: username,
              avatar_url: null,
              status: 'online',
              bio: '',
              is_superadmin: isSuperAdmin(username),
              created_at: createdAt,
            },
          },
          201,
          { 'set-cookie': buildSessionCookie(rawToken, request, url) },
        );
      }

      if (url.pathname === '/api/auth/login' && request.method === 'POST') {
        const body = await parseJsonBody<{ username?: unknown; password?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const username = normalizeUsername(body.username);
        const password = typeof body.password === 'string' ? body.password : '';

        if (!username || !password) {
          return json({ error: 'Enter your username and password.' }, 400);
        }

        const user = await env.DB.prepare('SELECT id, username, display_name, avatar_key, status, bio, password_hash, created_at FROM users WHERE username = ?')
          .bind(username)
          .first<UserRow>();

        if (!user || !(await verifyPassword(password, env.PASSWORD_PEPPER ?? '', user.password_hash))) {
          return json({ error: 'Invalid username or password.' }, 401);
        }

        const rawToken = await createSession(env, user.id);
        return json(
          {
            user: {
              id: user.id,
              username: user.username,
              display_name: user.display_name || user.username,
              avatar_url: buildAvatarUrl(user.avatar_key, env),
              status: normalizeStatus(user.status),
              bio: user.bio || '',
              is_superadmin: isSuperAdmin(user.username),
              created_at: user.created_at,
            },
          },
          200,
          { 'set-cookie': buildSessionCookie(rawToken, request, url) },
        );
      }

      if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
        const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
        if (rawToken) {
          const tokenHash = await sha256Hex(rawToken);
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
        }
        return json(
          { ok: true },
          200,
          { 'set-cookie': buildSessionCookie('', request, url, 0) },
        );
      }

      if (url.pathname === '/api/auth/me' && request.method === 'GET') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);
        return json({
          user: {
            id: user.id,
            username: user.username,
            display_name: user.display_name,
            avatar_url: user.avatar_url,
            status: user.status,
            bio: user.bio,
            is_superadmin: user.is_superadmin,
            created_at: user.created_at,
          },
        });
      }

      if (url.pathname === '/api/auth/me/avatar' && request.method === 'PUT') {
        if (!env.AVATARS) {
          return json({ error: 'Avatar storage (AVATARS) is not configured.' }, 503);
        }
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const contentType = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const ext = AVATAR_MIME_EXT[contentType];
        if (!ext) {
          return json({ error: 'Avatar must be a WebP, PNG, JPEG, or GIF image.' }, 400);
        }

        const bytes = await request.arrayBuffer();
        if (bytes.byteLength === 0) {
          return json({ error: 'Avatar file is empty.' }, 400);
        }
        if (bytes.byteLength > AVATAR_MAX_BYTES) {
          return json({ error: 'Avatar image must be 256 KB or smaller.' }, 400);
        }

        const newKey = `avatars/${user.id}/${crypto.randomUUID()}.${ext}`;
        await env.AVATARS.put(newKey, bytes, { httpMetadata: { contentType } });
        await env.DB.prepare('UPDATE users SET avatar_key = ? WHERE id = ?').bind(newKey, user.id).run();

        if (user.avatar_key) {
          try {
            await env.AVATARS.delete(user.avatar_key);
          } catch {
            // Ignore cleanup failure for old avatar
          }
        }

        return json({
          user: {
            id: user.id,
            username: user.username,
            display_name: user.display_name,
            avatar_url: buildAvatarUrl(newKey, env),
            status: user.status,
            bio: user.bio,
            is_superadmin: user.is_superadmin,
            created_at: user.created_at,
          },
        });
      }

      if (url.pathname === '/api/auth/me/avatar' && request.method === 'DELETE') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        await env.DB.prepare(`UPDATE users SET avatar_key = '' WHERE id = ?`).bind(user.id).run();
        if (env.AVATARS && user.avatar_key) {
          try {
            await env.AVATARS.delete(user.avatar_key);
          } catch {
            // Ignore cleanup failure
          }
        }

        return json({
          user: {
            id: user.id,
            username: user.username,
            display_name: user.display_name,
            avatar_url: null,
            status: user.status,
            bio: user.bio,
            is_superadmin: user.is_superadmin,
            created_at: user.created_at,
          },
        });
      }

      if (url.pathname.startsWith('/api/avatars/') && request.method === 'GET') {
        if (!env.AVATARS) {
          return json({ error: 'Avatar storage (AVATARS) is not configured.' }, 503);
        }
        const key = decodeURIComponent(url.pathname.slice('/api/avatars/'.length));
        if (!key.startsWith('avatars/') || key.includes('..')) {
          return json({ error: 'Not found.' }, 404);
        }
        const object = await env.AVATARS.get(key);
        if (!object) {
          return json({ error: 'Avatar not found.' }, 404);
        }
        const headers = new Headers();
        headers.set('content-type', object.httpMetadata?.contentType || 'image/webp');
        headers.set('cache-control', 'public, max-age=31536000, immutable');
        return new Response(object.body, { status: 200, headers });
      }

      if (url.pathname === '/api/auth/me' && request.method === 'PATCH') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const body = await parseJsonBody<{ username?: unknown; display_name?: unknown; password?: unknown; status?: unknown; bio?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const nextUsername = normalizeUsername(body.username ?? user.username);
        const nextDisplayName = typeof body.display_name === 'string' ? body.display_name.trim() : user.display_name;
        const nextPassword = typeof body.password === 'string' ? body.password : '';
        const nextStatus = body.status !== undefined ? normalizeStatus(body.status) : user.status;
        const nextBio = typeof body.bio === 'string' ? body.bio.trim() : user.bio;

        if (!USERNAME_REGEX.test(nextUsername)) {
          return json({ error: 'Username must be 3–20 characters and use only letters, numbers, or underscores.' }, 400);
        }
        if (!nextDisplayName || nextDisplayName.length > 32) {
          return json({ error: 'Display name must be 1–32 characters.' }, 400);
        }
        if (nextBio.length > 190) {
          return json({ error: 'Bio must be 190 characters or fewer.' }, 400);
        }
        if (nextPassword && (nextPassword.length < 6 || nextPassword.length > 128)) {
          return json({ error: 'Password must be 6–128 characters.' }, 400);
        }

        if (nextUsername !== user.username) {
          const taken = await env.DB.prepare('SELECT id FROM users WHERE username = ? AND id != ?')
            .bind(nextUsername, user.id)
            .first<{ id: string }>();
          if (taken) {
            return json({ error: 'That username is already taken.' }, 409);
          }
        }

        if (nextPassword) {
          const passwordHash = await hashPassword(nextPassword, env.PASSWORD_PEPPER ?? '');
          await env.DB.prepare('UPDATE users SET username = ?, display_name = ?, status = ?, bio = ?, password_hash = ? WHERE id = ?')
            .bind(nextUsername, nextDisplayName, nextStatus, nextBio, passwordHash, user.id)
            .run();
        } else {
          await env.DB.prepare('UPDATE users SET username = ?, display_name = ?, status = ?, bio = ? WHERE id = ?')
            .bind(nextUsername, nextDisplayName, nextStatus, nextBio, user.id)
            .run();
        }

        if (nextUsername !== user.username) {
          await env.DB.prepare('UPDATE messages SET sender_username = ? WHERE sender_username = ?')
            .bind(nextUsername, user.username)
            .run();
        }

        return json({
          user: {
            id: user.id,
            username: nextUsername,
            display_name: nextDisplayName,
            avatar_url: user.avatar_url,
            status: nextStatus,
            bio: nextBio,
            is_superadmin: user.is_superadmin,
            created_at: user.created_at,
          },
        });
      }

      const userProfileMatch = url.pathname.match(/^\/api\/users\/([^/]+)$/);
      if (userProfileMatch && request.method === 'GET') {
        const viewer = await getAuthenticatedUser(request, env);
        if (!viewer) return json({ error: 'Unauthorized.' }, 401);

        const targetUsername = normalizeUsername(decodeURIComponent(userProfileMatch[1]));
        if (!USERNAME_REGEX.test(targetUsername)) {
          return json({ error: 'User not found.' }, 404);
        }

        const target = await env.DB.prepare(
          'SELECT id, username, display_name, avatar_key, status, bio, created_at FROM users WHERE username = ?',
        ).bind(targetUsername).first<UserRow>();
        if (!target) {
          return json({ error: 'User not found.' }, 404);
        }

        return json({
          profile: {
            user_id: target.id,
            username: target.username,
            display_name: target.display_name || target.username,
            avatar_url: buildAvatarUrl(target.avatar_key, env),
            status: publicStatus(target.status),
            bio: target.bio || '',
            is_superadmin: isSuperAdmin(target.username),
          },
        });
      }

      if (url.pathname === '/api/conversations' && request.method === 'GET') {
        const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
        if (!rawToken) return json({ error: 'Unauthorized.' }, 401);
        const tokenHash = await sha256Hex(rawToken);
        const nowIso = new Date().toISOString();
        const superPlaceholders = DEFAULT_SUPERADMINS.map(() => '?').join(', ');

        const [authRes, convRes, memberRes] = await env.DB.batch([
          env.DB.prepare(
            'SELECT users.username, sessions.expires_at FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ?',
          ).bind(tokenHash),
          env.DB.prepare(
            `SELECT DISTINCT conversations.id, conversations.is_group, conversations.name, conversations.created_by, conversations.created_at
             FROM conversations
             LEFT JOIN conversation_members ON conversation_members.conversation_id = conversations.id
             JOIN sessions ON sessions.token_hash = ? AND sessions.expires_at > ?
             JOIN users actor_u ON actor_u.id = sessions.user_id
             WHERE conversation_members.user_id = sessions.user_id
                OR (conversations.is_group = 1 AND LOWER(actor_u.username) IN (${superPlaceholders}))
             ORDER BY conversations.created_at DESC`,
          ).bind(tokenHash, nowIso, ...DEFAULT_SUPERADMINS),
          env.DB.prepare(
            `SELECT DISTINCT cm.conversation_id, cm.role, users.id as user_id, users.username, users.display_name, users.avatar_key, users.status, users.bio
             FROM conversation_members cm
             JOIN conversations c ON c.id = cm.conversation_id
             JOIN users ON users.id = cm.user_id
             JOIN sessions ON sessions.token_hash = ? AND sessions.expires_at > ?
             JOIN users actor_u ON actor_u.id = sessions.user_id
             WHERE EXISTS (
               SELECT 1 FROM conversation_members self_cm
               WHERE self_cm.conversation_id = cm.conversation_id AND self_cm.user_id = sessions.user_id
             ) OR (c.is_group = 1 AND LOWER(actor_u.username) IN (${superPlaceholders}))`,
          ).bind(tokenHash, nowIso, ...DEFAULT_SUPERADMINS),
        ]);

        const sessionRow = authRes.results[0] as { username: string; expires_at: string } | undefined;
        if (!sessionRow) return json({ error: 'Unauthorized.' }, 401);
        if (Date.parse(sessionRow.expires_at) <= Date.now()) {
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
          return json({ error: 'Unauthorized.' }, 401);
        }

        const convRows = convRes.results as unknown as ConversationRow[];
        if (!convRows.length) return json({ conversations: [] });

        const memberRows = memberRes.results as unknown as ConversationMemberRow[];
        const membersByConv = new Map<string, { user_id: string; username: string; display_name: string; avatar_url: string | null; status: 'online' | 'dnd' | 'offline'; bio: string; role: MemberRole; is_superadmin: boolean }[]>();
        for (const m of memberRows) {
          const list = membersByConv.get(m.conversation_id) ?? [];
          list.push({
            user_id: m.user_id,
            username: m.username,
            display_name: m.display_name || m.username,
            avatar_url: buildAvatarUrl(m.avatar_key, env),
            status: publicStatus(m.status),
            bio: m.bio || '',
            role: (m.role || 'member') as MemberRole,
            is_superadmin: isSuperAdmin(m.username),
          });
          membersByConv.set(m.conversation_id, list);
        }

        return json({
          conversations: convRows.map(c => ({
            id: c.id,
            is_group: Boolean(c.is_group),
            name: c.name,
            created_by: c.created_by,
            created_at: c.created_at,
            members: membersByConv.get(c.id) ?? [],
          })),
        });
      }

      if (url.pathname === '/api/conversations/dm' && request.method === 'POST') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const body = await parseJsonBody<{ username?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const targetUsername = normalizeUsername(body.username);
        if (!USERNAME_REGEX.test(targetUsername)) {
          return json({ error: 'Enter a valid username (3–20 characters).' }, 400);
        }
        if (targetUsername === user.username) {
          return json({ error: "You can't start a DM with yourself." }, 400);
        }

        const target = await env.DB.prepare('SELECT id, username, display_name FROM users WHERE username = ?')
          .bind(targetUsername)
          .first<{ id: string; username: string; display_name: string | null }>();
        if (!target) {
          return json({ error: 'No user found with that username.' }, 404);
        }

        const existing = await env.DB.prepare(
          `SELECT conversations.id FROM conversations
           JOIN conversation_members m1 ON m1.conversation_id = conversations.id AND m1.user_id = ?
           JOIN conversation_members m2 ON m2.conversation_id = conversations.id AND m2.user_id = ?
           WHERE conversations.is_group = 0
           LIMIT 1`,
        ).bind(user.id, target.id).first<{ id: string }>();

        if (existing) {
          const conversation = await loadConversationById(env, existing.id);
          return json({ conversation });
        }

        const convId = crypto.randomUUID();
        const createdAt = new Date().toISOString();
        await env.DB.prepare('INSERT INTO conversations (id, is_group, name, created_by, created_at) VALUES (?, 0, ?, ?, ?)')
          .bind(convId, '', user.id, createdAt)
          .run();
        await env.DB.prepare('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)')
          .bind(convId, user.id)
          .run();
        await env.DB.prepare('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)')
          .bind(convId, target.id)
          .run();

        const conversation = await loadConversationById(env, convId);
        return json({ conversation }, 201);
      }

      if (url.pathname === '/api/conversations/group' && request.method === 'POST') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const body = await parseJsonBody<{ name?: unknown; members?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name || name.length > 64) {
          return json({ error: 'Group name must be 1–64 characters.' }, 400);
        }

        const rawMembers = Array.isArray(body.members) ? body.members : [];
        const invitedUsernames = [...new Set(rawMembers.map(normalizeUsername).filter(u => u && u !== user.username))];
        const memberIds = [user.id];

        for (const invited of invitedUsernames) {
          if (!USERNAME_REGEX.test(invited)) {
            return json({ error: `Invalid username: @${invited}` }, 400);
          }
          const found = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
            .bind(invited)
            .first<{ id: string }>();
          if (!found) {
            return json({ error: `No user found with username @${invited}.` }, 404);
          }
          if (!memberIds.includes(found.id)) {
            memberIds.push(found.id);
          }
        }

        const convId = crypto.randomUUID();
        const createdAt = new Date().toISOString();
        await env.DB.prepare('INSERT INTO conversations (id, is_group, name, created_by, created_at) VALUES (?, 1, ?, ?, ?)')
          .bind(convId, name, user.id, createdAt)
          .run();

        for (const memberId of memberIds) {
          const role: MemberRole = memberId === user.id ? 'owner' : 'member';
          await env.DB.prepare('INSERT INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, ?)')
            .bind(convId, memberId, role)
            .run();
        }

        const conversation = await loadConversationById(env, convId);
        return json({ conversation }, 201);
      }

      const leaveMatch = url.pathname.match(/^\/api\/conversations\/([^/]+)\/leave$/);
      if (leaveMatch && request.method === 'POST') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const conversationId = decodeURIComponent(leaveMatch[1]);
        const conv = await env.DB.prepare('SELECT id, is_group FROM conversations WHERE id = ?')
          .bind(conversationId)
          .first<{ id: string; is_group: number }>();
        if (!conv || (!conv.is_group && !user.is_superadmin)) {
          return json({ error: 'Group conversation not found.' }, 404);
        }

        const selfMembership = await env.DB.prepare(
          'SELECT role FROM conversation_members WHERE conversation_id = ? AND user_id = ?',
        ).bind(conversationId, user.id).first<{ role: string }>();

        await env.DB.prepare('DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?')
          .bind(conversationId, user.id)
          .run();

        const nextCandidate = await env.DB.prepare(
          `SELECT user_id FROM conversation_members
           WHERE conversation_id = ?
           ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END ASC
           LIMIT 1`,
        ).bind(conversationId).first<{ user_id: string }>();

        if (!nextCandidate) {
          await env.DB.prepare('DELETE FROM conversations WHERE id = ?').bind(conversationId).run();
        } else if (conv.is_group && selfMembership?.role === 'owner') {
          await env.DB.prepare(`UPDATE conversation_members SET role = 'owner' WHERE conversation_id = ? AND user_id = ?`)
            .bind(conversationId, nextCandidate.user_id)
            .run();
        }

        return json({ ok: true });
      }

      const convMatch = url.pathname.match(/^\/api\/conversations\/([^/]+)$/);
      if (convMatch && request.method === 'PATCH') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const conversationId = decodeURIComponent(convMatch[1]);
        const body = await parseJsonBody<{ name?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name || name.length > 64) {
          return json({ error: 'Group name must be 1–64 characters.' }, 400);
        }

        const conv = await env.DB.prepare(
          `SELECT conversations.id, conversations.is_group, conversation_members.role
           FROM conversations
           LEFT JOIN conversation_members ON conversation_members.conversation_id = conversations.id AND conversation_members.user_id = ?
           WHERE conversations.id = ?`,
        ).bind(user.id, conversationId).first<{ id: string; is_group: number; role: string | null }>();

        if (!conv || !conv.is_group) {
          return json({ error: 'Group conversation not found.' }, 404);
        }
        if (!user.is_superadmin && conv.role !== 'owner' && conv.role !== 'admin') {
          return json({ error: 'Only group owners and admins can rename this group.' }, 403);
        }

        await env.DB.prepare('UPDATE conversations SET name = ? WHERE id = ?').bind(name, conversationId).run();
        const conversation = await loadConversationById(env, conversationId);
        return json({ conversation });
      }

      const convMembersMatch = url.pathname.match(/^\/api\/conversations\/([^/]+)\/members$/);
      if (convMembersMatch && request.method === 'POST') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const conversationId = decodeURIComponent(convMembersMatch[1]);
        const body = await parseJsonBody<{ username?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const targetUsername = normalizeUsername(body.username);
        if (!USERNAME_REGEX.test(targetUsername)) {
          return json({ error: 'Enter a valid username (3–20 characters).' }, 400);
        }

        const conv = await env.DB.prepare(
          `SELECT conversations.id, conversations.is_group, conversation_members.role
           FROM conversations
           LEFT JOIN conversation_members ON conversation_members.conversation_id = conversations.id AND conversation_members.user_id = ?
           WHERE conversations.id = ?`,
        ).bind(user.id, conversationId).first<{ id: string; is_group: number; role: string | null }>();

        if (!conv || !conv.is_group) {
          return json({ error: 'Group conversation not found.' }, 404);
        }
        if (!user.is_superadmin && conv.role !== 'owner' && conv.role !== 'admin') {
          return json({ error: 'Only group owners and admins can add members.' }, 403);
        }

        const targetUser = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
          .bind(targetUsername)
          .first<{ id: string }>();
        if (!targetUser) {
          return json({ error: `No user found with username @${targetUsername}.` }, 404);
        }

        const existingMember = await env.DB.prepare(
          'SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?',
        ).bind(conversationId, targetUser.id).first();
        if (existingMember) {
          return json({ error: `@${targetUsername} is already in this group.` }, 409);
        }

        await env.DB.prepare(`INSERT INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, 'member')`)
          .bind(conversationId, targetUser.id)
          .run();

        const conversation = await loadConversationById(env, conversationId);
        return json({ conversation }, 201);
      }

      const convMemberRoleMatch = url.pathname.match(/^\/api\/conversations\/([^/]+)\/members\/([^/]+)$/);
      if (convMemberRoleMatch && request.method === 'PATCH') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const conversationId = decodeURIComponent(convMemberRoleMatch[1]);
        const targetUserId = decodeURIComponent(convMemberRoleMatch[2]);
        const body = await parseJsonBody<{ role?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const nextRole =
          body.role === 'admin' || body.role === 'member' || (user.is_superadmin && body.role === 'owner')
            ? body.role
            : null;
        if (!nextRole) {
          return json({ error: user.is_superadmin ? 'Role must be owner, admin, or member.' : 'Role must be admin or member.' }, 400);
        }

        const selfMembership = await env.DB.prepare(
          `SELECT conversations.is_group, conversation_members.role
           FROM conversations
           LEFT JOIN conversation_members ON conversation_members.conversation_id = conversations.id AND conversation_members.user_id = ?
           WHERE conversations.id = ?`,
        ).bind(user.id, conversationId).first<{ is_group: number; role: string | null }>();

        if (!selfMembership || !selfMembership.is_group) {
          return json({ error: 'Group conversation not found.' }, 404);
        }
        if (!user.is_superadmin && selfMembership.role !== 'owner') {
          return json({ error: 'Only the group owner can change member roles.' }, 403);
        }
        if (!user.is_superadmin && targetUserId === user.id) {
          return json({ error: 'You cannot change your own owner role.' }, 400);
        }

        const targetMembership = await env.DB.prepare(
          'SELECT role FROM conversation_members WHERE conversation_id = ? AND user_id = ?',
        ).bind(conversationId, targetUserId).first<{ role: string }>();
        if (!targetMembership) {
          return json({ error: 'Member not found.' }, 404);
        }
        if (!user.is_superadmin && targetMembership.role === 'owner') {
          return json({ error: 'Cannot change another owner role.' }, 403);
        }

        await env.DB.prepare('UPDATE conversation_members SET role = ? WHERE conversation_id = ? AND user_id = ?')
          .bind(nextRole, conversationId, targetUserId)
          .run();

        const conversation = await loadConversationById(env, conversationId);
        return json({ conversation });
      }

      if (convMemberRoleMatch && request.method === 'DELETE') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const conversationId = decodeURIComponent(convMemberRoleMatch[1]);
        const targetUserId = decodeURIComponent(convMemberRoleMatch[2]);

        const selfMembership = await env.DB.prepare(
          `SELECT conversations.is_group, conversation_members.role
           FROM conversations
           LEFT JOIN conversation_members ON conversation_members.conversation_id = conversations.id AND conversation_members.user_id = ?
           WHERE conversations.id = ?`,
        ).bind(user.id, conversationId).first<{ is_group: number; role: string | null }>();

        if (!selfMembership || !selfMembership.is_group) {
          return json({ error: 'Group conversation not found.' }, 404);
        }
        if (!user.is_superadmin && selfMembership.role !== 'owner' && selfMembership.role !== 'admin') {
          return json({ error: 'Only group owners and admins can remove members.' }, 403);
        }
        if (targetUserId === user.id) {
          return json({ error: 'Use Leave group to leave the conversation.' }, 400);
        }

        const targetMembership = await env.DB.prepare(
          'SELECT role FROM conversation_members WHERE conversation_id = ? AND user_id = ?',
        ).bind(conversationId, targetUserId).first<{ role: string }>();
        if (!targetMembership) {
          return json({ error: 'Member not found.' }, 404);
        }
        if (
          !user.is_superadmin &&
          (targetMembership.role === 'owner' || (selfMembership.role === 'admin' && targetMembership.role === 'admin'))
        ) {
          return json({ error: 'You do not have permission to remove this member.' }, 403);
        }

        await env.DB.prepare('DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?')
          .bind(conversationId, targetUserId)
          .run();

        const conversation = await loadConversationById(env, conversationId);
        return json({ conversation });
      }

      if (url.pathname === '/api/friends' && request.method === 'GET') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        type FriendQueryRow = {
          user_id: string;
          username: string;
          display_name: string | null;
          avatar_key: string | null;
          status: string | null;
          bio: string | null;
          created_at: string;
        };

        const [friendsRes, incomingRes, sentRes] = await env.DB.batch([
          env.DB.prepare(
            `SELECT users.id as user_id, users.username, users.display_name, users.avatar_key, users.status, users.bio, friends.created_at
             FROM friends
             JOIN users ON users.id = friends.friend_id
             WHERE friends.user_id = ?
             ORDER BY COALESCE(NULLIF(users.display_name, ''), users.username) COLLATE NOCASE ASC`,
          ).bind(user.id),
          env.DB.prepare(
            `SELECT users.id as user_id, users.username, users.display_name, users.avatar_key, users.status, users.bio, friend_requests.created_at
             FROM friend_requests
             JOIN users ON users.id = friend_requests.sender_id
             WHERE friend_requests.recipient_id = ?
             ORDER BY friend_requests.created_at DESC`,
          ).bind(user.id),
          env.DB.prepare(
            `SELECT users.id as user_id, users.username, users.display_name, users.avatar_key, users.status, users.bio, friend_requests.created_at
             FROM friend_requests
             JOIN users ON users.id = friend_requests.recipient_id
             WHERE friend_requests.sender_id = ?
             ORDER BY friend_requests.created_at DESC`,
          ).bind(user.id),
        ]);

        const mapRow = (row: FriendQueryRow) => ({
          user_id: row.user_id,
          username: row.username,
          display_name: row.display_name || row.username,
          avatar_url: buildAvatarUrl(row.avatar_key, env),
          status: publicStatus(row.status),
          bio: row.bio || '',
          created_at: row.created_at,
        });

        return json({
          friends: (friendsRes.results as unknown as FriendQueryRow[]).map(mapRow),
          incoming_requests: (incomingRes.results as unknown as FriendQueryRow[]).map(mapRow),
          sent_requests: (sentRes.results as unknown as FriendQueryRow[]).map(mapRow),
        });
      }

      if (url.pathname === '/api/friends/requests' && request.method === 'POST') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const body = await parseJsonBody<{ username?: unknown }>(request);
        if (!body) return json({ error: 'Invalid JSON request body.' }, 400);

        const targetUsername = normalizeUsername(body.username);
        if (!USERNAME_REGEX.test(targetUsername)) {
          return json({ error: 'Enter a valid username (3–20 characters).' }, 400);
        }
        if (targetUsername === user.username) {
          return json({ error: "You can't send a friend request to yourself." }, 400);
        }

        const target = await env.DB.prepare('SELECT id, username, display_name, avatar_key, status FROM users WHERE username = ?')
          .bind(targetUsername)
          .first<{ id: string; username: string; display_name: string | null; avatar_key: string | null; status: string | null }>();
        if (!target) {
          return json({ error: `No user found with username @${targetUsername}.` }, 404);
        }

        const [alreadyFriends, outgoingExists, incomingExists] = await env.DB.batch([
          env.DB.prepare('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?').bind(user.id, target.id),
          env.DB.prepare('SELECT 1 FROM friend_requests WHERE sender_id = ? AND recipient_id = ?').bind(user.id, target.id),
          env.DB.prepare('SELECT 1 FROM friend_requests WHERE sender_id = ? AND recipient_id = ?').bind(target.id, user.id),
        ]);

        if (alreadyFriends.results.length > 0) {
          return json({ error: `You are already friends with @${target.username}.` }, 409);
        }
        if (outgoingExists.results.length > 0) {
          return json({ error: `Friend request already sent to @${target.username}.` }, 409);
        }

        const nowIso = new Date().toISOString();
        const entry = {
          user_id: target.id,
          username: target.username,
          display_name: target.display_name || target.username,
          avatar_url: buildAvatarUrl(target.avatar_key, env),
          status: publicStatus(target.status),
          created_at: nowIso,
        };

        if (incomingExists.results.length > 0) {
          await env.DB.batch([
            env.DB.prepare('DELETE FROM friend_requests WHERE sender_id = ? AND recipient_id = ?').bind(target.id, user.id),
            env.DB.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(user.id, target.id, nowIso),
            env.DB.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(target.id, user.id, nowIso),
          ]);
          return json({ accepted: true, friend: entry }, 201);
        }

        await env.DB.prepare('INSERT INTO friend_requests (sender_id, recipient_id, created_at) VALUES (?, ?, ?)')
          .bind(user.id, target.id, nowIso)
          .run();

        return json({ accepted: false, request: entry }, 201);
      }

      const acceptRequestMatch = url.pathname.match(/^\/api\/friends\/requests\/([^/]+)\/accept$/);
      if (acceptRequestMatch && request.method === 'POST') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const senderId = decodeURIComponent(acceptRequestMatch[1]);
        const reqRow = await env.DB.prepare(
          `SELECT users.id as user_id, users.username, users.display_name, users.avatar_key, users.status
           FROM friend_requests
           JOIN users ON users.id = friend_requests.sender_id
           WHERE friend_requests.sender_id = ? AND friend_requests.recipient_id = ?`,
        ).bind(senderId, user.id).first<{ user_id: string; username: string; display_name: string | null; avatar_key: string | null; status: string | null }>();

        if (!reqRow) {
          return json({ error: 'Friend request not found.' }, 404);
        }

        const nowIso = new Date().toISOString();
        await env.DB.batch([
          env.DB.prepare('DELETE FROM friend_requests WHERE sender_id = ? AND recipient_id = ?').bind(senderId, user.id),
          env.DB.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(user.id, senderId, nowIso),
          env.DB.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(senderId, user.id, nowIso),
        ]);

        return json({
          friend: {
            user_id: reqRow.user_id,
            username: reqRow.username,
            display_name: reqRow.display_name || reqRow.username,
            avatar_url: buildAvatarUrl(reqRow.avatar_key, env),
            status: publicStatus(reqRow.status),
            created_at: nowIso,
          },
        });
      }

      const requestMatch = url.pathname.match(/^\/api\/friends\/requests\/([^/]+)$/);
      if (requestMatch && request.method === 'DELETE') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const otherId = decodeURIComponent(requestMatch[1]);
        await env.DB.prepare(
          'DELETE FROM friend_requests WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)',
        ).bind(user.id, otherId, otherId, user.id).run();

        return json({ ok: true });
      }

      if (url.pathname === '/api/admin/overview' && request.method === 'GET') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);
        if (!user.is_superadmin) return json({ error: 'Forbidden.' }, 403);

        const [usersRes, convsRes] = await env.DB.batch([
          env.DB.prepare(
            `SELECT id, username, display_name, avatar_key, status, created_at
             FROM users
             ORDER BY created_at DESC`,
          ),
          env.DB.prepare(
            `SELECT c.id, c.is_group, c.name, c.created_at,
                    (SELECT count(*) FROM conversation_members cm WHERE cm.conversation_id = c.id) as member_count,
                    EXISTS(SELECT 1 FROM conversation_members cm WHERE cm.conversation_id = c.id AND cm.user_id = ?) as is_member
             FROM conversations c
             ORDER BY c.created_at DESC`,
          ).bind(user.id),
        ]);

        return json({
          users: (usersRes.results as unknown as UserRow[]).map(u => ({
            id: u.id,
            username: u.username,
            display_name: u.display_name || u.username,
            avatar_url: buildAvatarUrl(u.avatar_key, env),
            status: normalizeStatus(u.status),
            is_superadmin: isSuperAdmin(u.username),
            created_at: u.created_at,
          })),
          conversations: (convsRes.results as unknown as Array<ConversationRow & { member_count: number; is_member: number }>).map(c => ({
            id: c.id,
            is_group: Boolean(c.is_group),
            name: c.name,
            member_count: Number(c.member_count || 0),
            is_member: Boolean(c.is_member),
            created_at: c.created_at,
          })),
        });
      }

      const adminJoinMatch = url.pathname.match(/^\/api\/admin\/conversations\/([^/]+)\/join$/);
      if (adminJoinMatch && request.method === 'POST') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);
        if (!user.is_superadmin) return json({ error: 'Forbidden.' }, 403);

        const conversationId = decodeURIComponent(adminJoinMatch[1]);
        const conv = await env.DB.prepare('SELECT id, is_group FROM conversations WHERE id = ?')
          .bind(conversationId)
          .first<{ id: string; is_group: number }>();
        if (!conv) return json({ error: 'Conversation not found.' }, 404);

        await env.DB.prepare(
          `INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, role)
           VALUES (?, ?, 'member')`,
        ).bind(conversationId, user.id).run();

        const conversation = await loadConversationById(env, conversationId);
        return json({ conversation });
      }

      const adminConvMatch = url.pathname.match(/^\/api\/admin\/conversations\/([^/]+)$/);
      if (adminConvMatch && request.method === 'DELETE') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);
        if (!user.is_superadmin) return json({ error: 'Forbidden.' }, 403);

        const conversationId = decodeURIComponent(adminConvMatch[1]);
        await env.DB.prepare('DELETE FROM conversations WHERE id = ?').bind(conversationId).run();
        return json({ ok: true });
      }

      const adminUserMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
      if (adminUserMatch && request.method === 'DELETE') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);
        if (!user.is_superadmin) return json({ error: 'Forbidden.' }, 403);

        const targetUserId = decodeURIComponent(adminUserMatch[1]);
        if (targetUserId === user.id) {
          return json({ error: 'You cannot delete your own developer account.' }, 400);
        }

        const target = await env.DB.prepare('SELECT avatar_key FROM users WHERE id = ?')
          .bind(targetUserId)
          .first<{ avatar_key: string | null }>();
        if (!target) return json({ error: 'User not found.' }, 404);

        await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(targetUserId).run();
        if (env.AVATARS && target.avatar_key) {
          try {
            await env.AVATARS.delete(target.avatar_key);
          } catch {
            // Ignore R2 cleanup failure
          }
        }
        return json({ ok: true });
      }

      const friendMatch = url.pathname.match(/^\/api\/friends\/([^/]+)$/);
      if (friendMatch && request.method === 'DELETE') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const friendId = decodeURIComponent(friendMatch[1]);
        await env.DB.prepare('DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)')
          .bind(user.id, friendId, friendId, user.id)
          .run();

        return json({ ok: true });
      }

      if (url.pathname === '/api/messages' && request.method === 'GET') {
        const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
        if (!rawToken) return json({ error: 'Unauthorized.' }, 401);

        const conversationId = url.searchParams.get('conversationId')?.trim() || '';
        if (!conversationId) {
          return json({ error: 'conversationId is required.' }, 400);
        }

        const after = url.searchParams.get('after')?.trim() || '';
        const afterId = url.searchParams.get('afterId')?.trim() || '';
        const tokenHash = await sha256Hex(rawToken);
        const nowIso = new Date().toISOString();

        const superPlaceholders = DEFAULT_SUPERADMINS.map(() => '?').join(', ');
        const membershipSubquery =
          `(EXISTS (SELECT 1 FROM conversation_members JOIN sessions ON sessions.user_id = conversation_members.user_id WHERE conversation_members.conversation_id = ? AND sessions.token_hash = ? AND sessions.expires_at > ?) OR EXISTS (SELECT 1 FROM conversations c JOIN sessions s ON s.token_hash = ? AND s.expires_at > ? JOIN users actor_u ON actor_u.id = s.user_id WHERE c.id = ? AND (c.is_group = 1 OR 1=1) AND LOWER(actor_u.username) IN (${superPlaceholders})))`;

        const selectFields = `SELECT messages.id, messages.conversation_id, messages.sender_username, users.display_name as sender_display_name, users.avatar_key as sender_avatar_key, messages.body,
           messages.reply_to_id, reply_msg.sender_username as reply_sender_username, reply_user.display_name as reply_sender_display_name, reply_msg.body as reply_body,
           messages.edited_at, messages.deleted_at, COALESCE(messages.updated_at, messages.created_at) as updated_at, messages.created_at
           FROM messages
           LEFT JOIN users ON users.username = messages.sender_username
           LEFT JOIN messages reply_msg ON reply_msg.id = messages.reply_to_id AND reply_msg.deleted_at IS NULL
           LEFT JOIN users reply_user ON reply_user.username = reply_msg.sender_username`;

        const messagesStmt = after
          ? afterId
            ? env.DB.prepare(
                `${selectFields}
                 WHERE messages.conversation_id = ?
                   AND (COALESCE(messages.updated_at, messages.created_at) > ? OR (COALESCE(messages.updated_at, messages.created_at) = ? AND messages.id > ?))
                   AND ${membershipSubquery}
                 ORDER BY COALESCE(messages.updated_at, messages.created_at) ASC, messages.id ASC
                 LIMIT 200`,
              ).bind(conversationId, after, after, afterId, conversationId, tokenHash, nowIso, tokenHash, nowIso, conversationId, ...DEFAULT_SUPERADMINS)
            : env.DB.prepare(
                `${selectFields}
                 WHERE messages.conversation_id = ?
                   AND COALESCE(messages.updated_at, messages.created_at) > ?
                   AND ${membershipSubquery}
                 ORDER BY COALESCE(messages.updated_at, messages.created_at) ASC, messages.id ASC
                 LIMIT 200`,
              ).bind(conversationId, after, conversationId, tokenHash, nowIso, tokenHash, nowIso, conversationId, ...DEFAULT_SUPERADMINS)
          : env.DB.prepare(
              `${selectFields}
               WHERE messages.conversation_id = ?
                 AND messages.deleted_at IS NULL
                 AND ${membershipSubquery}
               ORDER BY messages.created_at DESC, messages.id DESC
               LIMIT 200`,
            ).bind(conversationId, conversationId, tokenHash, nowIso, tokenHash, nowIso, conversationId, ...DEFAULT_SUPERADMINS);

        const [authRes, membershipRes, messagesRes] = await env.DB.batch([
          env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash = ?').bind(tokenHash),
          env.DB.prepare(
            `SELECT 1 as ok FROM conversation_members JOIN sessions ON sessions.user_id = conversation_members.user_id WHERE conversation_members.conversation_id = ? AND sessions.token_hash = ? AND sessions.expires_at > ?
             UNION ALL
             SELECT 1 as ok FROM conversations c JOIN sessions s ON s.token_hash = ? AND s.expires_at > ? JOIN users u ON u.id = s.user_id WHERE c.id = ? AND LOWER(u.username) IN (${superPlaceholders})
             LIMIT 1`,
          ).bind(conversationId, tokenHash, nowIso, tokenHash, nowIso, conversationId, ...DEFAULT_SUPERADMINS),
          messagesStmt,
        ]);

        const sessionRow = authRes.results[0] as { expires_at: string } | undefined;
        if (!sessionRow) return json({ error: 'Unauthorized.' }, 401);
        if (Date.parse(sessionRow.expires_at) <= Date.now()) {
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
          return json({ error: 'Unauthorized.' }, 401);
        }

        if (!membershipRes.results.length) {
          return json({ error: 'Conversation not found.' }, 404);
        }

        const rawMessages = messagesRes.results as unknown as MessageRow[];
        const orderedMessages = after ? rawMessages : [...rawMessages].reverse();

        return json({
          messages: orderedMessages.map(m => ({
            id: m.id,
            conversation_id: m.conversation_id,
            sender_username: m.sender_username,
            sender_display_name: m.sender_display_name || m.sender_username,
            sender_avatar_url: buildAvatarUrl(m.sender_avatar_key, env),
            body: m.body,
            reply_to: m.reply_to_id
              ? m.reply_body !== null && m.reply_body !== undefined
                ? {
                    id: m.reply_to_id,
                    sender_username: m.reply_sender_username || '',
                    sender_display_name: m.reply_sender_display_name || m.reply_sender_username || '',
                    body: m.reply_body,
                  }
                : {
                    id: m.reply_to_id,
                    sender_username: '',
                    sender_display_name: '',
                    body: '',
                    deleted: true,
                  }
              : null,
            edited_at: m.edited_at ?? null,
            deleted_at: m.deleted_at ?? null,
            updated_at: m.updated_at ?? m.created_at,
            created_at: m.created_at,
          })),
        });
      }

      if (url.pathname === '/api/messages' && request.method === 'POST') {
        const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
        if (!rawToken) return json({ error: 'Unauthorized.' }, 401);

        const payload = await parseJsonBody<{ conversationId?: unknown; body?: unknown; replyToId?: unknown }>(request);
        if (!payload) return json({ error: 'Invalid JSON request body.' }, 400);

        const conversationId = typeof payload.conversationId === 'string' ? payload.conversationId.trim() : '';
        const body = typeof payload.body === 'string' ? payload.body.trim() : '';
        const replyToId = typeof payload.replyToId === 'string' ? payload.replyToId.trim() : '';

        if (!conversationId) return json({ error: 'conversationId is required.' }, 400);
        if (!body) return json({ error: 'Message cannot be empty.' }, 400);
        if (body.length > 2000) return json({ error: 'Message must be 2,000 characters or fewer.' }, 400);

        const tokenHash = await sha256Hex(rawToken);
        const nowIso = new Date().toISOString();
        const messageId = crypto.randomUUID();

        const superPlaceholders = DEFAULT_SUPERADMINS.map(() => '?').join(', ');

        const batchStatements = [
          env.DB.prepare(
            'SELECT users.username, users.display_name, users.avatar_key, sessions.expires_at FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ?',
          ).bind(tokenHash),
          env.DB.prepare(
            `INSERT INTO messages (id, conversation_id, sender_username, body, reply_to_id, updated_at, created_at)
             SELECT ?, ?, users.username, ?, ?, ?, ?
             FROM sessions
             JOIN users ON users.id = sessions.user_id
             WHERE sessions.token_hash = ? AND sessions.expires_at > ?
               AND (
                 EXISTS (SELECT 1 FROM conversation_members cm WHERE cm.conversation_id = ? AND cm.user_id = users.id)
                 OR (EXISTS (SELECT 1 FROM conversations c WHERE c.id = ?) AND LOWER(users.username) IN (${superPlaceholders}))
               )
               AND (? = '' OR EXISTS (SELECT 1 FROM messages rm WHERE rm.id = ? AND rm.conversation_id = ? AND rm.deleted_at IS NULL))`,
          ).bind(
            messageId,
            conversationId,
            body,
            replyToId || null,
            nowIso,
            nowIso,
            tokenHash,
            nowIso,
            conversationId,
            conversationId,
            ...DEFAULT_SUPERADMINS,
            replyToId,
            replyToId,
            conversationId,
          ),
        ];

        if (replyToId) {
          batchStatements.push(
            env.DB.prepare(
              `SELECT messages.id, messages.sender_username, users.display_name as sender_display_name, messages.body
               FROM messages
               LEFT JOIN users ON users.username = messages.sender_username
               WHERE messages.id = ? AND messages.conversation_id = ? AND messages.deleted_at IS NULL`,
            ).bind(replyToId, conversationId),
          );
        }

        const results = await env.DB.batch(batchStatements);
        const authRes = results[0];
        const insertRes = results[1];
        const replyRes = replyToId ? results[2] : undefined;

        const authRow = authRes.results[0] as { username: string; display_name: string | null; avatar_key?: string | null; expires_at: string } | undefined;
        if (!authRow) return json({ error: 'Unauthorized.' }, 401);
        if (Date.parse(authRow.expires_at) <= Date.now()) {
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
          return json({ error: 'Unauthorized.' }, 401);
        }

        if ((insertRes.meta?.changes ?? 0) === 0) {
          if (replyToId && (!replyRes || replyRes.results.length === 0)) {
            return json({ error: 'The message you are replying to was not found.' }, 404);
          }
          return json({ error: 'Conversation not found.' }, 404);
        }

        const replyRow = replyRes?.results[0] as
          | { id: string; sender_username: string; sender_display_name: string | null; body: string }
          | undefined;

        return json(
          {
            message: {
              id: messageId,
              conversation_id: conversationId,
              sender_username: authRow.username,
              sender_display_name: authRow.display_name || authRow.username,
              sender_avatar_url: buildAvatarUrl(authRow.avatar_key, env),
              body,
              reply_to: replyRow
                ? {
                    id: replyRow.id,
                    sender_username: replyRow.sender_username,
                    sender_display_name: replyRow.sender_display_name || replyRow.sender_username,
                    body: replyRow.body,
                  }
                : null,
              edited_at: null,
              deleted_at: null,
              updated_at: nowIso,
              created_at: nowIso,
            },
          },
          201,
        );
      }

      const messageMatch = url.pathname.match(/^\/api\/messages\/([^/]+)$/);
      if (messageMatch && request.method === 'PATCH') {
        const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
        if (!rawToken) return json({ error: 'Unauthorized.' }, 401);

        const messageId = decodeURIComponent(messageMatch[1]);
        const payload = await parseJsonBody<{ body?: unknown }>(request);
        if (!payload) return json({ error: 'Invalid JSON request body.' }, 400);

        const body = typeof payload.body === 'string' ? payload.body.trim() : '';
        if (!body) return json({ error: 'Message cannot be empty.' }, 400);
        if (body.length > 2000) return json({ error: 'Message must be 2,000 characters or fewer.' }, 400);

        const tokenHash = await sha256Hex(rawToken);
        const nowIso = new Date().toISOString();

        const [authRes, updateRes] = await env.DB.batch([
          env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash = ?').bind(tokenHash),
          env.DB.prepare(
            `UPDATE messages
             SET body = ?, edited_at = ?, updated_at = ?
             WHERE id = ?
               AND deleted_at IS NULL
               AND sender_username = (
                 SELECT users.username
                 FROM sessions
                 JOIN users ON users.id = sessions.user_id
                 WHERE sessions.token_hash = ? AND sessions.expires_at > ?
               )`,
          ).bind(body, nowIso, nowIso, messageId, tokenHash, nowIso),
        ]);

        const sessionRow = authRes.results[0] as { expires_at: string } | undefined;
        if (!sessionRow) return json({ error: 'Unauthorized.' }, 401);
        if (Date.parse(sessionRow.expires_at) <= Date.now()) {
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
          return json({ error: 'Unauthorized.' }, 401);
        }

        if ((updateRes.meta?.changes ?? 0) === 0) {
          return json({ error: 'Message not found or you do not have permission to edit it.' }, 404);
        }

        return json({
          message: {
            id: messageId,
            body,
            edited_at: nowIso,
            updated_at: nowIso,
          },
        });
      }

      if (messageMatch && request.method === 'DELETE') {
        const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
        if (!rawToken) return json({ error: 'Unauthorized.' }, 401);

        const messageId = decodeURIComponent(messageMatch[1]);
        const tokenHash = await sha256Hex(rawToken);
        const nowIso = new Date().toISOString();

        const superAdminPlaceholders = DEFAULT_SUPERADMINS.map(() => '?').join(', ');

        const [authRes, deleteRes] = await env.DB.batch([
          env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash = ?').bind(tokenHash),
          env.DB.prepare(
            `UPDATE messages
             SET body = '', deleted_at = ?, updated_at = ?
             WHERE id = ?
               AND deleted_at IS NULL
               AND (
                 sender_username = (
                   SELECT users.username
                   FROM sessions
                   JOIN users ON users.id = sessions.user_id
                   WHERE sessions.token_hash = ? AND sessions.expires_at > ?
                 )
                 OR EXISTS (
                   SELECT 1
                   FROM sessions s
                   JOIN users actor_u ON actor_u.id = s.user_id
                   WHERE s.token_hash = ?
                     AND s.expires_at > ?
                     AND LOWER(actor_u.username) IN (${superAdminPlaceholders})
                 )
                 OR EXISTS (
                   SELECT 1
                   FROM conversations c
                   JOIN conversation_members actor_cm ON actor_cm.conversation_id = c.id
                   JOIN sessions s ON s.user_id = actor_cm.user_id
                   LEFT JOIN users sender_u ON sender_u.username = messages.sender_username
                   LEFT JOIN conversation_members sender_cm ON sender_cm.conversation_id = c.id AND sender_cm.user_id = sender_u.id
                   WHERE c.id = messages.conversation_id
                     AND c.is_group = 1
                     AND s.token_hash = ?
                     AND s.expires_at > ?
                     AND (
                       actor_cm.role = 'owner'
                       OR (actor_cm.role = 'admin' AND COALESCE(sender_cm.role, 'member') = 'member')
                     )
                 )
               )`,
          ).bind(nowIso, nowIso, messageId, tokenHash, nowIso, tokenHash, nowIso, ...DEFAULT_SUPERADMINS, tokenHash, nowIso),
        ]);

        const sessionRow = authRes.results[0] as { expires_at: string } | undefined;
        if (!sessionRow) return json({ error: 'Unauthorized.' }, 401);
        if (Date.parse(sessionRow.expires_at) <= Date.now()) {
          await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
          return json({ error: 'Unauthorized.' }, 401);
        }

        if ((deleteRes.meta?.changes ?? 0) === 0) {
          return json({ error: 'Message not found or you do not have permission to delete it.' }, 404);
        }

        return json({ ok: true, id: messageId, deleted_at: nowIso, updated_at: nowIso });
      }

      return json({ error: 'Not found.' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
