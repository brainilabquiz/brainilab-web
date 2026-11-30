import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(process.env.JSDOM_MODULE).href);
const {prepareArticle,articleBody}=await import(pathToFileURL(process.cwd()+'/lib/learn-content.js').href);
const {readyPaths}=await import(pathToFileURL(process.cwd()+'/lib/learning-model.js').href);
const load=f=>JSON.parse(readFileSync(f,'utf8'));

// Academy lessons show their place in the course at the top (Nov 2026). Before, "Course · Lesson X of Y" was only at the
// bottom, inside the closed "Course progress & lessons" fold.
const articles=readdirSync('content/articles').filter(f=>f.endsWith('.json')).map(f=>load('content/articles/'+f)).filter(a=>a.status==='published').map(prepareArticle);
const paths=readdirSync('content/paths').filter(f=>f.endsWith('.json')).map(f=>load('content/paths/'+f)).filter(p=>p.status==='published');
const ready=readyPaths(paths,articles);
let lessons=0,plain=0;
for(const a of articles){
  const d=new JSDOM(articleBody(a,articles,paths)).window.document;
  const header=d.querySelector('header.article-header'),chips=[...header.querySelectorAll('.lesson-course-chips>a.lesson-course-chip')];
  const memberships=ready.filter(p=>p.lessons.some(l=>l.slug===a.slug)).slice(0,2);
  assert.equal(chips.length,memberships.length,a.slug+': one indicator per course (at most two)');
  if(!memberships.length){assert.equal(header.querySelector('.lesson-course-chips'),null,a.slug+': plain articles have none');plain++;continue;}
  assert.equal(header.firstElementChild.className,'lesson-course-chips','it opens the header, above the topic line');
  const routes=[...d.querySelectorAll('nav.lesson-route>p')].map(p=>p.textContent);
  for(const [i,p] of memberships.entries()){
    const chip=chips[i],n=p.lessons.findIndex(l=>l.slug===a.slug)+1;
    assert.equal(chip.getAttribute('href'),`/learn/paths/${p.slug}/`,'links to the course');
    assert.equal(chip.querySelector('.lesson-chip-kind').textContent,`Academy · Lesson ${n} of ${p.lessons.length}`);
    assert.equal(chip.querySelector('strong').textContent,p.title);
    assert.equal(chip.textContent.replace(/\s+/g,' ').trim(),`Academy · Lesson ${n} of ${p.lessons.length} ${p.title}`,'the visible text is the link name');
    assert.ok(routes.some(t=>t===`${p.title} · Lesson ${n} of ${p.lessons.length}`),a.slug+': same numbers as the course fold at the bottom');
    lessons++;
  }
}
assert.ok(lessons>=20&&plain>=50,`checked ${lessons} lesson indicators and ${plain} plain articles`);

// Escaping: a course title is text.
{
  const course=ready[0],slug=course.lessons[0].slug;
  const html=articleBody(articles.find(a=>a.slug===slug),articles,paths.map(p=>p.slug===course.slug?{...p,title:'<img src=x onerror=alert(1)>'}:p));
  const d=new JSDOM(html).window.document;
  assert.equal(d.querySelector('.lesson-course-chip img'),null);
  assert.equal(d.querySelector('.lesson-course-chip strong').textContent,'<img src=x onerror=alert(1)>');
}

// Styles live in the Academy sheet (loaded by every lesson), on the navy band, with a 44 px target and a visible focus.
const css=readFileSync('assets/css/learning-paths.css','utf8');
assert.match(css,/body\.braini-visual \.article-header \.lesson-course-chip\{display:inline-flex;[^}]*min-height:44px;[^}]*color:#fff;/);
assert.match(css,/\.lesson-course-chip:focus-visible\{outline:3px solid var\(--yellow,#ffd813\)/);
assert.match(css,/@media\(forced-colors:active\)\{body\.braini-visual \.article-header \.lesson-course-chip\{border-color:LinkText\}\}/);
assert.ok(!css.includes('\n')||css.split('\n').every(line=>line===''||line.endsWith('\r')),'the sheet keeps its CRLF line endings');
console.log(`Lesson indicator checks passed (${lessons} lessons, ${plain} plain articles)`);
