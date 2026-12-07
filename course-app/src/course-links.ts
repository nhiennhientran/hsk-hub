import type {Level,Route,View} from './router.ts';

const legacyPaths:Readonly<Record<Level,string>>={1:'hsk1/',2:'hsk2.html',3:'hsk3/'};
const viewTitles:Readonly<Record<View,string>>={portal:'汉语课程中心',courses:'课程',lesson:'课本',homework:'课后作业',practice:'练习与复习',progress:'学习进度',listening:'独立听力',archive:'旧版练习'};
/** All installed entry pages declare the shared engine's directory, independent of
 * hosting subpath/entry depth. In unpackaged Vite the current directory is root. */
export function createCourseLinks(page:string,engineBase:string|null){
 const root=engineBase?new URL('../',new URL(engineBase,page)):new URL('./',page);
 const site=(path:string)=>new URL(path,root).href;
 return {site,home:site('index.html'),legacy:(level:Level)=>site(legacyPaths[level])};
}
export function routeTitle(route:Pick<Route,'view'|'lesson'>,level:Level){
 if(route.view==='portal')return '汉语课程中心 · Cô Nhiên';
 const withLesson=['lesson','homework','archive'].includes(route.view);
 return viewTitles[route.view]+' · HSK '+level+(withLesson?' · 第'+route.lesson+'课':'')+' · Cô Nhiên';
}
/** HSK1 defaults to the vocab section; HSK2/3 default to the overview.
 * Independent listening and homework use their own original audio, not these overlays. */
export function needsReviewedAudio(route:Pick<Route,'view'|'section'>,level:Level){
 if(route.view!=='lesson')return false;
 if(level===1)return !['grammar','hanzi','practice'].includes(route.section??'vocab');
 return route.section==='vocab'||route.section==='text';
}
