export type User = {
  id: string;
  username: string;
  display_name: string;
  created_at: string;
};

export type ConversationMember = {
  user_id: string;
  username: string;
  display_name: string;
};

export type Conversation = {
  id: string;
  is_group: boolean;
  name: string;
  created_by: string;
  created_at: string;
  members: ConversationMember[];
};

export type ReplyPreview = {
  id: string;
  sender_username: string;
  sender_display_name: string;
  body: string;
  deleted?: boolean;
};

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_username: string;
  sender_display_name: string;
  body: string;
  reply_to?: ReplyPreview | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  updated_at?: string;
  created_at: string;
  pending?: boolean;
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

export async function updateProfile(payload: {
  username: string;
  display_name: string;
  password?: string;
}): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function fetchConversations(): Promise<Conversation[]> {
  const data = await requestJson<{ conversations: Conversation[] }>('/api/conversations');
  return data.conversations;
}

export async function createDm(username: string): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>('/api/conversations/dm', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
  return data.conversation;
}

export async function createGroup(name: string, members: string[]): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>('/api/conversations/group', {
    method: 'POST',
    body: JSON.stringify({ name, members }),
  });
  return data.conversation;
}

export async function leaveGroup(conversationId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/conversations/${encodeURIComponent(conversationId)}/leave`, {
    method: 'POST',
  });
}

export async function fetchMessages(
  conversationId: string,
  options?: { after?: string; afterId?: string; signal?: AbortSignal },
): Promise<ChatMessage[]> {
  const params = new URLSearchParams({ conversationId });
  if (options?.after) params.set('after', options.after);
  if (options?.afterId) params.set('afterId', options.afterId);
  const data = await requestJson<{ messages: ChatMessage[] }>(`/api/messages?${params.toString()}`, {
    signal: options?.signal,
  });
  return data.messages;
}

export async function sendMessage(
  conversationId: string,
  body: string,
  replyToId?: string,
): Promise<ChatMessage> {
  const data = await requestJson<{ message: ChatMessage }>('/api/messages', {
    method: 'POST',
    body: JSON.stringify({ conversationId, body, ...(replyToId ? { replyToId } : {}) }),
  });
  return data.message;
}

export async function editMessage(
  messageId: string,
  body: string,
): Promise<{ id: string; body: string; edited_at: string; updated_at: string }> {
  const data = await requestJson<{ message: { id: string; body: string; edited_at: string; updated_at: string } }>(
    `/api/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ body }),
    },
  );
  return data.message;
}

export async function deleteMessage(
  messageId: string,
): Promise<{ ok: boolean; id: string; deleted_at: string; updated_at: string }> {
  return requestJson<{ ok: boolean; id: string; deleted_at: string; updated_at: string }>(
    `/api/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'DELETE',
    },
  );
}
