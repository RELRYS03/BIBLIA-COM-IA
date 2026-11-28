const Journey = (() => {
  let preferences;
  let step = 0;
  let extension = false;
  let length = 7;
  let basePlan;
  let story = '';
  let result;
  let busy = false;
  let version = 0;
  const data = BibleJourney;
  const l = () => state.lang==='en' ? 1 : 0;

  function start(extend) {
    if (extend && !state.custom?.details) return;
    version++;
    extension=extend;
    basePlan=extend ? state.custom : null;
    length=7;
    step=0; result=null; busy=false; story='';
    const prior = data.clean(basePlan?.preferences) || data.clean(Account.memory) || data.clean(state.journeyPreferences);
    preferences=prior || {...data.defaults,version:state.version};
    if (route==='journey') render(); else go('journey');
  }

  function optionsFor(index) {
    switch(index) {
      case 0: return Object.entries(data.goals).map(([id,value])=>[id,value.labels[l()],preferences.goal===id]);
      case 1: return Object.entries(data.stages).map(([id,value])=>[id,value[l()],preferences.stage===id]);
      case 2: return Object.entries(data.practices).map(([id,value])=>[id,value.labels[l()],preferences.practices.includes(id)]);
      case 3: return [5,10,15].map(n=>[n,`${n} ${local('minutos','minutes')}`,preferences.minutes===n]);
      case 4: return Object.entries(data.versions).map(([id,value])=>[id,value[l()],preferences.version===id]);
      default: return [];
    }
  }

  function frame(content, controls='', stage=step) {
    return `<header class="journey-head">${iconButton('back','back',t('back'))}<span>${esc(local('Sua jornada','Your journey'))}</span>${iconButton('human-help','heart',local('Ajuda humana','Human support'))}</header><main class="screen journey-screen">
      <div class="journey-progress" role="progressbar" aria-valuenow="${Math.min(stage+1,data.questions.length)}" aria-valuemin="0" aria-valuemax="${data.questions.length}"><i style="width:${Math.min(100,(stage+1)/data.questions.length*100)}%"></i></div>
      <div class="journey-content">${content}</div></main>${controls ? `<footer class="journey-footer">${controls}</footer>` : ''}`;
  }

  function view() {
    if (busy) return frame(`<div class="journey-glow" aria-hidden="true"></div><h1>${esc(local('Preparando sua jornada','Preparing your journey'))}</h1><p>${esc(local('Selecionando passagens e práticas para os próximos dias.','Selecting passages and practices for the days ahead.'))}</p><progress class="journey-loading" aria-label="${attr(t('loading'))}"></progress>`,'',5);
    if (result) {
      const offset=basePlan?.read.length || 0;
      return frame(`<h1>${esc(result.title)}</h1><p>${esc(result.mode==='ai' ? local('Jornada preparada com IA','Journey created with AI') : local('Jornada preparada no aparelho','Journey created on this device'))}</p><div class="gap journey-days">${result.days.map((item,i)=>`<p><strong>${esc(`${t('day')} ${offset+i+1} · ${item.title}`)}</strong><br>${esc(refLabel(item.ref))}</p>`).join('')}</div>${Account.user ? `<label class="journey-memory"><input type="checkbox" id="remember-journey"${Account.memory?' checked':''}> <span>${esc(local('Lembrar minhas opções na conta para personalizar o chat e planos futuros.','Remember these choices in my account to personalize chat and future plans.'))}</span></label>` : ''}`,primary('journey-apply',extension?local('Adicionar à minha jornada','Add to my journey'):local('Começar minha jornada','Start my journey'),'','journey-cta'),5);
    }
    const index=extension ? step-1 : step;
    if (index<0) {
      return frame(`<h1>${esc(local('Quanto tempo quer continuar?','How long would you like to continue?'))}</h1><p>${esc(local(`Os dias anteriores ficam guardados. A próxima etapa começa no dia ${basePlan.read.length+1}.`,`Previous days stay saved. The next part starts on day ${basePlan.read.length+1}.`))}</p><div class="journey-options">${[7,14].map(n=>option(n,`${n} ${t('days')}`,length===n)).join('')}</div>`,primary('journey-next',t('next'),'','journey-cta'));
    }
    const info=data.questions[index];
    const title=info[l()];
    const sub=info[2+l()];
    const choices=optionsFor(index);
    const header=`<h1>${esc(title)}</h1>${sub?`<p>${esc(sub)}</p>`:''}`;
    if (index!==5) {
      return frame(`${header}${index===2?`<p class="journey-count">${preferences.practices.length}/3</p>`:''}<div class="journey-options">${choices.map(([id,text,selected])=>option(id,text,selected)).join('')}</div>`,primary('journey-next',t('next'),'','journey-cta'),index);
    }
    const privacy = Account.ai ? local('Se você escolher gerar com IA, este texto será enviado para preparar a jornada. O texto não é salvo na conta.','If you choose AI generation, this text is sent to create the journey. The text is not saved to your account.') : local('A jornada local usa as opções do questionário. Você pode deixar este campo em branco.','The local journey uses your questionnaire choices. You can leave this field blank.');
    return frame(`${header}<label for="journey-story" class="journey-label">${esc(local('Suas palavras','Your words'))}</label><textarea id="journey-story" maxlength="700" placeholder="${attr(local('Hoje eu gostaria de…','Today I would like to…'))}">${esc(story)}</textarea><p class="journey-privacy">${esc(privacy)}</p>`,`${Account.ai?primary('journey-generate',local('Gerar com IA','Generate with AI'),'ai','journey-cta'):''}${button('journey-generate',local('Criar plano no aparelho','Create plan on this device'),{value:'local',cls:`wide ${Account.ai?'journey-secondary':'primary journey-cta'}`})}`,index);
  }

  function option(id,text,selected) {
    return `<button type="button" data-action="journey-option" data-value="${attr(id)}" aria-pressed="${selected}" class="journey-option"><span>${esc(text)}</span><span class="journey-dot">${selected?icon('check','sm'):''}</span></button>`;
  }

  function toggle(value) {
    const index=extension ? step-1 : step;
    if (index<0) length=+value;
    if (index===0) preferences.goal=value;
    if (index===1) preferences.stage=value;
    if (index===2) {
      if (preferences.practices.includes(value)) {
        if(preferences.practices.length>1) preferences.practices=preferences.practices.filter(item=>item!==value);
      } else if(preferences.practices.length<3) preferences.practices=[...preferences.practices,value];
    }
    if (index===3) preferences.minutes=+value;
    if (index===4) preferences.version=value;
    render();
  }

  function backStep() {
    if (route!=='journey') return false;
    if (busy) { version++; busy=false; story=''; render(); return true; }
    if (result) { result=null; render(); return true; }
    if (step>0) {
      story=document.getElementById('journey-story')?.value || story;
      step--; render(); return true;
    }
    story='';
    return false;
  }

  async function generate(source) {
    if (busy || result) return;
    story=document.getElementById('journey-story')?.value.trim() || '';
    if (BibleSafety.urgent(story)) { story=''; render(); Account.actions['human-help'](); return; }
    const offset=basePlan?.read.length || 0;
    const text=story;
    story='';
    busy=true;
    const request=++version;
    render();
    try {
      const plan=source==='ai' && Account.ai
        ? await Account.api('journey',{preferences,story:text,language:state.lang,offset,days:length,consent:true})
        : data.localPlan(preferences,state.lang,offset,length);
      if (request!==version || route!=='journey') return;
      if (plan.mode==='crisis') { Account.actions['human-help'](); return; }
      result=plan;
    } catch (error) {
      if (request!==version || route!=='journey') return;
      notify(Account.message(error));
      result=data.localPlan(preferences,state.lang,offset,length);
    } finally {
      if (request===version && route==='journey') { busy=false; render(); }
    }
  }

  async function apply() {
    if (!result) return;
    const remember=document.querySelector('#remember-journey')?.checked;
    const plan=result;
    result=null;
    const title=basePlan?.[state.lang][0] || plan.title;
    const subtitle=local('Uma leitura, reflexão e prática por dia','A reading, reflection, and practice each day');
    const details=[...(basePlan?.details || []),...plan.days.map(item=>({...item,minutes:preferences.minutes}))];
    state.custom={id:'custom',type:'study',art:'bg_serene_pastel.webp',pt:[title,subtitle],en:[title,subtitle],
      read:details.map(item=>item.ref),details,preferences,mode:plan.mode};
    if (!extension) state.plans.custom=[];
    state.journeyPreferences=preferences;
    state.version=preferences.version;
    save();
    tab('study'); openPlan('custom');
    if (Account.user && (remember || Account.memory)) {
      try { await Account.remember(remember ? preferences : null); }
      catch (error) { notify(Account.message(error)); }
    }
  }

  return {view,start,backStep,actions:{
    'journey-option':toggle, 'journey-next'() { step++; render(); }, 'journey-generate':generate,
    'journey-apply':apply, 'journey-extend'() { start(true); }
  }};
})();
