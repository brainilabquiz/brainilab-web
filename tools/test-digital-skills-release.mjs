import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import worker from '../worker.js';
import {digitalSkillsHub,digitalSkillsGuide,digitalSkillsCourses,digitalSkillsIndex,digitalSkillsLastmod} from '../lib/digital-skills.js';
import {serveLearn} from '../lib/learn-worker.js';
import {compareLearnSchema} from './release-schema.mjs';

const origin='https://brainilabgames.com';
const sitemap=readFileSync('dist/sitemap.xml','utf8');
const pageFiles=new Map([...digitalSkillsIndex,digitalSkillsGuide].map(path=>[path,readFileSync('dist'+path+'index.html','utf8')]));
const profile=new JSDOM(readFileSync('dist/profile/index.html','utf8'));
try{
 const section=profile.window.document.querySelector('[data-profile-section="learn-ai"]');
 assert.equal(section.hidden,true);
 const cards=[...section.querySelectorAll('[data-catalog-course]')];
 assert.deepEqual(cards.map(card=>card.querySelector('h3 a').getAttribute('href')).sort(),[...digitalSkillsCourses].sort());
 for(const card of cards){
  assert.equal(card.querySelector('[data-catalog-continue]').closest('[hidden]')?.className,'course-card-learning');
  assert.equal(card.querySelector('[data-catalog-workshops]').hidden,true);
 }
}finally{profile.window.close();}
const env={
 ASSETS:{fetch:async request=>{
  const path=new URL(request.url).pathname,body=path==='/sitemap.xml'?sitemap:pageFiles.get(path);
  assert.notEqual(body,undefined,'Unexpected asset '+path);
  return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':path==='/sitemap.xml'?'application/xml':'text/html'}});
 }},
 LEARN_PAGES:{idFromName(){throw Error('Standalone lessons should not call the editorial catalogue');}},
};
function assertSitemap(xml){
 const dom=new JSDOM(xml,{contentType:'application/xml'});
 try{
  const entries=[...dom.window.document.querySelectorAll('url')].flatMap(entry=>{
   const loc=entry.querySelector('loc')?.textContent;
   return loc?.startsWith(origin+digitalSkillsHub)?[[loc,entry.querySelector('lastmod')?.textContent]]:[];
  });
  assert.deepEqual(entries.sort(),digitalSkillsIndex.map(path=>[origin+path,digitalSkillsLastmod(path)]).sort());
 }finally{dom.window.close();}
}
assertSitemap(sitemap);
const sitemapResponse=await serveLearn(new Request(origin+'/sitemap.xml'),env,{waitUntil(){}},{match:async()=>null,put:async()=>{}},async()=>Response.json([]));
assert.equal(sitemapResponse.status,200);
assertSitemap(await sitemapResponse.text());

const previousCaches=globalThis.caches;
globalThis.caches={default:{}};
try{
 const downloads=new Set();
 for(const path of [...digitalSkillsIndex,digitalSkillsGuide]){
  const response=await worker.fetch(new Request(origin+path),env,{});
  assert.equal(response.status,200,path);
  assert.match(response.headers.get('Content-Type'),/^text\/html/);
  assert.ok(response.headers.has('Content-Security-Policy'),path);
  const html=await response.text();
  const dom=new JSDOM(html);
  try{
   const doc=dom.window.document;
   if(path===digitalSkillsGuide){
    assert.match(response.headers.get('X-Robots-Tag'),/\bnoindex\b/);
    assert.match(doc.querySelector('meta[name="robots" i]')?.content||'',/\bnoindex\b/);
   }else{
    assert.ok(!response.headers.has('X-Robots-Tag'),path);
    const schema=compareLearnSchema(html,path);
    assert.equal(schema.ok,true,path+' '+JSON.stringify(schema.problems));
    const updated=doc.querySelector('time[data-course-modified]');
    if(updated) assert.equal(updated.getAttribute('datetime'),digitalSkillsLastmod(path),path);
    const canonical=doc.querySelector('link[rel="canonical"]').href;
    const faulty=compareLearnSchema(html.replace(canonical,origin+'/learn/unrelated/'),path);
    assert.equal(faulty.problems.some(p=>p.field==='canonical'&&p.state==='different'),true,path);
   }
   for(const link of doc.querySelectorAll('a[href^="/assets/academy-digital-skills/"]'))downloads.add(link.getAttribute('href'));
  }finally{dom.window.close();}
  const head=await worker.fetch(new Request(origin+path,{method:'HEAD'}),env,{});
  assert.equal(head.status,200,path);
  assert.equal(await head.text(),'',path);
  const redirect=await worker.fetch(new Request(origin+path.slice(0,-1)+'?source=academy'),env,{});
  assert.equal(redirect.status,308,path);
  assert.equal(redirect.headers.get('Location'),origin+path+'?source=academy');
 }
 assert.ok(downloads.size>0,'Expected at least one linked practice download');
 for(const link of downloads)assert.ok(statSync('dist'+new URL(link,origin).pathname).isFile(),link);
 const post=await worker.fetch(new Request(origin+digitalSkillsHub,{method:'POST'}),env,{});
 assert.equal(post.status,405);
}finally{
 if(previousCaches===undefined)delete globalThis.caches;
 else globalThis.caches=previousCaches;
}
console.log('PASS digital skills release: built pages and downloads, canonical GET/HEAD and redirects, teacher guide noindex, static/live sitemap membership and visible structured data.');
