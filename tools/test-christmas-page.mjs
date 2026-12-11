import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

// Christmas special redesign (11 Dec 2026): the page and its thirty-six stories sit inside the normal site shell,
// the games come first, and each tradition appears once with its date, summary, photo credit and story link.
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const exists=f=>access(new URL('../'+f,import.meta.url)).then(()=>true,()=>false);
const [page,css,script]=await Promise.all(['christmas/index.html','assets/css/christmas.css','assets/js/christmas.js'].map(read));

// The facts on the cards are the ones the special was published with: dates, places and photo licences.
const TRADITIONS=[
  {key:'brazil',slug:'natal-luz-gramado-christmas-lights',date:'October to January',country:'Gramado, Brazil',author:'Larissa Fraga',licence:'CC BY 3.0'},
  {key:'puertorico',slug:'puerto-rico-christmas-parranda',date:'November to January',country:'Puerto Rico',author:'Maria Beatriz Colon',licence:'CC BY-SA 4.0'},
  {key:'singapore',slug:'orchard-road-christmas-lights-singapore',date:'November to January',country:'Singapore',author:'Sgconlaw',licence:'CC BY-SA 4.0'},
  {key:'norway',slug:'trafalgar-square-christmas-tree-norway',date:'Early December',country:'Norway and the UK',author:'Steve Knight',licence:'CC BY 4.0'},
  {key:'germany',slug:'dresden-christmas-market-arch-pyramid',date:'Advent',country:'Dresden, Germany',author:'Pixel Shaper',licence:'CC BY 3.0'},
  {key:'austria',slug:'krampus-austria-st-nicholas',date:'Around 6 December',country:'Austria',author:'Naturpuur',licence:'CC BY-SA 4.0'},
  {key:'colombia',slug:'day-of-the-little-candles-colombia',date:'7 December',country:'Colombia',author:'Barelyok',licence:'CC BY-SA 4.0'},
  {key:'guatemala',slug:'quema-del-diablo-guatemala-december',date:'7 December',country:'Guatemala',author:'Konjiki1',licence:'CC0'},
  {key:'iceland',slug:'iceland-thirteen-yule-lads',date:'12–24 December',country:'Iceland',author:'Lusinemarg',licence:'CC BY-SA 4.0'},
  {key:'sweden',slug:'lucia-day-sweden-christmas',date:'13 December',country:'Sweden',author:'Fredrik Magnusson',licence:'CC BY 2.0'},
  {key:'mexico',slug:'las-posadas-mexico-christmas',date:'16–24 December',country:'Mexico',author:'Nsaum75 at en.wikipedia',licence:'CC BY-SA 3.0'},
  {key:'catalonia',slug:'tio-de-nadal-catalonia',date:'In the days before Christmas',country:'Catalonia, Spain',author:'Adrià Barbeiro',licence:'CC BY-SA 4.0'},
  {key:'philippines',slug:'philippines-parol-giant-lantern-festival',date:'December',country:'Philippines',author:'Ramon FVelasquez',licence:'CC BY-SA 3.0'},
  {key:'goa',slug:'goan-christmas-sweets-kuswar',date:'Before Christmas',country:'Goa, India',author:'Sanfy',licence:'CC BY-SA 4.0'},
  {key:'venezuela',slug:'venezuelan-christmas-hallacas-banana-leaves',date:'Before Christmas',country:'Venezuela',author:'JoséMa Orsini from Porlamar, Venezuela',licence:'CC BY-SA 2.0'},
  {key:'greece',slug:'greek-christmas-boat-karavaki',date:'Christmas season',country:'Greece',author:'Catlemur',licence:'CC BY-SA 4.0'},
  {key:'newzealand',slug:'pohutukawa-new-zealand-christmas-tree',date:'December',country:'New Zealand',author:'Sarang',licence:'Public domain'},
  {key:'japan',slug:'christmas-in-japan-chicken-cake',date:'Christmas season',country:'Japan',author:'Shoestring',licence:'CC BY-SA 4.0'},
  {key:'jamaica',slug:'jamaican-christmas-sorrel-drink',date:'Christmas season',country:'Jamaica',author:'Earl Benton',licence:'CC BY-SA 4.0'},
  {key:'canada',slug:'mummering-newfoundland-labrador',date:'Christmas season',country:'Newfoundland and Labrador, Canada',author:'Derrick Mercer',licence:'CC BY-SA 2.0'},
  {key:'oaxaca',slug:'night-of-the-radishes-oaxaca',date:'23 December',country:'Oaxaca, Mexico',author:'drewleavy',licence:'CC BY-SA 2.0'},
  {key:'peru',slug:'santurantikuy-cusco-christmas-market',date:'24 December',country:'Cusco, Peru',author:'Renate Zindel',licence:'CC BY 2.0'},
  {key:'finland',slug:'turku-finland-christmas-peace',date:'24 December at noon',country:'Finland',author:'Antti Leppänen',licence:'CC BY 4.0'},
  {key:'ukraine',slug:'didukh-ukrainian-christmas-sheaf',date:'Christmas Eve',country:'Ukraine',author:'Anna Korcheva',licence:'CC BY-SA 4.0'},
  {key:'poland',slug:'poland-wigilia-christmas-eve',date:'24 December',country:'Poland',author:'Diego Delso, delso.photo',licence:'CC BY-SA 3.0'},
  {key:'denmark',slug:'risalamande-danish-christmas-almond',date:'24 December',country:'Denmark',author:'Pille from Tallinn, Estonia',licence:'CC BY 2.0'},
  {key:'newmexico',slug:'albuquerque-luminarias-new-mexico-farolitos',date:'Christmas Eve',country:'New Mexico, USA',author:'Camerafiend at English Wikipedia',licence:'CC BY-SA 3.0'},
  {key:'colindat',slug:'colindat-christmas-romania-moldova',date:'Christmas Eve',country:'Romania and Moldova',author:'Ralucutza17',licence:'CC BY-SA 4.0'},
  {key:'australia',slug:'christmas-in-australia-summer-traditions',date:'Christmas Eve and Christmas Day',country:'Australia',author:'Aksu0129',licence:'CC0'},
  {key:'portugal',slug:'bolo-rei-portuguese-christmas-cake',date:'Christmas to 6 January',country:'Portugal',author:'José Conçalves',licence:'CC BY-SA 3.0'},
  {key:'wales',slug:'mari-lwyd-wales-christmas',date:'Christmas Day to Twelfth Night',country:'Wales',author:'Frederic Evans',licence:'Public domain'},
  {key:'ghana',slug:'christmas-ghana-takoradi-ankos-festival',date:'25–26 December and 1 January',country:'Takoradi, Ghana',author:'Robertjamal12',licence:'CC BY-SA 4.0'},
  {key:'bahamas',slug:'junkanoo-parades-bahamas',date:'26 December and 1 January',country:'The Bahamas',author:'Jon Worth',licence:'CC BY-SA 2.0'},
  {key:'italy',slug:'la-befana-italy-epiphany',date:'Night of 5–6 January',country:'Italy',author:'LODlibrarian',licence:'CC BY-SA 4.0'},
  {key:'ethiopia',slug:'ethiopian-christmas-lalibela-genna',date:'7 January',country:'Ethiopia',author:'Tanjagari',licence:'CC BY-SA 4.0'},
  {key:'egypt',slug:'why-coptic-christmas-january-7-egypt',date:'7 January',country:'Egypt',author:'U.S. Department of State from United States (changes by Rabanus Flavus)',licence:'Public domain'},
];

function shell(html,label){
  assert.match(html,/<body class="braini-visual christmas-special[^"]*">/,label+': site visual system');
  assert.equal(html.split('<header class="topbar">').length,2,label+': one site header');
  assert.match(html,/<nav aria-label="Main navigation" class="links" id="mainNav"><a href="\/games\/">Games<\/a><a href="\/daily-quiz\/">Daily<\/a><a href="\/learn\/">Learn<\/a><a href="\/rankings\/">Rankings<\/a><a href="\/groups\/">Groups<\/a><\/nav>/,label+': same main navigation as the site');
  assert.match(html,/class="mobile-menu" data-mobile-menu=""/,label+': phone menu button');
  assert.equal(html.split('<footer class="footer">').length,2,label+': one site footer');
  assert.match(html,/data-manage-privacy/,label+': privacy choices in the footer');
  for(const sheet of ['site.css','mobile.css','visual-system.css','christmas.css'])
    assert.ok(html.includes(`<link rel="stylesheet" href="/assets/css/${sheet}">`),label+': '+sheet);
  assert.ok(html.indexOf('visual-system.css')<html.indexOf('christmas.css'),label+': Christmas styles load after the visual system');
  for(const bundle of ['consent.bundle.js','shell.bundle.js'])assert.ok(html.includes(`<script defer src="/assets/js/${bundle}"></script>`),label+': '+bundle);
  assert.match(html,/<meta name="theme-color" content="#34327f">/,label+': brand theme colour');
  assert.doesNotMatch(html,/xmas-header|xmas-footer|xmas-wrap|#12392e/,label+': no separate Christmas header, footer or old green');
  assert.doesNotMatch(html,/#photo-|#christmas-photos|#christmas-calendar/,label+': no links to the removed photo gallery or calendar');
}
shell(page,'Christmas page');

// Order: hero, then the games, then the thirty-six traditions. The in-page pill menu, calendar and photo gallery are gone.
const at=s=>{const i=page.indexOf(s);assert.ok(i>0,'Missing '+s);return i;};
assert.ok(at('<header class="xmas-hero">')<at('id="christmas-games"'));
assert.ok(at('id="christmas-games"')<at('id="christmas-traditions"'));
assert.ok(at('id="christmas-traditions"')<at('<footer class="footer">'));
assert.doesNotMatch(page,/class="xmas-nav"|class="xmas-calendar"|class="xmas-photo"|class="xmas-tradition"/);
assert.match(page,/<a class="xmas-button" href="#christmas-games">Play the Christmas games/);
assert.match(page,/<a class="xmas-button xmas-ghost" href="#christmas-traditions">Explore 36 traditions<\/a>/);

// The two games keep the markup christmas.js expects.
const count=s=>page.split(s).length-1;
assert.equal(count('data-quiz-answer'),4);
assert.equal(count('data-present-clue'),4);
assert.equal(count('data-present-gift='),5);
assert.equal(count('data-present-place'),5);
for(const hook of ['data-christmas-quiz','data-quiz-start','data-quiz-play','data-quiz-result','data-quiz-next','data-quiz-retry','data-present-post','data-present-start','data-present-check','data-present-undo'])
  assert.equal(count(hook+(hook.endsWith('post')||hook.endsWith('quiz')?'>':'')),1,hook);

// Thirty-six cards, in calendar order, one per tradition, each once on the page.
const cards=[...page.matchAll(/<article class="xmas-card" id="tradition-([a-z]+)">([\s\S]*?)<\/article>/g)];
assert.deepEqual(cards.map(m=>m[1]),TRADITIONS.map(t=>t.key),'Cards in calendar order');
for(const [t,[, ,card]] of TRADITIONS.map((t,i)=>[t,cards[i]])){
  assert.equal(page.split(`href="/christmas/${t.slug}/"`).length,2,t.key+': the story is linked once');
  assert.ok(await exists(`christmas/${t.slug}/index.html`),t.key+': story page exists');
  assert.match(card,new RegExp(`<span class="xmas-date">${t.date}</span>`),t.key+': date');
  assert.match(card,new RegExp(`<span class="xmas-country">${t.country}</span>`),t.key+': place');
  assert.match(card,new RegExp(`<h3 id="tradition-${t.key}-title">[^<]+</h3>`),t.key+': title');
  assert.match(card,/<span class="xmas-card-text">[^<]{60,}<\/span>/,t.key+': summary');
  assert.match(card,new RegExp(`aria-labelledby="tradition-${t.key}-title tradition-${t.key}-more"`),t.key+': link name is the title and "Read the story"');
  const credit=card.match(/<p class="xmas-credit">Photo: ([\s\S]*?)<\/p>/);
  assert.ok(credit,t.key+': photo credit stays visible');
  const attribution=credit[1].match(/<a href="https:\/\/commons\.wikimedia\.org\/wiki\/File:[^"]+">([^<]+)<\/a> · <a href="https:\/\/creativecommons\.org\/[^"]+">([^<]+)<\/a> · Resized WebP$/);
  assert.deepEqual(attribution?.slice(1),[t.author,t.licence],t.key+': author, original and licence');
  for(const [,src] of card.matchAll(/(?:src|srcset)="([^"]+)"/g))
    for(const file of src.split(',').map(s=>s.trim().split(' ')[0]))assert.ok(await exists(file.slice(1)),t.key+': image '+file);
  assert.match(card,/loading="lazy"/,t.key+': card photos load lazily');
}

// Structured data lists the same thirty-six stories, in the same order as the cards.
const data=JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const list=data['@graph'].find(n=>n['@type']==='CollectionPage').mainEntity;
assert.equal(list['@type'],'ItemList');
assert.equal(list.numberOfItems,TRADITIONS.length);
assert.deepEqual(list.itemListElement.map(i=>i.url),TRADITIONS.map(t=>`https://brainilabgames.com/christmas/${t.slug}/`));
assert.deepEqual(list.itemListElement.map(i=>i.position),TRADITIONS.map((_,i)=>i+1));
for(const [i,item] of list.itemListElement.entries())assert.ok(page.includes(`<h3 id="tradition-${TRADITIONS[i].key}-title">${item.name}</h3>`),'ItemList name matches the card: '+item.name);

// All seasonal links stay in Learn and the sitemap, with or without JavaScript.
const [learn,map]=await Promise.all([read("lib/learn-content.js"),read("sitemap.xml")]);
assert.ok(map.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'),"Image sitemap namespace");
for(const {slug} of TRADITIONS){
  const path="/christmas/"+slug+"/";
  assert.equal(learn.split('href="'+path+'"').length,2,path+" once in Learn");
  assert.equal(map.split("<loc>https://brainilabgames.com"+path+"</loc>").length,2,path+" once in sitemap");
}

// Story pages: same shell, and the way back lands on their own card.
for(const t of TRADITIONS){
  const story=await read(`christmas/${t.slug}/index.html`);
  shell(story,t.slug);
  const article=JSON.parse(story.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(n=>n['@type']==='Article');
  assert.equal(article.url,'https://brainilabgames.com/christmas/'+t.slug+'/');
  assert.ok(story.includes('<link rel="canonical" href="'+article.url+'">'));
  assert.ok(story.includes('<h1 id="reading-title">'+article.headline+'</h1>'));
  assert.ok(story.includes('By '+article.author.name+' · Published <time datetime="'+article.datePublished+'">'));
  assert.ok(story.includes('property="article:published_time" content="'+article.datePublished+'"'));
  assert.ok(story.includes('property="og:image" content="'+article.image.url+'"'));
  assert.ok(story.includes('<img src="'+new URL(article.image.url).pathname+'"'));
  const entry=map.split("<url>").find(row=>row.includes("<loc>"+article.url+"</loc>"))?.split("</url>")[0] || "";
  assert.deepEqual([...entry.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(m=>m[1]),[article.image.url],t.key+": sitemap has the story photo exactly once");
  assert.equal(article.image.creditText,t.author);
  assert.ok(story.includes('href="'+article.image.license+'">'+t.licence+'</a>'));
  assert.match(story,/<body class="braini-visual christmas-special christmas-reading">/);
  assert.match(story,new RegExp(`<a class="xmas-button xmas-ghost" href="/christmas/#tradition-${t.key}">Back to all traditions</a>`),t.slug+': back to its card');
  assert.match(story,/<a class="xmas-button" href="\/christmas\/#christmas-games">Play the Christmas games/);
}

// Styles: brand colours, one card style, compact rows on phones, and motion only when it is welcome.
assert.match(css,/--xmas-navy: var\(--navy, #2D296E\)/);
assert.match(css,/--xmas-yellow: var\(--yellow, #FFD813\)/);
assert.doesNotMatch(css,/#12392e|#071f19|#842c3b|\.xmas-(?:header|footer|nav|calendar|photo|tradition)(?![-\w])/i,'Old palette and removed blocks are gone');
assert.match(css,/\.xmas-card-photo \{[^}]*overflow: hidden;[^}]*aspect-ratio: 16 \/ 10;/,'Every card photo has the same shape');
const phone=css.slice(css.indexOf('@media (max-width: 640px)'));
assert.match(phone,/\.xmas-card-link \{ flex-direction: row;/,'Phones show compact rows');
assert.match(phone,/\.xmas-hero \.xmas-ghost \{ display: none; \}/,'Phones keep one hero button');
assert.match(css,/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.xmas-card-link:hover \{ transform: none; \}/);
assert.match(css,/\.xmas-card \{[^}]*scroll-margin-top: 84px;/,'A card reached from its story clears the sticky header');

// The games still run on the new page.
if(process.env.JSDOM_MODULE){
  const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);
  const dom=new JSDOM(page.replace(/<script defer src="[^"]+"><\/script>/g,''),{url:'https://brainilabgames.com/christmas/',runScripts:'outside-only',pretendToBeVisual:true});
  dom.window.eval(script);
  const doc=dom.window.document;
  doc.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const start=doc.querySelector('[data-quiz-start]');
  assert.equal(start.hidden,false,'The quiz offers its start button');
  start.click();
  assert.equal(doc.querySelector('[data-quiz-prompt]').textContent,'What is the Tió de Nadal in Catalonia?');
  doc.querySelectorAll('[data-quiz-answer]')[1].click();
  assert.match(doc.querySelector('[data-quiz-feedback]').textContent,/^Correct!/);
  doc.querySelector('[data-present-start]').click();
  assert.equal(doc.querySelector('[data-present-play]').hidden,false,'Present Post opens');
  doc.querySelector('[data-present-gift="Bell"]').click();
  assert.equal(doc.querySelector('[data-present-place]').textContent,'Bell');
  console.log('PASS Christmas page: site shell, games first, thirty-six traditions once with credits, story links back, games run.');
}else console.log('PASS Christmas page (markup and styles; set JSDOM_MODULE to also play the games).');
