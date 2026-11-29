import fs from 'node:fs';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);

// Off-day Daily games keep their header (Nov 2026). When a Daily-only game is not in today's lineup (or is an extra
// before the main game), the guard used to replace the whole game box, title included: people arriving from search saw
// only "Let's get you to the right game". The header (name, picture, description) now stays, with the card below it.
const pages=[['order-up','Order Up','.order-up-shell'],['topic-rush','Topic Rush','.topic-rush-shell'],['brainiword','BrainiWord','.brainiword-shell']];
for(const [slug,name,shell] of pages){
  for(const mode of ['not-in-lineup','extra-before-main']){
    const dom=new JSDOM(fs.readFileSync(`games/${slug}/index.html`,'utf8'),{url:`https://brainilabgames.com/games/${slug}/`,runScripts:'outside-only'}),w=dom.window;
    w.Date=class extends Date{constructor(...a){super(...(a.length?a:['2026-11-29T12:00:00Z']));}static now(){return Date.parse('2026-11-29T12:00:00Z');}};
    const id=slug.replace('-','');
    const lineup=mode==='not-in-lineup'?['mathrush','connections','sequence']:['mathrush',id,'connections'];
    w.BrainiDailyRules={active:()=>true,lineup:()=>lineup};
    w.BrainiData={daily:()=>({completedGames:[]}),api:{submitGameResult:()=>{throw Error('no writes');}}};
    w.BrainiBackendAuth={getClient:()=>({rpc:async()=>({data:{rules_version:'daily-choice-v1',games:lineup,max_score:3500,extra_max:1000}})}),getSession:async()=>null,ensurePlayerSession:async()=>{throw Error('no guest may be created');}};
    w.eval(fs.readFileSync('assets/js/daily-choice-guard.js','utf8'));
    const root=w.document.querySelector(shell);
    assert.equal(await w.BrainiDailyChoiceGuard.check(root),true,`${slug} ${mode} is guarded`);
    const h1=w.document.querySelectorAll('h1');
    assert.equal(h1.length,1,`${slug} keeps one h1`);assert.equal(h1[0].textContent.trim(),name);
    assert.ok(root.querySelector('.world-art'),`${slug} keeps its picture`);
    const panel=root.querySelector('.daily-load-error');
    assert.ok(panel&&panel.previousElementSibling?.matches('.daily-mechanic-top,.brainiword-top'),`${slug}: the card sits right under the header`);
    assert.equal(root.children.length,2,`${slug}: only the header and the card remain`);
    assert.deepEqual(Array.from(panel.querySelectorAll('a'),a=>a.getAttribute('href')),['/daily-quiz/','/games/']);
    assert.equal(panel.querySelector('button'),null,`${slug} ${mode}: a reload cannot change this, so there is no Retry`);
    assert.match(panel.querySelector('p').textContent,mode==='not-in-lineup'?/not in today’s Daily/:/Complete the main Daily first, then come back for your extra\./);
    w.close();
  }
}
const css=fs.readFileSync('assets/css/visual-system.css','utf8').replace(/\r\n/g,'\n');
assert.match(css,/body\.braini-visual \.daily-load-error-actions\{display:flex;flex-wrap:wrap;justify-content:center;gap:10px/);
assert.ok(fs.readFileSync('assets/js/shell.bundle.js','utf8').includes(":scope>:is(.daily-mechanic-top,.brainiword-top,.labgame-top)"),'shell bundle rebuilt');
console.log('Daily gate header checks passed');
