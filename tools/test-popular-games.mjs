import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {POPULAR_MARKER,POPULAR_DAYS,POPULAR_MIN_VISITS,POPULAR_MIN_GAMES,POPULAR_SIZE,popularCandidates,popularPaths,rankPopularGames,renderPopularGames,cachedPopularCounts} from '../lib/popular-games.js';
import {visitStore,VISIT_STORE} from '../lib/visit-counter.js';

// "Popular this week" (10 Dec 2026): ranked from our own aggregate visit counter, only with enough traffic.
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const [home,worker,css]=await Promise.all(['index.html','worker.js','assets/css/home.css'].map(read));

assert.equal(POPULAR_DAYS,7);assert.equal(POPULAR_MIN_VISITS,10);assert.equal(POPULAR_MIN_GAMES,3);assert.equal(POPULAR_SIZE,4);

// One marker, right before "Pick your world"; the id is free.
assert.equal(home.split(POPULAR_MARKER).length-1,1);
assert.match(home,/<!-- popular-games -->\r?\n<section class="section home-featured" aria-labelledby="worlds-title">/);
assert.ok(!home.includes('id="popular-title"'));

// Candidates are the home world cards, with their own links, names and pictures.
const cards=popularCandidates(home);
assert.ok(cards.length>=14,'every world card is a candidate');
const byWorld=Object.fromEntries(cards.map(card=>[card.world,card]));
assert.deepEqual(byWorld.connections,{world:'connections',href:'/games/connections/',name:'Connections',image:'/assets/illustrations/worlds/connections-256.webp'});
assert.equal(byWorld['world-flags'].href,'/geography/world-flags-quiz/');
assert.equal(new Set(popularPaths(home)).size,popularPaths(home).length);
for(const card of cards)assert.match(card.href,/^\/[a-z0-9-]+\/[a-z0-9-]+\/$/,card.world);
// Only plain-text names are read: markup or entities in a heading leave that card out.
const odd='<a class="home-game-card" data-world="x" href="/games/x/"><img class="home-world-art" src="/assets/illustrations/worlds/x-256.webp"/><h3>X<b>y</b></h3></a>'+
  '<a class="home-game-card" data-world="y" href="/games/y/"><img class="home-world-art" src="/assets/illustrations/worlds/y-256.webp"/><h3>A &amp;lt;script&amp;gt;</h3></a>'+
  '<a class="home-game-card" data-world="z" href="/games/z/"><img class="home-world-art" src="/assets/illustrations/worlds/z-256.webp"/><h3>Higher or Lower</h3></a>';
assert.deepEqual(popularCandidates(odd).map(card=>card.name),['Higher or Lower']);

// Ranking: most visits first, ties by name, minimum visits, at least three games, at most four.
const counts={'/games/connections/':40,'/games/math-rush/':55,'/games/sequence/':40,'/geography/world-flags-quiz/':12,'/games/survival/':9,'/games/brainiword/':80};
assert.deepEqual(rankPopularGames(home,counts).map(g=>[g.name,g.visits]),[['BrainiWord',80],['Math Rush',55],['Connections',40],['Sequence',40]]);
assert.deepEqual(rankPopularGames(home,{'/games/connections/':30,'/games/math-rush/':20}),[],'two games are not enough');
assert.deepEqual(rankPopularGames(home,{'/games/connections/':30,'/games/math-rush/':20,'/games/sequence/':9}),[],'below the minimum does not count');
assert.equal(rankPopularGames(home,{'/games/connections/':30,'/games/math-rush/':20,'/games/sequence/':10}).length,3);
assert.deepEqual(rankPopularGames(home,null),[]);
assert.deepEqual(rankPopularGames(home,{'/learn/x/':999,'/games/connections/':30,'/games/math-rush/':20,'/games/sequence/':15}).map(g=>g.world),['connections','math-rush','sequence'],'only home games rank');

// Rendering.
const out=renderPopularGames(home,counts);
assert.ok(!out.includes(POPULAR_MARKER));
assert.match(out,/<section class="section home-popular" aria-labelledby="popular-title"><div class="wrap"><div class="home-section-head"><div><span class="home-popular-eyebrow">Last 7 days<\/span><h2 id="popular-title">Popular this week<\/h2><p>The games people opened most on BrainiLab this week\.<\/p><\/div><\/div><ol class="home-popular-row">/);
assert.match(out,/<li><a class="home-popular-card" data-world="brainiword" href="\/games\/brainiword\/"><span class="home-popular-art"><img src="\/assets\/illustrations\/worlds\/brainiword-256\.webp" alt="" width="256" height="256" loading="lazy" decoding="async"\/><span class="home-popular-rank" aria-hidden="true">1<\/span><\/span><span class="home-popular-name">BrainiWord<\/span><\/a><\/li>/);
assert.equal(out.split('class="home-popular-card"').length-1,4);
assert.match(out,/<\/ol><\/div><\/section>\r?\n<section class="section home-featured"/);
assert.ok(!/\d+ (?:visits|plays|views)/i.test(out.slice(out.indexOf('home-popular'),out.indexOf('home-featured'))),'no raw numbers shown');
const empty=renderPopularGames(home,null);
assert.ok(!empty.includes(POPULAR_MARKER)&&!empty.includes('home-popular'));
assert.equal(empty,home.replace(POPULAR_MARKER,''));
assert.equal(renderPopularGames('<p>no marker</p>',counts),'<p>no marker</p>');
for(const card of out.matchAll(/<img src="([^"]+)"/g))if(card[1].includes('/worlds/'))await readFile(new URL('..'+card[1],import.meta.url));

// Worker wiring: counts are read with the home, and the row is rendered with the other home parts.
assert.match(worker,/^import \{cachedPopularCounts,popularPaths,renderPopularGames\} from '\.\/lib\/popular-games\.js';\r?$/m);
assert.ok(worker.includes('cachedPopularCounts(request,env,ctx,caches.default,popularPaths(html))'));
assert.ok(worker.includes('christmasHome(renderPopularGames(renderSeasonShelf(renderHomeVideoCards(html,{...videos,brainilab})),popular))'));

// The counter's weekly totals: keys read day by day for the requested pages only.
const day='2026-12-10',now=Date.parse(day+'T12:00:00Z');
const store=new Map([
  ['visits:2026-12-10:/games/connections/',3],['visits:2026-12-04:/games/connections/',2],['visits:2026-12-03:/games/connections/',50],
  ['visits:2026-12-09:/games/math-rush/',7],['visits:2026-12-09:/learn/x/',99]]);
let gets=0;
const storage={get:async keys=>{gets++;assert.ok(keys.length<=128);return new Map(keys.filter(k=>store.has(k)).map(k=>[k,store.get(k)]));}};
const ask=body=>visitStore(storage,new Request('https://visits.internal/popular',{method:'POST',body:typeof body==='string'?body:JSON.stringify(body)}),now);
let res=await ask({days:7,paths:['/games/connections/','/games/math-rush/','/games/sequence/']});
assert.equal(res.status,200);
assert.deepEqual(await res.json(),{from:'2026-12-04',to:day,timezone:'UTC',days:7,counts:{'/games/connections/':5,'/games/math-rush/':7,'/games/sequence/':0}});
gets=0;res=await ask({days:7,paths:Array.from({length:40},(_,i)=>`/games/g${i}/`)});
assert.equal(res.status,200);assert.equal(gets,Math.ceil(280/128));
for(const bad of [{days:7,paths:[]},{days:7,paths:Array.from({length:41},(_,i)=>`/g${i}/`)},{days:7,paths:['/admin/']},{days:7,paths:['/api/x']},{days:7,paths:['no-slash']},{days:7,paths:[5]},'not json'])
  assert.equal((await ask(bad)).status,400,JSON.stringify(bad));
assert.equal((await (await ask({days:99,paths:['/games/connections/']})).json()).days,14);
assert.equal((await visitStore(storage,new Request('https://visits.internal/popular'),now)).status,404,'GET is not this route');

// Edge cache and failures: a cached copy is reused; no store or a slow/failed store means no row.
const key=new URL('https://brainilabgames.com/__popular-games?v=1&days=7').href;
const memory=new Map();
const cache={match:async req=>memory.get(req.url)?.clone(),put:async(req,resp)=>{memory.set(req.url,resp);}};
const waits=[];const ctx={waitUntil:p=>waits.push(p)};
let calls=0;
const env={LEARN_PAGES:{idFromName:name=>{assert.equal(name,VISIT_STORE);return name;},get:()=>({fetch:async(url,init)=>{calls++;assert.equal(url,'https://visits.internal/popular');const body=JSON.parse(init.body);assert.equal(body.days,7);return Response.json({from:'a',to:'b',counts:{[body.paths[0]]:21}});}})}};
const request=new Request('https://brainilabgames.com/');
assert.deepEqual(await cachedPopularCounts(request,env,ctx,cache,['/games/connections/']),{'/games/connections/':21});
await Promise.all(waits);
assert.ok(memory.has(key));assert.match(memory.get(key).headers.get('Cache-Control'),/max-age=1800/);
assert.deepEqual(await cachedPopularCounts(request,env,ctx,cache,['/games/connections/']),{'/games/connections/':21});
assert.equal(calls,1,'second read comes from the cache');
assert.equal(await cachedPopularCounts(request,{},ctx,cache,['/games/connections/']),null);
assert.equal(await cachedPopularCounts(request,env,ctx,cache,[]),null);
let failingCalls=0;
const failing={LEARN_PAGES:{idFromName:n=>n,get:()=>({fetch:async()=>{failingCalls++;return new Response(null,{status:500});}})}};
assert.equal(await cachedPopularCounts(request,failing,ctx,null,['/games/connections/']),null);
// A failure is remembered for five minutes, so the next home visits skip the counter.
const failMemory=new Map(),failWaits=[];
const failCache={match:async req=>failMemory.get(req.url)?.clone(),put:async(req,resp)=>{failMemory.set(req.url,resp);}};
const failCtx={waitUntil:p=>failWaits.push(p)};
failingCalls=0;
assert.equal(await cachedPopularCounts(request,failing,failCtx,failCache,['/games/connections/']),null);
await Promise.all(failWaits);
assert.match(failMemory.get(key).headers.get('Cache-Control'),/max-age=300/);
assert.equal(await cachedPopularCounts(request,failing,failCtx,failCache,['/games/connections/']),null);
assert.equal(failingCalls,1,'the remembered failure is not retried at once');
const broken={LEARN_PAGES:{idFromName:n=>n,get:()=>({fetch:async()=>{throw Error('down');}})}};
assert.equal(await cachedPopularCounts(request,broken,ctx,null,['/games/connections/']),null);
const slow={LEARN_PAGES:{idFromName:n=>n,get:()=>({fetch:()=>new Promise(r=>setTimeout(()=>r(Response.json({counts:{}})),3000))})}};
const started=Date.now();assert.equal(await cachedPopularCounts(request,slow,ctx,null,['/games/connections/']),null);
assert.ok(Date.now()-started<2500,'a slow counter does not hold the home');

// Styles.
assert.match(css,/\.home-popular-row\{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
assert.match(css,/\.home-popular-card\{[^}]*background:var\(--world,#2d296e\);color:var\(--world-ink,#fff\)/);
assert.match(css,/\.home-popular-card:focus-visible\{outline:3px solid/);
assert.match(css,/@media \(max-width:900px\)\{\.home-popular-row\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}\}/);
const outsideMotion=css.replace(/@media \(prefers-reduced-motion:no-preference\)\{[^@]*?\}\}/g,'');
assert.ok(!/\.home-popular-card\{[^}]*transition/.test(outsideMotion),'movement only without reduced motion');

console.log('Popular this week: weekly totals, thresholds, ranking, rendering, cache, failures and styles OK');
