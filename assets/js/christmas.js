(() => {
  const sources = {
    mexico: 'https://www.si.edu/collections/snapshot/las-posadas',
    sweden: 'https://visitsweden.com/what-to-do/culture-history-and-art/swedish-traditions/christmas/lucia/',
    japan: 'https://www.japan.travel/en/uk/inspiration/christmas-in-japan-5-fun-facts/',
    catalonia: 'https://guia.barcelona.cat/en/detall/x_99400173630.html',
    australia: 'https://www.australia.com/en-gb/facts-and-planning/about-australia/everyday-aussie-things-to-try.html',
    snow: 'https://www.nesdis.noaa.gov/about/k-12-education/ice-snow/how-do-snowflakes-form',
    plants: 'https://www.nhm.ac.uk/discover/christmas-plants-traditions-science-festive-flora.html',
    music: 'https://www.stillenacht.at/en/sites/oberndorf',
    ballet: 'https://www.rbo.org.uk/ballet-essentials-the-nutcracker',
    dickens: 'https://blogs.loc.gov/loc/2015/12/highlighting-the-holidays-a-tale-of-two-publishings/',
    island: 'https://christmasislandnationalpark.gov.au/about/about-us/',
  };

  const questions = [
    ['What is the Tió de Nadal in Catalonia?', ['A paper star', 'A wooden log', 'A clay bell', 'A woollen stocking'], 1,
      'The Tió is a log. During the Christmas ritual children sing and find small gifts or sweets under its blanket.', sources.catalonia],
    ['Which food became a Christmas favourite in Japan after a marketing campaign?', ['Roast duck', 'Smoked ham', 'Grilled salmon', 'Fried chicken'], 3,
      'Japan’s tourism agency traces the popularity of Christmas fried chicken to a campaign by KFC.', sources.japan],
    ['What does the name Las Posadas mean?', ['The inns', 'The candles', 'The songs', 'The journeys'], 0,
      'The name means “the inns”. The tradition recalls Mary and Joseph looking for a place to stay.', sources.mexico],
    ['Which season is it in Sydney on Christmas Day?', ['Spring', 'Autumn', 'Summer', 'Winter'], 2,
      'December falls in the Australian summer. Some families celebrate with a beach visit or an outdoor meal.', sources.australia],
    ['When is Lucia Day celebrated in Sweden?', ['6 December', '13 December', '21 December', '26 December'], 1,
      'Lucia Day falls on 13 December. Processions often feature white clothes, singing and candlelight.', sources.sweden],
    ['What gives a branching snowflake its sixfold symmetry?', ['The spin of Earth', 'Wind in the cloud', 'The fall to Earth', 'The structure of ice'], 3,
      'Water molecules line up in a hexagonal pattern when they freeze into an ice crystal.', sources.snow],
    ['Which country gives London the Christmas tree in Trafalgar Square?', ['Norway', 'Denmark', 'Finland', 'Iceland'], 0,
      'The annual gift comes from Norway. The Natural History Museum describes it as a long-running tradition.', sources.plants],
    ['In which present-day country was Silent Night first performed?', ['Switzerland', 'Germany', 'Austria', 'Poland'], 2,
      'The carol was first performed in Oberndorf, near Salzburg, on Christmas Eve in 1818.', sources.music],
    ['Who wrote A Christmas Carol?', ['Arthur Conan Doyle', 'Charles Dickens', 'Robert Louis Stevenson', 'Thomas Hardy'], 1,
      'Dickens wrote the story of Ebenezer Scrooge. The first copies appeared in December 1843.', sources.dickens],
    ['What are the large red parts of a poinsettia?', ['Petals', 'Sepals', 'Seed pods', 'Modified leaves'], 3,
      'They are bracts, or modified leaves. The small structures in the centre are the parts that contain the flowers.', sources.plants],
    ['Who composed the music for The Nutcracker ballet?', ['Pyotr Ilyich Tchaikovsky', 'Nikolai Rimsky-Korsakov', 'Johannes Brahms', 'Frédéric Chopin'], 0,
      'Tchaikovsky composed the score for the 1892 ballet, including the Dance of the Sugar Plum Fairy.', sources.ballet],
    ['In which ocean is Australia’s Christmas Island?', ['Atlantic', 'Arctic', 'Indian', 'Pacific'], 2,
      'Christmas Island is in the Indian Ocean, south of the Indonesian island of Java.', sources.island],
  ];

  const quiz = document.querySelector('[data-christmas-quiz]');
  if (quiz) {
    const start = quiz.querySelector('[data-quiz-start]');
    const play = quiz.querySelector('[data-quiz-play]');
    const result = quiz.querySelector('[data-quiz-result]');
    const count = play.querySelector('[data-quiz-count]');
    const progress = play.querySelector('progress');
    const prompt = play.querySelector('[data-quiz-prompt]');
    const options = [...play.querySelectorAll('[data-quiz-answer]')];
    const feedback = play.querySelector('[data-quiz-feedback]');
    const source = play.querySelector('[data-quiz-source]');
    const next = play.querySelector('[data-quiz-next]');
    const scoreText = result.querySelector('[data-quiz-score]');
    let index = 0;
    let score = 0;
    let answered = false;

    function showQuestion() {
      answered = false;
      const [text, answers] = questions[index];
      count.textContent = 'Question ' + (index + 1) + ' of ' + questions.length;
      progress.value = index;
      prompt.textContent = text;
      options.forEach((button, i) => {
        button.textContent = answers[i];
        button.removeAttribute('aria-disabled');
        delete button.dataset.outcome;
      });
      feedback.textContent = '';
      delete feedback.dataset.outcome;
      source.hidden = true;
      next.hidden = true;
      prompt.focus();
    }

    options.forEach((button, i) => button.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const [, answers, correct, explanation, url] = questions[index];
      if (i === correct) score += 1;
      options.forEach(option => option.setAttribute('aria-disabled', 'true'));
      options[correct].dataset.outcome = 'correct';
      if (i !== correct) button.dataset.outcome = 'incorrect';
      feedback.dataset.outcome = i === correct ? 'correct' : 'incorrect';
      feedback.textContent = (i === correct ? 'Correct! ' : 'The answer is ' + answers[correct] + '. ') + explanation;
      source.href = url;
      source.hidden = false;
      progress.value = index + 1;
      next.textContent = index + 1 === questions.length ? 'See my score' : 'Next question';
      next.hidden = false;
    }));

    function begin() {
      index = 0;
      score = 0;
      start.hidden = true;
      result.hidden = true;
      play.hidden = false;
      showQuestion();
    }

    next.addEventListener('click', () => {
      if (!answered) return;
      index += 1;
      if (index < questions.length) {
        showQuestion();
        return;
      }
      play.hidden = true;
      result.hidden = false;
      scoreText.textContent = score + ' out of ' + questions.length;
      scoreText.focus();
    });

    start.addEventListener('click', begin);
    result.querySelector('[data-quiz-retry]').addEventListener('click', begin);
    start.hidden = false;
  }

  const puzzle = document.querySelector('[data-present-post]');
  if (puzzle) {
    const open = puzzle.querySelector('[data-present-start]');
    const play = puzzle.querySelector('[data-present-play]');
    const instructions = play.querySelector('[data-present-instructions]');
    const dayLabel = play.querySelector('.xmas-puzzle-day');
    const clues = [...play.querySelectorAll('[data-present-clue]')];
    const places = [...play.querySelectorAll('[data-present-place]')];
    const gifts = [...play.querySelectorAll('[data-present-gift]')];
    const feedback = play.querySelector('[data-present-feedback]');
    const undo = play.querySelector('[data-present-undo]');
    const check = play.querySelector('[data-present-check]');
    const labels = gifts.map(gift => gift.dataset.presentGift);
    let order = [];
    let solution = [];
    let solved = false;

    function dateOrder(now) {
      const remaining = [...labels];
      const day = Math.floor(now / 86400000);
      let rank = ((day * 53) % 120 + 120) % 120;
      return [24, 6, 2, 1, 1].map(factor => {
        const [item] = remaining.splice(Math.floor(rank / factor), 1);
        rank %= factor;
        return item;
      });
    }

    function paint(message) {
      places.forEach((slot, i) => {
        slot.textContent = order[i] || 'Empty';
      });
      gifts.forEach(button => button.setAttribute('aria-disabled', String(solved || order.includes(button.dataset.presentGift))));
      undo.setAttribute('aria-disabled', String(!order.length || solved));
      check.setAttribute('aria-disabled', String(order.length !== labels.length || solved));
      feedback.textContent = message;
    }

    open.addEventListener('click', () => {
      const now = new Date();
      solution = dateOrder(now.valueOf());
      const [a, b, c, d, e] = solution;
      [
        d + ' goes directly after ' + c + '.',
        a + ' is earlier than ' + b + '.',
        e + ' is later than ' + d + '.',
        b + ' is earlier than ' + c + '.',
      ].forEach((text, i) => { clues[i].textContent = text; });
      const day = document.createElement('time');
      day.dateTime = now.toISOString().slice(0, 10);
      day.textContent = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(now);
      dayLabel.replaceChildren(day);
      open.hidden = true;
      play.hidden = false;
      paint('');
      instructions.focus();
    });

    gifts.forEach(button => button.addEventListener('click', () => {
      const label = button.dataset.presentGift;
      if (solved || order.includes(label)) return;
      order.push(label);
      paint(label + ' placed at ' + order.length + ' of ' + labels.length + '.');
    }));

    undo.addEventListener('click', () => {
      if (!order.length || solved) return;
      const label = order.pop();
      paint(label + ' returned to the gift selection.');
    });

    check.addEventListener('click', () => {
      if (order.length !== labels.length || solved) return;
      solved = order.every((label, index) => label === solution[index]);
      paint(solved ? 'You sorted all five gifts correctly. Come back tomorrow for a new order.' :
        'That order misses a clue. Undo one or more gifts and try again.');
    });

    open.hidden = false;
  }
})();
