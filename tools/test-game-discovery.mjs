// Run after the production build. Validate what a visitor without scripts can read.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {gamePageDateRecords} from '../lib/game-page-dates.js';

const base = 'https://brainilabgames.com';
const read = path => readFileSync('dist/' + path, 'utf8');
const pages = JSON.parse(readFileSync('content/game-cards.json', 'utf8')).map(c => '/' + c.page);
const catalog = new JSDOM(read('games/index.html'), {url:base + '/games/'}).window.document;
const cards = [...catalog.querySelectorAll('article[data-anytime-game]')];
const links = cards.map(c => c.querySelector('h2 a').getAttribute('href'));
assert.deepEqual([...links].sort(), [...pages].sort());
assert.ok(catalog.querySelector('main a[href="/reasoning/"]'));
for (const [i,card] of cards.entries()) {
  const starts = [...card.querySelectorAll('.difficulty-actions a[href]')];
  assert.ok(starts.length > 0);
  for (const a of starts) assert.equal(a.pathname, links[i]);
  if (starts.length === 3) {
    assert.deepEqual(starts.map(a => a.search), ['easy','medium','hard'].map(level => '?difficulty=' + level + '&set=1'));
  }
}
const sitemap = new JSDOM(read('sitemap.xml'), {contentType:'text/xml'}).window.document;
const listed = [...sitemap.querySelectorAll('url')];
const descriptions = new Set();
const titles = new Set();
const routes = [...pages, '/reasoning/'];
for (const route of routes) {
  const href = base + route;
  const page = new JSDOM(read(route.slice(1) + 'index.html'), {url:href}).window.document;
  assert.equal(page.querySelectorAll('main h1').length, 1, route);
  assert.equal(page.querySelector('link[rel=canonical]').href, href);
  assert.doesNotMatch(page.querySelector('meta[name=robots]')?.content || '', /noindex|none/i);
  const graph = [...page.querySelectorAll('script[type="application/ld+json"]')].flatMap(s => {
    const data = JSON.parse(s.textContent);
    return data['@graph'] || [data];
  });
  const entity = graph.find(n => n['@type'] === 'WebPage' && n.url === href);
  const description = page.querySelector('meta[name=description]').content;
  assert.equal(entity.name, page.title, route);
  assert.equal(entity.description, description, route);
  for (const [attr,prefix] of [['property','og'], ['name','twitter']]) {
    for (const [key,value] of [['title',page.title],['description',description]]) {
      assert.equal(page.querySelector('meta[' + attr + '="' + prefix + ':' + key + '"]').content, value, route);
    }
  }
  descriptions.add(description);
  titles.add(page.title);
  const entries = listed.filter(x => x.querySelector('loc').textContent === href);
  assert.equal(entries.length, 1, route);
  const modified = gamePageDateRecords[route].modifiedAt;
  assert.equal(entries[0].querySelector('lastmod')?.textContent, modified, route);
  assert.equal(entity.dateModified, modified, route);
  assert.equal(page.querySelector('time[data-game-page-date]').dateTime, modified, route);
  assert.ok(page.querySelector('main .play-guide details > summary'), route);
  assert.ok(!page.querySelector('main a[href^="/learn/"]'), route);
  for (const a of page.querySelectorAll('.play-guide a, a[href="#game-example"]')) {
    if (a.origin !== base) continue;
    assert.ok(routes.includes(a.pathname) || a.pathname === '/suggestions/' || a.pathname === '/daily-quiz/', a.href);
    if (a.hash) assert.ok(read(a.pathname.slice(1)+'index.html').includes('id="'+a.hash.slice(1)+'"'), a.href);
  }
  page.defaultView.close();
}
assert.equal(descriptions.size, routes.length);
assert.equal(titles.size, routes.length);
console.log('Verified published HTML for ' + pages.length + ' catalogue games and Reasoning.');
