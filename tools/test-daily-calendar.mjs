import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Month calendar on the Daily page (10 Dec 2026): completed main Dailies of the month, from the server only.
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const [calendar,bundle,page,css,builder,sql,progression]=await Promise.all([
  'assets/js/daily-calendar.js','assets/js/daily-overview.bundle.js','daily-quiz/index.html','assets/css/daily-discovery.css',
  'tools/rebuild-bundles.py','supabase/migrations/20261210223000_daily_month_calendar.sql',
  'supabase/migrations/20260930052528_daily_main_and_chosen_extra.sql'
].map(read)).then(files=>files.map(text=>text.replace(/\r\n/g,'\n')));

function run({today='2026-12-10',session={user:{id:'u1'}},reply}={}){
  const root={hidden:true,innerHTML:'',listeners:{},addEventListener(type,fn){this.listeners[type]=fn;},querySelector:()=>null};
  const events={},calls=[];
  const ctx={Date,Number,String,Array,Set,Map,Math,Promise,Error,JSON,setTimeout,clearTimeout,
    document:{querySelector:s=>s==='[data-daily-calendar]'?root:null,addEventListener(){}}};
  ctx.window=ctx;ctx.addEventListener=(type,fn)=>{events[type]=fn;};
  ctx.BrainiData={todayKey:()=>today};
  ctx.BrainiBackendAuth={isConfigured:()=>true,getSession:async()=>session,getClient:()=>({rpc:async(name,args)=>{calls.push([name,args]);return reply(args);}})};
  vm.createContext(ctx);vm.runInContext(calendar,ctx);
  return {ctx,root,events,calls};
}
const ok=days=>args=>({data:{month:args.p_month.slice(0,7),today:'2026-12-10',days},error:null});
const plain=value=>JSON.parse(JSON.stringify(value));

// The grid: Monday first, every day of the month, states from the server's days and today's date.
const {ctx}=run({reply:ok([])});
const dec=plain(ctx.BrainiDailyCalendar.cells('2026-12','2026-12-10',new Set(['2026-12-01','2026-12-09'])));
assert.equal(dec.length,1+31,'1 December 2026 is a Tuesday: one blank before it');
assert.equal(dec[0],null);
assert.deepEqual(dec.slice(1,4).map(c=>c.state),['done','missed','missed']);
assert.equal(dec[9].state,'done');assert.equal(dec[10].state,'today');assert.equal(dec[11].state,'future');
const aug=plain(ctx.BrainiDailyCalendar.cells('2026-08','2026-12-10',new Set()));
assert.equal(aug.filter(c=>c&&c.state==='before').length,28,'Days before Daily #1 (29 Aug 2026) are not counted as missed');
assert.equal(ctx.BrainiDailyCalendar.earliest('2026-12'),'2026-08','Never earlier than the first Daily');
assert.equal(ctx.BrainiDailyCalendar.earliest('2028-03'),'2027-03','At most twelve months back, as the server allows');

// Rendering with a signed-in player: asks the server for this month only and shows the count.
{
  const t=run({reply:ok(['2026-12-01','2026-12-03','2026-12-09','2026-11-30','junk'])});
  await t.ctx.BrainiDailyCalendar.render();
  assert.deepEqual(plain(t.calls),[['get_my_daily_calendar',{p_month:'2026-12-01'}]]);
  assert.equal(t.root.hidden,false);
  const h=t.root.innerHTML;
  assert.match(h,/<h2 id="daily-calendar-title">Your Daily calendar<\/h2>/);
  assert.match(h,/<p class="daily-calendar-note">3 of 10 days so far<\/p>/,'Days of another month in the reply are ignored');
  assert.match(h,/<strong id="daily-calendar-month" aria-live="polite">December 2026<\/strong>/);
  assert.match(h,/data-calendar-month="2026-11" aria-label="Previous month, November 2026"/);
  assert.match(h,/data-calendar-step="next" disabled aria-label="No later months"/,'No months after the current one');
  assert.equal((h.match(/<li class="is-done">/g)||[]).length,3);
  assert.match(h,/<li class="is-done"><time datetime="2026-12-09" aria-hidden="true">9<\/time><span class="daily-calendar-tick" aria-hidden="true">✓<\/span><span class="daily-calendar-sr">Wednesday 9 December: Daily completed<\/span><\/li>/);
  assert.match(h,/<li class="is-today">[^]*?Thursday 10 December: today, not completed yet/);
  assert.match(h,/<li class="is-missed">[^]*?Wednesday 2 December: no Daily/);
  assert.match(h,/<li class="is-future">[^]*?Friday 11 December: still to come/);
  assert.match(h,/aria-labelledby="daily-calendar-title daily-calendar-month"/);
  assert.match(h,/<div class="daily-calendar-body"><div class="daily-calendar-weekdays" aria-hidden="true"><span>Mon<\/span>[^]*<\/ol><\/div><p class="daily-calendar-key">/,'Weekdays and days are grouped so the month can sit beside the heading');
  assert.match(h,/Main Daily completed \(UTC days\)/,'The key says what a marked day means and which day boundary is used');

  // Previous month: one more read, then back from the cache.
  t.root.listeners.click({target:{closest:()=>({disabled:false,dataset:{calendarMonth:'2026-11',calendarStep:'prev'}})}});
  await new Promise(r=>setTimeout(r,0));await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(plain(t.calls.at(-1)),['get_my_daily_calendar',{p_month:'2026-11-01'}]);
  assert.match(t.root.innerHTML,/November 2026/);
  assert.match(t.root.innerHTML,/<p class="daily-calendar-note">1 of 30 days<\/p>/,'A past month counts all its days and drops "so far"');
  const before=t.calls.length;
  t.root.listeners.click({target:{closest:()=>({disabled:false,dataset:{calendarMonth:'2026-12',calendarStep:'next'}})}});
  await new Promise(r=>setTimeout(r,0));await new Promise(r=>setTimeout(r,0));
  assert.equal(t.calls.length,before,'Months already read come from the cache');

  // A verified Daily changes the server summary: read the current month again.
  t.events['brainilab:progressionchange']();
  await new Promise(r=>setTimeout(r,0));await new Promise(r=>setTimeout(r,0));
  assert.equal(t.calls.length,before+1);
}

// Every day so far.
{
  const t=run({today:'2026-12-02',reply:args=>({data:{month:'2026-12',today:'2026-12-02',days:['2026-12-01','2026-12-02']},error:null})});
  await t.ctx.BrainiDailyCalendar.render();
  assert.match(t.root.innerHTML,/Every Daily so far\. 2 of 2 days so far/);
}

// Never claim someone did not play: no session, a missing function, an error or an odd reply keep it hidden.
for(const [name,options] of [
  ['signed out',{session:null,reply:ok([])}],
  ['function not deployed yet',{reply:()=>({data:null,error:{code:'PGRST202',message:'Could not find the function'}})}],
  ['other month in the reply',{reply:()=>({data:{month:'2026-11',days:[]},error:null})}],
  ['no days array',{reply:args=>({data:{month:args.p_month.slice(0,7)},error:null})}],
]){
  const t=run(options);t.root.hidden=false;t.root.innerHTML='stale';
  await t.ctx.BrainiDailyCalendar.render();
  assert.equal(t.root.hidden,true,name);
  assert.equal(t.root.innerHTML,'',name);
}
// A failing earlier month falls back to the current one instead of hiding the calendar.
{
  const t=run({reply:args=>args.p_month==='2026-11-01'?{data:null,error:{message:'offline'}}:ok(['2026-12-01'])(args)});
  await t.ctx.BrainiDailyCalendar.render();
  t.root.listeners.click({target:{closest:()=>({disabled:false,dataset:{calendarMonth:'2026-11',calendarStep:'prev'}})}});
  for(let i=0;i<6;i++)await new Promise(r=>setTimeout(r,0));
  assert.equal(t.root.hidden,false);
  assert.match(t.root.innerHTML,/December 2026/);
}
// Signing in as someone else clears what was read for the previous person.
{
  let session={user:{id:'u1'}};
  const t=run({reply:ok(['2026-12-01'])});
  t.ctx.BrainiBackendAuth.getSession=async()=>session;
  await t.ctx.BrainiDailyCalendar.render();
  session={user:{id:'u2'}};
  const before=t.calls.length;
  await t.ctx.BrainiDailyCalendar.render();
  assert.equal(t.calls.length,before+1,'Another account never reuses the first account\'s days');
}

// Page, bundle and styles.
assert.ok(page.includes('<section class="daily-past wrap" data-daily-past aria-labelledby="daily-past-title" hidden></section>\n<section class="daily-calendar wrap" data-daily-calendar aria-labelledby="daily-calendar-title" hidden></section>'),
  'The calendar sits right after "Missed a day?" and starts hidden');
assert.match(builder,/'daily-past\.js','daily-calendar\.js','anytime-browser\.js'\]/);
assert.ok(bundle.includes('/* ===== daily-calendar.js ===== */\n\n'+calendar.trimEnd()+'\n'),'The Daily page bundle carries the current calendar code');
for(const rule of ['.daily-calendar-grid{list-style:none','.daily-calendar-grid li.is-done{background:var(--yellow','.daily-calendar-grid li.is-today{border:2px solid','.daily-calendar-sr{position:absolute','@media(forced-colors:active){.daily-calendar-grid li.is-done'])
  assert.ok(css.includes(rule),rule);
assert.match(css,/@media\(max-width:760px\)\{\.daily-calendar\{[^\n]*\.daily-calendar-grid li\{border-radius:10px;font-size:14px;min-height:0\}/);
assert.match(css,/@media\(min-width:900px\)\{\.daily-calendar\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,440px\)/,'On wide screens the heading and month steps sit beside a compact month');
assert.match(css,/\.daily-calendar-body\{max-width:440px\}/);
assert.ok(css.includes('.daily-calendar[hidden]{display:none!important}'),'The wide-screen grid layout never shows a hidden, empty calendar');

// The server function: the caller's own rows, read-only, the streak card's completion rule, a bounded month range.
assert.match(sql,/create or replace function public\.get_my_daily_calendar\(p_month date default null\)\s+returns jsonb\s+language plpgsql\s+stable\s+security definer\s+set search_path = ''/);
assert.match(sql,/v_user uuid := \(select auth\.uid\(\)\);/);
assert.match(sql,/if v_user is null then\s+raise exception/);
assert.match(sql,/where ds\.user_id = v_user\s/);
assert.match(sql,/v_start < \(v_this_month - interval '12 months'\)::date/);
assert.doesNotMatch(sql,/\b(insert|update|delete)\b/i,'Read-only');
const rule="coalesce(ds.daily_games_completed,0)>0 and (d.day::date<public.brainilab_daily_choice_starts() or coalesce(ds.full_daily,false))";
assert.ok(progression.includes(rule),'The streak card rule this mirrors is unchanged');
assert.match(sql,/and coalesce\(ds\.daily_games_completed, 0\) > 0\s+and \(ds\.stat_date < public\.brainilab_daily_choice_starts\(\) or coalesce\(ds\.full_daily, false\)\)/);
assert.match(sql,/revoke all on function public\.get_my_daily_calendar\(date\) from public, anon, authenticated;\s+grant execute on function public\.get_my_daily_calendar\(date\) to authenticated;/);

console.log('Daily calendar: month grid, server days only, hidden without data, month steps, cache, page, bundle, styles and SQL OK');
