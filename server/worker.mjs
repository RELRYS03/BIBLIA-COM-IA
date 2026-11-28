import '../app/src/main/assets/journey-data.js';
import { answer, crisisFor, explainWithGemini, personalizedJourney, readVerse, validReference } from './assistant.mjs';
import { google, googleConfigured } from './google.mjs';

const SESSION_SECONDS = 30 * 86400;
const AUTH_COOKIE = '__Host-bible_session';
const encoder = new TextEncoder();
const hex = bytes => Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
const now = () => Math.floor(Date.now() / 1000);
const tokenPattern = /^[a-f0-9]{64}$/;

export function randomToken(bytes = 32) {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function digest(value) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}

async function passwordHash(secret, value, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(`${value}\n${secret}`), 'PBKDF2', false, ['deriveBits']);
  const data = await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt:encoder.encode(salt), iterations:100000}, key, 256);
  return hex(new Uint8Array(data));
}

function validPassword(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 128;
}

function sameHash(actual, expected) {
  let mismatch = 0;
  for (let i = 0; i < 64; i++) mismatch |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}

export function json(value, status = 200, extra = {}) {
  return Response.json(value, {status, headers:{
    'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer', ...extra
  }});
}

export function cookie(name, value, age) {
  return `${name}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

export function readCookie(request, name) {
  return request.headers.get('Cookie')?.split(';').map(item => item.trim())
    .find(item => item.startsWith(`${name}=`))?.slice(name.length + 1) || '';
}

function clientToken(request) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    || readCookie(request, AUTH_COOKIE);
  return tokenPattern.test(token) ? token : '';
}

async function readBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw new Error('json_required');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('body_required');
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let size = 0;
  let text = '';
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) { await reader.cancel(); throw new Error('body_too_large'); }
    text += decoder.decode(value, {stream:true});
  }
  const result = JSON.parse(text + decoder.decode());
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('invalid_input');
  return result;
}

async function allow(env, scope, period, max) {
  const bucket = Math.floor(now() / period);
  const hit = await env.DB.prepare(`INSERT INTO limits(scope,bucket,count,expires) VALUES(?,?,1,?)
    ON CONFLICT(scope,bucket) DO UPDATE SET count=count+1 WHERE count<? RETURNING count`)
    .bind(scope, bucket, (bucket+1)*period, max).first();
  return Boolean(hit);
}

function publicAccount(account) {
  return {id:account.id, username:account.username, displayName:account.display_name || account.username};
}

async function current(env, request) {
  const token = clientToken(request);
  if (!token) return null;
  return env.DB.prepare(`SELECT a.id,a.username,a.display_name FROM sessions s JOIN accounts a ON a.id=s.account_id
    WHERE s.token_hash=? AND s.expires>?`).bind(await digest(token), now()).first();
}

async function mintSession(env, id, observedHash = null) {
  const token = randomToken();
  const hash = await digest(token);
  const result = await env.DB.prepare(`INSERT INTO sessions(token_hash,account_id,expires)
    SELECT ?,id,? FROM accounts WHERE id=? AND (? IS NULL OR password_hash=?)`)
    .bind(hash, now()+SESSION_SECONDS, id, observedHash, observedHash).run();
  return result.meta.changes === 1 ? token : null;
}

function sessionHeaders(token) {
  return {'Set-Cookie':cookie(AUTH_COOKIE, token, token ? SESSION_SECONDS : 0)};
}

function authResult(request, token, account, recoveryCode) {
  if (!token) return json({error:'credentials'}, 401);
  const result = { user:publicAccount(account) };
  if (recoveryCode) result.recoveryCode = recoveryCode;
  if (!request.headers.has('Origin') && request.headers.get('X-Bible-Client') === 'android') {
    return json({...result,token});
  }
  return json(result, 200, sessionHeaders(token));
}

async function authenticate(env, request, path, body) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const ipScope = await digest(`${env.AUTH_PEPPER}\nauth\n${ip}`);
  if (!await allow(env, ipScope, 900, 20)) return json({error:'limited'}, 429);
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  if (!/^[a-z0-9_]{3,32}$/.test(username) || username.startsWith('google_') || !validPassword(body.password)) {
    return json({error:'invalid_input'}, 400);
  }
  const account = await env.DB.prepare('SELECT * FROM accounts WHERE username=?').bind(username).first();
  if (path === 'register') {
    if (account) return json({error:'username_taken'}, 409);
    if (!await allow(env, `registration:${ipScope}`, 86400, 5)) return json({error:'limited'}, 429);
    const id = crypto.randomUUID();
    const salt = randomToken(16);
    const recoveryCode = randomToken(16);
    const hash = await passwordHash(env.AUTH_PEPPER, body.password, salt);
    const result = await env.DB.prepare(`INSERT INTO accounts(id,username,password_hash,salt,recovery_hash)
      VALUES(?,?,?,?,?) ON CONFLICT(username) DO NOTHING`).bind(id,username,hash,salt,await digest(recoveryCode)).run();
    if (!result.meta.changes) return json({error:'username_taken'}, 409);
    return authResult(request, await mintSession(env,id), {id,username}, recoveryCode);
  }
  if (path === 'recover') {
    const code = typeof body.recoveryCode === 'string' ? body.recoveryCode.trim().toLowerCase() : '';
    if (!account || account.google_subject || !/^[a-f0-9]{32}$/.test(code) || !sameHash(await digest(code),account.recovery_hash)) {
      return json({error:'credentials'}, 401);
    }
    const newCode = randomToken(16);
    const newSalt = randomToken(16);
    const newHash = await passwordHash(env.AUTH_PEPPER, body.password, newSalt);
    const result = await env.DB.batch([
      env.DB.prepare(`DELETE FROM sessions WHERE account_id=? AND EXISTS (
        SELECT 1 FROM accounts WHERE id=? AND recovery_hash=?)`).bind(account.id,account.id,account.recovery_hash),
      env.DB.prepare(`UPDATE accounts SET password_hash=?,salt=?,recovery_hash=? WHERE id=? AND recovery_hash=?`)
        .bind(newHash,newSalt,await digest(newCode),account.id,account.recovery_hash)
    ]);
    if (!result[1].meta.changes) return json({error:'credentials'}, 401);
    return authResult(request, await mintSession(env,account.id,newHash), account, newCode);
  }
  const actual = await passwordHash(env.AUTH_PEPPER, body.password, account?.salt || 'bible-chat-salt-for-unknown-users');
  if (!account || !sameHash(actual,account.password_hash)) return json({error:'credentials'}, 401);
  return authResult(request, await mintSession(env,account.id,account.password_hash), account);
}

async function accountChat(env, request, account, body, origin) {
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const language = body.language === 'en' ? 'en' : 'pt';
  if (!text || text.length > 500) return json({error:'invalid_input'}, 400);
  const urgent = crisisFor(text,language);
  if (urgent) return json(urgent);
  if (body.consent !== true) return json({error:'consent'}, 400);
  if (!env.AI) return json({error:'ai_unavailable'}, 503);
  if (!await allow(env, `ai:${account.id}`, 86400, 12) || !await allow(env, 'ai:global', 86400, 120)) {
    return json({error:'quota'}, 429);
  }
  const memoryRow = await env.DB.prepare('SELECT preferences FROM memories WHERE account_id=?').bind(account.id).first();
  const memory = memoryRow ? globalThis.BibleJourney.clean(JSON.parse(memoryRow.preferences)) : null;
  const context = Array.isArray(body.context) ? body.context.slice(-6).filter(item => item && ['user','assistant'].includes(item.role)
    && typeof item.content === 'string').map(item => ({role:item.role,content:item.content.slice(0,500)})) : [];
  try { return json(await answer(env, origin, language, text, context, memory)); }
  catch { return json({error:'ai_unavailable'}, 503); }
}

const googleHelpers = {sessionHeaders, authResult, mintSession, allow};

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.slice(5);
  if (path === 'health' && request.method === 'GET') return json({ ready:Boolean(env.DB && env.AUTH_PEPPER?.length >= 32) });
  if (!env.DB || !env.AUTH_PEPPER || env.AUTH_PEPPER.length < 32) return json({error:'setup'}, 503);
  const source = request.headers.get('Origin');
  if (source && source !== url.origin) return json({error:'origin'}, 403);
  let body = {};
  if (request.method === 'POST') {
    try { body = await readBody(request); } catch { return json({error:'invalid_input'}, 400); }
  }
  if (path.startsWith('google/')) return google(env,request,path,body,googleHelpers);
  if (path === 'session' && request.method === 'GET') {
    const account = await current(env,request);
    return json({user:account ? publicAccount(account) : null, google:googleConfigured(env) && env.PUBLIC_ORIGIN === url.origin, ai:Boolean(env.AI), gemini:Boolean(env.GEMINI_API_KEY)});
  }
  if (request.method === 'POST' && ['register','login','recover'].includes(path)) return authenticate(env,request,path,body);
  const account = await current(env,request);
  if (!account) return json({error:'sign_in'}, 401);
  if (path === 'logout' && request.method === 'POST') {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(clientToken(request))).run();
    return json({ok:true}, 200, sessionHeaders(''));
  }
  if (path === 'delete' && request.method === 'POST' && body.confirm === true) {
    await env.DB.prepare('DELETE FROM accounts WHERE id=?').bind(account.id).run();
    return json({ok:true}, 200, sessionHeaders(''));
  }
  if (path === 'library' && request.method === 'GET') {
    const {results} = await env.DB.prepare('SELECT reference FROM favorites WHERE account_id=? ORDER BY saved_at DESC')
      .bind(account.id).all();
    return json({favorites:results.map(row => JSON.parse(row.reference))});
  }
  if (path === 'library' && request.method === 'POST') {
    if (!validReference(body.ref) || typeof body.saved !== 'boolean') return json({error:'invalid_input'}, 400);
    const ref = JSON.stringify(body.ref);
    if (!body.saved) await env.DB.prepare('DELETE FROM favorites WHERE account_id=? AND reference=?').bind(account.id,ref).run();
    else {
      if (!await readVerse(env,url.origin,body.language === 'en' ? 'en' : 'pt',body.ref)) return json({error:'reference'}, 400);
      await env.DB.prepare(`INSERT INTO favorites(account_id,reference,saved_at)
        SELECT ?,?,? WHERE (SELECT count(*) FROM favorites WHERE account_id=?) < 500
        ON CONFLICT(account_id,reference) DO NOTHING`).bind(account.id,ref,now(),account.id).run();
      const saved = await env.DB.prepare('SELECT 1 AS found FROM favorites WHERE account_id=? AND reference=?').bind(account.id,ref).first();
      if (!saved) return json({error:'library_full'}, 409);
    }
    return json({ok:true});
  }
  if (path === 'memory' && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT preferences FROM memories WHERE account_id=?').bind(account.id).first();
    return json({preferences:row ? JSON.parse(row.preferences) : null});
  }
  if (path === 'memory' && request.method === 'POST') {
    if (body.preferences === null) await env.DB.prepare('DELETE FROM memories WHERE account_id=?').bind(account.id).run();
    else {
      const prefs = globalThis.BibleJourney.clean(body.preferences);
      if (!prefs || body.consent !== true) return json({error:'invalid_input'},400);
      await env.DB.prepare(`INSERT INTO memories(account_id,preferences) VALUES(?,?)
        ON CONFLICT(account_id) DO UPDATE SET preferences=excluded.preferences`).bind(account.id,JSON.stringify(prefs)).run();
    }
    return json({ok:true});
  }
  if (path === 'journey' && request.method === 'POST') {
    const profile = globalThis.BibleJourney.clean(body.preferences);
    const story = typeof body.story === 'string' ? body.story.trim() : '';
    const language = body.language === 'en' ? 'en' : 'pt';
    const urgent = crisisFor(story,language);
    if (urgent) return json(urgent);
    if (!profile || story.length>700 || body.consent!==true || ![7,14].includes(body.days)
      || !Number.isSafeInteger(body.offset) || body.offset<0 || !Number.isSafeInteger(body.offset+body.days)) return json({error:'invalid_input'},400);
    if (!await allow(env,`journey:${account.id}`,86400,4) || !await allow(env,'ai:global',86400,120)) return json({error:'quota'},429);
    return json(await personalizedJourney(env,url.origin,language,profile,story,body.offset,body.days));
  }
  if (path === 'chat' && request.method === 'POST') return accountChat(env,request,account,body,url.origin);
  if (path === 'explain' && request.method === 'POST') {
    if (!env.GEMINI_API_KEY) return json({error:'gemini_unavailable'},503);
    const language = body.language === 'en' ? 'en' : 'pt';
    const passage = await readVerse(env,url.origin,language,body.ref);
    if (!passage) return json({error:'reference'},400);
    if (!await allow(env, `gemini:${account.id}`, 86400, 10) || !await allow(env,'gemini:global',86400,80)) {
      return json({error:'quota'},429);
    }
    try { return json(await explainWithGemini(env,language,passage)); }
    catch { return json({error:'gemini_unavailable'},503); }
  }
  return json({error:'not_found'},404);
}

export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try { return await route(request,env); }
    catch { return json({error:'unavailable'},503); }
  },
  async scheduled(event, env) {
    const cutoff = now();
    await env.DB.batch(['sessions','limits','oauth_flows'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE expires<?`).bind(cutoff)));
  }
};
