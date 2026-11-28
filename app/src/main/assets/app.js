'use strict';

const root = document.getElementById('root');
const overlay = document.getElementById('overlay');
const notice = document.getElementById('notice');
const storageKey = 'bible-chat-v1';
const preferredLanguage = navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
const defaults = {
  lang:preferredLanguage, version:preferredLanguage, onboarded:false, name:'', interests:[],
  reading:['PSA',23], favorites:{}, history:[], activities:{}, journals:{}, prayers:[],
  plans:{}, custom:null, threads:[], messages:[], size:18, rate:1, time:'08:00', reminder:false,
  art:0, endpoint:'', token:''
};
let state;
try { state = {...defaults, ...JSON.parse(localStorage.getItem(storageKey) || '{}')}; }
catch { state = {...defaults}; }
const accountReturn = !window.Device && new URLSearchParams(location.search).has('account');
if (accountReturn) history.replaceState(null,'',location.pathname);
let route = accountReturn ? 'account' : state.onboarded ? 'today' : 'onboard';
let stack = [];
let day = new Date();
let boardStep = 0;
let selectedRef = null;
let selectedPlan = null;
let planDay = 0;
let planTab = 'all';
let planType = '';
let selectedStory = 0;
let quizStep = 0;
let quizAnswer = null;
let quizScore = 0;
let month = new Date(day.getFullYear(), day.getMonth(), 1);
let renderId = 0;
let playing = null;
let waiting = false;
let onlineMessages = [];
let chatGeneration = 0;
let noticeTimer, searchTimer;
let sheetPreviousFocus = null;
const bookCache = new Map();
const wallArt = ['bg_serene_pastel.webp','bg_serene_bluea.webp','bg_lake_montains.jpg','bg_realistic_goldenhour.webp'];
const tabs = ['today','bible','chat','study','explore'];
const tabIcons = {today:'home',bible:'book',chat:'chat',study:'layers',explore:'compass'};
const iconPaths = {
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  book:'<path d="M12 7c-3-2-6-2.5-9-1.5v13c3-1 6-.5 9 1.5 3-2 6-2.5 9-1.5v-13c-3-1-6-.5-9 1.5Zm0 0v13"/>',
  chat:'<path d="M20 11.5c0 4.2-3.5 7.5-8 7.5-1 0-2.3-.2-3.2-.6L4 20l1.3-4A7 7 0 0 1 4 11.5C4 7.4 7.5 4 12 4s8 3.4 8 7.5Z"/><path d="M8 12h.1m3.9 0h.1m3.9 0h.1"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  back:'<path d="m15 5-7 7 7 7"/>',next:'<path d="m9 5 7 7-7 7"/>',down:'<path d="m6 9 6 6 6-6"/>',
  search:'<circle cx="10.5" cy="10.5" r="5.8"/><path d="m15.2 15.2 4.2 4.2"/>',
  more:'<path d="M5 12h.1m6.9 0h.1m6.9 0h.1"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
  star:'<path d="m12 2 1.7 6.3L20 10l-6.3 1.7L12 18l-1.7-6.3L4 10l6.3-1.7L12 2Zm6 13 1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z"/>',
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11v1a6 6 0 0 0 12 0v-1m-6 7v3m-3 0h6"/>',
  edit:'<path d="m15 5 4 4M4 20l4.5-1 11-11a2.6 2.6 0 0 0-4-4L4.5 15Z"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3-.7 2.6-2.3 1.3-2.6-.7L2.5 9l1.9 1.9v2.4l-1.9 1.9 1.9 2.8 2.6-.7 2.3 1.3L10 21h4l.7-2.4 2.3-1.3 2.6.7 1.9-2.8-1.9-1.9v-2.4L21.5 9l-1.9-2.8-2.6.7-2.3-1.3L14 3z"/>',
  send:'<path d="m4 11 16-7-7 16-2-7-7-2Zm7 2 4-4"/>',history:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  check:'<path d="m5 12 4 4L19 6"/>',share:'<path d="M9 12 16 7m-7 5 7 5"/><circle cx="6" cy="12" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="18" cy="18" r="2"/>',
  bookmark:'<path d="M6 4h12v16l-6-4-6 4V4Z"/>',heart:'<path d="m12 20-7-6.5C0 8.5 6 3 10 7l2 2 2-2c4-4 10 1.5 5 6.5L12 20Z"/>',
  play:'<path d="m8 5 12 7-12 7Z" fill="currentColor" stroke="none"/>',stop:'<path d="M8 5v14m8-14v14"/>',
  playNext:'<path d="m6 6 9 6-9 6Z" fill="currentColor" stroke="none"/><path d="M18 6v12"/>',
  playBack:'<path d="m18 6-9 6 9 6Z" fill="currentColor" stroke="none"/><path d="M6 6v12"/>',
  video:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  calendar:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m4 17 5-5 4 4 3-3 4 4"/><circle cx="15" cy="9" r="1"/>',
  bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3h4"/>',
  lock:'<rect x="6" y="10" width="12" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>'
};

function t(key) { return COPY[state.lang][key] ?? key; }
function local(pt, en) { return state.lang === 'pt' ? pt : en; }
function save() { localStorage.setItem(storageKey, JSON.stringify(state)); }
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function attr(value) { return esc(value); }
function icon(name, size='') {
  return `<svg aria-hidden="true" class="icon ${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] || iconPaths.star}</svg>`;
}
function button(action, label, options={}) {
  const {value='', cls='', glyph='', title='', extra=''} = options;
  return `<button type="button" data-action="${action}" data-value="${attr(value)}" class="${cls}"${title ? ` aria-label="${attr(title)}" title="${attr(title)}"` : ''} ${extra}>${glyph ? icon(glyph, label ? 'sm' : '') : ''}${esc(label)}</button>`;
}
function iconButton(action, glyph, label, value='') { return button(action, '', {glyph,value,title:label,cls:'icon-button'}); }
function primary(action, label, value='', cls='') { return button(action,label,{value,cls:`primary wide ${cls}`}); }
function section(title, action='', label='') {
  return `<div class="row between section"><h2>${esc(title)}</h2>${action ? button(action,label,{cls:'small-action'}) : ''}</div>`;
}
function entry(action, title, {value='', glyph='', sub='', art=''}={}) {
  return `<button type="button" class="list-button" data-action="${action}" data-value="${attr(value)}">${art ? `<img src="art/${art}" alt="">` : glyph ? icon(glyph) : ''}<span>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="tail">${icon('next','sm')}</span></button>`;
}
function empty(title=t('empty'), detail='') { return `<div class="empty"><h3>${esc(title)}</h3>${detail ? `<p>${esc(detail)}</p>` : ''}</div>`; }
function refLabel([code, chapter, verse], lang=state.lang) {
  const name = BOOKS[lang][BOOKS.codes.indexOf(code)] || code;
  return `${name} ${chapter}${verse ? `:${verse}` : ''}`;
}
function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
function fromDateKey(key) { const [y,m,d] = key.split('-').map(Number); return new Date(y,m-1,d); }
function dateFormat(date, options) { return new Intl.DateTimeFormat(state.lang === 'pt' ? 'pt-BR' : 'en-US',options).format(date); }
function dailyRef(date=day) {
  const ordinal = Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()) / 86400000);
  return DAILIES[((ordinal % DAILIES.length) + DAILIES.length) % DAILIES.length];
}
async function loadBook(code, version=state.version) {
  if (!BOOKS.codes.includes(code)) throw new Error('Unknown book');
  const cacheKey = `${version}:${code}`;
  if (!bookCache.has(cacheKey)) {
    const request = fetch(`data/${version}/${code}.json`).then(response => {
      if (!response.ok) throw new Error('Bible unavailable');
      return response.json();
    }).catch(error => { bookCache.delete(cacheKey); throw error; });
    bookCache.set(cacheKey, request);
  }
  return bookCache.get(cacheKey);
}
async function verseText([code,chapter,verse], version=state.version) {
  const book = await loadBook(code,version);
  return book[chapter]?.[verse] || '';
}
function encoded(ref) { return ref.join(','); }
function parsed(value) { const [code,chapter,verse] = value.split(','); return [code,+chapter,+verse].filter(Boolean); }
function isMarked(task, date=day) { return Boolean(state.activities[dateKey(date)]?.includes(task)); }
function mark(task, date=day) {
  const key = dateKey(date);
  const tasks = state.activities[key] || [];
  if (tasks.includes(task)) return;
  state.activities[key] = [...tasks,task];
  save();
}
function notify(text) {
  notice.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 2900);
}
function stopIfPageChanges(next) { if (playing && next !== route) stopSpeech(); }
function go(next) { if (next === route) return; stopIfPageChanges(next); stack.push(route); route=next; closeSheet(); render(); }
function tab(next) { stopIfPageChanges(next); stack=[]; route=next; closeSheet(); render(); }
function back() {
  if (overlay.childElementCount) { closeSheet(); return true; }
  if (route === 'onboard' && boardStep > 0) { boardStep--; render(); return true; }
  if (Journey.backStep()) return true;
  if (stack.length) { const next=stack.pop(); stopIfPageChanges(next); route=next; render(); return true; }
  if (route !== 'today' && route !== 'onboard') { tab('today'); return true; }
  return false;
}
window.appBack = back;
window.addEventListener('keydown', event => { if (event.key === 'Escape' && back()) event.preventDefault(); });
function sheet(title, html) {
  if (!overlay.childElementCount) sheetPreviousFocus = document.activeElement;
  root.inert = true;
  overlay.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-label="${attr(title)}"><div class="sheet-handle"></div><div class="row between sheet-title"><h2>${esc(title)}</h2>${iconButton('close','close',t('close'))}</div>${html}</div>`;
  overlay.querySelector('input,textarea,button')?.focus({preventScroll:true});
}
function closeSheet() {
  if (!overlay.childElementCount) return;
  overlay.replaceChildren();
  root.inert = false;
  if (sheetPreviousFocus?.isConnected) sheetPreviousFocus.focus({preventScroll:true});
  sheetPreviousFocus = null;
}
function header(title, tools='', subtitle='') {
  const main = tabs.includes(route);
  const initial = Array.from(state.name.trim())[0]?.toUpperCase() || 'A';
  const leading = main ? button('go',initial,{value:'profile',cls:'avatar',title:t('profile')}) : iconButton('back','back',t('back'));
  return `<header class="toolbar ${route === 'chat' ? 'chatbar' : ''}">${leading}<div class="spacer"><h1>${esc(title)}</h1>${subtitle ? `<div class="subtitle">${esc(subtitle)}</div>` : ''}</div>${tools}</header>`;
}
function bottom() {
  return `<nav class="bottom" aria-label="${attr(local('Navegação principal','Main navigation'))}">${tabs.map(name => button('tab', t(name === 'study' ? 'studyPlans' : name), {value:name,glyph:tabIcons[name],cls:route===name?'active':'',extra:route===name?'aria-current="page"':''})).join('')}</nav>`;
}
function layout(title, html, opts={}) {
  return `${header(title,opts.tools,opts.subtitle)}<main class="screen ${opts.cls || 'pad'}">${html}</main>${opts.footer || ''}${tabs.includes(route) ? bottom() : ''}`;
}
function todayPage() {
  const start = new Date(day);
  start.setDate(start.getDate() - (start.getDay()+6)%7);
  const week = Array.from({length:7},(_,i) => {
    const date = new Date(start); date.setDate(start.getDate()+i);
    const active = dateKey(date)===dateKey(day);
    return `<button class="${active?'selected':''}" data-action="day" data-value="${dateKey(date)}" aria-label="${attr(dateFormat(date,{dateStyle:'full'}))}"><small>${esc(dateFormat(date,{weekday:'short'}).replace('.',''))}</small><span>${date.getDate()}</span></button>`;
  }).join('');
  const tasks = [
    ['journal','edit',1,'linear-gradient(100deg,#ecf5e1,#dff0d2)'],
    ['yourVerse','book',1,'linear-gradient(120deg,#167c90,#094456)'],
    ['reflection','star',3,'linear-gradient(105deg,#dca5ef,#a571d0)'],
    ['myPrayer','heart',1,'linear-gradient(115deg,#654021,#25190f)'],
    ['trivia','layers',2,'#222426']
  ];
  const percent = tasks.filter(([name]) => isMarked(name)).length*20;
  const html = `<div class="week">${week}</div><div class="row between"><strong>${esc(t('progress'))}</strong><strong class="link">${percent}%</strong></div><div class="progress" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><i style="width:${percent}%"></i></div><div class="tasks">${tasks.map(([name,image,time,color]) => {
    const marked = isMarked(name);
    const verse = name === 'yourVerse' ? `<div class="task-verse"><h2 id="daily-preview">${esc(t('loading'))}</h2><p>${esc(refLabel(dailyRef()))}</p></div>` : '';
    return `<button class="task ${name}" style="--task:${color}" data-action="task" data-value="${name}"><span class="task-head">${icon(marked?'check':image,'sm')}<b>${esc(t(name))}</b><span class="time">· ${time} ${t('mint')}</span><span class="done">${marked ? esc(t('done')) : icon('down','sm')}</span></span>${verse}</button>`;
  }).join('')}</div>${section(t('explore'))}<div class="list card">${state.custom?entry('plan',local('Minha jornada personalizada','My personalized journey'),{value:'custom',glyph:'layers'}):entry('custom',local('Criar minha jornada','Create my journey'),{glyph:'layers'})}${entry('go',t('calendar'),{value:'calendar',glyph:'calendar'})}${entry('go',t('wallpaper'),{value:'wallpaper',glyph:'image'})}</div>`;
  return layout(t('today'),html,{subtitle:t('todaySub'),tools:iconButton('go','calendar',t('calendar'),'calendar')});
}
function onboardingPage() {
  const steps = [
    `<img class="logo" src="art/logo.png" alt="Bible Chat"><img class="cover" src="art/img_onboarding_overview_task_bg.webp" alt=""><h1 class="serif">${esc(t('welcome'))}</h1><p>${esc(t('welcomeSub'))}</p><div class="options">${primary('board-next',t('next'),'','gold')}${button('board-skip',t('skip'),{cls:'secondary'})}</div>`,
    `<img class="cover" src="art/img_journey_header.jpg" alt=""><h1 class="serif">${esc(t('enterName'))}</h1><form data-form="onboard-name" class="options"><input name="name" autocomplete="given-name" maxlength="36" placeholder="${attr(t('name'))}" aria-label="${attr(t('name'))}" value="${attr(state.name)}"><button class="primary gold" type="submit">${esc(t('next'))}</button></form>${button('board-skip',t('skip'),{cls:'secondary'})}`,
    `<h1 class="serif">${esc(t('interests'))}</h1><div class="options">${t('interestsList').map((item,i) => button('interest',item,{value:i,cls:'secondary interest',extra:`aria-pressed="${state.interests.includes(i)}"`})).join('')}${primary('board-skip',t('welcomeDone'),'','gold')}</div>`
  ];
  return `<main class="screen"><div class="onboarding">${steps[boardStep]}</div></main>`;
}
function readerPage() {
  const [code,chapter] = state.reading;
  const controls = `<div class="reader-footer"><div class="reader-controls">${button('books',refLabel([code,chapter]),{cls:'selector'})}${button('versions',state.version==='pt'?'BL':'WEB',{cls:'selector',title:t('versions')})}<div class="spacer"></div>${iconButton('audio-step','playBack',t('previousVerse'),'-1')}${iconButton('audio','play',t('play'))}${iconButton('audio-step','playNext',t('nextVerse'),'1')}</div></div>`;
  return layout(t('bible'),`<div id="reader-content">${empty(t('loading'))}</div>`,{tools:iconButton('search','search',t('search'))+iconButton('reader-options','more',t('settings')),cls:'pad reader',footer:controls});
}
async function fillReader(id) {
  const [code,chapter] = state.reading;
  try {
    const book = await loadBook(code);
    if (id!==renderId) return;
    const box = document.querySelector('#reader-content');
    const verses = book[chapter];
    if (!verses) throw new Error('Missing chapter');
    const label = code === 'PSA' && chapter === 23 ? local('Salmo de Davi','A psalm of David') : refLabel([code,chapter]);
    box.innerHTML = `<div class="reader-chapter-title">${esc(label)}</div><div style="font-size:${state.size}px">${Object.entries(verses).map(([number,text]) => {
      const key = encoded([code,chapter,number]);
      const display = code==='PSA' && chapter===23 && number==='1' ? text.replace(/^(Salmo de Davi|A Psalm by David)[:.]\s*/i,'') : text;
      return `<button class="verse-line ${state.favorites[key]?'saved':''}" data-action="verse" data-value="${key}" id="v-${number}"><sup>${number}</sup><span>${esc(display)}</span></button>`;
    }).join('')}</div><div class="row between section">${button('chapter-step',t('previous'),{value:-1,glyph:'back',cls:'secondary'})}${button('chapter-step',t('nextChapter'),{value:1,glyph:'next',cls:'secondary'})}</div>`;
    if (selectedRef?.[2]) document.querySelector(`#v-${selectedRef[2]}`)?.scrollIntoView({block:'center'});
    selectedRef=null;
  } catch {
    if (id===renderId) document.querySelector('#reader-content').innerHTML=`${empty(t('failure'))}${primary('render',t('again'))}`;
  }
}
function chatMessages() { return Account.ai ? onlineMessages : state.messages; }
function resetOnlineChat() { onlineMessages=[]; chatGeneration++; waiting=false; }
function chatPage() {
  const transcript = chatMessages();
  const html = !transcript.length ? `<div class="chat-empty"><h2>${esc(t('ask'))}</h2>${button('voice-prompt','',{glyph:'mic',title:local('Ditado','Dictation'),cls:'sun'})}${t('questions').map(q => button('ask',q,{value:q,glyph:'star',cls:'chip'})).join('')}</div>` : transcript.map(message => {
    const refs = message.passages || (message.ref ? [{ref:message.ref}] : []);
    return `<div class="bubble ${message.role}${message.error?' error':''}">${esc(message.text)}${refs.length ? `<div class="verse-links">${refs.map(({ref})=>button('read',refLabel(ref),{value:encoded(ref),cls:'small-action'})).join('')}</div>` : ''}${message.error ? button('retry-chat',t('again'),{cls:'small-action'}) : ''}${message.error && Account.ai ? button('retry-local',local('Responder no modo local','Answer in local mode'),{cls:'small-action'}) : ''}${message.urgent ? button('human-help',local('Ver opções de ajuda','See support options'),{cls:'small-action'}) : ''}</div>`;
  }).join('');
  const status = Account.ai ? local('IA online · cota gratuita','Online AI · free quota') : state.endpoint && window.Device ? t('remoteChat') : t('demoChat');
  const tools = iconButton('ai-providers','star',local('Opções de IA','AI options')) + (Account.ai ? '' : iconButton('chat-history','history',t('history'))) + iconButton('new-chat','edit',t('newChat'));
  const support = local('Apoio espiritual. Para questões de saúde, procure atendimento profissional.','Spiritual support. For health concerns, seek professional care.');
  const shortcuts = `<div class="support-note row between"><span>${esc(support)}</span>${button('human-help',local('Ajuda humana','Human support'),{cls:'small-action'})}</div>`;
  return layout(t('chat'),`${shortcuts}<div id="chat-log" class="chat-log" aria-live="polite">${html}${waiting ? `<div class="bubble assistant">${esc(t('loading'))}</div>` : ''}</div><div class="chat-mode">${esc(status)} ${!Account.user ? button('go',t('signIn'),{value:'account',cls:'link'}) : ''}</div><form class="composer" data-form="chat">${icon('star','sm')}<input name="question" aria-label="${attr(t('question'))}" maxlength="500" placeholder="${attr(t('question'))}" required><button class="icon-button" aria-label="${attr(t('send'))}" ${waiting?'disabled':''}>${icon('send')}</button></form>`,{tools,cls:'chat white'});
}
function tile(plan,full=false) {
  return `<button type="button" class="tile ${full?'full':''}" style="background-image:url(art/${plan.art})" data-action="plan" data-value="${plan.id}"><b>${plan.read.length} ${esc(t('days'))}</b><div><h3>${esc(plan[state.lang][0])}</h3><small>${esc(plan[state.lang][1])}</small></div></button>`;
}
function plansPage() {
  const catalog = [...PLANS,...(state.custom ? [state.custom] : [])];
  const filters = `<div class="tabstrip">${['all','library','completed'].map(id => button('plan-tab',t(id),{value:id,cls:`pill ${id===planTab?'active':''}`})).join('')}</div>`;
  let rows;
  if (planTab==='all' && !planType) {
    rows = `${section(t('studyPlans'),'study-only',local('Ver todos','See all'))}<div class="tiles">${PLANS.filter(p=>p.type==='study').slice(0,2).map(p=>tile(p)).join('')}</div>${section(t('readingPlans'),'reading-only',local('Ver todos','See all'))}<div class="tiles">${PLANS.filter(p=>p.type==='reading').map(p=>tile(p)).join('')}</div>${section(t('forYou'))}<div class="tiles">${tile(PLANS[4],true)}</div><div class="section">${primary('custom',t('custom'))}</div>`;
  } else {
    const filtered = catalog.filter(p => planTab==='all' ? p.type===planType : planTab==='library' ? Object.prototype.hasOwnProperty.call(state.plans,p.id) : (state.plans[p.id]?.length || 0)===p.read.length);
    rows = `${planType ? section(t(planType==='study'?'studyPlans':'readingPlans')) : ''}${filtered.length ? `<div class="tiles">${filtered.map(p=>tile(p)).join('')}</div>` : empty()}`;
  }
  return layout(t('study'),`${filters}${rows}<p class="hint">${esc(t('content'))}</p>`,{tools:iconButton('plan-search','search',t('search'))});
}
function planPage() {
  const plan = selectedPlan;
  const done = state.plans[plan.id] || [];
  const progress = Math.round(done.length/plan.read.length*100);
  const continuation=plan.id==='custom' && plan.details ? `<div class="section">${primary('journey-extend',local('Continuar por mais dias','Continue for more days'))}</div>` : '';
  return layout(t('study'),`<div class="center"><img class="cover" src="art/${plan.art}" alt=""><h2 class="serif">${esc(plan[state.lang][0])}</h2><p class="muted">${esc(plan[state.lang][1])}</p></div><div class="section"><p class="strong">${done.length} ${esc(t('of'))} ${plan.read.length} ${esc(t('days'))}</p><div class="progress"><i style="width:${progress}%"></i></div></div>${Object.prototype.hasOwnProperty.call(state.plans,plan.id)?'':primary('start-plan',t('startPlan'))}<div class="list card section">${plan.read.map((ref,i) => entry('plan-day',`${t('day')} ${i+1} · ${refLabel(ref)}`,{value:i,glyph:done.includes(i)?'check':'book'})).join('')}</div>${continuation}`);
}
function planDayPage() {
  const ref = selectedPlan.read[planDay];
  const done = state.plans[selectedPlan.id]?.includes(planDay);
  const custom = selectedPlan.details?.[planDay];
  const exercise = custom ? `<h2>${esc(custom.title)}</h2><p>${esc(custom.reflection)}</p><p>${esc(custom.action)}</p><p class="hint">${custom.minutes} ${esc(t('mint'))}</p>` : `<p>${esc(t('todayReflection'))}</p>`;
  return layout(`${t('day')} ${planDay+1}`,`<div class="gap"><div class="card serif-card"><div class="kicker">${esc(t('readText'))}</div><h2>${esc(refLabel(ref))}</h2><p id="passage" class="bodytext">${esc(t('loading'))}</p></div>${exercise}${button('read',t('readMore'),{value:encoded(ref),cls:'secondary',glyph:'book'})}${primary('mark-plan',t(done?'undoRead':'markRead'))}</div>`);
}
function explorePage() {
  return layout(t('explore'),`<div class="tiles">${[
    ['study',t('study'),'bg_lake_montains.jpg'],['watch',t('watch'),'bg_worship_1.webp'],['wallpaper',t('wallpaper'),'bg_serene_bluea.webp'],['prayers',t('prayers'),'img_prayer_background.webp'],['worship',t('worship'),'bg_worship_5.webp'],['calendar',t('calendar'),'img_journey_header.jpg']
  ].map(([id,title,art])=>`<button class="tile" data-action="${id==='study'?'tab':'go'}" data-value="${id}" style="background-image:url(art/${art})"><span></span><h3>${esc(title)}</h3></button>`).join('')}</div>`);
}
function profilePage() {
  const title=Account.user?.displayName || state.name || t('profile');
  return layout(t('profile'),`<div class="card"><h2>${esc(title)}</h2><p class="muted">${esc(t('local'))}</p></div><div class="list card section">${entry('go',t('favorites'),{glyph:'bookmark',value:'favorites'})}${entry('go',t('history'),{glyph:'history',value:'history'})}${entry('go',t('prayers'),{glyph:'heart',value:'prayers'})}${entry('go',t('settings'),{glyph:'settings',value:'settings'})}</div><div class="list card section">${entry('go',Account.user ? local('Minha conta','My account') : t('signIn'),{glyph:'lock',value:'account'})}${entry('service',t('subscription'),{glyph:'lock',value:'billing'})}</div>`);
}
function aboutPage() {
  return layout(t('about'),`<div class="card gap"><h2>Bible Chat · 1.1.0</h2><p>${esc(local('Reconstrução independente com conteúdo local.','Independent rebuild with local content.'))}</p><h3>Bíblia Livre</h3><p>© 2018 Diego Santos, Mario Sérgio e Marco Teles · CC BY 3.0 BR · ebible.org/Scriptures/porbr2018</p><h3>World English Bible</h3><p>${esc(local('Domínio público','Public domain'))} · ebible.org/Scriptures/eng-web</p><h3>${esc(local('Fontes tipográficas','Typefaces'))}</h3><p>Hanken Grotesk, Newsreader · SIL Open Font License 1.1</p></div>`);
}
function settingsPage() {
  return layout(t('settings'),`<div class="card gap"><form data-form="profile"><label for="profile-name">${esc(t('name'))}</label><input id="profile-name" name="name" maxlength="36" value="${attr(state.name)}"><div class="section">${button('save-profile',t('save'),{cls:'primary wide'})}</div></form><div><label>${esc(t('language'))}</label><div class="row">${button('lang',t('portuguese'),{value:'pt',cls:`pill ${state.lang==='pt'?'active':''}`})}${button('lang',t('english'),{value:'en',cls:`pill ${state.lang==='en'?'active':''}`})}</div></div></div><div class="list card section">${entry('go',t('reminders'),{value:'reminders',glyph:'bell'})}${entry('go',local('Minha conta','My account'),{value:'account',glyph:'lock'})}${entry('ai-providers',local('Opções de IA','AI options'),{glyph:'star'})}${window.Device ? entry('chat-endpoint',local('Servidor de chat personalizado','Custom chat server'),{glyph:'chat',sub:state.endpoint?t('remoteChat'):t('offline')}) : ''}${entry('go',t('support'),{value:'support',glyph:'lock'})}${entry('go',t('about'),{value:'about',glyph:'history'})}</div><p class="hint">Bible Chat · ${esc(local('Reconstrução independente','Independent rebuild'))} · 1.1.0</p>`);
}
function savedPage(history=false) {
  const items=history ? state.history.map(ref=>[encoded(ref),null]) : Object.entries(state.favorites).reverse();
  const list=items.length ? `<div class="list card">${items.map(([key,value]) => entry('read',refLabel(parsed(key)),{value:key,glyph:history?'history':'bookmark',sub:value?.note || value?.text})).join('')}</div>` : empty();
  const cloud=Account.favorites;
  const shared=!history && Account.user ? `${section(local('Na sua conta','In your account'))}${cloud.length ? `<div class="list card">${cloud.map(ref=>entry('read',refLabel(ref),{value:encoded(ref),glyph:'bookmark'})).join('')}</div>` : empty()}${section(t('local'))}` : '';
  return layout(t(history?'history':'favorites'),shared+list);
}
function prayerPage() {
  return layout(t('prayers'),`<div class="card prayer-box gap"><h2 class="serif">${esc(t('todayPrayer'))}</h2><p>${esc(t('defaultPrayer'))}</p>${button('speak-prayer',t('play'),{glyph:'play',cls:'secondary'})}</div><p class="pending-text">${esc(t('pendingPrayer'))}</p>${primary('prayer-edit',t('newPrayer'))}${section(local('Minhas orações','My prayers'))}${state.prayers.length ? `<div class="list card">${state.prayers.map(p=>entry('prayer-edit',p.text,{value:p.id,glyph:p.done?'check':'heart',sub:dateFormat(fromDateKey(p.date),{dateStyle:'medium'})})).join('')}</div>` : empty()}`);
}
function calendarPage() {
  const offset=(month.getDay()+6)%7;
  const count = new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const weekdays=Array.from({length:7},(_,i)=>dateFormat(new Date(2024,0,1+i),{weekday:'short'}));
  const days=Array.from({length:count},(_,i)=>{
    const key=dateKey(new Date(month.getFullYear(),month.getMonth(),i+1));
    return button('calendar-day',i+1,{value:key,cls:`${key===dateKey(day)?'selected':''} ${state.activities[key]?.length?'marked':''}`});
  }).join('');
  return layout(t('calendar'),`<div class="row between section">${iconButton('month','back',t('previous'),-1)}<h2>${esc(dateFormat(month,{month:'long',year:'numeric'}))}</h2>${iconButton('month','next',t('next'),1)}</div><div class="card calendar">${weekdays.map(name=>`<small>${esc(name)}</small>`).join('')}${'<span></span>'.repeat(offset)}${days}</div>`);
}
function quizPage() {
  if (quizStep>=QUIZ.length) return layout(t('trivia'),`<div class="card center gap"><h2>${esc(t('done'))}</h2><p>${quizScore}/${QUIZ.length}</p>${primary('quiz-again',t('again'))}</div>`);
  const q=QUIZ[quizStep];
  const [title,...answers]=q[state.lang];
  const order=answers.map((_,i)=>(i+quizStep+1)%answers.length);
  return layout(t('trivia'),`<div class="card gap"><p class="kicker">${quizStep+1} / ${QUIZ.length}</p><h2>${esc(title)}</h2>${order.map(i=>button('quiz-answer',answers[i],{value:i,cls:`secondary question ${quizAnswer!==null?(i===0?'good':i===quizAnswer?'bad':''):''}`,extra:quizAnswer!==null?'disabled':''})).join('')}${quizAnswer!==null?`<p>${esc(t(quizAnswer===0?'answerGood':'answerBad'))}</p>${button('read',refLabel(q.ref),{value:encoded(q.ref),cls:'secondary',glyph:'book'})}${primary('quiz-next',t('next'))}`:''}</div>`);
}
function wallpaperPage() {
  const art=wallArt[state.art] || wallArt[0];
  return layout(t('wallpaper'),`<div class="gap"><div class="wallpaper" style="background-image:linear-gradient(#0d1e1c33,#101b18a0),url(art/${art})"><div><p id="passage">${esc(t('loading'))}</p><small>${esc(refLabel(dailyRef()))}</small></div></div><div class="tiles">${wallArt.map((image,i)=>`<button class="mini ${i===state.art?'active':''}" style="background-image:url(art/${image})" data-action="wall-art" data-value="${i}" aria-label="${esc(t('wallpaper'))} ${i+1}"></button>`).join('')}</div>${primary('wallpaper-apply',t('wallSet'))}</div>`);
}
function watchPage() {
  const [first,...rest] = STORIES;
  return layout(t('watch'),`${section(local('Série em destaque','Featured series'))}<button class="tile full wide" style="background-image:url(art/${first.art})" data-action="story" data-value="0"><span></span><h3>${esc(first[state.lang][0])}</h3></button>${section(local('Histórias bíblicas','Biblical stories'))}<div class="list card">${rest.map((story,i)=>entry('story',story[state.lang][0],{art:story.art,value:i+1,sub:story[state.lang][1]})).join('')}</div><p class="pending-text">${esc(t('pendingVideo'))}</p>`);
}
function storyPage() {
  const story=STORIES[selectedStory];
  return layout(t('watch'),`<div class="hero" style="background-image:url(art/${story.art})"><h2>${esc(story[state.lang][0])}</h2><p>${esc(story[state.lang][1])}</p></div><p class="pending-text">${esc(t('pendingVideo'))}</p>${primary('read',t('read'),encoded(story.ref))}`);
}
function worshipPage() {
  return layout(t('worship'),`<div class="hero" style="background-image:url(art/bg_worship_5.webp)"><h2>${esc(local('Um momento de paz','A moment of peace'))}</h2></div><div class="card section gap"><p class="hint">${esc(t('content'))}</p><p>${esc(t('todayReflection'))}</p><p id="passage">${esc(t('loading'))}</p>${primary('speak-worship',t('play'))}${button('stop-speech',t('stop'),{cls:'secondary',glyph:'stop'})}</div>`);
}
function reminderPage() {
  return layout(t('reminders'),`<form class="card gap" data-form="reminder"><label for="reminder-time">${esc(t('hours'))}</label><input id="reminder-time" name="time" type="time" value="${attr(state.time)}" required><button class="primary" type="submit">${esc(t('enable'))}</button>${state.reminder?button('reminder-cancel',t('disable'),{cls:'secondary'}):''}<p class="hint">${esc(state.reminder ? local('Lembrete programado.','Reminder scheduled.') : local('Receba uma notificação local.','Receive a local notification.'))}</p></form>`);
}
function supportPage() {
  const items = [
    ['billing',t('subscription')],['community',local('Comunidade e orações ao vivo','Community and live prayer')],
    ['video',t('watch')],['media',local('Áudio e meditação originais','Original audio and meditation')],
    ['widgets',local('Widgets e papel de parede animado','Widgets and live wallpaper')],['sync',local('Sincronização e recomendações','Sync and recommendations')]
  ];
  return layout(t('support'),`<div class="list card">${items.map(([key,title])=>entry('service',title,{value:key,glyph:'lock'})).join('')}</div>`);
}
function render() {
  const id=++renderId;
  window.Device?.journeyTheme?.(route==='journey');
  document.documentElement.lang = state.lang==='pt'?'pt-BR':'en';
  const pages = {onboard:onboardingPage,today:todayPage,bible:readerPage,chat:chatPage,study:plansPage,plan:planPage,planDay:planDayPage,explore:explorePage,profile:profilePage,account:Account.view,journey:Journey.view,settings:settingsPage,favorites:savedPage,history:()=>savedPage(true),prayers:prayerPage,calendar:calendarPage,quiz:quizPage,wallpaper:wallpaperPage,watch:watchPage,story:storyPage,worship:worshipPage,reminders:reminderPage,support:supportPage,about:aboutPage};
  root.innerHTML = pages[route]();
  if (route==='bible') fillReader(id);
  if (route==='chat') { const log=document.querySelector('#chat-log'); log.scrollTop=log.scrollHeight; }
  const passage = document.querySelector('#passage, #daily-preview');
  if (passage) verseText(route==='planDay'?selectedPlan.read[planDay]:dailyRef()).then(text=>{
    if(id===renderId) passage.textContent=text || t('failure');
  }).catch(()=>{ if(id===renderId) passage.textContent=t('failure'); });
}

function bookSheet(testament=state.reading[0] && BOOKS.codes.indexOf(state.reading[0])<39 ? 0 : 1) {
  const indices = testament===0 ? [0,39] : [39,66];
  const tabs = `<div class="tabstrip">${[0,1].map(i=>button('testament',t(`testament${i+1}`),{value:i,cls:`pill ${testament===i?'active':''}`})).join('')}</div>`;
  sheet(t('books'),tabs+`<div class="list">${BOOKS.codes.slice(...indices).map(code=>entry('chapters',BOOKS[state.lang][BOOKS.codes.indexOf(code)],{value:code,glyph:'book'})).join('')}</div>`);
}
async function chapterSheet(code) {
  try {
    const data=await loadBook(code);
    sheet(BOOKS[state.lang][BOOKS.codes.indexOf(code)],`<div class="chapters">${Object.keys(data).map(chapter=>button('read',chapter,{value:encoded([code,chapter]),cls:state.reading[0]===code && state.reading[1]===+chapter?'current':''})).join('')}</div>`);
  } catch { notify(t('failure')); }
}
function versionSheet() {
  sheet(t('versions'),`<div class="list">${entry('version','Bíblia Livre (BL)',{value:'pt',glyph:state.version==='pt'?'check':'book',sub:'Português · CC BY 3.0 BR'})}${entry('version','World English Bible (WEB)',{value:'en',glyph:state.version==='en'?'check':'book',sub:'English · Public domain'})}</div>`);
}
function readerOptions() {
  sheet(t('settings'),`<div class="list">${entry('books',t('books'),{glyph:'book'})}${entry('versions',t('versions'),{glyph:'layers'})}${entry('go',t('favorites'),{value:'favorites',glyph:'bookmark'})}${entry('go',t('history'),{value:'history',glyph:'history'})}</div><label for="reader-size">${esc(t('font'))}</label><input type="range" id="reader-size" min="14" max="28" value="${state.size}"><label for="reader-rate">${esc(local('Velocidade da leitura','Reading speed'))}</label><select id="reader-rate">${[.75,1,1.25,1.5].map(rate=>`<option value="${rate}" ${rate===state.rate?'selected':''}>${rate}×</option>`).join('')}</select>`);
}
async function selectVerse(ref) {
  try {
    const text=await verseText(ref);
    if (!text) throw new Error('Missing verse');
    const key=encoded(ref);
    const saved=state.favorites[key];
    const cloudSaved=Account.favorites.some(item=>encoded(item)===key);
    const cloudAction=Account.user ? button('account-favorite',cloudSaved ? local('Remover da conta','Remove from account') : local('Salvar na conta','Save to account'),{value:key,cls:'secondary wide section',glyph:'bookmark'}) : '';
    const gemini=Account.gemini ? `<div class="section">${button('gemini-explain',local('Explicar com Gemini','Explain with Gemini'),{value:key,cls:'secondary wide',glyph:'star'})}<p class="gemini-result" id="gemini-result" role="status"></p></div>` : '';
    sheet(refLabel(ref),`<p class="reading">${esc(text)}</p><form class="gap" data-form="verse-note" data-ref="${key}"><label for="verse-note">${esc(t('note'))}</label><textarea id="verse-note" name="note" maxlength="500">${esc(saved?.note || '')}</textarea><button class="primary" type="submit">${esc(saved?t('savedNote'):t('save'))}</button></form><div class="row section">${button('share-verse',t('share'),{value:key,cls:'secondary',glyph:'share'})}${button('speak-verse',t('play'),{value:key,cls:'secondary',glyph:'play'})}</div>${saved?button('remove-verse',local('Remover dos salvos','Remove from saved'),{value:key,cls:'small-action section'}):''}${cloudAction}${gemini}`);
  } catch { notify(t('failure')); }
}
function read(ref) {
  stopSpeech();
  state.reading=ref.slice(0,2);
  selectedRef=ref;
  const key=encoded(state.reading);
  state.history=[state.reading,...state.history.filter(item=>encoded(item)!==key)].slice(0,35);
  save();
  closeSheet();
  if(route==='bible') render(); else go('bible');
}
async function stepChapter(amount) {
  const [code, chapter]=state.reading;
  const book=await loadBook(code);
  if (book[chapter+amount]) return read([code,chapter+amount]);
  const next=BOOKS.codes[BOOKS.codes.indexOf(code)+amount];
  if (!next) return notify(local('Fim da Bíblia.','End of the Bible.'));
  const chapters=await loadBook(next);
  read([next,amount>0?1:+Object.keys(chapters).at(-1)]);
}
function normalize(text) { return text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').trim(); }
function parseReference(query) {
  const match=normalize(query).match(/^(.+?)\s*(\d{1,3})(?::(\d{1,3}))?$/);
  if (!match) return null;
  const [_,name,chapter,verse]=match;
  const index=BOOKS.codes.findIndex((code,i)=>normalize(code)===name || normalize(BOOKS.pt[i])===name || normalize(BOOKS.en[i])===name);
  return index<0?null:[BOOKS.codes[index],+chapter,...(verse?[+verse]:[])];
}
function searchSheet(kind) {
  const placeholder=kind==='bible'?t('findVerse'):t('searchPlaceholder');
  sheet(t('search'),`<input id="search-input" type="search" data-kind="${kind}" placeholder="${attr(placeholder)}" aria-label="${attr(placeholder)}"><div id="search-results" class="list section" aria-live="polite"></div>`);
  overlay.querySelector('#search-input').focus();
  search('');
}
async function search(query) {
  const input=overlay.querySelector('#search-input');
  const out=overlay.querySelector('#search-results');
  if (!input || !out) return;
  const needle=normalize(query);
  if (input.dataset.kind==='plans') {
    const hits=[...PLANS,...(state.custom?[state.custom]:[])].filter(plan=>normalize(plan[state.lang].join(' ')).includes(needle));
    out.innerHTML=hits.length?hits.map(p=>entry('plan',p[state.lang][0],{value:p.id,art:p.art,sub:p[state.lang][1]})).join(''):empty(t('noResults'));
    return;
  }
  const reference=parseReference(needle);
  if (!reference) {
    const books=BOOKS.codes.filter((code,i)=>normalize(BOOKS[state.lang][i]).includes(needle) || normalize(code)===needle);
    if (!needle || books.length) {
      out.innerHTML=books.map(code=>entry('chapters',BOOKS[state.lang][BOOKS.codes.indexOf(code)],{value:code,glyph:'book'})).join('');
      return;
    }
  }
  if (needle.length<3) { out.innerHTML=empty(t('noResults')); return; }
  out.innerHTML=empty(t('loading'));
  try {
    let results=[];
    if (reference) {
      const [code,chapter,verse]=reference;
      const book=await loadBook(code);
      if (book[chapter] && (!verse || book[chapter][verse])) results=[[reference,book[chapter][verse] || '']];
    } else {
      const data=await Promise.all(BOOKS.codes.map(code=>loadBook(code)));
      outer: for (let index=0; index<data.length; index++) {
        for (const [chapter, verses] of Object.entries(data[index])) {
          for (const [verse,text] of Object.entries(verses)) {
            if (normalize(text).includes(needle)) results.push([[BOOKS.codes[index],+chapter,+verse],text]);
            if (results.length>=25) break outer;
          }
        }
      }
    }
    if (!out.isConnected || normalize(input.value)!==needle) return;
    out.innerHTML=results.length?results.map(([ref,text])=>entry('read',refLabel(ref),{value:encoded(ref),glyph:'book',sub:text})).join(''):empty(t('noResults'));
  } catch { if (out.isConnected && normalize(input.value)===needle) out.innerHTML=empty(t('failure')); }
}
async function shareVerse(ref) {
  const verse=await verseText(ref);
  const text=`${verse}\n${refLabel(ref)}`;
  if (window.Device) Device.share(text);
  else if (navigator.share) await navigator.share({text}).catch(()=>{});
  else if (navigator.clipboard) { await navigator.clipboard.writeText(text); notify(local('Copiado.','Copied.')); }
}
let speechId=0;
function stopSpeech() {
  playing=null;
  speechId++;
  if (window.Device) Device.stop();
  else window.speechSynthesis?.cancel();
  refreshAudio();
}
function refreshAudio() {
  const control=document.querySelector('[data-action="audio"]');
  if (!control) return;
  control.innerHTML=icon(playing?'stop':'play');
  control.setAttribute('title',t(playing?'stop':'play'));
  control.setAttribute('aria-label',t(playing?'stop':'play'));
}
function speak(text, lang=state.version, continuation=null) {
  const id=String(++speechId);
  const language=lang==='pt'?'pt-BR':'en-US';
  const old=playing;
  playing={id,continuation,ref:old?.ref};
  refreshAudio();
  if (window.Device) Device.say(text,language,id,state.rate);
  else if (window.speechSynthesis) {
    speechSynthesis.cancel();
    const message=new SpeechSynthesisUtterance(text);
    message.lang=language;
    message.rate=state.rate;
    message.onend=()=>window.nativeEvent('speech','done',id);
    message.onerror=()=>window.nativeEvent('speech','error',id);
    speechSynthesis.speak(message);
  } else window.nativeEvent('speech','unavailable',id);
}
async function audioAt(verse) {
  const [code,chapter]=state.reading;
  const version=state.version;
  const request=++speechId;
  const book=await loadBook(code,version);
  if (speechId!==request || route!=='bible' || state.version!==version) return;
  const numbered=Object.keys(book[chapter] || {}).map(Number);
  const index=numbered.indexOf(verse);
  if(index<0) return stopSpeech();
  const next=numbered[index+1];
  const ref=[code,chapter,verse];
  playing={ref};
  document.querySelector(`#v-${verse}`)?.scrollIntoView({behavior:'smooth',block:'center'});
  speak(book[chapter][verse],version,next?()=>audioAt(next):null);
}
async function audioChange(value) {
  const [code,chapter]=state.reading;
  const book=await loadBook(code);
  const numbers=Object.keys(book[chapter]).map(Number);
  const index=playing?.ref ? numbers.indexOf(playing.ref[2])+value : 0;
  if (numbers[index]) audioAt(numbers[index]);
  else stopSpeech();
}
function voicePrompt() {
  if (window.Device) { Device.dictate(state.lang==='pt'?'pt-BR':'en-US'); return; }
  const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) { notify(t('deviceOnly')); return; }
  const recognition=new Recognition();
  recognition.lang=state.lang==='pt'?'pt-BR':'en-US';
  recognition.onresult=event=>putDictation(event.results[0][0].transcript);
  recognition.onerror=()=>notify(local('Ditado indisponível.','Dictation unavailable.'));
  recognition.start();
}
function putDictation(text) {
  const input=root.querySelector('input[name="question"]');
  if (!input) return;
  input.value=text.slice(0,500);
  input.focus();
}

function replaceMessages(messages) {
  if(Account.ai) onlineMessages = messages.slice(-30);
  else { state.messages = messages.slice(-100); save(); }
  if(route==='chat') render();
}
function addMessage(message) { replaceMessages([...chatMessages(),message]); }
async function ask(text, retry=false, forceLocal=false) {
  const question=text.trim().slice(0,500);
  if(!question || waiting) return;
  const urgent=BibleSafety.urgent(question);
  if (!urgent && Account.ai && !forceLocal && !Account.consented()) { Account.askConsent(question); return; }
  const context=chatMessages().filter(message=>!message.error && !message.urgent && !message.local && !BibleSafety.urgent(message.text))
    .slice(0,retry?-1:undefined).slice(-6).map(({role,text})=>({role,content:text}));
  waiting=true;
  const generation=chatGeneration;
  if (retry) replaceMessages(chatMessages().filter((message,i,all)=>i!==all.length-1 || !message.error));
  else addMessage({role:'user',text:question,local:forceLocal,urgent});
  if (urgent) {
    waiting=false;
    addMessage({role:'assistant',text:BibleSafety.messages[state.lang],urgent:true});
    return;
  }
  if (Account.ai && !forceLocal) {
    try {
      const result=await Account.api('chat',{text:question,language:state.lang,context,consent:true});
      if (generation!==chatGeneration) return;
      waiting=false;
      addMessage({role:'assistant',text:result.reply,passages:result.passages,urgent:result.mode==='crisis'});
    } catch(error) {
      if(generation!==chatGeneration) return;
      waiting=false;
      addMessage({role:'assistant',text:Account.message(error),error:true});
    }
    return;
  }
  if(!forceLocal && state.endpoint && window.Device) {
    Device.ask(state.endpoint,state.token,JSON.stringify({language:state.lang,messages:[...context,{role:'user',content:question}]}));
    return;
  }
  try {
    const reference=parseReference(question);
    const topic=TOPICS.find(item=>item.match.test(question.toLowerCase()));
    const ref=reference || topic?.ref || dailyRef(new Date());
    const passage=ref.length===3 ? await verseText(ref) : '';
    const reply=topic?.[state.lang] || (reference
      ? local('Aqui está a referência solicitada.','Here is the requested reference.')
      : local('Posso sugerir uma leitura sobre oração, ansiedade, perdão, esperança ou salmos. Também aceito uma referência como João 3:16.','I can suggest a reading on prayer, anxiety, forgiveness, hope, or psalms. You can also enter a reference such as John 3:16.'));
    if(generation!==chatGeneration) return;
    waiting=false;
    addMessage({role:'assistant',text:(Account.ai ? `${t('offline')}\n` : '') + (passage?`${reply}\n\n${passage}`:reply),ref,local:true});
  } catch {
    if(generation!==chatGeneration) return;
    waiting=false;
    addMessage({role:'assistant',text:t('failure'),error:true});
  }
}
function archiveChat() {
  if (waiting || !state.messages.length) return;
  const first=state.messages.find(m=>m.role==='user')?.text;
  if(!first) return;
  state.threads=[{id:Date.now().toString(),name:first,messages:state.messages},...state.threads].slice(0,20);
  state.messages=[];
  save();
}
function chatHistory() {
  sheet(t('history'),state.threads.length ? `<div class="list">${state.threads.map(thread=>entry('thread',thread.name,{value:thread.id,glyph:'chat'})).join('')}</div>` : empty());
}
function chatEndpoint() {
  sheet(t('chat'),`<p class="hint">${esc(t('chatHelp'))}</p><form class="gap" data-form="endpoint"><label for="endpoint">URL HTTPS</label><input name="endpoint" id="endpoint" type="url" data-nokeyboard="true" value="${attr(state.endpoint)}" placeholder="https://…"><label for="token">${esc(local('Token opcional','Optional token'))}</label><input name="token" id="token" type="password" value="${attr(state.token)}" autocomplete="off"><button class="primary" type="submit">${esc(t('save'))}</button>${button('disable-endpoint',local('Usar modo local','Use local mode'),{cls:'secondary'})}</form>`);
}

async function task(name) {
  const ref=dailyRef();
  const key=dateKey(day);
  switch(name) {
    case 'journal':
      sheet(t('journal'),`<p>${esc(t('journalQ'))}</p><form class="gap" data-form="journal"><label for="journal">${esc(t('journal'))}</label><textarea id="journal" name="text" maxlength="2000" placeholder="${attr(t('write'))}" required>${esc(state.journals[key]||'')}</textarea><button class="primary" type="submit">${esc(t('save'))}</button></form>`);
      break;
    case 'trivia': quizStep=0; quizScore=0; quizAnswer=null; go('quiz'); break;
    case 'myPrayer':
      sheet(t(name),`<div class="gap"><p>${esc(t('defaultPrayer'))}</p>${button('speak-prayer',t('play'),{glyph:'play',cls:'secondary'})}${primary('mark-task',t('done'),name)}</div>`);
      break;
    default: {
      const verse=await verseText(ref).catch(()=>t('failure'));
      const body=name==='reflection'?t('todayReflection'):verse;
      sheet(t(name),`<div class="gap"><p class="kicker">${esc(refLabel(ref))}</p><p class="bodytext">${esc(body)}</p>${button('read',t('readMore'),{value:encoded(ref),glyph:'book',cls:'secondary'})}${name==='yourVerse'?button('share-verse',t('share'),{value:encoded(ref),glyph:'share',cls:'secondary'}):''}${primary('mark-task',t('done'),name)}</div>`);
    }
  }
}
function prayerEdit(id) {
  const item=state.prayers.find(p=>p.id===id);
  sheet(item?t('myPrayer'):t('newPrayer'),`<form data-form="prayer" data-id="${attr(id)}" class="gap"><label for="prayer">${esc(t('prayerQ'))}</label><textarea id="prayer" name="text" maxlength="1000" required>${esc(item?.text||'')}</textarea><button class="primary" type="submit">${esc(t('save'))}</button>${item?button('prayer-toggle',item.done?local('Voltar para ativas','Mark active'):local('Marcar como respondida','Mark as answered'),{value:id,cls:'secondary'}):''}${item?button('prayer-delete',local('Excluir oração','Delete prayer'),{value:id,cls:'small-action'}):''}</form>`);
}
function findPlan(id) { return PLANS.find(item=>item.id===id) || (state.custom?.id===id?state.custom:null); }
function openPlan(id) {
  selectedPlan=findPlan(id);
  if (!selectedPlan) return;
  if(route==='plan') { closeSheet(); render(); } else go('plan');
}
const SERVICE = {
  account:['Credenciais, OAuth e configuração do serviço de contas do titular.','Owner account service, OAuth configuration, and credentials.'],
  billing:['Projeto no Google Play Console, produtos e validação de compras autorizados.','Authorized Play Console project, products, and purchase validation.'],
  community:['API do mural, grupos, moderação e streaming de orações ao vivo.','Prayer wall API, groups, moderation, and live prayer streaming.'],
  video:['Catálogo e URLs autorizadas de vídeo ou streaming.','Licensed catalog and authorized video or streaming URLs.'],
  media:['Arquivos licenciados de narração, música e meditação.','Licensed narration, music, and meditation audio.'],
  widgets:['Implementação dos widgets, do papel de parede animado e da proteção de tela.','Widget, animated wallpaper, and screen restriction implementations.'],
  sync:['API de sincronização, dados de conta e configuração remota.','Sync API, account data, and remote configuration.']
};

const actions = {
  ...Account.actions,
  ...Journey.actions,
  back, close:closeSheet, render,
  go, tab(next) { if(next==='study') { planTab='all'; planType=''; } tab(next); },
  'board-next'() { boardStep++; render(); },
  'board-skip'() { state.onboarded=true; save(); tab('today'); },
  interest(value) { const i=+value; state.interests=state.interests.includes(i)?state.interests.filter(x=>x!==i):[...state.interests,i]; save(); render(); },
  day(value) { day=fromDateKey(value); render(); },
  'calendar-day'(value) { day=fromDateKey(value); tab('today'); },
  month(value) { month=new Date(month.getFullYear(),month.getMonth()+Number(value),1); render(); },
  task,
  'mark-task'(value) { mark(value); closeSheet(); render(); },
  'quiz-answer'(value) { if(quizAnswer!==null) return; quizAnswer=+value; if(quizAnswer===0) quizScore++; render(); },
  'quiz-next'() { quizStep++; quizAnswer=null; if(quizStep===QUIZ.length) mark('trivia'); render(); },
  'quiz-again'() { quizStep=0; quizAnswer=null; quizScore=0; render(); },
  books() { bookSheet(); }, testament(value) { bookSheet(+value); }, chapters:chapterSheet,
  versions:versionSheet, version(value) { stopSpeech(); state.version=value; save(); closeSheet(); render(); },
  'reader-options':readerOptions, search() { searchSheet('bible'); },
  read(value) { read(parsed(value)); }, verse(value) { selectVerse(parsed(value)); },
  'chapter-step'(value) { return stepChapter(+value); },
  'remove-verse'(value) { delete state.favorites[value]; save(); closeSheet(); render(); },
  'share-verse'(value) { return shareVerse(parsed(value)); },
  async 'speak-verse'(value) { speak(await verseText(parsed(value))); },
  async audio() { if(playing) stopSpeech(); else await audioChange(0); },
  'audio-step'(value) { return audioChange(+value); }, 'stop-speech':stopSpeech,
  ask, 'voice-prompt':voicePrompt, 'chat-history':chatHistory,
  'retry-chat'() { const latest=chatMessages().filter(m=>m.role==='user').at(-1); if(latest) ask(latest.text,true); },
  'retry-local'() { const latest=chatMessages().filter(m=>m.role==='user').at(-1); if(latest) ask(latest.text,true,true); },
  'new-chat'() { if(waiting) return; if(Account.ai) resetOnlineChat(); else archiveChat(); render(); },
  thread(id) { if(waiting) return; const thread=state.threads.find(m=>m.id===id); if(!thread) return; state.threads=state.threads.filter(m=>m.id!==id); archiveChat(); state.messages=thread.messages; save(); closeSheet(); render(); },
  'chat-endpoint':chatEndpoint,
  'disable-endpoint'() { state.endpoint=''; state.token=''; save(); closeSheet(); render(); },
  'plan-tab'(value) { planTab=value; planType=''; render(); },
  'study-only'() { planType='study'; render(); }, 'reading-only'() { planType='reading'; render(); },
  'plan-search'() { searchSheet('plans'); }, plan:openPlan, custom() { Journey.start(false); },
  'start-plan'() { state.plans[selectedPlan.id] ||= []; save(); render(); },
  'plan-day'(index) { planDay=+index; go('planDay'); },
  'mark-plan'() { const done=state.plans[selectedPlan.id]||[]; state.plans[selectedPlan.id]=done.includes(planDay)?done.filter(n=>n!==planDay):[...done,planDay]; save(); render(); },
  'wall-art'(value) { state.art=+value; save(); render(); },
  'wallpaper-apply'() { sheet(t('wallpaper'),`<p class="reading">${esc(t('wallConfirm'))}</p>${primary('wallpaper-confirm',t('wallSet'))}`); },
  async 'wallpaper-confirm'() { closeSheet(); if(!window.Device) return notify(t('deviceOnly')); const ref=dailyRef(); Device.wallpaper(wallArt[state.art],await verseText(ref),refLabel(ref)); },
  story(value) { selectedStory=+value; go('story'); },
  'speak-prayer'() { speak(t('defaultPrayer'),state.lang); },
  async 'speak-worship'() { speak(`${t('todayReflection')} ${await verseText(dailyRef(),state.lang)}`,state.lang); },
  'prayer-edit':prayerEdit,
  'prayer-toggle'(id) { const prayer=state.prayers.find(p=>p.id===id); if(!prayer) return; prayer.done=!prayer.done; save(); closeSheet(); render(); },
  'prayer-delete'(id) { sheet(t('myPrayer'),`<p class="reading">${esc(local('Excluir esta oração do dispositivo?','Delete this prayer from this device?'))}</p>${primary('prayer-delete-confirm',local('Excluir oração','Delete prayer'),id)}`); },
  'prayer-delete-confirm'(id) { state.prayers=state.prayers.filter(p=>p.id!==id); save(); closeSheet(); render(); },
  'save-profile'() { root.querySelector('form[data-form="profile"]')?.requestSubmit(); },
  lang(value) { state.lang=value; save(); render(); },
  'reminder-cancel'() { if(window.Device) Device.cancelReminder(); else notify(t('deviceOnly')); },
  service(value) { const [pt,en]=SERVICE[value]; sheet(t('pending'),`<p class="reading">${esc(local(pt,en))}</p>`); }
};
const forms = {
  ...Account.forms,
  'onboard-name'(data) { state.name=data.get('name').trim(); save(); boardStep=2; render(); },
  profile(data) { state.name=data.get('name').trim(); save(); render(); notify(t('saved')); },
  chat(data) { return ask(data.get('question')); },
  journal(data) { const text=data.get('text').trim(); if(!text) return; state.journals[dateKey(day)]=text; mark('journal'); save(); closeSheet(); render(); },
  prayer(data, form) { const text=data.get('text').trim(); if(!text) return; const id=form.dataset.id; const existing=state.prayers.find(p=>p.id===id); if(existing) existing.text=text; else state.prayers.unshift({id:Date.now().toString(),date:dateKey(new Date()),text,done:false}); save(); closeSheet(); render(); },
  async 'verse-note'(data, form) { const key=form.dataset.ref; state.favorites[key]={note:data.get('note').trim(),text:await verseText(parsed(key))}; save(); closeSheet(); render(); notify(t('saved')); },
  endpoint(data) {
    const url=data.get('endpoint').trim();
    if(url) {
      let parsedUrl;
      try { parsedUrl=new URL(url); } catch { notify('URL HTTPS'); return; }
      if(parsedUrl.protocol!=='https:' || parsedUrl.username || parsedUrl.password) { notify('URL HTTPS'); return; }
    }
    state.endpoint=url; state.token=url?data.get('token').trim():''; save(); closeSheet(); render(); notify(t('saved'));
  },
  reminder(data) {
    if(!window.Device) return notify(t('deviceOnly'));
    state.time=data.get('time'); save();
    const [h,m]=state.time.split(':').map(Number);
    Device.reminder(h,m,t('notification'));
  }
};
document.addEventListener('click', event=>{
  if(event.target===overlay) return closeSheet();
  const clicked=event.target.closest('[data-action]');
  if(!clicked) return;
  const action=actions[clicked.dataset.action];
  if(action) Promise.resolve().then(()=>action(clicked.dataset.value||'')).catch(()=>notify(t('failure')));
});
document.addEventListener('submit',event=>{
  const form=event.target;
  const handler=forms[form.dataset.form];
  if(!handler) return;
  event.preventDefault();
  Promise.resolve().then(()=>handler(new FormData(form),form)).catch(()=>notify(t('failure')));
});
document.addEventListener('input',event=>{
  if(event.target.id==='search-input') { clearTimeout(searchTimer); searchTimer=setTimeout(()=>search(event.target.value),150); }
});
document.addEventListener('change',event=>{
  if(event.target.id==='reader-size') { state.size=+event.target.value; save(); render(); }
  if(event.target.id==='reader-rate') { state.rate=+event.target.value; save(); }
});
window.nativeEvent=(channel,status,text)=>{
  if(channel==='api') return Account.handle(status,text);
  if(channel==='dictation') { if(status==='ok') putDictation(text); else notify(local('Ditado indisponível.','Dictation unavailable.')); }
  if(channel==='speech' && playing?.id===text) {
    const continuation=playing.continuation;
    if(status==='done' && continuation) continuation().catch(()=>stopSpeech());
    else { playing=null; refreshAudio(); if(status!=='done') notify(t('audioFail')); }
  }
  if(channel==='reminder') {
    if(status==='ok' || status==='cancelled') { state.reminder=status==='ok'; save(); if(route==='reminders') render(); }
    else notify(t('noNotifications'));
  }
  if(channel==='wallpaper') notify(t(status==='ok'?'wallDone':'wallFail'));
  if(channel==='chat' && waiting) { waiting=false; addMessage({role:'assistant',text:status==='ok'?text:t('chatUnavailable'),error:status!=='ok'}); }
};
render();
Account.check();
