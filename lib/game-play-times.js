// Typical play time on game cards, after the duration line on Sporcle's quiz cards.
// Only from BrainiLab's own completed games (assets/data/game-play-times-*.json): a game
// without enough rounds and players shows no line rather than an estimate.
export const PLAY_TIME_MIN_ROUNDS=20;
export const PLAY_TIME_MIN_PLAYERS=10;
// Home "Pick your world" cards use page slugs; the database uses game ids.
export const HOME_WORLD_GAMES=Object.freeze({
 'brain-mix':'brainmix','brainiword':'brainiword','connections':'connections','cryptic':'cryptic',
 'general-knowledge':'generalknowledge','higher-lower':'higherlower','math-rush':'mathrush','number-route':'numberroute',
 'odd-one-out':'oddoneout','order-up':'orderup','sequence':'sequence','survival':'survival',
 'topic-rush':'topicrush','world-flags':'worldflags'
});
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function playTimeText(seconds){
 const value=Number(seconds);
 if(!Number.isFinite(value)||value<=0)return null;
 if(value<45)return 'Under 1 min';
 return 'About '+Math.max(1,Math.round(value/60))+' min';
}
export function playTimeFor(data,gameId){
 const game=data?.games?.[gameId];
 if(!game||!(game.rounds>=PLAY_TIME_MIN_ROUNDS)||!(game.players>=PLAY_TIME_MIN_PLAYERS))return null;
 return playTimeText(game.medianSeconds);
}
const clock='<svg class="game-time-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.5V8l2.4 1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function line(text){
 return `<small class="game-time">${clock}<span class="game-time-sr">Typical game: </span>${esc(text)}</small>`;
}
export function decorateGameTimes(html,data){
 let page=String(html);
 if(page.includes('class="game-time"'))return page;
 // Games library and Daily "Play anytime" cards: under the title and description.
 page=page.replace(/(<article class="anytime-game-card[^"]*" data-anytime-game="([a-z0-9]+)"[^>]*>\s*<div class="anytime-game-head">[\s\S]*?<\/p><\/div><\/div>)/g,(block,head,id)=>{
  const text=playTimeFor(data,id);return text?head+line(text):head;
 });
 // Home "Pick your world" cards: between the description and "Play now".
 page=page.replace(/(<a class="home-game-card" data-world="([a-z-]+)"[^>]*>[\s\S]*?<\/p>)(<span>)/g,(block,head,slug,button)=>{
  const text=playTimeFor(data,HOME_WORLD_GAMES[slug]);return text?head+line(text)+button:block;
 });
 return page;
}
