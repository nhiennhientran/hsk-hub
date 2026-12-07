import {button,copy,el} from './dom.ts';
import type {createLearningStore} from './state.ts';
import type {Copy} from './types.ts';

type CourseStore = Pick<ReturnType<typeof createLearningStore>, 'previewBackup' | 'confirm'>;

/** One selection owns exactly one preview. Aborting it also cancels a confirm
 * waiting on the storage lock; a late read from an older file cannot replace the UI. */
export function mountCourseImport(input:HTMLInputElement, preview:HTMLElement, store:CourseStore,
  courseId:string, flush:()=>Promise<boolean>, refresh:()=>Promise<void>, message:(value:Copy)=>void) {
  let active:AbortController|undefined;
  let disposed=false;
  const clear=()=>{
    active?.abort(); active=undefined;
    preview.hidden=true; preview.replaceChildren();
  };
  const current=(ticket:AbortController)=>!disposed && active===ticket && !ticket.signal.aborted;
  const problem=copy('备份无法导入。请重新选择本课程有效的 JSON 备份文件。','Không thể nhập bản sao lưu. Hãy chọn lại tệp JSON sao lưu hợp lệ của khóa học này.');
  input.onchange=async()=>{
    clear();
    const file=input.files?.[0];
    if(!file||disposed)return;
    const ticket=active=new AbortController();
    try{
      const flushed=await flush();
      if(!current(ticket))return;
      if(!flushed){clear();input.value='';return;}
      if(file.size>8*1024*1024){
        message(copy('备份文件超过 8 MB，请改选有效的单课程备份。','Tệp vượt 8 MB. Hãy chọn bản sao lưu hợp lệ cho một khóa học.'));
        input.value=''; return;
      }
      const text=await file.text();
      if(!current(ticket))return;
      const raw=JSON.parse(text), content=raw?.app===courseId+'-full-backup'?raw.current:raw;
      const pending=store.previewBackup(JSON.stringify(content));
      const confirm=button(copy('确认导入','Xác nhận nhập'),async()=>{
        if(!current(ticket)||confirm.disabled)return;
        confirm.disabled=true;
        try {
          const result=await store.confirm(pending,ticket.signal);
          if(!current(ticket))return;
          clear(); input.value='';
          if(!result.ok) { message(copy('导入未完成，请重新选择文件并预览。','Chưa nhập xong, hãy chọn lại tệp và xem trước.')); return; }
          await refresh();
          message(copy('已导入；上一份本版数据可恢复。','Đã nhập; có thể khôi phục dữ liệu bản này trước khi nhập.'));
        } catch {
          if(!current(ticket))return;
          clear(); input.value=''; message(problem);
        }
      });
      preview.replaceChildren(
        el('h3',copy('备份预览','Xem trước bản sao lưu')),
        el('p',copy('选中的文件：'+file.name,'Tệp đã chọn: '+file.name)),
        el('p',copy(
          `本版 ${pending.data.completed.length}课已学，${Object.keys(pending.data.homework).length}项作业记录；仅替换本课程新版数据。不导入旧版原始记录。`,
          `Bản này có ${pending.data.completed.length} bài đã học, ${Object.keys(pending.data.homework).length} mục bài tập; chỉ thay dữ liệu bản mới của khóa học này. Không nhập dữ liệu gốc của bản cũ.`
        )),
        confirm,button(copy('取消','Hủy'),()=>{if(current(ticket)){clear();input.value='';message(copy('已取消导入，学习记录未变。','Đã hủy nhập; dữ liệu học tập không thay đổi.'));}}));
      preview.hidden=false;
      message(copy('已读取所选备份，尚未导入。确认前请核对文件名和课程。','Đã đọc tệp đã chọn nhưng chưa nhập. Hãy kiểm tra tên tệp và khóa học trước khi xác nhận.'));
    } catch {
      if(!current(ticket))return;
      clear(); input.value=''; message(problem);
    }
  };
  return {
    dispose:()=>{disposed=true;clear();input.onchange=null;},
    // Reset and rollback share the same panel/storage domain. Starting either
    // immediately retires the selected import (including a queued confirm).
    beginReplacement:()=>{
      clear(); input.value='';
      active=new AbortController(); if(disposed)active.abort();
      return active.signal;
    },
    clear:()=>{clear();input.value='';},
  };
}
