import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);
const read=p=>readFileSync(p,'utf8');

// Play, finish and come back (Nov 2026).
// 1. Phones: once a game starts or shows its result, its header shrinks to one row, so the question and every option fit
//    the first screen. The eyebrow, description and page date stay on the intro.
// 2. The result puts "Play again" and "Challenge a friend" right under the score; progress, account and reading follow.
// 3. A finished Daily shows when the next one arrives, in its header.

// 1. The focus rule matches only while a game is being played or shows its result, on every game that has an intro.
const css=read('assets/css/visual-system.css').replace(/\r\n/g,'\n');
const block=css.slice(css.indexOf('/* ===== Phone focus while playing'),css.indexOf('/* ===== Next Daily countdown'));
assert.ok(block.length>500,'the focus block exists');
assert.match(block,/^\/\* ===== Phone focus while playing[\s\S]*?\*\/\n@media\(max-width:600px\)\{/,'phones only');
const rules=[...block.matchAll(/\n  ([^{}\n]+)\{([^}]*)\}/g)].map(m=>({selector:m[1].replace(/^body\.braini-visual\[data-world\] /,''),body:m[2]}));
assert.equal(rules.length,6,'header, text, back link, picture, hidden copy and title');
const header=rules[0].selector;
assert.ok(rules.every(r=>r.selector.startsWith(header)),'every rule hangs off the same state selector');
assert.match(rules[0].body,/display:flex;flex-wrap:nowrap;align-items:center/);
assert.match(rules.find(r=>/eyebrow/.test(r.selector)).body,/^display:none$/);
assert.match(rules.find(r=>/ h1$/.test(r.selector)).body,/font-size:22px/);
assert.match(rules.find(r=>/world-art/.test(r.selector)).body,/width:48px;height:48px/);
const games=[
  ['higher-lower','[data-stage]','[data-result]','[data-intro]'],['odd-one-out','[data-stage]','[data-result]','[data-intro]'],
  ['sequence','[data-stage]','[data-result]','[data-intro]'],['survival','[data-stage]','[data-result]','[data-intro]'],
  ['math-rush','[data-stage]','[data-result]','[data-intro]'],['number-route','[data-stage]','[data-result]','[data-intro]'],
  ['connections','[data-connections-game]','[data-connections-result]','[data-connections-intro]'],
  ['order-up','[data-ou-game]','[data-ou-result]','[data-ou-intro]'],['topic-rush','[data-tr-play]','[data-tr-result]','[data-tr-intro]']
];
for(const [slug,play,result,intro] of games){
  const d=new JSDOM(read(`games/${slug}/index.html`)).window.document;
  const top=d.querySelector('.labgame-top,.connections-top,.daily-mechanic-top'),shell=top.parentElement;
  for(const sel of [play,result,intro])assert.equal(shell.querySelector(':scope>'+sel)?.parentElement,shell,`${slug}: ${sel} sits in the game box`);
  assert.equal(d.querySelector(header),null,`${slug}: the full header shows on the intro`);
  shell.querySelector(':scope>'+play).hidden=false;
  assert.equal(d.querySelector(header),top,`${slug}: the header shrinks while playing`);
  assert.ok(top.querySelector('h1')&&d.querySelector(rules.find(r=>/ h1$/.test(r.selector)).selector),`${slug}: the name stays`);
  const hiddenCopy=[...d.querySelectorAll(rules.find(r=>/eyebrow/.test(r.selector)).selector)];
  assert.ok(hiddenCopy.length>=1&&hiddenCopy.every(el=>top.contains(el)&&el.tagName!=='H1'),`${slug}: only the eyebrow and description are hidden`);
  const back=top.querySelector('.labgame-back,.daily-mechanic-back');
  if(back)assert.equal(d.querySelector(rules.find(r=>/:is\(\.labgame-back,\.daily-mechanic-back\)$/.test(r.selector)).selector),back,`${slug}: the back link stays in the row`);
  shell.querySelector(':scope>'+play).hidden=true;shell.querySelector(':scope>'+result).hidden=false;
  assert.equal(d.querySelector(header),top,`${slug}: and on the result`);
  shell.querySelector(':scope>'+result).hidden=true;
  assert.equal(d.querySelector(header),null,`${slug}: back to the full header when the intro returns`);
}

// 2. Result order: score, then the actions, then the progress reward, then the account invitation.
{
  const w=new JSDOM('<main></main>',{url:'https://brainilabgames.com/games/odd-one-out/',runScripts:'outside-only'}).window,root=w.document.querySelector('main');
  w.BrainiData={authState:()=>({status:'guest'}),daily:()=>({number:42,completedGames:[]}),dateForDailyNumber:()=>'2026-09-01',recentResults:()=>[]};
  w.BrainiContinuity={rewardMarkup:()=>'<section class="post-reward" data-reward-id="r1">Level 2 · +55 XP</section>',animateReward:()=>{}};
  w.eval(read('assets/js/post-game.js'));
  w.BrainiPostGame.mount(root,{gameId:'oddoneout',result:{gameId:'oddoneout',correct:7,total:10,score:700,clientResultId:'r1'},next:{href:'/games/odd-one-out/',label:'Play again'}});
  const order=[...root.querySelector('.post-game').children].map(el=>el.matches('.post-score-panel')?'score':el.matches('.post-actions')?'actions':el.matches('.post-next-note')?'note':el.matches('[data-result-reward]')?'reward':el.matches('[data-account-invite]')?'account':null).filter(Boolean);
  assert.deepEqual(order,['score','actions','note','reward','account'],'Play again sits right under the score');
  assert.match(root.querySelector('.post-actions .post-primary').textContent,/Play again/);
  assert.match(root.querySelector('[data-result-reward]').textContent,/\+55 XP/,'the reward still renders');
  assert.equal(root.querySelector('[data-result-reward]').getAttribute('role'),'status','and is still announced');
  w.close();
}

// 3. Next Daily countdown: in the Daily header once today's main Daily is done, never before.
{
  const dom=new JSDOM(read('daily-quiz/index.html'),{url:'https://brainilabgames.com/daily-quiz/',runScripts:'outside-only'}),w=dom.window,d=w.document;
  const day='2026-10-01';let status;
  w.BrainiData={dateForDailyNumber:()=>day,todayKey:()=>day,dailyGameIdsForNumber:()=>status.dailyIds,recentResults:()=>[],personalBest:()=>null};
  w.BrainiIcons={game:id=>`<img src="/assets/icons/games/standard/${id}.svg" alt=""/>`,product:()=>'',category:()=>''};
  w.BrainiContinuity={markup:()=>''};w.BrainiFriendChallenge={mount:()=>{}};w.BrainiDailyHub={resolve:async()=>status};
  for(const f of ['daily-rules','daily-journey','daily-countdown'])w.eval(read(`assets/js/${f}.js`));
  const model=w.BrainiDailyRules.model(day);
  status={dailyNumber:34,model,dailyIds:[model.primary,...model.choices],completedCount:0,brainScore:0,games:{},bonusChoice:null};
  w.eval(read('assets/js/daily-overview.js'));await new Promise(r=>setTimeout(r,0));
  await w.BrainiDailyOverview.render();
  assert.equal(d.querySelector('[data-next-daily-countdown]'),null,'no countdown before the main Daily');
  status={...status,completedCount:1,brainScore:2100,games:{[model.primary]:{completed:true,points:2100}}};
  await w.BrainiDailyOverview.render();
  const countdown=d.querySelector('.daily-discovery-header [data-next-daily-countdown]');
  assert.ok(countdown,'the header shows when the next Daily arrives');
  assert.match(countdown.textContent.replace(/\s+/g,' ').trim(),/^Next Daily in \d\d:[0-5]\d:[0-5]\d$/,'a duration, without a time zone label');
  assert.equal(d.querySelectorAll('h1').length,1);assert.match(d.querySelector('h1').textContent,/done/);
  const [first]=model.choices;
  status={...status,completedCount:2,brainScore:2900,bonusChoice:first,games:{...status.games,[first]:{completed:true,points:800}}};
  await w.BrainiDailyOverview.render();
  assert.equal(d.querySelectorAll('[data-next-daily-countdown]').length,1,'one countdown after a re-render');
  assert.ok(d.querySelector('[data-next-daily-countdown] strong'),'the new countdown is mounted');
  w.close();
}
const countdownSource=read('assets/js/daily-countdown.js');
assert.match(countdownSource,/if\(id!==null&&!element\.isConnected\)\{clearInterval\(id\)/,'a removed countdown stops its timer');
assert.doesNotMatch(countdownSource,/<small>UTC<\/small>/);
assert.match(css,/body\.braini-visual \.next-daily-countdown span\{font-size:12px/,'readable label on Home too');

// Bundles carry the changes.
assert.ok(read('assets/js/daily-overview.bundle.js').includes('Next Daily in'),'daily overview bundle rebuilt');
assert.ok(read('assets/js/daily-overview.bundle.js').includes("'<div class=\"next-daily-countdown\" data-next-daily-countdown></div>'"),'daily overview bundle carries the header countdown');
for(const bundle of ['shell.bundle.js','home.bundle.js'])assert.ok(!/<small>UTC<\/small>/.test(read('assets/js/'+bundle)),bundle+' rebuilt');
assert.ok(read('assets/js/shell.bundle.js').includes('<div class="post-actions"></div><p class="post-next-note" hidden></p><div role="status"'),'shell bundle rebuilt');
console.log('Game focus, result order and next Daily checks passed');
