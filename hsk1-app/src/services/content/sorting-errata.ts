import type { SortQuestion } from './homework.ts';
import type { Homework30Question } from './homework30.ts';

const id = 'hw30-v1-l13-sort-05';
const historic = 'c290cfd98ac4805c606cf90ddaf6aa5982e7c0d6c2dd9d79863c84b482abebb8';
const revised = 'c239821b47f648a0a67b0a8beb32e8b05495a1b6660eb93dd39b2566c631797b';
const previousRevision = '303fec8ad0d48daa61159a7c257eb20ebba2f241da6620788b8d6060e143bcf6';
const newRevision = 'ff08189dab359d19b03d14d6b2f94fb3338bec2852cde79405d3891bbafa3a64';
const original = '这个小店卖面包和鸡蛋。';
const alternate = '这个小店卖鸡蛋和面包。';
/** The signed source bank stays immutable. Grading changes are a versioned
 * overlay. The canonical hash is independently recalculated in the tests. */
export function currentSortingRule(q: SortQuestion): SortQuestion {
  if (q.id !== id || q.fingerprint !== historic) return q;
  const source = q as SortQuestion & { provenance: Record<string, unknown> };
  return Object.assign({}, source, { answers: [original, alternate], fingerprint: revised,
    provenance: { ...source.provenance, revisionFingerprint: newRevision } });
}
/** Historic first/latest/history must be verified by their original exact key. */
export function homework30AtFingerprint(q: Homework30Question, stored: unknown): Homework30Question {
  if (q.kind !== 'sort' || q.id !== id || q.fingerprint !== revised || stored !== historic) return q;
  const source = q as SortQuestion & { provenance: Record<string, unknown> };
  return Object.assign({}, source, { answers: [original], fingerprint: historic,
    provenance: { ...source.provenance, revisionFingerprint: previousRevision } });
}
