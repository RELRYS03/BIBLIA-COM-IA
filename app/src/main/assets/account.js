const Account = (() => {
  let session = {user:null, google:false, ai:false, gemini:false};
  let activeOrigin = '';
  let token = '';
  let sequence = 0;
  let kind = 'login';
  let savedRefs = [];
  let memory = null;
  let checked = false;
  let connected = false;
  let pendingConsent = null;
  let googleBridge = '';
  let authInProgress = false;
  const pending = new Map();
  const services = {
    chatgpt:['ChatGPT','https://chatgpt.com/'], claude:['Claude','https://claude.ai/'],
    gemini:['Gemini','https://gemini.google.com/']
  };

  function origin() {
    if (!window.Device) return /^https?:$/.test(location.protocol) ? location.origin : '';
    return state.backendUrl || globalThis.BibleDefaultServer || '';
  }

  async function api(path, data, base=activeOrigin, auth=token) {
    if (!base) throw new Error('setup');
    let status, payload;
    if (window.Device?.api) {
      const id = String(++sequence);
      ({status,payload} = await new Promise((resolve,reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('unavailable')); }, 45000);
        pending.set(id, (response) => { clearTimeout(timer); resolve(response); });
        Device.api(base,`/api/${path}`,auth,id,data === undefined ? '' : JSON.stringify(data));
      }));
    } else {
      const response = await fetch(`/api/${path}`, data === undefined ? {cache:'no-store'} : {
        method:'POST', credentials:'same-origin', cache:'no-store',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
      });
      status = response.status;
      payload = await response.json().catch(() => ({}));
    }
    if (status < 200 || status >= 300) throw new Error(payload.error || 'unavailable');
    return payload;
  }

  function handle(id, result) {
    const receive = pending.get(id);
    if (!receive) return;
    pending.delete(id);
    const line = result.indexOf('\n');
    try { receive({status:Number(result.slice(0,line)),payload:JSON.parse(result.slice(line+1))}); }
    catch { receive({status:503,payload:{error:'unavailable'}}); }
  }

  function update() {
    if (['account','bible','chat','favorites','profile'].includes(route) && !overlay.childElementCount
        && !document.activeElement?.matches('input,textarea,select')) render();
  }

  async function check() {
    const base = origin();
    const prior = activeOrigin;
    activeOrigin = base;
    if (base !== prior) {
      session = {user:null, google:false, ai:false, gemini:false};
      savedRefs = [];
      memory = null;
      token = base && window.Device?.session ? Device.session(base) : '';
      resetOnlineChat();
    }
    if (!base) { checked = true; connected = false; update(); return; }
    try {
      const next = await api('session');
      if (base !== activeOrigin) return;
      if (session.user?.id !== next.user?.id) resetOnlineChat();
      session = next;
      connected = true;
      if (session.user) await Promise.allSettled([refreshLibrary(),refreshMemory()]);
    } catch {
      if (base !== activeOrigin) return;
      connected = false;
    }
    checked = true;
    update();
  }

  function message(error) {
    const key = error?.message;
    const text = {
      setup:local('Conecte o endereço do serviço para usar a conta.','Connect the service address to use an account.'),
      sign_in:local('Entre na sua conta para continuar.','Sign in to continue.'),
      username_taken:local('Esse nome de usuário já está em uso.','That username is already in use.'),
      credentials:local('Os dados de acesso não conferem.','Those credentials don’t match.'),
      invalid_input:local('Confira os dados e tente novamente.','Check the details and try again.'),
      quota:local('A cota gratuita da IA foi atingida. Tente amanhã ou continue no modo local.','The free AI quota was reached. Try tomorrow or continue in local mode.'),
      ai_unavailable:local('A IA online está indisponível agora.','Online AI is currently unavailable.'),
      gemini_unavailable:local('A Gemini está indisponível agora.','Gemini is currently unavailable.'),
      limited:local('Muitas tentativas. Aguarde alguns minutos.','Too many attempts. Wait a few minutes.'),
      expired:local('A conexão expirou. Tente novamente.','The connection expired. Try again.'),
      google_unavailable:local('O login com Google ainda precisa ser configurado.','Google sign-in still needs to be configured.'),
      library_full:local('Sua biblioteca na conta está cheia.','Your account library is full.')
    };
    return text[key] || local('Não foi possível conectar ao serviço.','Could not connect to the service.');
  }

  function view() {
    const heading = local('Minha conta','My account');
    const settings = `<div class="list card section">${entry('ai-providers',local('Opções de IA','AI options'),{glyph:'star'})}${entry('human-help',local('Preciso de ajuda humana','Get human support'),{glyph:'heart'})}${window.Device ? entry('configure-account',local('Endereço do serviço','Service address'),{glyph:'settings',sub:activeOrigin}) : ''}</div>`;
    if (session.user) {
      return layout(heading,`<div class="card gap"><h2>${esc(session.user.displayName)}</h2><p>${esc(local('Use esta conta e seus versículos salvos no site e no aplicativo.','Use this account and your saved verses on the website and in the app.'))}</p>${button('go',t('favorites'),{value:'favorites',cls:'secondary',glyph:'bookmark'})}${button('account-memory',local('Preferências da IA','AI preferences'),{cls:'secondary',glyph:'star'})}${button('account-logout',local('Sair','Sign out'),{cls:'secondary'})}${button('account-delete',local('Excluir conta','Delete account'),{cls:'small-action'})}</div>${settings}`);
    }
    if (!activeOrigin || !connected) {
      return layout(heading,`<div class="card gap"><h2>${esc(local('Conta da Bíblia','Bible account'))}</h2><p>${esc(!checked && activeOrigin ? t('loading') : local('O serviço de contas ainda precisa ser conectado neste ambiente. A Bíblia continua disponível.','The account service needs to be connected in this environment. The Bible is available now.'))}</p>${window.Device ? primary('configure-account',local('Conectar serviço','Connect service')) : primary('account-check',t('again'))}</div>${settings}`);
    }
    const labels = {login:t('signIn'),register:local('Criar conta','Create account'),recover:local('Recuperar conta','Recover account')};
    const signup = kind === 'register';
    const recovery = kind === 'recover';
    return layout(heading,`<div class="card gap"><h2>${esc(labels[kind])}</h2><form class="gap" data-form="account">
      <div><label for="account-user">${esc(local('Nome de usuário','Username'))}</label><input id="account-user" type="text" autocomplete="username" autocapitalize="none" name="username" pattern="[a-zA-Z0-9_]{3,32}" maxlength="32" required></div>
      ${recovery ? `<div><label for="recovery-code">${esc(local('Código de recuperação','Recovery code'))}</label><input id="recovery-code" name="recoveryCode" autocomplete="one-time-code" maxlength="32" pattern="[a-fA-F0-9]{32}" required></div>` : ''}
      <div><label for="account-password">${esc(recovery ? local('Nova senha','New password') : local('Senha','Password'))}</label><input id="account-password" name="password" type="password" autocomplete="${signup||recovery?'new-password':'current-password'}" minlength="12" maxlength="128" required></div>
      ${signup||recovery ? `<p class="hint">${esc(local('Use pelo menos 12 caracteres. Guarde o código de recuperação que aparecer.','Use at least 12 characters. Save the recovery code you receive.'))}</p>` : ''}
      <button class="primary" type="submit">${esc(labels[kind])}</button></form>
      ${kind !== 'login' ? button('account-kind',labels.login,{value:'login',cls:'secondary'}) : button('account-kind',labels.register,{value:'register',cls:'secondary'})}
      ${kind === 'login' ? button('account-kind',labels.recover,{value:'recover',cls:'small-action'}) : ''}
      ${kind !== 'recover' && session.google ? button('google-signin',local('Continuar com Google','Continue with Google'),{cls:'secondary'}) : ''}</div>${settings}`);
  }

  function configure() {
    sheet(local('Endereço do serviço','Service address'),`<p class="reading">${esc(local('Use o endereço HTTPS do servidor publicado da Bíblia com IA. Esse servidor cuida da conta, dos versículos salvos e do chat.','Use the HTTPS address of the deployed Bible AI service. It handles accounts, saved verses, and chat.'))}</p><form class="gap" data-form="account-server"><label for="server-url">URL HTTPS</label><input id="server-url" type="url" name="url" placeholder="https://…" value="${attr(origin())}" required><button class="primary" type="submit">${esc(t('save'))}</button></form>`);
  }

  async function setService(data) {
    let url;
    try { url = new URL(data.get('url').trim()); } catch { return notify(message(new Error('invalid_input'))); }
    if (url.protocol!=='https:' || url.username || url.password || url.pathname!=='/' || url.search || url.hash) {
      return notify(local('Digite apenas o endereço HTTPS, sem caminho.','Enter the HTTPS origin only, without a path.'));
    }
    try {
      const health = await api('health',undefined,url.origin,'');
      if (!health.ready) throw new Error('setup');
      if (activeOrigin && activeOrigin !== url.origin && session.user) await logout().catch(() => {});
      state.backendUrl=url.origin;
      save(); closeSheet(); await check();
    } catch (error) { notify(message(error)); }
  }

  async function complete(result) {
    if (window.Device && result.token) {
      token = result.token;
      if (!Device.saveSession(activeOrigin,token)) notify(local('A sessão será mantida apenas enquanto o app estiver aberto.','The session will last only while the app is open.'));
    }
    resetOnlineChat();
    session.user = result.user;
    savedRefs = [];
    await Promise.allSettled([refreshLibrary(),refreshMemory()]);
    kind = 'login';
    render();
    if (result.recoveryCode) {
      sheet(local('Guarde seu código','Save your code'),`<p class="reading">${esc(local('Guarde o código em um lugar seguro. Você precisará dele para recuperar a conta se esquecer a senha.','Save this code somewhere secure. You will need it to recover your account if you forget the password.'))}</p><p class="card recovery-code">${esc(result.recoveryCode)}</p>${primary('close',t('done'))}`);
    }
  }

  async function auth(data) {
    if (authInProgress) return;
    authInProgress = true;
    try { await complete(await api(kind,Object.fromEntries(data))); }
    catch (error) { notify(message(error)); }
    finally { authInProgress = false; }
  }

  async function refreshLibrary() {
    const id = session.user?.id;
    const base = activeOrigin;
    if (!id) return;
    const data = await api('library');
    if (id === session.user?.id && base === activeOrigin) savedRefs = data.favorites;
  }

  async function refreshMemory() {
    const id = session.user?.id;
    const base = activeOrigin;
    if (!id) return;
    const data = await api('memory');
    if (session.user?.id===id && activeOrigin===base) memory=BibleJourney.clean(data.preferences);
  }

  async function remember(preferences) {
    await api('memory',{preferences,consent:preferences!==null});
    await refreshMemory();
  }

  async function clearSession() {
    session.user = null;
    savedRefs = [];
    memory = null;
    token = '';
    if (window.Device?.saveSession) Device.saveSession(activeOrigin,'');
    resetOnlineChat();
    closeSheet(); render();
  }

  async function logout() { await api('logout',{}); await clearSession(); }

  async function startGoogle() {
    if (!window.Device) { location.assign('/api/google/begin'); return; }
    if (googleBridge) return;
    const base = activeOrigin;
    try {
      const {url,ticket} = await api('google/start',{});
      if (activeOrigin !== base || new URL(url).origin !== base) return;
      googleBridge = ticket;
      Device.external(url);
      sheet(local('Continuar com Google','Continue with Google'),`<p class="reading">${esc(local('Conclua o login no navegador e volte ao app.','Complete sign-in in the browser and return to the app.'))}</p>${primary('google-cancel',t('cancel'))}`);
      for (let attempt=0; attempt<198 && activeOrigin===base && googleBridge===ticket; attempt++) {
        await new Promise(resolve => setTimeout(resolve,3000));
        if (googleBridge!==ticket || activeOrigin!==base) return;
        const result = await api('google/poll',{ticket},base,'');
        if (!result.pending && googleBridge===ticket && activeOrigin===base) { closeSheet(); await complete(result); return; }
      }
    } catch (error) { notify(message(error)); }
    finally { googleBridge = ''; }
  }

  function providers() {
    sheet(local('Opções de IA','AI options'),`<p class="reading">${esc(local('O chat do app usa a IA online quando o servidor e a conta estão conectados. A Gemini pode explicar um versículo pelo leitor quando estiver disponível.','The in-app chat uses online AI when the server and your account are connected. Gemini can explain a verse from the reader when available.'))}</p><div class="list">${Object.entries(services).map(([id,[name]])=>entry('external-ai',local(`Abrir ${name}`,`Open ${name}`),{value:id,glyph:'star',sub:local('Abre o site oficial, com a sua conta desse serviço','Opens the official website with your account there')})).join('')}</div>${consented() ? button('revoke-ai',local('Desativar envio de mensagens à IA','Turn off sending messages to AI'),{cls:'small-action section'}) : ''}`);
  }

  function humanHelp() {
    sheet(local('Ajuda humana','Human support'),`<p class="reading">${esc(BibleSafety.messages[state.lang])}</p><div class="gap">
      ${button('dial-help','SAMU · 192',{value:'192',cls:'primary'})}${button('dial-help','CVV · 188',{value:'188',cls:'secondary'})}
      ${button('cvv-chat',local('Conversar no chat do CVV','Open CVV chat'),{cls:'secondary'})}</div>`);
  }

  function openExternal(url) {
    if (window.Device?.external) Device.external(url);
    else window.open(url,'_blank','noopener,noreferrer');
  }

  function consentKey() { return `${activeOrigin}/${session.user?.id || ''}`; }
  function consented() { return state.aiConsentFor === consentKey() && Boolean(session.user); }
  function askConsent(text) {
    pendingConsent = text;
    sheet(local('Usar a IA online','Use online AI'),`<p class="reading">${esc(local('Ao aceitar, sua mensagem e parte da conversa atual serão enviadas ao serviço de IA. Não inclua nomes, documentos ou dados que identifiquem alguém. Você pode continuar no modo local.','If you accept, your message and recent turns are sent to the AI service. Avoid including names, documents, or anything that identifies someone. You can continue in local mode.'))}</p><div class="gap">${primary('accept-ai',local('Aceitar e enviar','Accept and send'))}${button('local-chat',local('Usar resposta local','Use local response'),{cls:'secondary'})}</div>`);
  }

  const actions={
    'account-memory'() {
      const detail=memory ? BibleJourney.goals[memory.goal].labels[state.lang==='en'?1:0] : local('Nenhuma preferência guardada.','No preferences saved.');
      sheet(local('Preferências da IA','AI preferences'),`<p class="reading">${esc(detail)}</p><p class="reading">${esc(local('A IA pode lembrar o tema, as práticas e o ritmo que você escolheu. Seu desabafo não fica gravado na conta.','AI can remember the theme, practices, and pace you chose. Your personal writing is not stored in your account.'))}</p>${memory?primary('clear-memory',local('Apagar preferências','Clear preferences')):''}${button('custom',local('Editar em uma jornada','Edit in a journey'),{cls:'secondary wide section'})}`);
    },
    async 'clear-memory'() { try { await remember(null); delete state.journeyPreferences; save(); closeSheet(); notify(t('done')); } catch(error) { notify(message(error)); } },
    'account-check':check,
    'account-kind'(next) { kind=next; render(); },
    'configure-account':configure,
    'account-logout'() { return logout().catch(error=>notify(message(error))); },
    'account-delete'() { sheet(local('Excluir sua conta','Delete your account'),`<p class="reading">${esc(local('Isso apaga a conta e os versículos sincronizados do servidor.','This deletes the account and synced verses from the server.'))}</p>${primary('account-delete-confirm',local('Excluir conta','Delete account'))}`); },
    async 'account-delete-confirm'() { try { await api('delete',{confirm:true}); await clearSession(); } catch (error) { notify(message(error)); } },
    'google-signin':startGoogle,
    'google-cancel'() { googleBridge=''; closeSheet(); },
    'ai-providers':providers,
    'external-ai'(id) { if (services[id]) openExternal(services[id][1]); },
    'human-help':humanHelp,
    'dial-help'(number) {
      if (window.Device?.dial) Device.dial(number);
      else if (number==='188') location.href='tel:+55188?oai_link_source=model_response_hotline';
      else if (number==='192') location.href='tel:192';
    },
    'cvv-chat'() { openExternal('https://www.cvv.org.br/chat/?oai_link_source=model_response_hotline'); },
    'revoke-ai'() { state.aiConsentFor=''; save(); resetOnlineChat(); closeSheet(); render(); },
    'accept-ai'() { const text=pendingConsent; state.aiConsentFor=consentKey(); save(); closeSheet(); if(text) ask(text); pendingConsent=null; },
    'local-chat'() { const text=pendingConsent; closeSheet(); if(text) ask(text,false,true); pendingConsent=null; },
    async 'account-favorite'(value) {
      try {
        const ref=parsed(value);
        await api('library',{ref,saved:!savedRefs.some(item=>encoded(item)===value),language:state.version});
        await refreshLibrary();
        await selectVerse(ref);
      } catch (error) { notify(message(error)); }
    },
    async 'gemini-explain'(value) {
      const selected=parsed(value);
      const current=overlay.querySelector('.sheet');
      const progress=overlay.querySelector('#gemini-result');
      if (!progress || progress.dataset.busy==='true') return;
      progress.dataset.busy='true'; progress.textContent=t('loading');
      try { const out=await api('explain',{ref:selected,language:state.version}); if(current?.isConnected) progress.textContent=out.reply; }
      catch (error) { if(current?.isConnected) progress.textContent=message(error); }
      finally { delete progress.dataset.busy; }
    }
  };

  return {
    check, api, handle, view, message, remember, askConsent, consented, actions,
    forms:{account:auth,'account-server':setService},
    get user() { return session.user; }, get ai() { return Boolean(session.user && session.ai); },
    get gemini() { return Boolean(session.user && session.gemini); },
    get favorites() { return savedRefs; }, get memory() { return memory; }
  };
})();
