// "Popular this week" home row (10 Dec 2026), after the most-played rows on AARP Games.
// The ranking comes from BrainiLab's own visit counter (lib/visit-counter.js): page openings of each game in the
// last seven UTC days, aggregated by page and day, with no personal data. They are visits, not finished games, so
// the row says "opened". Only the games of the home "Pick your world" grid take part, and the cards reuse that
// grid's names, links and pictures. With too little traffic the row is left out.
import {VISIT_STORE} from './visit-counter.js';

export const POPULAR_MARKER='<!-- popular-games -->';
export const POPULAR_DAYS=7;
export const POPULAR_MIN_VISITS=10;
export const POPULAR_MIN_GAMES=3;
export const POPULAR_SIZE=4;
const CACHE_SECONDS=1800;
const FAILURE_SECONDS=300;
const TIMEOUT_MS=1500;

const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// World names are plain text on the home ("Higher or Lower"); anything else is not a name we show.
const NAME=/^[A-Za-z0-9][A-Za-z0-9 ,.'’-]{0,39}$/;
const plainName=value=>{const name=String(value).replace(/\s+/g,' ').trim();return NAME.test(name)?name:'';};

// The world cards of the home grid: id, link, name and picture.
export function popularCandidates(html){
  const cards=[];
  for(const match of String(html).matchAll(/<a class="home-game-card" data-world="([a-z-]+)"[^>]*href="(\/[a-z0-9\-/]+\/)"[^>]*>([\s\S]*?)<\/a>/g)){
    const [,world,href,inner]=match;
    const name=plainName(inner.match(/<h3>([^<]*)<\/h3>/)?.[1]||'');
    const image=inner.match(/<img class="home-world-art" src="([^"]+)"/)?.[1]||'';
    if(name&&/^\/assets\/illustrations\/worlds\/[a-z0-9-]+\.webp$/.test(image))cards.push({world,href,name,image});
  }
  return cards;
}
export const popularPaths=html=>[...new Set(popularCandidates(html).map(card=>card.href))];

// Most opened first; equal counts by name. Games under the minimum never rank.
export function rankPopularGames(html,counts){
  if(!counts||typeof counts!=='object')return [];
  const ranked=popularCandidates(html)
    .map(card=>({...card,visits:Number(counts[card.href])||0}))
    .filter(card=>card.visits>=POPULAR_MIN_VISITS)
    .sort((a,b)=>b.visits-a.visits||a.name.localeCompare(b.name))
    .slice(0,POPULAR_SIZE);
  return ranked.length>=POPULAR_MIN_GAMES?ranked:[];
}

function card(game,rank){
  return `<li><a class="home-popular-card" data-world="${esc(game.world)}" href="${esc(game.href)}">`+
    `<span class="home-popular-art"><img src="${esc(game.image)}" alt="" width="256" height="256" loading="lazy" decoding="async"/>`+
    `<span class="home-popular-rank" aria-hidden="true">${rank}</span></span>`+
    `<span class="home-popular-name">${esc(game.name)}</span></a></li>`;
}
export function popularHtml(games){
  return '<section class="section home-popular" aria-labelledby="popular-title"><div class="wrap">'+
    '<div class="home-section-head"><div><span class="home-popular-eyebrow">Last 7 days</span>'+
    '<h2 id="popular-title">Popular this week</h2><p>The games people opened most on BrainiLab this week.</p></div></div>'+
    '<ol class="home-popular-row">'+games.map((game,i)=>card(game,i+1)).join('')+'</ol></div></section>';
}
export function renderPopularGames(html,counts){
  const page=String(html);
  if(!page.includes(POPULAR_MARKER))return page;
  const games=rankPopularGames(page,counts);
  return page.replace(POPULAR_MARKER,()=>games.length?popularHtml(games):'');
}

// Totals from the counter's Durable Object, kept 30 minutes in the edge cache. Any failure leaves the row out,
// and is remembered for 5 minutes so a slow or broken counter does not slow every home visit.
const remember=(cache,ctx,key,body,seconds)=>{
  if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json','Cache-Control':'public,max-age='+seconds}})).catch(()=>{}));
};
export async function cachedPopularCounts(request,env,ctx,cache,paths){
  if(!paths.length||!env?.LEARN_PAGES)return null;
  const key=new Request(new URL('/__popular-games?v=1&days='+POPULAR_DAYS,request.url));
  try{
    const hit=await cache?.match(key);
    const saved=hit?await hit.json().catch(()=>null):null;
    if(saved?.failed===true)return null;
    if(saved?.counts&&typeof saved.counts==='object')return saved.counts;
  }catch{}
  try{
    const store=env.LEARN_PAGES.get(env.LEARN_PAGES.idFromName(VISIT_STORE));
    const read=store.fetch('https://visits.internal/popular',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({days:POPULAR_DAYS,paths})});
    let timer;
    const response=await Promise.race([read,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),TIMEOUT_MS);})]).finally(()=>clearTimeout(timer));
    if(!response.ok)throw Error('counter');
    const data=await response.json();
    if(!data?.counts||typeof data.counts!=='object')throw Error('counter');
    remember(cache,ctx,key,{from:data.from,to:data.to,counts:data.counts},CACHE_SECONDS);
    return data.counts;
  }catch{
    remember(cache,ctx,key,{failed:true},FAILURE_SECONDS);
    return null;
  }
}
