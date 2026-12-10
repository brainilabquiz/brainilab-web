import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {JSDOM} from 'jsdom';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const modelSource = read('assets/js/clue-grid-model.js');
const controller = read('assets/js/clue-grid.js');
const html = read('games/clue-grid/index.html');
const storageKey = 'brainilab.clue-grid.v2';
const oldKey = 'brainilab.clue-grid.v1';
const windowFixture = {};
runInNewContext(modelSource, {window: windowFixture});
const model = windowFixture.BrainiClueGrid;
const epoch = Date.parse('2026-12-10T00:00:00Z');
const firstDay = model.dayAt(epoch);
assert.equal(model.dayAt(epoch - 1), firstDay - 1);
assert.equal(model.dayAt(epoch + model.dayLength - 1), firstDay);
assert.equal(model.dayAt(epoch + model.dayLength), firstDay + 1);

function qualifies(grid, index, rule) {
  const x = index % 4, y = Math.floor(index / 4);
  if (rule.type === 'shape') return grid.tiles[index] === rule.value;
  if (rule.type === 'not-shape') return grid.tiles[index] !== rule.value;
  if (rule.type === 'half') return [y < 2, y >= 2, x < 2, x >= 2][rule.value];
  const offsets = rule.type === 'edge' ? [[0, 1], [1, 0], [0, -1], [-1, 0]] :
    [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const count = offsets.filter(([dx, dy]) => {
    const column = x + dx, row = y + dy;
    return column >= 0 && column < 4 && row >= 0 && row < 4 && grid.tiles[row * 4 + column] === rule.value;
  }).length;
  return count === rule.count;
}

assert.equal(model.size, 4);
let previous = '';
for (let day = firstDay; day < firstDay + 4096; day++) {
  const grids = model.forDay(day);
  assert.equal(grids.length, 3);
  const signature = JSON.stringify(grids);
  assert.notEqual(signature, previous, 'Consecutive days must differ');
  assert.equal(signature, JSON.stringify(model.forDay(day)), 'Same UTC day has the same grids');
  previous = signature;
  for (const [round, grid] of grids.entries()) {
    assert.equal(grid.tiles.length, 16);
    assert(grid.tiles.every(shape => Number.isInteger(shape) && shape >= 0 && shape <= 3));
    assert.equal(grid.rules.length, 3);
    assert.equal(grid.rules[0].type, round === 2 ? 'not-shape' : 'shape');
    assert.equal(grid.rules[1].type, 'edge');
    assert.equal(grid.rules[2].type, round === 0 ? 'half' : 'corner');
    if (round === 2) assert(grid.rules.some(rule => rule.count === 2));
    const indexes = Array.from({length: 16}, (_, index) => index);
    for (const [position, rule] of grid.rules.entries()) {
      const reduced = grid.rules.filter((_, index) => index !== position);
      assert(indexes.filter(index => reduced.every(clue => qualifies(grid, index, clue))).length >= 2,
        'Removing any one clue must leave multiple candidates');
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
  storage.setItem(oldKey, JSON.stringify({day: firstDay, masks: [511, 511, 511]}));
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
const first = grids[0].solution, wrong = first === 15 ? 14 : 15;
const ui = game('{invalid');
try {
  assert(!ui.root.hidden);
  assert.equal(ui.tiles.length, 16);
  assert.equal(ui.title.textContent, 'Grid 1 of 3');
  assert(ui.tiles.every(tile => tile.dataset.result === ''), 'The former grid’s progress has its own format');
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
    assert.equal(saved.masks[0] & (1 << 15), 1 << 15, 'The sixteenth tile survives a reload');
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
    assert.deepEqual(JSON.parse(resumed.storage.getItem(oldKey)).masks, [511, 511, 511]);
  } finally { resumed.window.close(); }
} finally { ui.window.close(); }

const blocked = game(undefined, true);
try {
  blocked.tiles[first].click();
  assert.equal(blocked.tiles[first].dataset.result, 'correct');
  blocked.next.click();
  assert.equal(blocked.title.textContent, 'Grid 2 of 3');
} finally { blocked.window.close(); }

console.log('PASS Clue Grid: 4,096 UTC days, 12,288 4×4 puzzles with one solution and three necessary clues, feedback, both save formats, tab sync, completion, midnight rollover and blocked storage.');
