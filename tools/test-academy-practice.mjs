import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {digitalSkillsCourses} from '../lib/digital-skills.js';

const controller = readFileSync('assets/js/academy-practice.js', 'utf8');
const syncController = readFileSync('assets/js/academy-practice-sync.js', 'utf8');
const accountController = readFileSync('assets/js/academy-practice-account.js', 'utf8');
const tidy = text => text.replace(/\s+/g, ' ').trim();
const origin = 'https://brainilabgames.com';
const contents = new Map(digitalSkillsCourses.map(path => [path, readFileSync('dist' + path + 'index.html', 'utf8')]));
let applied = 0;
let reviewed = 0;

for (const [path,html] of contents) {
  const dom = new JSDOM(html);
  try {
    const document = dom.window.document;
    const lessons = [...document.querySelectorAll('article.lesson')];
    assert.equal(lessons.length, 16, path);
    for (const lesson of lessons) {
      const checks = [...lesson.querySelectorAll('[data-academy-check]')];
      assert.equal(checks.filter(check => check.dataset.academyCheck === 'applied-v1').length, 1, lesson.id);
      assert(checks.length >= 2, lesson.id);
      assert.equal(new Set(checks.map(check => check.dataset.academyCheck)).size, checks.length, lesson.id);
      for (const check of checks) {
        const options = [...check.querySelectorAll(':scope > ol > li')].map(option => tidy(option.textContent));
        const originalAnswer = tidy(check.querySelector(':scope > details p strong').textContent);
        assert.equal(options[Number(check.dataset.checkAnswer)], originalAnswer, lesson.id);
        assert(check.querySelector(':scope > details > p:last-child').textContent.trim(), lesson.id);
        if (check.dataset.academyCheck === 'applied-v1') applied++;
        else reviewed++;
      }
    }
  } finally {
    dom.window.close();
  }
}
assert.equal(applied, 80);
assert.equal(reviewed, 81);

const path = digitalSkillsCourses[0];
const legacyKey = 'brainilab.mock.v1';
const legacy = '{"progress":{"complete":true},"xp":640}';

function open(storage = [[legacyKey, legacy]], failStorage = false) {
  const dom = new JSDOM(contents.get(path), {url: origin + path, runScripts: 'outside-only'});
  const {window} = dom;
  for (const [key,value] of storage) window.localStorage.setItem(key,value);
  if (failStorage) {
    const setItem = window.Storage.prototype.setItem;
    window.Storage.prototype.setItem = function(key, value) {
      if (key.startsWith('braini.academy.sync.v1:')) throw new window.DOMException('Storage full', 'QuotaExceededError');
      setItem.call(this, key, value);
    };
  }
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.document.querySelector('[data-academy-sync-status]').remove();
  window.eval(accountController);
  window.eval(syncController);
  window.eval(controller);
  return dom;
}

function choose(dom, check, offset) {
  const answer = Number(check.dataset.checkAnswer);
  const radios = [...check.querySelectorAll('input[type="radio"]')];
  if (offset !== null) radios[(answer + offset) % radios.length].click();
  const form = check.querySelector('form');
  const event = new dom.window.Event('submit', {bubbles:true, cancelable:true});
  assert.equal(form.dispatchEvent(event), false);
  return form.querySelector('[role="status"]').dataset.checkResult;
}

for (const failStorage of [false,true]) {
  const dom = open(undefined, failStorage);
  const {document,localStorage} = dom.window;
  try {
    const [practice, review] = document.querySelector('article.lesson').querySelectorAll('[data-check-ready]');
    const meter = document.querySelector('[data-practice-progress] progress');
    assert.equal(choose(dom,practice,null),'missing');
    assert.equal(choose(dom,practice,1),'incorrect');
    assert.equal(meter.value,0);
    assert.equal(choose(dom,practice,0),'correct');
    assert.equal(meter.value,0);
    assert.equal(choose(dom,review,0),'correct');
    assert.equal(meter.value,1);
    assert.equal(choose(dom,practice,1),'incorrect');
    assert.equal(meter.value,1);
    assert.equal(localStorage.getItem(legacyKey),legacy);
    assert(Object.keys(localStorage).filter(key=>key!==legacyKey).every(key=>key.startsWith('braini.academy.sync.v1:')));
    if (failStorage) {
      assert.match(document.querySelector('[data-practice-storage]').textContent,/during this visit/);
      continue;
    }
    const fresh = open(Object.entries(localStorage));
    try {
      const page = fresh.window.document;
      assert.equal(page.querySelector('[data-practice-progress] progress').value,1);
      assert.equal(page.querySelector('.practice [role="status"]').dataset.checkResult,'incorrect');
      assert.equal(page.querySelector('.questions [role="status"]').dataset.checkResult,'correct');
      assert.equal(fresh.window.localStorage.getItem(legacyKey),legacy);
    } finally {
      fresh.window.close();
    }
  } finally {
    dom.window.close();
  }
}
const firstLesson = new JSDOM(contents.get(path));
const lesson = firstLesson.window.document.querySelector('article.lesson');
const courseSlug = firstLesson.window.document.querySelector('[data-practice-course]').dataset.practiceCourse;
const firstCheck = lesson.querySelector('[data-academy-check]');
const oldKey = 'braini.academy.practice.v1:' + courseSlug + ':' + lesson.id + ':' + firstCheck.dataset.academyCheck;
const oldCorrect = Number(firstCheck.dataset.checkAnswer);
firstLesson.window.close();
const migrated = open([[oldKey, JSON.stringify({choice:oldCorrect,checked:true})],[oldKey + ':passed','1']]);
try {
  assert.equal(migrated.window.document.querySelector('.practice [role="status"]').dataset.checkResult,'correct');
  assert.equal(migrated.window.localStorage.getItem(oldKey + ':passed'),'1');
} finally {
  migrated.window.close();
}
console.log('PASS Academy practice: 161 keyed checks, immediate responses, retry, restore, legacy answers, blocked storage and untouched player progress.');
