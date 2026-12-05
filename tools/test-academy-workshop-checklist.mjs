import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate} from 'node:timers/promises';
import {JSDOM} from 'jsdom';
import {digitalSkillsCourses} from '../lib/digital-skills.js';

const origin = 'https://brainilabgames.com';
const contents = digitalSkillsCourses.map(path => [path, readFileSync('dist' + path + 'index.html', 'utf8')]);
const accountController = readFileSync('assets/js/academy-practice-account.js', 'utf8');
const checklistController = readFileSync('assets/js/academy-workshop-checklist.js', 'utf8');
let guideCount = 0;
let stepCount = 0;

for (const [path, html] of contents) {
  const {window} = new JSDOM(html);
  try {
    const course = window.document.querySelector('[data-practice-course]');
    const outline = course.querySelector('details[data-reader-outline]');
    const summary = course.querySelector('[data-course-practice]');
    const summaryAction = summary.querySelector('a[data-course-practice-action]');
    const projectLink = summary.querySelector('a[data-course-practice-project-link]');
    const firstWorkshop = course.querySelector('.work-session[id]');
    assert(!summaryAction.closest('[hidden]'), path);
    assert.equal(summaryAction.getAttribute('href'), '#' + firstWorkshop.id, path);
    assert(summaryAction.querySelector('[data-course-practice-label]').textContent.trim(), path);
    assert(summaryAction.querySelector('[data-course-practice-name]'), path);
    assert(summary.querySelector('[data-course-practice-totals]').hidden, path);
    assert(!projectLink.closest('[hidden]'), path);
    assert.equal(projectLink.getAttribute('href'), '#capstone', path);
    const guides = [...course.querySelectorAll('.work-guide')];
    const activities = new Set();
    const stepAnchors = new Set();
    assert.equal(guides.length, 9, path);
    assert.equal(outline.querySelectorAll('a[data-workshop-outline]').length, guides.length, path);
    assert.equal(outline.querySelectorAll('a[data-workshop-outline-resume]').length, guides.length, path);
    for (const guide of guides) {
      const activity = guide.closest('.work-session[id], #capstone');
      const {id} = activity;
      assert.match(id, /^(capstone|work-[a-z0-9]+(?:-[a-z0-9]+)*)$/);
      assert(!activities.has(id), 'Duplicate activity ' + path + '#' + id);
      activities.add(id);
      const primary = outline.querySelector('a[data-workshop-outline="' + id + '"]');
      const resume = outline.querySelector('a[data-workshop-outline-resume="' + id + '"]');
      assert.equal(primary.getAttribute('href'), '#' + id, id);
      assert.equal(window.document.getElementById(primary.hash.slice(1)), activity, id);
      assert(!primary.closest('[hidden]'), id);
      assert(primary.textContent.trim(), id);
      assert(primary.querySelector('[data-workshop-outline-status]').hidden, id);
      assert.equal(resume.parentElement, primary.parentElement, id);
      assert.equal(resume.getAttribute('href'), '#' + id, id);
      assert(resume.hidden, id);
      const orderedSteps = guide.querySelector('ol.work-guide-steps');
      const steps = [...orderedSteps.children];
      assert(steps.length >= 4 && steps.length <= 6, id);
      assert(!orderedSteps.closest('[hidden]'), id);
      assert.equal(orderedSteps.querySelector('input'), null, id);
      for (const [index, step] of steps.entries()) {
        assert.equal(step.tagName, 'LI', id);
        assert.equal(step.dataset.workshopStep, 's' + String(index + 1).padStart(2, '0'), id);
        assert.equal(step.id, id + '-step-' + step.dataset.workshopStep);
        assert(!stepAnchors.has(step.id), step.id);
        assert.deepEqual([...window.document.querySelectorAll('#' + step.id)], [step], step.id);
        stepAnchors.add(step.id);
        assert(step.textContent.trim(), id);
      }
    }
    assert(activities.has('capstone'), path);
    guideCount += guides.length;
    stepCount += stepAnchors.size;
  } finally {
    window.close();
  }
}
assert.equal(guideCount, 45);
assert.equal(stepCount, 233);

function outlineState(document, activity, done, next) {
  const {id} = activity;
  const steps = [...activity.querySelectorAll('li[data-workshop-step]')];
  const primary = document.querySelector('a[data-workshop-outline="' + id + '"]');
  const status = primary.querySelector('[data-workshop-outline-status]');
  const resume = document.querySelector('a[data-workshop-outline-resume="' + id + '"]');
  const untouched = done === 0 && next === undefined;
  assert.equal(primary.getAttribute('href'), '#' + id);
  assert.equal(status.hidden, untouched, id);
  assert.equal(status.hasAttribute('data-complete'), done === steps.length, id);
  if (!untouched) assert.equal(status.textContent.trim(), done === steps.length ? 'Completed' : done + ' of ' + steps.length + ' steps done', id);
  assert.equal(resume.hidden, next === undefined, id);
  if (next !== undefined) {
    const action = 'Continue at step ' + next;
    const title = [...primary.childNodes].filter(node => node !== status)
      .map(node => node.textContent).join('').trim();
    assert(resume.textContent.trim().startsWith(action), id);
    assert((resume.getAttribute('aria-label') || resume.textContent).includes(title), id);
    assert.equal(resume.getAttribute('href'), '#' + steps[next - 1].id, id);
    assert.equal(document.getElementById(resume.hash.slice(1)), steps[next - 1], id);
  }
}

function connectChecklist(window, owner, slug, read, merge) {
  const client = {
    auth: {
      onAuthStateChange() {},
      async getSession() { return {data: {session: {user: {id: owner, is_anonymous: false}}}}; }
    },
    from(table) {
      assert.equal(table, 'digital_skills_workshop_progress');
      return {
        select(column) { assert.equal(column, 'steps'); return this; },
        eq(column, value) { assert.equal(value, {account_id: owner, course_slug: slug}[column]); return this; },
        async maybeSingle() { return {data: {steps: await read()}}; }
      };
    },
    rpc(name, payload) {
      assert.equal(name, 'merge_digital_skills_workshop_progress');
      assert.equal(payload.p_account, owner);
      assert.equal(payload.p_course, slug);
      return merge(structuredClone(payload.p_steps));
    }
  };
  window.BrainiBackendAuth = {getClient: () => client};
  window.eval(accountController);
  window.eval(checklistController);
}

const [path, html] = contents[0];
const {window} = new JSDOM(html, {url: origin + path, runScripts: 'outside-only'});
try {
  const {document, localStorage} = window;
  const owner = '10000000-0000-0000-0000-000000000001';
  const slug = document.querySelector('[data-practice-course]').dataset.practiceCourse;
  const activity = document.querySelector('.work-session[id]');
  const [cleanStep, pendingStep] = [...activity.querySelectorAll('[data-workshop-step]')]
    .map(step => activity.id + ':' + step.dataset.workshopStep);
  const cleanUncheck = {done: false, at: 200};
  const pendingCheck = {done: true, at: 150};
  const olderCheck = {done: true, at: 100};
  const key = id => 'braini.academy.workshop.v1:' + owner + ':' + slug + ':' + id;
  const stored = id => JSON.parse(localStorage.getItem(key(id)));
  localStorage.setItem(key(cleanStep), JSON.stringify(cleanUncheck));
  localStorage.setItem(key(pendingStep), JSON.stringify({...pendingCheck, pending: true}));

  const requests = [];
  let server = {[cleanStep]: olderCheck};
  connectChecklist(window, owner, slug, () => server,
    steps => new Promise(resolve => requests.push({steps, resolve})));
  await setImmediate();
  const [uncheck, check] = activity.querySelectorAll('input[data-workshop-toggle]');
  assert.equal(uncheck.type, 'checkbox');
  assert(uncheck.labels[0].textContent.trim());
  assert.equal(uncheck.disabled, false, 'An already loaded checklist stays usable while a queued save is in flight');
  assert.equal(uncheck.checked, false);
  assert.equal(check.checked, true);
  outlineState(document, activity, 1, 1);
  assert.deepEqual(stored(cleanStep), cleanUncheck);
  assert.deepEqual(requests.map(request => request.steps), [{[pendingStep]: pendingCheck}]);

  server = {...server, [pendingStep]: pendingCheck};
  requests[0].resolve({data: {steps: server}});
  await setImmediate();
  assert.equal(uncheck.disabled, false);
  assert.equal(uncheck.checked, false, 'An older same-owner response must preserve a clean newer uncheck');
  assert.equal(check.checked, true);
  assert.deepEqual(stored(cleanStep), cleanUncheck);
  assert.deepEqual(stored(pendingStep), pendingCheck);
  assert.equal(requests.length, 1, 'A clean mark does not queue another RPC');

  check.click();
  assert.equal(check.checked, false);
  const {pending, ...newUncheck} = stored(pendingStep);
  assert.equal(pending, true);
  assert.equal(newUncheck.done, false);
  assert(newUncheck.at > pendingCheck.at);
  requests[1].resolve({error: Error('Offline')});
  await setImmediate();
  const retry = activity.querySelector('[data-workshop-retry]');
  assert.equal(retry.hidden, false);
  assert.equal(stored(pendingStep).pending, true);
  retry.click();
  await setImmediate();
  assert.deepEqual(requests[2].steps, {[pendingStep]: newUncheck});
  requests[2].resolve({data: {steps: {...server, [pendingStep]: newUncheck}}});
  await setImmediate();
  assert.deepEqual(stored(pendingStep), newUncheck);
  assert.equal(check.checked, false);
  assert.equal(retry.hidden, true);
  assert.equal(requests.length, 3);
  outlineState(document, activity, 0, 1);
} finally {
  window.close();
}

const reopened = new JSDOM(html, {url: origin + path, runScripts: 'outside-only'});
try {
  const {document, localStorage} = reopened.window;
  const course = document.querySelector('[data-practice-course]');
  const outline = course.querySelector('details[data-reader-outline]');
  const workshop = course.querySelector('.work-session[id]');
  const capstone = course.querySelector('#capstone');
  const keysFor = activity => [...activity.querySelectorAll('li[data-workshop-step]')]
    .map(step => activity.id + ':' + step.dataset.workshopStep);
  const [first, , third] = keysFor(workshop);
  const capstoneKeys = keysFor(capstone);
  const owner = '10000000-0000-0000-0000-000000000001';
  const slug = course.dataset.practiceCourse;
  const lesson = course.querySelector('article.lesson');
  reopened.window.history.replaceState(null, '', '#' + lesson.id);
  course.dataset.readerActive = 'lesson';
  const lessonKey = 'braini.academy.sync.v1:' + owner + ':' + slug + ':' + lesson.id + ':applied-v1';
  const savedLesson = '{"choice":0,"checked":true,"passed":true,"at":30}';
  localStorage.setItem(lessonKey, savedLesson);

  const checked = {done: true, at: 110};
  let server = Object.fromEntries([first, third, ...capstoneKeys].map(id => [id, checked]));
  let reads = 0;
  const writes = [];
  connectChecklist(reopened.window, owner, slug, () => {
    reads++;
    return server;
  }, async steps => {
    writes.push(steps);
    server = {...server, ...steps};
    return {data: {steps: server}};
  });
  await setImmediate();
  assert.equal(reopened.window.location.hash, '#' + lesson.id);
  assert(!outline.open);
  assert.equal(reads, 0, 'A closed outline needs no workshop read');
  outlineState(document, workshop, 0);
  outlineState(document, capstone, 0);

  const toggled = new Promise(resolve => outline.addEventListener('toggle', resolve, {once: true}));
  outline.open = true;
  await toggled;
  await setImmediate();
  assert.equal(reads, 1, 'Opening the outline restores the account state without a workshop fragment');
  assert.equal(writes.length, 0);
  outlineState(document, workshop, 2, 2);
  outlineState(document, capstone, capstoneKeys.length);

  const capstoneInput = capstone.querySelector('input[data-workshop-toggle]');
  assert.equal(capstoneInput.checked, true);
  capstoneInput.click();
  await setImmediate();
  outlineState(document, capstone, capstoneKeys.length - 1, 1);
  assert.deepEqual(Object.keys(writes[0]), [capstoneKeys[0]]);
  assert.equal(writes[0][capstoneKeys[0]].done, false);
  capstoneInput.click();
  await setImmediate();
  outlineState(document, capstone, capstoneKeys.length);
  assert.deepEqual(Object.keys(writes[1]), [capstoneKeys[0]]);
  assert.equal(writes[1][capstoneKeys[0]].done, true);
  assert.equal(writes.length, 2);
  assert.equal(localStorage.getItem(lessonKey), savedLesson);
} finally {
  reopened.window.close();
}

const overview = new JSDOM(html, {url: origin + path, runScripts: 'outside-only'});
try {
  const {document, localStorage} = overview.window;
  const course = document.querySelector('[data-practice-course]');
  const summary = course.querySelector('[data-course-practice]');
  const totals = summary.querySelector('[data-course-practice-totals]');
  const action = summary.querySelector('a[data-course-practice-action]');
  const label = action.querySelector('[data-course-practice-label]');
  const name = action.querySelector('[data-course-practice-name]');
  const projectLink = summary.querySelector('a[data-course-practice-project-link]');
  const workshops = [...course.querySelectorAll('.work-session[id]')];
  const [first, second, third] = workshops;
  const project = course.querySelector('#capstone');
  const steps = activity => [...activity.querySelectorAll('li[data-workshop-step]')];
  const stepKey = (activity, index) => activity.id + ':' + steps(activity)[index].dataset.workshopStep;
  const complete = (activity, at) => Object.fromEntries(steps(activity).map((_, index) =>
    [stepKey(activity, index), {done: true, at}]));

  function summaryState(done, projectStatus, target, activity, continuing = false) {
    assert.equal(totals.hidden, false);
    assert.equal(summary.querySelector('[data-course-practice-sessions]').textContent.trim(), done + ' of 8 complete');
    assert.equal(summary.querySelector('[data-course-practice-project]').textContent.trim(), projectStatus);
    assert.equal(action.hidden, !target);
    assert.equal(projectLink.hidden, target === project);
    assert.equal(projectLink.getAttribute('href'), '#capstone');
    if (projectStatus === 'Completed') assert.equal(projectLink.textContent.trim(), 'Review final project');
    if (!target) return;
    assert.equal(action.getAttribute('href'), '#' + target.id);
    assert.equal(document.getElementById(action.hash.slice(1)), target);
    if (continuing) assert.equal(label.textContent.trim(), 'Continue at step ' + (steps(activity).indexOf(target) + 1));
    else assert.match(label.textContent.trim(), /open|start/i);
    const title = activity.querySelector('h2, h4').textContent.trim();
    assert.equal(name.textContent.trim(), title);
  }

  const owner = '10000000-0000-0000-0000-000000000001';
  const slug = course.dataset.practiceCourse;
  const lessonKey = 'braini.academy.sync.v1:' + owner + ':' + slug + ':' + course.querySelector('article.lesson').id + ':applied-v1';
  localStorage.setItem(lessonKey, '{"choice":0,"checked":true,"passed":true,"at":30}');
  const savedLesson = localStorage.getItem(lessonKey);
  course.dataset.readerActive = 'overview';
  let releaseRead;
  const initialRead = new Promise(resolve => { releaseRead = resolve; });
  let reads = 0;
  let server = {};
  connectChecklist(overview.window, owner, slug, () => ++reads === 1 ? initialRead : server,
    () => assert.fail('Restoring an overview must not write checklist progress'));
  await setImmediate();
  assert.equal(reads, 1, 'Visible overview initiates a read before any outline interaction');
  assert(totals.hidden, 'Unresolved account data must not display false zero totals');
  assert.equal(action.getAttribute('href'), '#' + first.id);
  releaseRead(server);
  await setImmediate();
  summaryState(0, 'Not started', first, first);

  async function restore(newSteps) {
    server = {...server, ...newSteps};
    overview.window.dispatchEvent(new overview.window.Event('online'));
    await setImmediate();
  }

  await restore({
    [stepKey(first, 0)]: {done: true, at: 120},
    [stepKey(second, 2)]: {done: true, at: 110},
    [stepKey(second, 1)]: {done: false, at: 220},
    ...complete(third, 400)
  });
  summaryState(1, 'Not started', steps(second)[0], second, true);

  await restore(Object.assign({}, ...workshops.map(activity => complete(activity, 500))));
  summaryState(8, 'Not started', project, project);

  await restore({[stepKey(project, 1)]: {done: true, at: 510}});
  summaryState(8, '1 of ' + steps(project).length + ' steps done', steps(project)[0], project, true);

  await restore(complete(project, 520));
  summaryState(8, 'Completed');
  assert.equal(localStorage.getItem(lessonKey), savedLesson);
  assert(Object.keys(localStorage).every(key => key === lessonKey || key.startsWith('braini.academy.workshop.v1:')));
} finally {
  overview.window.close();
}

console.log('PASS Academy workshop checklists: 45 guides and 233 anchors, outline and overview resume, stale response protection and retry.');
