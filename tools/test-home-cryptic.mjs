import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {homeCrypticMarkup,renderHomeCryptic} from '../lib/home-cryptic.js';
import {crypticForTime,CRYPTIC_START} from '../lib/cryptic-bank.js';
import {crypticAPI} from '../lib/cryptic-api.js';

// Today's Cryptic clue on the home world card (10 Dec 2026): same clue and length as the public API, never the answer.
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const [home,worker,css]=await Promise.all(['index.html','worker.js','assets/css/home.css'].map(read));
const at=day=>Date.parse(day+'T12:00:00Z');
const cardOf=html=>{const start=html.indexOf('<a class="home-game-card" data-world="cryptic"');return html.slice(start,html.indexOf('</a>',start)+4);};

// The card is among the eight shown first under "All" (assets/js/home-worlds.js shows eight), so the clue is seen.
const order=[...home.matchAll(/<a class="home-game-card" data-world="([a-z-]+)"/g)].map(m=>m[1]);
assert.ok(order.indexOf('cryptic')>-1&&order.indexOf('cryptic')<8,'Cryptic is one of the first eight worlds');
assert.ok(order.includes('sequence'),'Sequence keeps its card');
// The source card keeps its usual text; the Worker swaps the description for the clue.
const before=cardOf(home);
assert.match(before,/<h3>Cryptic<\/h3><p>[^<]+<\/p><span>Play now/);
const now=at('2026-12-10'),daily=crypticForTime(now);
const out=renderHomeCryptic(home,now),card=cardOf(out);
assert.equal(card,before.replace(/<p>[^<]+<\/p>/,homeCrypticMarkup(daily)));
assert.equal(card.split('<p').length-1,1,'one paragraph in the card');
assert.ok(card.includes('<q>Staircase unit, pets returning</q> <span class="home-cryptic-length">(4<span class="home-cryptic-sr"> letters</span>)</span>'));
assert.ok(card.includes('<span class="home-cryptic-label">Today’s clue</span>'));
assert.equal(out.replace(card,before),home,'nothing else on the page changes');
assert.equal(renderHomeCryptic(out,now),out,'applying twice changes nothing');

// Same clue and length as GET /api/cryptic at the same moment.
const api=await (await crypticAPI(new Request('https://brainilabgames.com/api/cryptic'),{now})).json();
assert.ok(card.includes(`<q>${api.clue}</q>`));
assert.ok(card.includes(`(${api.length}<`));

// Never the answer, type or parse: the added markup is only label, clue and length, for every clue in the bank.
const seen=new Set();
for(let d=0;d<90;d++){
  const t=at(CRYPTIC_START)+d*86400000,x=crypticForTime(t);
  if(!x||seen.has(x.puzzle.id))continue;seen.add(x.puzzle.id);
  const markup=homeCrypticMarkup(x);
  const escaped=x.puzzle.clue.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  assert.ok(markup.includes(`<q>${escaped}</q>`),x.puzzle.id+' shows its clue');
  const extra=markup.replace(`<q>${escaped}</q>`,'');
  assert.ok(!extra.toUpperCase().includes(x.puzzle.answer),x.puzzle.id+' leaks the answer');
  assert.ok(!/anagram|hidden|reversal|indicator|fodder|definition/i.test(extra),x.puzzle.id+' leaks the parse');
  assert.ok(x.puzzle.clue.length<=60,x.puzzle.id+' clue fits a card');
}
assert.ok(seen.size>=20,'the whole bank was checked');

// Each new UTC day shows that day's clue.
const next=renderHomeCryptic(home,at('2026-12-11'));
assert.ok(cardOf(next).includes(`<q>${crypticForTime(at('2026-12-11')).puzzle.clue}</q>`));

// Escaping, missing data and a card without a description.
assert.match(homeCrypticMarkup({puzzle:{clue:'<b>"x"</b> & y',answer:'ABC'}}),/<q>&lt;b&gt;&quot;x&quot;&lt;\/b&gt; &amp; y<\/q>/);
for(const bad of [null,{},{puzzle:{clue:'',answer:'ABC'}},{puzzle:{clue:'x',answer:''}},{puzzle:{clue:5,answer:'ABC'}}])assert.equal(homeCrypticMarkup(bad),'');
assert.equal(renderHomeCryptic(home,Date.parse('2026-10-01T12:00:00Z')),home,'before the first clue the card is unchanged');
const noDescription='<a class="home-game-card" data-world="cryptic" href="/games/cryptic/"><h3>Cryptic</h3><span>Play now</span></a><a class="home-game-card" data-world="sequence" href="/games/sequence/"><h3>Sequence</h3><p>Next?</p></a>';
assert.equal(renderHomeCryptic(noDescription,now),noDescription,'never reaches into the next card');
assert.equal(renderHomeCryptic('<p>no card</p>',now),'<p>no card</p>');

// Worker wiring: the clue is added with the other home parts on every home request.
assert.match(worker,/^import \{renderHomeCryptic\} from '\.\/lib\/home-cryptic\.js';\r?$/m);
assert.ok(worker.includes('response=new Response(renderHomeCryptic(christmasHome(renderPopularGames(renderSeasonShelf(renderHomeVideoCards(html,{...videos,brainilab})),popular)))'));

// Styles: the clue is never clamped, the length stays with the clue, the extra word is for screen readers only.
assert.ok(css.includes('body.home-page .home-game-card p.home-cryptic-clue,body.home-page.braini-visual .home-game-card p.home-cryptic-clue{display:block;overflow:visible;-webkit-line-clamp:unset;margin-bottom:18px}'));
// visual-system.css loads after home.css and clamps card text to 3 lines on mobile with body.home-page.braini-visual
// .home-game-card p: the clue rule must outrank that selector, not just match it, or the length "(4)" is cut off.
const visual=await read('assets/css/visual-system.css');
const clamp=visual.match(/(body\.home-page\.braini-visual \.home-game-card p)\{[^}]*-webkit-line-clamp:3/);
assert.ok(clamp,'the mobile clamp this rule overrides still exists');
const weight=sel=>{const s=sel.replace(/::?[a-z-]+/g,'');return [(s.match(/#[\w-]+/g)||[]).length,(s.match(/\.[\w-]+|\[[^\]]+\]/g)||[]).length,(s.match(/(^|[\s>+~])[a-z]+/g)||[]).length];};
const beats=(a,b)=>{for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;};
assert.ok(beats(weight('body.home-page.braini-visual .home-game-card p.home-cryptic-clue'),weight(clamp[1])),'the clue rule outranks the card clamp');
const html=await read('index.html');
assert.ok(html.indexOf('visual-system.css')>html.indexOf('home.css'),'visual-system.css still loads after home.css, so the order alone cannot be relied on');
assert.match(css,/\.home-cryptic-length\{white-space:nowrap;font-weight:800\}/);
assert.match(css,/\.home-cryptic-sr\{position:absolute;width:1px;height:1px;[^}]*clip:rect\(0,0,0,0\)/);

console.log('Home Cryptic clue: same as the API, never the answer, one card, daily change, escaping and styles OK');
