import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectClassroomPinyin } from '../src/services/content/pinyin-errata.ts';
const original = JSON.parse(readFileSync(new URL('../content/textbook.json',import.meta.url))).lessons;
const expected = new Map([
 ['09-2-03',['nǎ ér','nǎr']],['10-3-05',['nà ér','nàr']],['12-3-04',['diǎn ér','diǎnr']],
 ['15-1-04',['diǎn ér','diǎnr']],['15-2-01',['nǎ ér','nǎr']],['15-2-03',['wán ér','wánr']],
 ['13-3-02',['yī jīn jiǎo zi','yì jīn jiǎozi']],
]);
test('only six erhua lines and one sandhi line change; no word, Chinese/VI copy, audio ID or fingerprint is altered',()=>{
 const source=JSON.stringify(original);
 const seen=new Set();
 for(const lesson of original){
  const result=projectClassroomPinyin(lesson);
  assert.deepEqual(projectClassroomPinyin(result),result,'idempotent');
  for(const [i,s] of lesson.scenes.entries())for(const [j,x] of s.lines.entries()){
    const k=String(lesson.id).padStart(2,'0')+'-'+(i+1)+'-'+String(j+1).padStart(2,'0'),fix=expected.get(k);
    if(fix){assert.ok(x.py.includes(fix[0]),k);seen.add(k)}
    assert.deepEqual(result.scenes[i].lines[j],fix?{...x,py:x.py.replace(...fix)}:x);
  }
 }
 assert.deepEqual([...seen].sort(),[...expected.keys()].sort());
 assert.equal(JSON.stringify(original),source);
 assert.match(projectClassroomPinyin(original[12]).scenes[2].lines[2].py,/Yì jīn jiǎozi/);
});
