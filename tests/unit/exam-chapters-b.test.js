// The chapters of the exam course, checked by the rules their authors work with (scripts/exam-lint.mjs): domain 3, whose networks take longest to build.
// In two files, so that they run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bank, CONTENTS } from '../../src/exam/index.js';
import { lint } from '../../scripts/lib/exam-lint.mjs';

const only = CONTENTS.filter(c => c.items.length && c.id[0] === '3').map(c => c.id);
for (const report of lint(bank, { only, drills: 400 })) test(`chapter ${report.obj} ${report.title} follows the rules`, () => assert.deepEqual(report.bad, []));
