import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// A prop polish (10 Dec 2026): the interface improvements made on apropguia.cat, brought to BrainiLab.
// Presentation only: motion stays behind the reduced-motion guard, keyboard focus stays visible, nothing is reordered
// in the HTML and the game art keeps clear of the game names.
const css=readFileSync('assets/css/visual-system.css','utf8').replace(/\r\n/g,'\n');
const start=css.indexOf('/* ===== A prop polish');
assert.ok(start>0,'the A prop polish block exists');
const next=css.indexOf('/* =====',start+10),block=css.slice(start,next>0?next:undefined);
const guard=block.match(/@media \(prefers-reduced-motion:no-preference\)\{\n([\s\S]*?)\n\}\n/);
assert.ok(guard,'the motion rules sit inside a no-preference media query');
const motion=guard[1],still=block.replace(guard[0],'');

// 1. Pressed controls sink with the separate scale property, so the existing transforms keep working.
assert.match(motion,/:active:not\(:disabled,\[aria-disabled=true\]\)\{\n\s*scale:\.96/);
assert.doesNotMatch(still,/scale:|transition|@starting-style|view-transition/,'nothing moves outside the motion guard');

// 2. The current header item and tab slide between pages; names are unique and only set when motion is allowed.
for(const name of ['braini-current-nav','braini-current-tab']){
  assert.equal((css.match(new RegExp('view-transition-name:'+name,'g'))||[]).length,1,name+' is assigned once');
  assert.ok(motion.includes('view-transition-name:'+name),name+' is only named when motion is allowed');
}
assert.equal((css.match(/@view-transition\{navigation:auto\}/g)||[]).length,1,'still one opt-in rule');
assert.match(motion,/::view-transition-old\(root\)\{animation-duration:100ms\}/,'shorter page fade out');
assert.match(motion,/::view-transition-new\(root\)\{animation-duration:180ms\}/,'shorter page fade in');

// 3. Inline panels open smoothly; floating menus (the Community menu, course menus) are left alone.
assert.match(motion,/::details-content\{\n\s*block-size:0;overflow-y:clip;/);
assert.match(motion,/\[open\]::details-content\{block-size:auto\}/);
assert.match(motion,/interpolate-size:allow-keywords/);
assert.doesNotMatch(block,/nav-community|course-nav/,'menus that float over the page do not get clipped panels');

// 4. Cards that a filter brings back slide in, only after the first tap or key; the existing transitions stay.
assert.match(motion,/@starting-style\{\n\s*html\.motion-ready body\.braini-visual/);
assert.match(motion,/html\.motion-ready body\.home-page\.braini-visual \.home-game-grid>\.home-game-card\[data-world\]\{transition:transform \.22s/);
const feedback=readFileSync('assets/js/play-feedback.js','utf8');
assert.match(feedback,/classList\.add\("motion-ready"\)/);
assert.match(feedback,/addEventListener\("pointerdown",markMotionReady,\{once:true,capture:true\}\)/);
for(const bundle of ['assets/js/shell.bundle.js','assets/js/home-shell.bundle.js'])
  assert.match(readFileSync(bundle,'utf8'),/markMotionReady/,bundle+' carries the motion-ready flag');

// 5. Clean controls: no box after a click or tap, the keyboard ring is untouched, drop-downs get the site arrow.
assert.match(still,/:focus:not\(:focus-visible\)\{outline:none\}/);
assert.doesNotMatch(block,/(?<!\():focus-visible\{[^}]*outline:\s*(none|0)/,'keyboard focus is never hidden');
assert.match(still,/-webkit-tap-highlight-color:transparent/);
assert.match(still,/select:not\(\[multiple\],\[size\]\)\{\n\s*appearance:none;-webkit-appearance:none;/);
assert.match(still,/currentColor 50%/,'the arrow takes the text colour, so it works on any background');
assert.match(css.slice(0,start),/:is\(a,button,input,select,textarea,summary\):focus-visible\{outline:3px solid/,'the shared focus ring is still there');

// 6. Bigger tap areas for small text links, without moving anything.
assert.match(still,/::after\{content:"";position:absolute;inset:-6px -4px\}/);
for(const link of ['.article-byline a','.breadcrumb a','.footer-contact a','details p a'])
  assert.ok(still.includes(link),link+' gets a larger tap area');

// 7. One family of filters: pills, the chosen option yellow with navy text.
assert.match(still,/\.home-world-filter button\[aria-pressed=true\],[^{]*\{background:var\(--yellow,#ffd813\)!important;color:var\(--navy,#2d296e\)!important/);
assert.match(still,/@media \(forced-colors:active\)/,'the chosen option stays visible in forced colours');

// 8. On phones today's Daily comes right after the promise; the HTML order is unchanged.
assert.match(still,/\.home-hero>\.home-intro\{display:contents\}/);
assert.match(still,/\.home-hero>\.challenge-wrap\{order:1/);
const home=readFileSync('index.html','utf8');
assert.ok(home.indexOf('class="home-intro"')<home.indexOf('class="challenge-wrap"'),'the HTML keeps the intro first');

// 9. The clay art keeps clear of the game name on narrow screens.
assert.match(still,/@media \(max-width:1100px\)\{\n\s*body\.home-page\.braini-visual \.home-game-card\[data-world\]:has\(\.home-world-art\)\{padding-top:174px\}/);
assert.match(still,/\.home-game-card\[data-world\]:has\(\.home-world-art\)\{min-height:0;padding-top:100px\}/);

console.log('A prop polish checks passed');
