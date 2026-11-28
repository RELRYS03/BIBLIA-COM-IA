import { cookie, digest, json, randomToken, readCookie } from './worker.mjs';

const stateCookie = '__Host-bible_google';
const statePattern = /^[a-f0-9]{64}$/;
const seconds = () => Math.floor(Date.now() / 1000);
const lifetime = 600;

export function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.PUBLIC_ORIGIN?.startsWith('https://'));
}

async function makeFlow(env, ticket = '') {
  const state = randomToken();
  const verifier = randomToken();
  await env.DB.prepare('INSERT INTO oauth_flows(state,verifier,ticket_hash,expires) VALUES(?,?,?,?)')
    .bind(state,verifier,ticket ? await digest(ticket) : null,seconds()+lifetime).run();
  return {state, verifier};
}

function browserResult(text, status = 200, headers = {}) {
  return new Response(text,{status,headers:{'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'no-store',
    'Referrer-Policy':'no-referrer', 'X-Content-Type-Options':'nosniff', ...headers}});
}

async function begin(env, request, url, helpers) {
  let flow;
  const state = url.searchParams.get('state');
  const ip = await digest(`${env.AUTH_PEPPER}\ngoogle\n${request.headers.get('CF-Connecting-IP') || 'local'}`);
  if (!await helpers.allow(env, ip, 600, 30)) return browserResult('Tente de novo em alguns minutos.',429);
  if (state) {
    if (!statePattern.test(state)) return browserResult('Conexão inválida.',400);
    flow = await env.DB.prepare('SELECT state,verifier FROM oauth_flows WHERE state=? AND expires>? AND ticket_hash IS NOT NULL AND account_id IS NULL')
      .bind(state,seconds()).first();
    if (!flow) return browserResult('Conexão expirada. Abra o aplicativo e tente de novo.',400);
  } else flow = await makeFlow(env);
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(flow.verifier)));
  const challenge = btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const destination = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  destination.search = new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID, redirect_uri:`${env.PUBLIC_ORIGIN}/api/google/callback`,
    response_type:'code', scope:'openid profile', state:flow.state, code_challenge:challenge, code_challenge_method:'S256', prompt:'select_account'});
  return browserResult('',302,{'Set-Cookie':cookie(stateCookie,flow.state,lifetime),Location:destination.href});
}

async function callback(env, request, url, helpers) {
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  const failure = () => browserResult('Não foi possível entrar com Google. Volte ao app ou site e tente novamente.',400,
    {'Set-Cookie':cookie(stateCookie,'',0)});
  if (!statePattern.test(state || '') || readCookie(request,stateCookie) !== state || !code || code.length > 2048) return failure();
  const flow = await env.DB.prepare('SELECT * FROM oauth_flows WHERE state=? AND expires>? AND account_id IS NULL')
    .bind(state,seconds()).first();
  if (!flow) return failure();
  const exchange = await fetch('https://oauth2.googleapis.com/token',{
    method:'POST', redirect:'error', headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({code, client_id:env.GOOGLE_CLIENT_ID, client_secret:env.GOOGLE_CLIENT_SECRET,
      redirect_uri:`${env.PUBLIC_ORIGIN}/api/google/callback`, grant_type:'authorization_code', code_verifier:flow.verifier})
  });
  if (!exchange.ok) return failure();
  const {access_token: token} = await exchange.json();
  if (typeof token !== 'string' || !token) return failure();
  const profile = await fetch('https://openidconnect.googleapis.com/v1/userinfo',{
    redirect:'error', headers:{Authorization:`Bearer ${token}`}
  });
  if (!profile.ok) return failure();
  const {sub, name} = await profile.json();
  if (typeof sub !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(sub)) return failure();
  const displayName = typeof name === 'string' ? name.trim().slice(0,64) : '';
  const id = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO accounts(id,username,password_hash,salt,recovery_hash,google_subject,display_name)
    VALUES(?,?,'','','',?,?) ON CONFLICT(google_subject) DO NOTHING`)
    .bind(id,`google_${randomToken(9)}`,sub,displayName).run();
  const account = await env.DB.prepare('SELECT id,username,display_name FROM accounts WHERE google_subject=?').bind(sub).first();
  if (!account) return failure();
  const headers = new Headers({'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'});
  headers.append('Set-Cookie',cookie(stateCookie,'',0));
  if (flow.ticket_hash) {
    await env.DB.prepare("UPDATE oauth_flows SET verifier='',account_id=? WHERE state=? AND account_id IS NULL")
      .bind(account.id,state).run();
    return new Response('Você pode voltar ao aplicativo para continuar.',{headers});
  }
  await env.DB.prepare('DELETE FROM oauth_flows WHERE state=?').bind(state).run();
  const session = await helpers.mintSession(env,account.id);
  if (!session) return failure();
  headers.append('Set-Cookie',helpers.sessionHeaders(session)['Set-Cookie']);
  headers.set('Location','/?account=1');
  return new Response(null,{status:302,headers});
}

export async function google(env, request, path, body, helpers) {
  const url = new URL(request.url);
  if (!googleConfigured(env) || env.PUBLIC_ORIGIN !== url.origin) return json({error:'google_unavailable'},503);
  if (path === 'google/start' && request.method === 'POST') {
    const ip = await digest(`${env.AUTH_PEPPER}\ngoogle_start\n${request.headers.get('CF-Connecting-IP') || 'local'}`);
    if (!await helpers.allow(env,ip,600,10)) return json({error:'limited'},429);
    const ticket = randomToken();
    const flow = await makeFlow(env,ticket);
    return json({url:`${url.origin}/api/google/begin?state=${flow.state}`,ticket});
  }
  if (path === 'google/begin' && request.method === 'GET') return begin(env,request,url,helpers);
  if (path === 'google/callback' && request.method === 'GET') return callback(env,request,url,helpers);
  if (path === 'google/poll' && request.method === 'POST') {
    if (typeof body.ticket !== 'string' || !statePattern.test(body.ticket)) return json({error:'invalid_input'},400);
    const hash = await digest(body.ticket);
    const flow = await env.DB.prepare('SELECT account_id FROM oauth_flows WHERE ticket_hash=? AND expires>?').bind(hash,seconds()).first();
    if (!flow) return json({error:'expired'},410);
    if (!flow.account_id) return json({pending:true},202);
    const claimed = await env.DB.prepare('DELETE FROM oauth_flows WHERE ticket_hash=? RETURNING account_id').bind(hash).first();
    if (!claimed) return json({error:'expired'},410);
    const account = await env.DB.prepare('SELECT id,username,display_name FROM accounts WHERE id=?').bind(claimed.account_id).first();
    return account ? helpers.authResult(request,await helpers.mintSession(env,account.id),account) : json({error:'credentials'},401);
  }
  return json({error:'not_found'},404);
}
