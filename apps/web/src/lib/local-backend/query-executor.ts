import type { Transaction } from '@electric-sql/pglite';
import type {
  FilterOp,
  LocalQueryRequest,
  LocalQueryResponse,
  QueryFilter,
} from '@globalqa/supabase';
import { runAsActor, type DbActorContext } from './db';
import { emitRealtimeEvent } from './realtime';

const ALLOWED_TABLES = new Set([
  'users',
  'profiles',
  'categories',
  'tags',
  'questions',
  'question_tags',
  'answers',
  'comments',
  'votes',
  'follows',
  'notifications',
  'messages',
  'badges',
  'user_badges',
  'reputation_transactions',
  'expert_applications',
  'reports',
  'saved_questions',
  'moderation_logs',
  'leaderboard_snapshots',
  'polls',
  'poll_options',
  'poll_votes',
  'user_blocks',
  'appeals',
  'user_push_tokens',
  'announcements',
  'platform_settings',
  'store_items',
  'coin_transactions',
  'user_inventory',
  'store_redemptions',
]);

const TEXT_ARRAY_COLS = new Set(['category_expertise', 'supporting_links']);

const ADMIN_ONLY_RPCS = new Set([
  'apply_reputation_event',
  'apply_coin_event',
  'award_badge_if_missing',
  'refresh_leaderboard_snapshots',
  'review_expert_application',
  'review_store_redemption',
]);

const PUBLIC_OR_AUTH_RPCS = new Set([
  'select_best_answer',
  'mark_comment_helpful',
  'award_verified_helpful_bonus',
  'cast_poll_vote',
  'get_leaderboard',
  'increment_question_views',
  'suggest_similar_questions',
  'purchase_store_item',
  'equip_store_item',
  'add_question_bounty',
]);

const REALTIME_TABLES = new Set([
  'notifications',
  'messages',
  'answers',
  'questions',
  'comments',
  'votes',
  'polls',
  'poll_votes',
]);

const NOTIFICATION_TRIGGER_TABLES = new Set(['answers', 'comments', 'votes', 'follows']);

interface RelationSpec {
  targetTable: string;
  cardinality: 'one' | 'many';
  localKey: string;
  foreignKey: string;
  orderBy?: string;
}

const RELATION_MAP: Record<string, Record<string, RelationSpec>> = {
  questions: {
    author: { targetTable: 'profiles', cardinality: 'one', localKey: 'author_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'author_id', foreignKey: 'id' },
    category: { targetTable: 'categories', cardinality: 'one', localKey: 'category_id', foreignKey: 'id' },
    categories: { targetTable: 'categories', cardinality: 'one', localKey: 'category_id', foreignKey: 'id' },
    question_tags: { targetTable: 'question_tags', cardinality: 'many', localKey: 'id', foreignKey: 'question_id' },
  },
  question_tags: {
    tag: { targetTable: 'tags', cardinality: 'one', localKey: 'tag_id', foreignKey: 'id' },
    tags: { targetTable: 'tags', cardinality: 'one', localKey: 'tag_id', foreignKey: 'id' },
  },
  answers: {
    author: { targetTable: 'profiles', cardinality: 'one', localKey: 'author_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'author_id', foreignKey: 'id' },
    comments: { targetTable: 'comments', cardinality: 'many', localKey: 'id', foreignKey: 'answer_id', orderBy: 'created_at ASC' },
    question: { targetTable: 'questions', cardinality: 'one', localKey: 'question_id', foreignKey: 'id' },
    questions: { targetTable: 'questions', cardinality: 'one', localKey: 'question_id', foreignKey: 'id' },
  },
  comments: {
    author: { targetTable: 'profiles', cardinality: 'one', localKey: 'author_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'author_id', foreignKey: 'id' },
  },
  polls: {
    options: { targetTable: 'poll_options', cardinality: 'many', localKey: 'id', foreignKey: 'poll_id', orderBy: 'sort_order ASC' },
    poll_options: { targetTable: 'poll_options', cardinality: 'many', localKey: 'id', foreignKey: 'poll_id', orderBy: 'sort_order ASC' },
  },
  notifications: {
    actor: { targetTable: 'profiles', cardinality: 'one', localKey: 'actor_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'actor_id', foreignKey: 'id' },
  },
  messages: {
    sender: { targetTable: 'profiles', cardinality: 'one', localKey: 'sender_id', foreignKey: 'id' },
    recipient: { targetTable: 'profiles', cardinality: 'one', localKey: 'recipient_id', foreignKey: 'id' },
  },
  user_badges: {
    badge: { targetTable: 'badges', cardinality: 'one', localKey: 'badge_id', foreignKey: 'id' },
    badges: { targetTable: 'badges', cardinality: 'one', localKey: 'badge_id', foreignKey: 'id' },
  },
  saved_questions: {
    question: { targetTable: 'questions', cardinality: 'one', localKey: 'question_id', foreignKey: 'id' },
    questions: { targetTable: 'questions', cardinality: 'one', localKey: 'question_id', foreignKey: 'id' },
  },
  users: {
    profile: { targetTable: 'profiles', cardinality: 'one', localKey: 'id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'id', foreignKey: 'id' },
  },
  expert_applications: {
    applicant: { targetTable: 'profiles', cardinality: 'one', localKey: 'user_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'user_id', foreignKey: 'id' },
    category: { targetTable: 'categories', cardinality: 'one', localKey: 'category_id', foreignKey: 'id' },
    categories: { targetTable: 'categories', cardinality: 'one', localKey: 'category_id', foreignKey: 'id' },
  },
  reports: {
    reporter: { targetTable: 'profiles', cardinality: 'one', localKey: 'reporter_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'reporter_id', foreignKey: 'id' },
  },
  moderation_logs: {
    actor: { targetTable: 'profiles', cardinality: 'one', localKey: 'actor_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'actor_id', foreignKey: 'id' },
  },
  appeals: {
    appellant: { targetTable: 'profiles', cardinality: 'one', localKey: 'user_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'user_id', foreignKey: 'id' },
  },
  follows: {
    follower: { targetTable: 'profiles', cardinality: 'one', localKey: 'follower_id', foreignKey: 'id' },
    following: { targetTable: 'profiles', cardinality: 'one', localKey: 'following_id', foreignKey: 'id' },
  },
  user_inventory: {
    item: { targetTable: 'store_items', cardinality: 'one', localKey: 'item_id', foreignKey: 'id' },
    store_items: { targetTable: 'store_items', cardinality: 'one', localKey: 'item_id', foreignKey: 'id' },
  },
  store_redemptions: {
    item: { targetTable: 'store_items', cardinality: 'one', localKey: 'item_id', foreignKey: 'id' },
    store_items: { targetTable: 'store_items', cardinality: 'one', localKey: 'item_id', foreignKey: 'id' },
    user: { targetTable: 'profiles', cardinality: 'one', localKey: 'user_id', foreignKey: 'id' },
    profiles: { targetTable: 'profiles', cardinality: 'one', localKey: 'user_id', foreignKey: 'id' },
  },
};

function assertIdentifier(name: string): string {
  const clean = name.trim();
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(clean)) {
    throw new Error(`Invalid SQL identifier: ${name}`);
  }
  return clean;
}

function assertTable(table: string): string {
  const clean = assertIdentifier(table);
  if (!ALLOWED_TABLES.has(clean)) {
    throw new Error(`Table not allowed: ${table}`);
  }
  return clean;
}

interface ParsedSelect {
  scalarColumns: string[];
  embeds: Array<{
    outputKey: string;
    relationKey: string;
    nestedSelect: string;
  }>;
}

function splitTopLevel(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      const token = input.slice(start, i).trim();
      if (token) parts.push(token);
      start = i + 1;
    }
  }
  const tail = input.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function parseSelectExpr(selectStr = '*'): ParsedSelect {
  const scalarColumns: string[] = [];
  const embeds: ParsedSelect['embeds'] = [];

  for (const token of splitTopLevel(selectStr)) {
    const parenIdx = token.indexOf('(');
    if (parenIdx === -1) {
      if (token === '*') {
        scalarColumns.push('*');
      } else {
        scalarColumns.push(assertIdentifier(token));
      }
      continue;
    }
    const header = token.slice(0, parenIdx).trim();
    const nestedSelect = token.slice(parenIdx + 1, token.lastIndexOf(')')).trim() || '*';
    const [left] = header.split('!');
    const colonIdx = left.indexOf(':');
    const outputKey = colonIdx >= 0 ? assertIdentifier(left.slice(0, colonIdx)) : assertIdentifier(left);
    const relationKey =
      colonIdx >= 0 ? assertIdentifier(left.slice(colonIdx + 1)) : outputKey;
    embeds.push({ outputKey, relationKey, nestedSelect });
  }

  if (scalarColumns.length === 0) scalarColumns.push('*');
  return { scalarColumns, embeds };
}

function buildSqlColumns(scalarColumns: string[], requiredKeys: string[] = []): string {
  if (scalarColumns.includes('*')) return '*';
  const cols = new Set(scalarColumns.map(assertIdentifier));
  for (const k of requiredKeys) cols.add(assertIdentifier(k));
  return Array.from(cols)
    .map((c) => `"${c}"`)
    .join(', ');
}

function compileSingleFilter(
  col: string,
  op: FilterOp,
  value: unknown,
  params: unknown[]
): string {
  const safeCol = `"${assertIdentifier(col)}"`;
  if (op === 'is') {
    if (value === null) return `${safeCol} IS NULL`;
    if (value === true || value === false) return `${safeCol} IS ${value ? 'TRUE' : 'FALSE'}`;
    throw new Error('Invalid IS filter value');
  }
  if (op === 'in') {
    const arr = Array.isArray(value) ? value : [];
    if (arr.length === 0) return 'FALSE';
    const placeholders = arr.map((v) => {
      params.push(v);
      return `$${params.length}`;
    });
    return `${safeCol} IN (${placeholders.join(', ')})`;
  }

  params.push(value);
  const p = `$${params.length}`;
  switch (op) {
    case 'eq':
      return `${safeCol} = ${p}`;
    case 'neq':
      return `${safeCol} <> ${p}`;
    case 'gt':
      return `${safeCol} > ${p}`;
    case 'gte':
      return `${safeCol} >= ${p}`;
    case 'lt':
      return `${safeCol} < ${p}`;
    case 'lte':
      return `${safeCol} <= ${p}`;
    case 'like':
      return `${safeCol} LIKE ${p}`;
    case 'ilike':
      return `${safeCol} ILIKE ${p}`;
    default:
      throw new Error(`Unsupported filter operator: ${op}`);
  }
}

function compileWhere(filters: QueryFilter[], params: unknown[]): string {
  if (filters.length === 0) return '';
  const clauses: string[] = [];
  for (const f of filters) {
    if (f.op === 'or') {
      const expr = String(f.value ?? '').trim();
      const branches = expr
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean)
        .map((branch) => {
          const firstDot = branch.indexOf('.');
          const secondDot = branch.indexOf('.', firstDot + 1);
          if (firstDot <= 0 || secondDot <= firstDot) {
            throw new Error(`Invalid OR clause: ${branch}`);
          }
          const col = branch.slice(0, firstDot);
          const op = branch.slice(firstDot + 1, secondDot) as FilterOp;
          const rawVal = branch.slice(secondDot + 1);
          const val = rawVal === 'null' ? null : rawVal;
          return compileSingleFilter(col, op, val, params);
        });
      if (branches.length > 0) clauses.push(`(${branches.join(' OR ')})`);
      continue;
    }
    if (!f.column) throw new Error('Filter column is required');
    clauses.push(compileSingleFilter(f.column, f.op, f.value, params));
  }
  return clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
}

function serializeParam(column: string, value: unknown): { placeholderIndex: (idx: number) => string; param: unknown } {
  if (value === undefined || value === null) {
    return { placeholderIndex: (idx) => `$${idx}`, param: null };
  }
  if (TEXT_ARRAY_COLS.has(column)) {
    return {
      placeholderIndex: (idx) => `$${idx}::text[]`,
      param: Array.isArray(value) ? value : [String(value)],
    };
  }
  if (typeof value === 'object' && !(value instanceof Date)) {
    return {
      placeholderIndex: (idx) => `$${idx}::jsonb`,
      param: JSON.stringify(value),
    };
  }
  return { placeholderIndex: (idx) => `$${idx}`, param: value };
}

async function hydrateRows(
  tx: Transaction,
  table: string,
  rows: Array<Record<string, unknown>>,
  selectExpr: string
): Promise<Array<Record<string, unknown>>> {
  if (rows.length === 0) return rows;
  const parsed = parseSelectExpr(selectExpr);
  if (parsed.embeds.length === 0) return rows;

  const tableRelations = RELATION_MAP[table] ?? {};
  for (const embed of parsed.embeds) {
    const spec = tableRelations[embed.outputKey] ?? tableRelations[embed.relationKey];
    if (!spec) {
      throw new Error(`Unknown relation "${embed.relationKey}" on table "${table}"`);
    }

    const keys = Array.from(
      new Set(rows.map((r) => r[spec.localKey]).filter((v) => v !== null && v !== undefined))
    );

    if (keys.length === 0) {
      for (const r of rows) {
        r[embed.outputKey] = spec.cardinality === 'many' ? [] : null;
      }
      continue;
    }

    const childParsed = parseSelectExpr(embed.nestedSelect);
    const childCols = buildSqlColumns(childParsed.scalarColumns, [spec.foreignKey]);
    const orderSql = spec.orderBy ? ` ORDER BY ${spec.orderBy}` : '';
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
    const childRes = await tx.query<Record<string, unknown>>(
      `SELECT ${childCols} FROM public."${spec.targetTable}" WHERE "${spec.foreignKey}" IN (${placeholders})${orderSql}`,
      keys
    );
    const hydratedChildren = await hydrateRows(
      tx,
      spec.targetTable,
      childRes.rows,
      embed.nestedSelect
    );

    if (spec.cardinality === 'many') {
      const grouped = new Map<unknown, Array<Record<string, unknown>>>();
      for (const child of hydratedChildren) {
        const fkVal = child[spec.foreignKey];
        const list = grouped.get(fkVal) ?? [];
        list.push(child);
        grouped.set(fkVal, list);
      }
      for (const row of rows) {
        row[embed.outputKey] = grouped.get(row[spec.localKey]) ?? [];
      }
    } else {
      const byId = new Map<unknown, Record<string, unknown>>();
      for (const child of hydratedChildren) {
        byId.set(child[spec.foreignKey], child);
      }
      for (const row of rows) {
        row[embed.outputKey] = byId.get(row[spec.localKey]) ?? null;
      }
    }
  }
  return rows;
}

async function emitTriggeredNotifications(tx: Transaction): Promise<void> {
  const recent = await tx.query<Record<string, unknown>>(
    `SELECT * FROM public.notifications WHERE created_at >= NOW() - INTERVAL '3 seconds' ORDER BY created_at DESC LIMIT 10`
  );
  for (const row of recent.rows) {
    emitRealtimeEvent('notifications', 'INSERT', row);
  }
}

export async function executeLocalQuery(
  actor: DbActorContext,
  req: LocalQueryRequest
): Promise<LocalQueryResponse> {
  try {
    const table = assertTable(req.table);

    return await runAsActor(actor, async (tx) => {
      if (req.action === 'select') {
        const parsed = parseSelectExpr(req.columns ?? '*');
        const tableRels = RELATION_MAP[table] ?? {};
        const fkCols = parsed.embeds
          .map((e) => (tableRels[e.outputKey] ?? tableRels[e.relationKey])?.localKey)
          .filter((x): x is string => Boolean(x));

        const params: unknown[] = [];
        const whereSql = compileWhere(req.filters ?? [], params);

        let exactCount: number | null = null;
        if (req.selectCount === 'exact') {
          const cntRes = await tx.query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM public."${table}" ${whereSql}`,
            params
          );
          exactCount = cntRes.rows[0]?.cnt ?? 0;
          if (req.selectHead) {
            return { data: null, error: null, count: exactCount };
          }
        }

        const orderSql =
          req.orders && req.orders.length > 0
            ? ' ORDER BY ' +
              req.orders
                .map((o) => `"${assertIdentifier(o.column)}" ${o.ascending ? 'ASC' : 'DESC'}`)
                .join(', ')
            : '';

        let limitOffsetSql = '';
        if (typeof req.rangeFrom === 'number' && typeof req.rangeTo === 'number') {
          const limit = Math.max(0, req.rangeTo - req.rangeFrom + 1);
          limitOffsetSql = ` LIMIT ${limit} OFFSET ${Math.max(0, req.rangeFrom)}`;
        } else if (typeof req.limit === 'number') {
          limitOffsetSql = ` LIMIT ${Math.max(0, req.limit)}`;
        }

        const colsSql = buildSqlColumns(parsed.scalarColumns, fkCols);
        const res = await tx.query<Record<string, unknown>>(
          `SELECT ${colsSql} FROM public."${table}" ${whereSql}${orderSql}${limitOffsetSql}`,
          params
        );
        const rows = await hydrateRows(tx, table, res.rows, req.columns ?? '*');

        if (req.singleMode === 'single') {
          if (rows.length !== 1) {
            return {
              data: null,
              error: { message: rows.length === 0 ? 'Row not found' : 'Multiple rows returned' },
              count: exactCount,
            };
          }
          return { data: rows[0], error: null, count: exactCount };
        }
        if (req.singleMode === 'maybe') {
          if (rows.length > 1) {
            return { data: null, error: { message: 'Multiple rows returned' }, count: exactCount };
          }
          return { data: rows[0] ?? null, error: null, count: exactCount };
        }
        return { data: rows, error: null, count: exactCount };
      }

      if (req.action === 'insert' || req.action === 'upsert') {
        const items = Array.isArray(req.values) ? req.values : [req.values ?? {}];
        if (items.length === 0) return { data: [], error: null, count: 0 };

        const allRows: Array<Record<string, unknown>> = [];
        for (const item of items) {
          const cols = Object.keys(item).map(assertIdentifier);
          if (cols.length === 0) continue;
          const params: unknown[] = [];
          const placeholders = cols.map((col) => {
            const ser = serializeParam(col, item[col]);
            params.push(ser.param);
            return ser.placeholderIndex(params.length);
          });
          const colList = cols.map((c) => `"${c}"`).join(', ');
          let conflictSql = '';
          if (req.action === 'upsert') {
            const conflictCols = (req.onConflict ?? 'id')
              .split(',')
              .map((c) => `"${assertIdentifier(c)}"`)
              .join(', ');
            const conflictSet = new Set((req.onConflict ?? 'id').split(',').map((c) => c.trim()));
            const updateCols = cols.filter((c) => !conflictSet.has(c));
            conflictSql =
              updateCols.length > 0
                ? ` ON CONFLICT (${conflictCols}) DO UPDATE SET ${updateCols
                    .map((c) => `"${c}" = EXCLUDED."${c}"`)
                    .join(', ')}`
                : ` ON CONFLICT (${conflictCols}) DO NOTHING`;
          }
          const res = await tx.query<Record<string, unknown>>(
            `INSERT INTO public."${table}" (${colList}) VALUES (${placeholders.join(', ')})${conflictSql} RETURNING *`,
            params
          );
          allRows.push(...res.rows);
        }

        if (REALTIME_TABLES.has(table)) {
          for (const row of allRows) emitRealtimeEvent(table, 'INSERT', row);
        }
        if (NOTIFICATION_TRIGGER_TABLES.has(table)) {
          await emitTriggeredNotifications(tx);
        }

        const hydrated = req.returningColumns
          ? await hydrateRows(tx, table, allRows, req.returningColumns)
          : allRows;

        if (req.singleMode === 'single' || req.singleMode === 'maybe') {
          return { data: hydrated[0] ?? null, error: null, count: hydrated.length };
        }
        return { data: req.returningColumns ? hydrated : null, error: null, count: allRows.length };
      }

      if (req.action === 'update') {
        const patch = req.values as Record<string, unknown> | undefined;
        if (!patch || Object.keys(patch).length === 0) {
          return { data: null, error: { message: 'Empty update payload' }, count: 0 };
        }
        const params: unknown[] = [];
        const sets = Object.keys(patch).map((rawCol) => {
          const col = assertIdentifier(rawCol);
          const ser = serializeParam(col, patch[rawCol]);
          params.push(ser.param);
          return `"${col}" = ${ser.placeholderIndex(params.length)}`;
        });
        const whereSql = compileWhere(req.filters ?? [], params);
        const res = await tx.query<Record<string, unknown>>(
          `UPDATE public."${table}" SET ${sets.join(', ')} ${whereSql} RETURNING *`,
          params
        );

        if (REALTIME_TABLES.has(table)) {
          for (const row of res.rows) emitRealtimeEvent(table, 'UPDATE', row);
        }

        const hydrated = req.returningColumns
          ? await hydrateRows(tx, table, res.rows, req.returningColumns)
          : res.rows;

        if (req.singleMode === 'single') {
          if (hydrated.length === 0) {
            return { data: null, error: { message: 'Row not found' }, count: 0 };
          }
          return { data: hydrated[0], error: null, count: hydrated.length };
        }
        if (req.singleMode === 'maybe') {
          return { data: hydrated[0] ?? null, error: null, count: hydrated.length };
        }
        return { data: req.returningColumns ? hydrated : null, error: null, count: res.rows.length };
      }

      if (req.action === 'delete') {
        const params: unknown[] = [];
        const whereSql = compileWhere(req.filters ?? [], params);
        const res = await tx.query<Record<string, unknown>>(
          `DELETE FROM public."${table}" ${whereSql} RETURNING *`,
          params
        );
        if (REALTIME_TABLES.has(table)) {
          for (const row of res.rows) emitRealtimeEvent(table, 'DELETE', row);
        }
        return { data: req.returningColumns ? res.rows : null, error: null, count: res.rows.length };
      }

      return { data: null, error: { message: `Unsupported action: ${req.action}` }, count: null };
    });
  } catch (err) {
    return {
      data: null,
      error: { message: err instanceof Error ? err.message : 'Database query failed' },
      count: null,
    };
  }
}

export async function executeLocalRpc(
  actor: DbActorContext,
  fnName: string,
  paramsObj: Record<string, unknown> = {}
): Promise<{ data: unknown; error: { message: string } | null }> {
  try {
    const cleanFn = assertIdentifier(fnName);
    if (!PUBLIC_OR_AUTH_RPCS.has(cleanFn) && !(actor.isAdmin && ADMIN_ONLY_RPCS.has(cleanFn))) {
      return { data: null, error: { message: `RPC "${fnName}" is not permitted for this role.` } };
    }

    return await runAsActor(actor, async (tx) => {
      const entries = Object.entries(paramsObj).filter(([, v]) => v !== undefined);
      const values: unknown[] = [];
      const namedArgs = entries.map(([k, v]) => {
        const paramName = assertIdentifier(k);
        values.push(v);
        return `${paramName} => $${values.length}`;
      });

      const res = await tx.query<Record<string, unknown>>(
        `SELECT * FROM public."${cleanFn}"(${namedArgs.join(', ')})`,
        values
      );

      if (
        cleanFn === 'select_best_answer' ||
        cleanFn === 'mark_comment_helpful' ||
        cleanFn === 'award_verified_helpful_bonus' ||
        cleanFn === 'review_expert_application' ||
        cleanFn === 'purchase_store_item' ||
        cleanFn === 'review_store_redemption'
      ) {
        await emitTriggeredNotifications(tx);
      }

      if (cleanFn === 'get_leaderboard' || cleanFn === 'suggest_similar_questions') {
        return { data: res.rows, error: null };
      }
      const firstRow = res.rows[0];
      if (!firstRow) return { data: null, error: null };
      return { data: cleanFn in firstRow ? firstRow[cleanFn] : firstRow, error: null };
    });
  } catch (err) {
    return {
      data: null,
      error: { message: err instanceof Error ? err.message : 'RPC execution failed' },
    };
  }
}
