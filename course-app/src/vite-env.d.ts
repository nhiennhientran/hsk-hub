/// <reference types="vite/client" />

declare module 'virtual:reviewed-course-summaries' {
 const rows:Record<string,{manifest:string|null;review:string|null;summaries:import('./official-vi-revisions.ts').CourseSummary[]}>;
 export default rows;
}
