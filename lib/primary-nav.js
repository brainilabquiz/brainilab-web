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

export function removeTopLevelLearnAi(html){
 return updatePrimaryLinks(html,links=>links.replace(/<a\b([^>]*)>[\s\S]*?<\/a>/gi,(link,attrs)=>
  hasClass(attrs,'learn-ai-nav-link')?'':link));
}
