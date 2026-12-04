import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../assets/js/academy-practice-account.js', import.meta.url), 'utf8');
const window = {};
runInNewContext(source, {window}, {filename:'academy-practice-account.js'});
const {resumeIndex,lessonState} = window.BrainiAcademyAccount;
assert.equal(typeof resumeIndex, 'function');

const lesson = (id, completed = false, attempted = completed) => Object.freeze({id,completed,attempted});
const untouched = Object.freeze([lesson('one'), lesson('two'), lesson('three')]);
const skipped = Object.freeze([lesson('one', true), lesson('two'), lesson('three', true), lesson('four'), lesson('five', false, true)]);
const forwardFallback = Object.freeze([lesson('one'), lesson('two', true), lesson('three', true), lesson('four'), lesson('five')]);
const wrapping = Object.freeze([lesson('one', true), lesson('two'), lesson('three', true), lesson('four', true)]);
const finished = Object.freeze([lesson('one', true), lesson('two', true)]);

assert.equal(resumeIndex([], ''), -1, 'a course without lessons has no resume target');
assert.equal(resumeIndex(untouched), 0, 'a new learner starts at the first lesson');
assert.equal(resumeIndex(untouched, 'retired-lesson'), 0, 'a retired cursor with no attempts starts at the first lesson');
assert.equal(resumeIndex(forwardFallback, 'one'), 0, 'the first lesson is a valid saved cursor');
assert.equal(resumeIndex(forwardFallback, undefined), 3, 'a completed highest attempt advances before considering earlier gaps');
assert.equal(resumeIndex(skipped, 'two'), 1, 'a valid open lesson cursor wins over later recorded attempts');
assert.equal(resumeIndex(skipped, 'three'), 3, 'a completed cursor advances before considering earlier gaps');
assert.equal(resumeIndex(skipped, 'one'), 1, 'a completed cursor chooses the first later gap, even if a later lesson was attempted');
assert.equal(resumeIndex(skipped, ''), 4, 'without a cursor, the highest attempted lesson provides the active position');
assert.equal(resumeIndex(skipped, 'retired-lesson'), 4, 'a retired cursor falls back to the highest attempted lesson');
assert.equal(resumeIndex(wrapping, 'four'), 1, 'a completed final cursor wraps to the earliest unfinished lesson');
assert.equal(resumeIndex(wrapping, null), 1, 'a completed highest attempt also wraps to the earliest unfinished lesson');
assert.equal(resumeIndex(finished, ''), -1, 'a completed course has no resume target without a cursor');
assert.equal(resumeIndex(finished, 'one'), -1, 'a completed course has no resume target with a valid cursor');

assert.equal(lessonState('no-checks', []).completed, false);
assert.equal(lessonState('no-checks', []).attempted, false);
const passed = {passed:true};
const latestRetry = {passed:true,choice:1,checked:true};
const partial = lessonState('three-checks', [passed, null, passed]);
assert.equal(partial.attempted, true);
assert.equal(partial.completed, false);
assert.equal(lessonState('three-checks', [passed,latestRetry,passed]).completed, true);

console.log('PASS Academy resume: new progress, saved cursor, retired cursor, attempted fallback, forward and wrap order, and completion.');
