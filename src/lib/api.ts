export type UserStatus = 'online' | 'dnd' | 'invisible';
export type PublicStatus = 'online' | 'dnd' | 'offline';

export type User = {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  status?: UserStatus;
  bio?: string;
  is_superadmin?: boolean;
  created_at: string;
};

export type UserProfile = {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  status: PublicStatus;
  bio: string;
  is_superadmin?: boolean;
};

export type AdminConversationSummary = {
  id: string;
  is_group: boolean;
  name: string;
  member_count: number;
  is_member: boolean;
  created_at: string;
};

export type AdminOverview = {
  users: User[];
  conversations: AdminConversationSummary[];
};

export type MemberRole = 'owner' | 'admin' | 'member';

export type ConversationMember = {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  status?: PublicStatus;
  bio?: string;
  role?: MemberRole;
  is_superadmin?: boolean;
};

export type Friend = {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  status?: PublicStatus;
  bio?: string;
  created_at: string;
};

export type FriendsState = {
  friends: Friend[];
  incoming_requests: Friend[];
  sent_requests: Friend[];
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
  sender_avatar_url?: string | null;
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
  bio?: string;
  password?: string;
  status?: UserStatus;
}): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function fetchUserProfile(username: string): Promise<UserProfile> {
  const data = await requestJson<{ profile: UserProfile }>(`/api/users/${encodeURIComponent(username)}`);
  return data.profile;
}

async function resizeAvatarImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file.');
  }
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image.'));
      el.src = bitmapUrl;
    });

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - minSide) / 2;
    const sy = ((img.naturalHeight || img.height) - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    const webpBlob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.85));
    if (webpBlob && webpBlob.type === 'image/webp') return webpBlob;
    const pngBlob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) throw new Error('Failed to process avatar image.');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function uploadAvatar(file: File): Promise<User> {
  const blob = await resizeAvatarImage(file);
  const response = await fetch('/api/auth/me/avatar', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': blob.type || 'image/webp' },
    body: blob,
  });
  const data = (await response.json().catch(() => ({}))) as { user?: User; error?: string };
  if (!response.ok || !data.user) {
    throw new Error(data.error || `Failed to upload avatar (${response.status}).`);
  }
  return data.user;
}

export async function removeAvatar(): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/me/avatar', {
    method: 'DELETE',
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

export async function renameGroup(conversationId: string, name: string): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>(
    `/api/conversations/${encodeURIComponent(conversationId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    },
  );
  return data.conversation;
}

export async function addGroupMember(conversationId: string, username: string): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/members`,
    {
      method: 'POST',
      body: JSON.stringify({ username }),
    },
  );
  return data.conversation;
}

export async function updateGroupMemberRole(
  conversationId: string,
  userId: string,
  role: MemberRole,
): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    },
  );
  return data.conversation;
}

export async function removeGroupMember(conversationId: string, userId: string): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
    },
  );
  return data.conversation;
}

export async function fetchFriends(): Promise<FriendsState> {
  return requestJson<FriendsState>('/api/friends');
}

export async function sendFriendRequest(
  username: string,
): Promise<{ accepted: boolean; friend?: Friend; request?: Friend }> {
  return requestJson<{ accepted: boolean; friend?: Friend; request?: Friend }>('/api/friends/requests', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
}

export async function acceptFriendRequest(senderId: string): Promise<Friend> {
  const data = await requestJson<{ friend: Friend }>(
    `/api/friends/requests/${encodeURIComponent(senderId)}/accept`,
    { method: 'POST' },
  );
  return data.friend;
}

export async function cancelOrDeclineFriendRequest(otherId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/friends/requests/${encodeURIComponent(otherId)}`, {
    method: 'DELETE',
  });
}

export async function removeFriend(friendId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/friends/${encodeURIComponent(friendId)}`, {
    method: 'DELETE',
  });
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  return requestJson<AdminOverview>('/api/admin/overview');
}

export async function adminJoinConversation(conversationId: string): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>(
    `/api/admin/conversations/${encodeURIComponent(conversationId)}/join`,
    { method: 'POST' },
  );
  return data.conversation;
}

export async function adminDeleteConversation(conversationId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/admin/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
  });
}

export async function adminDeleteUser(userId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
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
