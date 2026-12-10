(() => {
  const root = document.querySelector('[data-clue-grid]');
  if (!root || !window.BrainiClueGrid) return;

  const model = window.BrainiClueGrid;
  const key = 'brainilab.clue-grid.v2';
  const tileCount = model.size * model.size;
  const date = root.querySelector('[data-grid-date]');
  const roundTitle = root.querySelector('[data-grid-round]');
  const clues = [...root.querySelectorAll('[data-grid-clue]')];
  const feedback = root.querySelector('[data-grid-feedback]');
  const next = root.querySelector('[data-grid-next]');
  const playing = root.querySelector('[data-grid-playing]');
  const completed = root.querySelector('[data-grid-completed]');
  const finishTitle = completed.querySelector('h2');
  const board = root.querySelector('[data-grid-board]');
  const formatter = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
  const glyphs = ['●', '▲', '◆', '■'];
  const controls = Array.from({length: tileCount}, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cg-tile';
    const symbol = document.createElement('span');
    symbol.className = 'cg-symbol';
    symbol.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'cg-tile-name';
    const mark = document.createElement('span');
    mark.className = 'cg-mark';
    mark.setAttribute('aria-hidden', 'true');
    button.append(symbol, name, mark);
    button.addEventListener('click', () => guess(index));
    board.append(button);
    return {button, symbol, name, mark};
  });
  let day;
  let grids;
  let masks;
  let round;
  let midnight;

  function parseProgress(raw) {
    try {
      const saved = JSON.parse(raw);
      if (saved?.day === day && Array.isArray(saved.masks) && saved.masks.length === 3 &&
          saved.masks.every(mask => Number.isInteger(mask) && mask >= 0 && mask < (1 << tileCount))) return saved.masks;
    } catch { /* An interrupted or invalid save does not stop the puzzle. */ }
    return [0, 0, 0];
  }

  function readProgress() {
    try { return parseProgress(localStorage.getItem(key)); }
    catch { return [0, 0, 0]; }
  }

  function save() {
    try { localStorage.setItem(key, JSON.stringify({day, masks})); }
    catch { /* Keep this visit playable when storage is disabled. */ }
  }

  const seen = (index, mask) => (mask & (1 << index)) !== 0;
  const solved = index => seen(grids[index].solution, masks[index]);
  const nextGrid = () => grids.findIndex((_, index) => !solved(index));

  function say(message) {
    if (feedback.textContent !== message) feedback.textContent = message;
  }

  function paint() {
    const finished = round < 0;
    playing.hidden = finished;
    completed.hidden = !finished;
    if (finished) return;

    const grid = grids[round];
    const locked = solved(round);
    roundTitle.textContent = 'Grid ' + (round + 1) + ' of ' + grids.length;
    for (const [index, rule] of grid.rules.entries()) clues[index].textContent = model.clueText(rule);
    controls.forEach(({button, symbol, name, mark}, index) => {
      const shape = grid.tiles[index];
      const tried = seen(index, masks[round]);
      const correct = tried && index === grid.solution;
      button.dataset.shape = model.shapes[shape];
      button.dataset.result = tried ? (correct ? 'correct' : 'miss') : '';
      button.setAttribute('aria-disabled', String(locked || tried));
      button.setAttribute('aria-label', model.shapes[shape] + ', row ' + (Math.floor(index / model.size) + 1) +
        ', column ' + (index % model.size + 1) + (tried ? (correct ? ', correct' : ', already tried') : ''));
      symbol.textContent = glyphs[shape];
      name.textContent = model.shapes[shape];
      mark.textContent = tried ? (correct ? '✓' : '×') : '';
    });
    next.hidden = !locked;
    next.textContent = round === grids.length - 1 ? 'See result' : 'Next grid →';
  }

  function startRound({focus = false} = {}) {
    round = nextGrid();
    paint();
    say(round < 0 ? 'All three grids solved. A new challenge arrives at 00:00 UTC.' : '');
    if (focus) (round < 0 ? finishTitle : roundTitle).focus();
  }

  function scheduleMidnight() {
    clearTimeout(midnight);
    midnight = setTimeout(() => {
      if (!refreshDay()) scheduleMidnight();
    }, Math.max(50, (day + 1) * model.dayLength - Date.now() + 50));
  }

  function refreshDay() {
    const currentDay = model.dayAt(Date.now());
    if (day === currentDay) return false;
    const focus = root.contains(document.activeElement);
    const first = day === undefined;
    day = currentDay;
    grids = model.forDay(day);
    masks = readProgress();
    const dayStart = day * model.dayLength;
    date.dateTime = new Date(dayStart).toISOString().slice(0, 10);
    date.textContent = formatter.format(dayStart);
    startRound({focus});
    if (!first && round >= 0) say('The new daily challenge is ready.');
    scheduleMidnight();
    return true;
  }

  function guess(index) {
    if (refreshDay() || round < 0 || solved(round) || seen(index, masks[round])) return;
    const saved = readProgress();
    masks = masks.map((mask, stage) => mask | saved[stage]);
    if (solved(round)) {
      paint();
      say('This grid is solved.');
      next.focus();
      return;
    }
    masks[round] |= 1 << index;
    save();
    const grid = grids[round];
    paint();
    if (solved(round)) {
      say('Correct. That tile matches all three clues.');
      next.focus();
    } else {
      const misses = grid.rules.flatMap((rule, ruleIndex) => model.matches(grid.tiles, index, rule) ? [] : [ruleIndex + 1]);
      const missed = misses.length === 3 ? 'all three clues' : misses.length === 2 ? 'clues ' + misses.join(' and ')
        : 'clue ' + misses[0];
      say('That tile misses ' + missed + '. Try another tile.');
    }
  }

  next.addEventListener('click', () => {
    if (!refreshDay() && round >= 0 && solved(round)) startRound({focus: true});
  });
  window.addEventListener('storage', event => {
    if (event.key !== key || refreshDay()) return;
    const incoming = parseProgress(event.newValue);
    const stored = readProgress();
    const merged = masks.map((mask, index) => mask | incoming[index] | stored[index]);
    if (merged.some((mask, index) => mask !== masks[index])) {
      const wasSolved = round < 0 || solved(round);
      masks = merged;
      paint();
      if (!wasSolved && solved(round)) say('This grid was solved in another tab.');
    }
    if (merged.some((mask, index) => mask !== stored[index])) save();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay(); });
  window.addEventListener('pageshow', refreshDay);

  refreshDay();
  root.hidden = false;
})();
