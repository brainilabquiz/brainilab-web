(() => {
  const course = document.querySelector('[data-practice-course]');
  const store = window.BrainiAcademyPractice;
  if (!course || !store) return;

  const progress = course.querySelector('[data-practice-progress]');
  const lessons = new Map();
  const checks = new Map();

  function make(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content) element.textContent = content;
    return element;
  }

  function showProgress() {
    if (!progress || !lessons.size) return;
    const total = [...lessons.values()].filter(ids => ids.every(id => store.read(id)?.passed)).length;
    progress.querySelector('progress').value = total;
    progress.querySelector('[data-practice-count]').textContent = total + ' of ' + lessons.size + ' lessons with all checks correct';
    progress.querySelector('[data-practice-storage]').textContent = store.storageMessage();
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

    const key = lesson.id + ':' + block.dataset.academyCheck;
    if (checks.has(key)) return;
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
    const items = lessons.get(lesson.id) ?? [];
    items.push(key);
    lessons.set(lesson.id, items);
    checks.set(key, restore);

    let rendered;
    function render(attempt) {
      const signature = attempt ? attempt.choice + ':' + attempt.checked : 'none';
      if (signature === rendered) return;
      rendered = signature;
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
      render(store.read(key));
    }

    function currentChoice() {
      return radios.findIndex(radio => radio.input.checked);
    }

    form.addEventListener('change', () => {
      const choice = currentChoice();
      if (choice < 0) return;
      store.save(key, { choice, checked: false, passed: false });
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
      store.save(key, { choice, checked: true, passed: choice === correct });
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
  store.subscribe(() => {
    for (const restore of checks.values()) restore();
    showProgress();
  });
})();
