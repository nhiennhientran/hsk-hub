import { withVocabularySearch } from './vocabulary-engine-exceptions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import homework from '../src/domain/homework/engine.js';
import practice from '../src/domain/practice/engine.js';
import { createCompatibility, LEGACY_KEYS } from '../src/services/storage/compatibility.ts';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const text = name => readFileSync(new URL(`./fixtures/migration/${name}.json`, import.meta.url), 'utf8');
const fixture = name => JSON.parse(text(name));
const copy = value => JSON.parse(JSON.stringify(value));
const bank = json('../content/stage2-bank.json');
const catalog = json('../content/stage3-catalog.json');
const book = json('../content/textbook.json');
const compatibility = createCompatibility(bank, catalog, book);
const at = 1790812800000;
const raw = () => ({ ...fixture('reading-shared'), ...fixture('navigation'),
  [homework.KEY]: text('stage2'), [`${homework.KEY}_recovery`]: text('stage2-recovery'),
  [practice.KEY]: text('stage3'), [`${practice.KEY}_previous`]: text('stage3-previous') });
const migrated = () => compatibility.migrate(raw(), at).data;

// This equivalence check makes future changes to rule behavior explicit; it is not a copied grading test.
test('domain rules match pinned bodies except approved navigation, search and listening-size changes', () => {
  const manifest = json('../src/domain/provenance.json');
  for (const item of manifest.engines) {
    const source = readFileSync(new URL(`../../${item.source}`, import.meta.url), 'utf8');
    assert.equal(createHash('sha256').update(source).digest('hex'), item.sha256);
    const start = source.indexOf("  'use strict';", source.indexOf('})(typeof window')) + "  'use strict';\n".length;
    let expected = source.slice(start, source.lastIndexOf('\n});')).replace(/^  return \{/m, '  export default {');
    if (item.module === 'src/domain/homework/engine.js') {
      // Pin only the three consequences of the previously approved free-entry rule:
      // entering a part, validating past standalone submissions, and restoring them.
      const allowed = [
        [`    if (kind === 'choice' || kind === 'listening') return true;
    const position = PATH.indexOf(kind);
    return position > 0 && PATH.slice(0, position).every(previous =>
      state.lessons[id]?.[previous]?.completed === true && !!state.lessons[id][previous].first);`, '    return true;'],
        [`    for (const [lesson, row] of Object.entries(state.lessons)) {
      for (const kind of PATH) {
        if (row[kind]?.first && !canOpen(state, lesson, kind)) fail('Thứ tự hoàn thành bài tập không hợp lệ.');
      }
    }
`, ''],
        [`    for (const [lesson, row] of Object.entries(state.lessons)) {
      const target = row.sort;
      if (target?.first && !canOpen(state, lesson, 'sort')) {
        target.first = null; target.latest = null; target.attempt = null;
        target.completed = false; target.history = [];
        const label = lesson + ':sort';
        migration.heldGroups.push(label);
        migration.restoredGroups = migration.restoredGroups.filter(item => item !== label);
      }
    }
`, '']
      ];
      for (const [before, after] of allowed) {
        assert.equal(expected.split(before).length - 1, 1, 'Frozen homework exception must match exactly once.');
        expected = expected.replace(before, after);
      }
    }
    if (item.module === 'src/domain/practice/engine.js') {
      expected = withVocabularySearch(expected);
      // Keep the full-body guard. Only these exact approved differences are allowed;
      // listening gates, scheduling calculations and every other validation stay pinned.
      const changes = [
        ["    if (!['all', 'wrong'].includes(mode) || typeof shuffle !== 'boolean') fail('INVALID_OPTIONS', 'Kiểu luyện nghe không hợp lệ.');", "    const limit = options.limit ?? 'all';\n    if (!['all', 5, 10].includes(limit)) fail('INVALID_OPTIONS', 'Số câu nghe cần là 5, 10 hoặc tất cả.');\n    if (!['all', 'wrong'].includes(mode) || typeof shuffle !== 'boolean') fail('INVALID_OPTIONS', 'Kiểu luyện nghe không hợp lệ.');"],
        ["    if (shuffle) ids = shuffled(ids, random);\n    const optionOrders", "    if (shuffle) ids = shuffled(ids, random);\n    if (limit !== 'all') ids = ids.slice(0, limit);\n    const optionOrders"],
        ["const session = {id: sequenceId(state, 'listen', now), lessons: selected, mode, questionIds: ids,", "const session = {id: sequenceId(state, 'listen', now), lessons: selected, mode, ...(limit !== 'all' ? {limit} : {}), questionIds: ids,"],
        ["      if (source.mode === 'all' && !sameSet(ids, allIds)) fail('INVALID_SESSION', 'Lượt nghe thiếu câu của các bài đã chọn.');", "      const limit = source.limit ?? 'all';\n      if (!['all', 5, 10].includes(limit) || (limit !== 'all' && ids.length > limit)) fail('INVALID_SESSION', 'Số câu trong lượt nghe không hợp lệ.');\n      if (source.mode === 'all' && (limit === 'all' ? !sameSet(ids, allIds) : ids.length !== Math.min(limit, allIds.length))) fail('INVALID_SESSION', 'Lượt nghe thiếu câu của các bài đã chọn.');"],
        ["state.listening.session = {...common, mode: source.mode, questionIds: ids.slice(),", "state.listening.session = {...common, mode: source.mode, ...(limit !== 'all' ? {limit} : {}), questionIds: ids.slice(),"],
        ["    if (review.senseIds.slice(0, position).some(id => !own(review.ratings, id))) fail('RATING_REQUIRED', 'Hãy tự đánh giá thẻ hiện tại trước khi chuyển tiếp.');", '    // Browsing does not reveal, rate, complete, or reschedule any card.'],
        ["    const {review, id} = currentReview(state);\n    if (!own(review.ratings, id)) fail('RATING_REQUIRED', 'Hãy tự đánh giá thẻ hiện tại trước khi chuyển tiếp.');", '    const {review} = currentReview(state);'],
        ["      if (ids.slice(0, common.position).some(id => !own(ratings, id))) fail('INVALID_SESSION', 'Lượt ôn đã bỏ qua thẻ chưa tự đánh giá.');\n", ''],
        ["? ratings[ids.at(-1)].at : null", '? Math.max(...ids.map(id => ratings[id].at)) : null'],
      ];
      changes.push(["      if (source.mode === 'all' && (limit === 'all' ? !sameSet(ids, allIds) : ids.length !== Math.min(limit, allIds.length))) fail('INVALID_SESSION', 'Lượt nghe thiếu câu của các bài đã chọn.');", "      let resetScope;\n      if (source.resetScope !== undefined) {\n        const witness = source.resetScope;\n        if (!record(witness) || Object.keys(witness).some(key => !['lessons', 'questionIds', 'removedLessons'].includes(key))) fail('INVALID_SESSION', 'Phạm vi đặt lại lượt nghe không hợp lệ.');\n        const originalLessons = lessons(witness.lessons), removedLessons = lessons(witness.removedLessons), originalIds = witness.questionIds;\n        if (!same(originalLessons, witness.lessons) || !same(removedLessons, witness.removedLessons) || !removedLessons.length ||\n            removedLessons.some(id => !originalLessons.includes(id)) || !Array.isArray(originalIds) || new Set(originalIds).size !== originalIds.length ||\n            originalIds.some(id => !index.questions.has(id) || !originalLessons.includes(index.questions.get(id).q.lesson))) fail('INVALID_SESSION', 'Nguồn lượt nghe trước đặt lại không hợp lệ.');\n        const originalAll = catalog.listening.filter(q => originalLessons.includes(q.lesson)).map(q => q.id);\n        if (limit !== 'all' && originalIds.length > limit) fail('INVALID_SESSION', 'Lượt nghe gốc vượt số câu đã chọn.');\n        if (source.mode === 'all' && (limit === 'all' ? !sameSet(originalIds, originalAll) : originalIds.length !== Math.min(limit, originalAll.length))) fail('INVALID_SESSION', 'Lượt nghe gốc thiếu câu.');\n        const remainingLessons = originalLessons.filter(id => !removedLessons.includes(id));\n        const remainingIds = originalIds.filter(id => remainingLessons.includes(index.questions.get(id).q.lesson));\n        if (!same(selected, remainingLessons) || !same(ids, remainingIds)) fail('INVALID_SESSION', 'Lượt nghe đặt lại không giữ đúng câu ngoài phạm vi.');\n        resetScope = {lessons: originalLessons, questionIds: originalIds.slice(), removedLessons};\n      } else if (source.mode === 'all' && (limit === 'all' ? !sameSet(ids, allIds) : ids.length !== Math.min(limit, allIds.length))) fail('INVALID_SESSION', 'Lượt nghe thiếu câu của các bài đã chọn.');"], ["state.listening.session = {...common, mode: source.mode, ...(limit !== 'all' ? {limit} : {}), questionIds: ids.slice(),", "state.listening.session = {...common, mode: source.mode, ...(limit !== 'all' ? {limit} : {}), ...(resetScope ? {resetScope} : {}), questionIds: ids.slice(),"]);
      for (const [before, after] of changes) {
        assert.equal(expected.split(before).length - 1, 1, `Approved difference must match exactly once: ${before}`);
        expected = expected.replace(before, after);
      }
    }
    const output = readFileSync(new URL(`../${item.module}`, import.meta.url), 'utf8');
    assert.equal(output.slice(output.indexOf(' */\n') + 4).trimEnd(), expected.trimEnd());
    assert.equal(/window\.|module\.exports|localStorage|document\./.test(expected), false);
  }
  assert.equal(homework.MAX_BACKUP_BYTES, 192 * 1024 * 1024);
  assert.equal(practice.MAX_BACKUP_BYTES, 4 * 1024 * 1024);
});

test('legacy homework permits valid standalone parts but still rejects invalid routes and states', () => {
  const clean=homework.blank();
  for (const lesson of [1,7,15]) for (const kind of ['choice','sort','translation'])
    assert.equal(homework.canOpen(clean,lesson,kind),true);
  for (const id of [0,16,1.5,'13x']) assert.equal(homework.canOpen(clean,id,'sort'),false);
  for (const state of [null,{}, {...clean,app:'other'}, {...clean,schema:-1}, {...clean,lessons:null}])
    assert.equal(homework.canOpen(state,13,'sort'),false);
  assert.equal(homework.canOpen(clean,13,'unknown'),false);
  assert.deepEqual(clean.lessons,{});
});

test('real nonempty old records retain reading, first/latest, submitted translations, redo drafts and recovery raw', () => {
  const input = raw(), result = compatibility.migrate(input, at), state = result.data;
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(state.reading.lessons, fixture('reading-shared').hsk1_ranteacher_progress_v1 ?
    JSON.parse(fixture('reading-shared').hsk1_ranteacher_progress_v1) : {});
  const original = fixture('stage2');
  for (const id of ['1', '15']) for (const kind of ['choice', 'sort', 'translation']) {
    const group = state.homework.lessons[id][kind], old = original.lessons[id][kind];
    assert.deepEqual(group.first, old.first); assert.deepEqual(group.latest, old.latest);
    assert.deepEqual(group.history, old.history); assert.deepEqual(group.draft, old.draft);
    assert.equal(group.completed, true);
  }
  const translation = state.homework.lessons['15'].translation;
  assert.equal(translation.attempt, null);
  assert.notDeepEqual(translation.draft, translation.latest.answers);
  assert.ok(Object.values(translation.latest.answers).some(value => value.includes('\n') && value.length > 1200));
  assert.deepEqual(state.legacyRaw, input);
  assert.equal(state.navigation.feature, 'homework'); assert.equal(state.navigation.lesson, 10);
  assert.equal(state.navigation.part, 'translation');
  assert.deepEqual(compatibility.summary(state), {
    readingVisited: 2, readingCompleted: 1, masteredWords: 2, homeworkSubmitted: 30,
    automaticSubmitted: 20, automaticFirstCorrect: 0, automaticLatestCorrect: 20, manualSubmitted: 10,
    homework30Submitted: 0, homework30FirstCorrect: 0, homework30LatestCorrect: 0, homework30ManualSubmitted: 0,
    listeningSubmitted: 1, listeningFirstCorrect: 0, listeningLatestCorrect: 1, scheduledSenses: 3, legacySources: 9, exerciseSubmitted: 0, exerciseDrafts: 0,
  });
});

test('shared records of other HSK levels stay byte-for-byte in raw and never become HSK1 progress', () => {
  const input = raw(), data = compatibility.migrate(input, at).data;
  assert.ok(Object.keys(JSON.parse(input.hsk_module_progress_v1)).some(key => !key.startsWith('hsk1:')));
  assert.ok(Object.keys(data.reading.modules).every(key => key.startsWith('hsk1:')));
  assert.equal(data.legacyRaw.hsk_module_progress_v1, input.hsk_module_progress_v1);
  const state = compatibility.migrate({ hsk_recent_lesson_v1: JSON.stringify({ code: 'hsk2', id: 7, sec: 'text' }) }, at).data;
  assert.equal(state.navigation, null);
});

test('stage2 takes precedence; corrupt main does not silently activate stage1, learning or recovery', () => {
  const input = { ...raw(), [homework.STEP1_KEY]: text('stage1-default'), [homework.LEGACY_KEY]: text('learning-v2') };
  assert.equal(compatibility.migrate(input, at).data.homework.profile.name, fixture('stage2').profile.name);
  input[homework.KEY] = '{ invalid';
  const result = compatibility.migrate(input, at);
  assert.deepEqual(result.data.homework.lessons, {});
  assert.ok(result.warnings.some(value => value.includes(homework.KEY) && value.includes('Bản gốc')));
  assert.deepEqual(result.data.legacyRaw, input);
  assert.ok(Object.keys(result.data.practice.listening.records).length > 0);
});

test('stage1 app missing or explicit migrates only lesson3 and avoids a new nested archive copy', () => {
  for (const name of ['stage1-default', 'stage1-explicit']) {
    const result = compatibility.migrate({ [homework.STEP1_KEY]: text(name) }, at);
    assert.deepEqual(result.warnings, []); assert.deepEqual(Object.keys(result.data.homework.lessons), ['3']);
    assert.equal(compatibility.summary(result.data).homeworkSubmitted, 15);
    assert.equal(result.data.legacyRaw[homework.STEP1_KEY], text(name));
    assert.equal('step1' in result.data.homework.archive, false);
    assert.equal(result.data.homework.lessons['3'].translation.attempt, null);
    assert.notDeepEqual(result.data.homework.lessons['3'].translation.draft, result.data.homework.lessons['3'].translation.latest.answers);
  }
  const invalid = fixture('stage1-default'); invalid.lessons['1'] = invalid.lessons['3'];
  assert.throws(() => compatibility.importLegacy(invalid, compatibility.blank(), at));
});

function identity(q) {
  return JSON.stringify([q.id, q.kind, q.prompt || '', q.stem || '', q.meaning || '', q.options || [], q.tokens || [],
    q.answer ?? null, q.answers || [], q.assessment || 'automatic', q.transcript || '', q.audio || null]);
}
test('legacy compatibility verifies actual original identities rather than trusting same-ID flags', () => {
  const manifest = json('../src/domain/homework/legacy-identities.json');
  const source = readFileSync(new URL(`../../${manifest.source}`, import.meta.url), 'utf8');
  assert.equal(createHash('sha256').update(source).digest('hex'), manifest.sha256);
  const context = { window: {} }; vm.runInNewContext(source, context);
  const previous = context.window.HSK1_NEW_BANK.flatMap(row => ['choice', 'sort', 'listening'].flatMap(kind => row[kind] || []));
  for (const [id, value] of Object.entries(manifest.identities)) assert.equal(identity(previous.find(q => q.id === id)), value);
  const marked = bank.lessons.flatMap(row => ['choice', 'sort', 'listening'].flatMap(kind => row[kind] || [])).filter(q => q.legacyCompatible);
  assert.equal(marked.length, 10);
  assert.equal(marked.filter(q => identity(q) === manifest.identities[q.id]).length, 8);
  const result = compatibility.migrate({ [homework.LEGACY_KEY]: text('learning-v2') }, at);
  assert.equal(compatibility.summary(result.data).homeworkSubmitted, 0);
  assert.ok(Object.keys(result.data.homework.lessons['3'].choice.draft).length > 0);
  assert.ok(Object.keys(result.data.homework.lessons['3'].sort.draft).length > 0);
  assert.equal(result.data.homework.lessons['3'].choice.first, null);
  assert.equal(result.data.homework.lessons['3'].sort.first, null);
  assert.equal('translation' in (result.data.homework.lessons['1'] || {}), false);
  assert.equal(result.data.legacyRaw[homework.LEGACY_KEY], text('learning-v2'));
  assert.equal('legacy' in result.data.homework.archive, false);
  assert.ok(result.warnings.some(value => value.includes('dịch')));
});

test('a full old L3 group with one changed identity keeps only verified partial drafts and no grade', () => {
  const context = { window: {} };
  vm.runInNewContext(readFileSync(new URL('../../new-hsk1/hsk1/learning-bank.js', import.meta.url), 'utf8'), context);
  const old = context.window.HSK1_NEW_BANK.find(row => row.lesson === 3);
  const input = fixture('learning-v2');
  for (const kind of ['choice', 'sort']) {
    const answers = Object.fromEntries(old[kind].map(q => [q.id, kind === 'choice' ? q.answer : q.tokens.map((_, index) => index)]));
    input.lessons['3'][kind].draft = answers;
    input.lessons['3'][kind].first = { answers, results: Object.fromEntries(old[kind].map(q => [q.id, true])), correct: 5, total: 5, at };
    input.lessons['3'][kind].attempt = copy(input.lessons['3'][kind].first);
  }
  const result = compatibility.importLegacy(input, compatibility.blank(), at);
  for (const kind of ['choice', 'sort']) {
    const state = result.data.homework.lessons['3'][kind];
    assert.equal(state.first, null); assert.equal(state.completed, false);
    assert.equal(Object.keys(state.draft).length, 4);
    assert.equal(Object.keys(state.draft).some(id => id.endsWith('03')), false);
  }
});

test('listening and vocabulary state restore real sessions, unsubmitted choices, rating queues and distinct senses', () => {
  const state = compatibility.importLegacy(text('stage3'), compatibility.blank(), at).data.practice;
  const source = fixture('stage3'); assert.deepEqual(state, source);
  assert.notDeepEqual(state.preferences.lessons, [1, 2, 3]);
  const pending = Object.values(state.listening.session.responses).find(row => row.selected !== null && row.submission === null);
  assert.ok(pending); assert.equal(pending.listenCount, 2);
  assert.ok(Object.keys(state.cards.review.ratings).length > 0);
  const ids = state.cards.review.senseIds;
  const formIds = new Map();
  for (const id of ids) {
    const item = catalog.vocabulary.find(word => word.senseId === id);
    if (!formIds.has(item.zh)) formIds.set(item.zh, new Set()); formIds.get(item.zh).add(id);
  }
  assert.ok([...formIds.values()].some(senses => senses.size > 1));
});

test('new backup import refuses changed grades, boolean results and manual scores instead of trusting them', () => {
  const original = migrated();
  const mutate = update => { const value = copy(original); update(value); assert.throws(() => compatibility.validate(value), /bị sửa/); };
  mutate(data => { data.homework.lessons['1'].choice.first.correct = 5; });
  mutate(data => { const result = data.homework.lessons['1'].sort.latest.results; result[Object.keys(result)[0]] = false; });
  mutate(data => { data.homework.lessons['15'].translation.latest.correct = 5; });
  mutate(data => { data.homework.lessons['1'].choice.completed = false; });
  mutate(data => { const record = Object.values(data.practice.listening.records)[0]; record.first.correct = true; });
  mutate(data => { const response = Object.values(data.practice.listening.session.responses).find(item => item.submission); response.submission.correct = !response.submission.correct; });
  assert.deepEqual(original, migrated());
});

test('valid old backups recompute modified grades and report the policy explicitly', () => {
  const old = fixture('stage2'); old.lessons['1'].choice.first.correct = 5;
  const result = compatibility.importLegacy(old, compatibility.blank(), at);
  assert.equal(result.data.homework.lessons['1'].choice.first.correct, 0);
  assert.ok(result.warnings.some(value => value.includes('tính lại')));
  const listen = fixture('stage3'); Object.values(listen.listening.records)[0].first.correct = true;
  const listening = compatibility.importLegacy(listen, compatibility.blank(), at);
  assert.equal(Object.values(listening.data.practice.listening.records)[0].first.correct, false);
  assert.ok(listening.warnings.some(value => value.includes('tính lại')));
});

test('wrong app/schema, unknown IDs, altered fingerprints, incomplete answers and invalid timestamps are rejected', () => {
  for (const input of [{}, { app: 'hsk2-stage2', schema: 3, lessons: {} }, { schema: 2, app: 'wrong', lessons: {} },
    { ...fixture('stage3'), schema: 2 }, { ...fixture('stage2'), schema: 4 }]) {
    assert.throws(() => compatibility.importLegacy(input, compatibility.blank(), at));
  }
  const original = migrated();
  const changes = [
    value => { value.homework.lessons['1'].choice.draft.unknown = 0; },
    value => { const fp = value.homework.lessons['1'].choice.first.questionFingerprints; fp[Object.keys(fp)[0]] = 'changed'; },
    value => { const answers = value.homework.lessons['1'].choice.latest.answers; delete answers[Object.keys(answers)[0]]; },
    value => { value.homework.lessons['1'].choice.latest.at = -1; },
    value => { value.practice.cards.schedule.unknown = Object.values(value.practice.cards.schedule)[0]; },
    value => { Object.values(value.practice.listening.records)[0].latest.fingerprint = 'changed'; },
  ];
  for (const change of changes) { const value = copy(original); change(value); assert.throws(() => compatibility.validate(value)); }
});

test('importing one legacy domain preserves every unrelated domain and original source string', () => {
  const base = migrated();
  const incoming = ` \n${text('stage1-default')}\n `;
  const result = compatibility.importLegacy(incoming, base, at);
  assert.deepEqual(result.data.reading, base.reading); assert.deepEqual(result.data.practice, base.practice);
  assert.deepEqual(result.data.navigation, base.navigation);
  assert.equal(result.data.legacyRaw[homework.STEP1_KEY], incoming);
  assert.equal(result.data.legacyRaw[homework.KEY], base.legacyRaw[homework.KEY]);
  const practiceResult = compatibility.importLegacy(text('stage3-previous'), result.data, at);
  assert.deepEqual(practiceResult.data.homework, result.data.homework);
  assert.deepEqual(base, migrated());
});

test('repeated new-format validation and migration round trips add no archive layers or identity changes', () => {
  const state = migrated();
  let next = state;
  for (let i = 0; i < 5; i++) next = compatibility.validate(JSON.parse(JSON.stringify(next)));
  assert.deepEqual(next, state);
  assert.equal(JSON.stringify(next).length, JSON.stringify(state).length);
});

test('access gates are excluded from migration and forbidden in new learning backups', () => {
  const keys = ['hsk_portal_unlocked_v2', 'hsk_site_unlocked_v1', 'hsk1_ranteacher_unlocked'];
  assert.equal(LEGACY_KEYS.length, 12);
  assert.ok(keys.every(key => !LEGACY_KEYS.includes(key)));
  const result = compatibility.migrate({ ...raw(), ...Object.fromEntries(keys.map(key => [key, '1'])) }, at);
  assert.ok(keys.every(key => !(key in result.data.legacyRaw)));
  const invalid = copy(result.data); invalid.legacyRaw.hsk_portal_unlocked_v2 = '1';
  assert.throws(() => compatibility.validate(invalid));
});

test('malformed reading or previous sources produce visible warnings while retaining source bytes', () => {
  const input = raw(); input.hsk1_ranteacher_progress_v1 = JSON.stringify({ 99: { visited: true } });
  input[`${practice.KEY}_previous`] = 'not JSON';
  const result = compatibility.migrate(input, at);
  assert.equal(result.warnings.length, 2);
  assert.equal(result.data.legacyRaw.hsk1_ranteacher_progress_v1, input.hsk1_ranteacher_progress_v1);
  assert.equal(result.data.legacyRaw[`${practice.KEY}_previous`], 'not JSON');
  assert.equal(compatibility.summary(result.data).homeworkSubmitted, 30);
});

test('clock rollback does not redefine semantic first/latest or reject an otherwise valid old record', () => {
  const data = migrated(), group = data.homework.lessons['1'].choice;
  // The latest submission remains latest by its field/history role even if the device clock moved backwards.
  const moved = group.first.at - 1;
  group.latest.at = moved; group.attempt.at = moved; group.history.at(-1).at = moved;
  const result = Object.values(data.practice.listening.records)[0];
  result.first.at = result.latest.at + 1000;
  const normalized = compatibility.validate(data);
  assert.equal(normalized.homework.lessons['1'].choice.latest.correct, 5);
  assert.equal(normalized.homework.lessons['1'].choice.first.correct, 0);
  assert.equal(Object.values(normalized.practice.listening.records)[0].latest.correct, true);
  assert.equal(Object.values(normalized.practice.listening.records)[0].first.correct, false);
});

test('old self-ratings map to active cards only with an exact unique Hanzi, pinyin and meaning identity', () => {
  const value = { schema: 2, lessons: {}, words: {
    '["大家","dàjiā","mọi người"]': { zh: '大家', lastRating: 'known', level: 2, due: at + 3 * 86400000,
      reviewedAt: at, reviews: 2, source: 'self-assessment' },
    '["老师","lǎoshī","changed meaning"]': { zh: '老师', lastRating: 'known', level: 1, due: at + 86400000,
      reviewedAt: at, reviews: 1, source: 'self-assessment' },
    '["在","zài","location"]': { zh: '在', lastRating: 'again', level: 0, due: at,
      reviewedAt: at, reviews: 4, source: 'self-assessment' },
  } };
  const raw = ` \n${JSON.stringify(value)}\n`;
  const result = compatibility.migrate({ [homework.LEGACY_KEY]: raw }, at);
  const id = catalog.vocabulary.find(item => item.zh === '大家').senseId;
  assert.deepEqual(Object.keys(result.data.practice.cards.schedule), [id]);
  assert.equal(result.data.practice.cards.schedule[id].reviewCount, 2);
  assert.equal(result.data.practice.cards.schedule[id].dueAt, value.words['["大家","dàjiā","mọi người"]'].due);
  assert.equal(result.data.practice.cards.schedule[id].lastRating, 'good');
  assert.equal(result.data.legacyRaw[homework.LEGACY_KEY], raw);
  assert.equal(result.reports[0].understood, 1); assert.equal(result.reports[0].unsupported, 2);
  assert.ok(result.warnings.some(message => message.includes('chưa xác minh')));
  assert.deepEqual(compatibility.validate(result.data), result.data);
  const retained = compatibility.importLegacy(raw, result.data, at);
  assert.deepEqual(retained.data.practice, result.data.practice, 'reimport never overwrites a current schedule');
  const ambiguous = copy(catalog);
  ambiguous.vocabulary.push({ ...ambiguous.vocabulary.find(item => item.senseId === id), id: 'another-source', senseId: 'different-sense' });
  assert.deepEqual(createCompatibility(bank, ambiguous, book).migrate({ [homework.LEGACY_KEY]: raw }, at).data.practice.cards.schedule, {});
});

test('known old again rating becomes a validated active again schedule without fabricating test scores', () => {
  const old = { schema: 2, lessons: {}, words: {
    '["大家","dàjiā","mọi người"]': { zh: '大家', lastRating: 'again', level: 0, due: at,
      reviewedAt: at, reviews: 4, source: 'self-assessment' },
  } };
  const result = compatibility.migrate({ [homework.LEGACY_KEY]: JSON.stringify(old), [homework.KEY]: text('stage2') }, at);
  const record = Object.values(result.data.practice.cards.schedule)[0];
  assert.equal(record.lastRating, 'again'); assert.equal(record.dueAt, at + 600000);
  assert.equal(compatibility.summary(result.data).listeningSubmitted, 0);
  assert.equal(compatibility.summary(result.data).homeworkSubmitted, 30);
});

test('pilot source discovery and uploaded backup retain exact bytes and expose unsupported answers without invented grades', () => {
  const pilot = { version: 1, bankVersion: '20260930-pilot9-v1', groups: {
    words: { draft: { '9-w1': 'Một người bạn' }, attempts: [{ answers: { '9-w1': 'Một người bạn', '9-w2': 'wrong' }, correct: 5 }] },
  }, words: {}, selectedLessons: [9] };
  const raw = `\n ${JSON.stringify(pilot)} `;
  for (const result of [compatibility.migrate({ hsk1_lesson9_pilot_progress_v1: raw }, at), compatibility.importLegacy(raw, compatibility.blank(), at)]) {
    assert.equal(result.data.legacyRaw.hsk1_lesson9_pilot_progress_v1, raw);
    assert.equal(result.reports[0].understood, 0); assert.equal(result.reports[0].unsupported, 2);
    assert.equal(result.reports[0].status, 'retained');
    assert.deepEqual(result.data.homework.lessons, {});
    assert.deepEqual(result.data.practice.listening.records, {});
  }
  const corrupt = compatibility.migrate({ hsk1_lesson9_pilot_progress_v1: '{broken' }, at);
  assert.equal(corrupt.reports[0].status, 'invalid');
  assert.equal(corrupt.data.legacyRaw.hsk1_lesson9_pilot_progress_v1, '{broken');
});

test('on-device discovery adds missing old lessons while preserving every existing current answer, draft and active queue', () => {
  const current = migrated();
  const firstBefore = copy(current.homework.lessons['1']);
  delete current.homework.lessons['15'];
  current.homework.profile.name = 'Current learner';
  const draftId = Object.keys(current.homework.lessons['1'].translation.draft)[0];
  current.homework.lessons['1'].translation.draft[draftId] = '这是一份新草稿。';
  current.homework.lessons['1'].translation.attempt = null;
  const unchanged = copy(current);
  const normalized = compatibility.validate(current);
  const old = fixture('stage2'); old.profile.name = 'Older learner'; old.lessons['1'].translation.draft[draftId] = 'old draft'; old.lessons['1'].translation.attempt = null;
  const result = compatibility.migrate({ [homework.KEY]: JSON.stringify(old), [practice.KEY]: text('stage3-previous') }, at, normalized);
  assert.deepEqual(result.data.homework.lessons['1'], normalized.homework.lessons['1']);
  assert.deepEqual(result.data.homework.lessons['15'], old.lessons['15']);
  assert.notDeepEqual(result.data.homework.lessons['1'], firstBefore);
  assert.deepEqual(result.data.homework.profile, normalized.homework.profile);
  assert.deepEqual(result.data.practice.listening.session, normalized.practice.listening.session);
  assert.deepEqual(result.data.practice.cards, normalized.practice.cards);
  for (const [id, value] of Object.entries(normalized.practice.listening.records)) assert.deepEqual(result.data.practice.listening.records[id], value);
  assert.deepEqual(result.data.reading, normalized.reading);
  assert.deepEqual(result.data.navigation, normalized.navigation);
  assert.ok(result.warnings.some(message => message.includes('không ghi đè')));
  assert.deepEqual(current, unchanged, 'discovery does not mutate caller data');
});

test('full original answer corpus maps 299 original-domain submissions and excludes the corrected task without scoring rewritten homework', () => {
  const context = { window: {} };
  vm.runInNewContext(readFileSync(new URL('../../new-hsk1/hsk1/learning-bank.js', import.meta.url), 'utf8'), context);
  const lessons = {};
  for (const lesson of context.window.HSK1_NEW_BANK) {
    const groups = {};
    for (const kind of ['choice', 'sort', 'translation', 'listening']) {
      const answers = Object.fromEntries(lesson[kind].map(q => [q.id, kind === 'sort' ? q.tokens.map((_, index) => index) : q.answer]));
      groups[kind] = { draft: answers, first: { answers, at, correct: 999, total: 999 }, attempt: { answers, at, correct: 999, total: 999 }, history: [{ at, correct: 999, total: 999 }] };
    }
    lessons[lesson.lesson] = groups;
  }
  const old = JSON.stringify({ schema: 2, lessons, words: {} });
  const result = compatibility.migrate({ [homework.LEGACY_KEY]: old }, at);
  assert.equal(Object.keys(result.data.exercises.records).length, 299);
  assert.equal(result.data.exercises.records['legacy:l10-listening-04'], undefined);
  assert.equal(compatibility.summary(result.data).homeworkSubmitted, 0);
  assert.equal(result.reports[0].understood, 299);
  assert.equal(result.reports[0].unsupported, 61, 'one corrected answer plus sixty score-only history records');
  assert.equal(result.data.legacyRaw[homework.LEGACY_KEY], old);
  assert.ok(result.warnings.some(message => message.includes('không có dấu vân tay')));
  const base = compatibility.validate(result.data);
  const preserved = compatibility.migrate({ [homework.LEGACY_KEY]: old }, at, base);
  assert.deepEqual(preserved.data.exercises, base.exercises);
});

test('score-only original history stays in raw and is counted unsupported, never converted into a submission', () => {
  const raw = ' {"schema":2,"lessons":{"1":{"choice":{"history":[{"at":123,"correct":5,"total":5}],"completed":true}}}} ';
  const result = compatibility.migrate({ [homework.LEGACY_KEY]: raw }, at);
  assert.deepEqual(result.data.exercises.records, {});
  assert.equal(result.reports[0].understood, 0); assert.equal(result.reports[0].unsupported, 1);
  assert.equal(result.data.legacyRaw[homework.LEGACY_KEY], raw);
  const invalid = fixture('learning-v2'); invalid.lessons['1'].choice.first.answers['l01-choice-01'] = 'different answer domain';
  assert.throws(() => compatibility.importLegacy(invalid, compatibility.blank(), at), /miền câu hỏi/);
});
