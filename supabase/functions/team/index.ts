// Paskyrų valdymas. Slaptas raktas lieka serveryje, naršyklė jo negauna.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default'], {
  auth: { persistSession: false, autoRefreshToken: false },
});
const cors = {
  'Access-Control-Allow-Origin': 'https://demo.emtmanager.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (o: unknown) => new Response(JSON.stringify(o), { headers: { ...cors, 'Content-Type': 'application/json' } });
const stop = (code: string) => { throw Object.assign(new Error(code), { code }); };
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

async function create(b: Record<string, unknown>, role: string, must_change: boolean) {
  const username = text(b.username, 60).toLowerCase(), name = text(b.name, 100), password = typeof b.password === 'string' ? b.password : '';
  if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) stop('bad_username');
  if (!name) stop('bad_name');
  if (password.length < 10 || password.length > 72) stop('bad_password');
  if (!['viewer', 'editor', 'admin'].includes(role)) stop('bad_role');
  const { data: taken } = await db.from('members').select('user_id').eq('username', username);
  if (taken?.length) stop('taken');
  const { error: e1 } = await db.from('invites').upsert({ username, name, role, must_change });
  if (e1) { console.error(e1.message); stop('server'); }
  const { error } = await db.auth.admin.createUser({ email: username + '@emt.invalid', password, email_confirm: true });
  if (error) {
    await db.from('invites').delete().eq('username', username);
    console.error(error.code, error.message);
    stop(error.code === 'weak_password' ? 'bad_password' : error.code === 'email_exists' ? 'taken' : 'server');
  }
  return username;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method !== 'POST') stop('bad_request');
    const b = await req.json().catch(() => stop('bad_request'));

    // Pirmasis administratorius: tik su vienkartiniu kodu ir tik kol nėra nė vienos paskyros
    if (b.action === 'setup') {
      const { count } = await db.from('members').select('user_id', { count: 'exact', head: true });
      if (count !== 0) stop('setup_done');
      const hash = await sha(text(b.code, 100));
      const { data: ok } = await db.from('setup_codes').delete().eq('hash', hash).select();
      if (!ok?.length) stop('bad_code');
      try { return reply({ username: await create(b, 'admin', false) }); }
      catch (e) { await db.from('setup_codes').upsert({ hash }); throw e; }
    }

    // Visa kita – tik prisijungusiam administratoriui
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    const { data: u } = token ? await db.auth.getUser(token) : { data: null };
    if (!u?.user) stop('denied');
    const { data: me } = await db.from('members').select('role').eq('user_id', u!.user!.id).maybeSingle();
    if (me?.role !== 'admin') stop('denied');

    if (b.action === 'create') return reply({ username: await create(b, text(b.role, 20), true) });

    const id = text(b.user_id, 40);
    const { data: target } = await db.from('members').select('user_id').eq('user_id', id).maybeSingle();
    if (!target) stop('not_found');
    if (id === u!.user!.id) stop('self');
    if (b.action === 'reset') {
      if (typeof b.password !== 'string' || b.password.length < 10 || b.password.length > 72) stop('bad_password');
      const { error } = await db.auth.admin.updateUserById(id, { password: b.password });
      if (error) { console.error(error.message); stop('server'); }
      await db.from('members').update({ must_change: true }).eq('user_id', id);
      return reply({ ok: true });
    }
    if (b.action === 'delete') {
      const { error } = await db.auth.admin.deleteUser(id);
      if (error) { console.error(error.message); stop('server'); }
      return reply({ ok: true });
    }
    stop('bad_request');
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (!code) console.error(e);
    return reply({ error: code || 'server' });
  }
});
