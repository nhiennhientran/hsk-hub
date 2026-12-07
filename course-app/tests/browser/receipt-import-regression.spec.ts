import {expect,test,type Page} from '@playwright/test';

async function open(page:Page, level:number, view:string){
  await page.goto('./?level='+level+'#level='+level+'&view='+view);
  await expect(page.locator('#class-password, main h1').first()).toBeVisible({timeout:20000});
  if(await page.locator('#class-password').isVisible()){
    await page.locator('#class-password').fill(process.env.HSK_TEST_PASSWORD!);
    await page.locator('.auth-card button').click();
  }
  await expect(page.locator('main h1')).toBeVisible();
}
for(const level of [2,3]){
  const storageKey='ran_hsk'+level+'_fltrp_2026_v1', course='hsk'+level+'-fltrp-2026';
  test(`HSK${level}: retry folds past answers, post-submit opens them and preserves first snapshot`, async ({page})=>{
    await open(page,level,'homework&lesson=1&part=vocabGrammar');
    const form=page.locator('#assignment'),receipt=page.locator('#receipt');
    const rows=form.locator('fieldset');
    await expect(rows).toHaveCount(10);
    const expectedPrompts=await rows.locator('legend').evaluateAll(nodes=>nodes.map(legend=>{
      const text=(lang:string)=>legend.querySelector('[lang='+lang+']')?.textContent;
      return {zh:(text('zh')??legend.textContent??'').replace(/^\d+\. /,''),vi:(text('vi')??'').replace(/^\d+\. /,'')};
    }));
    for(let i=0;i<await rows.count();i++)await rows.nth(i).locator('input').first().check();
    await form.locator('button[type=submit]').click();
    await expect(receipt).toHaveJSProperty('open',true);
    const saved=await page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)!).data.homework[id].first,{key:storageKey,id:course+':l01:vocabGrammar'});
    expect(saved.questions.map((q:{prompt:{zh:string;vi:string}})=>q.prompt)).toEqual(expectedPrompts);
    const firstAnswers=await receipt.locator('.submitted-answer').allTextContents();
    await page.getByRole('button',{name:/重新作答（保留记录）/}).click();
    await expect(receipt).toHaveJSProperty('open',false);
    await expect(receipt.locator('.submitted-answer').first()).toBeHidden();
    await expect(form.locator('input:checked')).toHaveCount(0);
    await receipt.locator('summary').click();
    await expect(receipt.locator('.submitted-answer').first()).toBeVisible();
    await expect(receipt).toContainText('中间提交只计次数');
    expect(await receipt.locator('.submitted-answer').allTextContents()).toEqual(firstAnswers);
    await receipt.locator('summary').click();
    for(let i=0;i<await rows.count();i++)await rows.nth(i).locator('input').last().check();
    await form.locator('button[type=submit]').click();
    await expect(receipt).toHaveJSProperty('open',true);
    await expect(receipt).toContainText('累计提交 2 次');
    await receipt.locator('select').selectOption('first');
    expect(await receipt.locator('.submitted-answer').allTextContents()).toEqual(firstAnswers);
    const end=await page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)!).data.homework[id],{key:storageKey,id:course+':l01:vocabGrammar'});
    expect(end.first).toEqual(saved); expect(end.latest.id).not.toBe(saved.id);
  });
  test(`HSK${level}: invalid replacement, late file read and reselection cannot apply a stale backup`, async ({page})=>{
    await open(page,level,'progress');
    await page.locator('#profile-name').fill('Synthetic initial');
    await page.getByRole('button',{name:/重试保存/}).last().click();
    await expect(page.locator('.save-status')).toHaveAttribute('data-status','saved');
    const snapshot=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).data,storageKey);
    const file=(name:string,who:string)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify({app:course+'-backup',schema:1,exportedAt:Date.now(),data:{...snapshot,profile:{...snapshot.profile,name:who}}}))});
    const a=file('synthetic-A.json','Synthetic A'),b=file('synthetic-B.json','Synthetic B'),bad={name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{bad json')};
    const input=page.locator('#backup-import'), preview=page.locator('.backup-preview'), confirm=preview.getByRole('button',{name:/确认导入/});
    await input.setInputFiles(a); await expect(preview).toContainText(a.name);
    await input.setInputFiles(bad);
    await expect(preview).toBeHidden(); await expect(confirm).toHaveCount(0);
    await expect(page.locator('.global-message')).toContainText('备份无法导入');
    await expect(page.locator('#profile-name')).toHaveValue('Synthetic initial');
    // Hold read A, preview B, then let A finish; it may not replace B.
    await page.evaluate(()=>{
      const read=File.prototype.text;
      File.prototype.text=async function(){if(this.name==='synthetic-A.json'){
        await new Promise<void>(resolve=>{(window as any).__finishA=resolve});
      }return read.call(this)};
    });
    await input.setInputFiles(a);
    await page.waitForFunction(()=>typeof (window as any).__finishA==='function');
    await input.setInputFiles(b); await expect(preview).toContainText(b.name);
    await page.evaluate(()=>{(window as any).__finishA()});
    await expect(preview).toContainText(b.name); await confirm.click();
    await expect(page.locator('#profile-name')).toHaveValue('Synthetic B');
    // Reuse an earlier file name after cancelling/invalidating the previous selection.
    await input.setInputFiles(bad); await expect(preview).toBeHidden();
    await input.setInputFiles({...a,name:'retry-A.json'}); await expect(preview).toContainText('retry-A.json');
    await confirm.click(); await expect(page.locator('#profile-name')).toHaveValue('Synthetic A');
    // A queued storage write must not apply after selecting a different file.
    const held=await page.evaluate(async (lockName)=>{
      return new Promise<boolean>(ready=>{
        void navigator.locks.request(lockName,()=>new Promise<void>(release=>{
          (window as any).__unlockImport=release;ready(true);
        }));
      });
    },storageKey+'-write');
    expect(held).toBe(true);
    await input.setInputFiles(b); await expect(preview).toContainText(b.name);
    await confirm.click(); await expect(confirm).toBeDisabled();
    await input.setInputFiles(bad); await expect(preview).toBeHidden();
    await page.evaluate(async(lockName)=>{
      (window as any).__unlockImport();
      await navigator.locks.request(lockName,()=>{});
    },storageKey+'-write');
    await expect(page.locator('#profile-name')).toHaveValue('Synthetic A');
    expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).data.profile.name,storageKey)).toBe('Synthetic A');
    // A very slow earlier read may never overwrite the pending reset prompt.
    await page.evaluate(()=>{
      const read=File.prototype.text;
      File.prototype.text=async function(){if(this.name==='slow-again.json'){
        await new Promise<void>(resolve=>{(window as any).__slowResetFile=resolve});
      }return read.call(this)};
    });
    await input.setInputFiles({...a,name:'slow-again.json'});
    await page.waitForFunction(()=>typeof (window as any).__slowResetFile==='function');
    await page.getByRole('button',{name:/仅重置本版学习记录/}).click();
    const reset=preview.getByRole('button',{name:/确认重置本版/});
    await expect(reset).toBeVisible();
    await page.evaluate(()=>{(window as any).__slowResetFile()});
    await expect(reset).toBeVisible(); await expect(confirm).toHaveCount(0);
    // A new import invalidates the reset as well, without deleting any record.
    await input.setInputFiles(b); await expect(preview).toContainText(b.name);
    await expect(reset).toHaveCount(0); await preview.getByRole('button',{name:/取消/}).click();
    await expect(preview).toBeHidden(); await expect(page.locator('#profile-name')).toHaveValue('Synthetic A');
  });
}
