import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const base = process.env.TEST_URL || 'http://localhost:3218';
const browser = await chromium.launch({ headless: true, ...(process.env.TEST_CHROMIUM ? { executablePath: process.env.TEST_CHROMIUM } : {}), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['microphone'] });
const page = await context.newPage();
const errors = []; const createdThreads = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**/api/voice/options', route => route.fulfill({ json: { capabilities: {}, voices: { data: [{ id: 'test-voice', name: 'Giọng kiểm thử' }] }, legacy: false, needsTts: false } }));
await page.route('**/api/voice/session', route => {
 createdThreads.push(route.request().postDataJSON().threadId);
 return route.fulfill({ json: { value: 'ek_sky_ref_TEST_TOKEN', url: 'wss://api.skytruong.com/v1/realtime?model=gpt-realtime-2.1', max_seconds: 60 } });
});
await page.routeWebSocket('wss://api.skytruong.com/**', socket => {
 const send = event => socket.send(JSON.stringify(event)); let receivedAudio = false;
 setTimeout(() => send({ type: 'session.updated' }), 100);
 socket.onMessage(message => {
  const event = JSON.parse(message);
  if (event.type === 'input_audio_buffer.append' && !receivedAudio) {
   receivedAudio = true;
   send({ type: 'input_audio_buffer.speech_started' });
   send({ type: 'input_audio_buffer.speech_stopped' });
   send({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'item-test', transcript: 'Hôm nay mình muốn tâm sự.' });
   send({ type: 'response.created', response: { id: 'response-test' } });
   send({ type: 'response.output_text.delta', response_id: 'response-test', delta: 'Mình ở đây để lắng nghe bạn.' });
   send({ type: 'response.done', response: { id: 'response-test', status: 'completed' } });
   send({ type: 'skytruong.tts.audio', response_id: 'response-test', sample_rate: 48000, delta: Buffer.alloc(9600).toString('base64') });
   send({ type: 'skytruong.tts.audio_done', response_id: 'response-test' });
  }
 });
});
try {
 const auth = await context.request.get(base + '/api/auth').then(r => r.json());
 await page.goto(base);
 if (auth.loginRequired) { const password = process.env.APP_PASSWORD || readFileSync('data/local-password.txt', 'utf8').trim(); await page.locator('#password').fill(password); await page.locator('#login-form button[type=submit]').click(); }
 await page.locator('#app-shell').waitFor({ state: 'visible' });
 await page.locator('.main-nav [data-page=companion]').click(); await page.locator('#voice-select').selectOption('test-voice');
 await page.locator('#record-consent').check(); await page.locator('#voice-start').click();
 await page.locator('#voice-active-controls').waitFor({ state: 'visible', timeout: 20000 });
 await page.locator('.message.assistant').waitFor(); await page.locator('.message.user').waitFor(); await page.locator('.recording-item').first().waitFor();
 await page.locator('#voice-stop').click(); await page.locator('#voice-status').filter({ hasText: 'Phiên đã kết thúc' }).waitFor({ timeout: 15000 });
 const thread = await context.request.get(base + '/api/threads/' + createdThreads[0]).then(r => r.json());
 assert.equal(thread.messages.length, 2); assert.equal(thread.files.filter(f => f.mime.startsWith('audio/')).length, 2);
 assert.ok(thread.files.some(f => f.speaker === 'user')); assert.ok(thread.files.some(f => f.speaker === 'assistant'));
 for (const file of thread.files) {
  const response = await context.request.get(base + '/api/files/' + file.id); assert.equal(response.status(), 200); assert.ok((await response.body()).byteLength > 44);
  assert.equal(response.headers()['cache-control'], 'no-store');
 }
 await page.reload(); await page.locator('#app-shell').waitFor({ state: 'visible' }); await page.locator('#tool-history .thread-button').first().click(); await page.locator('.message.assistant').waitFor();
 assert.equal(await page.locator('audio').count(), 2); await page.screenshot({ path: 'artifacts/voice-history-test.png', fullPage: true });
 assert.deepEqual(errors, []);
 console.log('PASS: simulated realtime audio → transcript + AI text/audio → actual server storage → reload/playback. Provider connection is mocked; this does not verify live Voice credentials or cough recognition.');
} catch (error) {
 console.log('Voice UI:', await page.locator('#voice-status').textContent(), await page.locator('#voice-config-error').textContent());
 console.log('Browser errors:', JSON.stringify(errors));
 await page.screenshot({ path: 'artifacts/voice-error.png', fullPage: true });
 throw error;
} finally {
 for (const threadId of new Set(createdThreads)) await context.request.delete(base + '/api/threads/' + threadId).catch(() => {});
 await browser.close();
}
