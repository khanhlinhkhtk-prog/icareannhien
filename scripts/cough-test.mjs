import { testFamily } from './test-session.mjs';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const base = process.env.TEST_URL || 'http://localhost:3218';
const browser = await chromium.launch({ headless: true, ...(process.env.TEST_CHROMIUM ? { executablePath: process.env.TEST_CHROMIUM } : {}), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const context = await browser.newContext({ viewport: { width:390,height:844 }, permissions:['microphone'] });
const page = await context.newPage(); const threadIds = []; const errors = [];
let noVad = false; let audioPackets = 0; let responses = 0;
page.on('pageerror',e => errors.push(e.message));
await page.route('**/api/voice/options',route => route.fulfill({json:{voices:{data:[{id:'test-voice',name:'Giọng kiểm thử'}]}}}));
await page.route('**/api/voice/session',route => { threadIds.push(route.request().postDataJSON().threadId); return route.fulfill({json:{value:'ek_sky_ref_TEST',url:'wss://api.skytruong.com/v1/realtime?model=gpt-realtime-2.1',max_seconds:60}}); });
await page.routeWebSocket('wss://api.skytruong.com/**',socket => {
 const send = event => socket.send(JSON.stringify(event)); let hadAudio = false;
 setTimeout(() => send({type:'session.updated'}),75);
 socket.onMessage(raw => {
  const event = JSON.parse(raw);
  if(event.type==='input_audio_buffer.append') {
   audioPackets++; assert.equal(Buffer.from(event.audio,'base64').length,1920);
   if (!hadAudio && !noVad) { hadAudio = true; send({type:'input_audio_buffer.speech_started'}); send({type:'input_audio_buffer.speech_stopped'}); }
  }
  if(event.type==='response.create') {
   responses++; send({type:'response.created',response:{id:'cough-response'}}); send({type:'response.output_text.delta',response_id:'cough-response',delta:'Đây là phản hồi kiểm thử. Âm thanh không đủ để chẩn đoán bệnh.'}); send({type:'response.done',response:{id:'cough-response',status:'completed'}}); send({type:'skytruong.tts.audio',response_id:'cough-response',sample_rate:48000,delta:Buffer.alloc(9600).toString('base64')});send({type:'skytruong.tts.audio_done',response_id:'cough-response'});
  }
 });
});
try {
 await testFamily(context,base);
 await page.goto(base+'/#companion');await page.locator('#app-shell').waitFor({state:'visible'});await page.locator('#tool-tab-details').click();await page.locator('#voice-select').selectOption('test-voice');
 await page.locator('#cough-start').click();await page.locator('#toast').filter({hasText:'đồng ý'}).waitFor();assert.equal(threadIds.length,0);
 await page.locator('#record-consent').check();await page.locator('#cough-start').click();await page.locator('#voice-active-controls').waitFor({state:'visible'});await page.locator('#voice-status').filter({hasText:'Đã nhận một đoạn'}).waitFor();
 assert.equal(responses,0);await page.locator('#cough-analyze').click();await page.locator('#tool-tab-chat').click();await page.locator('.message.assistant').waitFor();assert.equal(responses,1);
 await page.locator('#mobile-voice-stop').click();await page.waitForFunction(()=>document.querySelector('#voice-status').textContent==='Phiên đã kết thúc');
 const detail=await context.request.get(base+'/api/threads/'+threadIds[0]).then(r=>r.json());assert.ok(detail.files.some(f=>f.speaker==='cough'));assert.ok(detail.files.some(f=>f.speaker==='assistant'));
 const aiAudio=page.locator('audio').first();await aiAudio.evaluate(audio => new Promise((resolve,reject)=>{audio.addEventListener('loadedmetadata',resolve,{once:true});audio.addEventListener('error',()=>reject(new Error('Audio playback failed')),{once:true});audio.load();}));
 console.log('PASS: consent required; 24 kHz PCM packets; cough confirmed turn; AI text/audio saved; audio metadata loads.');
 await page.locator('#new-conversation').click();await page.locator('#tool-tab-details').click();noVad=true;responses=0;const previousPackets=audioPackets;
 await page.locator('#cough-start').click();await page.locator('#voice-active-controls').waitFor({state:'visible'});await page.waitForTimeout(350);assert.ok(audioPackets>previousPackets);await page.locator('#cough-analyze').click();await page.waitForFunction(()=>document.querySelector('#voice-status').textContent==='Phiên đã kết thúc');
 assert.equal(responses,0);assert.match(await page.locator('#toast').textContent(),/chưa thể nhận xét/i);
 const noVadDetail=await context.request.get(base+'/api/threads/'+threadIds.at(-1)).then(r=>r.json());assert.equal(noVadDetail.messages.length,0);assert.ok(noVadDetail.files.some(f=>f.speaker==='cough'));
 console.log('PASS: no VAD → no AI interpretation; clear notice; original recording retained.');assert.deepEqual(errors,[]);
} catch(error){await page.screenshot({path:'artifacts/cough-error.png',fullPage:true});throw error;}
finally{for(const threadId of new Set(threadIds))await context.request.delete(base+'/api/threads/'+threadId).catch(()=>{});await browser.close();}
