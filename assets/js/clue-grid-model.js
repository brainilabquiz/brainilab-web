window.BrainiClueGrid = (() => {
  const dayLength = 86_400_000;
  const size = 4;
  const shapes = Object.freeze(['circle', 'triangle', 'diamond', 'square']);
  const halves = ['top', 'bottom', 'left', 'right'];
  const cells = Array.from({length: size * size}, (_, index) => index);
  const x = index => index % size;
  const y = index => Math.floor(index / size);
  const neighbours = {
    edge: cells.map(index => cells.filter(other =>
      Math.abs(x(index) - x(other)) + Math.abs(y(index) - y(other)) === 1)),
    corner: cells.map(index => cells.filter(other =>
      Math.abs(x(index) - x(other)) === 1 && Math.abs(y(index) - y(other)) === 1))
  };
  const inHalf = [
    index => y(index) < 2,
    index => y(index) >= 2,
    index => x(index) < 2,
    index => x(index) >= 2
  ];
  const fallback = [0, 1, 1, 2, 2, 0, 3, 1, 2, 3, 0, 2, 1, 1, 3, 0];
  const modulo = (value, length) => ((value % length) + length) % length;

  function randomFor(day) {
    let seed = Math.imul(day, 0x9e3779b1);
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function matches(tiles, index, rule) {
    if (rule.type === 'shape') return tiles[index] === rule.value;
    if (rule.type === 'not-shape') return tiles[index] !== rule.value;
    if (rule.type === 'half') return inHalf[rule.value](index);
    const count = neighbours[rule.type][index].filter(other => tiles[other] === rule.value).length;
    return count === rule.count;
  }

  function clueText(rule) {
    if (rule.type === 'shape') return 'It is a ' + shapes[rule.value] + '.';
    if (rule.type === 'not-shape') return 'It is not a ' + shapes[rule.value] + '.';
    if (rule.type === 'half') return 'It is in the ' + halves[rule.value] + ' half.';
    const quantity = rule.count === 1 ? 'one ' + shapes[rule.value] : 'two ' + shapes[rule.value] + 's';
    const contact = rule.type === 'edge' ? 'by an edge.' : 'by a corner.';
    return 'It touches exactly ' + quantity + ' ' + contact;
  }

  function shapeRules(type) {
    return shapes.map((_, value) => ({type, value}));
  }

  function contactRules(type) {
    return shapes.flatMap((_, value) => [1, 2].map(count => ({type, value, count})));
  }

  const edges = contactRules('edge');
  const corners = contactRules('corner');
  const rounds = [
    [shapeRules('shape'), edges, halves.map((_, value) => ({type: 'half', value}))],
    [shapeRules('shape'), edges, corners],
    [shapeRules('not-shape'), edges, corners]
  ];

  const many = mask => (mask & (mask - 1)) !== 0;

  function candidates(tiles, round) {
    const [shapeClues, edgeClues, otherClues] = rounds[round].map(rules => rules.map(rule => ({
      rule,
      mask: cells.reduce((mask, index) => matches(tiles, index, rule) ? mask | (1 << index) : mask, 0)
    })).filter(({mask}) => many(mask)));
    const results = [];
    for (const shape of shapeClues) {
      for (const edge of edgeClues) {
        const firstPair = shape.mask & edge.mask;
        if (!many(firstPair)) continue;
        for (const other of otherClues) {
          if (round === 2 && edge.rule.count === 1 && other.rule.count === 1) continue;
          // With any one clue removed, there must still be a choice to make.
          if (!many(shape.mask & other.mask) || !many(edge.mask & other.mask)) continue;
          const intersection = firstPair & other.mask;
          if (!intersection || many(intersection)) continue;
          results.push({tiles, rules: [shape.rule, edge.rule, other.rule], solution: Math.log2(intersection)});
        }
      }
    }
    return results;
  }

  const pick = (items, random) => items[Math.floor(random() * items.length)];

  function gridFor(day, round, random) {
    // The first tile always changes on consecutive days, even on a fallback board.
    const firstShape = modulo(day + round, shapes.length);
    for (let attempt = 0; attempt < 24; attempt++) {
      const tiles = cells.map(index => index === 0 ? firstShape : Math.floor(random() * shapes.length));
      const options = candidates(tiles, round);
      if (options.length) return pick(options, random);
    }
    // This layout has valid groups of three clues in every round. Renaming its shapes preserves them.
    const tiles = fallback.map(shape => (shape + firstShape) % shapes.length);
    return pick(candidates(tiles, round), random);
  }

  function forDay(day) {
    const random = randomFor(day);
    return rounds.map((_, round) => gridFor(day, round, random));
  }

  return {dayLength, size, shapes, dayAt: ms => Math.floor(ms / dayLength), forDay, matches, clueText};
})();
