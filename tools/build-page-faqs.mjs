// Hub pages with a visible questions section get a matching FAQPage node in
// their JSON-LD, built from the same <details> text so both always say the same.
// Game pages use tools/build-game-faqs.mjs instead. Left out on purpose: the
// Daily page, whose script replaces the static guide questions on load. The home
// page joined on 18 Dec 2026: its JSON-LD line is apart from the lines that open
// pull requests change.
// Run: node tools/build-page-faqs.mjs   (or --check to only report drift)
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import sanitizeHtml from 'sanitize-html';
const BASE='https://brainilabgames.com';
export const PAGE_FAQS=[
 {file:'geography/index.html',path:'/geography/',section:/<section class="wrap geo-faq"[\s\S]*?<\/section>/},
 {file:'index.html',path:'/',section:/<section class="section home-faq"[\s\S]*?<\/section>/},
];
const decode=s=>s.replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
// Plain text with sanitize-html (no tags kept), as lib/news-publisher.js does.
export const text=html=>decode(sanitizeHtml(html,{allowedTags:[],allowedAttributes:{}})).replace(/\s+/g,' ').trim();
// A paragraph that holds only a link is navigation, not part of the answer.
const linkOnly=p=>/^\s*<a\b[^>]*>[\s\S]*?<\/a>\s*$/.test(p);
export function visibleQuestions(section){
 return [...section.matchAll(/<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map(([,question,body])=>{
  const paragraphs=[...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(m=>m[1]).filter(p=>!linkOnly(p));
  return [text(question),paragraphs.map(text).join(' ')];
 });
}
export function pageQuestions(html,page){
 const section=html.match(page.section)?.[0];
 if(!section)throw new Error(page.file+': questions section not found');
 const items=visibleQuestions(section);
 if(items.length<2||items.some(([q,a])=>!q||!a))throw new Error(page.file+': incomplete questions');
 return items;
}
export function withFaqSchema(html,page,items){
 let found=0;
 const out=html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/,(_,open,body,close)=>{
  found++;
  const data=JSON.parse(body),url=BASE+page.path,id=url+'#faq';
  const node={'@type':'FAQPage','@id':id,url,mainEntity:items.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))};
  const graph=data['@graph']?data:{'@context':data['@context']||'https://schema.org','@graph':[(({'@context':_c,...rest})=>rest)(data)]};
  graph['@graph']=graph['@graph'].filter(n=>n['@id']!==id).concat(node);
  return open+JSON.stringify(graph).replace(/</g,'\\u003c')+close;
 });
 if(found!==1)throw new Error(page.file+': JSON-LD block not found');
 return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const check=process.argv.includes('--check');let drift=0;
 for(const page of PAGE_FAQS){
  const html=await readFile(page.file,'utf8'),items=pageQuestions(html,page),next=withFaqSchema(html,page,items);
  if(next===html){console.log(page.file+': up to date ('+items.length+' questions)');continue;}
  drift++;
  if(check)console.log(page.file+': FAQPage differs from the visible questions');
  else{await writeFile(page.file,next);console.log(page.file+': '+items.length+' questions');}
 }
 if(check&&drift)process.exitCode=1;
}
