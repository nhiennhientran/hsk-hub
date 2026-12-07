import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getHomework30Bank, homework30Audio } from '../src/services/content/homework30.ts';
import { createExerciseCatalogue } from '../src/domain/exercises/catalogue.ts';
import { exerciseAudio } from '../src/services/content/exercises.ts';

const read = name => JSON.parse(readFileSync(new URL('../content/' + name + '.json', import.meta.url), 'utf8'));
const original = read('homework30-bank'), live = getHomework30Bank();
const legacy = read('legacy-exercises'), catalogue = createExerciseCatalogue(legacy, read('stage2-bank').lessons);
const base = 'https://example.org/course-engine/';
const ids = ['l03-listening-03','l10-listening-01','l13-listening-05','l14-listening-02','l14-listening-03'];

test('only the five recording errata change, in both entry points, without changing grading/history identities', () => {
  for (const [i, lesson] of live.entries()) {
    const raw = original.lessons[i];
    for (const k of Object.keys(raw).filter(k=>k !== 'listening')) {
      if(k==='sort' && raw.lesson===13) {
        // One separately versioned grading erratum, not an audio mutation.
        assert.deepEqual(lesson.sort.slice(0,4),raw.sort.slice(0,4));
        assert.deepEqual(lesson.sort[4].answers,[raw.sort[4].answers[0],'这个小店卖鸡蛋和面包。']);
      } else assert.deepEqual(lesson[k],raw[k]);
    }
    for (const [j,q] of lesson.listening.entries()) {
      const id=q.id.slice('hw30-v1-'.length), old=raw.listening[j], other=catalogue.tasks.get('legacy:'+id);
      const oldOther=legacy.tasks.find(t=>t.id===other.id);
      assert.equal(q.answer,old.answer); assert.equal(q.fingerprint,old.fingerprint);
      assert.equal(other.answer,oldOther.answer); assert.equal(other.fingerprint,oldOther.fingerprint);
      if(!ids.includes(id)) { assert.deepEqual(q,old); assert.deepEqual(other,oldOther); }
      for(const k of ['audio','transcript','pinyin','options']) assert.deepEqual(q[k],other[k],id+':'+k);
      const a=homework30Audio(q,base), b=exerciseAudio(catalogue,other.id,base);
      for(const k of ['url','start','end']) assert.equal(a[k],b[k]);
    }
  }
});
test('three reviewed cuts coincide with the correct textbook utterances; two callbacks preserve the recorded words',()=>{
  const timing=read('media-references').textbookSegments.text;
  const text=read('textbook').lessons;
  for(const [n,j,scene,line] of [[3,3,2,1],[14,2,2,1],[14,3,2,2]]){
    const q=live[n-1].listening[j-1]; assert.deepEqual([q.audio.start,q.audio.end],timing[q.audio.track][line]);
    assert.equal(q.transcript,text[n-1].scenes[scene-1].lines[line].zh);
  }
  const a=live[9].listening[0], b=live[12].listening[4];
  assert.equal(a.transcript,'请问，有杯子吗？'); assert.match(a.pinyin,/^Qǐngwèn/);
  assert.equal(a.options[a.answer],'Xin hỏi, ở đây có cốc không?');assert.ok(a.options.every(x=>x.startsWith('Xin hỏi,')));
  assert.equal(b.transcript,'请给我一杯茶吧。'); assert.match(b.pinyin,/^Qǐng gěi/);
  assert.equal(b.options[b.answer],'Xin cho tôi một tách trà nhé.');
});
