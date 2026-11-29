import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate as settle} from 'node:timers/promises';
import {JSDOM} from 'jsdom';

const html = readFileSync('games/number-route/index.html', 'utf8');
const game = readFileSync('assets/js/number-route.js', 'utf8');
async function openGame(query, remote) {
  const w = new JSDOM(html, {
    url: 'https://brainilabgames.com/games/number-route/' + query,
    runScripts: 'outside-only'
  }).window;
  const rounds = Array.from({length:10}, (_, i) => ({
    id: 'route-' + i, numbers: [8, 2, 3, 2], target: 15, solution: ['+', '+', '+']
  }));
  const saved = [];
  w.performance.now = () => 1000;
  w.BrainiData = {};
  w.BrainiNumberRoutePuzzles = {all: () => rounds};
  w.BrainiBackendAuth = {isConfigured: () => false};
  w.BrainiPuzzleResults = {show: () => async result => {saved.push(result); return null;}};
  if (remote) {
    w.BrainiBackendAuth.getClient = () => ({rpc: remote});
    w.BrainiReplay = {run: () => ({source:'supabase', rounds:rounds.map(r => ({...r, cloud:true}))}), client: sb => sb};
  }
  w.eval(game);
  const root = w.document.querySelector('#numberRouteGame');
  await w.BrainiNumberRoute.mount(root);
  const find = key => root.querySelector('[data-' + key + ']');
  if (query === '' && !remote) {
    const previous = [...find('ops').children];
    assert.equal(previous.length, 4);
    await w.BrainiNumberRoute.mount(root);
    assert.equal(find('ops').children.length, 4, 'Remount replaces the previous controls');
    assert.ok(previous.every(button => !button.isConnected));
  }
  find('start').click();
  await settle();
  return {w, find, root, saved, buttons:[...find('ops').querySelectorAll('button')]};
}

for (const query of ['', '?try=1', '?daily=2026-11-29', '?archive=2026-11-28']) {
  const {w, find, saved, buttons} = await openGame(query);
  try {
    const [add, , , divide] = buttons;
    const focus = () => w.document.activeElement;
    assert.deepEqual(buttons.map(b => b.getAttribute('aria-label')), ['Add 2','Subtract 2','Multiply by 2','Divide by 2']);
    assert.equal(focus(), w.document.body, 'No focus transfer from an unfocused click');
    divide.focus();
    divide.click();
    assert.equal(find('current').textContent, '4');
    assert.equal(divide.disabled, true);
    assert.equal(focus(), add, 'Move from an invalid division to an available operation');
    assert.equal(add.getAttribute('aria-label'), 'Add 3');
    divide.click();
    assert.equal(find('current').textContent, '4');
    add.click();
    assert.equal(add.getAttribute('aria-label'), 'Add 2');
    assert.equal(focus(), add);
    add.click();
    await settle();
    assert.equal(find('current').textContent, '8', 'Incorrect attempt resets the route');
    assert.equal(focus(), add);
    assert.equal(add.hasAttribute('aria-disabled'), false);
    add.click();
    find('reset').focus();
    find('reset').click();
    assert.equal(find('current').textContent, '8');
    assert.equal(focus(), find('reset'));
    add.focus();
    add.click(); add.click(); add.click();
    await settle();
    assert.equal(find('ops').hidden, true);
    assert.equal(focus(), find('next'));
    find('next').click();
    assert.equal(find('ops').hidden, false);
    assert.equal(focus(), add);
    assert.equal(find('ops').firstElementChild, add, 'All rounds use the same controls');
    const daily = query.includes('daily=') || query.includes('archive=');
    const total = daily ? 3 : 10;
    for (let round = 2; round <= total; round++) {
      find('skip').focus();
      find('skip').click();
      await settle();
      assert.equal(focus(), find('next'));
      assert.equal(find('next').textContent, round === total ? 'See result' : 'Next route');
      find('next').click();
    }
    await settle();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].score, daily ? 734 : 180);
    assert.equal(saved[0].total, total);
    assert.equal(saved[0].correct, 1);
    assert.equal(saved[0].roundDetails[0].attempts, 2);
    assert.deepEqual(Array.from(saved[0].roundDetails[0].operators), ['+','+','+']);
  } finally { w.close(); }
}

let resolveAnswer, requests = 0;
const {w, find, buttons:[add]} = await openGame('', () => {
  requests++;
  return new Promise(resolve => {resolveAnswer = resolve;});
});
try {
  add.focus();
  add.click(); add.click(); add.click(); add.click();
  assert.equal(requests, 1, 'Pending verification ignores repeat activations');
  assert.equal(add.getAttribute('aria-disabled'), 'true');
  assert.equal(w.document.activeElement, add);
  resolveAnswer({error:new Error('offline')});
  await settle();
  assert.equal(find('current').textContent, '13');
  assert.equal(add.hasAttribute('aria-disabled'), false);
  assert.equal(w.document.activeElement, add);
  add.click();
  const link = w.document.querySelector('header a[href]');
  link.focus();
  resolveAnswer({data:{correct:true}});
  await settle();
  assert.equal(w.document.activeElement, link, 'A late reply preserves focus outside the game');
  assert.equal(find('next').hidden, false);
} finally { w.close(); }

console.log('PASS Number Route operation focus, accessible operands, retry and score in Anytime, practice, Daily and archive.');
