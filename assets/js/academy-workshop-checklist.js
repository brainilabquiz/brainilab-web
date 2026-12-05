(() => {
  const course = document.querySelector('[data-practice-course]');
  const account = window.BrainiAcademyAccount;
  const panels = [...(course?.querySelectorAll('.work-guide') ?? [])];
  if (!account || !panels.length) return;

  const slug = course.dataset.practiceCourse;
  const outline = course.querySelector('details[data-reader-outline]');
  const outlineLinks = new Map([...outline?.querySelectorAll('[data-workshop-outline]') ?? []]
    .map(link => [link.dataset.workshopOutline, link]));
  const practice = course.querySelector('[data-course-practice]');
  const overview = practice && {
    view: practice.closest('[data-reader-default]'),
    totals: practice.querySelector('[data-course-practice-totals]'),
    sessions: practice.querySelector('[data-course-practice-sessions]'),
    project: practice.querySelector('[data-course-practice-project]'),
    status: practice.querySelector('[data-course-practice-status]'),
    action: practice.querySelector('[data-course-practice-action]'),
    actionLabel: practice.querySelector('[data-course-practice-label]'),
    actionName: practice.querySelector('[data-course-practice-name]'),
    projectLink: practice.querySelector('[data-course-practice-project-link]')
  };
  const prefix = 'braini.academy.workshop.v1:';
  const guestOwnerKey = prefix + 'guest-owner';
  const cache = new Map();
  const checklists = [];
  let scope;
  let accountUnavailable = false;
  let persistent = true;

  const courseKey = owner => `${prefix}${owner}:${slug}:`;
  const stepKey = (owner, id) => courseKey(owner) + id;

  function read(key) {
    if (cache.has(key)) return cache.get(key);
    try { return account.readStored(key); }
    catch { persistent = false; return null; }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      cache.delete(key);
    } catch {
      persistent = false;
      cache.set(key, value);
    }
  }

  function record(value) {
    return typeof value?.done === 'boolean' && Number.isSafeInteger(value.at) && value.at >= 0
      ? {done: value.done, at: value.at} : null;
  }

  function readStep(owner, id) {
    return read(stepKey(owner, id));
  }

  function pending(owner) {
    const steps = {};
    for (const {items} of checklists) {
      for (const {id} of items) {
        const local = readStep(owner, id);
        const value = local?.pending && record(local);
        if (value) steps[id] = value;
      }
    }
    return steps;
  }

  function needsSync(owner) {
    if (outline?.open) return true;
    const fragment = location.hash.slice(1).split(':~:', 1)[0];
    if (overview && !fragment) return true;
    let target;
    try { target = document.getElementById(decodeURIComponent(fragment)); }
    catch { /* A malformed fragment does not identify a workshop. */ }
    return !!(target && overview?.view?.contains(target)) || !!target?.closest('.work-sessions, #capstone') ||
      Object.keys(pending(owner)).length > 0;
  }

  function status() {
    const retained = persistent ? 'Changes are saved in this browser.' : 'Changes are kept during this visit.';
    if (accountUnavailable || scope?.failed) return 'Couldn’t sync steps. ' + retained;
    if (!scope?.loaded) return 'Loading your saved steps…';
    if (scope.owner === 'guest') return persistent ? 'Steps saved in this browser.' : 'Steps are kept during this visit.';
    if (Object.keys(pending(scope.owner)).length) return 'Saving steps…';
    return 'Steps saved to your BrainiLab account.';
  }

  function paint() {
    const owner = scope?.owner;
    const ready = scope?.loaded || scope?.failed || accountUnavailable;
    const message = status();
    const showRetry = scope?.failed || accountUnavailable;
    const activities = [];
    for (const checklist of checklists) {
      let done = 0;
      let lastEdited = -1;
      let firstPending = -1;
      for (const [index, {id, input}] of checklist.items.entries()) {
        const saved = owner && record(readStep(owner, id));
        if (saved) lastEdited = Math.max(lastEdited, saved.at);
        input.checked = saved?.done === true;
        input.disabled = !ready;
        if (input.checked) done++;
        else if (firstPending < 0) firstPending = index;
      }
      const count = `${done} of ${checklist.items.length} steps done`;
      if (checklist.count.textContent !== count) checklist.count.textContent = count;
      if (checklist.status.textContent !== message) checklist.status.textContent = message;
      checklist.count.hidden = !ready;
      checklist.status.hidden = false;
      checklist.signIn.hidden = owner !== 'guest';
      if (!showRetry && document.activeElement === checklist.retry) {
        checklist.status.tabIndex = -1;
        checklist.status.focus({preventScroll: true});
      }
      checklist.retry.hidden = !showRetry;
      const progress = {count, lastEdited, firstPending};
      paintOutline(checklist, ready && lastEdited >= 0, progress);
      activities.push({checklist, ...progress});
    }
    if (overview) paintOverview(ready, showRetry, activities);
  }

  function paintOutline(checklist, visible, {count, firstPending}) {
    const entry = checklist.outlineEntry;
    if (!entry) return;
    const {badge, primary, resume, title} = entry;
    const complete = visible && firstPending < 0;
    const label = complete ? 'Completed' : count;
    if (badge.textContent !== label) badge.textContent = label;
    badge.hidden = !visible;
    badge.toggleAttribute('data-complete', complete);
    const target = visible && checklist.items[firstPending]?.step.id;
    if (!target) {
      if (!resume.hidden) {
        if (document.activeElement === resume) primary.focus({preventScroll: true});
        resume.setAttribute('href', primary.getAttribute('href'));
        resume.removeAttribute('aria-label');
        resume.textContent = 'Continue';
        resume.hidden = true;
      }
      return;
    }
    const instruction = 'Continue at step ' + (firstPending + 1);
    if (resume.textContent !== instruction) resume.textContent = instruction;
    resume.setAttribute('href', '#' + target);
    resume.setAttribute('aria-label', instruction + ' in ' + title);
    resume.hidden = false;
  }

  function paintOverview(ready, failed, activities) {
    const workshops = activities.filter(({checklist}) => checklist.activity.id !== 'capstone');
    const project = activities.find(({checklist}) => checklist.activity.id === 'capstone');
    const cached = activities.some(activity => activity.lastEdited >= 0);
    const showTotals = ready && (!failed || cached);
    const note = !ready ? 'Loading your saved practice…' : failed
      ? (cached ? 'Couldn’t sync practice. Showing marks from this browser.' : 'Couldn’t load your saved practice.') : '';
    if (overview.status.textContent !== note) overview.status.textContent = note;
    overview.status.hidden = !note;
    overview.totals.hidden = !showTotals;
    const completeCount = workshops.filter(activity => activity.firstPending < 0).length;
    overview.sessions.textContent = showTotals ? `${completeCount} of ${workshops.length} complete` : '';
    const projectComplete = showTotals && project.firstPending < 0;
    overview.project.textContent = !showTotals ? '' : projectComplete ? 'Completed'
      : project.lastEdited < 0 ? 'Not started' : project.count;

    // Keep working on the most recently edited unfinished activity. Untouched activities follow course order.
    const next = showTotals ? activities.reduce((selected, activity) =>
      activity.firstPending >= 0 && (!selected || activity.lastEdited > selected.lastEdited) ? activity : selected, null)
      : workshops[0];
    const resuming = showTotals && next && next.lastEdited >= 0;
    const destination = resuming ? next.checklist.items[next.firstPending].step.id : next?.checklist.activity.id;
    const label = resuming ? `Continue at step ${next.firstPending + 1}` : destination === 'capstone'
      ? 'Open final project' : showTotals && completeCount ? 'Open next work session' : 'Open first work session';
    overview.actionLabel.textContent = label;
    overview.actionName.textContent = showTotals && next ? next.checklist.title || '' : '';
    overview.actionName.hidden = !overview.actionName.textContent;
    overview.action.setAttribute('href', '#' + (destination || workshops[0].checklist.activity.id));
    overview.projectLink.textContent = projectComplete ? 'Review final project' : 'Open final project';
    const active = document.activeElement;
    overview.action.hidden = !destination;
    overview.projectLink.hidden = destination === 'capstone';
    if (overview.action.hidden && active === overview.action) overview.projectLink.focus();
    if (overview.projectLink.hidden && active === overview.projectLink) overview.action.focus();
  }

  function ingest(owner, remote) {
    for (const {items} of checklists) {
      for (const {id} of items) {
        const cloud = record(remote[id]);
        if (!cloud) continue;
        const local = readStep(owner, id);
        // A later edit wins. At exactly equal times, restore the unchecked state.
        const localWins = record(local) &&
          (local.at > cloud.at || (local.at === cloud.at && !local.done && cloud.done));
        if (localWins) continue;
        if (local?.pending || local?.done !== cloud.done || local?.at !== cloud.at) {
          write(stepKey(owner, id), cloud);
        }
      }
    }
  }

  function importGuest(owner) {
    if (!read(guestOwnerKey)) write(guestOwnerKey, owner);
    const marker = courseKey(owner) + 'guest-imported';
    if (read(guestOwnerKey) !== owner || read(marker)) return;
    for (const {items} of checklists) {
      for (const {id} of items) {
        if (readStep('guest', id)?.done === true && !readStep(owner, id)) {
          write(stepKey(owner, id), {done: true, at: 0, pending: true});
        }
      }
    }
    write(marker, true);
  }

  function queue() {
    if (!scope?.client || scope.owner === 'guest' || !scope.loaded || scope.busy || scope.failed || accountUnavailable) return;
    if (Object.keys(pending(scope.owner)).length) void sync(scope);
  }

  async function sync(token, refresh = false) {
    const {owner, client} = token;
    if (!client || owner === 'guest' || token.busy || accountUnavailable) return;
    token.busy = true;
    token.failed = false;
    paint();
    try {
      if (!token.loaded || refresh) {
        const query = client.from('digital_skills_workshop_progress').select('steps')
          .eq('account_id', owner).eq('course_slug', slug).maybeSingle();
        const result = await account.bounded(query);
        if (token !== scope) return;
        if (result.error) throw result.error;
        ingest(owner, result.data?.steps || {});
        importGuest(owner);
        token.loaded = true;
        token.lastRead = Date.now();
        paint();
      }
      const snapshot = pending(owner);
      if (Object.keys(snapshot).length) {
        const result = await account.bounded(client.rpc('merge_digital_skills_workshop_progress', {
          p_account: owner, p_course: slug, p_steps: snapshot
        }));
        if (token !== scope) return;
        const saved = result.data?.steps;
        if (result.error || !saved || !Object.keys(snapshot).every(id => record(saved[id]))) {
          throw result.error || Error('Could not confirm all steps were saved');
        }
        ingest(owner, saved);
      }
    } catch {
      if (token === scope) token.failed = true;
    } finally {
      if (token === scope) {
        token.busy = false;
        paint();
        queue();
      }
    }
  }

  function save(id, done) {
    const owner = scope.owner;
    const previous = record(readStep(owner, id));
    const at = Math.max(Date.now(), (previous?.at ?? 0) + 1);
    write(stepKey(owner, id), {done, at, pending: owner !== 'guest'});
    paint();
    queue();
  }

  function identify(owner, client) {
    const recovered = accountUnavailable;
    accountUnavailable = false;
    if (scope?.owner === owner && scope.client === client) {
      if (recovered && owner !== 'guest' && needsSync(owner)) void sync(scope, true);
      else if (recovered) paint();
      return;
    }
    scope = {owner, client, loaded: owner === 'guest', lastRead: 0, busy: false, failed: false};
    paint();
    if (owner !== 'guest' && needsSync(owner)) void sync(scope);
  }

  function unavailable() {
    accountUnavailable = true;
    scope ??= {owner: 'guest', loaded: true};
    paint();
  }

  function refresh(urgent = false) {
    if (accountUnavailable) {
      if (urgent) void connect();
      return;
    }
    if (scope && scope.owner !== 'guest' && needsSync(scope.owner) && (urgent || Date.now() - scope.lastRead >= 1500)) {
      void sync(scope, true);
    }
  }

  for (const panel of panels) {
    const activity = panel.closest('.work-session[id], #capstone');
    const items = [...panel.querySelectorAll('.work-guide-steps > li[data-workshop-step]')].map(step => {
      const id = activity.id + ':' + step.dataset.workshopStep;
      const label = document.createElement('label');
      const input = document.createElement('input');
      const instructions = document.createElement('span');
      label.className = 'workshop-step-label';
      input.type = 'checkbox';
      input.dataset.workshopToggle = '';
      input.disabled = true;
      instructions.append(...step.childNodes);
      label.append(input, instructions);
      step.append(label);
      input.addEventListener('change', () => save(id, input.checked));
      return {id, input, step};
    });
    const primary = outlineLinks.get(activity.id);
    const badge = primary?.querySelector('[data-workshop-outline-status]');
    const resume = primary?.nextElementSibling;
    const outlineEntry = badge && resume?.dataset.workshopOutlineResume === activity.id
      ? {badge, primary, resume, title: primary.textContent.trim()} : null;
    const retry = panel.querySelector('[data-workshop-retry]');
    retry.addEventListener('click', () => refresh(true));
    const title = activity.querySelector('h2, h4')?.textContent.trim();
    checklists.push({activity, title, items, outlineEntry, retry, count: panel.querySelector('[data-workshop-count]'),
      status: panel.querySelector('[data-workshop-sync]'), signIn: panel.querySelector('[data-workshop-sign-in]')});
  }
  const connect = account.watch(identify, unavailable, read);
  paint();
  if (!scope) void connect();
  window.addEventListener('online', () => refresh(true));
  window.addEventListener('focus', () => refresh());
  window.addEventListener('hashchange', () => refresh());
  outline?.addEventListener('toggle', () => { if (outline.open) refresh(); });
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(true); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('storage', event => {
    if (scope && (event.key === null || event.key?.startsWith(courseKey(scope.owner)))) {
      paint();
      queue();
    }
  });
})();
