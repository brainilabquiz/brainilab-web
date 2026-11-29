/* Authoritative eligibility/extra selection before mounting a scored game. */
window.BrainiDailyChoiceGuard=(()=>{
 const paths={brainmix:'brain-mix',brainiword:'brainiword',orderup:'order-up',topicrush:'topic-rush',connections:'connections',oddoneout:'odd-one-out',higherlower:'higher-lower',mathrush:'math-rush',numberroute:'number-route',sequence:'sequence'};
 const params=new URLSearchParams(location.search);
 const game=Object.keys(paths).find(id=>location.pathname.split('/').includes(paths[id]));
 const day=params.get('daily')||new Date().toISOString().slice(0,10);
 const dailyOnly=['brainmix','brainiword','orderup','topicrush'].includes(game);
 const active=!!game&&(params.has('daily')||dailyOnly)&&!params.has('archive')&&params.get('try')!=='1'&&window.BrainiDailyRules?.active(day);
 let pending;
 async function rpc(client,name,args){let timer;try{return await Promise.race([client.rpc(name,args),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Connection timed out')),8000);})]);}finally{clearTimeout(timer);}}
 async function validate(){
  if(!active)return {allowed:true};
  if(day!==new Date().toISOString().slice(0,10))return {allowed:false,retryable:false,message:'That link is for a different Daily. Choose today’s Daily or browse all games.'};
  const ids=BrainiDailyRules.lineup(day);
  if(!ids.includes(game))return {allowed:false,retryable:false,message:'This game is not in today’s Daily. Choose today’s Daily or browse all games.'};
  try{
   const client=window.BrainiBackendAuth?.getClient?.();
   if(!client)throw new Error('Connection unavailable');
   const {data,error}=await rpc(client,'get_brainilab_daily_lineup',{p_challenge_date:day});
   if(error)throw error;
   if(data?.rules_version!=='daily-choice-v1'||JSON.stringify(data.games)!==JSON.stringify(ids)||data.max_score!==3500||data.extra_max!==1000)throw new Error('Daily rules are updating');
   if(game!==ids[0]){
    // The server can only accept an extra after a verified main Daily. Without a session, or as a guest who has not
    // finished the main game in this browser, it would refuse: say so here instead of creating a guest and failing.
    // Signed-in players may have finished on another device, so they still ask the server.
    const existing=typeof BrainiBackendAuth?.getSession==='function'?await BrainiBackendAuth.getSession().catch(()=>undefined):undefined;
    const mainDone=(window.BrainiData?.daily?.().completedGames||[]).includes(ids[0]);
    if(!mainDone&&(existing===null||existing?.user?.is_anonymous))return {allowed:false,retryable:false,message:'Complete the main Daily first, then come back for your extra.'};
    let sessionTimer;
    try{await Promise.race([BrainiBackendAuth.ensurePlayerSession(),new Promise((_,reject)=>{sessionTimer=setTimeout(()=>reject(new Error('Connection timed out')),8000);})]);}finally{clearTimeout(sessionTimer);}
    const chosen=await rpc(client,'choose_brainilab_daily_extra',{p_game_id:game,p_challenge_date:day});
    if(chosen.error)throw chosen.error;
    BrainiData.setDailyBonusChoice(chosen.data.game_id);
   }
   return {allowed:true};
  }catch(error){
   const text=String(error?.message||'');
   return {allowed:false,message:text.includes('already chosen')?'You have already chosen your extra for today.':text.includes('main Daily first')?'Complete the main Daily first. If you just finished, wait for your result to sync.':'Your Daily could not be checked. Please reconnect and try again.'};
  }
 }
 async function check(root){
  if(!active)return false;
  pending ||=validate();
  const result=await pending;
  if(result.allowed)return false;
  const target=root||document.querySelector('.labgame-shell');
  if(target){
   // Keep the game's own header (name, picture, one-line description): people arriving from search still see what
   // the game is. Everything below it gives way to the explanation and the ways forward.
   const top=target.querySelector(':scope>:is(.daily-mechanic-top,.brainiword-top,.labgame-top)');
   const panel=document.createElement('section');panel.className='daily-load-error';panel.setAttribute('role','status');
   panel.innerHTML='<h2>Let’s get you to the right game</h2><p></p><div class="daily-load-error-actions"><a class="btn" href="/daily-quiz/">Today’s Daily</a><a class="btn-light" href="/games/">All games</a><button class="btn-light" type="button">Retry</button></div>';
   panel.querySelector('p').textContent=result.message;
   const retry=panel.querySelector('button');
   if(result.retryable===false)retry.remove();
   else retry.onclick=()=>location.reload();
   if(top){[...target.children].forEach(el=>{if(el!==top)el.remove();});top.after(panel);}
   else target.replaceChildren(panel);
  }
  return true;
 }
 return {active,check};
})();
