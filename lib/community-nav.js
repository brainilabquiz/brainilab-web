// Group the two existing destinations before the shared header reaches the browser.
// Native details keeps the links usable even when JavaScript is unavailable.
import {updatePrimaryLinks} from './primary-nav.js';
const label=html=>html.replace(/<[^>]*>/g,'').trim();
const described=(anchor,description)=>anchor.replace(/(<a\b[^>]*>)([\s\S]*?)(<\/a>)/i,(_,open,text,close)=>`${open}<span>${text}</span><small>${description}</small>${close}`);

export function groupCommunityLinks(html){
 return updatePrimaryLinks(html,links=>{
   if(/<details\b[^>]*\bclass=["'][^"']*\bnav-community\b/i.test(links))return links;
   const anchors=[...links.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
   const rankings=anchors.filter(a=>label(a[2])==='Rankings');
   const groups=anchors.filter(a=>label(a[2])==='Groups');
   if(rankings.length!==1||groups.length!==1)return links;
   const pair=[rankings[0],groups[0]].sort((a,b)=>a.index-b.index);
   const current=pair.some(a=>/\baria-current\s*=\s*["']page["']/i.test(a[1]));
   const community=`<details class="nav-community${current?' is-current':''}"><summary>Community <span class="nav-community-chevron" aria-hidden="true"></span></summary><div class="nav-community-links">${described(rankings[0][0],'See how you compare')}${described(groups[0][0],'Play with friends')}</div></details>`;
   return links.slice(0,pair[0].index)+community+links.slice(pair[0].index+pair[0][0].length,pair[1].index)+links.slice(pair[1].index+pair[1][0].length);
 });
}
