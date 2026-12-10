/* Past Dailies (10 Dec 2026). The most visited daily-puzzle sites let visitors step back to the days they missed
   ("‹ Prev" on Daily Orbs). Here: the last seven main Dailies from the shared rotation, each playable as practice
   through the archive mode every Daily game already supports. Practice never adds points or changes the streak. */
window.BrainiDailyPast=(function(){
  const DAYS=7;
  function shift(day,offset){
    const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-offset);return d.toISOString().slice(0,10);
  }
  function label(day){
    return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  }
  function played(gameId,day){
    const number=window.BrainiData?.dailyNumberForDate?.(day);
    return (window.BrainiData?.recentResults?.(gameId)||[]).some(r=>
      String(r?.challengeDate||'').slice(0,10)===day||(!r?.practice&&number&&Number(r?.dailyNumber)===number));
  }
  function esc(text){return String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);}
  function days(today){
    const out=[];
    for(let i=1;i<=DAYS;i++){
      const day=shift(today,i),id=window.BrainiDailyRules?.lineup?.(day)?.[0],meta=window.BrainiDailyJourney?.META?.[id];
      if(!meta)continue;
      out.push({day,id,meta,number:window.BrainiData?.dailyNumberForDate?.(day)||null,done:played(id,day)});
    }
    return out;
  }
  function card(item){
    const icon=window.BrainiIcons?.game?BrainiIcons.game(item.meta.icon,'mini','braini-game-mini'):'';
    const href='/'+item.meta.href+'?archive='+encodeURIComponent(item.day);
    const state=item.done?'Played':'Play';
    return '<li><a class="daily-past-card'+(item.done?' is-played':'')+'" href="'+esc(href)+'" aria-label="'+esc(state+' the Daily of '+label(item.day)+': '+item.meta.name+', practice')+'">'+
      '<span class="daily-past-when"><time datetime="'+item.day+'">'+esc(label(item.day))+'</time>'+(item.number?'<small>Daily #'+Number(item.number)+'</small>':'')+'</span>'+
      '<span class="daily-past-game">'+icon+'<strong>'+esc(item.meta.name)+'</strong></span>'+
      '<span class="daily-past-state">'+(item.done?'Played ✓':'Play →')+'</span></a></li>';
  }
  let rendered='';
  function render(){
    const root=document.querySelector('[data-daily-past]');
    if(!root||!window.BrainiData?.todayKey)return;
    const items=days(BrainiData.todayKey());
    if(!items.length){root.hidden=true;return;}
    const markup='<div class="daily-past-head"><h2 id="daily-past-title">Missed a day?</h2>'+
      '<p>Play any of the last seven Dailies as practice. No points, and your streak stays as it is.</p></div>'+
      '<ol class="daily-past-list">'+items.map(card).join('')+'</ol>';
    if(markup!==rendered){root.innerHTML=markup;rendered=markup;}
    root.hidden=false;
  }
  document.addEventListener('DOMContentLoaded',render);
  for(const event of ['brainilab:datachange','brainilab:daychange','brainilab:authchange'])window.addEventListener(event,render);
  return {render,days};
})();
