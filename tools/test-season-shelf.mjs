import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {christmasHome} from '../lib/christmas-season.js';
import {SEASON_SHELF,SEASON_SHELF_MARKER,SEASON_ITEMS,SEASON_SHELF_SIZE,seasonShelfActive,seasonShelfHtml,seasonShelfItems,renderSeasonShelf} from '../lib/season-shelf.js';

// Christmas videos and winter reads (10 Dec 2026): a seasonal row on the home with BrainiLab's own content.
// It complements the Christmas special card and shares its dates: 1 December to 6 January, Madrid time.
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const [home,worker,css]=await Promise.all(['index.html','worker.js','assets/css/home.css'].map(read));

assert.equal(SEASON_SHELF.id,'christmas-2026');
assert.equal(seasonShelfActive(Date.parse('2026-11-30T23:59:59+01:00')),false,'Not before 1 December');
assert.equal(seasonShelfActive(Date.parse('2026-12-01T00:00:00+01:00')),true,'From 1 December at midnight');
assert.equal(seasonShelfActive(Date.parse('2026-12-10T18:00:00Z')),true);
assert.equal(seasonShelfActive(Date.parse('2027-01-01T00:00:00+01:00')),true,'Through New Year');
assert.equal(seasonShelfActive(Date.parse('2027-01-06T23:59:59+01:00')),true,'Through 6 January');
assert.equal(seasonShelfActive(Date.parse('2027-01-07T00:00:00+01:00')),false,'Gone on 7 January');
assert.equal(seasonShelfActive(Number.NaN),false);
// Same dates as the Christmas special card on the home.
const special=t=>christmasHome('<!-- christmas-home:start -->card<!-- christmas-home:end -->',t).includes('card');
for(const t of ['2026-11-30T23:59:59+01:00','2026-12-01T00:00:00+01:00','2026-12-10T18:00:00Z','2027-01-06T23:59:59+01:00','2027-01-07T00:00:00+01:00','2026-11-15T12:00:00Z'])
  assert.equal(seasonShelfActive(Date.parse(t)),special(Date.parse(t)),'Row and special card switch together at '+t);

// The home has one marker, after "Pick your world" and its ad slot, before "Curious reads".
const lines=home.split(/\r?\n/),at=lines.indexOf(SEASON_SHELF_MARKER);
assert.equal(home.split(SEASON_SHELF_MARKER).length,2,'One marker on the home');
assert.ok(at>0,'The marker has its own line');
assert.match(lines[at-1],/data-ad-slot="home_after_play"/);
assert.match(lines[at+1],/^<section class="section home-learn"/);
assert.ok(home.indexOf('class="section home-featured"')<home.indexOf(SEASON_SHELF_MARKER));
assert.ok(!home.includes('id="season-title"'),'The heading id is free on the home');
const specialLink=/<aside class="home-christmas" aria-label="Christmas special">\s*<a class="home-christmas-link" href="\/christmas\/">/;
assert.match(home,specialLink,'The Christmas special stays linked');
assert.ok(home.search(specialLink)<home.indexOf(SEASON_SHELF_MARKER),'The special announcement comes first');

// The worker renders it on the home request, after the video cards and next to the Christmas special card.
assert.match(worker,/^import \{renderSeasonShelf\} from '\.\/lib\/season-shelf\.js';$/m);
assert.match(worker,/response=new Response\((?:renderHomeCryptic\()?christmasHome\((?:renderPopularGames\()?renderSeasonShelf\(renderHomeVideoCards\(html,\{\.\.\.videos,brainilab\}\)\)/);

// Outside the season the marker disappears and nothing else changes.
const page=`<main><p>Daily</p>${SEASON_SHELF_MARKER}<p>Reads</p></main>`;
assert.equal(renderSeasonShelf(page,Date.parse('2026-11-20T12:00:00Z')),'<main><p>Daily</p><p>Reads</p></main>');
assert.equal(renderSeasonShelf(page,Date.parse('2027-01-07T12:00:00Z')),'<main><p>Daily</p><p>Reads</p></main>');
assert.equal(renderSeasonShelf('<main>No marker</main>',Date.parse('2026-12-10T12:00:00Z')),'<main>No marker</main>');

// In December it shows four cards: the channel's two Christmas video quizzes and two winter reads.
const live=renderSeasonShelf(page,Date.parse('2026-12-10T18:00:00Z'));
assert.ok(!live.includes(SEASON_SHELF_MARKER));
assert.ok(live.startsWith('<main><p>Daily</p><section class="section home-season" aria-labelledby="season-title" data-season="christmas-2026">'));
assert.match(live,/<span class="home-season-eyebrow">Until 6 January<\/span><h2 id="season-title">Christmas videos and winter reads<\/h2>/);
const cards=[...live.matchAll(/<a class="home-season-card (is-video|is-read)" href="([^"]+)"([^>]*)><img ([^>]+)\/>/g)];
assert.deepEqual(cards.map(m=>m[2]),['https://www.youtube.com/watch?v=jGEByWYb4Gc','https://www.youtube.com/watch?v=lsNeny10iE4','/learn/solstice-vs-equinox/','/learn/why-is-snow-white/']);
for(const [,kind,href,attrs,img] of cards){
  assert.match(img,/^src="[^"]+" alt="" width="\d+" height="\d+" loading="lazy" decoding="async"$/,'Images reserve their space and load lazily');
  if(kind==='is-video'){
    const id=href.split('v=')[1];
    assert.match(attrs,/ target="_blank" rel="noopener noreferrer" aria-label="[^"]+: video quiz on YouTube \(opens in a new tab\)"/);
    assert.match(img,new RegExp(`src="/api/youtube-thumbnail/${id}\\?v=2"`),'Thumbnails come through the site’s own image route');
  }else{
    assert.equal(attrs,'','Reads stay on BrainiLab');
    assert.match(img,new RegExp(`src="/assets/images/learn/${href.split('/')[2]}-small\\.webp"`));
  }
}
for(const item of SEASON_ITEMS.filter(i=>i.kind==='read'))await access(new URL(`../assets/images/learn/${item.slug}-small.webp`,import.meta.url));
// Lengths from YouTube: 693 s and 742 s. Reading times and lines from each article page.
assert.deepEqual(SEASON_ITEMS.map(i=>i.label),['Video quiz · 11 min','Video quiz · 12 min','Read · 2 min','Read · 1 min','Read · 3 min']);
assert.equal(SEASON_SHELF_SIZE,4);

// A video already on the page (the latest one in Watch) is not repeated: the spare winter read takes its place.
const ids=html=>[...renderSeasonShelf(html,Date.parse('2026-12-10T18:00:00Z')).matchAll(/class="home-season-card [^"]+" href="([^"]+)"/g)].map(m=>m[1]);
const watch='<article class="home-video has-video" data-latest-video data-video-source="brainilab" data-video-id="jGEByWYb4Gc"></article>';
assert.deepEqual(ids(watch+SEASON_SHELF_MARKER),['https://www.youtube.com/watch?v=lsNeny10iE4','/learn/solstice-vs-equinox/','/learn/why-is-snow-white/','/learn/how-do-glaciers-form/']);
assert.deepEqual(ids(SEASON_SHELF_MARKER+watch),ids(watch+SEASON_SHELF_MARKER),'Wherever the Watch card sits on the page');
assert.deepEqual(ids(watch.replace('jGEByWYb4Gc','lsNeny10iE4')+watch+SEASON_SHELF_MARKER),['/learn/solstice-vs-equinox/','/learn/why-is-snow-white/','/learn/how-do-glaciers-form/'],'Both videos shown elsewhere: only the reads');
assert.deepEqual(seasonShelfItems('<a data-video-id="HNT5B86Q7JY"></a>').map(i=>i.id||i.slug),['jGEByWYb4Gc','lsNeny10iE4','solstice-vs-equinox','why-is-snow-white'],'Other videos do not change the shelf');
assert.match(live,/<strong>Christmas Movie Quiz<\/strong><span class="home-season-text">Guess 55 festive films from two picture clues and a spoken hint\.<\/span>/);
assert.match(live,/<strong>Solstice vs equinox: four turning points in the year<\/strong>/);
assert.match(live,/<strong>Why is snow white if ice can be clear\?<\/strong>/);
assert.ok(!live.includes('how-do-glaciers-form'),'The spare read waits');
assert.ok(!live.includes('/christmas/'),'The row does not repeat the special card’s link');
assert.ok(!/Christmas at BrainiLab|Christmas around the world/.test(live),'Its title does not compete with the special');
assert.ok(Object.isFrozen(SEASON_ITEMS)&&SEASON_ITEMS.every(Object.isFrozen));

// Text is escaped.
const unsafe=seasonShelfHtml([{kind:'read',slug:'x"y',title:'<b>Snow</b>',label:'Read & play',text:'"Quoted"'}]);
assert.ok(unsafe.includes('href="/learn/x&quot;y/"')&&unsafe.includes('&lt;b&gt;Snow&lt;/b&gt;')&&unsafe.includes('Read &amp; play')&&unsafe.includes('&quot;Quoted&quot;'));
assert.ok(!unsafe.includes('<b>'));

// Styles: four columns, two on tablets, a swipe row on phones, motion only when allowed.
assert.match(css,/\.home-season-row\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\);gap:16px\}/);
assert.match(css,/@media \(max-width:900px\)\{\.home-season-row\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}\}/);
assert.match(css,/@media \(max-width:600px\)\{[^\n]*\.home-season-row\{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;/);
assert.match(css,/\.home-season-card img\{[^}]*aspect-ratio:16\/9;object-fit:cover/);
assert.match(css,/@media \(prefers-reduced-motion:no-preference\)\{\.home-season-card\{transition:/);
assert.ok(!/\.home-season-card\{[^}]*transition/.test(css.replace(/@media \(prefers-reduced-motion:no-preference\)\{[^\n]*/g,'')),'No movement without permission');
assert.match(css,/\.home-season-card:focus-visible\{outline:3px solid/);

console.log('Christmas videos and winter reads: 1 Dec–6 Jan, four real items, placement, special card kept, escaping and styles OK');
