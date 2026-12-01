import { randomBytes, randomInt, createHash, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { rateLimit } from 'express-rate-limit';

const scrypt = promisify(derive);
const id = () => randomBytes(16).toString('hex');
const now = () => new Date().toISOString();
const digest = value => createHash('sha256').update(value).digest('hex');
const text = (value, min = 1, max = 80) => typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
export const caregiver = member => ['owner', 'admin'].includes(member?.role);
export function visibleSql(member, alias = 't') {
 return { sql: `${alias}.family_id=? AND (${alias}.member_id=? OR (?=1 AND ${alias}.shared=1))`, args: [member.family_id, member.id, caregiver(member) ? 1 : 0] };
}
export function installFamily(app, db, production) {
 db.exec(`CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,name TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS families (id TEXT PRIMARY KEY,name TEXT NOT NULL,invite_code TEXT NOT NULL UNIQUE,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY,family_id TEXT NOT NULL REFERENCES families(id),account_id TEXT UNIQUE REFERENCES accounts(id),name TEXT NOT NULL,name_key TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('owner','admin','member')),status TEXT NOT NULL CHECK(status IN ('pending','active','removed')),created TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS member_names ON members(family_id,name_key) WHERE status!='removed';
 CREATE TABLE IF NOT EXISTS family_sessions (token TEXT PRIMARY KEY,member_id TEXT NOT NULL REFERENCES members(id),expires INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS family_session_member ON family_sessions(member_id);`);
 const columns = db.prepare('PRAGMA table_info(threads)').all().map(c => c.name);
 for (const [name, type] of [['family_id', 'TEXT'], ['member_id','TEXT'], ['shared','INTEGER NOT NULL DEFAULT 0']]) if (!columns.includes(name)) db.exec(`ALTER TABLE threads ADD COLUMN ${name} ${type}`);
 db.exec('CREATE INDEX IF NOT EXISTS threads_family_member ON threads(family_id,member_id)');
 const cookieName = 'an_nhien_session';
 const cookieToken = req => req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
 const auth = req => {
  const token = cookieToken(req); if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db.prepare(`SELECT m.* FROM family_sessions s JOIN members m ON m.id=s.member_id WHERE s.token=? AND s.expires>? AND m.status!='removed'`).get(digest(token), Date.now()) || null;
 };
 function session(res, memberId) {
  const token = randomBytes(32).toString('hex'); const duration = 180 * 86400000;
  db.prepare('DELETE FROM family_sessions WHERE expires<=?').run(Date.now());
  db.prepare('INSERT INTO family_sessions VALUES (?,?,?)').run(digest(token), memberId, Date.now()+duration);
  res.cookie(cookieName, token, { httpOnly:true,secure:production,sameSite:'strict',path:'/',maxAge:duration });
 }
 function info(member) {
  const family = db.prepare('SELECT id,name,created FROM families WHERE id=?').get(member.family_id);
  if (member.role === 'owner') family.inviteCode = db.prepare('SELECT invite_code FROM families WHERE id=?').get(member.family_id).invite_code;
  const me = { id:member.id,name:member.name,role:member.role,status:member.status,hasAccount:Boolean(member.account_id),family_id:member.family_id };
  return { authenticated:true,loginRequired:true,member:me,family };
 }
 function inviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code;
  do { code=Array.from({length:10},()=>chars[randomInt(chars.length)]).join(''); } while(db.prepare('SELECT id FROM families WHERE invite_code=?').get(code));
  return code;
 }
 function transaction(fn) { db.exec('BEGIN IMMEDIATE'); try {const result=fn();db.exec('COMMIT');return result;} catch(error){db.exec('ROLLBACK');throw error;} }
 const limiter = rateLimit({windowMs:15*60000,limit:30,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Bạn thử quá nhiều lần. Vui lòng chờ 15 phút.'}});
 app.get('/api/auth',(req,res)=>{const member=auth(req);res.json(member?info(member):{authenticated:false,loginRequired:true});});
 app.post('/api/register',limiter,async(req,res)=>{
  const {name,email,password,familyName}=req.body;
  const normalized = typeof email==='string'?email.trim().toLowerCase():'';
  if(!text(name,2,60)||!text(familyName,2,80)||!text(normalized,5,254)||!/^\S+@[^\s@]+\.[^\s@]+$/.test(normalized)||typeof password!=='string'||password.length<8||password.length>128) return res.status(400).json({error:'Nhập tên, tên gia đình, email hợp lệ và mật khẩu từ 8–128 ký tự.'});
  if(db.prepare('SELECT id FROM accounts WHERE email=?').get(normalized))return res.status(409).json({error:'Email đã được đăng ký. Hãy chọn Đăng nhập.'});
  const salt=randomBytes(16).toString('hex');const derived=await scrypt(password,salt,64);const accountId=id(),familyId=id(),memberId=id();
  try{
   transaction(()=>{
    db.prepare('INSERT INTO accounts VALUES (?,?,?,?,?)').run(accountId,normalized,`${salt}:${derived.toString('hex')}`,name.trim(),now());
    db.prepare('INSERT INTO families VALUES (?,?,?,?)').run(familyId,familyName.trim(),inviteCode(),now());
    db.prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?)').run(memberId,familyId,accountId,name.trim(),name.trim().normalize('NFKC').toLocaleLowerCase('vi'),'owner','active',now());
   });
  }catch(error){if(db.prepare('SELECT id FROM accounts WHERE email=?').get(normalized))return res.status(409).json({error:'Email đã được đăng ký. Hãy chọn Đăng nhập.'});throw error;}
  session(res,memberId);res.status(201).json(info(authMember(memberId)));
 });
 function authMember(memberId){return db.prepare('SELECT * FROM members WHERE id=?').get(memberId);}
 app.post('/api/login',limiter,async(req,res)=>{
  const {email,password}=req.body;
  if(typeof email!=='string'||email.length>254||typeof password!=='string'||password.length>128)return res.status(400).json({error:'Nhập email và mật khẩu.'});
  const account=db.prepare('SELECT * FROM accounts WHERE email=?').get(email.trim().toLowerCase());
  const [salt,stored]=account?account.password_hash.split(':'):['invalid-login-salt','00'.repeat(64)];
  const derived=await scrypt(password,salt,64);
  if(!account||!timingSafeEqual(derived,Buffer.from(stored,'hex')))return res.status(401).json({error:'Email hoặc mật khẩu chưa đúng.'});
  const member=db.prepare("SELECT * FROM members WHERE account_id=? AND status='active'").get(account.id);
  if(!member)return res.status(403).json({error:'Tài khoản chưa có gia đình đang hoạt động.'});
  session(res,member.id);res.json(info(member));
 });
 app.post('/api/join',limiter,(req,res)=>{
  const {code,name}=req.body;const normalized=typeof code==='string'?code.toUpperCase().replace(/[\s-]/g,''):'';
  if(!text(name,2,60)||!/^[A-Z2-9]{10}$/.test(normalized))return res.status(400).json({error:'Nhập mã gia đình 10 ký tự và tên từ 2–60 ký tự.'});
  const family=db.prepare('SELECT * FROM families WHERE invite_code=?').get(normalized);
  if(!family)return res.status(404).json({error:'Mã gia đình không đúng hoặc đã được thay đổi.'});
  const key=name.trim().normalize('NFKC').toLocaleLowerCase('vi');
  if(db.prepare("SELECT id FROM members WHERE family_id=? AND name_key=? AND status!='removed'").get(family.id,key))return res.status(409).json({error:'Tên này đã có trong gia đình. Chọn tên phân biệt hoặc nhờ chủ gia đình xử lý hồ sơ cũ.'});
  const memberId=id();db.prepare('INSERT INTO members VALUES (?,?,?,?,?,?,?,?)').run(memberId,family.id,null,name.trim(),key,'member','pending',now());
  session(res,memberId);res.status(201).json(info(authMember(memberId)));
 });
 app.post('/api/logout',(req,res)=>{const token=cookieToken(req);if(token)db.prepare('DELETE FROM family_sessions WHERE token=?').run(digest(token));res.clearCookie(cookieName,{path:'/',secure:production,sameSite:'strict'}).json({ok:true});});
 app.use('/api',(req,res,next)=>{req.member=auth(req);if(!req.member)return res.status(401).json({error:'Vui lòng đăng nhập hoặc tham gia bằng mã gia đình.'});res.locals.member=req.member;next();});
 app.get('/api/family',(req,res)=>{
  const member=req.member;
  const members=caregiver(member)&&member.status==='active'?db.prepare("SELECT id,name,role,status,created FROM members WHERE family_id=? AND status!='removed' ORDER BY created,rowid").all(member.family_id):[{id:member.id,name:member.name,role:member.role,status:member.status,created:member.created}];
  res.json({...info(member),members});
 });
 app.use('/api',(req,res,next)=>req.member.status==='active'?next():res.status(403).json({error:'Đang chờ chủ gia đình duyệt yêu cầu tham gia.',code:'approval_required'}));
 function manage(req,res,ownerOnly=false){if(ownerOnly?req.member.role!=='owner':!caregiver(req.member)){res.status(403).json({error:'Bạn không có quyền quản lý thao tác này.'});return false;}return true;}
 app.post('/api/family/code', (req,res)=>{if(!manage(req,res,true))return;const code=inviteCode();db.prepare('UPDATE families SET invite_code=? WHERE id=?').run(code,req.member.family_id);res.json({inviteCode:code});});
 app.patch('/api/family',(req,res)=>{if(!manage(req,res,true))return;if(!text(req.body.name,2,80))return res.status(400).json({error:'Tên gia đình cần từ 2–80 ký tự.'});db.prepare('UPDATE families SET name=? WHERE id=?').run(req.body.name.trim(),req.member.family_id);res.json(info(req.member));});
 app.patch('/api/family/members/:id',(req,res)=>{
  if(!manage(req,res))return;
  const target=db.prepare("SELECT * FROM members WHERE id=? AND family_id=? AND status!='removed'").get(req.params.id,req.member.family_id);
  if(!target)return res.status(404).json({error:'Không tìm thấy thành viên.'});
  if(target.role==='owner'||target.id===req.member.id||(target.role==='admin'&&req.member.role!=='owner'))return res.status(403).json({error:'Không được thay đổi chủ gia đình hoặc quyền của chính mình.'});
  const {action}=req.body;
  if(action==='approve'&&target.status==='pending'){db.prepare("UPDATE members SET status='active' WHERE id=?").run(target.id);}
  else if(action==='remove'){
   transaction(()=>{db.prepare("UPDATE members SET status='removed' WHERE id=?").run(target.id);db.prepare('DELETE FROM family_sessions WHERE member_id=?').run(target.id);});
  }else if(['promote','demote'].includes(action)&&req.member.role==='owner'&&target.status==='active'){
   db.prepare('UPDATE members SET role=? WHERE id=?').run(action==='promote'?'admin':'member',target.id);
  }else return res.status(400).json({error:'Thao tác hoặc trạng thái không hợp lệ.'});
  res.json({ok:true});
 });
 return {info};
}
