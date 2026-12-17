import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Past Dailies (10 Dec 2026): the last seven main Dailies, playable as practice from the Daily page.
const [rules,past,bundle,page,css,builder]=await Promise.all([
  'assets/js/daily-rules.js','assets/js/daily-past.js','assets/js/daily-overview.bundle.js','daily-quiz/index.html',
  'assets/css/daily-discovery.css','tools/rebuild-bundles.py'
].map(f=>readFile(new URL('../'+f,import.meta.url),'utf8')));

const META={brainmix:{name:'Brain Mix',icon:'brainmix',href:'games/brain-mix/'},higherlower:{name:'Higher or Lower',icon:'higher-lower',href:'games/higher-lower/',dailyQuery:true},
  sequence:{name:'Sequence',icon:'sequence',href:'games/sequence/',dailyQuery:true},topicrush:{name:'Topic Rush',icon:'topicrush',href:'games/topic-rush/'},
  oddoneout:{name:'Odd One Out',icon:'odd-one-out',href:'games/odd-one-out/',dailyQuery:true},orderup:{name:'Order Up',icon:'orderup',href:'games/order-up/'},
  numberroute:{name:'Number Route',icon:'number-route',href:'games/number-route/',dailyQuery:true},brainiword:{name:'BrainiWord',icon:'brainiword',href:'games/brainiword/'},
  connections:{name:'Connections',icon:'connections',href:'games/connections/',dailyQuery:true},mathrush:{name:'Math Rush',icon:'math-rush',href:'games/math-rush/',dailyQuery:true}};
const base=Date.parse('2026-12-10T00:00:00Z')/86400000;
const results={higherlower:[{gameId:'higherlower',practice:true,challengeDate:'2026-12-09'}],sequence:[{gameId:'sequence',practice:false,dailyNumber:102}],topicrush:[{gameId:'topicrush',practice:true,challengeDate:'2026-11-30'}]};
function run(today,hash=''){
  const root={hidden:true,innerHTML:''},urls=[];
  const ctx={window:{},document:{querySelector:s=>s==='[data-daily-past]'?root:null,addEventListener(){}},Date,Number,String,encodeURIComponent,Math,Set};
  ctx.window=ctx;ctx.addEventListener=()=>{};
  ctx.location={hash,pathname:'/daily-quiz/',search:''};ctx.history={state:null,replaceState:(s,t,u)=>urls.push(u)};ctx.urls=urls;
  ctx.BrainiData={todayKey:()=>today,dailyNumberForDate:d=>Math.round(Date.parse(d+'T00:00:00Z')/86400000-base)+104,recentResults:id=>results[id]||[]};
  ctx.BrainiDailyJourney={META};ctx.BrainiIcons={game:(icon)=>'<img data-icon="'+icon+'">'};
  vm.createContext(ctx);vm.runInContext(rules,ctx);vm.runInContext(past,ctx);
  return {ctx,root};
}

const {ctx,root}=run('2026-12-10');
const days=JSON.parse(JSON.stringify(ctx.BrainiDailyPast.days('2026-12-10'))); // plain arrays, not the sandbox's
assert.deepEqual(days.map(d=>d.day),['2026-12-09','2026-12-08','2026-12-07','2026-12-06','2026-12-05','2026-12-04','2026-12-03'],'Seven days, yesterday first, never today');
assert.deepEqual(days.map(d=>d.id),days.map(d=>String(ctx.BrainiDailyRules.lineup(d.day)[0])),'Each day shows the main Daily of the shared rotation');
assert.deepEqual(days.map(d=>d.id).slice(0,3),['higherlower','sequence','topicrush']);
assert.deepEqual(days.map(d=>d.number).slice(0,2),[103,102],'Daily numbers come from the shared numbering');
assert.deepEqual(days.map(d=>d.done).slice(0,3),[true,true,false],'Practice on that date or the real Daily that day counts as played; another date does not');

ctx.BrainiDailyPast.render();
assert.equal(root.hidden,false);
assert.match(root.innerHTML,/<h2 id="daily-past-title">Missed a day\?<\/h2>/);
assert.match(root.innerHTML,/No points, and your streak stays as it is\./,'The practice rule is stated next to the links');
assert.equal((root.innerHTML.match(/class="daily-past-card/g)||[]).length,7);
assert.match(root.innerHTML,/href="\/games\/higher-lower\/\?archive=2026-12-09"/,'Links use the archive mode the games already support');
assert.doesNotMatch(root.innerHTML,/\?daily=/,'A past day never opens as a scoring Daily');
assert.match(root.innerHTML,/<time datetime="2026-12-09">Wed 9 Dec<\/time><small>Daily #103<\/small>/);
assert.match(root.innerHTML,/class="daily-past-card is-played"[^>]*aria-label="Played the Daily of Wed 9 Dec: Higher or Lower, practice"/);
assert.match(root.innerHTML,/aria-label="Play the Daily of Mon 7 Dec: Topic Rush, practice"/);

// Before the rotation started there is nothing to show: the section stays hidden.
const early=run('2026-10-01');early.ctx.BrainiDailyPast.render();
assert.equal(early.root.hidden,true);

assert.match(page,/<section class="daily-past wrap" data-daily-past aria-labelledby="daily-past-title" hidden><\/section>\r?\n(?:<section class="daily-calendar wrap"[^>]*><\/section>\r?\n)?<section class="daily-anytime-section">/,'The strip sits after today’s Daily and before Play anytime (the month calendar may follow it)');
assert.match(builder,/'daily-overview\.js','daily-past\.js',(?:'daily-calendar\.js',)?'anytime-browser\.js'/);
assert.ok(bundle.replace(/\r/g,'').includes(past.replace(/\r/g,'').split('\n').slice(3,8).join('\n')),'The Daily page bundle carries the module');
assert.match(css,/\.daily-past-list\{list-style:none[^}]*grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
assert.match(css,/@media\(max-width:760px\)\{[^\n]*\.daily-past-list\{display:flex;overflow-x:auto;scroll-snap-type:x mandatory/,'Phones swipe through the days');
assert.match(css,/@media\(prefers-reduced-motion:no-preference\)\{\.daily-past-card\{transition/,'Hover motion only without reduced motion');
// Every past Daily (13 Dec 2026): one button opens all main Dailies since the rotation began, by month.
const full=run('2026-12-13');
const archive=JSON.parse(JSON.stringify(full.ctx.BrainiDailyPast.archiveDays('2026-12-13')));
assert.equal(archive.length,73,'1 October to 12 December: every past day of the rotation, never today');
assert.equal(archive[0].day,'2026-12-12');assert.equal(archive.at(-1).day,'2026-10-01','Nothing before the first rotation day');
assert.deepEqual(archive.map(d=>d.id),archive.map(d=>String(full.ctx.BrainiDailyRules.lineup(d.day)[0])),'Each day keeps its own main Daily');
full.ctx.BrainiDailyPast.render();
let html=full.root.innerHTML;
assert.match(html,/<button type="button" class="daily-past-toggle" data-archive-toggle data-focus-key="toggle" aria-expanded="false" aria-controls="all-dailies">See all 73 past Dailies<\/button>/);
assert.match(html,/<div class="daily-archive" id="all-dailies" hidden><\/div>/,'Closed until asked for, so the page stays light');
assert.equal((html.match(/class="daily-past-card/g)||[]).length,7,'The seven-day strip stays as it was');
assert.equal(full.ctx.BrainiDailyPast.toggleArchive(true),true);
html=full.root.innerHTML;
assert.match(html,/aria-expanded="true" aria-controls="all-dailies">Hide past Dailies<\/button>/);
assert.match(html,/<p class="daily-archive-intro">Every Daily since 1 October 2026, newest first\. Each one plays as practice\.<\/p>/);
assert.deepEqual([...html.matchAll(/<details class="daily-archive-month" data-month="([\d-]+)"( open)?>/g)].map(m=>m[1]+(m[2]||'')),['2026-12 open','2026-11','2026-10'],'Newest month open, older months folded');
assert.equal((html.match(/class="daily-archive-row/g)||[]).length,73);
assert.match(html,/<summary data-focus-key="month-2026-12"><span class="daily-archive-month-name">December 2026<\/span><small>12 Dailies · 2 played<\/small><\/summary>/,'Played days this device remembers are counted per month');
assert.match(html,/data-month="2026-11"><summary[^>]*><span[^>]*>November 2026<\/span><small>30 Dailies<\/small>/);assert.match(html,/data-month="2026-10"><summary[^>]*><span[^>]*>October 2026<\/span><small>31 Dailies<\/small>/);
assert.match(html,/<a class="daily-archive-row" href="\/games\/[a-z-]+\/\?archive=2026-10-01" aria-label="Play the Daily of Thu 1 Oct: [^"]+, practice" data-focus-key="day-2026-10-01"><span class="daily-archive-when"><time datetime="2026-10-01">Thu 1<\/time><small>#34<\/small><\/span>/);
assert.match(html,/class="daily-archive-row is-played" href="\/games\/higher-lower\/\?archive=2026-12-09"/);
assert.doesNotMatch(html,/\?daily=/,'A past day never opens as a scoring Daily');
assert.deepEqual([...full.ctx.urls],['/daily-quiz/#all-dailies'],'Opening the archive gives it a link to share');
const toggle=(month,open)=>full.ctx.BrainiDailyPast.onToggle({target:{matches:s=>s==='.daily-archive-month',getAttribute:()=>month,open}});
toggle('2026-11',true);toggle('2026-12',false);full.ctx.BrainiDailyPast.render();
assert.deepEqual([...full.root.innerHTML.matchAll(/data-month="([\d-]+)"( open)?/g)].map(m=>m[1]+(m[2]||'')),['2026-12','2026-11 open','2026-10'],'A data refresh keeps the months the visitor opened or closed');
full.ctx.BrainiDailyPast.toggleArchive(false);
assert.match(full.root.innerHTML,/<div class="daily-archive" id="all-dailies" hidden><\/div>/);assert.equal(full.ctx.urls.at(-1),'/daily-quiz/');
const linked=run('2026-12-13','#all-dailies');linked.ctx.BrainiDailyPast.render();
assert.match(linked.root.innerHTML,/aria-expanded="true"/,'#all-dailies opens the archive straight away');
const young=run('2026-10-05');young.ctx.BrainiDailyPast.render();
assert.equal((young.root.innerHTML.match(/class="daily-past-card/g)||[]).length,4);
assert.doesNotMatch(young.root.innerHTML,/data-archive-toggle/,'No button while the strip already shows every past Daily');
assert.match(css,/\.daily-archive-month\{border:1px solid var\(--line\);border-radius:16px;background:#fff;padding:0 12px\}/);
assert.match(css,/\.daily-archive-row\{[^}]*border-radius:8px;/,'Nested corners: 16 px panel - 1 px border - 12 px padding, never under half');
assert.ok(css.includes('.daily-archive[hidden]{display:none!important}'));
assert.match(css,/@media\(max-width:760px\)\{\.daily-past-toggle\{width:100%[^\n]*\.daily-archive-list\{grid-template-columns:minmax\(0,1fr\)\}\}/,'One row per line on phones');
assert.match(css,/\.daily-archive\{[^}]*scroll-margin-top:96px/,'the #all-dailies link must clear the 73 px sticky header');
console.log('Past Dailies checks passed');
