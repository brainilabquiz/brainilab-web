import {digitalSkillsHub} from './digital-skills.js';

const learnAiLink=`<a class="learn-ai-nav-link" href="${digitalSkillsHub}"><span class="learn-ai-spark" aria-hidden="true">✦</span>Learn AI</a>`;
const hasClass=(attrs,name)=>(attrs.match(/\bclass\s*=\s*["']([^"']*)["']/i)?.[1]||'').split(/\s+/).includes(name);

export function updatePrimaryLinks(html,update){
 return html.split(/(<script\b[^>]*>[\s\S]*?<\/script(?:[\s/][^>]*)?>|<style\b[^>]*>[\s\S]*?<\/style(?:[\s/][^>]*)?>|<!--[\s\S]*?-->)/gi).map((part,i)=>i%2?part:part.replace(/(<header\b([^>]*)>)([\s\S]*?)(<\/header>)/gi,(header,open,attrs,body,close)=>{
  if(!hasClass(attrs,'topbar'))return header;
  return open+body.replace(/(<nav\b([^>]*)>)([\s\S]*?)(<\/nav>)/gi,(nav,navOpen,navAttrs,links,navClose)=>
   hasClass(navAttrs,'links')?navOpen+update(links)+navClose:nav)+close;
 })).join('');
}

export function addLearnAiLink(html){
 return updatePrimaryLinks(html,links=>{
  const anchors=[...links.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
  if(anchors.some(anchor=>anchor[1].match(/\shref\s*=\s*["']([^"']*)["']/i)?.[1]===digitalSkillsHub))return links;
  const learn=anchors.find(anchor=>anchor[2].trim()==='Learn');
  if(!learn)return links;
  const end=learn.index+learn[0].length;
  return links.slice(0,end)+learnAiLink+links.slice(end);
 });
}
