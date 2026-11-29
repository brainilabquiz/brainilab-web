import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {prepareArticle} from '../lib/learn-content.js';
import {enrichAuthors,renderLearningPage} from '../lib/learning-render.js';
import {JSDOM} from 'jsdom';
import {compareLearnSchema} from './release-schema.mjs';
import {observeLearnSchema,compactLearnSchema} from '../editor/page-schema-evidence.js';
import {learnEvidence,learnSchemaPage} from '../editor/growth-learn-schema.js';

const read=p=>JSON.parse(readFileSync(p,'utf8'));
const authors=read('content/authors.json');
const articles=enrichAuthors(readdirSync('content/articles').filter(f=>f.endsWith('.json')).map(f=>prepareArticle(read('content/articles/'+f))),authors);
const paths=readdirSync('content/paths').filter(f=>f.endsWith('.json')).map(f=>read('content/paths/'+f));
const source=readFileSync('learn/index.html','utf8');
const template=source.replace('</head>','<meta property="og:image:width" content="1200"/><meta property="og:image:height" content="630"/><meta property="og:image:type" content="image/png"/><meta name="twitter:image" content="https://example.com/stale.png"/><meta name="twitter:image:alt" content="Stale artwork"/></head>');
const graphOf=html=>JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
const courseOf=html=>graphOf(html).find(n=>[].concat(n['@type']).includes('Course'));
const values=(html,key)=>[...html.matchAll(new RegExp('<meta (?:property|name)="'+key+'" content="([^"]*)"','g'))].map(m=>m[1]);
const base='https://brainilabgames.com';
const original=structuredClone({articles,authors,paths});
const path={...paths[0],coverArticle:paths[0].lessons[1].slug,publishedAt:'2026-09-30 18:56:22.650105+00',updatedAt:'2026-10-01 09:05:03.120000+0230'};

const condition="Read <one> & compare.";
for(const fixture of [
 {prerequisites:condition,description:'Getting started',introduction:'<p>Choose a lesson.</p>',added:true},
 {prerequisites:condition,description:'Getting started',introduction:'<p>Read &lt;one&gt; &amp; <em>compare</em>.</p>',added:false},
 {prerequisites:condition,description:condition,introduction:'<p>Choose a lesson.</p>',added:false},
 {prerequisites:'',description:'Getting started',introduction:'<p>Choose a lesson.</p>',added:false},
]){
 const {added,...fields}=fixture;
 const p={...path,...fields};
 const html=renderLearningPage(template,{paths,articles,authors,path:p});
 const doc=new JSDOM(html);
 const main=doc.window.document.querySelector('main');
 const addedLine=main.querySelector('.course-prerequisites');
 assert.equal(Boolean(addedLine),added);
 assert.equal(main.querySelector('one'),null,'Prerequisites are always escaped as ordinary text');
 if(p.prerequisites){
  assert.equal(main.textContent.split(p.prerequisites).length,2,'The requirement is visible exactly once');
  assert.equal(courseOf(html).coursePrerequisites,p.prerequisites);
 }else assert.equal(courseOf(html).coursePrerequisites,undefined);
 doc.window.close();
}

for(const p of [path,{...path,coverArticle:undefined}]){
 const cover=articles.find(a=>a.slug===(p.coverArticle||p.lessons[0].slug)).cover;
 const html=renderLearningPage(template,{paths,articles,authors,path:p});
 const course=courseOf(html);
 assert.equal(course.name,p.title);
 assert.equal(course.image,base+cover.src);
 assert.ok(html.includes('<h1>'+p.title+'</h1>'));
 assert.ok(html.includes('src="'+cover.src+'" alt="'+cover.alt+'"'));
 assert.deepEqual(values(html,'og:image'),[course.image]);
 assert.deepEqual(values(html,'twitter:image'),[course.image]);
 assert.deepEqual(values(html,'og:image:alt'),[cover.alt]);
 assert.deepEqual(values(html,'twitter:image:alt'),[cover.alt]);
 assert.equal(values(html,'og:image:width').length,0,'Do not retain dimensions from the generic image');
 assert.equal(values(html,'og:image:height').length,0);
 assert.equal(values(html,'og:image:type').length,0);
 assert.equal(course.datePublished,'2026-09-30T18:56:22.650105+00:00');
 assert.equal(course.dateModified,'2026-10-01T09:05:03.120000+02:30');
 const dom=new JSDOM(html),d=dom.window.document;
 const published=d.querySelectorAll('.article-byline [data-article-date="published"]'),modified=d.querySelectorAll('.article-byline [data-article-date="modified"]');
 assert.equal(published.length,1);assert.equal(modified.length,1);
 assert.equal(published[0].dateTime,course.datePublished);assert.equal(modified[0].dateTime,course.dateModified);
 assert.equal(published[0].textContent,'30 Sept 2026');assert.equal(modified[0].textContent,'1 Oct 2026');
 assert.equal(compareLearnSchema(html,'/learn/paths/'+p.slug+'/').ok,true,'Course dates match schema, visible labels and metadata');
 dom.window.close();
 assert.deepEqual(values(html,'article:published_time'),[course.datePublished]);
 assert.deepEqual(values(html,'article:modified_time'),[course.dateModified]);
 assert.equal(course.author.name,authors.find(a=>a.slug===p.authorId).name);
 assert.equal(course.hasPart.length,p.lessons.length);
 assert.equal(course.offers[0].price,0);
 assert.equal(course.provider['@id'],base+'/#organization');
 const again=renderLearningPage(html,{paths,articles,authors,path:p});
 assert.deepEqual(values(again,'og:image'),[course.image],'Repeated rendering must not duplicate previews');
 assert.deepEqual(values(again,'twitter:image'),[course.image]);
 assert.deepEqual(values(again,'article:published_time'),[course.datePublished],'Repeated rendering keeps one real publication time');
 assert.deepEqual(values(again,'article:modified_time'),[course.dateModified]);
}
const boundary={...path,updatedAt:'2026-10-01 00:05:03.120000+0230'},boundaryHTML=renderLearningPage(template,{paths,articles,authors,path:boundary});
const boundaryDOM=new JSDOM(boundaryHTML),boundaryDocument=boundaryDOM.window.document;
assert.equal(boundaryDocument.querySelector('[data-article-date="modified"]').textContent,'30 Sept 2026','Visible dates use the UTC day even near an offset boundary');
assert.equal(boundaryDocument.querySelector('[data-article-date="modified"]').dateTime,'2026-10-01T00:05:03.120000+02:30','Keep source offset and fractional precision');
assert.equal(compareLearnSchema(boundaryHTML,'/learn/paths/'+path.slug+'/').ok,true);
const url=base+'/learn/paths/'+path.slug+'/',checkedAt=new Date().toISOString(),evidence=compactLearnSchema(observeLearnSchema(boundaryDocument,url,graphOf(boundaryHTML)));
assert.equal(evidence.checks.length,10,'Course evidence includes both date checks and ordered lessons');
assert.ok(evidence.checks.every(([,state])=>state==='same'));
const snapshot={learnSchema:{schemaVersion:1,domain:'brainilabgames.com',pages:[{url,checkedAt,sha256:'a'.repeat(64),contentSha256:'b'.repeat(64),...evidence}]}};
assert.ok(learnEvidence(snapshot),'Accept the complete 10-check Course observation');
const exported=learnSchemaPage(snapshot,url).exported;
assert.ok(exported.some(row=>row[1]==='Updated date / visible time'));
assert.ok(exported.some(row=>row[1]==='Ordered lesson names and URLs'));
const duplicate=structuredClone(snapshot);duplicate.learnSchema.pages[0].checks[9]=duplicate.learnSchema.pages[0].checks[0];assert.equal(learnEvidence(duplicate),null,'Duplicate fields remain invalid');
const unknown=structuredClone(snapshot);unknown.learnSchema.pages[0].checks[9]=['invented','same'];assert.equal(learnEvidence(unknown),null,'Unknown fields remain invalid');
boundaryDOM.window.close();
const indexHTML=renderLearningPage(template,{paths:[path,...paths.slice(1)],articles,authors});
const index=graphOf(indexHTML).find(n=>n['@type']==='CollectionPage');
assert.equal(index.hasPart[0].datePublished,'2026-09-30T18:56:22.650105+00:00');
assert.equal(index.hasPart[0].dateModified,'2026-10-01T09:05:03.120000+02:30');
assert.equal(index.hasPart[0].image,courseOf(renderLearningPage(template,{paths,articles,authors,path})).image);
assert.deepEqual(values(indexHTML,'twitter:image'),values(indexHTML,'og:image'),'The course directory retains its existing site preview');
assert.equal(index.hasPart.length,paths.length);
assert.equal(values(indexHTML,'article:published_time').length,0,'Do not invent a publication date for the Academy directory');
assert.equal(values(indexHTML,'article:modified_time').length,0);
assert.deepEqual({articles,authors,paths},original,'Rendering must not rewrite CMS dates, lessons or quiz versions');
console.log('Academy schema: original publication, visible updated date, precise ISO/UTC agreement, 10-check saved evidence, unchanged lessons/source and directory passed');
