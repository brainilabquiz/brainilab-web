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

for (const path of ['/learn', '/learn/', '/learn/feed.xml', '/learn/paths/', ...digitalSkillsIndex, digitalSkillsGuide]) {
 for (const method of ['GET','HEAD']) {
  const response=await worker.fetch(new Request(origin+path,{method}),env,{});
  assert.equal(response.status,410,path);
  assert.match(response.headers.get('X-Robots-Tag'),/noindex/);
  if(method==='HEAD')assert.equal(await response.text(),'');
 }
}
const publicMap=await worker.fetch(new Request(origin+'/sitemap.xml'),env,{});
assert.equal(publicMap.status,200);
const publicXML=await publicMap.text();
assert.ok(publicXML.includes('/games/'));
assert.doesNotMatch(publicXML,/<loc>[^<]*\/learn(?:\/|<)/);
console.log('PASS retired Learn, Academy and Digital Skills public routes and live sitemap.');
