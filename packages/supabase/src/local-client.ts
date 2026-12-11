import type { SupabaseClient } from '@supabase/supabase-js';

export type FilterOp =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'like'
  | 'ilike'
  | 'is'
  | 'in'
  | 'or';

export interface QueryFilter {
  op: FilterOp;
  column?: string;
  value: unknown;
}

export interface QueryOrder {
  column: string;
  ascending: boolean;
}

export interface LocalQueryRequest {
  table: string;
  action: 'select' | 'insert' | 'update' | 'upsert' | 'delete';
  columns?: string;
  selectCount?: 'exact';
  selectHead?: boolean;
  values?: Record<string, unknown> | Array<Record<string, unknown>>;
  onConflict?: string;
  returningColumns?: string;
  filters: QueryFilter[];
  orders: QueryOrder[];
  limit?: number;
  rangeFrom?: number;
  rangeTo?: number;
  singleMode?: 'single' | 'maybe';
}

export interface LocalQueryResponse<T = unknown> {
  data: T | null;
  error: { message: string } | null;
  count: number | null;
}

export interface RealtimeListener {
  event?: string;
  schema?: string;
  table?: string;
  filter?: string;
  callback: (payload: unknown) => void;
}

export interface SessionStorageAdapter {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

export interface LocalAuthSession {
  access_token: string;
  token_type: 'bearer';
  user: Record<string, unknown>;
}

export interface LocalTransport {
  query(req: LocalQueryRequest): Promise<LocalQueryResponse>;
  rpc(
    fn: string,
    params?: Record<string, unknown>
  ): Promise<{ data: unknown; error: { message: string } | null }>;
  authAction(
    action: string,
    payload?: Record<string, unknown>
  ): Promise<{ data: Record<string, unknown>; error: { message: string } | null }>;
  uploadStorage(
    bucket: string,
    objectPath: string,
    file: Blob | File | ArrayBuffer | Uint8Array,
    opts?: { contentType?: string; upsert?: boolean }
  ): Promise<{ data: { path: string } | null; error: { message: string } | null }>;
  getPublicUrl(bucket: string, objectPath: string): string;
  deleteUserAdmin?(userId: string): Promise<{ data: unknown; error: { message: string } | null }>;
  subscribeChannel?(
    name: string,
    listeners: RealtimeListener[],
    onEvent: (table: string, eventType: string, record: Record<string, unknown>) => void
  ): () => void;
}

const SESSION_STORAGE_KEY = 'globalqa.local.session';

class LocalQueryBuilder implements PromiseLike<LocalQueryResponse> {
  private readonly req: LocalQueryRequest;
  private readonly transport: LocalTransport;

  constructor(table: string, transport: LocalTransport) {
    this.transport = transport;
    this.req = {
      table,
      action: 'select',
      columns: '*',
      filters: [],
      orders: [],
    };
  }

  select(columns = '*', opts?: { count?: 'exact'; head?: boolean }) {
    if (this.req.action === 'select' && this.req.values === undefined) {
      this.req.columns = columns;
      if (opts?.count) this.req.selectCount = opts.count;
      if (opts?.head) this.req.selectHead = opts.head;
    } else {
      this.req.returningColumns = columns;
    }
    return this;
  }

  insert(values: Record<string, unknown> | Array<Record<string, unknown>>) {
    this.req.action = 'insert';
    this.req.values = values;
    return this;
  }

  update(values: Record<string, unknown>) {
    this.req.action = 'update';
    this.req.values = values;
    return this;
  }

  upsert(
    values: Record<string, unknown> | Array<Record<string, unknown>>,
    opts?: { onConflict?: string }
  ) {
    this.req.action = 'upsert';
    this.req.values = values;
    if (opts?.onConflict) this.req.onConflict = opts.onConflict;
    return this;
  }

  delete() {
    this.req.action = 'delete';
    return this;
  }

  eq(column: string, value: unknown) {
    this.req.filters.push({ op: 'eq', column, value });
    return this;
  }

  neq(column: string, value: unknown) {
    this.req.filters.push({ op: 'neq', column, value });
    return this;
  }

  gt(column: string, value: unknown) {
    this.req.filters.push({ op: 'gt', column, value });
    return this;
  }

  gte(column: string, value: unknown) {
    this.req.filters.push({ op: 'gte', column, value });
    return this;
  }

  lt(column: string, value: unknown) {
    this.req.filters.push({ op: 'lt', column, value });
    return this;
  }

  lte(column: string, value: unknown) {
    this.req.filters.push({ op: 'lte', column, value });
    return this;
  }

  like(column: string, value: string) {
    this.req.filters.push({ op: 'like', column, value });
    return this;
  }

  ilike(column: string, value: string) {
    this.req.filters.push({ op: 'ilike', column, value });
    return this;
  }

  is(column: string, value: null | boolean) {
    this.req.filters.push({ op: 'is', column, value });
    return this;
  }

  in(column: string, value: unknown[]) {
    this.req.filters.push({ op: 'in', column, value });
    return this;
  }

  or(expression: string) {
    this.req.filters.push({ op: 'or', value: expression });
    return this;
  }

  order(column: string, opts?: { ascending?: boolean }) {
    this.req.orders.push({ column, ascending: opts?.ascending !== false });
    return this;
  }

  limit(count: number) {
    this.req.limit = count;
    return this;
  }

  range(from: number, to: number) {
    this.req.rangeFrom = from;
    this.req.rangeTo = to;
    return this;
  }

  single() {
    this.req.singleMode = 'single';
    return this;
  }

  maybeSingle() {
    this.req.singleMode = 'maybe';
    return this;
  }

  then<TResult1 = LocalQueryResponse, TResult2 = never>(
    onfulfilled?: ((value: LocalQueryResponse) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return this.transport.query(this.req).then(onfulfilled, onrejected);
  }
}

type AuthStateCallback = (event: string, session: LocalAuthSession | null) => void;

function matchesRealtimeFilter(
  listener: RealtimeListener,
  table: string,
  eventType: string,
  record: Record<string, unknown>
): boolean {
  if (listener.table && listener.table !== table) return false;
  if (listener.event && listener.event !== '*' && listener.event.toUpperCase() !== eventType.toUpperCase()) {
    return false;
  }
  if (listener.filter) {
    const eqMatch = /^([a-zA-Z0-9_]+)=eq\.(.+)$/.exec(listener.filter);
    const col = eqMatch?.[1];
    const expected = eqMatch?.[2];
    if (col && String(record[col] ?? '') !== expected) return false;
  }
  return true;
}

export function createLocalBackendClient(transport: LocalTransport): SupabaseClient {
  const authListeners = new Set<AuthStateCallback>();

  const notifyAuth = (event: string, session: LocalAuthSession | null) => {
    for (const cb of authListeners) {
      try {
        cb(event, session);
      } catch {
        // Ignore subscriber callback errors
      }
    }
  };

  const client = {
    from(table: string) {
      return new LocalQueryBuilder(table, transport);
    },

    rpc(fn: string, params?: Record<string, unknown>) {
      return transport.rpc(fn, params);
    },

    auth: {
      async getUser() {
        const res = await transport.authAction('getUser');
        return {
          data: { user: (res.data.user as Record<string, unknown> | null) ?? null },
          error: res.error,
        };
      },

      async getSession() {
        const res = await transport.authAction('getSession');
        return {
          data: { session: (res.data.session as LocalAuthSession | null) ?? null },
          error: res.error,
        };
      },

      async signUp(params: { email: string; password: string; options?: Record<string, unknown> }) {
        const res = await transport.authAction('signUp', params as unknown as Record<string, unknown>);
        const session = (res.data.session as LocalAuthSession | null) ?? null;
        if (!res.error) notifyAuth('SIGNED_IN', session);
        return {
          data: {
            user: (res.data.user as Record<string, unknown> | null) ?? null,
            session,
          },
          error: res.error,
        };
      },

      async signInWithPassword(params: { email: string; password: string }) {
        const res = await transport.authAction('signInWithPassword', params);
        const session = (res.data.session as LocalAuthSession | null) ?? null;
        if (!res.error) notifyAuth('SIGNED_IN', session);
        return {
          data: {
            user: (res.data.user as Record<string, unknown> | null) ?? null,
            session,
          },
          error: res.error,
        };
      },

      async signInWithOAuth() {
        return {
          data: { provider: 'google', url: null },
          error: {
            message:
              'Google OAuth requires cloud Supabase/OAuth credentials. Use Email & Password in Local-PC mode.',
          },
        };
      },

      async signOut() {
        const res = await transport.authAction('signOut');
        notifyAuth('SIGNED_OUT', null);
        return { error: res.error };
      },

      async updateUser(attrs: { data?: Record<string, unknown>; password?: string }) {
        const res = await transport.authAction('updateUser', attrs as unknown as Record<string, unknown>);
        const session = (res.data.session as LocalAuthSession | null) ?? null;
        if (!res.error) notifyAuth('USER_UPDATED', session);
        return {
          data: { user: (res.data.user as Record<string, unknown> | null) ?? null },
          error: res.error,
        };
      },

      async resetPasswordForEmail(email: string, options?: Record<string, unknown>) {
        const res = await transport.authAction('resetPasswordForEmail', { email, options });
        return { data: res.data, error: res.error };
      },

      async exchangeCodeForSession(code: string) {
        const res = await transport.authAction('exchangeCodeForSession', { code });
        const session = (res.data.session as LocalAuthSession | null) ?? null;
        if (!res.error) notifyAuth('SIGNED_IN', session);
        return { data: { session }, error: res.error };
      },

      async setSession(tokens: { access_token: string; refresh_token?: string }) {
        const res = await transport.authAction('setSession', tokens);
        const session = (res.data.session as LocalAuthSession | null) ?? null;
        if (!res.error) notifyAuth('TOKEN_REFRESHED', session);
        return { data: { session }, error: res.error };
      },

      onAuthStateChange(cb: AuthStateCallback) {
        authListeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authListeners.delete(cb);
              },
            },
          },
        };
      },

      admin: {
        async deleteUser(userId: string) {
          if (!transport.deleteUserAdmin) {
            return { data: null, error: { message: 'Admin deleteUser unavailable in client transport' } };
          }
          return transport.deleteUserAdmin(userId);
        },
      },
    },

    storage: {
      from(bucket: string) {
        return {
          upload(
            objectPath: string,
            file: Blob | File | ArrayBuffer | Uint8Array,
            opts?: { contentType?: string; upsert?: boolean }
          ) {
            return transport.uploadStorage(bucket, objectPath, file, opts);
          },
          getPublicUrl(objectPath: string) {
            return {
              data: {
                publicUrl: transport.getPublicUrl(bucket, objectPath),
              },
            };
          },
        };
      },
    },

    channel(name: string) {
      const listeners: RealtimeListener[] = [];
      let unsubscribeFn: (() => void) | null = null;
      const ch = {
        on(
          _type: string,
          filterCfg: { event?: string; schema?: string; table?: string; filter?: string },
          callback: (payload: unknown) => void
        ) {
          listeners.push({ ...filterCfg, callback });
          return ch;
        },
        subscribe() {
          if (transport.subscribeChannel) {
            unsubscribeFn = transport.subscribeChannel(name, listeners, (table, eventType, record) => {
              for (const listener of listeners) {
                if (matchesRealtimeFilter(listener, table, eventType, record)) {
                  listener.callback({ table, eventType, new: record });
                }
              }
            });
          }
          return ch;
        },
        unsubscribe() {
          if (unsubscribeFn) {
            unsubscribeFn();
            unsubscribeFn = null;
          }
        },
      };
      return ch;
    },

    async removeChannel(ch: { unsubscribe?: () => void }) {
      ch?.unsubscribe?.();
      return 'ok';
    },
  };

  return client as unknown as SupabaseClient;
}

export function createHttpLocalTransport(
  baseUrl: string,
  authStorage?: SessionStorageAdapter
): LocalTransport {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  const getStoredToken = async (): Promise<string | null> => {
    if (!authStorage) return null;
    try {
      const raw = await authStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { access_token?: string };
      return parsed.access_token ?? null;
    } catch {
      return null;
    }
  };

  const setStoredSession = async (session: LocalAuthSession | null): Promise<void> => {
    if (!authStorage) return;
    if (!session) {
      await authStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    await authStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  };

  const apiFetch = async <T>(
    endpoint: string,
    init: RequestInit = {}
  ): Promise<{ ok: boolean; payload: T }> => {
    const token = await getStoredToken();
    const headers = new Headers(init.headers ?? {});
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    const res = await fetch(`${cleanBase}${endpoint}`, {
      ...init,
      headers,
      credentials: 'include',
    });
    const payload = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, payload };
  };

  return {
    async query(req) {
      const { ok, payload } = await apiFetch<LocalQueryResponse>('/api/local/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });
      if (!ok && !payload?.error) {
        return { data: null, error: { message: 'Local backend request failed' }, count: null };
      }
      return payload;
    },

    async rpc(fn, params) {
      const { ok, payload } = await apiFetch<{ data: unknown; error: { message: string } | null }>(
        '/api/local/rpc',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fn, params: params ?? {} }),
        }
      );
      if (!ok && !payload?.error) {
        return { data: null, error: { message: 'Local RPC call failed' } };
      }
      return payload;
    },

    async authAction(action, bodyPayload = {}) {
      const { payload } = await apiFetch<{
        data?: Record<string, unknown>;
        error?: { message: string } | null;
      }>('/api/local/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...bodyPayload }),
      });

      const data = payload?.data ?? {};
      if (action === 'signOut') {
        await setStoredSession(null);
      } else if (data.session) {
        await setStoredSession(data.session as LocalAuthSession);
      }
      return {
        data,
        error: payload?.error ?? null,
      };
    },

    async uploadStorage(bucket, objectPath, file, opts) {
      const form = new FormData();
      form.append('bucket', bucket);
      form.append('path', objectPath);
      form.append('upsert', String(Boolean(opts?.upsert)));
      if (opts?.contentType) form.append('contentType', opts.contentType);

      const blob =
        file instanceof Blob
          ? file
          : new Blob(
              [file instanceof ArrayBuffer ? file : new Uint8Array(file).slice().buffer],
              { type: opts?.contentType ?? 'application/octet-stream' }
            );
      form.append('file', blob, objectPath.split('/').pop() || 'upload.bin');

      const { ok, payload } = await apiFetch<{
        data: { path: string } | null;
        error: { message: string } | null;
      }>('/api/local/storage/upload', {
        method: 'POST',
        body: form,
      });

      if (!ok && !payload?.error) {
        return { data: null, error: { message: 'File upload failed' } };
      }
      return payload;
    },

    getPublicUrl(bucket, objectPath) {
      const encoded = objectPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      return `${cleanBase}/api/local/storage/object/${encodeURIComponent(bucket)}/${encoded}`;
    },

    subscribeChannel(_name, _listeners, onEvent) {
      let stopped = false;

      if (typeof EventSource !== 'undefined') {
        const es = new EventSource(`${cleanBase}/api/local/realtime`);
        es.onmessage = (ev) => {
          if (stopped) return;
          try {
            const msg = JSON.parse(ev.data) as {
              table?: string;
              eventType?: string;
              record?: Record<string, unknown>;
            };
            if (msg.table && msg.eventType && msg.record) {
              onEvent(msg.table, msg.eventType, msg.record);
            }
          } catch {
            // Ignore heartbeat / malformed frames
          }
        };
        return () => {
          stopped = true;
          es.close();
        };
      }

      // Polling fallback for React Native / environments without EventSource
      let lastSeq = 0;
      const timer = setInterval(async () => {
        if (stopped) return;
        try {
          const { ok, payload } = await apiFetch<{
            seq?: number;
            events?: Array<{ table: string; eventType: string; record: Record<string, unknown> }>;
          }>(`/api/local/realtime?mode=poll&since=${lastSeq}`);
          if (!ok || stopped) return;
          if (typeof payload.seq === 'number') lastSeq = payload.seq;
          for (const ev of payload.events ?? []) {
            onEvent(ev.table, ev.eventType, ev.record);
          }
        } catch {
          // Ignore transient network errors while polling
        }
      }, 4000);

      return () => {
        stopped = true;
        clearInterval(timer);
      };
    },
  };
}
