/** Presentation/recording errata for the shared legacy and 30-question exercise
 * authorities. Keep the immutable imported bank, answer indexing, fingerprint,
 * official Vietnamese baselines and existing students' grading history intact.
 * The homework and comprehensive-practice aliases play the same source media. */
interface AudioPrompt {
  readonly id: string;
  readonly audio?: { readonly track: string; readonly start: number; readonly end: number };
  readonly options: readonly string[];
}

export function reviewedListeningPrompt<T extends AudioPrompt>(question: T): T {
  if (!question.audio) return question;
  const match = /^(?:hw30-v1-|legacy:)(l\d{2}-listening-\d{2})$/.exec(question.id);
  if (!match) return question;
  switch (match[1]) {
    // Official MP3 3-3: 0.204–1.650 asks 这是谁; only the next utterance
    // translates the marked option. Do not give both speakers a single gloss.
    case 'l03-listening-03':
      return { ...question, audio: { track: '3-3', start: 1.750, end: 3.873 } };
    case 'l10-listening-01':
      return { ...question, transcript: '请问，有杯子吗？', pinyin: 'Qǐngwèn, yǒu bēizi ma?',
        options: question.options.map(text => text.replace(/^Xin chào,/, 'Xin hỏi,')) };
    case 'l13-listening-05':
      return { ...question, transcript: '请给我一杯茶吧。', pinyin: 'Qǐng gěi wǒ yì bēi chá ba.',
        options: question.options.map(text => text === 'Cho tôi một tách trà nhé.' ? 'Xin cho tôi một tách trà nhé.' : text) };
    // Original track 14-3: the old boundaries started one spoken turn too late.
    case 'l14-listening-02':
      return { ...question, audio: { track: '14-3', start: 7.600, end: 9.550 } };
    case 'l14-listening-03':
      return { ...question, audio: { track: '14-3', start: 9.600, end: 12.150 } };
    default:
      return question;
  }
}
