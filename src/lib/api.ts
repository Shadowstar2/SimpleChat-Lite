export type User = {
  id: string;
  username: string;
  created_at: string;
};

export type ChatMessage = {
  id: string;
  sender_username: string;
  body: string;
  created_at: string;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

export async function getCurrentUser(): Promise<User | null> {
  const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
  if (response.status === 401) return null;
  const data = (await response.json().catch(() => ({}))) as { user?: User; error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Failed to verify session (${response.status}).`);
  }
  return data.user ?? null;
}

export async function registerUser(username: string, password: string): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  return data.user;
}

export async function loginUser(username: string, password: string): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  return data.user;
}

export async function logoutUser(): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function fetchMessages(): Promise<ChatMessage[]> {
  const data = await requestJson<{ messages: ChatMessage[] }>('/api/messages');
  return data.messages;
}

export async function sendMessage(body: string): Promise<ChatMessage> {
  const data = await requestJson<{ message: ChatMessage }>('/api/messages', {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
  return data.message;
}
