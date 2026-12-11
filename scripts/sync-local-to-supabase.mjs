import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '../node_modules/@supabase/supabase-js/dist/index.mjs';
import { PGlite } from '../node_modules/@electric-sql/pglite/dist/index.js';

const ROOT = process.cwd();
const ENV_LOCAL = path.join(ROOT, 'apps', 'web', '.env.local');
const PGDATA_DIR = path.join(ROOT, 'data', 'pgdata');
const UPLOADS_DIR = path.join(ROOT, 'data', 'uploads');

function loadEnvLocal() {
  if (!fs.existsSync(ENV_LOCAL)) return;
  for (const raw of fs.readFileSync(ENV_LOCAL, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function guessMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.zip') return 'application/zip';
  if (ext === '.pdf') return 'application/pdf';
  return 'application/octet-stream';
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey || serviceKey.includes('your-supabase')) {
    console.error(
      'Missing SUPABASE_SERVICE_ROLE_KEY. Paste your real service_role key in apps/web/.env.local or pass SUPABASE_SERVICE_ROLE_KEY=... and re-run.'
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const localDb = new PGlite(PGDATA_DIR);
  await localDb.waitReady;

  // Resolve local -> cloud user IDs by email
  const localUsers = (await localDb.query('SELECT id, email FROM public.users')).rows;
  const { data: listed, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 200 });
  if (listErr) throw listErr;

  const cloudByEmail = new Map(
    (listed?.users ?? []).map((u) => [String(u.email ?? '').toLowerCase(), u.id])
  );

  // 1. Upload local avatars & rewrite profile.avatar_url
  const profiles = (
    await localDb.query('SELECT id, avatar_url FROM public.profiles WHERE avatar_url IS NOT NULL')
  ).rows;
  for (const p of profiles) {
    const lu = localUsers.find((u) => u.id === p.id);
    if (!lu) continue;
    const cloudId = cloudByEmail.get(lu.email.toLowerCase());
    if (!cloudId) continue;

    const prefix = '/api/local/storage/object/avatars/';
    if (!String(p.avatar_url).startsWith(prefix)) continue;

    const relPath = String(p.avatar_url).slice(prefix.length);
    const localFile = path.join(UPLOADS_DIR, 'avatars', ...relPath.split('/'));
    if (!fs.existsSync(localFile)) continue;

    const cloudObjectPath = `${cloudId}/${path.basename(localFile)}`;
    const buf = fs.readFileSync(localFile);
    const { error: upErr } = await supabase.storage.from('avatars').upload(cloudObjectPath, buf, {
      contentType: guessMime(localFile),
      upsert: true,
    });
    if (upErr) {
      console.error(`Failed avatar upload for ${lu.email}:`, upErr.message);
      continue;
    }

    const { data: pub } = supabase.storage.from('avatars').getPublicUrl(cloudObjectPath);
    const { error: updErr } = await supabase
      .from('profiles')
      .update({ avatar_url: pub.publicUrl })
      .eq('id', cloudId);
    if (updErr) {
      console.error(`Failed avatar_url update for ${lu.email}:`, updErr.message);
    } else {
      console.log(`Synced avatar for ${lu.email} -> ${pub.publicUrl}`);
    }
  }

  // 2. Upload local answer attachments & rewrite answer.attachments
  const answers = (
    await localDb.query('SELECT id, author_id, attachments FROM public.answers WHERE jsonb_array_length(attachments) > 0')
  ).rows;
  for (const ans of answers) {
    const lu = localUsers.find((u) => u.id === ans.author_id);
    const cloudAuthorId = lu ? cloudByEmail.get(lu.email.toLowerCase()) : null;
    if (!cloudAuthorId) continue;

    const nextAttachments = [];
    let changed = false;
    for (const att of ans.attachments ?? []) {
      const prefix = '/api/local/storage/object/answer-attachments/';
      if (att.url && String(att.url).startsWith(prefix)) {
        const relPath = String(att.url).slice(prefix.length);
        const localFile = path.join(UPLOADS_DIR, 'answer-attachments', ...relPath.split('/'));
        if (fs.existsSync(localFile)) {
          const cloudObjectPath = `${cloudAuthorId}/${path.basename(localFile)}`;
          const buf = fs.readFileSync(localFile);
          const { error: upErr } = await supabase.storage
            .from('answer-attachments')
            .upload(cloudObjectPath, buf, {
              contentType: att.mimeType || guessMime(localFile),
              upsert: true,
            });
          if (!upErr) {
            const { data: pub } = supabase.storage
              .from('answer-attachments')
              .getPublicUrl(cloudObjectPath);
            nextAttachments.push({
              ...att,
              path: cloudObjectPath,
              url: pub.publicUrl,
            });
            changed = true;
            console.log(`Synced attachment ${att.name} -> ${pub.publicUrl}`);
            continue;
          } else {
            console.error(`Failed attachment upload ${att.name}:`, upErr.message);
          }
        }
      }
      nextAttachments.push(att);
    }

    if (changed) {
      const { error: ansErr } = await supabase
        .from('answers')
        .update({ attachments: nextAttachments })
        .eq('id', ans.id);
      if (ansErr) {
        console.error(`Failed updating answer ${ans.id}:`, ansErr.message);
      }
    }
  }

  await localDb.close();
  console.log('Storage sync complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
