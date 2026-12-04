(() => {
  const catalog = document.querySelector('[data-digital-skills-courses]');
  const account = window.BrainiAcademyAccount;
  if (!catalog || !account) return;

  const status = document.querySelector('[data-catalog-status]');
  const retry = document.querySelector('[data-catalog-retry]');
  const cards = [...catalog.querySelectorAll('[data-catalog-course]')].map(card => ({
    slug: card.dataset.catalogCourse,
    title: card.querySelector('h2').textContent.trim(),
    overview: card.querySelector('.course-card-link'),
    panel: card.querySelector('.course-card-learning'),
    count: card.querySelector('[data-catalog-count]'),
    meter: card.querySelector('[data-catalog-meter]'),
    link: card.querySelector('[data-catalog-continue]')
  }));
  let courses;
  let catalogState = 'loading';
  let actor;
  let client;
  let cloud = new Map();
  let accountState = 'loading';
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
    const remote = cloud.get(card.slug);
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

  function paint() {
    const reader = localReader();
    const showLegacy = actor === 'guest' && !reader.get(account.legacyOwnerKey);
    const authKnown = typeof actor === 'string';
    const waiting = catalogState === 'loading' || accountState === 'loading';
    const ready = catalogState === 'ready' && authKnown && accountState === 'ready';
    const unavailable = !waiting && !ready;

    let hasCachedProgress = false;
    for (const card of cards) {
      if (!courses || !authKnown || waiting) {
        card.panel.hidden = true;
        continue;
      }
      const {lessons, completed, started, index} = summarize(card, reader, showLegacy);
      const known = (ready && (actor !== 'guest' || reader.available)) || started;
      if (!known) {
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

    if (status) {
      status.hidden = false;
      let message = actor === 'guest' ? 'Showing progress saved in this browser.' : 'Showing progress for your BrainiLab account.';
      if (waiting) message = 'Loading course progress…';
      else if (unavailable || (actor === 'guest' && !reader.available)) {
        message = hasCachedProgress ? 'Account progress is unavailable. Showing progress already saved in this browser.' :
          'Course progress is temporarily unavailable.';
      }
      if (status.textContent !== message) status.textContent = message;
    }
    if (retry) retry.hidden = !(unavailable || (!waiting && actor === 'guest' && !reader.available));
  }

  async function loadCatalog() {
    catalogState = 'loading';
    paint();
    try {
      const response = await fetch('/assets/data/academy-catalog-practice.json', {
        cache: 'no-cache', signal: AbortSignal.timeout?.(10000)
      });
      if (!response.ok) throw Error('Course list unavailable');
      const next = (await response.json()).courses;
      for (const {slug} of cards) {
        if (!Array.isArray(next?.[slug]) || !next[slug].length ||
            next[slug].some(lesson => typeof lesson?.id !== 'string' || !Array.isArray(lesson.checks) || !lesson.checks.length)) {
          throw Error('Course list unavailable');
        }
      }
      courses = next;
      catalogState = 'ready';
    } catch {
      catalogState = 'unavailable';
    }
    paint();
  }

  async function loadAccount({allowCache = false} = {}) {
    const owner = actor;
    const request = ++revision;
    lastRead = Date.now();
    if (!allowCache) {
      accountState = 'loading';
      paint();
    }
    try {
      const query = client.from('digital_skills_progress').select('course_slug,attempts,cursor').eq('account_id', owner);
      const {data, error} = await account.bounded(query);
      if (request !== revision) return;
      if (error || !Array.isArray(data)) throw error || Error('Account progress unavailable');
      cloud = new Map(data.map(row => [row.course_slug, row]));
      accountState = 'ready';
    } catch {
      if (request !== revision) return;
      accountState = 'unavailable';
    }
    paint();
  }

  function identify(next, nextClient) {
    if (actor === next && accountState !== 'unavailable') return;
    actor = next;
    client = nextClient;
    ++revision;
    cloud = new Map();
    if (actor === 'guest') {
      accountState = 'ready';
      paint();
    } else {
      void loadAccount();
    }
  }

  const connect = account.watch(identify, () => {
    if (actor !== 'guest') {
      accountState = 'unavailable';
      paint();
    }
  }, key => localReader().get(key));

  function refresh() {
    if (catalogState === 'unavailable') void loadCatalog();
    if (actor && actor !== 'guest' && client) void loadAccount({allowCache: true});
    else void connect();
  }

  retry?.addEventListener('click', refresh);
  window.addEventListener('online', refresh);
  window.addEventListener('storage', event => {
    if (event.key === null || event.key?.startsWith(account.prefix) || event.key?.startsWith(account.legacyPrefix)) paint();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastRead > 5000) refresh();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  void loadCatalog();
  void connect();
})();
