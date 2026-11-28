/* Shared by the app, the website and the API. */
(() => {
  function normalize(value) {
    return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
  }

  function urgent(value) {
    const text = normalize(value).replace(/[’]/g, "'");
    return /\b(quero|vou|pretendo|decidi|planejo|penso em|pensando em|vontade de|tento) (me )?(matar|morrer|suicidar|machucar|cortar|ferir|acabar com (a )?minha vida|tirar (a )?minha (propria )?vida)\b/.test(text)
      || /\b(me matar hoje|vou tirar a vida|nao quero mais viver|nao mereco viver|nao mereco estar vivo|melhor se eu nao existisse|quero sumir para sempre|nao estou seguro comigo|tentei me matar|tomei (muitos|varios) (remedios|comprimidos)|me machuquei de proposito|tenho pensamentos suicidas|estou pensando em suicidio|ideacao suicida)\b/.test(text)
      || /\b(i want to die|i want to end it all|i don't want to live|i don't deserve to live|i overdosed|i took too many pills|i'm suicidal|i am suicidal|i tried to kill myself|suicidal thoughts|i (want to|will|plan to|am going to|might) (kill|hurt|cut) myself|end my (own )?life)\b/.test(text);
  }

  const messages = {
    pt: 'Sinto muito que você esteja passando por isso. Você merece apoio agora. Se já se feriu, tomou algo ou acha que pode se machucar em breve, ligue para a emergência local ou peça para alguém ligar. Chame uma pessoa de confiança para ficar com você, se for seguro. No Brasil, chame o SAMU (192) em uma emergência. Para apoio emocional, o CVV atende pelo 188.',
    en: 'I’m sorry you’re going through this. You deserve support now. If you have hurt yourself, taken something, or think you might hurt yourself soon, call your local emergency service or ask someone to call. If it is safe, ask someone you trust to stay with you. In Brazil, SAMU (192) is for emergencies and CVV (188) offers emotional support.'
  };
  globalThis.BibleSafety = { normalize, urgent, messages };
})();
