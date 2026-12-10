window.BrainiAcademyAccount = (() => {
  const prefix = 'braini.academy.sync.v1:';
  const workshopPrefix = 'braini.academy.workshop.v1:';
  const workshopKey = (owner, course) => `${workshopPrefix}${owner}:${course}:`;
  const legacyPrefix = 'braini.academy.practice.v1:';
  const legacyOwnerKey = prefix + 'legacy-owner';
  const key = (owner, course, id) => prefix + owner + ':' + course + ':' + id;
  const oldKey = (course, id) => legacyPrefix + course + ':' + id;
  const dated = at => Number.isSafeInteger(at) && at >= 0;
  const identityListeners = [];
  let connectAccount;
  let currentIdentity;
  let identityUnavailable = false;

  function readStored(storageKey) {
    const raw = localStorage.getItem(storageKey);
    try { return JSON.parse(raw || 'null'); }
    catch { return null; }
  }

  function attempt(value, options) {
    if (!value || !Number.isInteger(value.choice) || value.choice < 0 ||
        value.choice >= options || typeof value.checked !== 'boolean') return null;
    return {choice: value.choice, checked: value.checked, passed: value.passed === true, at: dated(value.at) ? value.at : 0};
  }

  function legacyAttempt(course, id, definition, read = readStored) {
    const source = oldKey(course, id);
    const record = attempt(read(source), definition.options);
    const passed = read(source + ':passed') === 1;
    if (record) return {...record, at: 0, passed: record.passed || passed};
    return passed ? attempt({choice: definition.correct, checked: true, passed: true, at: 0}, definition.options) : null;
  }

  function validCursor(value, lessonIds) {
    return lessonIds.has(value?.lesson) && dated(value.at) ? {lesson: value.lesson, at: value.at} : null;
  }

  function latestCursor(current, candidate) {
    return !current || (candidate && candidate.at > current.at) ? candidate : current;
  }

  function lessonState(id, attempts) {
    return {
      id,
      attempted: attempts.some(Boolean),
      completed: attempts.length > 0 && attempts.every(answer => answer?.passed)
    };
  }

  function resumeIndex(lessons, last) {
    const saved = lessons.findIndex(lesson => lesson.id === last);
    const current = saved >= 0 ? saved : lessons.findLastIndex(lesson => lesson.attempted);
    if (current >= 0 && !lessons[current].completed) return current;
    const next = lessons.findIndex((lesson, index) => index > current && !lesson.completed);
    return next >= 0 ? next : lessons.findIndex(lesson => !lesson.completed);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  function bounded(query) {
    return query.abortSignal && AbortSignal.timeout ? query.abortSignal(AbortSignal.timeout(10000)) : query;
  }

  function watch(onIdentity, onUnavailable, read = readStored) {
    identityListeners.push({onIdentity, onUnavailable});
    if (currentIdentity) onIdentity(...currentIdentity);
    if (identityUnavailable) onUnavailable();
    if (!connectAccount) connectAccount = watchConnection(read);
    return connectAccount;
  }

  function watchConnection(read) {
    let client;
    let sessionKey = '';
    let authEvent = 0;
    let connecting = false;

    function identify(session) {
      const user = session?.user;
      const owner = user && user.is_anonymous !== true &&
        typeof user.id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(user.id) ? user.id : 'guest';
      currentIdentity = [owner, client];
      identityUnavailable = false;
      for (const listener of identityListeners) listener.onIdentity(owner, client);
    }

    async function connect() {
      if (connecting) return;
      connecting = true;
      try {
        if (!window.BrainiBackendAuth?.getClient) {
          if (!window.BRAINI_SUPABASE) await loadScript('/assets/js/supabase-config.js');
          const endpoint = new URL(window.BRAINI_SUPABASE.url);
          sessionKey = 'sb-' + endpoint.hostname.split('.')[0] + '-auth-token';
          if (!read(sessionKey)) { identify(null); return; }
          if (!window.supabase) await loadScript('/assets/js/vendor/supabase-js-2.119.2.js');
          await loadScript('/assets/js/supabase-auth.js');
        }
        if (!client) {
          client = window.BrainiBackendAuth.getClient();
          if (!client) { identify(null); return; }
          client.auth.onAuthStateChange((_event, session) => {
            const revision = ++authEvent;
            setTimeout(() => { if (revision === authEvent) identify(session); }, 0);
          });
        }
        const started = authEvent;
        const {data, error} = await client.auth.getSession();
        if (started === authEvent) {
          if (error) throw error;
          identify(data?.session);
        }
      } catch {
        identityUnavailable = true;
        for (const listener of identityListeners) listener.onUnavailable();
      } finally {
        connecting = false;
      }
    }

    window.addEventListener('storage', event => {
      if (!client && sessionKey && (event.key === sessionKey || event.key === null)) void connect();
    });
    return connect;
  }

  function workshopMark(value) {
    return typeof value?.done === 'boolean' && Number.isSafeInteger(value.at) && value.at >= 0
      ? {done: value.done, at: value.at} : null;
  }

  function latestWorkshopMark(current, candidate) {
    if (!candidate) return current;
    if (!current || candidate.at > current.at || (candidate.at === current.at && current.done && !candidate.done)) return candidate;
    return current;
  }

  function nextWorkshopActivity(activities) {
    // Keep working on the most recently edited unfinished activity. Untouched activities follow course order.
    return activities.reduce((selected, activity) =>
      activity.firstPending >= 0 && (!selected || activity.lastEdited > selected.lastEdited) ? activity : selected, null);
  }

  return {prefix, legacyPrefix, legacyOwnerKey, key, readStored, attempt, legacyAttempt,
    validCursor, latestCursor, lessonState, resumeIndex, bounded, watch,
    workshopPrefix, workshopKey, workshopMark, latestWorkshopMark, nextWorkshopActivity};
})();
