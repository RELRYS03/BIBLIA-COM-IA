import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const assets = new URL('../../app/src/main/assets/',import.meta.url);
const files = ['books','content','safety','server-default','journey-data','account','journey','app'];
const scripts = await Promise.all(files.map(file=>readFile(new URL(`${file}.js`,assets),'utf8')));
function app() {
  let story = '';
  const elements = new Map();
  const storage = new Map([['bible-chat-v1',JSON.stringify({lang:'pt',version:'pt',onboarded:true})]]);
  const document = {
    documentElement:{}, activeElement:null, addEventListener(){}, querySelector(){return null;},
    getElementById(id) {
      if(id==='journey-story') return {value:story};
      if(!elements.has(id)) elements.set(id,{innerHTML:'',textContent:'',querySelector(){return null;},replaceChildren(){this.innerHTML='';},get childElementCount(){return this.innerHTML?1:0;}});
      return elements.get(id);
    }
  };
  const context = vm.createContext({document,navigator:{language:'pt-BR'},window:{Device:{},addEventListener(){}},
    URLSearchParams, URL, location:{search:'',pathname:'/'}, Intl, setTimeout(){return 1;},clearTimeout(){},
    localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}});
  const run = source => vm.runInContext(source,context);
  for(const code of scripts) run(code);
  return {run,body:()=>document.getElementById('root').innerHTML,dialog:()=>document.getElementById('overlay').innerHTML, setStory:value=>{story=value;}};
}

test('a interface prolonga a jornada sem apagar os dias concluídos',async()=>{
  const ui = app();
  ui.run("actions.custom(); actions['journey-option']('loss');");
  assert.match(ui.body(),/O que trouxe você até aqui\?/);
  ui.run("for(let i=0;i<5;i++) actions['journey-next']();");
  assert.match(ui.body(),/O que gostaria de compartilhar\?/);
  await ui.run("actions['journey-generate']('local')");
  assert.match(ui.body(),/Dia 7/);
  await ui.run("actions['journey-apply']()");
  ui.run("state.plans.custom.push(0,3); actions['journey-extend']();");
  assert.match(ui.body(),/começa no dia 8/);
  ui.run("actions['journey-option']('14'); for(let i=0;i<6;i++) actions['journey-next']();");
  await ui.run("actions['journey-generate']('local')");
  assert.match(ui.body(),/Dia 21/);
  await ui.run("actions['journey-apply']()");
  assert.equal(ui.run('state.custom.read.length'),21);
  assert.equal(ui.run('JSON.stringify(state.plans.custom)'),'[0,3]');
});

test('o questionário interrompe o plano e oferece ajuda humana se houver sinal de crise',async()=>{
  const ui=app();
  ui.run("actions.custom(); for(let i=0;i<5;i++) actions['journey-next']();");
  ui.setStory('Eu tenho sentido que não mereço viver.');
  await ui.run("actions['journey-generate']('local')");
  assert.match(ui.dialog(),/Ajuda humana/);
  assert.match(ui.dialog(),/Você merece apoio agora/);
  assert.doesNotMatch(ui.body(),/não mereço viver/);
  assert.equal(ui.run('state.custom'),null);
});
