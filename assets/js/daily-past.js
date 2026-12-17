/* Past Dailies (10 Dec 2026). The most visited daily-puzzle sites let visitors step back to the days they missed
   ("‹ Prev" on Daily Orbs). Here: the last seven main Dailies from the shared rotation, each playable as practice
   through the archive mode every Daily game already supports. Practice never adds points or changes the streak.
   Every past Daily (13 Dec 2026), after the archive of Waffle: one button opens all main Dailies since the rotation
   began, newest first and grouped by month. The same archive links, so practice only; #all-dailies opens it. */
window.BrainiDailyPast=(function(){
  const DAYS=7,MAX_ARCHIVE=800,HASH='#all-dailies';
  function shift(day,offset){
    const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-offset);return d.toISOString().slice(0,10);
  }
  function label(day){
    return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  }
  function shortLabel(day){
    return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',timeZone:'UTC'});
  }
  function monthLabel(key){
    return new Date(key+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  }
  function longDate(day){
    return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  }
  function played(gameId,day){
    const number=window.BrainiData?.dailyNumberForDate?.(day);
    return (window.BrainiData?.recentResults?.(gameId)||[]).some(r=>
      String(r?.challengeDate||'').slice(0,10)===day||(!r?.practice&&number&&Number(r?.dailyNumber)===number));
  }
  function esc(text){return String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);}
  function entry(day){
    const id=window.BrainiDailyRules?.lineup?.(day)?.[0],meta=window.BrainiDailyJourney?.META?.[id];
    if(!meta)return null;
    return {day,id,meta,number:window.BrainiData?.dailyNumberForDate?.(day)||null,done:played(id,day)};
  }
  function days(today){
    const out=[];
    for(let i=1;i<=DAYS;i++){const item=entry(shift(today,i));if(item)out.push(item);}
    return out;
  }
  // Yesterday back to the first day of the shared rotation, never today and never a day before it.
  function archiveDays(today){
    const start=String(window.BrainiDailyRules?.config?.startsOn||''),out=[];
    if(!/^\d{4}-\d{2}-\d{2}$/.test(start))return out;
    for(let i=1;i<=MAX_ARCHIVE;i++){
      const day=shift(today,i);if(day<start)break;
      const item=entry(day);if(item)out.push(item);
    }
    return out;
  }
  function href(item){return '/'+item.meta.href+'?archive='+encodeURIComponent(item.day);}
  function ariaLabel(item){return (item.done?'Played':'Play')+' the Daily of '+label(item.day)+': '+item.meta.name+', practice';}
  function icon(item){return window.BrainiIcons?.game?BrainiIcons.game(item.meta.icon,'mini','braini-game-mini'):'';}
  function card(item){
    return '<li><a class="daily-past-card'+(item.done?' is-played':'')+'" href="'+esc(href(item))+'" aria-label="'+esc(ariaLabel(item))+'">'+
      '<span class="daily-past-when"><time datetime="'+item.day+'">'+esc(label(item.day))+'</time>'+(item.number?'<small>Daily #'+Number(item.number)+'</small>':'')+'</span>'+
      '<span class="daily-past-game">'+icon(item)+'<strong>'+esc(item.meta.name)+'</strong></span>'+
      '<span class="daily-past-state">'+(item.done?'Played ✓':'Play →')+'</span></a></li>';
  }
  function row(item){
    return '<li><a class="daily-archive-row'+(item.done?' is-played':'')+'" href="'+esc(href(item))+'" aria-label="'+esc(ariaLabel(item))+'" data-focus-key="day-'+item.day+'">'+
      '<span class="daily-archive-when"><time datetime="'+item.day+'">'+esc(shortLabel(item.day))+'</time>'+(item.number?'<small>#'+Number(item.number)+'</small>':'')+'</span>'+
      '<span class="daily-archive-game">'+icon(item)+'<strong>'+esc(item.meta.name)+'</strong></span>'+
      '<span class="daily-archive-state" aria-hidden="true">'+(item.done?'✓':'Play')+'</span></a></li>';
  }
  let expanded=false,initial=true,seeded=false,rendered='';
  const open=new Set();
  function months(items){
    const groups=[];
    for(const item of items){
      const key=item.day.slice(0,7),last=groups[groups.length-1];
      if(last&&last.key===key)last.items.push(item);else groups.push({key,items:[item]});
    }
    return groups;
  }
  function archiveMarkup(items){
    const groups=months(items);
    if(!seeded&&groups[0]){seeded=true;open.add(groups[0].key);} // the newest month starts open, once
    const start=String(window.BrainiDailyRules?.config?.startsOn||'');
    return '<p class="daily-archive-intro">Every Daily since '+esc(longDate(start))+', newest first. Each one plays as practice.</p>'+
      groups.map(g=>{
        const count=g.items.length,done=g.items.filter(i=>i.done).length;
        return '<details class="daily-archive-month" data-month="'+g.key+'"'+(open.has(g.key)?' open':'')+'>'+
          '<summary data-focus-key="month-'+g.key+'"><span class="daily-archive-month-name">'+esc(monthLabel(g.key))+'</span>'+
          '<small>'+count+' Dail'+(count===1?'y':'ies')+(done?' · '+done+' played':'')+'</small></summary>'+
          '<ol class="daily-archive-list">'+g.items.map(row).join('')+'</ol></details>';
      }).join('');
  }
  function focusKey(root){
    const el=document.activeElement;
    return el&&root.contains?.(el)?el.getAttribute?.('data-focus-key'):null;
  }
  function render(){
    const root=document.querySelector('[data-daily-past]');
    if(!root||!window.BrainiData?.todayKey)return;
    const today=BrainiData.todayKey(),items=days(today);
    if(!items.length){root.hidden=true;return;}
    const all=archiveDays(today);
    if(initial){initial=false;if(window.location?.hash===HASH&&all.length)expanded=true;}
    const more=all.length>items.length;
    if(!more)expanded=false;
    const markup='<div class="daily-past-head"><h2 id="daily-past-title">Missed a day?</h2>'+
      '<p>Play any of the last seven Dailies as practice. No points, and your streak stays as it is.</p></div>'+
      '<ol class="daily-past-list">'+items.map(card).join('')+'</ol>'+
      (more?'<div class="daily-past-more"><button type="button" class="daily-past-toggle" data-archive-toggle data-focus-key="toggle" aria-expanded="'+expanded+'" aria-controls="all-dailies">'+
        (expanded?'Hide past Dailies':'See all '+all.length+' past Dailies')+'</button></div>'+
        '<div class="daily-archive" id="all-dailies"'+(expanded?'':' hidden')+'>'+(expanded?archiveMarkup(all):'')+'</div>':'');
    if(markup!==rendered){
      const key=focusKey(root);
      root.innerHTML=markup;rendered=markup;
      if(key)root.querySelector?.('[data-focus-key="'+key+'"]')?.focus?.();
    }
    root.hidden=false;
  }
  function toggleArchive(force){
    expanded=typeof force==='boolean'?force:!expanded;
    render();
    try{
      const url=window.location?(location.pathname+location.search+(expanded?HASH:'')):null;
      if(url&&window.history?.replaceState)history.replaceState(history.state,'',url);
    }catch(e){}
    return expanded;
  }
  function onClick(event){
    const button=event.target?.closest?.('[data-archive-toggle]');
    if(!button)return;
    event.preventDefault?.();
    toggleArchive();
  }
  function onToggle(event){
    const details=event.target;
    if(!details?.matches?.('.daily-archive-month'))return;
    const key=details.getAttribute('data-month');
    if(details.open)open.add(key);else open.delete(key); // the next render writes the same open state back
  }
  document.addEventListener('DOMContentLoaded',()=>{
    render();
    if(expanded)document.getElementById?.('all-dailies')?.scrollIntoView?.({block:'start'});
  });
  document.addEventListener('click',onClick);
  document.addEventListener('toggle',onToggle,true);
  for(const event of ['brainilab:datachange','brainilab:daychange','brainilab:authchange'])window.addEventListener(event,render);
  return {render,days,archiveDays,toggleArchive,onToggle};
})();
