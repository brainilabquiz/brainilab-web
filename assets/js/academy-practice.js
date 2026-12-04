(() => {
  const course = document.querySelector('[data-practice-course]');
  if (!course) return;

  const namespace = 'braini.academy.practice.v1:' + course.dataset.practiceCourse + ':';
  const progress = course.querySelector('[data-practice-progress]');
  const lessons = new Map();
  const checksByKey = new Map();
  let canSave = true;

  function read(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      canSave = false;
      return null;
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      canSave = false;
    }
  }

  function readAttempt(key, count) {
    const raw = read(key);
    if (!raw) return null;
    try {
      const { choice, checked, passed } = JSON.parse(raw);
      if (Number.isInteger(choice) && choice >= 0 && choice < count && typeof checked === 'boolean') {
        return { choice, checked, passed: passed === true };
      }
    } catch {
      // Discard a malformed attempt for this check only.
    }
    return null;
  }

  function make(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content) element.textContent = content;
    return element;
  }

  function showProgress() {
    if (!progress || !lessons.size) return;
    const total = [...lessons.values()].filter(items => items.every(item => item.passed)).length;
    progress.querySelector('progress').value = total;
    progress.querySelector('[data-practice-count]').textContent = total + ' of ' + lessons.size + ' lessons with all checks correct';
    progress.querySelector('[data-practice-storage]').textContent = canSave ? 'Saved in this browser.' : 'Progress is available during this visit.';
  }

  function enhance(block) {
    const lesson = block.closest('.lesson[id]');
    const question = block.querySelector(':scope > p');
    const list = block.querySelector(':scope > ol');
    const answer = block.querySelector(':scope > details');
    const explanation = answer?.querySelector(':scope > p:last-child')?.textContent.trim();
    const choices = [...(list?.children ?? [])].map(option => option.textContent.trim());
    const correct = Number(block.dataset.checkAnswer);
    if (!lesson || !question || !explanation || choices.length < 2 ||
        !block.hasAttribute('data-check-answer') || !Number.isInteger(correct) || correct < 0 || correct >= choices.length) return;

    const key = namespace + lesson.id + ':' + block.dataset.academyCheck;
    if (checksByKey.has(key)) return;
    const form = make('form', 'academy-check-form');
    const fieldset = make('fieldset', 'academy-check-options');
    const legend = make('legend', '', question.textContent.trim());
    const button = make('button', 'academy-check-button', 'Check answer');
    const feedback = make('p', 'academy-check-feedback');
    button.type = 'submit';
    feedback.setAttribute('role', 'status');
    const radios = choices.map((choice, index) => {
      const label = make('label', 'academy-check-choice');
      const input = make('input');
      input.type = 'radio';
      input.name = 'answer';
      input.value = String(index);
      label.append(input, make('span', '', choice));
      return { input, label };
    });
    fieldset.append(legend, ...radios.map(radio => radio.label));
    form.append(fieldset, button, feedback);
    const passKey = key + ':passed';
    const check = { passed: false };
    const items = lessons.get(lesson.id) ?? [];
    items.push(check);
    lessons.set(lesson.id, items);
    checksByKey.set(key, restore);
    checksByKey.set(passKey, restore);

    function render(attempt) {
      for (const [index, radio] of radios.entries()) {
        radio.input.checked = index === attempt?.choice;
        delete radio.label.dataset.checkResult;
      }
      delete feedback.dataset.checkResult;
      const selected = radios[attempt?.choice];
      if (!attempt?.checked || !selected) {
        feedback.textContent = '';
        return;
      }
      const good = attempt.choice === correct;
      const status = good ? 'correct' : 'incorrect';
      selected.label.dataset.checkResult = status;
      feedback.dataset.checkResult = status;
      const heading = make('strong', '', good ? 'Correct.' : 'Needs correction.');
      feedback.replaceChildren(heading);
      if (!good) {
        feedback.append(make('span', 'academy-check-correction', 'Choose “' + choices[correct] + '”'));
      }
      feedback.append(document.createTextNode(' ' + explanation));
    }

    function restore() {
      const attempt = readAttempt(key, choices.length);
      check.passed = read(passKey) === '1' || attempt?.passed === true || (check.passed && !canSave);
      render(attempt);
    }

    function currentChoice() {
      return radios.findIndex(radio => radio.input.checked);
    }

    form.addEventListener('change', () => {
      const choice = currentChoice();
      if (choice < 0) return;
      const attempt = { choice, checked: false, passed: check.passed };
      render(attempt);
      write(key, JSON.stringify(attempt));
      showProgress();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const choice = currentChoice();
      if (choice < 0) {
        feedback.dataset.checkResult = 'missing';
        feedback.textContent = 'Choose an answer first.';
        radios[0].input.focus();
        return;
      }
      if (choice === correct) {
        // A later retry can change the latest answer without erasing mastery.
        check.passed = true;
        write(passKey, '1');
      }
      const attempt = { choice, checked: true, passed: check.passed };
      write(key, JSON.stringify(attempt));
      render(attempt);
      showProgress();
      feedback.scrollIntoView({ block: 'nearest' });
    });
    restore();
    block.append(form);
    question.hidden = true;
    list.hidden = true;
    answer.hidden = true;
    block.dataset.checkReady = '';
  }

  for (const block of course.querySelectorAll('[data-academy-check]')) enhance(block);
  if (progress && lessons.size) {
    progress.querySelector('progress').max = lessons.size;
    progress.hidden = false;
    showProgress();
  }
  window.addEventListener('storage', event => {
    if (event.key === null) {
      for (const restore of new Set(checksByKey.values())) restore();
    } else {
      const restore = checksByKey.get(event.key);
      if (!restore) return;
      restore();
    }
    showProgress();
  });
})();
