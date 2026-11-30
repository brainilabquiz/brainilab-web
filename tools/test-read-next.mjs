import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);
const read=p=>readFileSync(p,'utf8'),tick=()=>new Promise(r=>setTimeout(r,0));
const source=read('assets/js/post-game.js');

// Read next (Nov 2026): more article reads after a round and at the end of an article.
// 1. The result shows "Read next": its own reading suggestion first, then the game page's article cards with their covers.
// 2. Learn articles end with cover cards (topic and reading time) instead of plain links.
// 3. A CSS-only reading progress line on Learn articles.

function page(file,url,hash=''){
  const dom=new JSDOM(read(file),{url:url+hash,runScripts:'outside-only'}),w=dom.window;
  w.BrainiData={authState:()=>({status:'guest'})};w.BrainiContinuity={rewardMarkup:()=>'<section class="post-reward" data-reward-id="r">+50 XP</section>'};
  w.AbortController=AbortController;
  w.eval(source);
  const root=w.document.createElement('div');w.document.querySelector('main').append(root);
  return {dom,w,root};
}
const result={correct:7,total:10,score:700,clientResultId:'r'};
const kids=root=>[...root.querySelector('.post-game').children].map(el=>el.matches('[data-result-reward]')?'reward':el.matches('.post-read-next')?'read':el.matches('[data-account-invite]')?'account':el.matches('.post-actions')?'actions':null).filter(Boolean);

// 1a. A game page with two article cards (Odd One Out): the suggestion leads with its cover, the other card follows.
{
  const {w,root}=page('games/odd-one-out/index.html','https://brainilabgames.com/games/odd-one-out/');
  const pageCards=[...w.document.querySelectorAll('[data-game-guides] a.game-reading-card')];
  assert.equal(pageCards.length,2,'the page has two reading cards');
  w.BrainiPostGame.mount(root,{gameId:'oddoneout',result,focus:false});
  assert.deepEqual(kids(root),['actions','reward','read','account'],'Read next follows the reward, before the account invitation');
  const block=root.querySelector('.post-read-next');
  assert.equal(block.querySelector('h3').textContent,'Read next');
  const links=[...block.querySelectorAll('a')];
  assert.ok(links.length>=2&&links.length<=3,'two or three cards');
  assert.ok(links[0].matches('.post-guide[data-post-action="guide"]'),'the suggestion leads');
  assert.equal(root.querySelectorAll('.post-guide').length,1);
  assert.equal(links[0].querySelector(':scope>span').textContent,'A little reading','the kind stays the first label');
  assert.ok(links.slice(1).every(a=>a.matches('.post-read-card[data-post-action="read"]')));
  const hrefs=links.map(a=>a.getAttribute('href'));
  assert.equal(new Set(hrefs).size,hrefs.length,'no article twice');
  for(const card of pageCards)assert.ok(hrefs.includes(card.getAttribute('href')),card.getAttribute('href')+' is offered');
  for(const a of links){
    const thumb=a.querySelector('.post-read-thumb');
    assert.equal(thumb.getAttribute('aria-hidden'),'true','covers are decorative');
    const card=pageCards.find(c=>c.getAttribute('href')===a.getAttribute('href'));
    if(card)assert.equal(thumb.style.backgroundImage,`url("${card.querySelector('img').getAttribute('src')}")`,'the cover comes from the page card');
  }
  const other=links.find(a=>a.matches('.post-read-card'));
  const twin=pageCards.find(c=>c.getAttribute('href')===other.getAttribute('href'));
  assert.equal(other.querySelector(':scope>span').textContent,twin.querySelector('.game-reading-copy>span').textContent.trim(),'topic and reading time');
  assert.equal(other.querySelector('strong').textContent,twin.querySelector('.game-reading-copy>strong').textContent.trim());
  assert.equal(root.querySelector('.post-read-next img'),null,'no images are created, only decorative backgrounds');
  w.close();
}

// 1b. Unsafe or foreign page cards are skipped; text stays text.
{
  const {w,root}=page('games/odd-one-out/index.html','https://brainilabgames.com/games/odd-one-out/');
  const host=w.document.querySelector('[data-game-guides]>div');
  host.innerHTML='<a class="game-reading-card" href="https://evil.example/learn/x/"><img src="/assets/images/learn/x-thumb.webp"><span class="game-reading-copy"><span>Bad</span><strong>Off-site</strong></span></a>'
    +'<a class="game-reading-card" href="/learn/fine-one/"><img src="https://evil.example/x.webp"><span class="game-reading-copy"><span>Topic · 2 min read</span><strong>&lt;img src=x onerror=alert(1)&gt;</strong></span></a>';
  w.BrainiPostGame.mount(root,{gameId:'oddoneout',result,focus:false});
  const cards=[...root.querySelectorAll('.post-read-card')];
  assert.deepEqual(cards.map(a=>a.getAttribute('href')),['/learn/fine-one/'],'only local Learn articles');
  assert.equal(cards[0].querySelector('strong').textContent,'<img src=x onerror=alert(1)>','titles are text');
  assert.ok(cards[0].querySelector('.post-read-thumb.is-empty'),'a foreign cover is not loaded');
  assert.equal(cards[0].querySelector('.post-read-thumb').getAttribute('style'),null);
  w.close();
}

// 1c. A page without reading cards keeps just the suggestion; no suggestion and no cards means no block.
{
  const {w,root}=page('games/odd-one-out/index.html','https://brainilabgames.com/games/odd-one-out/');
  w.document.querySelector('[data-game-guides]').remove();
  w.BrainiPostGame.mount(root,{gameId:'oddoneout',result,focus:false});
  assert.equal(root.querySelectorAll('.post-read-next a').length,1);
  assert.ok(root.querySelector('.post-guide .post-read-thumb.is-empty'));
  w.BrainiPostGame.mount(root,{gameId:'oddoneout',result,focus:false,guide:null});
  assert.ok(root.querySelector('.post-guide'),'the game keeps its own default suggestion');
  w.close();
}

// 1d. Arriving from an article: "Back to your reading" replaces the suggestion, drops its old cover and any repeat card.
{
  const articles=readdirSync('content/articles').filter(f=>f.endsWith('.json')).map(f=>JSON.parse(read('content/articles/'+f))).filter(a=>a.status==='published');
  const {w,root}=page('games/odd-one-out/index.html','https://brainilabgames.com/games/odd-one-out/','#learn-venn-diagram-examples-pizza-night');
  const venn=articles.find(a=>a.slug==='venn-diagram-examples-pizza-night');
  assert.ok(venn,'the fixture article exists');
  w.fetch=async()=>({ok:true,json:async()=>({version:1,articles:[{slug:venn.slug,title:venn.title,gameId:'oddoneout',gamePath:'/games/odd-one-out/'}]})});
  w.BrainiPostGame.mount(root,{gameId:'oddoneout',result,focus:false});
  for(let i=0;i<5;i++)await tick();
  const guide=root.querySelector('.post-guide');
  assert.equal(guide.querySelector(':scope>span').textContent,'Back to your reading');
  assert.equal(guide.getAttribute('href'),'/learn/venn-diagram-examples-pizza-night/');
  assert.ok(guide.querySelector('.post-read-thumb.is-empty'),'the previous cover is cleared');
  assert.equal([...root.querySelectorAll('.post-read-card')].filter(a=>a.getAttribute('href')===guide.getAttribute('href')).length,0,'no repeat card');
  w.close();
}

// 1e. Clicks on the extra cards are measured like the other result links.
assert.match(read('assets/js/site-analytics.js'),/\['next','guide','read','progress','browse','feedback'\]\.includes\(a\.dataset\.postAction\)/);

// 2. Learn article endings: cover cards with topic and reading time, at most two, same links as before.
{
  const {prepareArticle,articleBody}=await import(pathToFileURL(process.cwd()+'/lib/learn-content.js').href);
  const load=f=>JSON.parse(read(f));
  const articles=readdirSync('content/articles').filter(f=>f.endsWith('.json')).map(f=>load('content/articles/'+f)).filter(a=>a.status==='published').map(prepareArticle);
  const paths=readdirSync('content/paths').filter(f=>f.endsWith('.json')).map(f=>load('content/paths/'+f)).filter(p=>p.status==='published');
  let checked=0;
  for(const a of articles){
    const expected=a.related.map(slug=>articles.find(item=>item.slug===slug)).filter(Boolean).slice(0,2);
    const d=new JSDOM(articleBody(a,articles,paths)).window.document;
    const cards=[...d.querySelectorAll('nav.article-next li>a.article-next-card')];
    assert.deepEqual(cards.map(c=>c.getAttribute('href')),expected.map(r=>'/learn/'+r.slug+'/'),a.slug+': same suggestions, same order');
    for(const [i,card] of cards.entries()){
      const r=expected[i],img=card.querySelector('img');
      assert.equal(img.getAttribute('alt'),'','the cover is decorative: the title names the link');
      assert.match(img.getAttribute('src'),/^(\/assets\/images\/learn\/[a-z0-9-]+\.webp|https:\/\/[^"]+)$/);
      assert.equal(img.getAttribute('loading'),'lazy');assert.equal(img.getAttribute('width'),'96');assert.equal(img.getAttribute('height'),'72');
      assert.equal(card.querySelector('strong').textContent,r.title);
      const meta=card.querySelector('.article-next-copy>span').textContent;
      assert.ok(meta.startsWith(r.topic),r.slug+' shows its topic');
      if(Number(r.minutes)>0)assert.ok(meta.endsWith(Number(r.minutes)+' min read'));else assert.doesNotMatch(meta,/min read/,'no invented reading time');
      assert.equal(card.querySelector('.article-next-arrow').getAttribute('aria-hidden'),'true');
      checked++;
    }
    assert.ok(d.querySelector('nav.article-next a.article-back'),'Back to Learn stays');
  }
  assert.ok(checked>100,'checked '+checked+' cards across the published articles');
  const noMinutes=new JSDOM(articleBody({...articles[0],related:[articles[1].slug]},[articles[0],{...articles[1],minutes:undefined}],paths)).window.document;
  assert.doesNotMatch(noMinutes.querySelector('.article-next-copy>span').textContent,/min read/);
}

// 3. The progress line is CSS only and appears only where scroll timelines exist.
const css=read('assets/css/visual-system.css').replace(/\r\n/g,'\n');
const block=css.slice(css.indexOf('/* ===== Learn article endings with covers'));
assert.match(block,/@supports \(animation-timeline:scroll\(\)\)\{\n  body\.braini-visual:has\(main \.article-reading\)::after\{[^}]*position:fixed;[^}]*pointer-events:none;animation:braini-reading-progress linear both;animation-timeline:scroll\(root block\)\}/);
assert.match(css,/\.post-read-next :is\(\.post-guide,\.post-read-card\)\{display:grid;grid-template-columns:84px minmax\(0,1fr\)/);
assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{body\.braini-visual \.post-read-next/);
assert.ok(read('assets/js/shell.bundle.js').includes('function readNextMarkup(guide)'),'shell bundle rebuilt');
console.log('Read next checks passed');
