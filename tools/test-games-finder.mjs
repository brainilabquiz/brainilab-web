import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);
const html=readFileSync('games/index.html','utf8'),script=readFileSync(process.env.FINDER_SCRIPT||'assets/js/game-discovery.js','utf8');
let checks=0;
async function fixture(query='',test){
 const dom=new JSDOM(html,{url:'https://brainilabgames.com/games/'+query,runScripts:'outside-only'}),w=dom.window,d=w.document;
 let writes=0;w.fetch=()=>{throw Error('Catalogue search must not send requests');};w.BrainiData=new Proxy({},{get:()=>()=>{writes++;}});
 const events=[];w.addEventListener('brainilab:discovery',event=>events.push(event.detail));
 const before=[...d.querySelectorAll('.anytime-grid a')].map(a=>a.getAttribute('href'));
 const ui={w,d,events,visible:()=>[...d.querySelectorAll('[data-anytime-game]')].filter(c=>!c.hidden).map(c=>c.dataset.anytimeGame),input:d.querySelector('[data-game-search]'),topic:d.querySelector('[data-game-topics]'),count:d.querySelector('[data-game-filter-count]'),empty:d.querySelector('[data-game-empty]'),format:type=>d.querySelector(`[data-game-filter="${type}"]`).click(),search:value=>{ui.input.value=value;ui.input.dispatchEvent(new w.Event('input',{bubbles:true}));},choose:value=>{ui.topic.value=value;ui.topic.dispatchEvent(new w.Event('change',{bubbles:true}));}};
 await new Promise(resolve=>d.addEventListener('DOMContentLoaded',resolve,{once:true}));w.eval(script);d.dispatchEvent(new w.Event('DOMContentLoaded'));
 try{await test(ui);assert.equal(writes,0);assert.deepEqual([...d.querySelectorAll('.anytime-grid a')].map(a=>a.getAttribute('href')),before);checks++;}finally{w.close();}
}
const staticDoc=new JSDOM(html).window.document;
const starters=staticDoc.querySelector('.game-starters');
const follows=staticDoc.defaultView.Node.DOCUMENT_POSITION_FOLLOWING;
assert.ok(staticDoc.querySelector('[data-game-finder]').compareDocumentPosition(starters)&follows);
assert.ok(starters.compareDocumentPosition(staticDoc.querySelector('#game-catalogue'))&follows);
assert.deepEqual([...starters.querySelectorAll('a')].map(a=>a.getAttribute('href')),[
 '/general-knowledge/general-knowledge-quiz/?difficulty=easy&set=1',
 '/games/connections/',
 '/games/math-rush/'
]);
assert.equal(staticDoc.querySelector('[data-game-finder]').hidden,true,'No dead controls without JS');
assert.equal(staticDoc.querySelectorAll('[data-anytime-game]:not([hidden])').length,20,'All games remain crawlable and playable');
assert.ok(staticDoc.querySelector('a[href="#games-content"]'));assert.equal(staticDoc.querySelector('main').id,'games-content');
await fixture('',u=>{assert.equal(u.d.querySelector('[data-game-finder]').hidden,false);assert.equal(u.count.textContent,'12 games · 8 quizzes');assert.equal(u.visible().length,20);assert.equal(u.empty.hidden,true);});
await fixture('',u=>{u.search('cryptic');assert.deepEqual(u.visible(),['cryptic']);u.choose('words');assert.deepEqual(u.visible(),['cryptic']);});
await fixture('',u=>{u.search('clue grid');u.choose('words');assert.deepEqual(u.visible(),['cluegrid']);});
await fixture('',u=>{u.search('WORLD flags');assert.deepEqual(u.visible(),['worldflags']);u.search('flags');assert.deepEqual(u.visible(),['worldflags','europeflags']);u.search('mathematics');assert.deepEqual(u.visible(),['mathrush','numberroute','sequence']);u.search('MÁTH rush');assert.deepEqual(u.visible(),['mathrush']);assert.equal(u.events.length,0,'Typing is never filter telemetry');assert.equal(u.d.activeElement,u.d.body);});
await fixture('',u=>{u.format('quizzes');assert.equal(u.visible().length,8);assert.ok(u.topic.querySelector('[value="numbers"]').disabled);u.choose('geography');assert.equal(u.visible().length,3);u.search('europe');assert.deepEqual(u.visible(),['europeflags']);assert.equal(u.events.length,2);assert.deepEqual(Object.keys(u.events[1]).sort(),['topic','type']);assert.ok(!JSON.stringify(u.events).includes('europe'));u.d.querySelector('[data-game-clear]').click();assert.equal(u.visible().length,3);assert.equal(u.d.activeElement,u.input);u.format('games');assert.equal(u.topic.value,'all');assert.equal(u.visible().length,12);});
await fixture('?utm_source=test#catalogue',u=>{u.search('not-a-game <img src=x>');assert.equal(u.visible().length,0);assert.equal(u.count.textContent,'0 results');assert.equal(u.empty.hidden,false);assert.equal(u.d.querySelectorAll('img[src="x"]').length,0);u.d.querySelector('[data-game-reset]').click();assert.equal(u.visible().length,20);assert.equal(u.input.value,'');assert.equal(u.topic.value,'all');assert.equal(u.w.location.search,'?utm_source=test');assert.equal(u.w.location.hash,'#catalogue');assert.equal(u.d.activeElement,u.input);assert.equal(u.d.querySelector('.game-starters').hidden,false);});
await fixture('?type=quizzes&topic=geography&q=capitals',u=>{assert.deepEqual(u.visible(),['worldcapitals']);assert.equal(u.topic.value,'geography');assert.equal(u.input.value,'capitals');u.input.focus();u.input.dispatchEvent(new u.w.KeyboardEvent('keydown',{key:'Escape',cancelable:true}));assert.equal(u.visible().length,3);assert.equal(u.w.location.search,'?type=quizzes&topic=geography');});
await fixture('?type=words',u=>{assert.equal(u.topic.value,'words');assert.equal(u.visible().length,5);});
await fixture('?type=quizzes&type=games&topic=invalid&q=one&q=two',u=>{assert.equal(u.visible().length,20);assert.equal(u.input.value,'');assert.equal(u.topic.value,'all');});
await fixture('?q='+encodeURIComponent('x'.repeat(150)),u=>{assert.equal(u.input.value.length,80);assert.equal(u.visible().length,0);});
await fixture('',async u=>{const length=u.w.history.length;u.search('flags');u.search('capitals');assert.equal(u.w.history.length,length,'Typing replaces history');u.format('quizzes');assert.equal(u.w.history.length,length+1);u.choose('geography');assert.equal(u.w.history.length,length+2);await new Promise(resolve=>{u.w.addEventListener('popstate',resolve,{once:true});u.w.history.back();});assert.equal(u.topic.value,'all');assert.equal(u.input.value,'capitals');assert.deepEqual(u.visible(),['worldcapitals']);await new Promise(resolve=>{u.w.addEventListener('popstate',resolve,{once:true});u.w.history.forward();});assert.equal(u.topic.value,'geography');u.w.history.replaceState(null,'','?q=sequence');u.w.dispatchEvent(new u.w.Event('pageshow'));assert.deepEqual(u.visible(),['sequence']);assert.equal(u.topic.value,'all');});
await fixture('',u=>{u.search('2500');assert.equal(u.visible().length,0);u.d.querySelector('[data-anytime-game="mathrush"] .anytime-status').textContent='2500';u.search('2500');assert.equal(u.visible().length,0,'Scores and runtime status never change search matches');});
await fixture('',u=>{u.w.eval(readFileSync('assets/js/site-analytics.js','utf8'));u.w.BrainiSiteAnalytics.setConsent(true);u.search('private@example.com');u.format('quizzes');assert.ok(!JSON.stringify(u.w.dataLayer).includes('private@example.com'),'Search text is absent from real analytics payloads');assert.ok(!JSON.stringify(u.w.dataLayer).includes('?q='));assert.equal(u.input.closest('form'),null,'Enter cannot submit a search to a server');});
assert.ok(!/\b(?:fetch|localStorage|sessionStorage|saveResult|addXP)\s*[.(]/.test(script));
console.log(`PASS Games finder: ${checks} real catalogue scenarios, search/filter/history/reset/keyboard/privacy and static links.`);
