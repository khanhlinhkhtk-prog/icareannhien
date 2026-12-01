import { testFamily } from './test-session.mjs';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const base = process.env.TEST_URL || 'http://localhost:3218';
const browser = await chromium.launch({ headless:true, ...(process.env.TEST_CHROMIUM ? {executablePath:process.env.TEST_CHROMIUM} : {}) });
const context = await browser.newContext({viewport:{width:1280,height:900}});const page=await context.newPage();const threads=[];
await page.route('**/api/chat',route=>route.abort('failed'));
page.on('response',async response=>{if(response.url().endsWith('/api/threads')&&response.request().method()==='POST'&&response.status()===201){threads.push((await response.json()).id);}});
try{
 await testFamily(context,base);
 await page.goto(base+'/#meals');await page.locator('#app-shell').waitFor({state:'visible'});
 await page.locator('#image-input').setInputFiles(['anh1.jpg','anh1.jpg','anh1.jpg','anh1.jpg','anh1.jpg']);await page.locator('#toast').filter({hasText:'tối đa 4 ảnh'}).waitFor();assert.equal(await page.locator('.preview-image').count(),0);
 await page.locator('#image-input').setInputFiles('anh1.jpg');await page.locator('.preview-image').waitFor();await page.locator('#chat-input').fill('Kiểm tra gửi thất bại, cần giữ ảnh và tin nhắn để thử lại.');await page.locator('#send-button').click();
 await page.locator('#toast').filter({hasText:'fetch'}).waitFor();assert.equal(await page.locator('#send-button').isEnabled(),true);assert.equal(await page.locator('.preview-image').count(),1);assert.match(await page.locator('#chat-input').inputValue(),/Kiểm tra gửi thất bại/);
 assert.equal(await page.locator('#loading-message').count(),0);console.log('PASS: too many images rejected; network failure keeps draft and attachment; spinner clears and retry remains enabled.');
 await page.unroute('**/api/chat');await page.route('**/api/chat',async route=>{
  const input=route.request().postDataJSON();await context.request.post(base+'/api/transcripts',{data:{threadId:input.threadId,role:'user',text:input.text}});
  return route.fulfill({status:502,json:{error:'Lỗi AI kiểm thử: nội dung đã được lưu.',saved:true}});
 });
 await page.locator('.preview-image button').click();await page.locator('#send-button').click();await page.locator('.message.user').waitFor();await page.locator('#toast').filter({hasText:'Lỗi AI kiểm thử'}).waitFor();assert.equal(await page.locator('#chat-input').inputValue(),'');assert.equal(await page.locator('#send-button').isEnabled(),true);
 console.log('PASS: provider failure after saving shows stored user message and restores composer.');
 page.once('dialog',dialog=>dialog.accept());await page.locator('#delete-conversation').click();await page.locator('.chat-welcome').waitFor();assert.equal((await context.request.get(base+'/api/threads/'+threads[0])).status(),404);console.log('PASS: deleting a conversation through the UI removes it from storage.');
} finally{for(const id of threads)await context.request.delete(base+'/api/threads/'+id).catch(()=>{});await browser.close();}
