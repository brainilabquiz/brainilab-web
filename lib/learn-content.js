import {seasonShelfActive} from './season-shelf.js';
import {newTabLinks} from './link-policy.js';
import {brandPage,pageTitle} from './brand-identity.js';
import {learningAssetsFrom,academyCard,lessonExtras} from './learning-render.js';
import {readyPaths} from './learning-model.js';
import sanitizeHtml from 'sanitize-html';
import {articleByline,articleAuthor,learnSchema} from './learn-seo.js';
import {coverImage,articleCoverSrcset} from './cover-images.js';
import {articlePreviewImage} from './article-preview-images.js';
import {articleTimestamp} from './article-date.js';
import {homeCoverAVIF} from './home-images.js';
import {cleanVideo} from './video-card.js';
import {articleGame} from './article-game.js';
import {topicAnchor,topicIndexBody,questionGroupAnchor} from './learn-topic-index.js';
import {questionGroupForReading} from './learn-question-groups.js';

export const BASE='https://brainilabgames.com';
export const STORAGE='https://wvgcdlxebbybthyuajgb.supabase.co/storage/v1/object/public/learn-covers/';
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function referenceImage(tag,attrs){
 const {src,alt,width,height}=attrs;
 const validPath=/^\/assets\/images\/learn\/references\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(src||'');
 const dimensions=[width,height].every(value=>/^[1-9]\d{1,3}$/.test(value||'')&&Number(value)<=1920);
 const description=alt?.trim();
 return {tagName:tag,attribs:validPath&&dimensions&&description&&description.length<=250
  ?{src,alt:description,width,height,loading:'lazy',decoding:'async'}:{}};
}
export function cleanHtml(value){return sanitizeHtml(String(value??''),{
 allowedTags:['p','br','strong','b','em','i','ul','ol','li','h3','h4','blockquote','a','details','summary','div','table','caption','thead','tbody','tr','th','td','dl','dt','dd','figure','figcaption','img'],
 allowedAttributes:{a:['href'],div:['class'],details:['class'],th:['scope','colspan'],td:['colspan'],table:['class'],figure:['class'],img:['src','alt','width','height','loading','decoding']},
 allowedClasses:{div:['flag-example','number-example','italy-flag','table-scroll'],details:['practice-answer'],figure:['article-reference']},
 allowedSchemes:['https'],allowProtocolRelative:false,
 transformTags:{a:(tag,attrs)=>({tagName:'a',attribs:safeLink(attrs.href)?{href:attrs.href}:{}}),img:referenceImage},
 exclusiveFilter:frame=>frame.tag==='img'&&!frame.attribs.src,
 disallowedTagsMode:'discard',enforceHtmlBoundary:true
});}
const quizRoutes=new Set(['/geography/world-flags-quiz/','/geography/world-capitals-quiz/','/science/science-quiz/','/history/history-quiz/','/sports/sports-quiz/','/general-knowledge/general-knowledge-quiz/']);
function quizQueryLink(value){
 if(typeof value!=='string'||value.length>300||!/^\/[a-z0-9][a-z0-9/._-]*\?(?:difficulty=(?:easy|medium|hard)|set=[1-9]\d{0,2})(?:&(?:difficulty=(?:easy|medium|hard)|set=[1-9]\d{0,2}))?(?:#[a-z0-9-]+)?$/.test(value))return false;
 const url=new URL(value,BASE);
 return quizRoutes.has(url.pathname)&&[...url.searchParams.keys()].every(key=>url.searchParams.getAll(key).length===1);
}
export function safeLink(value){return typeof value==='string'&&(/^\/[a-z0-9][a-z0-9/._-]*(?:#[a-z0-9-]+)?$/i.test(value)||quizQueryLink(value)||/^https:\/\/[^\s<>"\\]+$/i.test(value));}
export function safeCover(value){return typeof value==='string'&&(/^\/assets\/images\/learn\/[a-z0-9-]+\.webp$/.test(value)||value.startsWith(STORAGE)&&/^[a-zA-Z0-9_./-]+\.(webp|png|jpe?g)$/.test(value.slice(STORAGE.length)));}
export function prepareArticle(raw){
 const a=structuredClone(raw); if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.slug))throw Error('Invalid slug');
 a.video=cleanVideo(a.video);
 if(a.description==='Start with one ribbon and ten equal pieces. Discover tenths, hundredths and why 0.5 and 0.50 show the same amount, with a grid you can change.')a.description='Start with one ribbon and ten equal pieces. Discover tenths, hundredths and why 0.5 and 0.50 show the same amount.';
 a.sections=(Array.isArray(a.sections)?a.sections:[]).filter(s=>/^[a-z0-9-]+$/.test(s.id)).map(s=>({...s,html:cleanHtml(s.html)}));
 a.sources=(Array.isArray(a.sources)?a.sources:[]).filter(s=>safeLink(s.url));
 a.related=Array.isArray(a.related)?a.related:[];
 a.cover=a.cover||{}; if(!safeCover(a.cover.src))a.cover.src='/assets/images/learn/daily-or-anytime.webp';
 a.cover.position=Math.max(0,Math.min(100,Number(a.cover.position??(a.slug.includes('moon')?20:45))||0));
 for(const key of ['game','hub']){a[key]=a[key]||{};if(!safeLink(a[key].url)||!a[key].url.startsWith('/'))a[key].url='/games/';}
 a.minutes=Math.max(1,Math.ceil(a.sections.reduce((sum,s)=>sum+s.html.replace(/<[^>]+>/g,' ').split(/\s+/).length,0)/200));
 return a;
}
// Lists, course navigation and sitemaps need article metadata, not 219 cleaned
// article bodies. A summary never contains section HTML; a reading page still
// goes through prepareArticle before any body is rendered.
export function prepareArticleSummary(raw){
 const {sections,practice,...metadata}=raw;
 const article=prepareArticle({...metadata,sections:[]});
 article.minutes=Math.max(1,Math.ceil((Array.isArray(sections)?sections:[]).filter(s=>/^[a-z0-9-]+$/.test(s.id)).reduce((sum,s)=>sum+String(s.html??'').replace(/<[^>]+>/g,' ').split(/\s+/).length,0)/200));
 return article;
}
export function card(a,{latest=false,hidden=false,eager=false,catalog=false,topicCount=0,overview=false}={}){
 const small=coverImage(a.cover);
 const art=`<div class="learn-card-art"><img src="${esc(small)}" alt="${esc(a.cover.alt)}" style="object-position:center ${a.cover.position}%" width="480" height="320" loading="${eager?'eager':'lazy'}" decoding="async"/></div>`;
 const topic=`<p class="eyebrow">${esc(a.topic)}</p>`;
 return `<article class="learn-card" data-format="article"${a.articleKind==='opinion'?' data-article-kind="opinion"':''} data-topic="${esc(a.topic)}"${latest?' data-latest-topic':''}${hidden?' hidden':''}>${catalog?`<div class="learn-topic-heading">${topic}<button type="button" data-browse-topic="${esc(a.topic)}" aria-label="See all ${topicCount} article${topicCount===1?'':'s'} in ${esc(a.topic)}"${overview?'':' hidden'}>${topicCount} article${topicCount===1?'':'s'} <span aria-hidden="true">→</span></button></div>`:''}${art}<div class="learn-card-copy">${a.articleKind==='opinion'?`<p class="learn-opinion-byline"><span class="opinion-label">Opinion</span> By ${articleAuthor(a)}</p>`:''}${catalog?`<p class="learn-read-time">${a.minutes} min read</p>`:`<p class="eyebrow">${esc(a.topic)} <span>· ${a.minutes} min read</span></p>`}<h3><a href="/learn/${a.slug}/">${esc(a.title)}</a></h3><p class="learn-card-description">${esc(a.description)}</p><span class="learn-card-label" aria-hidden="true">${a.articleKind==='opinion'?'Read opinion':'Read article'} →</span></div></article>`;
}
export function latestArticle(articles){
 return [...articles].sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0)||a.slug.localeCompare(b.slug))[0];
}
export function homeArticle(a){
 if(!a)return '<a class="home-article-empty" href="/learn/">Explore the library →</a>';
 const image=coverImage(a.cover,'thumbnail');
 const avif=homeCoverAVIF(image);
 const img=`<img src="${esc(image)}" alt="" style="object-position:center ${a.cover.position}%" width="480" height="320" loading="lazy" decoding="async"/>`;
 const art=avif?`<picture><source type="image/avif" srcset="${esc(avif)}"/>${img}</picture>`:img;
 return `<a class="home-article" href="/learn/${a.slug}/">${art}<span class="home-article-copy"><span class="home-article-label">Latest in Learn · ${a.minutes} min read</span><strong>${esc(a.title)}</strong><span class="home-article-action">Read the article →</span></span></a>`;
}
export function libraryBody(articles,paths=[],{view='article'}={}){
 const opinion=view==='opinion';
 if(opinion)articles=articles.filter(a=>a.articleKind==='opinion');
 articles=[...articles].sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0)||(Number(a.order)||0)-(Number(b.order)||0)||a.slug.localeCompare(b.slug));
 const topics=[...new Set(articles.map(a=>a.topic))].sort(),latest=new Map();
 [...articles].sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0)).forEach(a=>{if(!latest.has(a.topic))latest.set(a.topic,a.slug);});
 const available=readyPaths(paths,articles);
 const totals=new Map(topics.map(t=>[t,articles.filter(a=>a.topic===t).length]));
 const cards=articles.map(a=>card(a,{latest:latest.get(a.topic)===a.slug,hidden:opinion?articles.indexOf(a)>=12:latest.get(a.topic)!==a.slug,eager:articles.indexOf(a)<2,catalog:true,topicCount:totals.get(a.topic),overview:!opinion}));
 cards.push(...available.map(p=>academyCard(p,articles).replace('data-format="academy"','data-format="academy" hidden')));
 return `<div class="wrap learn-catalog"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span>${opinion?'<a href="/learn/">Learn</a><span aria-hidden="true">›</span><span aria-current="page">Opinion</span>':'<span aria-current="page">Learn</span>'}</nav>${opinion?'':'<nav class="learn-section-tabs" aria-label="Learn sections"><a href="/learn/" aria-current="page">Articles &amp; Academy</a><a href="/learn/digital-skills/"><span aria-hidden="true">✦</span> Learn AI</a></nav>'}<header class="learn-hero"><div><h1>${opinion?'Opinion':'Curious questions, clear answers'}</h1><p>${opinion?'Signed perspectives on learning, games and the world around us.':'Short reads and beginner courses. Find a question, leave with a new idea.'}</p></div><div class="learn-surprise"${articles.length?'':' hidden'}><a class="learn-surprise-button" data-random-article href="/learn/${articles.length?esc(articles[0].slug)+'/':''}" aria-label="Surprise me — read a random article">Surprise me <span aria-hidden="true">→</span></a></div></header>${opinion||!seasonShelfActive()?'':christmasCollection}<div class="learn-controls">${opinion?'<nav class="learn-format-filters" aria-label="Learn sections"><a href="/learn/">Articles</a><a href="/learn/paths/">BrainiLab Academy</a><a href="/learn/opinion/" aria-current="page">Opinion</a></nav>':'<div class="learn-format-filters" role="group" aria-label="Choose what to explore"><button type="button" data-format-filter="article" aria-pressed="true" aria-controls="learn-articles">Articles</button><button type="button" data-format-filter="academy" aria-pressed="false" aria-controls="learn-articles">BrainiLab Academy</button><a href="/learn/opinion/">Opinion</a></div>'}<div class="learn-search"><label for="learn-search" class="learn-control-label">${opinion?'Search Opinion':'Search articles'}</label><div class="learn-search-field"><input type="search" id="learn-search" placeholder="Search a topic or a question…" autocomplete="off" aria-controls="learn-articles"/><button type="button" class="learn-search-clear" aria-label="Clear search" hidden>Clear</button></div></div></div><div class="learn-toolbar"><div><h2 class="library-heading" id="library-heading">${opinion?'Opinion pieces':'Latest by topic'}</h2><p class="learn-count" role="status" aria-live="polite" id="learn-count">${opinion?Math.min(12,articles.length)+' of '+articles.length+' opinion piece'+(articles.length===1?'':'s'):topics.length+' topics · '+articles.length+' articles'}</p><a class="learn-index-link" href="/learn/topics/">Browse all topics →</a></div><label class="learn-topic-select"><span>Browse</span><select aria-label="Browse topics" id="learn-topic" aria-controls="learn-articles"><option value="__latest">${opinion?'All opinion pieces':'Latest picks'}</option><option value="">All topics</option>${topics.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select></label></div><noscript><style>.learn-surprise,div.learn-format-filters,.learn-search,.learn-topic-select,.learn-more,.learn-topic-heading [data-browse-topic]{display:none!important}.library-grid .learn-card[hidden]{display:flex!important}.library-grid .learn-card[data-format=article][hidden]{display:grid!important}</style><p>${opinion?'All published opinion pieces are shown below.':'All articles and Academy courses are shown below.'}</p></noscript><div class="learn-grid library-grid${opinion?'':' is-topic-overview'}" id="learn-articles" data-view="article"${opinion?' data-catalog="opinion"':''}>${cards.join('')}</div><div class="learn-more"${opinion&&articles.length>12?'':' hidden'}><button type="button" data-show-more aria-controls="learn-articles">Show more ${opinion?'opinion pieces':'articles'}</button></div><div class="learn-empty"${opinion&&!articles.length?'':' hidden'}><h2>${opinion&&!articles.length?'No opinion pieces yet':'Nothing found yet'}</h2><p>${opinion&&!articles.length?'Explore the <a href="/learn/">articles</a> and <a href="/learn/paths/">Academy courses</a> while this section takes shape.':'Try another word or browse all topics.'}</p><button type="button" data-clear-filters${opinion&&!articles.length?' hidden':''}>${opinion?'Show all opinion pieces':'Show all articles'}</button></div><div class="learning-account-invite" data-learning-account-invite="learn_library" hidden></div>${opinion?'':'<p class="learn-opinion-link"><a href="/learn/opinion/">Read Opinion →</a></p>'}<p class="learn-footer-link">In the mood to play? <a href="/games/">Browse the games →</a></p></div>`;
}
const christmasCollection = `<section class="learn-christmas" aria-labelledby="learn-christmas-title">
  <h2 id="learn-christmas-title"><a href="/christmas/">Christmas around the world <span aria-hidden="true">→</span></a></h2>
  <ul>
    <li><a href="/christmas/tio-de-nadal-catalonia/">Catalonia’s Tió de Nadal</a></li>
    <li><a href="/christmas/las-posadas-mexico-christmas/">Mexico’s Las Posadas</a></li>
    <li><a href="/christmas/lucia-day-sweden-christmas/">Sweden’s Lucia Day</a></li>
    <li><a href="/christmas/christmas-in-japan-chicken-cake/">Christmas food in Japan</a></li>
    <li><a href="/christmas/philippines-parol-giant-lantern-festival/">Filipino parol lanterns</a></li>
    <li><a href="/christmas/christmas-in-australia-summer-traditions/">Australia’s summer Christmas</a></li>
  </ul>
  <details>
    <summary>From Colombia’s candles to Christmas in Ethiopia</summary>
    <ul>
      <li><a href="/christmas/day-of-the-little-candles-colombia/">Colombia’s little candles</a></li>
      <li><a href="/christmas/iceland-thirteen-yule-lads/">Iceland’s 13 Yule Lads</a></li>
      <li><a href="/christmas/poland-wigilia-christmas-eve/">Poland’s Wigilia supper</a></li>
      <li><a href="/christmas/junkanoo-parades-bahamas/">Junkanoo in the Bahamas</a></li>
      <li><a href="/christmas/la-befana-italy-epiphany/">Italy’s Befana</a></li>
      <li><a href="/christmas/ethiopian-christmas-lalibela-genna/">Christmas in Lalibela</a></li>
    </ul>
  </details>
  <details>
    <summary>Visitors, carols and masquerades</summary>
    <ul>
      <li><a href="/christmas/mari-lwyd-wales-christmas/">The Mari Lwyd in Wales</a></li>
      <li><a href="/christmas/mummering-newfoundland-labrador/">Mummering in Newfoundland and Labrador</a></li>
      <li><a href="/christmas/puerto-rico-christmas-parranda/">Puerto Rico’s parrandas</a></li>
      <li><a href="/christmas/colindat-christmas-romania-moldova/">Colindat in Romania and Moldova</a></li>
      <li><a href="/christmas/christmas-ghana-takoradi-ankos-festival/">Takoradi’s Ankos festival</a></li>
      <li><a href="/christmas/krampus-austria-st-nicholas/">Krampus in Austria</a></li>
    </ul>
  </details>
  <details>
    <summary>Christmas food, decorations and ceremonies</summary>
    <ul>
      <li><a href="/christmas/goan-christmas-sweets-kuswar/">Goa’s Christmas sweets</a></li>
      <li><a href="/christmas/pohutukawa-new-zealand-christmas-tree/">New Zealand’s pōhutukawa</a></li>
      <li><a href="/christmas/greek-christmas-boat-karavaki/">Greece’s Christmas boats</a></li>
      <li><a href="/christmas/didukh-ukrainian-christmas-sheaf/">Ukraine’s Christmas didukh</a></li>
      <li><a href="/christmas/quema-del-diablo-guatemala-december/">Guatemala’s Quema del Diablo</a></li>
      <li><a href="/christmas/turku-finland-christmas-peace/">Christmas Peace in Turku</a></li>
    </ul>
  </details>
  <details>
    <summary>From a tree in London to Christmas in Egypt</summary>
    <ul>
      <li><a href="/christmas/trafalgar-square-christmas-tree-norway/">Why Oslo sends a Christmas tree to London</a></li>
      <li><a href="/christmas/venezuelan-christmas-hallacas-banana-leaves/">How Venezuelan families make hallacas together</a></li>
      <li><a href="/christmas/santurantikuy-cusco-christmas-market/">Santurantikuy, Cusco’s Christmas Eve market</a></li>
      <li><a href="/christmas/risalamande-danish-christmas-almond/">The hidden almond in Danish risalamande</a></li>
      <li><a href="/christmas/albuquerque-luminarias-new-mexico-farolitos/">Luminarias in Albuquerque and farolitos in Santa Fe</a></li>
      <li><a href="/christmas/why-coptic-christmas-january-7-egypt/">Why Coptic Christmas falls on 7 January in Egypt</a></li>
    </ul>
  </details>
  <details>
    <summary>From lights in Gramado to a king cake in Portugal</summary>
    <ul>
      <li><a href="/christmas/natal-luz-gramado-christmas-lights/">The nightly lights of Natal Luz in Gramado</a></li>
      <li><a href="/christmas/orchard-road-christmas-lights-singapore/">How the Orchard Road Christmas lights change each year</a></li>
      <li><a href="/christmas/dresden-christmas-market-arch-pyramid/">The light arch and pyramid at Dresden’s Christmas market</a></li>
      <li><a href="/christmas/jamaican-christmas-sorrel-drink/">The plant behind Jamaican Christmas sorrel</a></li>
      <li><a href="/christmas/night-of-the-radishes-oaxaca/">The Night of the Radishes in Oaxaca</a></li>
      <li><a href="/christmas/bolo-rei-portuguese-christmas-cake/">Bolo rei, Portugal’s Christmas king cake</a></li>
    </ul>
  </details>
</section>`;

const articleShare = `<div class="article-share" data-article-share hidden>
 <button type="button">Share article</button>
 <span role="status"></span>
 <label hidden>Article link<input type="text" readonly></label>
</div>`;
export function articleBody(a,articles=[],paths=[]){
 const srcset=articleCoverSrcset(a.cover);
 const responsive=srcset ? ` srcset="${esc(srcset)}" sizes="(max-width: 600px) calc(100vw - 36px), (max-width: 788px) calc(100vw - 48px), 740px"` : '';
 const extras=lessonExtras(a,paths,articles);
 const related=a.related.map(slug=>articles.find(item=>item.slug===slug)).filter(Boolean).slice(0,2);
 const group=questionGroupForReading(a.topic,a.slug);
 const browse=group?'<p><a href="/learn/topics/#'+questionGroupAnchor(a.topic,group)+'">'+esc(group)+' <span aria-hidden="true">→</span></a></p>':'';
 // Old published documents can still describe retired widgets. Keep their
 // anchors and replace only the exact legacy copy, never newer editor text.
 const sections=a.sections.map(s=>({...s,html:s.html
  .replace('<p>Change the number of counters below. Count each one once, then compare your count with the number shown. Move all the way down to zero. The empty space is part of the activity: it means there are no counters.</p>','')
  .replace('<p>The square below represents <strong>one whole</strong>. It has ten equal columns. In tenths mode, each step colours one more column.</p>','<p>Imagine a square divided into ten equal columns. Five coloured columns cover half the square: <strong>0.5</strong>.</p>')
  .replace('<p>Try colouring five columns. Then switch to hundredths without moving the slider. The coloured amount stays the same, but now you can count the tiny squares inside it.</p>','<p>Divide each column into ten little squares. The same half now covers 50 of the 100 squares: <strong>0.50</strong>. The amount has not changed.</p>')}));
 return `<div class="wrap article-reading" data-topic="${esc(a.topic)}"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span><a href="/learn/">Learn</a><span aria-hidden="true">›</span><a href="/learn/topics/#${topicAnchor(a.topic)}" aria-label="Browse ${esc(a.topic)} articles">${esc(a.topic)}</a></nav><header class="article-header">${extras.chip?`<p class="lesson-course-chips">${extras.chip}</p>`:''}<p class="eyebrow">${a.articleKind==='opinion'?'<a href="/learn/opinion/">Opinion</a> · ':''}${esc(a.topic)} · ${a.minutes} min read</p><h1>${esc(a.title)}</h1><p class="article-description">${esc(a.description)}</p></header><div class="article-layout"><article class="article-body"><figure class="article-cover"><img src="${esc(a.cover.src)}"${responsive} alt="${esc(a.cover.alt)}" style="object-position:center ${a.cover.position}%" width="960" height="640" fetchpriority="high"/><figcaption>${esc(a.cover.credit)}</figcaption></figure>${sections.map(s=>`<section id="${esc(s.id)}"><h2>${esc(s.title)}</h2>${s.html}</section>`).join('')}<footer class="article-end">${a.sources.length?`<details class="article-fold" id="sources"><summary>Sources &amp; further reading</summary><ul>${a.sources.map(s=>`<li><a href="${esc(s.url)}">${esc(s.name)}</a></li>`).join('')}</ul></details>`:''}${extras.quiz?`<details class="article-fold article-optional"><summary>Try a short quiz <span>Optional</span></summary>${extras.quiz}</details>`:''}${extras.next||''}${extras.nav?`<details class="article-fold article-course"><summary>Course progress &amp; lessons</summary>${extras.nav}</details>`:''}${articleGame(a.game,a)}${a.video?`<p class="article-video-link"><a href="https://www.youtube.com/watch?v=${esc(a.video.id)}" data-related-video="article" data-video-id="${esc(a.video.id)}">Watch on YouTube: ${esc(a.video.title)} ↗</a></p>`:''}${articleShare}</footer></article></div><nav class="article-next" aria-label="More reading">${related.length?`<h2>A little more to discover</h2><ul>${related.map(r=>`<li><a class="article-next-card" href="/learn/${r.slug}/"><img src="${esc(coverImage(r.cover,'thumbnail'))}" alt="" width="96" height="72" style="object-position:center ${Number(r.cover?.position)||50}%" loading="lazy" decoding="async"/><span class="article-next-copy"><span>${esc([r.topic,Number(r.minutes)>0?Number(r.minutes)+' min read':''].filter(Boolean).join(' · '))}</span><strong>${esc(r.title)}</strong></span><span class="article-next-arrow" aria-hidden="true">→</span></a></li>`).join('')}</ul>`:''}${browse}<a class="article-back" href="/learn/">← Back to Learn</a></nav></div>`;
}
export function renderPage(template,articles,article,paths=[],options={}){
 const topics=options.view==='topics'&&!article;
 const opinion=options.view==='opinion'&&!article;
 if(opinion){articles=articles.filter(a=>a.articleKind==='opinion');paths=[];}
 const assets=topics?'':learningAssetsFrom(template);
 template=template.replace(/<link rel="stylesheet" href="\/assets\/css\/learning-paths\.css[^"]*"\/>/g,'').replace(/<script defer src="\/assets\/js\/learning-paths\.bundle\.js[^"]*"><\/script>/g,'').replace(/<meta name="twitter:(?:title|description|image|image:alt)"[^>]*>/g,'')
  .replace(/<link\b(?=[^>]*\btype="application\/rss\+xml")[^>]*>/g,'')
  .replace(/<meta property="article:(?:published_time|modified_time)"[^>]*>/g,'')
  .replace(/<meta property="og:image:(?:width|height|type)"[^>]*>/g,'');
 const path=opinion?'/learn/opinion/':topics?'/learn/topics/':article?'/learn/'+article.slug+'/':'/learn/',url=BASE+path;
 const title=opinion?'Opinion':topics?'Learn articles by topic':article?.title||'Learn: curious questions, clear answers',description=opinion?'Signed opinion pieces on learning, games and the world around us, with each author’s perspective clearly identified.':topics?'Find BrainiLab articles by topic, from history and science to words, sport and everyday inventions. Choose a curious question and start reading.':article?.description||'Explore curious articles and beginner-friendly BrainiLab Academy courses. Clear explanations, everyday examples and optional short quizzes.';
 const cover=article?.cover||{src:'/assets/brand/og-card.png',alt:'BrainiLab quiz and brain games'};
 const preview=article&&articlePreviewImage(cover);
 const imageSource=preview?.src||cover.src;
 const image=imageSource.startsWith('/')?BASE+imageSource:imageSource;
 const schema=learnSchema(articles,article,topics?[]:readyPaths(paths,articles));
 if(opinion){
  const collection=schema['@graph'].find(n=>n['@type']==='CollectionPage');
  Object.assign(collection,{'@id':url,name:title,url,description,isPartOf:{'@id':BASE+'/learn/'}});
  schema['@graph'].find(n=>n['@type']==='BreadcrumbList').itemListElement.push({'@type':'ListItem',position:3,name:'Opinion',item:url});
 }
 if(topics){const collection=schema['@graph'].find(n=>n['@type']==='CollectionPage');Object.assign(collection,{'@id':url,name:title,url,description});schema['@graph'].find(n=>n['@type']==='BreadcrumbList').itemListElement.push({'@type':'ListItem',position:3,name:'All topics',item:url});}
 let html=template.replace(/(<main id="main-content"[^>]*>)[\s\S]*?<\/main>/,(_,opening)=>`${opening}${topics?topicIndexBody(articles,paths):article?articleBody(article,articles,paths):libraryBody(articles,paths,{view:opinion?'opinion':'article'})}</main>`)
 .replace(/<title>[\s\S]*?<\/title>/,()=>`<title>${esc(pageTitle(title))}</title>`)
 .replace(/<meta name="description"[^>]*>/,()=>`<meta name="description" content="${esc(description)}"/>`)
 .replace(/<link rel="canonical"[^>]*>/,()=>`<link rel="canonical" href="${url}"/>`)
 .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,()=>`<script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>`);
 const tags={'og:type':article?'article':'website','og:title':title,'og:description':description,'og:url':url,'og:image':image,'og:image:alt':cover.alt};
 for(const [key,value] of Object.entries(tags))html=html.replace(new RegExp('<meta property="'+key+'"[^>]*>'),()=>`<meta property="${key}" content="${esc(value)}"/>`);
 html=html.replace(/<meta name="robots"[^>]*>/,'<meta name="robots" content="index,follow,max-image-preview:large"/>');
 const articleDates=article?[['published_time',article.publishedAt],['modified_time',article.updatedAt||article.publishedAt]].map(([key,value])=>[key,articleTimestamp(value)]).filter(([,value])=>Number.isFinite(Date.parse(value))).map(([key,value])=>`<meta property="article:${key}" content="${esc(value)}"/>`).join(''):'';
 const imageDetails=preview?`<meta property="og:image:width" content="${preview.width}"/><meta property="og:image:height" content="${preview.height}"/><meta property="og:image:type" content="${preview.type}"/>`:'';
 html=html.replace('</head>',()=>`<meta name="twitter:title" content="${esc(title)}"/><meta name="twitter:description" content="${esc(description)}"/><meta name="twitter:image" content="${esc(image)}"/><meta name="twitter:image:alt" content="${esc(cover.alt)}"/>${imageDetails}${articleDates}<link rel="alternate" type="application/rss+xml" title="BrainiLab Learn" href="${BASE}/learn/feed.xml"/></head>`);
 if(article||topics)html=html.replace(/<script defer src="\/assets\/js\/learn-library[^>]*><\/script>/,'');
 if(article)html=html.replace('</header><div class="article-layout">',()=>articleByline(article,{showUpdated:true})+'</header><div class="article-layout">');
 else html=html.replace('<p class="learn-footer-link">','<p class="learn-feed-link"><a href="/learn/feed.xml">Follow new articles with RSS</a></p><p class="learn-footer-link">');
 return newTabLinks(brandPage(html.replace('</head>',assets+'</head>')));
}
