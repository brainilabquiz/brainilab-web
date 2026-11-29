import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);

// Rankings podium (Nov 2026): the first three stand on a navy stage above the list. The table keeps every row for
// assistive technology (the podium is aria-hidden); the three podium rows are only hidden visually.
const dom=new JSDOM(readFileSync('rankings/index.html','utf8'),{url:'https://brainilabgames.com/rankings/',runScripts:'outside-only'}),w=dom.window;
const row=(rank,name,score,isMe=false)=>({rank,name,score,isMe,level:12,country:'ES'});
let data={rows:[row(1,'Ada <b>Bold</b>',14299),row(2,'Me',12299,true),row(3,'Third',5500),row(4,'Fourth',4811),row(5,'Fifth',3983)],user:row(2,'Me',12299,true),totalPlayers:5,leaderboardEnabled:true,metricLabel:'Brain Score'};
w.BrainiData={authState:()=>({status:'authenticated',user:{source:'supabase'}}),player:()=>({xp:200,level:4})};
w.BrainiBackendAuth={isConfigured:()=>true};w.BrainiIcons={product:()=>'<svg></svg>',groupCrest:()=>'<svg class="ranking-crest"></svg>'};
w.BrainiRankingsCloud={individual:async()=>data};
w.BrainiFriends={ranking:async()=>data};w.BrainiGroups={ranking:async()=>({...data,myGroups:[{eligible:true}]})};
w.BrainiAuth={open:()=>{}};
for(const file of ['player-personalities.js','avatar-design.js','avatar-studio-art.js','progression-ui.js','rankings.js'])w.eval(readFileSync('assets/js/'+file,'utf8'));
await new Promise(r=>setTimeout(r,0));
const root=w.document.querySelector('#rankingsRoot');

const board=root.querySelector('.ranking-board');
assert.ok(board.classList.contains('has-podium'));
const podium=board.querySelector('.ranking-podium');
assert.equal(podium.getAttribute('aria-hidden'),'true','the drawing repeats the table, so it is hidden from assistive technology');
assert.ok(podium.compareDocumentPosition(board.querySelector('[role=table]'))&w.Node.DOCUMENT_POSITION_FOLLOWING,'the podium sits above the list');
const steps=[...podium.querySelectorAll('.podium-step')];
assert.equal(steps.length,3);
assert.deepEqual(steps.map(s=>s.className.match(/place-\d/)[0]),['place-1','place-2','place-3']);
assert.equal(steps[0].querySelector('.podium-name').innerHTML.includes('<b>'),false,'names are escaped');
assert.match(steps[0].querySelector('.podium-name').textContent,/Ada <b>Bold<\/b>/);
assert.equal(steps[0].querySelector('.podium-score').textContent,w.eval('(14299).toLocaleString()'),'the score uses the same formatting as the table');
assert.equal(steps[0].querySelector('.podium-plinth').textContent.trim(),'1');
assert.ok(steps[1].classList.contains('is-me'));assert.match(steps[1].querySelector('.podium-name').textContent,/You/);
assert.ok(steps[0].querySelector('.podium-art .rank-avatar'),'big avatar on the podium');
assert.match(steps[0].querySelector('.podium-detail').textContent,/Lv 12/);
assert.equal(podium.querySelectorAll('a,button,input,select,[tabindex]').length,0,'nothing focusable inside the hidden drawing');

// The table still lists everyone; only the first three rows are marked for visual hiding.
const rows=[...root.querySelectorAll('[role=table] .ranking-row')];
assert.equal(rows.length,5);
assert.deepEqual(rows.map(r=>r.classList.contains('in-podium')),[true,true,true,false,false]);
assert.ok(rows[1].classList.contains('is-me'));

// Fewer than three rows: no podium, nothing hidden.
data={...data,rows:data.rows.slice(0,2),totalPlayers:2};await w.BrainiRankings.render();
assert.equal(root.querySelector('.ranking-podium'),null);
assert.equal(root.querySelector('.ranking-board').classList.contains('has-podium'),false);
assert.equal(root.querySelectorAll('.in-podium').length,0);

// The stage styles: navy board, hidden rows clipped (not display:none), three plinth heights, phone sizes.
const css=readFileSync('assets/css/visual-system.css','utf8').replace(/\r\n/g,'\n');
const block=css.slice(css.indexOf('/* ===== Rankings: podium stage and card list'));
assert.match(block,/\.ranking-board\.has-podium\{border-top:0;background:var\(--navy,#2d296e\)\}/);
assert.match(block,/\.ranking-row\.in-podium\{position:absolute!important;width:1px;height:1px;[^}]*clip-path:inset\(50%\)/);
assert.doesNotMatch(block,/\.in-podium\{[^}]*display:none/,'screen readers keep the rows');
assert.match(block,/\.podium-step:nth-child\(1\)\{order:2\}/);assert.match(block,/\.podium-step:nth-child\(2\)\{order:1;--plinth-h:80px\}/);
assert.match(block,/@media\(max-width:600px\)\{[\s\S]*\.podium-step\{--plinth-h:84px\}/);
assert.ok(readFileSync('assets/js/rankings.bundle.js','utf8').includes('function podiumMarkup(rows)'),'bundle rebuilt');
console.log('Rankings podium checks passed');
