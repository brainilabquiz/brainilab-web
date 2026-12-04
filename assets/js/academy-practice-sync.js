(() => {
  const course = document.querySelector('[data-practice-course]');
  if (!course) return;

  const slug = course.dataset.practiceCourse;
  const base = 'braini.academy.sync.v1:';
  const legacyPrefix = 'braini.academy.practice.v1:';
  const legacy = legacyPrefix + slug + ':';
  const otherCourses = ['accessible-web-design', 'digital-safety', 'practical-generative-ai-literacy',
    'python-automation', 'spreadsheet-data-analysis'].filter(candidate => candidate !== slug);
  const legacyOwnerKey = base + 'legacy-owner';
  const status = course.querySelector('[data-academy-sync-status]');
  const signIn = course.querySelector('[data-academy-sign-in]');
  const retry = course.querySelector('[data-academy-sync-retry]');
  const start = course.querySelector('.course-start:not([data-academy-resume])');
  const resume = course.querySelector('[data-academy-resume]');
  const chapters = [...course.querySelectorAll('.lesson[id]')];
  const chapterIds = new Set(chapters.map(lesson => lesson.id));
  const chapterChecks = new Map(chapters.map(lesson => [lesson.id,
    [...lesson.querySelectorAll('[data-academy-check]')].map(check => lesson.id + ':' + check.dataset.academyCheck)
  ]));
  const checkIds = checksFor(course);
  const subscribers = new Set();
  const memory = new Map();
  const early = new Map();
  let actor = 'guest';
  let identityReady = false;
  let persistent = true;
  let accountClient;
  let authClient;
  let sessionKey = '';
  let authEvent = 0;
  let connecting = false;
  let scope = {};
  let lastVisited = '';
  let notice = '';
  let failed = false;

  function get(key) {
    if (memory.has(key)) return memory.get(key);
    let raw;
    try { raw = localStorage.getItem(key); }
    catch { persistent = false; return null; }
    try { return JSON.parse(raw || 'null'); }
    catch { return null; }
  }

  function put(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      memory.delete(key);
    } catch {
      persistent = false;
      memory.set(key, value);
    }
  }

  function validAt(at) {
    return Number.isSafeInteger(at) && at >= 0;
  }

  function checksFor(root) {
    return new Map([...root.querySelectorAll('[data-academy-check]')].map(check => [
      check.closest('.lesson').id + ':' + check.dataset.academyCheck,
      {options: check.querySelectorAll(':scope > ol > li').length, correct: Number(check.dataset.checkAnswer)}
    ]));
  }

  function attempt(value, checkId, definitions = checkIds) {
    if (!value || !Number.isInteger(value.choice) || value.choice < 0 ||
        value.choice >= definitions.get(checkId).options || typeof value.checked !== 'boolean') return null;
    return {choice: value.choice, checked: value.checked, passed: value.passed === true, at: validAt(value.at) ? value.at : 0};
  }

  function cursor(value) {
    return chapterIds.has(value?.lesson) && validAt(value.at) ? {lesson: value.lesson, at: value.at} : null;
  }

  function oldAttempt(id, courseSlug = slug, definitions = checkIds) {
    const source = legacyPrefix + courseSlug + ':' + id;
    const item = attempt(get(source), id, definitions);
    const passed = get(source + ':passed') === 1;
    if (item) {
      item.at = 0;
      item.passed ||= passed;
    }
    return item || (passed ? attempt({choice: definitions.get(id).correct, checked: true, passed: true, at: 0}, id, definitions) : null);
  }

  function mergeAttempt(current, candidate) {
    if (!current) return candidate;
    if (!candidate) return current;
    return {...(candidate.at > current.at ? candidate : current), passed: current.passed || candidate.passed};
  }

  function latestCursor(current, candidate) {
    return !current || (candidate && candidate.at > current.at) ? candidate : current;
  }

  function same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function key(id, owner = actor, courseSlug = slug) {
    return base + owner + ':' + courseSlug + ':' + id;
  }

  function readAttempt(id) {
    const local = attempt(get(key(id)), id);
    return actor === 'guest' && !get(legacyOwnerKey) ? mergeAttempt(local, oldAttempt(id)) : local;
  }

  function storageMessage() {
    if (notice) return notice;
    return persistent ? 'Practice is saved in this browser.' : 'Practice is available during this visit.';
  }

  function paint() {
    const message = storageMessage();
    if (status && status.textContent !== message) status.textContent = message;
    if (signIn) signIn.hidden = actor !== 'guest';
    if (retry) retry.hidden = !failed;
    const saved = cursor(get(key('cursor')));
    const recent = saved?.lesson || chapters.findLast(lesson => chapterChecks.get(lesson.id).some(readAttempt))?.id;
    const index = chapters.findIndex(lesson => lesson.id === recent);
    if (resume) {
      resume.hidden = index < 0;
      if (index >= 0) {
        resume.href = '#' + chapters[index].id;
        resume.textContent = 'Continue lesson ' + (index + 1) + ' →';
      }
    }
    if (start) {
      start.textContent = index >= 0 ? 'Start from lesson 1' : 'Start lesson 1 →';
      start.classList.toggle('course-outline-link', index >= 0);
    }
    for (const listener of subscribers) listener();
  }

  function stamp(previous) {
    return Math.max(Date.now(), (previous?.at ?? 0) + 1);
  }

  function saveAttempt(id, input) {
    const current = readAttempt(id);
    const item = attempt({...input, at: stamp(current), passed: input.passed || current?.passed}, id);
    if (!item) return;
    if (!identityReady) early.set(id, item);
    put(key(id), {...item, pending: actor !== 'guest'});
    paint();
    queue();
  }

  function trackLesson() {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1).split(':~:', 1)[0]); }
    catch { return; }
    const target = document.getElementById(id);
    const lesson = target?.closest('.lesson[id]') || (target?.matches('[data-reader-stage]') ? target.querySelector('.lesson[id]') : null);
    if (!chapterIds.has(lesson?.id) || lastVisited === lesson.id) return;
    lastVisited = lesson.id;
    const saved = cursor(get(key('cursor')));
    const item = {lesson: lesson.id, at: stamp(saved)};
    if (!identityReady) early.set('cursor', item);
    put(key('cursor'), {...item, pending: actor !== 'guest'});
    paint();
    queue();
  }

  function ingest(remote, owner, sent = {}) {
    for (const id of checkIds.keys()) {
      const local = get(key(id, owner));
      const cloud = attempt(remote.attempts?.[id], id);
      const combined = mergeAttempt(cloud, attempt(local, id));
      if (!combined) continue;
      const acknowledged = same(attempt(local, id), sent.attempts?.[id]) || same(combined, cloud);
      put(key(id, owner), {...combined, pending: !!local?.pending && !acknowledged});
    }
    const local = get(key('cursor', owner));
    const cloud = cursor(remote.cursor);
    const combined = latestCursor(cloud, cursor(local));
    if (!combined) return;
    const acknowledged = same(cursor(local), sent.cursor) || same(combined, cloud);
    put(key('cursor', owner), {...combined, pending: !!local?.pending && !acknowledged});
  }

  function importBrowser(owner) {
    if (!get(legacyOwnerKey)) put(legacyOwnerKey, owner);
    if (get(legacyOwnerKey) !== owner || get(key('imported', owner))) return;
    for (const id of checkIds.keys()) {
      const guest = attempt(get(key(id, 'guest')), id);
      const older = mergeAttempt(guest, oldAttempt(id));
      if (!older) continue;
      older.at = 0;
      const current = get(key(id, owner));
      const combined = mergeAttempt(attempt(current, id), older);
      if (!same(combined, attempt(current, id))) put(key(id, owner), {...combined, pending: true});
    }
    const guest = cursor(get(key('cursor', 'guest')));
    if (guest && !cursor(get(key('cursor', owner)))) put(key('cursor', owner), {...guest, at: 0, pending: true});
    put(key('imported', owner), true);
  }

  function pending(owner) {
    const attempts = {};
    for (const id of checkIds.keys()) {
      const item = get(key(id, owner));
      if (item?.pending) {
        const valid = attempt(item, id);
        if (valid) attempts[id] = valid;
      }
    }
    const pointer = get(key('cursor', owner));
    return {attempts, cursor: pointer?.pending ? cursor(pointer) : null};
  }

  function hasPending(snapshot) {
    return !!snapshot.cursor || Object.keys(snapshot.attempts).length > 0;
  }

  function queue() {
    if (actor === 'guest' || !accountClient || scope.busy || !scope.loaded || failed || !hasPending(pending(actor))) return;
    void sync(scope);
  }

  function bounded(query) {
    return query.abortSignal && AbortSignal.timeout ? query.abortSignal(AbortSignal.timeout(10000)) : query;
  }

  async function importOtherCourses(owner, token) {
    if (token.imported || get(legacyOwnerKey) !== owner) return;
    const storageKeys = persistent ? Object.keys(localStorage) : [];
    for (const other of otherCourses) {
      const importedKey = key('imported', owner, other);
      const hasBrowserData = storageKeys.some(name => name.startsWith(legacyPrefix + other + ':') ||
        name.startsWith(key('', 'guest', other)));
      if (get(importedKey) || !hasBrowserData) continue;
      const response = await fetch('/learn/digital-skills/' + other + '/', {
        signal: AbortSignal.timeout?.(10000)
      });
      if (token !== scope) return;
      if (!response.ok) throw Error('Could not read the previous answers');
      const document = new DOMParser().parseFromString(await response.text(), 'text/html');
      const source = document.querySelector('[data-practice-course]');
      if (token !== scope) return;
      if (source?.dataset.practiceCourse !== other) throw Error('The saved course could not be verified');
      const definitions = checksFor(source);
      const attempts = {};
      for (const id of definitions.keys()) {
        const guest = attempt(get(key(id, 'guest', other)), id, definitions);
        const item = mergeAttempt(guest, oldAttempt(id, other, definitions));
        if (item) attempts[id] = {...item, at: 0};
      }
      const localCursor = get(key('cursor','guest',other));
      const knownLesson = [...source.querySelectorAll('.lesson[id]')].some(lesson => lesson.id === localCursor?.lesson);
      if (Object.keys(attempts).length || knownLesson) {
        const result = await bounded(accountClient.rpc('merge_digital_skills_progress', {
          p_account: owner, p_course: other, p_attempts: attempts,
          p_cursor: knownLesson ? {lesson: localCursor.lesson, at: 0} : null
        }));
        if (token !== scope) return;
        if (result.error || !result.data) throw result.error || Error('Save unavailable');
      }
      put(importedKey, true);
    }
    token.imported = true;
  }

  async function sync(token) {
    const owner = actor;
    token.busy = true;
    failed = false;
    notice = 'Saving practice to your account…';
    paint();
    try {
      if (!token.loaded) {
        const query = accountClient.from('digital_skills_progress').select('attempts,cursor')
          .eq('account_id', owner).eq('course_slug', slug).maybeSingle();
        const result = await bounded(query);
        if (token !== scope) return;
        if (result.error) throw result.error;
        ingest(result.data || {}, owner);
        importBrowser(owner);
        token.loaded = true;
      }
      const snapshot = pending(owner);
      if (hasPending(snapshot)) {
        const result = await bounded(accountClient.rpc('merge_digital_skills_progress', {
          p_account: owner, p_course: slug, p_attempts: snapshot.attempts, p_cursor: snapshot.cursor
        }));
        if (token !== scope) return;
        if (result.error || !result.data) throw result.error || Error('Save unavailable');
        ingest(result.data, owner, snapshot);
      }
      await importOtherCourses(owner, token);
      if (token !== scope) return;
      notice = 'Practice saved to your BrainiLab account.';
    } catch {
      if (token !== scope) return;
      failed = true;
      notice = persistent ? 'Account sync is unavailable. Practice is saved in this browser.' : 'Account sync is unavailable. Practice is available during this visit.';
    } finally {
      if (token === scope) {
        token.busy = false;
        paint();
        queue();
      }
    }
  }

  function identify(session) {
    const user = session?.user;
    const next = user && user.is_anonymous !== true && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(user.id) ? user.id : 'guest';
    if (identityReady && next === actor) return;
    const first = !identityReady;
    identityReady = true;
    actor = next;
    scope = {};
    failed = false;
    notice = '';
    if (first && actor !== 'guest') {
      for (const [id, item] of early) {
        const current = get(key(id));
        const merged = id === 'cursor' ? latestCursor(cursor(current), item) : mergeAttempt(attempt(current, id), item);
        put(key(id), {...merged, pending: true});
      }
    }
    early.clear();
    paint();
    if (actor !== 'guest') void sync(scope);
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

  async function connect() {
    if (connecting) return;
    connecting = true;
    try {
      if (!window.BrainiBackendAuth?.getClient) {
        if (!window.BRAINI_SUPABASE) await loadScript('/assets/js/supabase-config.js');
        const endpoint = new URL(window.BRAINI_SUPABASE.url);
        sessionKey = 'sb-' + endpoint.hostname.split('.')[0] + '-auth-token';
        if (!get(sessionKey)) { identify(null); return; }
        if (!window.supabase) await loadScript('/assets/js/vendor/supabase-js-2.119.2.js');
        await loadScript('/assets/js/supabase-auth.js');
      }
      const client = authClient || window.BrainiBackendAuth?.getClient?.();
      if (!client) { identify(null); return; }
      if (!authClient) {
        accountClient = client;
        authClient = client;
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
      failed = true;
      notice = persistent ? 'Account sync is unavailable. Practice is saved in this browser.' : 'Account sync is unavailable. Practice is available during this visit.';
      paint();
    } finally {
      connecting = false;
    }
  }

  function reconnect() {
    if (actor !== 'guest' && accountClient && !scope.busy) void sync(scope);
    else if (actor === 'guest' && (failed || !authClient)) void connect();
  }

  window.BrainiAcademyPractice = {
    read: readAttempt,
    save: saveAttempt,
    storageMessage,
    subscribe(listener) { subscribers.add(listener); }
  };
  retry?.addEventListener('click', reconnect);
  window.addEventListener('online', reconnect);
  window.addEventListener('hashchange', trackLesson);
  window.addEventListener('storage', event => {
    if (sessionKey && (event.key === sessionKey || event.key === null) && !authClient) { void connect(); return; }
    if (event.key === null || event.key === legacyOwnerKey || event.key?.startsWith(key('')) ||
        (actor === 'guest' && !get(legacyOwnerKey) && event.key?.startsWith(legacy))) {
      paint();
      queue();
    }
  });
  if (status) {
    trackLesson();
    paint();
    void connect();
  }
})();
