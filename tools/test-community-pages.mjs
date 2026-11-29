import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);

// Community pages in the site's style (Nov 2026): a global screen-reader-only class, the Groups welcome on the navy
// stage used by the Rankings podium, and About's closing blocks as cards with profile buttons.
const css=readFileSync('assets/css/visual-system.css','utf8').replace(/\r\n/g,'\n');
const block=css.slice(css.indexOf('/* ===== Community pages: Groups welcome stage, About closing cards'));
assert.ok(block.length>500,'the community block exists');

// 1. .sr-only hides text on every page (About printed "(opens in a new tab)" after each profile link).
assert.match(block,/\n\.sr-only\{position:absolute!important;width:1px;height:1px;[^}]*clip-path:inset\(50%\);white-space:nowrap;border:0\}/);
const about=readFileSync('about/index.html','utf8');
assert.ok((about.match(/class="sr-only"> \(opens in a new tab\)/g)||[]).length>=6,'About keeps the spoken hint for assistive technology');
for(const sheet of ['visual-system.css'])assert.ok(about.includes(sheet),'About loads '+sheet);

// 2. Groups, signed out: the stage with five faces, three steps and the sign-in button; signed-in views are unchanged.
const dom=new JSDOM('<main></main>',{runScripts:'outside-only'}),w=dom.window;
w.eval(readFileSync('assets/js/groups-view.js','utf8'));
const view=w.BrainiGroupsView||Object.values(w).find(v=>v&&typeof v==='object'&&typeof v.markup==='function');
assert.ok(view,'the groups view is available');
const host=w.document.querySelector('main');host.innerHTML=view.markup({authenticated:false});
const stage=host.querySelector('.group-welcome.is-stage');
assert.ok(stage);
const faces=[...stage.querySelectorAll('.group-team-faces img')];
assert.equal(faces.length,5);assert.equal(stage.querySelector('.group-team-faces').getAttribute('aria-hidden'),'true');
assert.ok(faces.every(img=>img.getAttribute('alt')===''&&/^\/assets\/avatars\/knowledge\/[a-z-]+\.svg$/.test(img.getAttribute('src'))&&img.getAttribute('width')==='60'));
assert.equal(stage.querySelector('h2').textContent,'Better with your people.');
assert.equal(stage.querySelectorAll('.group-steps>li').length,3);
assert.ok(stage.querySelector('[data-social-auth]'),'the sign-in button keeps its action');
host.innerHTML=view.markup({authenticated:true,groups:[],invites:[]});
assert.equal(host.querySelector('.is-stage'),null,'the signed-in empty state keeps its light card');
for(const face of faces.map(img=>img.getAttribute('src').slice(1)))assert.ok(readFileSync(face).length>200,face+' exists');
assert.match(block,/\.group-welcome\.is-stage\{border:0;[^}]*var\(--navy,#2d296e\)/);
assert.match(block,/@media\(max-width:600px\)\{[\s\S]*\.group-team-faces img\{width:48px;height:48px/);

// 3. About: closing blocks as cards, official profiles as buttons with their platform colour.
assert.match(block,/\.about-details\{gap:20px;align-items:start\}/);
assert.match(block,/#official-profiles a\[target=_blank\]\{display:inline-flex;align-items:center;gap:8px;min-height:44px;/);
for(const host of ['youtube.com','instagram.com','tiktok.com','linktr.ee','spotify.com']){
  assert.ok(about.includes(host),'About links '+host);
  assert.ok(block.includes(`#official-profiles a[href*="${host}"]{--brand-dot:`),host+' has a colour');
}
assert.match(about,/<div id="official-profiles">/,'the generated About page keeps the profiles block');
assert.ok(readFileSync('assets/js/profile-social.bundle.js','utf8').includes('group-welcome is-stage'),'bundle rebuilt');
console.log('Community page checks passed');
