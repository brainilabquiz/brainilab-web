/* Shared result presentation. Game saves and scoring stay with their existing owners. */
window.BrainiPostGame=(()=>{
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
 const localHref=(href,fallback='/games/')=>typeof href==='string'&&/^\/(?!\/)/.test(href)&&!/[\\<>]/.test(href)?href:fallback;
 // Read next (Nov 2026): after a round, the result's own suggestion leads and the game page's article cards follow, with
 // their covers. The cards are already on the page, so this needs no request. Only local /learn/ links and local cover
 // files are reused; everything is escaped again.
 const readingThumb=src=>typeof src==='string'&&/^\/assets\/images\/learn\/[a-z0-9-]+\.webp$/.test(src)?src:'';
 function pageReadings(){
  return [...document.querySelectorAll('main [data-game-guides] a.game-reading-card')].map(card=>({href:card.getAttribute('href')||'',thumb:readingThumb(card.querySelector('img')?.getAttribute('src')),kicker:(card.querySelector('.game-reading-copy>span:first-child')?.textContent||'').trim(),title:(card.querySelector('.game-reading-copy>strong')?.textContent||'').trim()}))
   .filter(r=>/^\/learn\/[a-z0-9-]+\/$/.test(r.href)&&r.title&&r.title.length<=220&&r.kicker.length<=120);
 }
 const readingThumbMarkup=src=>src?`<span class="post-read-thumb" aria-hidden="true" style="background-image:url(&quot;${esc(src)}&quot;)"></span>`:'<span class="post-read-thumb is-empty" aria-hidden="true"></span>';
 function readNextMarkup(guide){
  const readings=pageReadings(),guideHref=guide?localHref(guide.href||'/learn/'+guide.slug+'/'):'';
  const others=readings.filter(r=>r.href!==guideHref).slice(0,2);
  if(!guide&&!others.length)return '';
  const lead=guide?`<a class="post-guide" data-post-action="guide" href="${esc(guideHref)}"><span>${esc(guide.kind||'A little reading')}</span><strong>${esc(guide.title)} →</strong>${readingThumbMarkup(readings.find(r=>r.href===guideHref)?.thumb)}</a>`:'';
  const more=others.map(r=>`<a class="post-read-card" data-post-action="read" href="${esc(r.href)}"><span>${esc(r.kicker)}</span><strong>${esc(r.title)}</strong>${readingThumbMarkup(r.thumb)}</a>`).join('');
  return `<section class="post-read-next"><h3>Read next</h3><div class="post-read-list">${lead}${more}</div></section>`;
 }
 const mounted=new Map();
 const pendingReadingLinks=new Map();
 let readingDirectory;
 const readingPath=()=>location.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/');
 function readingContext(){
  const match=/^#learn-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(location.hash),slug=match?.[1];
  return slug&&slug.length<=100?{slug,hash:location.hash,path:readingPath()}:null;
 }
 async function refreshReadingLinks(){
  for(const link of pendingReadingLinks.keys())if(!link.isConnected)pendingReadingLinks.delete(link);
  if(!pendingReadingLinks.size||!readingContext())return;
  if(!readingDirectory)readingDirectory=(async()=>{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);
   try{
    const response=await fetch('/assets/data/learn-game-links.json',{credentials:'omit',cache:'no-cache',signal:controller.signal});
    if(!response.ok)throw Error('Reading directory unavailable');
    const data=await response.json();return data?.version===1&&Array.isArray(data.articles)&&data.articles.length<=1000?data.articles:[];
   }finally{clearTimeout(timer);}
  })().catch(()=>{readingDirectory=null;return null;});
  const articles=await readingDirectory;
  if(!articles)return;
  // The breadcrumb and result can be waiting on the same read. A newer render
  // replaces the callback for its link before a late response can update it.
  for(const [link,apply] of pendingReadingLinks){
   pendingReadingLinks.delete(link);
   if(link.isConnected)apply(articles);
  }
 }
 const findReading=(directory,context,gameId)=>directory.find(a=>a&&a.slug===context.slug&&(!gameId||a.gameId===gameId)&&a.gamePath===context.path&&typeof a.title==='string'&&a.title.trim()&&a.title.length<=220);
 async function returnToReading(container,options){
  const context=readingContext();if(!context)return;
  const link=container.querySelector('[data-post-action="guide"]');
  const title=link?.querySelector('strong,[data-reading-title]');if(!title)return;
  const readingOwner=owner();
  pendingReadingLinks.set(link,directory=>{
   if(!container.isConnected||!container.contains(link)||!link.isConnected||readingOwner!==owner()||location.hash!==context.hash||readingPath()!==context.path)return;
   const article=findReading(directory,context,options.gameId);
   if(!article)return;
   link.setAttribute('href','/learn/'+context.slug+'/');
   const kind=link.querySelector('[data-reading-kind],:scope>span:not([data-reading-title])');
   if(kind)kind.textContent='Back to your reading';
   const thumb=link.querySelector('.post-read-thumb');if(thumb){thumb.className='post-read-thumb is-empty';thumb.removeAttribute('style');}
   container.querySelectorAll('.post-read-card').forEach(card=>{if(card.getAttribute('href')===link.getAttribute('href'))card.remove();});
   title.textContent=article.title+' →';
  });
  await refreshReadingLinks();
 }
 let readingNavigation,navigationVersion=0;
 function resetReadingNavigation(){
  if(!readingNavigation)return;
  const {nav,link,children,navChildren,attributes,difficulties}=readingNavigation;
  if(nav.isConnected&&link.isConnected&&nav.contains(link)){
   link.replaceChildren(...children);link.classList.remove('reading-return-link');nav.removeAttribute('data-reading-context');
   for(const [name,value]of attributes){if(value===null)link.removeAttribute(name);else link.setAttribute(name,value);}
   if(navChildren)nav.replaceChildren(...navChildren);
  }
  for(const [tab,href]of difficulties)if(tab.isConnected)tab.setAttribute('href',href);
  readingNavigation=null;
 }
 async function readingNavigationReady(){
  const version=++navigationVersion;resetReadingNavigation();
  const context=readingContext();
  if(!context||!document.querySelector('main [data-game-guides]'))return;
  const nav=document.querySelector('main .breadcrumb,main .reason-header'),link=nav?.querySelector(':scope>a[href]');
  if(!link)return;
  pendingReadingLinks.set(link,directory=>{
   const article=findReading(directory,context);
   if(!article||version!==navigationVersion||location.hash!==context.hash||readingPath()!==context.path||!nav.isConnected||!link.isConnected||!nav.contains(link))return;
   if(nav.contains(document.activeElement)&&document.activeElement!==link)return;
   const difficulties=[...document.querySelectorAll('.quiz-difficulty-tabs a[data-difficulty][href]')].map(tab=>[tab,tab.getAttribute('href')]);
   const navChildren=nav.matches('.breadcrumb')?[...nav.childNodes]:null;
   readingNavigation={nav,link,children:[...link.childNodes],navChildren,attributes:['href','aria-label','title','class'].map(name=>[name,link.getAttribute(name)]),difficulties};
   link.setAttribute('href','/learn/'+context.slug+'/');link.setAttribute('aria-label','Back to article: '+article.title);link.setAttribute('title',article.title);
   link.textContent='← Back to article';link.classList.add('reading-return-link');nav.setAttribute('data-reading-context','');
   if(navChildren)nav.replaceChildren(link);
   for(const [tab,href]of difficulties){
    try{const url=new URL(href,location.href);if(url.origin===location.origin&&url.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/')===context.path&&!href.includes('#'))tab.setAttribute('href',href+context.hash);}catch{}
   }
  });
  await refreshReadingLinks();
 }
 const invitations=new Map(),dismissed=new WeakSet(),dismissKey='brainilab_account_invite_dismissed_v1';
 let visitDismissed=false;
 function accountInviteDismissed(){
  try{visitDismissed=visitDismissed||sessionStorage.getItem(dismissKey)==='1';}catch{}
  return visitDismissed;
 }
 function inviteAccount(container,{practice=false,gameId='brainmix'}={}){
  if(!container)return;
  for(const root of invitations.keys())if(!root.isConnected)invitations.delete(root);
  invitations.set(container,{practice,gameId});
  const signedIn=window.BrainiData?.authState?.()?.status==='authenticated';
  if(signedIn||accountInviteDismissed()||dismissed.has(container)){container.replaceChildren();container.hidden=true;return;}
  if(container.querySelector('[data-join-account]'))return;
  container.hidden=false;
  container.innerHTML=`<aside class="post-account-invite" aria-label="Free BrainiLab account"><div><p class="post-account-kicker">Free account</p><h3>Keep your progress.</h3><p>${practice?'Save your next scores across devices.':'Your scores, streak and avatar, together on any device.'}</p>${practice?'<small>This practice round stays on this page.</small>':''}</div><div class="post-account-actions"><button type="button" data-join-account aria-label="Create a free account to save your progress">${practice?'Create free account':'Save my progress'} <span aria-hidden="true">→</span></button><button type="button" data-dismiss-account>Not now</button></div><p role="status" data-account-error hidden></p></aside>`;
  try{window.BrainiSiteAnalytics?.accountPrompt?.('render',practice?'practice_result':'game_result',gameId);}catch{}
  container.querySelector('[data-dismiss-account]').onclick=()=>{
   dismissed.add(container);visitDismissed=true;
   try{sessionStorage.setItem(dismissKey,'1');}catch{}
   try{window.BrainiSiteAnalytics?.accountPrompt?.('dismiss',practice?'practice_result':'game_result',gameId);}catch{}
   const fallback=container.closest('.post-game')?.querySelector('.post-primary')||container.parentElement.querySelector('a');
   refreshInvitations();fallback?.focus();
  };
  container.querySelector('[data-join-account]').onclick=async event=>{
   const button=event.currentTarget,error=container.querySelector('[data-account-error]');
   button.disabled=true;error.hidden=true;
   try{window.BrainiSiteAnalytics?.accountPrompt?.('click',practice?'practice_result':'game_result',gameId);}catch{}
   try{
    if(!window.BrainiAuth?.open)await window.BrainiPerf?.ensureCloud?.();
    if(!window.BrainiAuth?.open)throw Error('Sign-in unavailable');
    await window.BrainiAuth.open({source:practice?'practice_result':'game_result',mode:'signup'});
    try{window.BrainiSiteAnalytics?.accountPrompt?.('open',practice?'practice_result':'game_result',gameId);}catch{}
   }catch{error.hidden=false;error.textContent='We couldn’t open sign-in. Please try again. Your result is still here.';}
   finally{button.disabled=false;}
  };
 }
 function refreshInvitations(){for(const [root,options]of invitations){if(!root.isConnected){invitations.delete(root);continue;}inviteAccount(root,options);}}
 window.addEventListener('brainilab:authchange',refreshInvitations);
 const guides={worldflags:{slug:'how-to-learn-world-flags',title:'Spot the clues in a flag'},generalknowledge:{slug:'why-2100-is-not-a-leap-year',title:'The leap-year rule with a twist'},mathrush:{slug:'multiply-by-11-in-your-head',title:'Try a mental-maths shortcut'}};
 function review(answers=[]){
  if(!answers.length)return '';
  const rows=answers.map((a,i)=>({...a,position:a.position||i+1}));
  const missed=rows.filter(a=>!a.isCorrect),correct=rows.filter(a=>a.isCorrect);
  const items=list=>list.map(a=>`<article class="post-answer"><h4>${number(a.position)}. ${esc(a.questionText)}</h4><p class="post-answer-choice">${a.isCorrect?'Correct':a.skipped?'Skipped':'Your answer: '+esc(a.selectedAnswer??'No answer')}</p><p><strong>${esc(a.correctAnswer||'Answer unavailable')}</strong></p>${a.explanation?`<p>${esc(a.explanation)}</p>`:''}</article>`).join('');
  return `<div class="post-review">${missed.length?`<details data-post-missed><summary>Review ${missed.length} ${missed.length===1?'answer':'answers'} to revisit</summary>${items(missed)}</details>`:''}${correct.length?`<details><summary>${missed.length?'Your correct answers':'Review your answers'} · ${correct.length}</summary>${items(correct)}</details>`:''}</div>`;
 }
 const owner=()=>{const auth=window.BrainiData?.authState?.()||window.BrainiData?.getState?.()?.auth;return auth?.user?.id||auth?.anonymousPlayerId||auth?.guestUserId||'guest';};
 const verified=r=>r?.answersVerified===true||r?.answerVerificationStatus==='verified'||r?.dailyGameVerificationStatus==='verified'||r?.dailyAnswerVerificationStatus==='verified';
 function localStatus(result){
  if(!result.dailyNumber||result.practice||result.tryFirst)return null;
  const d=window.BrainiData?.daily?.(),day=window.BrainiData?.dateForDailyNumber?.(result.dailyNumber);
  if(!d||Number(d.number)!==Number(result.dailyNumber)||day!==new Date().toISOString().slice(0,10))return null;
  const model=window.BrainiDailyRules?.model(day),ids=window.BrainiData.dailyGameIdsForNumber?.(d.number)||[];
  const games=Object.fromEntries(ids.map(id=>{
   const recent=window.BrainiData.recentResults?.(id)?.find(r=>!r.practice&&Number(r.dailyNumber)===Number(d.number));
   const completed=!!d.completedGames?.includes(id)&&(!recent||verified(recent));
   return [id,{completed,points:d.dailyBreakdown?.[id]?.points||0}];
  }));
  return {dailyNumber:d.number,model,bonusChoice:d.bonusChoice,brainScore:d.brainScore,completedCount:Object.values(games).filter(g=>g.completed).length,dailyIds:ids,games};
 }
 function nextDaily(status){
  if(status?.model?.version==='daily-choice-v1'){
   if(!status.games?.[status.model.primary]?.completed)return {href:'/daily-quiz/',label:'Play the main Daily'};
   if(!status.bonusChoice)return {href:'/daily-quiz/#daily-extras',label:'Choose an optional extra'};
   if(!status.games?.[status.bonusChoice]?.completed)return {href:'/daily-quiz/#daily-extras',label:'Continue your extra'};
   return {href:'/games/',label:'Find another game',complete:true};
  }
  const id=(status?.dailyIds||[]).find(id=>id!=='brainmix'&&!status.games?.[id]?.completed),meta=window.BrainiDailyJourney?.META?.[id];
  if(meta)return {href:'/'+meta.href+(meta.dailyQuery?'?daily='+new Date().toISOString().slice(0,10):''),label:'Play '+meta.name};
  return status?.completedCount>=4?{href:'/games/',label:'Find another game'}:{href:'/daily-quiz/',label:'Continue Daily'};
 }
 function actionMarkup(container,options){
  const {result={},gameId,status:provided,next}=options,practice=result.practice||result.tryFirst;
  const providedDay=provided?.dailyNumber&&window.BrainiData?.dateForDailyNumber?.(provided.dailyNumber);
  const today=new Date().toISOString().slice(0,10),sameOwner=options.owner===owner();
  const resultDay=result.dailyNumber&&window.BrainiData?.dateForDailyNumber?.(result.dailyNumber);
  let status=practice||!sameOwner?null:localStatus(result);
  // A resolved cloud status can be newer than the local cache; only merge the same Daily/account.
  if(!practice&&sameOwner&&providedDay===today&&Number(provided.dailyNumber)===Number(result.dailyNumber)){
   const games={...provided.games,...status?.games};
   for(const [id,g]of Object.entries(provided.games||{}))if(g.completed)games[id]={...games[id],...g};
   status={...provided,...status,games,bonusChoice:status?.bonusChoice||provided.bonusChoice};
  }
  const pending=!practice&&resultDay===today&&(!sameOwner||!status?.games?.[gameId]?.completed);
  const gameChallenge=window.BrainiGameChallenge?.offer(gameId,result,options);
  const invite=gameChallenge||(!practice&&!pending&&status&&window.BrainiFriendChallenge?.buildInvite(status));
  const primary=pending?{href:'/daily-quiz/',label:'Back to Daily'}:status&&!practice?nextDaily(status):result.dailyNumber&&!practice?{href:'/daily-quiz/',label:'See today’s Daily'}:next||{href:'/games/',label:'Find another game'};
  const missed=(result.answerDetails||[]).filter(a=>!a.isCorrect).length;
  const reviewFirst=!gameChallenge&&!pending&&!status&&missed>=2&&number(result.correct)<number(result.total)*.6;
  const challengeFirst=gameChallenge?.rematch||primary.complete&&invite;
  const label=challengeFirst?(gameChallenge?.rematch?'Send a rematch':'Challenge a friend'):reviewFirst?'Review your answers':primary.label;
  const root=container.querySelector('.post-actions');
  const focused=document.activeElement,restoreFocus=root.contains(focused);
  const focusedAction=restoreFocus?focused.dataset.postAction:null;
  root.innerHTML=`${reviewFirst||challengeFirst?`<button type="button" class="post-primary" data-post-action="${challengeFirst?'challenge':'review'}">${label} <span aria-hidden="true">→</span></button>`:`<a class="post-primary" data-post-action="next" href="${esc(localHref(primary.href))}">${esc(label)} <span aria-hidden="true">→</span></a>`}${reviewFirst||challengeFirst?`<a class="post-secondary" data-post-action="next" href="${esc(localHref(primary.href))}">${esc(primary.label)}</a>`:`<button type="button" class="post-share">${gameChallenge?.rematch?'Send a rematch':invite?'Challenge a friend':'Share result'}</button>`}`;
  root.querySelector('[data-post-action="review"]')?.addEventListener('click',()=>{const d=container.querySelector('[data-post-missed]');if(d){d.open=true;d.querySelector('summary').focus();d.scrollIntoView?.({block:'nearest',behavior:'instant'});}});
  const share=event=>gameChallenge?window.BrainiGameChallenge.open(container,options,event.currentTarget):invite?window.BrainiFriendChallenge.open(status,event.currentTarget):window.BrainiShare?.open(gameId,result);
  root.querySelector('.post-share')?.addEventListener('click',share);root.querySelector('[data-post-action="challenge"]')?.addEventListener('click',share);
  if(gameChallenge){
   window.BrainiGameChallenge.render(container,options);
   if(options.challengeReady===false||!sameOwner)root.querySelectorAll('.post-share,[data-post-action="challenge"]').forEach(b=>b.disabled=true);
  }
  const note=container.querySelector('.post-next-note');
  note.textContent=!pending&&status?.model?.version==='daily-choice-v1'&&status.games?.[status.model.primary]?.completed&&!primary.complete?'Your Daily is done. The extra is up to you.':'';
  note.hidden=!note.textContent;
  if(restoreFocus){const target=focusedAction?Array.from(root.querySelectorAll('[data-post-action]')).find(el=>el.dataset.postAction===focusedAction):root.querySelector('.post-share');(target||root.querySelector('.post-primary'))?.focus({preventScroll:true});}
 }
 const presentation=(value,result)=>typeof value==='function'?value(result):value;
 function scorePresentation(gameId,result){
  const raw=number(result.score??result.points),daily=!!(!result.practice&&!result.tryFirst&&result.dailyNumber);
  const converted=daily&&typeof window.BrainiData?.dailyPointsForResult==='function';
  const points=converted?number(BrainiData.dailyPointsForResult(gameId,result)):raw;
  return {points,label:daily?'Daily points':'Game points',context:converted&&raw!==points?`From ${raw.toLocaleString('en-GB')} game points.`:''};
 }
 // Nov 2026: the score sits in a ring showing how much of the round went right. Word results
 // ("Solved in 3") keep their plain heading; a percentage headline fills the ring with that value.
 function ringPercent(result,headline,timed){
  const text=headline==null?'':String(headline).trim();
  if(text){const m=/^(\d{1,3})%$/.exec(text);return m?Math.min(100,Number(m[1])):null;}
  const correct=number(result.correct),total=number(result.total),accuracy=Number(result.accuracy);
  if(total>0)return Math.round(Math.min(1,Math.max(0,correct/total))*100);
  if(timed&&Number.isFinite(accuracy)&&accuracy>=0)return Math.round(Math.min(100,accuracy));
  return null;
 }
 function ringSvg(pct){return `<svg class="post-ring" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><circle class="post-ring-track" cx="60" cy="60" r="53"/>${pct>0?`<circle class="post-ring-fill" cx="60" cy="60" r="53" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100-pct}"/>`:''}</svg>`;}
 function ringClasses(pct){return pct==null?'':` has-ring${pct>=80?' is-great':''}${pct===100?' is-perfect':''}`;}
 function updateRing(root,result,headline,timed){
  const panel=root.querySelector('.post-score-panel.has-ring'),pct=ringPercent(result,headline,timed);
  if(!panel||pct==null||String(pct)===panel.dataset.ringPercent)return;
  panel.dataset.ringPercent=String(pct);panel.classList.toggle('is-great',pct>=80);panel.classList.toggle('is-perfect',pct===100);
  const old=panel.querySelector('.post-ring'),holder=document.createElement('div');holder.innerHTML=ringSvg(pct);
  if(old&&holder.firstElementChild)old.replaceWith(holder.firstElementChild);
 }
 function updatePresentation(root,options){
  const result=options.result,headline=presentation(options.headline,result),summary=presentation(options.summary,result);
  const score=root.querySelector('.post-score');
  if(headline!=null)score.textContent=headline;
  else score.innerHTML=options.timed?String(number(result.correct)):result.total?`${number(result.correct)}<span> / ${number(result.total)}</span>`:'Round complete';
  if(summary!=null)root.querySelector('.post-message').textContent=summary;
  const scoring=scorePresentation(options.gameId,result);
  root.querySelector('.post-points strong').textContent=scoring.points.toLocaleString('en-GB');
  root.querySelector('[data-points-label]').textContent=scoring.label;
  const context=root.querySelector('[data-score-context]');
  context.textContent=scoring.context;context.hidden=!scoring.context;
  updateRing(root,result,headline,options.timed);
  root.querySelectorAll('.post-metrics div').forEach(stat=>{if(stat.querySelector('dt')?.textContent==='Accuracy')stat.querySelector('dd').textContent=number(result.accuracy)+'%';});
 }
 function resolveStatus(container,options){
  if(!options.resolveDaily||options.result.practice||!options.result.dailyNumber)return;
  Promise.resolve().then(()=>window.BrainiDailyHub?.resolve(options.result.dailyNumber)).then(status=>{
   if(!status||mounted.get(container)!==options||options.owner!==owner()||!container.isConnected)return;
   options.status=status;actionMarkup(container,options);
  }).catch(()=>{/* Keep the local result and navigation when the cloud is unavailable. */});
 }
 function mount(container,options={}){
  if(!container)return;
  const {result={},gameId='brainmix',name='Brain Mix',difficulty='',ads=false,focus=true,timed=false,metrics=[],scoreLabel=null}=options;
  const headline=presentation(options.headline,result),summary=presentation(options.summary,result);
  const correct=number(result.correct),total=number(result.total),practice=result.practice||result.tryFirst;
  const scoring=scorePresentation(gameId,result),ring=ringPercent(result,headline,timed);
  const message=summary||(timed?(correct?'Time’s up. Here’s how your run went.':'Time’s up. Ready for another go?'):total&&correct===total?'Every answer right. Nicely done.':correct===0?'A fresh set of things to discover.':correct>=total*.8?'Nicely done. A few new discoveries, too.':'There’s always something new to learn.');
  const art=window.BrainiIcons?.world?.(gameId,'post-game-art is-world-art','','184px')||window.BrainiIcons?.game?.(gameId,'mini','post-game-art')||'';
  const guide=options.guide||guides[gameId]||({numberroute:{href:'/learn/paths/mental-maths-foundations/',title:'Build your mental-maths toolkit',kind:'Academy · Start with the basics'},connections:{href:'/learn/connections-puzzles-find-the-hidden-link/',title:'Find a link that fits every clue'},brainiword:{href:'/learn/repeated-letters-in-five-letter-word-games/',title:'When the same letter appears twice'},sequence:{href:'/learn/paths/patterns-and-reasoning/',title:'Find the pattern, then test it',kind:'Academy · Short lessons'},oddoneout:{href:'/learn/sorting-with-two-rules/',title:'Try sorting with two rules'},science:{href:'/learn/paths/sun-moon-and-time/',title:'Make sense of the sky',kind:'Academy · Start with the basics'},history:{href:'/learn/paths/calendars-explained/',title:'Calendars have some curious rules',kind:'Academy · Start with the basics'},sports:{href:'/learn/how-to-read-a-tennis-score/',title:'Why does tennis count 15, 30, 40?'},worldcapitals:{href:'/learn/why-canberra-is-australias-capital/',title:'Why Canberra, not Sydney?'},brainmix:{href:'/learn/remember-quiz-answers-tomorrow/',title:'Make a quiz answer stick'},higherlower:{href:'/learn/why-greenland-looks-so-big/',title:'Why maps can fool your eyes'},orderup:{href:'/learn/which-century-is-that-year/',title:'The century dates that trip us up'},topicrush:{href:'/learn/chunking-memory-familiar-groups/',title:'Give your memory a useful starting point'},survival:{href:'/learn/confidence-is-not-a-memory-test/',title:'How well do you really know an answer?'}})[gameId],feedbackId=/^[a-z]{1,30}$/.test(gameId)?gameId:'';
  const stats=metrics.length?`<dl class="post-metrics">${metrics.slice(0,3).map(m=>`<div><dt>${esc(m.label)}</dt><dd>${esc(m.value)}</dd></div>`).join('')}</dl>`:'';
  container.innerHTML=`<section class="post-game ${practice?'is-practice':''}" aria-label="Game result"><header class="post-heading"><span class="post-art" aria-hidden="true">${art}</span><div><p class="post-kicker">${esc(name)}${difficulty?' · '+esc(difficulty):''}</p><span class="post-complete">${practice?'Practice complete':'Round complete'} <span aria-hidden="true">✓</span></span></div></header><div class="post-score-panel${ringClasses(ring)}"${ring==null?'':` data-ring-percent="${ring}"`}>${ring==null?'':`<div class="post-ring-wrap">${ringSvg(ring)}${ring>=80?'<span class="post-burst" aria-hidden="true"></span>':''}`}<h2 tabindex="-1" class="post-score ${headline?'is-word-result':''}">${headline?esc(headline):timed?correct:total?`${correct}<span> / ${total}</span>`:'Round complete'}</h2><p class="post-score-label">${esc(scoreLabel??((total||timed)?'correct answers':''))}</p>${ring==null?'':'</div>'}<p class="post-message">${esc(message)}</p><p class="post-points"><strong>${scoring.points.toLocaleString('en-GB')}</strong> <span data-points-label>${scoring.label}</span>${Number.isFinite(result.timeSec)?'<span> · '+Math.floor(result.timeSec/60)+':'+String(result.timeSec%60).padStart(2,'0')+'</span>':''}</p><p class="post-score-context" data-score-context ${scoring.context?'':'hidden'}>${esc(scoring.context)}</p></div>${stats}<div class="post-actions"></div><p class="post-next-note" hidden></p><div role="status" aria-live="polite" data-result-reward="${esc(practice?'':result.clientResultId||'')}" data-result-game="${esc(gameId)}" data-result-daily="${number(result.dailyNumber)}">${window.BrainiContinuity?.rewardMarkup?.({...result,gameId})||''}</div>${readNextMarkup(guide)}${review(result.answerDetails)}<div class="post-footer"><a class="post-browse" data-post-action="browse" href="/games/">All games</a><a data-post-action="progress" href="/profile/?section=progress">My progress</a><a data-post-action="feedback" href="/suggestions/?context=post-game&amp;game=${feedbackId}">Give feedback</a></div>${ads?'<div class="brainilab-ad-slot brainilab-ad-slot-result" data-ad-slot="quiz_result" hidden></div>':''}</section>`;
  const liveOptions={...options,owner:owner(),gameId,result};mounted.set(container,liveOptions);actionMarkup(container,liveOptions);resolveStatus(container,liveOptions);
  const invitation=document.createElement('div');invitation.dataset.accountInvite='';(container.querySelector('.post-read-next')||container.querySelector('[data-result-reward]')).after(invitation);inviteAccount(invitation,{practice:!!practice,gameId});
  void returnToReading(container,liveOptions);
  const videoSlot=document.createElement('div');videoSlot.hidden=true;videoSlot.dataset.resultVideo='';
  container.querySelector('.post-footer').before(videoSlot);
  window.BrainiRelatedVideo?.mount(videoSlot,{gameId});
  window.BrainiContinuity?.animateReward?.(container.querySelector('[data-result-reward]'));
  if(focus)container.querySelector('.post-score').focus({preventScroll:true});
 }
 function refresh(){for(const [root,options]of mounted){
  if(!root.isConnected||!root.querySelector('.post-actions')){mounted.delete(root);continue;}
  const result=options.result;
  if(options.owner===owner()&&!result.practice&&result.clientResultId){
   const canonical=window.BrainiData?.recentResults?.(options.gameId)?.find(r=>r.clientResultId===result.clientResultId);
   if(verified(canonical)){
    Object.assign(result,canonical);
    updatePresentation(root,options);
   }
  }
  actionMarkup(root,options);
 }}
 window.addEventListener('brainilab:progressionchange',refresh);window.addEventListener('brainilab:daychange',refresh);window.addEventListener('brainilab:datachange',refresh);window.addEventListener('brainilab:authchange',refresh);
 // Render first. Saving and verification must never hold the completed round on screen.
 async function complete(container,options,{save,verify}={}){
  const result=options.result;
  const practice=!!(result.practice||result.tryFirst||new URLSearchParams(location.search).get('try')==='1');
  result.practice=practice;
  mount(container,{...options,challengeReady:false});
  container.querySelector('.post-game').scrollIntoView?.({block:'start',behavior:'instant'});
  const reward=container.querySelector('[data-result-reward]');
  const current=()=>container.contains(reward);
  const renderReward=()=>{
   if(!current())return;
   reward.dataset.resultReward=practice?'':result.clientResultId||'';
   const html=window.BrainiContinuity?.rewardMarkup?.({...result,gameId:options.gameId,practice})||'';
   if(window.BrainiContinuity?.updateReward)BrainiContinuity.updateReward(reward,html);else reward.innerHTML=html;
   window.BrainiContinuity?.animateReward?.(reward);
  };
  if(!practice)reward.textContent='Saving your result…';
  const timer=!practice?setTimeout(()=>{if(current())reward.textContent='Saving is taking longer than usual. Your result is shown above.';},8000):null;
  let confirmed;
  try{
   confirmed=await save();
   if(!confirmed)throw Error('Result unavailable');
  }catch{
   if(current()&&!practice)reward.textContent='Your score is shown above. Progress could not be saved; please check your connection.';
   return null;
  }finally{clearTimeout(timer);}
  Object.assign(result,confirmed,{practice});
  confirm(container,result);
  renderReward();
  refresh();
  try{
   const verified=await verify?.(confirmed);
   if(verified){
    Object.assign(result,verified,{practice});
    if(current()){
     updatePresentation(container,options);
    }
   }
  }catch{/* Saved results stay visible when verification is temporarily unavailable. */}
  renderReward();
  refresh();
  return result;
 }
 function confirm(container,result){const options=mounted.get(container);if(!options||options.owner!==owner())return;Object.assign(options.result,result);options.challengeReady=true;updatePresentation(container,options);actionMarkup(container,options);}
 document.addEventListener('DOMContentLoaded',readingNavigationReady);
 window.addEventListener('online',refreshReadingLinks);
 window.addEventListener('pageshow',readingNavigationReady);window.addEventListener('hashchange',readingNavigationReady);
 if(document.readyState!=='loading')readingNavigationReady();
 return {mount,complete,confirm,review,nextDaily,localStatus,refresh,inviteAccount,returnToReading};
})();
