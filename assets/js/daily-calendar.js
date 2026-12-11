/* Month calendar (10 Dec 2026), after the monthly calendar on Sudoku.com: the days of the month on which you finished
   the main Daily. The days come from the server (get_my_daily_calendar, the same rule as the streak card). Signed-out
   visitors and any error keep the calendar hidden: an empty calendar must never claim that someone did not play. */
window.BrainiDailyCalendar=(function(){
  const FIRST_DAY='2026-08-29'; // public Daily #1
  const MONTHS_BACK=12,TIMEOUT_MS=10000;
  const WEEKDAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const cache=new Map();
  let month=null,owner=null,rendered='',job=0,bound=null,focusNav='';
  const esc=text=>String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  const today=()=>window.BrainiData?.todayKey?.()||new Date().toISOString().slice(0,10);
  function shiftMonth(value,delta){
    const [y,m]=value.split('-').map(Number);return new Date(Date.UTC(y,m-1+delta,1)).toISOString().slice(0,7);
  }
  function earliest(current){
    const limit=shiftMonth(current,-MONTHS_BACK),first=FIRST_DAY.slice(0,7);return limit>first?limit:first;
  }
  function monthName(value){
    return new Date(value+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  }
  function dayName(date){
    return new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  }
  function cells(value,now,done){
    const [y,m]=value.split('-').map(Number),count=new Date(Date.UTC(y,m,0)).getUTCDate();
    const lead=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,out=Array.from({length:lead},()=>null);
    for(let d=1;d<=count;d++){
      const date=value+'-'+String(d).padStart(2,'0');
      out.push({date,day:d,state:date<FIRST_DAY?'before':date>now?'future':done.has(date)?'done':date===now?'today':'missed'});
    }
    return out;
  }
  const SPOKEN={done:'Daily completed',missed:'no Daily',today:'today, not completed yet',future:'still to come',before:'before the first Daily'};
  function cell(c){
    if(!c)return '<li class="is-blank" aria-hidden="true"></li>';
    return '<li class="is-'+c.state+'"><time datetime="'+c.date+'" aria-hidden="true">'+c.day+'</time>'+
      (c.state==='done'?'<span class="daily-calendar-tick" aria-hidden="true">✓</span>':'')+
      '<span class="daily-calendar-sr">'+esc(dayName(c.date)+': '+SPOKEN[c.state])+'</span></li>';
  }
  function markup(value,now,data){
    const list=cells(value,now,data.days),current=now.slice(0,7),first=earliest(current);
    const open=list.filter(c=>c&&(c.state==='done'||c.state==='missed'||c.state==='today'));
    const done=open.filter(c=>c.state==='done').length,total=open.length;
    const note=total?(done&&done===total?'Every Daily so far. ':'')+done+' of '+total+' '+(total===1?'day':'days')+(value===current?' so far':''):'No Dailies yet this month';
    const prev=value>first?shiftMonth(value,-1):'',next=value<current?shiftMonth(value,1):'';
    const nav=(dir,target,symbol)=>'<button type="button" class="daily-calendar-step" data-calendar-step="'+dir+'"'+
      (target?' data-calendar-month="'+target+'" aria-label="'+(dir==='prev'?'Previous':'Next')+' month, '+esc(monthName(target))+'"':' disabled aria-label="'+(dir==='prev'?'No earlier months':'No later months')+'"')+'>'+symbol+'</button>';
    return '<div class="daily-calendar-head"><div><h2 id="daily-calendar-title">Your Daily calendar</h2>'+
      '<p class="daily-calendar-note">'+esc(note)+'</p></div>'+
      '<div class="daily-calendar-nav">'+nav('prev',prev,'‹')+'<strong id="daily-calendar-month" aria-live="polite">'+esc(monthName(value))+'</strong>'+nav('next',next,'›')+'</div></div>'+
      '<div class="daily-calendar-body"><div class="daily-calendar-weekdays" aria-hidden="true">'+WEEKDAYS.map(d=>'<span>'+d+'</span>').join('')+'</div>'+
      '<ol class="daily-calendar-grid" aria-labelledby="daily-calendar-title daily-calendar-month">'+list.map(cell).join('')+'</ol></div>'+
      '<p class="daily-calendar-key"><span class="daily-calendar-swatch is-done" aria-hidden="true">✓</span>Main Daily completed (UTC days)</p>';
  }
  async function load(value,{force=false}={}){
    const auth=window.BrainiBackendAuth;
    if(!auth?.isConfigured?.())return null;
    const session=await auth.getSession?.(),user=session?.user?.id;
    if(!user)return null;
    if(user!==owner){cache.clear();owner=user;}
    if(!force&&cache.has(value))return cache.get(value);
    const sb=auth.getClient?.();if(!sb)return null;
    let timer;
    const {data,error}=await Promise.race([
      sb.rpc('get_my_daily_calendar',{p_month:value+'-01'}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Calendar timed out')),TIMEOUT_MS);})
    ]).finally(()=>clearTimeout(timer));
    if(error)throw error;
    if(!data||data.month!==value||!Array.isArray(data.days))throw new Error('Unexpected calendar');
    const result={days:new Set(data.days.map(d=>String(d).slice(0,10)).filter(d=>d.slice(0,7)===value))};
    cache.set(value,result);
    return result;
  }
  function bind(root){
    if(bound===root)return;bound=root;
    root.addEventListener('click',event=>{
      const button=event.target.closest?.('[data-calendar-month]');
      if(!button||button.disabled)return;
      focusNav=button.dataset.calendarStep||'';month=button.dataset.calendarMonth;render();
    });
  }
  async function render({force=false}={}){
    const root=document.querySelector('[data-daily-calendar]');
    if(!root)return;
    bind(root);
    const now=today(),current=now.slice(0,7);
    if(!month||month>current||month<earliest(current))month=current;
    const value=month,mine=++job;
    let data=null;
    try{data=await load(value,{force});}catch(error){data=null;}
    if(mine!==job)return;
    if(!data&&value!==current){month=current;focusNav='';return render();}
    if(!data){root.hidden=true;root.innerHTML='';rendered='';return;}
    const html=markup(value,now,data);
    if(html!==rendered){root.innerHTML=html;rendered=html;}
    root.hidden=false;
    if(focusNav){
      const again=root.querySelector('[data-calendar-step="'+focusNav+'"]');
      (again&&!again.disabled?again:root.querySelector('.daily-calendar-step:not([disabled])'))?.focus();
      focusNav='';
    }
  }
  if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',()=>render());
  if(typeof window.addEventListener==='function'){
    window.addEventListener('brainilab:authchange',()=>{cache.clear();owner=null;month=null;render();});
    window.addEventListener('brainilab:daychange',()=>render());
    // The server summary changed (a Daily was verified): read the current month again.
    window.addEventListener('brainilab:progressionchange',()=>{if(month===today().slice(0,7))render({force:true});});
  }
  return {render,cells,markup,earliest};
})();
