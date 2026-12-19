import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {JSDOM} from 'jsdom';
import {digitalSkillsHub,digitalSkillsCourses} from '../lib/digital-skills.js';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const checkKeyPattern = /^(?:applied|review-[1-9][0-9]*)-v[1-9][0-9]*$/;
const assetPath = 'assets/data/academy-catalog-practice.json';

function readCourse(html, slug) {
  const {window} = new JSDOM(html);
  try {
    const mains = window.document.querySelectorAll('main[data-practice-course]');
    if (mains.length !== 1 || mains[0].dataset.practiceCourse !== slug) throw Error(`Missing course marker: ${slug}`);
    const main = mains[0];
    const lessons = [...main.querySelectorAll('article.lesson')];
    const seen = new Set();
    let checkCount = 0;
    const records = lessons.map(lesson => {
      const {id} = lesson;
      if (!slugPattern.test(id) || seen.has(id)) throw Error(`Invalid or duplicate Academy lesson: ${slug}/${id}`);
      seen.add(id);

      const keys = new Set();
      const checks = [...lesson.querySelectorAll('[data-academy-check]')].map(block => {
        const key = block.dataset.academyCheck;
        const answer = block.dataset.checkAnswer;
        const options = block.querySelectorAll(':scope > ol > li').length;
        const correct = Number(answer);
        if (!checkKeyPattern.test(key) || keys.has(key) || options !== 3 || !/^[0-2]$/.test(answer)) {
          throw Error(`Invalid or duplicate Academy check: ${slug}/${id}/${key}`);
        }
        keys.add(key);
        return {key,correct,options};
      });
      if (checks.filter(check => check.key.startsWith('applied-')).length !== 1 || checks.length < 2) {
        throw Error(`Missing applied or review check: ${slug}/${id}`);
      }
      checkCount += checks.length;
      return {id,checks};
    });
    if (records.length === 0 || checkCount !== main.querySelectorAll('[data-academy-check]').length) {
      throw Error(`Missing or unassigned Academy lessons or checks: ${slug}`);
    }
    const activityIds = new Set();
    const activities = [...main.querySelectorAll('article.work-session, section#capstone')].map(activity => {
      const {id} = activity;
      const title = activity.querySelector(id === 'capstone' ? 'h2' : 'h4')?.textContent.trim();
      if ((!id.startsWith('work-') && id !== 'capstone') || !slugPattern.test(id) || activityIds.has(id) || !title) {
        throw Error(`Invalid or duplicate Academy activity: ${slug}/${id}`);
      }
      activityIds.add(id);

      const stepKeys = new Set();
      const steps = [...activity.querySelectorAll('.work-guide-steps > li[data-workshop-step]')].map(step => {
        const key = step.dataset.workshopStep;
        if (!/^s[0-9]{2}$/.test(key) || stepKeys.has(key) || step.id !== `${id}-step-${key}` ||
            window.document.getElementById(step.id) !== step) {
          throw Error(`Invalid or duplicate Academy activity step: ${slug}/${id}/${key}`);
        }
        stepKeys.add(key);
        return key;
      });
      if (!steps.length) throw Error(`Missing Academy activity steps: ${slug}/${id}`);
      return {id,title,steps};
    });
    if (activities.length < 2 || activities.at(-1)?.id !== 'capstone' ||
        activities.reduce((count, activity) => count + activity.steps.length, 0) !== main.querySelectorAll('[data-workshop-step]').length) {
      throw Error(`Missing or unassigned Academy activities or steps: ${slug}`);
    }
    return {lessons: records, activities};
  } finally {
    window.close();
  }
}

export async function buildAcademyCatalog(output) {
  const courses = Object.create(null);
  const activities = Object.create(null);
  for (const route of digitalSkillsCourses) {
    const slug = route.slice(digitalSkillsHub.length, -1);
    if (!slugPattern.test(slug) || route !== `${digitalSkillsHub}${slug}/` || Object.hasOwn(courses, slug)) {
      throw Error(`Invalid or duplicate Academy route: ${route}`);
    }
    const file = join(output, route.slice(1), 'index.html');
    const course = readCourse(await readFile(file, 'utf8'), slug);
    courses[slug] = course.lessons;
    activities[slug] = course.activities;
  }
  const target = join(output, assetPath);
  await mkdir(dirname(target), {recursive:true});
  await writeFile(target, JSON.stringify({courses,activities})+'\n');
}
