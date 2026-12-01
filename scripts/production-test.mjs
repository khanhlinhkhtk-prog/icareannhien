import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { request } from '@playwright/test';
import { testFamily } from './test-session.mjs';
import { DatabaseSync } from 'node:sqlite';
const artifacts=resolve('artifacts');mkdirSync(artifacts,{recursive:true});const root=mkdtempSync(join(artifacts,'production-test-'));
const port=33000+Math.floor(Math.random()*10000),base='http://127.0.0.1:'+port;let child;
const legacy=new DatabaseSync(join(root,'care.sqlite'));legacy.exec("CREATE TABLE threads (id TEXT PRIMARY KEY,mode TEXT NOT NULL,title TEXT NOT NULL,created TEXT NOT NULL); INSERT INTO threads VALUES ('legacy-thread','companion','Legacy private data','2026-12-01T00:00:00Z');");legacy.close();
async function stop(){if(child&&child.exitCode===null){const ended=once(child,'exit');child.kill();await ended;}child=null;}
async function start(){
 child=spawn(process.execPath,['server.mjs'],{cwd:resolve('.'),env:{...process.env,NODE_ENV:'production',PORT:String(port),DATA_DIR:root,AUTH_REQUIRED:'false',APP_PASSWORD:''},stdio:['ignore','pipe','pipe'],windowsHide:true});let output='';
 child.stdout.on('data',chunk=>{output+=chunk;});child.stderr.on('data',chunk=>{output+=chunk;});
 for(let n=0;n<80;n++){if(child.exitCode!==null)throw Error(output);if(output.includes('An Nhien running'))return;await new Promise(r=>setTimeout(r,100));}throw Error('Server timeout: '+output);
}
let client=await request.newContext({baseURL:base});
try{
 await start();assert.equal((await client.get('/health')).status(),200);assert.equal((await client.get('/api/state')).status(),401);
 const a=await testFamily(client,base);const cookies=await client.storageState();const cookie=cookies.cookies.find(c=>c.name==='an_nhien_session');assert.equal(cookie.httpOnly,true);assert.equal(cookie.secure,true);assert.equal(cookie.sameSite,'Strict');
 await client.dispose();client=await request.newContext({baseURL:base,extraHTTPHeaders:{Cookie:`${cookie.name}=${cookie.value}`}});
 assert.equal((await client.get('/api/threads/legacy-thread')).status(),404);assert.equal((await client.get('/api/state').then(r=>r.json())).threads.length,0);
 const thread=await client.post('/api/threads',{data:{mode:'companion'}}).then(r=>r.json());
 await client.post('/api/transcripts',{data:{threadId:thread.id,role:'user',text:'Dữ liệu kiểm tra sau restart.'}});
 const file=await client.post('/api/recordings',{data:{threadId:thread.id,mime:'audio/wav',speaker:'user',audio:Buffer.alloc(100).toString('base64')}}).then(r=>r.json());
 await stop();await start();const detail=await client.get('/api/threads/'+thread.id).then(r=>r.json());assert.equal(detail.messages.length,1);assert.equal(detail.files[0].id,file.id);assert.equal((await client.get('/api/files/'+file.id)).status(),200);
 const family=await client.get('/api/family').then(r=>r.json());assert.equal(family.family.inviteCode,a.family.inviteCode);
 console.log('PASS: production starts, requires family session regardless of legacy AUTH_REQUIRED, and preserves accounts, family, session, chat and audio after restart.');
 await client.post('/api/logout',{data:{}});assert.equal((await client.get('/api/state')).status(),401);
 const login=await client.post('/api/login',{data:{email:a.credentials.email,password:a.credentials.password}});assert.equal(login.status(),200);assert.match(login.headers()['set-cookie'],/HttpOnly/);assert.match(login.headers()['set-cookie'],/Secure/);assert.match(login.headers()['set-cookie'],/SameSite=Strict/);
 console.log('PASS: secure session cookie, owner login and logout.');
 await stop();const saved=new DatabaseSync(join(root,'care.sqlite'));assert.equal(saved.prepare("SELECT COUNT(*) AS n FROM threads WHERE id='legacy-thread'").get().n,1);const account=saved.prepare('SELECT password_hash FROM accounts WHERE email=?').get(a.credentials.email);assert.ok(!account.password_hash.includes(a.credentials.password));assert.match(account.password_hash,/^[a-f0-9]{32}:[a-f0-9]{128}$/);saved.close();console.log('PASS: legacy data preserved but hidden from new families; account password uses salted scrypt.');
}finally{await stop();await client.dispose();if(dirname(root)===artifacts&&root.startsWith(join(artifacts,'production-test-')))rmSync(root,{recursive:true,force:true});}
