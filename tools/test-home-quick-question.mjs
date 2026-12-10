import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

// Quick question (10 Dec 2026): one Higher or Lower fact on the home, one tap, instant answer, no points.
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const [pairsJs,quickJs,gameJs,home,css,builder,bundle]=await Promise.all(['assets/js/higher-lower-pairs.js','assets/js/home-quick-question.js',
  'assets/js/higher-lower.js','index.html','assets/css/home.css','tools/rebuild-bundles.py','assets/js/home.bundle.js'].map(read));

const shell=home.split(/\r?\n/).find(l=>l.startsWith('<section class="home-quick"'));
assert.ok(shell,'The home ships the card');
const lines=home.split(/\r?\n/);
assert.equal(lines.indexOf(shell)-1,lines.findIndex(l=>l.startsWith('<div class="home-streak"')),'The card sits right after the Daily streak, under today’s Daily');
assert.match(shell,/<h2 id="home-quick-title">Quick question<\/h2>/);
assert.match(shell,/class="home-quick-fallback">[^<]+<a href="\/games\/higher-lower\/">Play Higher or Lower/,'Without JavaScript it still leads to the game');

async function page(now,stored){
  const dom=new JSDOM(`<!doctype html><body>${shell}</body>`,{url:'https://brainilabgames.com/',runScripts:'outside-only'});
  const w=dom.window;
  if(stored)w.localStorage.setItem('brainilab-quick-question',JSON.stringify(stored));
  const RealDate=w.Date;
  w.Date=class extends RealDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return Date.parse(now);}};
  w.eval(pairsJs);w.eval(quickJs);
  if(w.document.readyState==='loading')await new Promise(r=>w.document.addEventListener('DOMContentLoaded',r));
  return w;
}

// Same wording and answers as the game for every fact in the bank.
const gameCtx={window:{},location:{search:''},URLSearchParams,Intl,console};gameCtx.window=gameCtx;
vm.createContext(gameCtx);vm.runInContext(gameJs,gameCtx);
const GAME_TYPES=gameCtx.BrainiHigherLower.TYPES;
const w=await page('2026-12-10T09:00:00Z');
const Q=w.BrainiQuickQuestion,all=w.BrainiHigherLowerPairs.all();
assert.ok(all.length>=20);
assert.deepEqual(Object.keys(Q.TYPES),Object.keys(GAME_TYPES),'Every comparison type of the game is covered');
for(const [key,type] of Object.entries(GAME_TYPES)){
  assert.equal(Q.TYPES[key].first,type.first);assert.equal(Q.TYPES[key].second,type.second);assert.equal(Q.TYPES[key].greater,type.greater);
}
for(const r of all){
  const type=GAME_TYPES[r.comparisonType];
  assert.ok(type,`${r.id} uses a known comparison`);
  assert.equal(Q.TYPES[r.comparisonType].question(r),type.question(r),`${r.id} is asked exactly like the game`);
  const greater=r.rightValue>r.leftValue,expected=greater?type.greater:(type.greater==='first'?'second':'first');
  assert.equal(Q.answer(r),expected,`${r.id} has the game’s answer`);
}

// One fact per UTC day, the whole bank before any repeat, the same for everyone.
const days=[...Array(all.length)].map((_,i)=>new Date(Date.UTC(2026,11,10+i)).toISOString().slice(0,10));
assert.equal(new Set(days.map(d=>Q.pick(d).id)).size,all.length,'No repeats until the bank is used up');
assert.equal(Q.pick('2026-12-10').id,'hl-h-he');
assert.equal(Q.pick('2026-12-11').id,'hl-gold-silver');

// First visit: the question, two choices, nothing answered.
const root=w.document.querySelector('[data-home-quick]');
assert.equal(root.querySelector('.home-quick-q').textContent,'Is Helium higher or lower than Hydrogen?');
assert.equal(root.querySelector('[data-home-quick-metric]').textContent,'Atomic number');
assert.equal(root.querySelector('[data-home-quick-metric]').hidden,false);
const buttons=[...root.querySelectorAll('[data-quick-choice]')];
assert.deepEqual(buttons.map(b=>b.textContent),['Higher','Lower']);
assert.ok(buttons.every(b=>!b.disabled));
assert.equal(root.querySelector('[role="status"]').textContent,'');
assert.equal(root.querySelector('[role="group"]').getAttribute('aria-labelledby'),'home-quick-q');

// One tap answers, explains, keeps focus nearby and offers the full game. No points are mentioned or added.
buttons[1].click();
assert.equal(root.querySelectorAll('[data-quick-choice]:disabled').length,2,'One answer per day');
assert.match(root.querySelector('.is-wrong').textContent,/Lower/);
assert.match(root.querySelector('.is-right').textContent,/Higher/);
assert.equal(root.querySelector('[aria-pressed="true"]').textContent,'Lower');
const status=root.querySelector('[role="status"]').textContent;
assert.match(status,/^Not quite\. The answer is higher\./);
assert.match(status,/Hydrogen is element 1 and helium is element 2\./,'The bank’s own explanation');
assert.match(status,/Hydrogen: 1 · Helium: 2/);
assert.doesNotMatch(status,/points?/i);
assert.equal(root.querySelector('.home-quick-next a').getAttribute('href'),'/games/higher-lower/');
assert.equal(w.document.activeElement,root.querySelector('.home-quick-verdict'),'Focus moves to the answer, not to the top of the page');
assert.deepEqual(JSON.parse(w.localStorage.getItem('brainilab-quick-question')),{day:'2026-12-10',id:'hl-h-he',choice:'second'});

// Coming back the same day shows the answer; the next day brings a new question.
const back=await page('2026-12-10T20:00:00Z',{day:'2026-12-10',id:'hl-h-he',choice:'first'});
assert.match(back.document.querySelector('[role="status"]').textContent,/^Right! The answer is higher\./);
const next=await page('2026-12-11T00:01:00Z',{day:'2026-12-10',id:'hl-h-he',choice:'first'});
assert.equal(next.document.querySelector('.home-quick-q').textContent,'Is Silver higher or lower than Gold?');
assert.equal(next.document.querySelectorAll('[data-quick-choice]:disabled').length,0);

// Years and units read naturally.
const years=await page('2026-12-25T09:00:00Z');
assert.equal(years.BrainiQuickQuestion.pick('2026-12-25').id,'hl-ww2-iphone');
years.document.querySelector('[data-quick-choice="second"]').click();
assert.match(years.document.querySelector('.home-quick-values').textContent,/World War II ending: 1945 · The first iPhone release: 2007/);
const area=await page('2026-12-16T09:00:00Z');area.document.querySelector('[data-quick-choice="first"]').click();
assert.match(area.document.querySelector('.home-quick-values').textContent,/Canada: 9,984,670 km² · China: 9,596,961 km²/);

// The home bundle carries the facts and the module; the card has reserved space and real buttons.
assert.match(builder,/'home-entry\.js','higher-lower-pairs\.js','home-quick-question\.js'\]/);
for(const name of ['window.BrainiHigherLowerPairs=','window.BrainiQuickQuestion='])assert.ok(bundle.includes(name),`home.bundle.js includes ${name}`);
assert.match(css,/\.home-quick-body\{min-height:108px\}/,'Space is kept so the card does not jump when the question loads');
assert.match(css,/\.home-quick-metric\[hidden\]\{display:none\}/);
assert.match(css,/\.home-quick-choice\{min-height:48px;/,'Large enough to tap');
assert.match(css,/@media \(prefers-reduced-motion:no-preference\)\{\.home-quick-choice\{transition/);
console.log('Home quick question checks passed');
