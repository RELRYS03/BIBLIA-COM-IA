import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import worker from '../worker.mjs';

const migrations = await readFile(new URL('../migrations/0001.sql',import.meta.url),'utf8');
const assets = new URL('../../app/src/main/assets/',import.meta.url);
const origin = 'https://example.test';
const password = 'passphrase for testing 42';

function setup() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migrations);
  const db = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      const statement = (values) => ({
        bind: (...args) => statement(args),
        first: async () => stmt.get(...values) ?? null,
        all: async () => ({results:stmt.all(...values)}),
        run: async () => ({meta:stmt.run(...values)})
      });
      return statement([]);
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try { const results=[]; for (const stmt of statements) results.push(await stmt.run()); sqlite.exec('COMMIT'); return results; }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    }
  };
  const calls = [];
  const env = {
    DB:db, AUTH_PEPPER:'test-only-auth-pepper-test-only-123456',
    ASSETS:{async fetch(request) {
      const path = new URL(request.url).pathname;
      try { return new Response(await readFile(new URL(path.slice(1),assets))); }
      catch { return new Response(null,{status:404}); }
    }},
    AI:{async run(model,input) {
      calls.push({model,input});
      return {response:'Você pode ler com calma e conversar com alguém de confiança.'};
    }}
  };
  async function request(path, data, headers = {}) {
    const method = data===undefined?'GET':'POST';
    const response = await worker.fetch(new Request(`${origin}/api/${path}`,{method,headers:{
      ...(method==='POST'?{'Content-Type':'application/json'}:{}), ...headers
    },body:method==='POST'?JSON.stringify(data):undefined}),env);
    const body = response.headers.get('Content-Type')?.includes('application/json') ? await response.json() : await response.text();
    return {response,body,status:response.status};
  }
  const android = {'X-Bible-Client':'android'};
  const header = token => ({...android,Authorization:`Bearer ${token}`});
  async function register(username='ana_teste') {
    const result = await request('register',{username,password},android);
    assert.equal(result.status,200);
    assert.match(result.body.token,/^[a-f0-9]{64}$/);
    return result.body;
  }
  return {sqlite,env,request,register,header,calls};
}

const preferences = {goal:'direction',stage:'months',practices:['prayer','quiet'],minutes:10,version:'pt'};

test('a conta e a biblioteca são iguais no navegador e no app',async () => {
  const {request,register,header}=setup();
  const native=await register();
  const site=await request('login',{username:'ana_teste',password},{Origin:origin});
  assert.equal(site.status,200);
  assert.equal(site.body.user.id,native.user.id);
  assert.equal(site.body.token,undefined);
  const setCookie=site.response.headers.get('Set-Cookie');
  assert.match(setCookie,/Secure; HttpOnly/);
  const browser={Cookie:setCookie.split(';')[0],Origin:origin};
  const ref=['JHN',3,16];
  assert.equal((await request('library',{ref,saved:true},header(native.token))).status,200);
  assert.deepEqual((await request('library',undefined,browser)).body.favorites,[ref]);
  assert.equal((await request('library',{ref,saved:false},{...browser,Origin:'https://other.test'})).status,403);
  assert.equal((await request('library',{ref,saved:false},browser)).status,200);
  assert.deepEqual((await request('library',undefined,header(native.token))).body.favorites,[]);
});

test('recuperar a conta invalida as sessões anteriores',async () => {
  const {request,register,header}=setup();
  const native=await register();
  const recovered=await request('recover',{username:native.user.username,password:'another long secret phrase',recoveryCode:native.recoveryCode},{'X-Bible-Client':'android'});
  assert.equal(recovered.status,200);
  assert.notEqual(recovered.body.recoveryCode,native.recoveryCode);
  assert.equal((await request('library',undefined,header(native.token))).status,401);
  assert.equal((await request('session',undefined,header(recovered.body.token))).body.user.id,native.user.id);
});

test('o chat consulta referências e só usa preferências consentidas',async () => {
  const {request,register,header,calls}=setup();
  const a=await register(); const auth=header(a.token);
  assert.equal((await request('memory',{preferences},auth)).status,400);
  assert.equal((await request('memory',{preferences:{...preferences,story:'não salvar'},consent:true},auth)).status,200);
  assert.deepEqual((await request('memory',undefined,auth)).body.preferences,preferences);
  assert.equal((await request('chat',{text:'Leia 1 João 4:8',language:'pt'},auth)).status,400);
  const message=await request('chat',{text:'Leia 1 João 4:8',language:'pt',consent:true},auth);
  assert.equal(message.status,200);
  assert.deepEqual(message.body.passages[0].ref,['1JN',4,8]);
  const modelPrompt=calls[0].input.messages[0].content;
  assert.match(modelPrompt,/1 João 4:8/);
  assert.match(modelPrompt,/"goal":"direction"/);
  assert.doesNotMatch(modelPrompt,/não salvar/);
  assert.equal((await request('memory',{preferences:null},auth)).status,200);
  assert.equal((await request('memory',undefined,auth)).body.preferences,null);
});

test('o sinal de crise interrompe tanto o chat quanto a criação de jornada',async () => {
  const {request,register,header,calls}=setup();
  const auth=header((await register()).token);
  const concern='Tenho sentido medo e sinto que não mereço viver';
  const chat=await request('chat',{text:concern,language:'pt'},auth);
  const plan=await request('journey',{story:concern,language:'pt'},auth);
  assert.equal(chat.body.mode,'crisis');
  assert.equal(plan.body.mode,'crisis');
  assert.match(chat.body.reply,/apoio agora/);
  assert.equal(calls.length,0);
});

test('a jornada oferece 7 dias iniciais e novos trechos para uma extensão',async () => {
  const {env,request,register,header}=setup();
  const auth=header((await register()).token);
  delete env.AI;
  const initial=await request('journey',{preferences,days:7,offset:0,language:'pt',consent:true},auth);
  const continued=await request('journey',{preferences,days:14,offset:7,language:'pt',consent:true},auth);
  assert.equal(initial.body.days.length,7);
  assert.equal(continued.body.days.length,14);
  assert.equal(continued.body.mode,'local');
  assert.notDeepEqual(continued.body.days[0].ref,initial.body.days[0].ref);
  const next=await request('journey',{preferences:{...preferences,goal:'loss'},days:7,offset:0,language:'pt',consent:true},auth);
  assert.notEqual(next.body.title,initial.body.title);
  assert.notDeepEqual(next.body.days[0].ref,initial.body.days[0].ref);
});

test('a IA gera práticas usando apenas as referências verificadas',async () => {
  const {env,request,register,header}=setup();
  const auth=header((await register()).token);
  env.AI.run=async (model,input)=>{
    const data=JSON.parse(input.messages[1].content);
    assert.equal(data.sources.length,7);
    assert.equal(data.startingDay,8);
    assert.equal(data.note,'Quero criar tempo para ler.');
    return {response:JSON.stringify({title:'Ler com calma',days:Array.from({length:7},()=>({title:'Um pequeno passo',reflection:'Leia com tranquilidade.',action:'Escolha um momento do dia.'}))})};
  };
  const output=await request('journey',{preferences,days:7,offset:7,language:'pt',story:'Quero criar tempo para ler.',consent:true},auth);
  assert.equal(output.body.mode,'ai');
  assert.equal(output.body.days.length,7);
  assert.deepEqual(output.body.days.map(d=>d.ref),BibleJourney.journeyRefs(preferences,7,7));
});

test('a Gemini recebe só o texto público da passagem',async () => {
  const {env,request,register,header}=setup();
  const saved=globalThis.fetch;
  env.GEMINI_API_KEY='temporary-test-key';
  const a=await register();
  try {
    globalThis.fetch=async (url,options)=>{
      assert.match(url,/generativelanguage\.googleapis\.com/);
      assert.match(options.body,/João 3:16/);
      assert.doesNotMatch(options.body,/história particular|ana_teste/);
      return Response.json({candidates:[{content:{parts:[{text:'Explicação de teste.'}]}}]});
    };
    const explained=await request('explain',{ref:['JHN',3,16],story:'história particular'},header(a.token));
    assert.equal(explained.status,200);
    assert.equal(explained.body.mode,'gemini');
  } finally { globalThis.fetch=saved; }
});

test('login com Google usa estado, PKCE e ticket Android de uso único',async () => {
  const {env,request}=setup();
  const saved=globalThis.fetch;
  env.PUBLIC_ORIGIN=origin; env.GOOGLE_CLIENT_ID='test.apps.googleusercontent.com'; env.GOOGLE_CLIENT_SECRET='test-secret';
  try {
    globalThis.fetch=async (url,options)=>{
      if (String(url).includes('/token')) { assert.match(options.body.get('code_verifier'),/^[a-f0-9]{64}$/); return Response.json({access_token:'test-access'}); }
      assert.equal(options.headers.Authorization,'Bearer test-access');
      return Response.json({sub:'test-subject',name:'Conta de Teste'});
    };
    const headers={'X-Bible-Client':'android'};
    const started=await request('google/start',{},headers);
    const state=new URL(started.body.url).searchParams.get('state');
    const pending=await request('google/poll',{ticket:started.body.ticket},headers);
    assert.equal(pending.status,202);
    const begin=await request(`google/begin?state=${state}`);
    assert.equal(begin.status,302);
    assert.equal(new URL(begin.response.headers.get('Location')).searchParams.get('code_challenge_method'),'S256');
    const browser={Cookie:begin.response.headers.get('Set-Cookie').split(';')[0]};
    assert.equal((await request(`google/callback?code=test&state=${state}`)).status,400);
    assert.equal((await request(`google/callback?code=test&state=${state}`,undefined,browser)).status,200);
    const native=await request('google/poll',{ticket:started.body.ticket},headers);
    assert.equal(native.body.user.displayName,'Conta de Teste');
    assert.equal((await request('google/poll',{ticket:started.body.ticket},headers)).status,410);
  } finally { globalThis.fetch=saved; }
});
