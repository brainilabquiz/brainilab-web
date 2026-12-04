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
    return records;
  } finally {
    window.close();
  }
}

export async function buildAcademyCatalog(output) {
  const courses = Object.create(null);
  for (const route of digitalSkillsCourses) {
    const slug = route.slice(digitalSkillsHub.length, -1);
    if (!slugPattern.test(slug) || route !== `${digitalSkillsHub}${slug}/` || Object.hasOwn(courses, slug)) {
      throw Error(`Invalid or duplicate Academy route: ${route}`);
    }
    const file = join(output, route.slice(1), 'index.html');
    courses[slug] = readCourse(await readFile(file, 'utf8'), slug);
  }
  const target = join(output, assetPath);
  await mkdir(dirname(target), {recursive:true});
  await writeFile(target, JSON.stringify({courses})+'\n');
}
