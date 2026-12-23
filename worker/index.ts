interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
  PASSWORD_PEPPER?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

type UserRow = {
  id: string;
  username: string;
  password_hash: string;
  created_at: string;
};

type SessionUserRow = {
  id: string;
  username: string;
  created_at: string;
  expires_at: string;
};

type MessageRow = {
  id: string;
  sender_username: string;
  body: string;
  created_at: string;
};

const SESSION_COOKIE_NAME = 'session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const PBKDF2_ITERATIONS = 100_000;
const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

const textEncoder = new TextEncoder();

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

async function getAuthenticatedUser(request: Request, env: Env): Promise<{ id: string; username: string; created_at: string } | null> {
  const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await env.DB.prepare(
    'SELECT users.id, users.username, users.created_at, sessions.expires_at FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ?',
  ).bind(tokenHash).first<SessionUserRow>();

  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return { id: row.id, username: row.username, created_at: row.created_at };
}

function normalizeUsername(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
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
          await env.DB.prepare('INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)')
            .bind(id, username, passwordHash, createdAt)
            .run();
        } catch {
          return json({ error: 'That username is already taken.' }, 409);
        }

        const rawToken = await createSession(env, id);
        return json(
          { user: { id, username, created_at: createdAt } },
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

        const user = await env.DB.prepare('SELECT id, username, password_hash, created_at FROM users WHERE username = ?')
          .bind(username)
          .first<UserRow>();

        if (!user || !(await verifyPassword(password, env.PASSWORD_PEPPER ?? '', user.password_hash))) {
          return json({ error: 'Invalid username or password.' }, 401);
        }

        const rawToken = await createSession(env, user.id);
        return json(
          { user: { id: user.id, username: user.username, created_at: user.created_at } },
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
        return json({ user });
      }

      if (url.pathname === '/api/messages' && request.method === 'GET') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);
        const { results } = await env.DB.prepare(
          'SELECT id, sender_username, body, created_at FROM messages ORDER BY created_at ASC LIMIT 200',
        ).all<MessageRow>();
        return json({ messages: results });
      }

      if (url.pathname === '/api/messages' && request.method === 'POST') {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return json({ error: 'Unauthorized.' }, 401);

        const payload = await parseJsonBody<{ body?: unknown }>(request);
        if (!payload) return json({ error: 'Invalid JSON request body.' }, 400);

        const body = typeof payload.body === 'string' ? payload.body.trim() : '';
        if (!body) return json({ error: 'Message cannot be empty.' }, 400);
        if (body.length > 2000) return json({ error: 'Message must be 2,000 characters or fewer.' }, 400);

        const message: MessageRow = {
          id: crypto.randomUUID(),
          sender_username: user.username,
          body,
          created_at: new Date().toISOString(),
        };

        await env.DB.prepare('INSERT INTO messages (id, sender_username, body, created_at) VALUES (?, ?, ?, ?)')
          .bind(message.id, message.sender_username, message.body, message.created_at)
          .run();

        return json({ message }, 201);
      }

      return json({ error: 'Not found.' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
