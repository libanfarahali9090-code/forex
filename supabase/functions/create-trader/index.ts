// Creates a trader account. The service role key exists only here, server side.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Current projects expose keys as JSON ({"default": "sb_..."}); older ones as a single string.
const key = (current: string, legacy: string) => {
  const value = Deno.env.get(current);
  return value ? (JSON.parse(value).default as string) : Deno.env.get(legacy)!;
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const authorization = req.headers.get('Authorization') ?? '';
  const caller = createClient(url, key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });

  const { data: user } = await caller.auth.getUser(authorization.replace(/^Bearer /i, ''));
  if (!user.user) return reply(401, { error: 'Sign in required' });
  const { data: isAdmin } = await caller.rpc('is_admin');
  if (isAdmin !== true) return reply(403, { error: 'Administrator access required' });

  const input = await req.json().catch(() => null);
  const email = String(input?.email ?? '').trim().toLowerCase();
  const password = String(input?.password ?? '');
  const fullName = String(input?.full_name ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { error: 'Enter a valid email address' });
  if (password.length < 10 || password.length > 72) return reply(400, { error: 'Password must be 10 to 72 characters' });
  if (!fullName || fullName.length > 120) return reply(400, { error: 'Full name is required (120 characters maximum)' });

  const admin = createClient(url, key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: created, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: fullName },
  });
  if (error || !created.user) return reply(400, { error: error?.message ?? 'Could not create account' });

  const { error: activateError } = await admin.from('profiles').update({ status: 'active' }).eq('id', created.user.id);
  if (activateError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return reply(500, { error: 'Could not activate the account' });
  }
  await admin.from('activity_logs').insert({
    actor_id: user.user.id, action: 'admin_create', entity: 'profiles', entity_id: created.user.id,
  });
  return reply(201, { id: created.user.id });
});
