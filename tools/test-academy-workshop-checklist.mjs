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

for (const [path, html] of contents) {
  const {window} = new JSDOM(html);
  try {
    const course = window.document.querySelector('[data-practice-course]');
    const guides = [...course.querySelectorAll('.work-guide')];
    const activities = new Set();
    assert.equal(guides.length, 9, path);
    for (const guide of guides) {
      const {id} = guide.closest('.work-session[id], #capstone');
      assert.match(id, /^(capstone|work-[a-z0-9]+(?:-[a-z0-9]+)*)$/);
      assert(!activities.has(id), 'Duplicate activity ' + path + '#' + id);
      activities.add(id);
      const orderedSteps = guide.querySelector('ol.work-guide-steps');
      const steps = [...orderedSteps.children];
      assert(steps.length >= 4 && steps.length <= 6, id);
      assert(!orderedSteps.closest('[hidden]'), id);
      assert.equal(orderedSteps.querySelector('input'), null, id);
      for (const [index, step] of steps.entries()) {
        assert.equal(step.tagName, 'LI', id);
        assert.equal(step.dataset.workshopStep, 's' + String(index + 1).padStart(2, '0'), id);
        assert(step.textContent.trim(), id);
      }
    }
    assert(activities.has('capstone'), path);
    guideCount += guides.length;
  } finally {
    window.close();
  }
}
assert.equal(guideCount, 45);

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
        async maybeSingle() { return {data: {steps: server}}; }
      };
    },
    rpc(name, payload) {
      assert.equal(name, 'merge_digital_skills_workshop_progress');
      assert.equal(payload.p_account, owner);
      assert.equal(payload.p_course, slug);
      return new Promise(resolve => requests.push({steps: structuredClone(payload.p_steps), resolve}));
    }
  };
  window.BrainiBackendAuth = {getClient: () => client};
  window.eval(accountController);
  window.eval(checklistController);
  await setImmediate();
  const [uncheck, check] = activity.querySelectorAll('input[data-workshop-toggle]');
  assert.equal(uncheck.type, 'checkbox');
  assert(uncheck.labels[0].textContent.trim());
  assert.equal(uncheck.disabled, false, 'An already loaded checklist stays usable while a queued save is in flight');
  assert.equal(uncheck.checked, false);
  assert.equal(check.checked, true);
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
} finally {
  window.close();
}

console.log('PASS Academy workshop checklists: 45 accessible ordered guides with stable step keys, stale response protection and retry.');
