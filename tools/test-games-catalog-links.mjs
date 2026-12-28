import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);
const html=readFileSync('games/index.html','utf8');
const script=readFileSync('assets/js/games-library.js','utf8');
const doc=new JSDOM(html,{url:'https://brainilabgames.com/games/'}).window.document;
const graph=JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
const list=graph.find(x=>x['@type']==='ItemList');
const normalise=value=>new URL(value,'https://brainilabgames.com/games/').pathname.replace(/index\.html$/,'').replace(/\/$/,'');
const cards=[...doc.querySelectorAll('[data-anytime-game]')];
const routes=cards.map(card=>normalise(card.querySelector('.difficulty-actions a').getAttribute('href')));
assert.equal(list.numberOfItems,cards.length);
assert.equal(new Set(list.itemListElement.map(x=>x.url)).size,cards.length);
assert.deepEqual(list.itemListElement.map(x=>normalise(x.url)).sort(),routes.sort(),'Every distinct visible game has one structured link');
assert.deepEqual(list.itemListElement.map(x=>x.position),Array.from({length:cards.length},(_,i)=>i+1));
const archiveLinks=[...doc.querySelectorAll('[data-random-past-game]')];
assert.equal(archiveLinks.length,4);
function checkGameTitleLinks(document){
 for(const [slug,name] of [['topic-rush','Topic Rush'],['order-up','Order Up'],['brain-mix','Brain Mix'],['brainiword','BrainiWord'],['connections','Connections'],['math-rush','Math Rush'],['number-route','Number Route']]){
  const titleLink=document.querySelector(`#${slug} h2 a`);
  assert.equal(titleLink?.textContent,name);
  const main=document.querySelector('#'+slug+' .difficulty-actions a');
  assert.equal(main.getAttribute('href'),'/games/'+slug+'/');
  assert.equal(main.getAttribute('aria-label'),'Play '+name);
  assert.ok(!main.hasAttribute('data-random-past-game'));
  assert.equal(titleLink.getAttribute('href'),`/games/${slug}/`);
 }
}
checkGameTitleLinks(doc);

// A search visitor must be able to read a complete example before running a game.
const sitemap=new JSDOM(readFileSync('sitemap.xml','utf8'),{contentType:'text/xml'}).window.document;
const listed=[...sitemap.querySelectorAll('url')];
const descriptions=new Set();
for(const slug of ['number-route','connections','math-rush']){
 const route='/games/'+slug+'/';
 const href=new URL(route,doc.baseURI).href;
 const page=new JSDOM(readFileSync('.'+route+'index.html','utf8'),{url:href}).window.document;
 const schema=JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
 const webPage=schema.find(n=>n['@type']==='WebPage');
 assert.equal(page.querySelector('link[rel="canonical"]').href,href);
 assert.equal(webPage.url,href);
 assert.equal(webPage.name,page.title);
 const description=page.querySelector('meta[name="description"]').content;
 assert.equal(webPage.description,description);
 assert.equal(page.querySelector('meta[property="og:description"]').content,description);
 assert.equal(page.querySelector('meta[name="twitter:description"]').content,description);
 descriptions.add(description);
 assert.equal(page.querySelectorAll('main h1').length,1);
 assert.ok(page.querySelector('.play-guide details > summary'));
 assert.ok(!page.querySelector('.play-guide a[href^="/learn/"], .entry-example a[href^="/learn/"]'));
 const entries=listed.filter(row=>row.querySelector('loc').textContent===href);
 assert.equal(entries.length,1,slug);
 assert.ok(Number.isFinite(Date.parse(entries[0].querySelector('lastmod').textContent)));
 page.defaultView.close();
}
assert.equal(descriptions.size,3);
sitemap.defaultView.close();
for(const a of archiveLinks){
 assert.ok(a.hidden && !a.hasAttribute('href'));
 const slug=a.closest('[data-anytime-game]').id;
 assert.ok(readFileSync('games/'+slug+'/index.html','utf8').includes('rel="canonical"'));
}
assert.ok(!doc.querySelector('a[href*="?archive="]'));
const fixtures=[html,html.replace(/(?=data-random-past-game=)/g,'href="/games/?archive=2026-08-29" ')];
const final=[];
for(const fixture of fixtures){
 const dom=new JSDOM(fixture,{url:'https://brainilabgames.com/games/',runScripts:'outside-only'});const w=dom.window;
 w.Date=class extends Date{constructor(...args){super(...(args.length?args:['2026-10-21T12:00:00Z']));}static now(){return Date.parse('2026-10-21T12:00:00Z');}};
 w.Math.random=()=>0;
 let writes=0;
 w.BrainiData={dailyGameIdsForDate:date=>date<'2026-09-01'?['brainmix','brainiword','orderup','topicrush']:[],recentResults:()=>[{practice:true,challengeDate:'2026-08-29'}],personalBest:()=>null,player:()=>({level:1}),saveResult:()=>{writes++;},addXP:()=>{writes++;}};
 w.BrainiIcons={product:()=>''};w.eval(script);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
 const links=[...w.document.querySelectorAll('[data-random-past-game]')];
 const readings=[...w.document.querySelectorAll('.catalogue-reading')];assert.equal(readings.length,19);
 const readingHrefs=readings.map(a=>a.getAttribute('href'));w.dispatchEvent(new w.Event('brainilab:datachange'));
 checkGameTitleLinks(w.document);
 assert.ok(readings.every(a=>a.isConnected),'Score/status hydration preserves each reading action');
 assert.deepEqual([...w.document.querySelectorAll('.catalogue-reading')].map(a=>a.getAttribute('href')),readingHrefs);
 assert.ok(w.document.querySelector('[data-anytime-status]').textContent.includes('Played'),'Existing played feedback remains visible beside the reading');
 assert.ok(links.every(a=>a.href.endsWith('?archive=2026-08-30')),'Hydration still chooses unseen practice content');
 assert.ok(links.every(a=>!a.pathname.endsWith('/index.html')),'Hydrated archive links reach the canonical game without a redirect');
 final.push(links.map(a=>({href:a.href,label:a.getAttribute('aria-label'),text:a.textContent})));
 for(const a of links){
  assert.ok(!a.hidden && a.textContent==='Past game');
  assert.equal(a.pathname,'/games/'+a.closest('[data-anytime-game]').id+'/');
 }
 w.BrainiData.dailyGameIdsForDate=()=>[];
 w.dispatchEvent(new w.Event('brainilab:datachange'));
 assert.ok(links.every(a=>a.hidden && !a.hasAttribute('href')));
 checkGameTitleLinks(w.document);
 assert.equal(writes,0,'Library navigation never awards progress or saves game results');dom.window.close();
}
assert.deepEqual(final[0],final[1],'Stale practice URLs cannot change hydrated navigation');
console.log('PASS Games catalogue: all visible games discoverable, stable Play links, unchanged unseen-practice hydration, no result or XP writes.');
