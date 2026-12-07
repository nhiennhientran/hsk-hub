import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomeworkCardAudio } from '../src/features/homework/card-audio.ts';
import { getHomework30Bank, homework30Audio } from '../src/services/content/homework30.ts';

const deferred = () => { let resolve; const promise = new Promise(r => {resolve=r;}); return {promise, resolve}; };
function fakePlayer(){
  const listeners = new Set(), starts = []; let snap = {status:'idle',request:null};
  const publish = change => { snap={...snap,...change}; for(const cb of [...listeners]) cb(); };
  return { starts, publish, listeners, snapshot:()=>snap,
    subscribe(cb){listeners.add(cb);return ()=>listeners.delete(cb);},
    pause(){publish({status:'paused'});},stop(){publish({status:'idle',request:null});},
    play(req){starts.push(req); publish({status:'playing',request:req}); return Promise.resolve({ok:true,code:'playing'});}
  };
}
for(const [lesson,a,b] of [[13,0,2],[14,1,2]])test('only the selected homework card owns playback and pause: L'+lesson, async()=>{
  const player=fakePlayer(), form=new AbortController(), cards=createHomeworkCardAudio(async()=>player,form.signal);
  const get=i=>getHomework30Bank()[lesson-1].listening[i], clip=q=>homework30Audio(q,'https://invalid.example/'), q1=get(a),q2=get(b);
  const states={}; const play=q=>cards.play(q.id,clip(q),(s)=>states[q.id]=s);
  await play(q1); await play(q2);
  assert.equal(states[q1.id],'idle');assert.equal(states[q2.id],'playing');
  assert.equal(player.starts.length,2); assert.equal(player.starts[1].url,clip(q2).url);
  assert.deepEqual([player.starts[1].start,player.starts[1].end],[q2.audio.start,q2.audio.end]);
  cards.pause(q1.id);assert.equal(states[q2.id],'playing');cards.pause(q2.id);assert.equal(states[q2.id],'paused');
  await play(q2);player.publish({status:'ended'});assert.equal(states[q2.id],'ended');
  // Another feature may start even the exact same clip; its playback is not ours.
  await player.play(clip(q2));assert.equal(states[q2.id],'idle');cards.pause(q2.id);
  form.abort();assert.equal(player.snapshot().status,'playing');assert.equal(player.listeners.size,0);
});
test('late service load, rejected old request and unmount do not revive a stale card',async()=>{
  const player=fakePlayer(), one=deferred(), three=deferred(), oldOutcome=deferred(),form=new AbortController();
  let load=0; const cards=createHomeworkCardAudio(()=>[one.promise,three.promise,Promise.resolve(player)][load++],form.signal);
  const q={url:'https://invalid.example/13-3.mp3',start:1,end:3,label:'same'},states={};
  const play=id=>cards.play(id,q,s=>states[id]=s);
  const a=play('1'),b=play('3');three.resolve(player);await b;one.resolve(player);await a;
  assert.equal(player.starts.length,1);assert.deepEqual(states,{'1':'idle','3':'playing'});
  const oldPlay=player.play.bind(player);player.play=(req)=>{oldPlay(req);return oldOutcome.promise;};
  const last=play('1');await Promise.resolve();form.abort();oldOutcome.resolve({ok:false,code:'error'});await last;
  assert.equal(player.snapshot().status,'idle');assert.notEqual(states[1],'error');
  assert.equal(player.listeners.size,0);
});
