import { createLocalBackendClient, type LocalTransport } from '@globalqa/supabase';
import {
  localDeleteUserAdmin,
  localExchangeResetCode,
  localGetUserByToken,
  localResetPasswordRequest,
  localSignInWithPassword,
  localSignUp,
  localUpdateUser,
} from './auth';
import type { DbActorContext } from './db';
import { executeLocalQuery, executeLocalRpc } from './query-executor';
import { saveUploadedObject } from './storage';

export function createServerLocalClient(opts: {
  userId: string | null;
  token?: string | null;
  isAdmin?: boolean;
}) {
  const actor: DbActorContext = {
    userId: opts.userId,
    isAdmin: opts.isAdmin,
  };

  const transport: LocalTransport = {
    query(req) {
      return executeLocalQuery(actor, req);
    },

    rpc(fn, params) {
      return executeLocalRpc(actor, fn, params);
    },

    async authAction(action, payload = {}) {
      try {
        if (action === 'getUser' || action === 'getSession') {
          if (!opts.token) return { data: { user: null, session: null }, error: null };
          const { user } = await localGetUserByToken(opts.token);
          return {
            data: {
              user,
              session: user ? { access_token: opts.token, token_type: 'bearer', user } : null,
            },
            error: null,
          };
        }
        if (action === 'signUp') {
          const res = await localSignUp({
            email: String(payload.email ?? ''),
            password: String(payload.password ?? ''),
            data: (payload.options as { data?: Record<string, unknown> } | undefined)?.data,
          });
          return { data: res as unknown as Record<string, unknown>, error: null };
        }
        if (action === 'signInWithPassword') {
          const res = await localSignInWithPassword({
            email: String(payload.email ?? ''),
            password: String(payload.password ?? ''),
          });
          return { data: res as unknown as Record<string, unknown>, error: null };
        }
        if (action === 'updateUser') {
          if (!opts.userId) return { data: {}, error: { message: 'Authentication required' } };
          const res = await localUpdateUser(opts.userId, {
            data: payload.data as Record<string, unknown> | undefined,
            password: typeof payload.password === 'string' ? payload.password : undefined,
          });
          return { data: res as unknown as Record<string, unknown>, error: null };
        }
        if (action === 'resetPasswordForEmail') {
          await localResetPasswordRequest(String(payload.email ?? ''));
          return { data: { ok: true }, error: null };
        }
        if (action === 'exchangeCodeForSession') {
          const res = await localExchangeResetCode(String(payload.code ?? ''));
          return { data: res as unknown as Record<string, unknown>, error: null };
        }
        if (action === 'signOut') {
          return { data: {}, error: null };
        }
        return { data: {}, error: { message: `Unsupported server auth action: ${action}` } };
      } catch (err) {
        return {
          data: {},
          error: { message: err instanceof Error ? err.message : 'Auth action failed' },
        };
      }
    },

    async uploadStorage(bucket, objectPath, file, uploadOpts) {
      if (!opts.userId) {
        return { data: null, error: { message: 'Authentication required' } };
      }
      try {
        const bytes =
          file instanceof Uint8Array
            ? file
            : file instanceof ArrayBuffer
              ? new Uint8Array(file)
              : new Uint8Array(await file.arrayBuffer());
        const saved = saveUploadedObject({
          bucket,
          objectPath,
          bytes,
          contentType: uploadOpts?.contentType ?? 'application/octet-stream',
          upsert: Boolean(uploadOpts?.upsert),
          userId: opts.userId,
        });
        return { data: saved, error: null };
      } catch (err) {
        return {
          data: null,
          error: { message: err instanceof Error ? err.message : 'Upload failed' },
        };
      }
    },

    getPublicUrl(bucket, objectPath) {
      const encoded = objectPath
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      return `/api/local/storage/object/${encodeURIComponent(bucket)}/${encoded}`;
    },

    deleteUserAdmin(userId) {
      return localDeleteUserAdmin(userId);
    },
  };

  return createLocalBackendClient(transport);
}
