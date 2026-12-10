const protectedMarkup=/<script\b[^>]*>[\s\S]*?<\/script(?:[\s/][^>]*)?>|<style\b[^>]*>[\s\S]*?<\/style(?:[\s/][^>]*)?>|<!--[\s\S]*?-->/;
const containers=new RegExp(protectedMarkup.source+String.raw`|<(\/?)(header|nav)\b((?:[^>"']|"[^"]*"|'[^']*')*)>`, 'gi');
const anchors=new RegExp(protectedMarkup.source+String.raw`|<a\b([^>]*)>([\s\S]*?)<\/a>`, 'gi');
const hasClass=(attrs,name)=>(attrs.match(/\bclass\s*=\s*["']([^"']*)["']/i)?.[1]||'').split(/\s+/).includes(name);

export function updatePrimaryLinks(html,update){
 let inTopbar=false,navStart=-1,cursor=0,result='';
 // Comments and raw-text elements may contain tags, but cannot end the header.
 for(const match of html.matchAll(containers)){
  const [token,closing,tag,attrs]=match;
  if(!tag)continue;
  if(tag.toLowerCase()==='header'){
   inTopbar=!closing&&hasClass(attrs,'topbar');
   navStart=-1;
  }else if(inTopbar&&!closing){
   navStart=hasClass(attrs,'links')?match.index+token.length:-1;
  }else if(navStart>=0){
   result+=html.slice(cursor,navStart)+update(html.slice(navStart,match.index));
   cursor=match.index;
   navStart=-1;
  }
 }
 return result+html.slice(cursor);
}

export const primaryAnchors=links=>[...links.matchAll(anchors)].filter(match=>match[1]!==undefined);

export function removeTopLevelLearnAi(html){
 return updatePrimaryLinks(html,links=>links.replace(anchors,(token,attrs)=>
  attrs!==undefined&&hasClass(attrs,'learn-ai-nav-link')?'':token));
}
