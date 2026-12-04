import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const {JSDOM} = process.env.JSDOM_MODULE
  ? await import(pathToFileURL(process.env.JSDOM_MODULE).href)
  : await import('jsdom');
const script = readFileSync(new URL('../assets/js/academy-lesson-reader.js', import.meta.url), 'utf8');
const html = `<main id="main" data-course-reader>
  <details data-reader-outline id="course-contents" open><summary id="course-contents-title">Outline</summary>
    <a id="overview-link" href="#course-overview">Course path</a>
    <details data-reader-level><summary>Beginner</summary><a id="first-link" href="#lesson-1">First lesson</a></details>
    <details data-reader-level><summary>Expert</summary><a id="second-link" href="#lesson-2">Second lesson</a></details>
    <a id="work-link" href="#expert-workshops">Workshops</a><a href="#sources">Sources</a>
  </details>
  <section id="course-overview" data-reader-view data-reader-kind="overview" data-reader-default>
    <h2 data-reader-heading>Course path</h2><a id="start" href="#lesson-1">Start</a>
  </section>
  <section id="beginner" data-reader-stage class="stage">
    <article id="lesson-1" data-reader-view data-reader-kind="lesson"><h3 id="heading-1" data-reader-heading>First lesson</h3>
      <a id="next" href="#lesson-2">Next lesson</a><a id="outline-link" href="#course-contents-title">Outline</a>
      <a id="deep-link" href="#exercise%20hint">Open exercise hint</a><a id="stage-link" href="#expert">Expert</a>
    </article>
  </section>
  <section id="expert" data-reader-stage class="stage">
    <article id="lesson-2" data-reader-view data-reader-kind="lesson"><h3 id="heading-2" data-reader-heading>Second lesson</h3>
      <details id="hint"><summary>Hint</summary><p id="exercise hint">Hint text</p></details>
      <a id="return" href="#course-overview" data-reader-return>Back to course path</a><a id="other-link" href="#other">Other section</a>
    </article>
    <section id="expert-workshops" data-reader-view data-reader-kind="resource"><h3 data-reader-heading>Workshops</h3>
      <article id="work-check">Workshop details</article>
    </section>
  </section>
  <section id="sources" data-reader-view data-reader-kind="resource"><h2 data-reader-heading>Sources</h2></section>
  <div id="other">Extra content outside reader views</div>
</main>`;

const wait = () => new Promise(resolve => setTimeout(resolve, 65));

async function fixture({hash = '', desktop = false} = {}) {
  const dom = new JSDOM(html, {url: `https://brainilabgames.com/learn/digital-skills/example/${hash}`, runScripts: 'outside-only', pretendToBeVisual: true});
  const {window} = dom;
  const {document} = window;
  const scrolls = [];
  window.HTMLElement.prototype.scrollIntoView = function () { scrolls.push(this.id); };
  window.matchMedia = query => {
    assert.equal(query, '(min-width: 64rem)');
    return {matches: desktop};
  };
  window.fetch = () => assert.fail('Reader must not make network requests');
  window.Storage.prototype.setItem = () => assert.fail('Reader must not write browser storage');
  assert.equal(document.querySelectorAll('[data-reader-view][hidden]').length, 0, 'all content remains available in source without enhancement');
  window.eval(script);
  await wait();
  return {window, document, scrolls};
}

const panelIds = document => [...document.querySelectorAll('[data-reader-view]:not([hidden])')].map(view => view.id);
const byId = (document, id) => document.getElementById(id);

const mobile = await fixture();
const {window, document, scrolls} = mobile;
const outline = byId(document, 'course-contents');
assert.deepEqual(panelIds(document), ['course-overview']);
assert.equal(outline.open, false);
assert.equal(document.activeElement, document.body);
assert.equal(document.querySelector('main').dataset.readerActive, 'overview');
assert.equal(byId(document, 'overview-link').getAttribute('aria-current'), 'location');

byId(document, 'start').click();
await wait();
assert.equal(window.location.hash, '#lesson-1');
assert.deepEqual(panelIds(document), ['lesson-1']);
assert.equal(document.activeElement.id, 'heading-1');
assert.equal(scrolls.at(-1), 'lesson-1');
assert.equal(byId(document, 'overview-link').hasAttribute('aria-current'), false);

byId(document, 'deep-link').click();
await wait();
assert.deepEqual(panelIds(document), ['lesson-2']);
assert.equal(byId(document, 'hint').open, true);
assert.equal(document.activeElement.id, 'exercise hint');
assert.equal(scrolls.at(-1), 'exercise hint');
assert.equal(byId(document, 'beginner').hidden, true);
assert.equal(byId(document, 'expert').hidden, false);
assert.equal(byId(document, 'second-link').closest('details').open, true);
assert.equal(byId(document, 'second-link').getAttribute('aria-current'), 'location');

window.history.back();
await wait();
assert.deepEqual(panelIds(document), ['lesson-1']);
assert.equal(document.activeElement.id, 'heading-1');

byId(document, 'outline-link').click();
await wait();
assert.equal(outline.open, true);
assert.deepEqual(panelIds(document), ['lesson-1']);
assert.equal(document.activeElement.id, 'course-contents-title');
byId(document, 'first-link').click();
await wait();
assert.equal(outline.open, false, 'selecting an outline entry collapses it on the phone');
assert.equal(document.activeElement.id, 'heading-1');

byId(document, 'stage-link').click();
await wait();
assert.equal(window.location.hash, '#expert');
assert.equal(scrolls.at(-1), 'lesson-2');
assert.equal(document.activeElement.id, 'heading-2');
byId(document, 'other-link').click();
await wait();
assert.equal(window.location.hash, '#other');
assert.deepEqual(panelIds(document), ['lesson-2']);
byId(document, 'return').click();
await wait();
assert.deepEqual(panelIds(document), ['course-overview']);
assert.equal(document.activeElement.textContent, 'Course path');
window.close();

const direct = await fixture({hash: '#work-check', desktop: true});
assert.deepEqual(panelIds(direct.document), ['expert-workshops']);
assert.equal(direct.document.querySelector('main').dataset.readerActive, 'resource');
assert.equal(direct.scrolls.at(-1), 'work-check');
assert.equal(direct.document.activeElement, direct.document.body, 'direct link scrolls but does not steal focus');
assert.equal(byId(direct.document, 'course-contents').open, true);
assert.equal(byId(direct.document, 'work-link').getAttribute('aria-current'), 'location');
direct.window.close();

const unknown = await fixture({hash: '#%broken'});
assert.deepEqual(panelIds(unknown.document), ['course-overview']);
assert.deepEqual(unknown.scrolls, []);
unknown.window.close();

console.log('PASS Academy lesson reader: native history, default overview, deep links, outline, mobile focus, resources and resilient fragments.');
