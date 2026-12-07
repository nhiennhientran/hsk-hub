import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCourseLinks,routeTitle,needsReviewedAudio} from '../src/course-links.ts';
import {buildReviewedCourseSummaries} from '../tools/reviewed-course-summaries.ts';

const entries=[['index.html','./course-engine/'],...[1,2,3].flatMap(n=>[[`new-hsk${n}/index.html`,'../course-engine/'],[`new-hsk${n}/hsk${n}/index.html`,'../../course-engine/']]),...['lesson.html','learning.html','lesson9-pilot.html'].map(f=>['new-hsk1/hsk1/'+f,'../../course-engine/'])];
test('all 10 static entries preserve their deployment root at each active grade',()=>{
 for(const base of ['https://example.org/','https://example.org/hsk-hub/','https://example.org/school/hsk/'])for(const [file,engine] of entries){
  const links=createCourseLinks(base+file+'?mode=bai#view=progress',engine);
  assert.equal(links.home,base+'index.html');
  for(const [n,path] of [[1,'hsk1/'],[2,'hsk2.html'],[3,'hsk3/']])assert.equal(links.legacy(n),base+path);
  for(const path of ['hsk4/','hsk4up/'])assert.equal(links.site(path),base+path);
 }
 assert.equal(createCourseLinks('http://localhost:5173/',null).home,'http://localhost:5173/index.html');
});
test('independent listening, HSK1 bridge and archive routes identify their own view and level',()=>{
 assert.match(routeTitle({view:'listening',lesson:1},3),/独立听力 · HSK 3/);
 assert.match(routeTitle({view:'homework',lesson:13},1),/课后作业 · HSK 1 · 第13课/);
 assert.match(routeTitle({view:'archive',lesson:5},1),/旧版练习 · HSK 1/);
 assert.doesNotMatch(routeTitle({view:'portal',lesson:1},2),/HSK 2/);
});
test('only lesson sections using precision audio need the shared audio overlay',()=>{
 for(const n of [1,2,3]){
  for(const view of ['portal','courses','homework','archive','progress','listening','practice'])assert.equal(needsReviewedAudio({view},n),false);
  for(const section of ['vocab','text'])assert.equal(needsReviewedAudio({view:'lesson',section},n),true);
 }
 assert.equal(needsReviewedAudio({view:'lesson'},1),true);
 assert.equal(needsReviewedAudio({view:'lesson',section:'overview'},3),false);
});
const read=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
test('precompiled summaries use the verified registries, include every in-use title and fail closed on changed baseline',async()=>{
 const outputs=await buildReviewedCourseSummaries(read),authority=JSON.parse(read('course-app/content/official-vi-registry.json'));
 for(const n of [2,3]){
  const id=`hsk${n}-fltrp-2026`,entry=authority.courses['hsk'+n],rows=outputs[id];
  const manifest=JSON.parse(read(entry.manifestFile)),expected=JSON.parse(read('course-app/content/course-index.json'));
  for(const change of manifest.changes.filter(c=>c.baselineFile==='course-app/content/course-index.json')){
   const match=/^\/(\d+)\/title\/vi$/.exec(change.field);assert.ok(match);expected[+match[1]].title.vi=change.newValue;
  }
  assert.deepEqual(rows.summaries,expected.filter(r=>r.level===n));assert.equal(rows.manifest,entry.manifestSHA256);assert.equal(rows.review,entry.reviewSHA256);
 }
 await assert.rejects(()=>buildReviewedCourseSummaries(f=>read(f)+(f==='course-app/content/hsk2/lesson-02.json'?' ':'')),/baseline SHA/);
});
