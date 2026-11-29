// After the editorial pages and the browser bundle are built: node tools/test-article-share.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate as settle} from 'node:timers/promises';
import {JSDOM} from 'jsdom';
import {serveLearn} from '../lib/learn-worker.js';

const production = 'https://brainilabgames.com';
const preview = 'https://preview.example';
const source = readFileSync('assets/js/learning-paths.bundle.js', 'utf8');
const template = readFileSync('learn/index.html', 'utf8');
const documentFor = slug => JSON.parse(readFileSync('content/articles/' + slug + '.json', 'utf8'));
const staticArticle = documentFor('why-the-moon-changes-shape');
const cmsArticle = documentFor('why-basketball-hoops-10-feet-high');
const suffix = '?utm_source=friend&utm_campaign=weekly#sources';
const pathFor = article => '/learn/' + article.slug + '/';

// Simulate the public CMS and Worker cache; no remote service or account is needed.
const rows = {learn_publications: [cmsArticle], learn_paths: [], learn_authors: []};
const response = await serveLearn(
  new Request(preview + pathFor(cmsArticle) + suffix),
  {ASSETS: {async fetch(request) {
    assert.equal(new URL(request.url).pathname, '/learn/index.html');
    return new Response(template);
  }}},
  {waitUntil() {}},
  {async match() {}, async put() {}},
  async url => {
    const table = new URL(url).pathname.split('/').pop();
    return Response.json(rows[table].map(document => ({document})));
  }
);
assert.equal(response.status, 200, 'The CMS route must render the published reading');
const pages = [
  {article: cmsArticle, html: await response.text(), origin: preview},
  {article: staticArticle, html: readFileSync('learn/' + staticArticle.slug + '/index.html', 'utf8'), origin: production}
];

async function checkShare({article, html, origin}, mode) {
  const path = pathFor(article);
  const pageURL = origin + path + suffix;
  const canonical = production + path;
  const dom = new JSDOM(html, {url: pageURL, runScripts: 'outside-only'});
  const w = dom.window, d = w.document;
  try {
    assert.equal(d.querySelector('link[rel=canonical]').href, canonical);
    assert.equal(d.querySelectorAll('script[src^="/assets/js/learning-paths.bundle.js"]').length, 1);
    assert.equal(d.querySelectorAll('[data-article-share]').length, 1);
    const control = d.querySelector('footer.article-end [data-article-share]');
    assert.ok(control?.hidden, 'The share button must stay hidden without JavaScript');
    const button = control.querySelector('button[type=button]');
    const input = control.querySelector('input[readonly]');
    const status = control.querySelector('[role=status]');
    assert.ok(button?.textContent.trim() || button?.getAttribute('aria-label'));
    assert.ok(input?.labels[0]?.textContent.trim(), 'The manual URL needs a visible label');
    assert.ok(status);
    const nativeCalls = [], copies = [];
    if (['native', 'cancel', 'native-error'].includes(mode)) {
      Object.defineProperty(w.navigator, 'share', {value: async payload => {
        nativeCalls.push(payload);
        if (mode === 'cancel') throw new w.DOMException('Cancelled', 'AbortError');
        if (mode === 'native-error') throw new w.DOMException('Unavailable', 'NotAllowedError');
      }});
    }
    if (mode !== 'no-clipboard') {
      Object.defineProperty(w.navigator, 'clipboard', {value: {async writeText(url) {
        copies.push(url);
        if (mode === 'clipboard-denied') throw new w.DOMException('Denied', 'NotAllowedError');
      }}});
    }
    w.eval(source);
    await settle();
    assert.equal(control.hidden, false);
    assert.ok(input.closest('[hidden]'));
    assert.equal(nativeCalls.length + copies.length, 0, 'Sharing requires an explicit user action');
    button.click();
    await settle();
    if (['native', 'cancel', 'native-error'].includes(mode)) {
      assert.equal(nativeCalls.length, 1);
      assert.equal(nativeCalls[0].title, article.title);
      assert.equal(nativeCalls[0].url, canonical);
    }
    switch (mode) {
      case 'native':
      case 'cancel':
        assert.deepEqual(copies, [], 'Native sharing or cancellation must never copy');
        assert.ok(input.closest('[hidden]'));
        if (mode === 'cancel') assert.equal(status.textContent.trim(), '');
        break;
      case 'native-error':
      case 'clipboard':
        assert.deepEqual(copies, [canonical]);
        assert.ok(input.closest('[hidden]'));
        assert.match(status.textContent, /copied/i);
        break;
      case 'clipboard-denied':
      case 'no-clipboard':
        assert.deepEqual(copies, mode === 'clipboard-denied' ? [canonical] : []);
        assert.equal(input.closest('[hidden]'), null);
        assert.equal(input.value, canonical);
        assert.equal(d.activeElement, input);
        assert.equal(input.selectionStart, 0);
        assert.equal(input.selectionEnd, canonical.length);
        break;
    }
    assert.equal(w.location.href, pageURL, 'Sharing keeps the reader on the same section');
    assert.equal(d.querySelector('nav.article-next a.article-back')?.getAttribute('href'), '/learn/');
  } finally {
    w.close();
  }
}

for (const page of pages) {
  for (const mode of ['native', 'cancel', 'native-error', 'clipboard', 'clipboard-denied', 'no-clipboard']) {
    await checkShare(page, mode);
  }
}
for (const file of ['learn/index.html', 'learn/paths/index.html', 'learn/topics/index.html']) {
  const dom = new JSDOM(readFileSync(file, 'utf8'), {url: production + '/' + file, runScripts: 'outside-only'});
  try {
    dom.window.eval(source);
    assert.equal(dom.window.document.querySelector('[data-article-share]'), null, file);
  } finally {
    dom.window.close();
  }
}
console.log('PASS Learn article sharing: static and CMS articles, canonical URLs, native sharing, cancellation, clipboard and accessible manual copy.');
