import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyAssessmentEditorial,studentHomeworkPrompt} from '../src/assessment-editorial.ts';
import {appendReviewedTranslationChoices} from '../src/translation-choice-overlay.ts';
import {acknowledgeDraftQuestions,blank,grade,questionAnswerCorrect,recordAttempt,resolveDraftQuestions,validateState} from '../src/state.ts';
import {configs} from '../src/config.ts';
const json=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const all=[]; const distractors=json('../content/translation-choice-distractors-20261006.json');
for(const l of [2,3])for(let n=1;n<=(l===2?15:18);n++){
 const src=appendReviewedTranslationChoices(json(`../content/hsk${l}/lesson-${String(n).padStart(2,'0')}.json`),distractors);
 const before=structuredClone(src),fresh=applyAssessmentEditorial(src);
 assert.deepEqual(src,before);all.push({l,n,src,fresh});
}
const find=(l,n,i)=>all.find(t=>t.l===l&&t.n===n).fresh.homework[i-1];
test('all 495 choice layouts are stable, the original answer indices and options survive, A–D / A–C are balanced and not cyclic',()=>{
 const totals={vocabGrammar:[0,0,0],translationChoice:[0,0,0,0]};let count=0,abcLessons=0;
 for(const {l,src,fresh}of all){
  const rerun=applyAssessmentEditorial(src);assert.deepEqual(rerun,fresh);
  const seq=[];
  for(const [i,q] of fresh.homework.entries()){
   if(!(q.part in totals))continue;count++;
   const base=src.homework[i];assert.deepEqual(q.answer,base.answer);assert.deepEqual(q.options,base.options);
   assert.deepEqual([...q.choiceOrder].sort(),base.options.map((_,i)=>i));
   const correctPosition=q.choiceOrder.indexOf(q.answer);totals[q.part][correctPosition]++;
   for(const idx of q.choiceOrder)assert.equal(questionAnswerCorrect(q,idx),idx===base.answer);
   if(q.part==='vocabGrammar')seq.push(correctPosition);
  }
  if(l===3&&seq.every((p,i)=>(seq[0]+i)%3===p))abcLessons++;
 }
 assert.equal(abcLessons,0);assert.equal(count,495);
 for(const key in totals)assert.ok(Math.max(...totals[key])-Math.min(...totals[key])<=1);
 console.log('new position counts',totals);
});
test('all 165 ordering prompts omit the first/second answers, keep generic VN directions only, and all approved permutations are valid',()=>{
 let count=0,extras=0;
 for(const {fresh} of all)for(const q of fresh.homework.filter(q=>q.part==='ordering')){
  count++;assert.doesNotMatch(q.prompt.zh,/开头|第[一二]个?词块|放在.*前|先介绍|“|越南语/);
  assert.equal(q.prompt.vi,'Sắp xếp các từ, cụm từ thành một câu hoàn chỉnh. Giữ nguyên dấu câu trong từng cụm.');
  for(const order of q.acceptedOrders??[]){extras++;assert.deepEqual([...order].sort(),[...q.answer].sort());assert.notDeepEqual(order,q.answer);assert.equal(questionAnswerCorrect(q,order),true);}
 }
 console.log('ordering',count,'alternative orders',extras);assert.equal(count,165);assert.ok(extras>=40);
});
test('330 vocab questions keep reviewed VN instructions; ambiguous classroom examples have disambiguating contexts',()=>{
 const prompts=json('../src/vocab-student-prompts.json');
 let n=0;for(const {src,fresh}of all)for(const q of fresh.homework.filter(q=>q.part==='vocabGrammar')){n++;assert.equal(q.prompt.vi,prompts[q.id]??src.homework.find(x=>x.id===q.id).prompt.vi);}
 assert.equal(n,330);
 for(const [l,b,i,pattern] of [[2,1,1,/不能来机场/],[2,4,8,/比姐姐/],[3,13,5,/鸡蛋/],[3,14,4,/四十分钟/]]){
  const q=find(l,b,i);assert.match(q.prompt.zh,pattern);
 }
});
test('new equivalent ordering succeeds end-to-end and old immutable receipts retain their historical scores',()=>{
 const {src,fresh}=all.find(t=>t.l===2&&t.n===8),iq=11;
 const old=src.homework[iq],q=fresh.homework[iq],key=src.id+':ordering';
 assert.equal(q.acceptedOrders[0].map(i=>q.tokens[i]).join(''),'今天虽然下雨了，但是我还是去跑步了。');
 const response={[q.id]:q.acceptedOrders[0]}, oldDraft=acknowledgeDraftQuestions(undefined,[old],990);
 const a=grade([old],response,1000),b=grade([q],response,1100),state=blank(configs[2]);
 assert.equal(a.correct,0);assert.equal(b.correct,1);
 const wrong=[...q.answer].reverse();assert.equal(questionAnswerCorrect(q,wrong),false);
 recordAttempt(state,key,a,'homework');recordAttempt(state,key,b,'homework');const bytes=JSON.stringify(state);
 assert.deepEqual(validateState(JSON.parse(bytes),configs[2]),state);
 assert.equal(resolveDraftQuestions([q],oldDraft).status,'incompatible');
 assert.deepEqual(state.homework[key].first,a);assert.deepEqual(state.homework[key].latest,b);
});
test('frozen option order survives reload; old pure-order drafts retain original display; old revealing hints are not offered for active grading',()=>{
 const {src,fresh}=all[0],old=src.homework[20],q=fresh.homework[20];
 const oldDraft=acknowledgeDraftQuestions(undefined,[old],100),resolved=resolveDraftQuestions([q],oldDraft);
 assert.equal(resolved.status,'saved');assert.equal(resolved.questions[0].choiceOrder,undefined);
 const newDraft=acknowledgeDraftQuestions(undefined,[q],101);assert.deepEqual(resolveDraftQuestions([q],newDraft).questions[0].choiceOrder,q.choiceOrder);
 const oldV=src.homework[2],newV=fresh.homework[2],oldVocab=acknowledgeDraftQuestions(undefined,[oldV],102);
 assert.ok(oldV.prompt.vi!==newV.prompt.vi);assert.equal(resolveDraftQuestions([newV],oldVocab).status,'incompatible');
 assert.equal(studentHomeworkPrompt(oldV).vi,newV.prompt.vi);
});
