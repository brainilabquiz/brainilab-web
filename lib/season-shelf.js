// Seasonal home row, after the seasonal rows of the most-visited puzzle sites. It complements the
// Christmas special card (lib/christmas-season.js): the card leads to /christmas/, this row holds
// BrainiLab's own festive video quizzes and winter reads. Same dates as the card: 1 December to
// 6 January, Madrid time; outside that window the marker is removed.
export const SEASON_SHELF=Object.freeze({id:'christmas-2026',start:'2026-11-30T23:00:00Z',end:'2027-01-06T23:00:00Z'});
export const SEASON_SHELF_MARKER='<!-- season-shelf -->';
const start=Date.parse(SEASON_SHELF.start),end=Date.parse(SEASON_SHELF.end);
// Titles, lengths and lines come from each video's YouTube page and each article's own page.
export const SEASON_ITEMS=Object.freeze([
 Object.freeze({kind:'video',id:'jGEByWYb4Gc',title:'Christmas Movie Quiz',label:'Video quiz · 11 min',text:'Guess 55 festive films from two picture clues and a spoken hint.'}),
 Object.freeze({kind:'video',id:'lsNeny10iE4',title:'Christmas world quiz',label:'Video quiz · 12 min',text:'Christmas traditions around the world in 50 questions.'}),
 Object.freeze({kind:'read',slug:'solstice-vs-equinox',title:'Solstice vs equinox: four turning points in the year',label:'Read · 2 min',text:'June and December bring solstices; March and September bring equinoxes.'}),
 Object.freeze({kind:'read',slug:'why-is-snow-white',title:'Why is snow white if ice can be clear?',label:'Read · 1 min',text:'Follow light between the grains, and see why deep snow can show a hint of blue.'}),
 // Spare read: takes the place of a video that the home already shows in Watch.
 Object.freeze({kind:'read',slug:'how-do-glaciers-form',title:'How do glaciers form? The snow that stays',label:'Read · 3 min',text:'A glacier begins with snow that survives the summer.'})
]);
export const SEASON_SHELF_SIZE=4;
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function seasonShelfActive(now=Date.now()){
 const time=Number(now);
 return Number.isFinite(time)&&time>=start&&time<end;
}
function card(item){
 const copy=`<span class="home-season-copy"><span class="home-season-label">${esc(item.label)}</span><strong>${esc(item.title)}</strong><span class="home-season-text">${esc(item.text)}</span></span>`;
 if(item.kind==='video'){
  return `<a class="home-season-card is-video" href="https://www.youtube.com/watch?v=${esc(item.id)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(item.title)}: video quiz on YouTube (opens in a new tab)"><img src="/api/youtube-thumbnail/${esc(item.id)}?v=2" alt="" width="320" height="180" loading="lazy" decoding="async"/>${copy}</a>`;
 }
 return `<a class="home-season-card is-read" href="/learn/${esc(item.slug)}/"><img src="/assets/images/learn/${esc(item.slug)}-small.webp" alt="" width="480" height="320" loading="lazy" decoding="async"/>${copy}</a>`;
}
export function seasonShelfHtml(items=SEASON_ITEMS.slice(0,SEASON_SHELF_SIZE)){
 return `<section class="section home-season" aria-labelledby="season-title" data-season="${SEASON_SHELF.id}"><div class="wrap"><div class="home-section-head"><div><span class="home-season-eyebrow">Until 6 January</span><h2 id="season-title">Christmas videos and winter reads</h2><p>Festive video quizzes from our YouTube channel, and winter reads to go with them.</p></div></div><div class="home-season-row">${items.map(card).join('')}</div></div></section>`;
}
// A video already on the page (the latest one in Watch) is not shown twice.
export function seasonShelfItems(html=''){
 const shown=new Set([...String(html).matchAll(/\bdata-video-id="([-\w]{11})"/g)].map(m=>m[1]));
 return SEASON_ITEMS.filter(item=>item.kind!=='video'||!shown.has(item.id)).slice(0,SEASON_SHELF_SIZE);
}
export function renderSeasonShelf(html,now=Date.now()){
 const page=String(html);
 return page.replace(SEASON_SHELF_MARKER,()=>seasonShelfActive(now)?seasonShelfHtml(seasonShelfItems(page)):'');
}
