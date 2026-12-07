import type { BookLesson } from './textbook.ts';

// Student-facing notation only. IDs anchor the edition and Chinese anchors guard polyphonic 儿.
// Do not edit corpus fingerprints, audio alignment, or unrelated independent ér in 女儿/儿子.
const corrections: Readonly<Record<string, readonly [string, string, string]>> = {
  'textbook-l09-text-2-line-03': ['哪儿', 'nǎ ér', 'nǎr'],
  'textbook-l10-text-3-line-05': ['那儿', 'nà ér', 'nàr'],
  'textbook-l12-text-3-line-04': ['一点儿', 'diǎn ér', 'diǎnr'],
  'textbook-l15-text-1-line-04': ['吃点儿', 'diǎn ér', 'diǎnr'],
  'textbook-l15-text-2-line-01': ['去哪儿', 'nǎ ér', 'nǎr'],
  'textbook-l15-text-2-line-03': ['好玩儿', 'wán ér', 'wánr'],
  'textbook-l13-text-3-line-02': ['一斤饺子', 'yī jīn jiǎo zi', 'yì jīn jiǎozi'],
};

export function projectClassroomPinyin(lesson: BookLesson): BookLesson {
  if (![9, 10, 12, 13, 15].includes(lesson.id)) return lesson;
  return { ...lesson, scenes: lesson.scenes.map(scene => ({ ...scene, lines: scene.lines.map(line => {
    const fix = corrections[line.id];
    return fix && line.zh.includes(fix[0]) && line.py.includes(fix[1])
      ? { ...line, py: line.py.replace(fix[1], fix[2]) } : line;
  }) })) };
}
