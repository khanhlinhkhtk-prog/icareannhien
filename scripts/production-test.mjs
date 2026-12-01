import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const artifacts = resolve('artifacts'); mkdirSync(artifacts, { recursive: true });
const root = mkdtempSync(join(artifacts, 'production-test-'));
const port = 33000 + Math.floor(Math.random() * 10000);
const base = 'http://127.0.0.1:' + port;
const password = 'only-for-production-test';
let child;
async function stop() { if (child && child.exitCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; } child = null; }
async function start(authRequired = false, hasPassword = true) {
 child = spawn(process.execPath, ['server.mjs'], { cwd: resolve('.'), env: { ...process.env, NODE_ENV: 'production', PORT: String(port), DATA_DIR: root, AUTH_REQUIRED: String(authRequired), APP_PASSWORD: hasPassword ? password : '' }, stdio: ['ignore','pipe','pipe'], windowsHide: true });
 let output = '';
 child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { output += chunk; });
 for (let attempt = 0; attempt < 80; attempt++) {
  if (child.exitCode !== null) return { exited: true, output };
  if (output.includes('An Nhien running')) return { exited: false, output };
  await new Promise(resolve => setTimeout(resolve, 100));
 }
 throw new Error('Production server did not start: ' + output);
}
async function call(path, { method = 'GET', data, cookie } = {}) {
 const response = await fetch(base + path, { method, headers: { ...(data ? { 'Content-Type':'application/json' } : {}), ...(cookie ? { Cookie:cookie } : {}) }, body: data ? JSON.stringify(data) : undefined });
 return { response, body: await response.json().catch(() => null) };
}
try {
 assert.equal((await start(false, false)).exited, false);
 assert.equal((await call('/health')).body.status, 'ok');
 assert.equal((await call('/api/auth')).body.loginRequired, false);
 const thread = (await call('/api/threads', { method:'POST', data:{ mode:'companion' } })).body;
 const message = (await call('/api/transcripts', { method:'POST', data:{ threadId:thread.id, role:'user', text:'Kiểm tra dữ liệu sau khi khởi động lại.' } })).body;
 const recording = (await call('/api/recordings', { method:'POST', data:{ threadId:thread.id, audio:Buffer.alloc(100).toString('base64'), mime:'audio/wav', speaker:'user' } })).body;
 await stop(); await start(false, false);
 const detail = (await call('/api/threads/' + thread.id)).body;
 assert.equal(detail.messages[0].id, message.id); assert.equal(detail.files[0].id, recording.id);
 assert.equal((await fetch(base + '/api/files/' + recording.id)).status, 200);
 console.log('PASS: production opens without password; SQLite and audio survive process restart.');
 await stop(); await start(true);
 assert.equal((await call('/api/state')).response.status, 401);
 assert.equal((await call('/api/files/' + recording.id)).response.status, 401);
 assert.equal((await call('/api/login', { method:'POST',data:{ password:'wrong' } })).response.status, 401);
 const login = await call('/api/login', { method:'POST',data:{ password } }); assert.equal(login.response.status, 200);
 const cookieHeader = login.response.headers.get('set-cookie'); assert.match(cookieHeader, /HttpOnly/); assert.match(cookieHeader,/Secure/); assert.match(cookieHeader,/SameSite=Strict/);
 const cookie = cookieHeader.split(';')[0]; assert.equal((await call('/api/state',{cookie})).response.status,200);
 await stop(); await start(true);
 assert.equal((await call('/api/state',{cookie})).response.status,200);
 await call('/api/logout',{method:'POST',data:{},cookie}); assert.equal((await call('/api/state',{cookie})).response.status,401);
 console.log('PASS: optional login, secure cookie, file protection, persistent sessions and logout.');
 await stop(); const missing = await start(true,false); assert.equal(missing.exited,true); assert.match(missing.output,/APP_PASSWORD is required/);
 console.log('PASS: protected production mode refuses to start without a password.');
} finally {
 await stop();
 // Only remove the temporary directory created by this test inside artifacts.
 if (dirname(root) === artifacts && root.startsWith(join(artifacts,'production-test-'))) rmSync(root,{recursive:true,force:true});
}
