import {configs} from '../src/config.ts';
import {baselineViDisplayRevision,projectCourseIndex,validateTrustedViRegistry,viSHA256,type CourseSummary} from '../src/official-vi-revisions.ts';

/** Execute the same complete authority + baseline validation as the browser
 * lesson loader, at bundle time. No hand-maintained cache or alternate VI text. */
export async function buildReviewedCourseSummaries(read:(file:string)=>string){
 const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const indexFile='course-app/content/course-index.json',indexText=read(indexFile),index=JSON.parse(indexText) as CourseSummary[];
 const registration:unknown=JSON.parse(read('course-app/content/official-vi-registry.json'));
 if(!object(registration)||registration.schemaVersion!==1||!object(registration.courses)||Object.keys(registration.courses).sort().join(',')!=='hsk2,hsk3')throw Error('Invalid summary registry');
 const ctx={baselineFile:indexFile,sourceSHA256:await viSHA256(indexText)};
 const output:Record<string,{manifest:string|null;review:string|null;summaries:CourseSummary[]}>={};
 for(const level of [2,3] as const){
  const config=configs[level],entry=registration.courses['hsk'+level];
  let registry=null;
  if(entry!==null){
   const permitted=(v:unknown):v is string=>typeof v==='string'&&/^course-app\/content\/[A-Za-z0-9_.-]*official-vi[A-Za-z0-9_.-]*\.json$/.test(v);
   if(!object(entry)||Object.keys(entry).sort().join(',')!=='manifestFile,manifestSHA256,reviewFile,reviewSHA256'||!permitted(entry.manifestFile)||!permitted(entry.reviewFile)||typeof entry.manifestSHA256!=='string'||typeof entry.reviewSHA256!=='string')throw Error('Invalid active course summary registration');
   const manifestText=read(entry.manifestFile),reviewText=read(entry.reviewFile);
   if(await viSHA256(manifestText)!==entry.manifestSHA256||await viSHA256(reviewText)!==entry.reviewSHA256)throw Error('Summary authority checksum mismatch');
   const manifest:unknown=JSON.parse(manifestText);
   if(!object(manifest)||!Array.isArray(manifest.baselineFiles))throw Error('Invalid summary baseline');
   const documents=manifest.baselineFiles.map(row=>{
    if(!object(row)||typeof row.file!=='string'||!(row.file===indexFile||row.file===`course-app/content/hsk${level}-lexicon.json`||new RegExp(`^course-app/content/hsk${level}/lesson-\\d{2}\\.json$`).test(row.file)))throw Error('Invalid summary baseline path');
    return {file:row.file,rawText:row.file===indexFile?indexText:read(row.file)};
   });
   registry=await validateTrustedViRegistry({courseId:config.id,parentDisplayRevision:baselineViDisplayRevision(config.id),manifestText,manifestSHA256:entry.manifestSHA256,reviewFile:entry.reviewFile,reviewText,reviewSHA256:entry.reviewSHA256,documents});
  }
  const summaries=projectCourseIndex(index,ctx,registry).filter(s=>s.level===level);
  if(summaries.length!==config.count||summaries.some((s,i)=>s.number!==i+1||s.id!==config.id+':l'+String(i+1).padStart(2,'0')))throw Error('Invalid or incomplete course summaries: HSK'+level);
  output[config.id]={manifest:registry?.manifestSHA256??null,review:registry?.reviewSHA256??null,summaries};
 }
 return output;
}
