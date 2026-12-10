import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {JSDOM} from 'jsdom';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const modelSource = read('assets/js/clue-grid-model.js');
const controller = read('assets/js/clue-grid.js');
const html = read('games/clue-grid/index.html');
const storageKey = 'brainilab.clue-grid.v1';
const windowFixture = {};
runInNewContext(modelSource, {window: windowFixture});
const model = windowFixture.BrainiClueGrid;
const epoch = Date.parse('2026-12-10T00:00:00Z');
const firstDay = model.dayAt(epoch);
assert.equal(model.dayAt(epoch - 1), firstDay - 1);
assert.equal(model.dayAt(epoch + model.dayLength - 1), firstDay);
assert.equal(model.dayAt(epoch + model.dayLength), firstDay + 1);

function qualifies(grid, index, rule) {
  const x = index % 3, y = Math.floor(index / 3);
  if (rule.type === 'shape') return grid.tiles[index] === rule.value;
  if (rule.type === 'row') return y === rule.value;
  if (rule.type === 'column') return x === rule.value;
  const count = grid.tiles.filter((tile, cell) => tile === rule.value &&
    Math.abs(x - cell % 3) + Math.abs(y - Math.floor(cell / 3)) === 1).length;
  return rule.type === 'touches' ? count >= 1 : count === 2;
}

let previous = '';
for (let day = firstDay; day < firstDay + 4096; day++) {
  const grids = model.forDay(day);
  assert.equal(grids.length, 3);
  const signature = JSON.stringify(grids);
  assert.notEqual(signature, previous, 'Consecutive days must differ');
  assert.equal(signature, JSON.stringify(model.forDay(day)), 'Same UTC day has the same grids');
  previous = signature;
  for (const [round, grid] of grids.entries()) {
    assert.equal(grid.tiles.length, 9);
    assert(grid.tiles.every(shape => Number.isInteger(shape) && shape >= 0 && shape <= 3));
    assert.equal(grid.rules.length, 2);
    assert.equal(grid.rules[0].type, 'shape');
    assert(round === 0 ? ['row', 'column'].includes(grid.rules[1].type) :
      grid.rules[1].type === (round === 1 ? 'touches' : 'touches-two'));
    const indexes = Array.from({length: 9}, (_, index) => index);
    for (const rule of grid.rules) {
      assert(indexes.filter(index => qualifies(grid, index, rule)).length >= 2, 'Each clue contributes information');
      for (const index of indexes) assert.equal(model.matches(grid.tiles, index, rule), qualifies(grid, index, rule));
    }
    const solutions = indexes.filter(index => grid.rules.every(rule => qualifies(grid, index, rule)));
    assert.deepEqual(solutions, [grid.solution], 'Exactly one tile meets both clues');
  }
}

function game(initial, storageDenied = false) {
  const dom = new JSDOM(html, {url: 'https://brainilabgames.com/games/clue-grid/', runScripts: 'outside-only'});
  const {window} = dom;
  let now = epoch + 1234;
  window.Date.now = () => now;
  const storage = window.localStorage;
  storage.setItem('brainilab.mock.v1', '{"savedPlayer":"unchanged"}');
  if (initial !== undefined) storage.setItem(storageKey, initial);
  if (storageDenied) Object.defineProperty(window, 'localStorage', {get() { throw Error('Storage disabled'); }});
  window.fetch = () => { throw Error('The game should not request puzzle data or write scoreboard results'); };
  window.eval(modelSource);
  window.eval(controller);
  const doc = window.document;
  return {
    window, doc, storage, root: doc.querySelector('[data-clue-grid]'),
    tiles: [...doc.querySelectorAll('.cg-tile')], feedback: doc.querySelector('[data-grid-feedback]'),
    next: doc.querySelector('[data-grid-next]'), title: doc.querySelector('[data-grid-round]'),
    completed: doc.querySelector('[data-grid-completed]'),
    rollover() {
      now = epoch + model.dayLength + 1;
      window.dispatchEvent(new window.Event('pageshow'));
    }
  };
}

const grids = model.forDay(firstDay);
const first = grids[0].solution, wrong = (first + 1) % 9;
const ui = game('{invalid');
try {
  assert(!ui.root.hidden);
  assert.equal(ui.tiles.length, 9);
  assert.equal(ui.title.textContent, 'Grid 1 of 3');
  ui.tiles[wrong].click();
  assert.equal(ui.tiles[wrong].dataset.result, 'miss');
  assert.match(ui.feedback.textContent, /misses .* Try another tile/);
  const written = ui.storage.getItem(storageKey);
  ui.tiles[wrong].click();
  assert.equal(ui.storage.getItem(storageKey), written, 'Repeating a disabled tile has no effect');
  ui.tiles[first].click();
  assert.equal(ui.tiles[first].dataset.result, 'correct');
  assert.equal(ui.doc.activeElement, ui.next);
  assert(!ui.next.hidden);
  ui.next.click();
  assert.equal(ui.title.textContent, 'Grid 2 of 3');
  assert.equal(ui.doc.activeElement, ui.title);

  const resumed = game(ui.storage.getItem(storageKey));
  try {
    assert.equal(resumed.title.textContent, 'Grid 2 of 3');
    const saved = JSON.parse(resumed.storage.getItem(storageKey));
    const incoming = JSON.stringify({day: firstDay, masks: [0, 1 << grids[1].solution, 0]});
    resumed.storage.setItem(storageKey, incoming);
    resumed.window.dispatchEvent(new resumed.window.StorageEvent('storage', {key: storageKey, newValue: incoming}));
    assert.equal(resumed.tiles[grids[1].solution].dataset.result, 'correct');
    assert.equal(JSON.parse(resumed.storage.getItem(storageKey)).masks[0], saved.masks[0]);
    resumed.next.click();
    assert.equal(resumed.title.textContent, 'Grid 3 of 3');
    resumed.tiles[grids[2].solution].click();
    resumed.next.click();
    assert(!resumed.completed.hidden);
    assert.match(resumed.feedback.textContent, /All three grids solved/);
    const finished = game(resumed.storage.getItem(storageKey));
    try { assert(!finished.completed.hidden); }
    finally { finished.window.close(); }
    resumed.rollover();
    assert(resumed.completed.hidden);
    assert.equal(resumed.title.textContent, 'Grid 1 of 3');
    assert.equal(resumed.doc.querySelector('time[data-grid-date]').dateTime, '2026-12-11');
    assert(resumed.tiles.every(tile => tile.dataset.result === ''));
    assert.equal(resumed.storage.getItem('brainilab.mock.v1'), '{"savedPlayer":"unchanged"}');
  } finally { resumed.window.close(); }
} finally { ui.window.close(); }

const blocked = game(undefined, true);
try {
  blocked.tiles[first].click();
  assert.equal(blocked.tiles[first].dataset.result, 'correct');
  blocked.next.click();
  assert.equal(blocked.title.textContent, 'Grid 2 of 3');
} finally { blocked.window.close(); }

console.log('PASS Clue Grid: 4,096 deterministic UTC days, 12,288 unique solutions, non-redundant clues, feedback, resume, tab sync, completion, midnight rollover and blocked storage.');
