// Today's Cryptic clue on the home world card (10 Dec 2026), after Minute Cryptic, which leads with the day's clue.
// The Worker already chooses one clue per UTC day (lib/cryptic-bank.js); the card shows the same clue and length that
// GET /api/cryptic makes public, and never the answer, type or parse. Without a clue the card keeps its usual text.
import {crypticForTime} from './cryptic-bank.js';

const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CARD=/(<a class="home-game-card" data-world="cryptic"[^>]*>(?:(?!<\/a>)[\s\S])*?<h3>Cryptic<\/h3>)<p>[^<]*<\/p>/;

export function homeCrypticMarkup(daily){
  const clue=daily?.puzzle?.clue,length=daily?.puzzle?.answer?.length;
  if(typeof clue!=='string'||!clue.trim()||!Number.isInteger(length)||length<1)return '';
  return `<p class="home-cryptic-clue"><span class="home-cryptic-label">Today’s clue</span>`+
    `<span class="home-cryptic-text"><q>${esc(clue.trim())}</q> <span class="home-cryptic-length">(${length}<span class="home-cryptic-sr"> letters</span>)</span></span></p>`;
}

export function renderHomeCryptic(html,now=Date.now()){
  const page=String(html);
  if(page.includes('class="home-cryptic-clue"'))return page;
  let markup='';
  try{markup=homeCrypticMarkup(crypticForTime(now));}catch{markup='';}
  if(!markup)return page;
  return page.replace(CARD,(_,head)=>head+markup);
}
