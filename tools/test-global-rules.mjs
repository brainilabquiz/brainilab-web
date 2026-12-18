// Global design and search rules of 13 Dec 2026 applied to BrainiLab:
// nested corners, Learn paths without a trailing slash, and FAQPage markup
// that matches the visible questions on the Geography page.
// Run: node tools/test-global-rules.mjs
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {servePublicLearn} from '../lib/learn-store.js';
import {BreakingNewsStore} from '../lib/public-page-store.js';
import {PAGE_FAQS,pageQuestions,visibleQuestions,withFaqSchema} from './build-page-faqs.mjs';
import {collect,moduleText} from './build-llms-pages.mjs';
import {llmsText} from '../lib/llms-text.js';

// 1. Nested corners: inner radius = outer radius - border - gap, never below half the outer radius.
const inner=(outer,gap,border=0)=>Math.max(outer-border-gap,outer/2);
const css=readFileSync('assets/css/visual-system.css','utf8');
const rule=(selector,value)=>{const at=css.indexOf(selector+'{');assert.ok(at>=0,selector+' exists');assert.match(css.slice(at,css.indexOf('}',at)),new RegExp('border-radius:'+value),selector);};
assert.equal(inner(16,0,1),15);rule('.braini-visual.games-library-page .anytime-game-card .anytime-game-head','15px 15px 0 0');
assert.equal(inner(18,10,1),9);rule('body.home-page.braini-visual .home-read-row img','9px');
assert.equal(inner(18,10,1),9);rule('body.home-page.braini-visual .home-watch .home-video+.home-video .home-video-player','9px');
assert.equal(inner(24,20,1),12);rule('  body.home-page.braini-visual .home-avatar-card .home-avatar-look','12px');
assert.equal(inner(18,16),9);rule('.braini-visual .learn-catalog .learn-topic-heading .eyebrow','9px');
// The Daily page keeps its own card sizes, where the head already matches (20 -> 19, 18 -> 17).
assert.match(css,/body\.braini-visual \.anytime-game-card \.anytime-game-head\{[^}]*border-radius:19px 19px 0 0/);

// 2. /learn and /learn/paths without a trailing slash answer with a 308, not a bare 404.
// The stub follows redirects the way the runtime does unless the request says 'manual'.
const read=p=>JSON.parse(readFileSync(p,'utf8')),authors=read('content/authors.json'),paths=readdirSync('content/paths').filter(p=>p.endsWith('.json')).map(p=>read('content/paths/'+p));
const documents=readdirSync('content/articles').filter(p=>p.endsWith('.json')).map(p=>read('content/articles/'+p));
const pending=[],state={storage:new Proxy({},{get(){throw Error('Public rendering must not use persistent storage');}}),waitUntil(p){pending.push(p);}};
const fetcher=async url=>new Response(JSON.stringify((url.includes('learn_paths?')?paths:url.includes('learn_authors?')?authors:documents).map(document=>({document}))));
const template=readFileSync('learn/index.html','utf8'),assets={fetch:async request=>new Response(new URL(request.url).pathname==='/sitemap.xml'?readFileSync('sitemap.xml','utf8'):template)};
let object;
const env={ASSETS:assets,LEARN_PAGES:{idFromName:name=>name,get(){object??=new BreakingNewsStore(state,env,fetcher);return{fetch:async request=>{let response=await object.fetch(request);if(request.redirect==='follow'&&[301,302,303,307,308].includes(response.status))response=await object.fetch(new Request(response.headers.get('Location')));return response;}};}}};
const entry={waitUntil(){throw Error('The entry Worker must not own rendering work');}},noCache={match(){throw Error('Entry Worker cache must not load the catalogue');}};
for(const [from,to] of [['/learn','/learn/'],['/learn/paths','/learn/paths/'],['/learn/'+documents[0].slug,'/learn/'+documents[0].slug+'/']]){
 const response=await servePublicLearn(new Request('https://brainilabgames.com'+from),env,entry,noCache);
 assert.equal(response.status,308,from+' redirects');assert.equal(new URL(response.headers.get('Location')).pathname,to,from+' keeps the visitor on '+to);
}
const page=await servePublicLearn(new Request('https://brainilabgames.com/learn/'),env,entry,noCache);
assert.equal(page.status,200);assert.ok((await page.text()).length>100);await Promise.all(pending);

// 3. FAQPage markup repeats the visible questions word for word.
for(const faq of PAGE_FAQS){
 const html=readFileSync(faq.file,'utf8'),items=pageQuestions(html,faq);
 assert.equal(withFaqSchema(html,faq,items),html,faq.file+' JSON-LD is up to date: run node tools/build-page-faqs.mjs');
 const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
 const node=graph.filter(n=>n['@type']==='FAQPage');assert.equal(node.length,1,faq.file+' has one FAQPage');
 assert.equal(node[0].url,'https://brainilabgames.com'+faq.path);
 assert.deepEqual(node[0].mainEntity.map(q=>[q.name,q.acceptedAnswer.text]),items);
 for(const [q] of items)assert.ok(html.includes('<summary>'+q+'</summary>'),q+' is visible');
 assert.ok(graph.some(n=>['CollectionPage','WebPage'].includes(n['@type'])),faq.file+' keeps its page node');
}
assert.ok(PAGE_FAQS.some(faq=>faq.path==='/'),'The home page has its FAQPage');
// 4. Rankings rows (table rule 2): no globe on nearly every row, only real countries.
const rankings=readFileSync('assets/js/rankings.js','utf8');
assert.ok(!rankings.includes('${countryFlag(row.country)} ${escapeText(row.country||"")}'),'rows no longer print a globe for players without a country');
assert.equal((rankings.match(/detailLine\(\[countryPlace\(row\.country\),/g)||[]).length,2,'player and group rows show the country only when there is one');
const countryPlace=new Function('escapeText','countryFlag',rankings.match(/function countryPlace\(code\)\{([\s\S]*?)\n  \}/)[1].replace(/^\s*return /,'return code=>'))(s=>s,c=>'['+c+']');
assert.equal(countryPlace(''),'');assert.equal(countryPlace(null),'');assert.equal(countryPlace('ES'),'[ES] ES');
const sample=visibleQuestions('<details><summary>Can I &amp; you?</summary><p>Yes, <a href="/x/">both</a>.</p><p><a href="/more/">More →</a></p></details>');
assert.deepEqual(sample,[['Can I & you?','Yes, both.']],'link-only paragraphs are navigation, not answer text');

assert.ok(!PAGE_FAQS.some(p=>p.file==='daily-quiz/index.html'),'the Daily guide is replaced by its script, so its static questions are not marked up');
// 5. Pending search items of 18 Dec 2026.
// 5a. llms.txt lists the topic hubs and the Christmas collection, from the pages themselves.
assert.equal(readFileSync('lib/llms-pages.js','utf8').replace(/\r\n/g,'\n'),moduleText(await collect()),'lib/llms-pages.js is up to date: run node tools/build-llms-pages.mjs');
const map=llmsText([],[]);
for(const path of ['/games/','/geography/','/science/','/history/','/sports/','/general-knowledge/','/reasoning/','/christmas/','/christmas/tio-de-nadal-catalonia/'])assert.ok(map.includes('](https://brainilabgames.com'+path+'): '),path+' is in llms.txt');
const christmasDirs=readdirSync('christmas',{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name);
assert.equal(map.split('\n').filter(l=>l.startsWith('- [')&&l.includes('/christmas/')).length,christmasDirs.length+1,'Every Christmas reading and the hub');
assert.ok(!map.includes('/rankings/'),'Noindex pages stay out');
// 5b. Christmas readings: dateModified matches the visible date (the text has not changed since publication).
for(const slug of christmasDirs){
 const html=readFileSync('christmas/'+slug+'/index.html','utf8');
 const article=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(n=>n['@type']==='Article');
 assert.equal(article.dateModified,article.datePublished,slug);
 assert.ok(html.includes('Published <time datetime="'+article.dateModified+'">'),slug+' shows the date');
}
// 5c. No empty <time> on the Christmas hub; the script writes the date inside the label.
const hub=readFileSync('christmas/index.html','utf8'),hubScript=readFileSync('assets/js/christmas.js','utf8');
assert.ok(!hub.includes('<time></time>'));assert.ok(hub.includes('<span class="xmas-puzzle-day">Today</span>'));
assert.ok(hubScript.includes("play.querySelector('.xmas-puzzle-day')")&&hubScript.includes('dayLabel.replaceChildren(day)'));
// 5d. The Daily page names its publisher.
const daily=JSON.parse(readFileSync('daily-quiz/index.html','utf8').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
assert.equal(daily.find(n=>n['@type']==='CollectionPage').publisher['@id'],'https://brainilabgames.com/#organization');
assert.equal(daily.find(n=>n['@type']==='Organization')?.name,'BrainiLab');

console.log('Global rules: nested corners, Learn trailing-slash redirects, FAQPage on Geography and the home page, llms.txt hubs and Christmas, Christmas dates and the Daily publisher passed.');
