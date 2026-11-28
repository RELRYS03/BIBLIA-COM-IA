(() => {
  const goals = {
    'peace': {labels:['Encontrar paz','Find peace'], refs:[['PHP',4,6],['JHN',14,27],['PSA',46,1],['ISA',41,10],['MAT',11,28],['PSA',23,1],['ROM',15,13],['1PE',5,7]]},
    'loss': {labels:['Atravessar uma perda','Walk through loss'], refs:[['PSA',34,18],['MAT',5,4],['PSA',147,3],['JHN',11,35],['ROM',12,15],['2CO',1,3],['PSA',56,8],['REV',21,4]]},
    'direction': {labels:['Buscar a direção de Deus','Seek God’s guidance'], refs:[['PRO',3,5],['JAS',1,5],['PSA',119,105],['PSA',32,8],['MIC',6,8],['ROM',12,2],['MAT',6,33],['PSA',25,4]]},
    'faith': {labels:['Me aproximar de Deus','Grow closer to God'], refs:[['JAS',4,8],['JHN',15,5],['PSA',63,1],['MAT',6,9],['PSA',100,4],['JHN',14,21],['HEB',11,1],['PSA',27,4]]},
    'relationships': {labels:['Cuidar dos meus relacionamentos','Care for my relationships'], refs:[['EPH',4,32],['1CO',13,4],['ROM',12,18],['COL',3,13],['JAS',1,19],['PRO',15,1],['MAT',5,9],['GAL',6,2]]},
    'read': {labels:['Entender melhor a Bíblia','Understand the Bible'], refs:[['PSA',119,18],['LUK',24,32],['2TI',3,16],['ACT',17,11],['JOS',1,8],['JHN',8,31],['PSA',1,2],['PSA',119,105]]}
  };
  const stages = {new:['Estou começando agora','I am just starting'],weeks:['Há algumas semanas','A few weeks'],months:['Há alguns meses','A few months'],years:['Há um ano ou mais','A year or more']};
  const practices = {
    prayer: {labels:['Oração guiada','Guided prayer'], tasks:['Se quiser, fale com Deus sobre uma coisa que você está carregando hoje.','If you like, tell God about one thing you are carrying today.']},
    study: {labels:['Estudo bíblico','Bible study'], tasks:['Leia os versículos ao redor. Anote uma pergunta que o trecho desperta em você.','Read the surrounding verses. Write down one question the passage raises for you.']},
    quiet: {labels:['Silêncio e reflexão','Quiet and reflection'], tasks:['Reserve um momento em silêncio. Depois, releia a expressão que chamou sua atenção.','Take a quiet moment. Then reread the phrase that caught your attention.']},
    praise: {labels:['Adoração e gratidão','Worship and gratitude'], tasks:['Se fizer sentido para você, agradeça por uma coisa concreta de hoje.','If it feels right, give thanks for one concrete thing from today.']}
  };
  const versions = {pt:['Bíblia Livre (português)','Bíblia Livre (Portuguese)'],en:['World English Bible (inglês)','World English Bible (English)']};
  const defaults = {goal:'faith',stage:'new',practices:['prayer','study'],minutes:5,version:'pt'};
  const questions = [
    ['O que trouxe você até aqui?','What brought you here?','Escolha um tema para sua jornada.','Choose one theme for your journey.'],
    ['Há quanto tempo você busca isso?','How long have you been seeking this?','',''],
    ['Como quer se aproximar de Deus?','How do you want to grow closer to God?','Escolha até três práticas.','Choose up to three practices.'],
    ['Quanto tempo cabe no seu dia?','How much time fits into your day?','',''],
    ['Qual Bíblia você prefere?','Which Bible do you prefer?','',''],
    ['O que gostaria de compartilhar?','What would you like to share?','Este passo é opcional. Escreva apenas o que se sentir à vontade para contar.','This step is optional. Share only what you feel comfortable sharing.']
  ];
  const own = (obj,key) => typeof key==='string' && Object.prototype.hasOwnProperty.call(obj,key);
  function clean(value) {
    if (!value || !own(goals,value.goal) || !own(stages,value.stage) || !own(versions,value.version)
        || ![5,10,15].includes(value.minutes) || !Array.isArray(value.practices) || value.practices.length < 1
        || value.practices.length > 3 || !value.practices.every(p=>own(practices,p))) return null;
    return {goal:value.goal,stage:value.stage,practices:[...new Set(value.practices)],minutes:value.minutes,version:value.version};
  }
  function journeyRefs(profile, offset, days) {
    const lead = goals[profile.goal].refs;
    const extra = Object.entries(goals).filter(([key])=>key!==profile.goal).map(([,item])=>item.refs);
    const pool = [...lead,...extra[0],...extra[1],...extra[2],...extra[3],...extra[4]];
    const unique = pool.filter((ref,i)=>pool.findIndex(item=>item.join(',')===ref.join(','))===i);
    return Array.from({length:days},(_,index)=>unique[(offset+index)%unique.length]);
  }
  function localPlan(profile, language, offset, days) {
    const l = language === 'en' ? 1 : 0;
    const encouragement = {
      new:['Vá no seu ritmo. Hoje, basta dar um pequeno passo.','Go at your own pace. One small step is enough today.'],
      weeks:['Repare no que mudou desde que você começou essa busca.','Notice what has changed since you started seeking this.'],
      months:['Observe o que tem ajudado você a continuar.','Notice what has helped you keep going.'],
      years:['Relembre algo que te sustentou durante essa caminhada.','Recall something that has sustained you on this journey.']
    };
    return {mode:'local',title:goals[profile.goal].labels[l],days:journeyRefs(profile,offset,days).map((ref,index)=>{
      const practice=practices[profile.practices[(offset+index)%profile.practices.length]];
      return {ref,title:practice.labels[l],reflection:encouragement[profile.stage][l],action:practice.tasks[l]};
    })};
  }
  globalThis.BibleJourney = {goals,stages,practices,versions,defaults,questions,clean,journeyRefs,localPlan};
})();
