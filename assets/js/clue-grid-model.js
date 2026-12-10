window.BrainiClueGrid = (() => {
  const dayLength = 86_400_000;
  const shapes = Object.freeze(['circle', 'triangle', 'diamond', 'square']);
  const neighbours = [
    [1, 3], [0, 2, 4], [1, 5],
    [0, 4, 6], [1, 3, 5, 7], [2, 4, 8],
    [3, 7], [4, 6, 8], [5, 7],
  ];
  const fallback = [0, 1, 1, 2, 0, 3, 2, 3, 1];
  const positions = ['top', 'middle', 'bottom'];
  const columns = ['left', 'middle', 'right'];

  function randomFor(day) {
    let seed = Math.imul(day, 0x9e3779b1);
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  const pick = (items, random) => items[Math.floor(random() * items.length)];
  const lineOf = (index, type) => type === 'row' ? Math.floor(index / 3) : index % 3;
  const randomShape = random => Math.floor(random() * shapes.length);
  const randomTiles = random => Array.from({length: 9}, () => randomShape(random));

  function matches(tiles, index, rule) {
    if (rule.type === 'shape') return tiles[index] === rule.value;
    if (rule.type === 'row' || rule.type === 'column') return lineOf(index, rule.type) === rule.value;
    const count = neighbours[index].filter(neighbour => tiles[neighbour] === rule.value).length;
    return rule.type === 'touches' ? count > 0 : count === 2;
  }

  function clueText(rule) {
    if (rule.type === 'shape') return 'It is a ' + shapes[rule.value] + '.';
    if (rule.type === 'row') return 'It is in the ' + positions[rule.value] + ' row.';
    if (rule.type === 'column') return 'It is in the ' + columns[rule.value] + ' column.';
    if (rule.type === 'touches') return 'It touches at least one ' + shapes[rule.value] + '.';
    return 'It touches exactly two ' + shapes[rule.value] + 's.';
  }

  function firstGrid(day, random) {
    const solution = ((day % 9) + 9) % 9;
    const tiles = randomTiles(random);
    const value = tiles[solution];
    const type = random() < 0.5 ? 'row' : 'column';
    const line = lineOf(solution, type);
    const elsewhere = [];
    for (let index = 0; index < tiles.length; index++) {
      if (lineOf(index, type) !== line) {
        elsewhere.push(index);
      } else if (index !== solution && tiles[index] === value) {
        tiles[index] = (value + 1 + Math.floor(random() * 3)) % shapes.length;
      }
    }
    // Both clues are needed. The target shape also appears outside its line.
    tiles[pick(elsewhere, random)] = value;
    return {tiles, rules: [{type: 'shape', value}, {type, value: line}], solution};
  }

  function candidates(tiles, type) {
    const results = [];
    for (const [value] of shapes.entries()) {
      const first = {type: 'shape', value};
      const shapeTiles = tiles.flatMap((shape, index) => shape === value ? [index] : []);
      if (shapeTiles.length < 2) continue;
      for (const [touching] of shapes.entries()) {
        const second = {type, value: touching};
        const matching = tiles.flatMap((_, index) => matches(tiles, index, second) ? [index] : []);
        if (matching.length < 2) continue;
        const intersection = shapeTiles.filter(index => matching.includes(index));
        if (intersection.length === 1) results.push({tiles, rules: [first, second], solution: intersection[0]});
      }
    }
    return results;
  }

  function neighbourGrid(type, random) {
    for (let attempt = 0; attempt < 36; attempt++) {
      const options = candidates(randomTiles(random), type);
      if (options.length) return pick(options, random);
    }
    // This layout gives a valid pair for either rule. Rotating the shape names preserves its solutions.
    const offset = randomShape(random);
    const tiles = fallback.map(shape => (shape + offset) % shapes.length);
    return pick(candidates(tiles, type), random);
  }

  function forDay(day) {
    const random = randomFor(day);
    return [firstGrid(day, random), neighbourGrid('touches', random), neighbourGrid('touches-two', random)];
  }

  return {dayLength, shapes, dayAt: ms => Math.floor(ms / dayLength), forDay, matches, clueText};
})();
