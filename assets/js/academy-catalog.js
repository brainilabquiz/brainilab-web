(() => {
  const catalog = document.querySelector('[data-digital-skills-courses]');
  const account = window.BrainiAcademyAccount;
  if (!catalog || !account) return;

  const status = document.querySelector('[data-catalog-status]');
  const retry = document.querySelector('[data-catalog-retry]');
  const profile = catalog.closest('[data-profile-section="learn-ai"]');
  const latest = profile?.querySelector('[data-profile-course-latest]');
  const latestName = latest?.querySelector('[data-profile-course-latest-name]');
  const latestLink = latest?.querySelector('[data-profile-course-latest-link]');
  const workshopCards = !!catalog.querySelector('[data-catalog-workshops]') && !!account.nextWorkshopActivity;
  const cards = [...catalog.querySelectorAll('[data-catalog-course]')].map(card => ({
    slug: card.dataset.catalogCourse,
    title: card.querySelector('h2, h3').textContent.trim(),
    overview: card.querySelector('.course-card-link'),
    panel: card.querySelector('.course-card-learning'),
    count: card.querySelector('[data-catalog-count]'),
    meter: card.querySelector('[data-catalog-meter]'),
    link: card.querySelector('[data-catalog-continue]'),
    workshops: card.querySelector('[data-catalog-workshops]'),
    sessions: card.querySelector('[data-catalog-workshop-sessions]'),
    project: card.querySelector('[data-catalog-workshop-project]'),
    action: card.querySelector('[data-catalog-workshop-action]'),
    actionLabel: card.querySelector('[data-catalog-workshop-label]'),
    actionTitle: card.querySelector('[data-catalog-workshop-title]')
  }));
  let courses;
  let activities;
  let catalogState = 'loading';
  let actor;
  let client;
  const lessonProgress = {table: 'digital_skills_progress', columns: 'course_slug,attempts,cursor', rows: new Map(), state: 'loading'};
  const workshopProgress = {table: 'digital_skills_workshop_progress', columns: 'course_slug,steps', rows: new Map(), state: 'loading'};
  const progress = workshopCards ? [lessonProgress, workshopProgress] : [lessonProgress];
  let revision = 0;
  let lastRead = 0;

  function localReader() {
    let available = true;
    return {
      get(key) {
        try { return account.readStored(key); }
        catch { available = false; return null; }
      },
      get available() { return available; }
    };
  }

  function summarize(card, reader, includeLegacy) {
    const remote = lessonProgress.rows.get(card.slug);
    const own = id => reader.get(account.key(actor, card.slug, id));
    const lessons = courses[card.slug].map(lesson => {
      const attempts = lesson.checks.map(check => {
        const id = lesson.id + ':' + check.key;
        const records = [
          account.attempt(remote?.attempts?.[id], check.options),
          account.attempt(own(id), check.options)
        ];
        if (includeLegacy) {
          records.push(account.legacyAttempt(card.slug, id, check, reader.get));
        }
        return records.some(Boolean) ? {passed: records.some(record => record?.passed)} : null;
      });
      return account.lessonState(lesson.id, attempts);
    });
    const lessonIds = new Set(lessons.map(lesson => lesson.id));
    const onDevice = account.validCursor(own('cursor'), lessonIds);
    const fromAccount = account.validCursor(remote?.cursor, lessonIds);
    const position = account.latestCursor(fromAccount, onDevice);
    return {
      lessons,
      completed: lessons.filter(lesson => lesson.completed).length,
      started: !!position || lessons.some(lesson => lesson.attempted),
      index: account.resumeIndex(lessons, position?.lesson)
    };
  }

  function workshopHref(card, activity) {
    const step = activity.steps[activity.firstPending];
    return card.overview.pathname + '#' + encodeURIComponent(activity.id + '-step-' + step);
  }

  function paintLatest(next) {
    if (!latest) return;
    if (!next) {
      if (document.activeElement === latestLink) {
        profile.querySelector('.profile-course-catalogue').focus({preventScroll: true});
      }
      latestLink.removeAttribute('href');
      latest.hidden = true;
      return;
    }
    const label = 'Resume at step ' + (next.firstPending + 1);
    latestName.textContent = next.card.title + ' · ' + next.title;
    latestLink.href = workshopHref(next.card, next);
    latestLink.textContent = label;
    latestLink.setAttribute('aria-label', label + ' in ' + next.title + ' (' + next.card.title + ')');
    latest.hidden = false;
  }

  function paintWorkshops(card, reader, waiting) {
    const hide = () => {
      if (document.activeElement === card.action) card.overview.focus({preventScroll: true});
      card.workshops.hidden = true;
      return null;
    };
    if (!activities || typeof actor !== 'string' || waiting) return hide();

    const remote = workshopProgress.rows.get(card.slug)?.steps;
    const localKey = account.workshopKey(actor, card.slug);
    const rows = activities[card.slug].map(activity => {
      const {id, steps} = activity;
      let lastEdited = -1;
      let done = 0;
      const marks = steps.map(step => {
        const key = `${id}:${step}`;
        const mark = account.latestWorkshopMark(account.workshopMark(remote?.[key]), account.workshopMark(reader.get(localKey + key)));
        if (mark) lastEdited = Math.max(lastEdited, mark.at);
        if (mark?.done) done++;
        return mark;
      });
      return {...activity, done, lastEdited, firstPending: marks.findIndex(mark => !mark?.done)};
    });
    const started = rows.some(activity => activity.lastEdited >= 0);
    if (!started && (workshopProgress.state !== 'ready' || (actor === 'guest' && !reader.available))) return hide();

    const project = rows.at(-1);
    const completed = rows.slice(0, -1).filter(activity => activity.firstPending < 0).length;
    card.sessions.textContent = `${completed} of ${rows.length - 1} complete`;
    card.project.textContent = project.firstPending < 0 ? 'Completed' : project.lastEdited < 0 ? 'Not started'
      : `${project.done} of ${project.steps.length} steps done`;

    const next = account.nextWorkshopActivity(rows);
    if (next) {
      const step = next.firstPending + 1;
      const label = next.lastEdited >= 0 ? `Continue at step ${step}` : next.id === 'capstone' ? 'Start final project' : 'Start work session';
      card.actionLabel.textContent = label;
      card.actionTitle.textContent = next.title;
      card.action.href = workshopHref(card, next);
      card.action.setAttribute('aria-label', `${label}: ${next.title} (${card.title})`);
    } else if (document.activeElement === card.action) {
      card.overview.focus({preventScroll: true});
    }
    card.action.hidden = !next;
    card.workshops.hidden = false;
    return {started, next};
  }

  function paint() {
    const reader = localReader();
    const showLegacy = actor === 'guest' && !reader.get(account.legacyOwnerKey);
    const authKnown = typeof actor === 'string';
    const lessonsWaiting = catalogState === 'loading' || lessonProgress.state === 'loading';
    const workshopsWaiting = catalogState === 'loading' || workshopProgress.state === 'loading';
    const ready = catalogState === 'ready' && authKnown && lessonProgress.state === 'ready';

    let hasCachedProgress = false;
    const resumable = [];
    for (const card of cards) {
      if (workshopCards) {
        const activity = paintWorkshops(card, reader, workshopsWaiting);
        hasCachedProgress ||= !!activity?.started;
        if (latest && activity?.next?.lastEdited >= 0) resumable.push({...activity.next, card});
      }
      if (!courses || !authKnown || lessonsWaiting) {
        if (document.activeElement === card.link) card.overview.focus({preventScroll: true});
        card.panel.hidden = true;
        continue;
      }
      const {lessons, completed, started, index} = summarize(card, reader, showLegacy);
      const known = (ready && (actor !== 'guest' || reader.available)) || started;
      if (!known) {
        if (document.activeElement === card.link) card.overview.focus({preventScroll: true});
        card.panel.hidden = true;
        continue;
      }
      hasCachedProgress ||= started;
      const label = index < 0 ? 'Review course' : started ? 'Continue lesson ' + (index + 1) : 'Start lesson 1';
      card.panel.hidden = false;
      card.count.textContent = completed + ' of ' + lessons.length + ' lessons completed';
      card.meter.max = lessons.length;
      card.meter.value = completed;
      card.link.href = index < 0 ? card.overview.pathname : card.overview.pathname + '#' + encodeURIComponent(lessons[index].id);
      card.link.textContent = label;
      card.link.setAttribute('aria-label', label + ' in ' + card.title);
    }
    if (latest) paintLatest(account.nextWorkshopActivity(resumable));

    const waiting = lessonsWaiting || (workshopCards && workshopsWaiting);
    const lessonsUnavailable = !lessonsWaiting && (!ready || (actor === 'guest' && !reader.available));
    const workshopsUnavailable = workshopCards && !workshopsWaiting && (!activities || workshopProgress.state !== 'ready' ||
      (actor === 'guest' && !reader.available));
    if (status) {
      status.hidden = false;
      let message = actor === 'guest' ? 'Showing progress saved in this browser.' : 'Showing progress for your BrainiLab account.';
      if (waiting) message = 'Loading course progress…';
      else if (lessonsUnavailable || workshopsUnavailable) {
        if (lessonsUnavailable && workshopsUnavailable) {
          message = hasCachedProgress ? 'Couldn’t sync course progress. Showing available progress.' :
            'Course progress is temporarily unavailable.';
        } else {
          const part = workshopsUnavailable ? 'work sessions and final projects' : 'lessons';
          message = `Couldn’t load all progress for ${part}.`;
        }
      }
      if (status.textContent !== message) status.textContent = message;
    }
    if (retry) {
      const hide = !(lessonsUnavailable || workshopsUnavailable);
      if (hide && document.activeElement === retry && status) {
        status.tabIndex = -1;
        status.focus({preventScroll: true});
      }
      retry.hidden = hide;
    }
  }

  async function loadCatalog() {
    catalogState = 'loading';
    paint();
    try {
      const response = await fetch('/assets/data/academy-catalog-practice.json', {
        cache: 'no-cache', signal: AbortSignal.timeout?.(10000)
      });
      if (!response.ok) throw Error('Course list unavailable');
      const {courses: next, activities: nextActivities} = await response.json();
      for (const {slug} of cards) {
        if (!Array.isArray(next?.[slug]) || !next[slug].length ||
            next[slug].some(lesson => typeof lesson?.id !== 'string' || !Array.isArray(lesson.checks) || !lesson.checks.length)) {
          throw Error('Course list unavailable');
        }
      }
      courses = next;
      if (workshopCards && cards.every(({slug}) => {
        const rows = nextActivities?.[slug];
        return Array.isArray(rows) && rows.length >= 2 && rows.at(-1)?.id === 'capstone' && rows.every(activity =>
          typeof activity?.id === 'string' && typeof activity.title === 'string' && Array.isArray(activity.steps) && activity.steps.length &&
          activity.steps.every(step => /^s[0-9]{2}$/.test(step)));
      })) activities = nextActivities;
      catalogState = 'ready';
    } catch {
      catalogState = 'unavailable';
    }
    paint();
  }

  async function loadProgress(source, owner, request) {
    try {
      const query = client.from(source.table).select(source.columns).eq('account_id', owner);
      const {data, error} = await account.bounded(query);
      if (request !== revision) return;
      if (error || !Array.isArray(data)) throw error || Error('Account progress unavailable');
      source.rows = new Map(data.map(row => [row.course_slug, row]));
      source.state = 'ready';
    } catch {
      if (request !== revision) return;
      source.state = 'unavailable';
    }
    paint();
  }

  function loadAccount({allowCache = false} = {}) {
    const request = ++revision;
    lastRead = Date.now();
    if (!allowCache) {
      for (const source of progress) source.state = 'loading';
      paint();
    }
    for (const source of progress) void loadProgress(source, actor, request);
  }

  function identify(next, nextClient) {
    if (actor === next && progress.every(source => source.state !== 'unavailable')) return;
    actor = next;
    client = nextClient;
    ++revision;
    for (const source of progress) source.rows.clear();
    if (actor === 'guest') {
      for (const source of progress) source.state = 'ready';
      paint();
    } else {
      void loadAccount();
    }
  }

  const connect = account.watch(identify, () => {
    if (actor !== 'guest') {
      ++revision;
      for (const source of progress) {
        source.rows.clear();
        source.state = 'unavailable';
      }
      paint();
    }
  }, key => localReader().get(key));

  function refresh() {
    if (profile?.hidden) return;
    if (catalogState === 'unavailable' || (catalogState === 'ready' && workshopCards && !activities)) void loadCatalog();
    if (actor && actor !== 'guest' && client) void loadAccount({allowCache: true});
    else void connect();
  }

  retry?.addEventListener('click', refresh);
  window.addEventListener('online', refresh);
  window.addEventListener('storage', event => {
    if (event.key === null || event.key?.startsWith(account.prefix) || event.key?.startsWith(account.legacyPrefix) ||
        (workshopCards && event.key?.startsWith(account.workshopPrefix))) paint();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastRead > 5000) refresh();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  profile?.addEventListener('brainilab:learn-ai-open', () => {
    if (Date.now() - lastRead > 5000) refresh();
  });
  void loadCatalog();
  void connect();
})();
