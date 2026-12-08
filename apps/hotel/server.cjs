'use strict';
// 无第三方依赖：Node 24内置HTTP、SQLite与密码哈希；事务落盘后才反馈保存成功。
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
const {backup}=require('node:sqlite');
const {openDatabase}=require('../../storage/database.cjs');
const courseSession=require('../../storage/course-session.cjs');
(async()=>{
const {seed,evaluate,upgrade}=require('./domain.cjs');
const RecruitScore=require('./public/recruit-score.js');
const RECRUIT_RATE_KEYS=['screenRate','invitationRate','attendanceRate','interviewRate','secondRate','offerRate','entryRate'];
function recruitDetail(v4){
 if(!v4)return null;
 const screening=Object.values(v4.screening||{}).filter(x=>x&&x.decision);
 const records=Object.values(v4.selectionRecords||{});
 const measurements=Object.values(v4.measurements||{});
 const rates=(v4.reportAnswers&&v4.reportAnswers.rates)||{};
 return{
  job:{title:String(v4.job?.title||''),headcount:Number(v4.job?.headcount||0),published:!!v4.published},
  channel:{count:Array.isArray(v4.channelSelection)?v4.channelSelection.length:0,cost:Number(v4.channelSubmitted?.totals?.cost||0),reasonLength:String(v4.channelReason||'').trim().length,submitted:!!v4.channelSubmitted},
  screening:{handled:screening.length,A:screening.filter(x=>x.decision==='A').length,B:screening.filter(x=>x.decision==='B').length,C:screening.filter(x=>x.decision==='C').length},
  selection:{invites:Object.keys(v4.invitations||{}).length,measured:measurements.filter(m=>m&&m.mbti&&m.belbin&&m.mbti.status==='completed'&&m.belbin.status==='completed').length,records:records.length,offers:records.filter(r=>r&&['sent','accepted','declined','onboarded'].includes(r.offerStatus)).length,onboarded:records.filter(r=>r&&r.offerStatus==='onboarded').length},
  report:{filled:RECRUIT_RATE_KEYS.filter(k=>String(rates[k]??'').trim()!=='').length,weakest:String(v4.reportAnswers?.weakest||''),actionLength:String(v4.reportAnswers?.action||'').trim().length}
 };
}
function moduleDetail(s){
 const policy=s.schedulePolicies?.['2026-10-19_前厅部']||null;
 const front=(s.employees||[]).filter(e=>e.dept==='前厅部'&&e.status!=='离职');
 const payrollCases=s.payrollCases||[],payrollReviews=s.payrollReviews||{};
 const reviewed=payrollCases.filter(c=>payrollReviews[c.employeeId]).length;
 const exact=payrollCases.filter(c=>{const r=payrollReviews[c.employeeId],x=c.expected||{};return!!r&&Math.abs(Number(r.gross)-Number(x.gross))<=1&&Math.abs(Number(r.net)-Number(x.net))<=1;}).length;
 const notes=payrollCases.filter(c=>String(payrollReviews[c.employeeId]?.note||'').trim().length>=20).length;
 const perf=s.performance?.E0005,cal=s.performanceCalibration?.['客房部'];
 const plan=s.trainingPlan||{},groups=Object.keys(s.requiredTraining||{});
 const contracts=s.contractReviews||[];
 return{
  schedule:{policy:policy?{occupancy:Number(policy.occupancy),early:Number(policy.early),middle:Number(policy.middle),night:Number(policy.night),maxHours:Number(policy.maxHours)}:null,leave:(s.leaveRequests||[]).length,overtime:front.reduce((a,e)=>a+Number(e.ot||0),0)},
  payroll:{reviewed,exact,notes},
  performance:{kpiCount:Array.isArray(perf?.kpis)?perf.kpis.length:0,weight:Array.isArray(perf?.kpis)?perf.kpis.reduce((a,k)=>a+Number(k.weight||0),0):0,scores:Array.isArray(perf?.kpis)?perf.kpis.map(k=>Number(k.score)).join('/'):'',calibration:cal?['a','b','c','d','e'].map(k=>Number(cal[k]||0)).join('/'):''},
  training:{configured:groups.filter(k=>Array.isArray(plan[k])&&plan[k].length>=3).length,enrolled:(s.courses||[]).filter(c=>Array.isArray(c.members)&&c.members.length>=2).length},
  relations:{contracts:contracts.filter(c=>c&&c.decision).length,contractTotal:contracts.length,transfer:s.relationCases?.transfer?.status||'',discipline:s.relationCases?.discipline?.status||'',grievance:s.relationCases?.grievance?.status||'',exitStep:Number((s.employees||[]).find(e=>e.id==='E0011')?.exitStep||0)}
 };
}
const PORT=Number(process.env.PORT||8787),HOST=process.env.HOST||'0.0.0.0';
const dataDir=process.env.DATA_DIR||path.join(__dirname,'data');fs.mkdirSync(dataDir,{recursive:true});
const storage=await openDatabase('hotel',path.join(dataDir,'hotel.sqlite'));
const configPath=path.join(dataDir,'config.json');
if(!storage.remote&&!fs.existsSync(configPath))fs.writeFileSync(configPath,JSON.stringify({teacherPassword:process.env.TEACHER_PASSWORD||crypto.randomBytes(18).toString('base64url'),classCode:process.env.CLASS_CODE||crypto.randomBytes(9).toString('base64url')},null,2));
const config=storage.remote?{teacherPassword:process.env.TEACHER_PASSWORD,classCode:process.env.CLASS_CODE}:JSON.parse(fs.readFileSync(configPath,'utf8'));
const sql=storage.db;
sql.exec(`PRAGMA journal_mode=${process.env.SQLITE_JOURNAL_MODE==='DELETE'?'DELETE':'WAL'};PRAGMA synchronous=FULL;PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,password TEXT NOT NULL,state TEXT,version INTEGER NOT NULL DEFAULT 1,updated TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS logs(seq INTEGER PRIMARY KEY AUTOINCREMENT,op_id TEXT UNIQUE,user_id TEXT NOT NULL,name TEXT NOT NULL,time TEXT NOT NULL,action TEXT NOT NULL,detail TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS assignments(id TEXT PRIMARY KEY,title TEXT NOT NULL,date TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS revisions(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL,version INTEGER NOT NULL,state TEXT NOT NULL,time TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS teacher_demo(teacher_id TEXT PRIMARY KEY,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY,value INTEGER NOT NULL);INSERT OR IGNORE INTO metadata VALUES('revision',0);`);
const now=()=>new Date().toISOString(), hash=p=>{const salt=crypto.randomBytes(16).toString('hex');return salt+':'+crypto.scryptSync(p,salt,64).toString('hex');};
function checkPassword(p,h){try{const [salt,digest]=h.split(':');return crypto.timingSafeEqual(crypto.scryptSync(p,salt,64),Buffer.from(digest,'hex'));}catch{return false;}}
sql.prepare('INSERT OR IGNORE INTO users(id,name,role,password,state,updated) VALUES(?,?,?,?,?,?)').run('teacher','授课教师','teacher',hash(config.teacherPassword),null,now());
sql.prepare('INSERT OR IGNORE INTO assignments VALUES(?,?,?)').run('A0','完成六个业务情景；每次操作将自动同步到教师端。','2026-10-20');
const rates=new Map();
const error=(status,message)=>Object.assign(new Error(message),{status});
function transaction(fn){sql.exec('SAVEPOINT business');try{const result=fn();sql.exec('RELEASE business');return result;}catch(e){sql.exec('ROLLBACK TO business; RELEASE business');throw e;}}
function changed(userId){sql.exec("UPDATE metadata SET value=value+1 WHERE key='revision'");}
function audit(user,action,detail,id=crypto.randomUUID()){sql.prepare('INSERT OR IGNORE INTO logs(op_id,user_id,name,time,action,detail) VALUES(?,?,?,?,?,?)').run(id,user.id,user.name,now(),action,String(detail).slice(0,10000));}
function cleanJSON(o,depth=0){if(depth>30)throw error(400,'数据嵌套过深');if(o&&typeof o==='object'){for(const k of Object.keys(o)){if(['__proto__','constructor','prototype'].includes(k))throw error(400,'非法数据键');cleanJSON(o[k],depth+1);}}}
function validateState(s){
 upgrade(s);cleanJSON(s);if(!s||typeof s!=='object')throw error(400,'业务数据无效');
 for(const key of ['employees','jobs','candidates','courses','events'])if(!Array.isArray(s[key])||s[key].length>5000)throw error(400,'业务列表无效：'+key);
 for(const key of ['pay','shifts','performance','decisions','effects','payrollReviews','trainingPlan','relationCases','performanceCalibration'])if(!s[key]||typeof s[key]!=='object'||Array.isArray(s[key]))throw error(400,'业务字段无效：'+key);
 const ids=new Set();for(const e of s.employees){if(!e||!/^E[A-Z0-9]+$/.test(e.id)||ids.has(e.id)||typeof e.name!=='string'||!e.name.trim()||e.name.length>60||!['在职','请假','离职'].includes(e.status)||!Number.isFinite(e.base)||e.base<0||e.base>100000||!Number.isFinite(e.score)||e.score<0||e.score>100||!Number.isFinite(e.ot)||e.ot<0||e.ot>1000)throw error(400,'员工字段不合法');ids.add(e.id);}
 if(['E0002','E0005','E0011'].some(id=>!ids.has(id)))throw error(400,'任务员工档案不可删除');
 for(const arr of [s.jobs,s.candidates,s.courses]){const seen=new Set();for(const x of arr){if(!x||typeof x.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(x.id)||seen.has(x.id))throw error(400,'业务编号无效');seen.add(x.id);}}
 for(const j of s.jobs)if(typeof j.title!=='string'||!j.title.trim()||!Number.isInteger(j.count)||j.count<1||j.count>1000)throw error(400,'招聘职位无效');
 if(!s.jobs.some(j=>j.curriculum==='v2'))throw error(400,'课程岗位不可删除');
 for(const c of s.candidates)if(!s.jobs.some(j=>j.id===c.job)||!Number.isFinite(c.skill)||c.skill<0||c.skill>100||!Number.isFinite(c.exp)||c.exp<0)throw error(400,'候选人数据无效');
 for(const shifts of Object.values(s.shifts))if(!Array.isArray(shifts)||shifts.length!==7||shifts.some(x=>!['早班','中班','夜班','休'].includes(x)))throw error(400,'排班数据无效');
 for(const [k,v] of Object.entries(s.pay))if(!Number.isFinite(v)||v<0)throw error(400,'薪酬参数无效');
 if(s.pay.monthlyHours<1||s.pay.insurance>1)throw error(400,'薪酬参数超出范围');
 for(const k of ['service','turnover'])if(!Number.isFinite(s.effects[k]))throw error(400,'情境影响数据无效');
 for(const r of Object.values(s.performance))if(!r||!Array.isArray(r.kpis)||r.kpis.length!==3||r.kpis.some(k=>!Number.isFinite(k.score)||k.score<0||k.score>100||!Number.isFinite(k.weight)||k.weight<=0)||r.kpis.reduce((a,k)=>a+k.weight,0)!==100||['cause','action','note','review'].some(k=>typeof r[k]!=='string'))throw error(400,'绩效记录不合法');
 for(const c of s.courses)if(!Array.isArray(c.members)||!c.ratings||c.members.some(id=>typeof id!=='string'))throw error(400,'培训记录无效');
 return s;
}
async function body(req){req.setEncoding('utf8');let data='';for await(const part of req){data+=part;if(Buffer.byteLength(data)>4*1024*1024)throw error(413,'提交数据超过4MB');}try{return JSON.parse(data||'{}');}catch{throw error(400,'请求JSON无效');}}
function json(res,status,value,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(value));}
function auth(req){const cookie=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('hotel_session='));if(!cookie)return null;const token=courseSession.hotelKey(cookie.slice(14));const u=sql.prepare('SELECT u.*,s.token AS token FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?').get(token,Date.now());return u&&courseSession.allowed(u,token)?u:null;}
const classes=require('./classes.cjs')({sql,body,json,error,audit,changed,config});
function snapshot(user){const u=sql.prepare('SELECT * FROM users WHERE id=?').get(user.id);if(u.role==='student'&&u.state){const s=JSON.parse(u.state);if(upgrade(s)){const version=u.version+1,updated=now();sql.prepare('UPDATE users SET state=?,version=?,updated=? WHERE id=?').run(JSON.stringify(s),version,updated,u.id);u.state=JSON.stringify(s);u.version=version;u.updated=updated;}}return{session:{id:u.id,name:u.name,teacher:u.role==='teacher',classId:u.class_id,access:classes.access(u)},student:u.role==='student'?{id:u.id,name:u.name,state:JSON.parse(u.state),version:u.version,updated:u.updated}:null,assignments:sql.prepare('SELECT * FROM assignments ORDER BY rowid').all()};}
function requireTeacher(u){if(u.role!=='teacher')throw error(403,'仅教师可执行此操作');}
// 教师课堂演练使用独立存档：与任何学生 users 记录完全隔离，也不进入班级统计与学生名单。
const DEMO_PREFIX='__demo_';
const demoId=u=>DEMO_PREFIX+crypto.createHash('sha256').update(String(u.id)).digest('hex').slice(0,24);
function demoAccess(){return{entry:true,write:true,submit:true,score:true,stage:'教师演练',name:'教师演练',modules:['employees','recruit','schedule','payroll','performance','training','relations']};}
function demoRow(u){
 let r=sql.prepare('SELECT * FROM teacher_demo WHERE teacher_id=?').get(u.id);
 if(!r){const initial=JSON.stringify(seed());sql.prepare('INSERT INTO teacher_demo(teacher_id,state,version,updated) VALUES(?,?,?,?)').run(u.id,initial,1,now());r=sql.prepare('SELECT * FROM teacher_demo WHERE teacher_id=?').get(u.id);}
 const s=JSON.parse(r.state);
 if(upgrade(s)){const version=r.version+1,updated=now();sql.prepare('UPDATE teacher_demo SET state=?,version=?,updated=? WHERE teacher_id=?').run(JSON.stringify(s),version,updated,u.id);r.state=JSON.stringify(s);r.version=version;r.updated=updated;}
 return r;
}
function demoSnapshot(u){
 const r=demoRow(u),s=JSON.parse(r.state),id=demoId(u);
 return{session:{id,name:u.name+' · 教学演练',teacher:false,demo:true,classId:'__demo',access:demoAccess()},student:{id,name:'教学演练',state:s,version:r.version,updated:r.updated},assignments:sql.prepare('SELECT * FROM assignments ORDER BY rowid').all()};
}
function cookie(value,secure=false){return 'hotel_session='+value+'; HttpOnly; SameSite=Strict; Path=/hotel/; Max-Age=2592000'+(secure?'; Secure':'');}
const learningRoute=require('./learning.cjs')({sql,body,json,error,audit,changed,evaluate,now,classes});
const accountBridge=require('../../storage/account-bridge.cjs')({
 get:id=>sql.prepare('SELECT * FROM users WHERE id=?').get(id),check:(password,u)=>checkPassword(password,u.password),
 enrollment:b=>{const c=classes.get(b.classId||'default');if(!c.entry||!c.enrollment)throw error(423,'本班未开放新生注册')},
 create:b=>sql.prepare('INSERT INTO users(id,name,role,password,state,updated,class_id) VALUES(?,?,?,?,?,?,?)').run(b.id,b.name,b.role,hash(b.provision),b.role==='student'?JSON.stringify(seed()):null,now(),b.role==='student'?(b.classId||'default'):'default'),
 session:u=>{classes.requireAccess(u);const token=courseSession.create(u.role);sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(courseSession.hotelKey(token),u.id,Date.now()+30*86400000);audit(u,'统一账号登录','通过账号中心进入课堂');changed(u.id);return{token,cookie:cookie(token,process.env.SECURE_COOKIE==='1')}},
 revoke:token=>sql.prepare('DELETE FROM sessions WHERE token=?').run(courseSession.hotelKey(token)),
 revokeTeacher:id=>sql.prepare('DELETE FROM sessions WHERE user_id=?').run(id)
});
const agentBridge=require('../../agent/course-adapter.cjs')({db:sql,course:'hotel',evaluate});
const server=http.createServer(storage.wrap(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','SAMEORIGIN');
 try{
 const url=new URL(req.url,'http://localhost'),route=url.pathname.replace(/^\/hotel(?=\/|$)/,'')||'/';
 if(!route.startsWith('/api/')&&!['GET','HEAD'].includes(req.method))throw error(405,'页面仅支持读取');
 if(req.method!=='GET'&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)throw error(403,'拒绝跨站请求');
 if(route==='/api/classes/public'&&req.method==='GET')return json(res,200,{classes:classes.all().map(c=>({id:c.id,name:c.name,entry:c.entry,enrollment:c.enrollment,stage:c.stage}))});
 if(route==='/api/health')return json(res,200,{ok:true,product:'hotel-hr-v2',storage:'SQLite',time:now()});
 if(route==='/api/agent-bridge'&&req.method==='POST')return json(res,200,agentBridge(req,await body(req)));
 if(route==='/api/account-bridge'&&req.method==='POST')return json(res,200,accountBridge(req,await body(req)));
 if(route==='/api/login'&&req.method==='POST'){
   if(process.env.UNIFIED_ACCOUNTS==='1')throw error(410,'请使用独立的学生端或教师端登录入口');
   const ip=req.socket.remoteAddress,rate=rates.get(ip)||{n:0,at:Date.now()};if(Date.now()-rate.at>60000){rate.n=0;rate.at=Date.now();}if(++rate.n>40)throw error(429,'尝试过于频繁，请稍后重试');rates.set(ip,rate);
   const b=await body(req);const teacher=b.role==='teacher',id=teacher?'teacher':String(b.id||'').trim(),name=String(b.name||'').trim(),password=String(b.password||'');
   if(!/^[A-Za-z0-9_-]{1,40}$/.test(id)||['__proto__','constructor','prototype'].includes(id)||(!teacher&&id==='teacher'))throw error(400,'学号格式无效');
   let u=sql.prepare('SELECT * FROM users WHERE id=?').get(id);
   const selected=teacher?null:classes.get(b.classId||u?.class_id||'default');
   if(!teacher){if(u&&u.class_id!==selected.id)throw error(403,'该学号属于其他班级，请选择原班级或联系教师调整');if(!selected.entry)throw error(423,'该班暂未开放进入');if(!u&&!selected.enrollment)throw error(423,'该班已关闭新生注册');}
   if(!u){if(teacher||b.classCode!==selected.code)throw error(403,'班级口令不正确');if(!name||name.length>30||password.length<6||password.length>128)throw error(400,'首次进入须填写姓名并设置至少6位密码');sql.prepare('INSERT INTO users(id,name,role,password,state,updated) VALUES(?,?,?,?,?,?)').run(id,name,'student',hash(password),JSON.stringify(seed()),now());sql.prepare('UPDATE users SET class_id=? WHERE id=?').run(selected.id,id);u=sql.prepare('SELECT * FROM users WHERE id=?').get(id);}
   if(password.length>128||!checkPassword(password,u.password)||(!teacher&&name!==u.name))throw error(401,'姓名、学号或密码不匹配，请核对；忘记密码请联系教师');
   const token=crypto.randomBytes(32).toString('hex');sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(crypto.createHash('sha256').update(token).digest('hex'),u.id,Date.now()+30*86400000);audit(u,'登录','通过网址进入课堂系统');changed(u.id);
   return json(res,200,snapshot(u),{'Set-Cookie':cookie(token,process.env.SECURE_COOKIE==='1')});
 }
 if(route.startsWith('/api/')){
   const u=auth(req);if(!u)throw error(401,'登录已失效，请重新登录；已保存的数据仍在服务器');
   if(route.startsWith('/api/classes')){if(u.role!=='teacher')throw error(403,'仅教师可管理班级');if(await classes.route(req,res,route,u))return;}
   if(!['/api/session','/api/logout','/api/events'].includes(route))classes.requireAccess(u);
   if(await learningRoute(req,res,route,u))return;
   if(route==='/api/session'&&req.method==='GET')return json(res,200,snapshot(u));
   if(route==='/api/logout'&&req.method==='POST'){sql.prepare('DELETE FROM sessions WHERE token=?').run(u.token);return json(res,200,{ok:true},{'Set-Cookie':'hotel_session=; Path=/hotel/; HttpOnly; SameSite=Strict; Max-Age=0'});}
   if(route==='/api/events'&&req.method==='GET'){
     // 204 also tells older EventSource clients to stop reconnecting.
     res.writeHead(204,{'Cache-Control':'no-store'});return res.end();
   }
   if(route==='/api/state'&&req.method==='PUT'){
     if(u.role!=='student')throw error(403,'教师不能覆盖学生业务数据');const b=await body(req);if(b.studentId!==u.id)throw error(409,'浏览器已切换账号，已阻止把本页数据写入其他学生档案');
     const result=transaction(()=>{const current=sql.prepare('SELECT * FROM users WHERE id=?').get(u.id);if(b.version!==current.version)throw error(409,'其他页面已更新该学号数据，请先处理版本冲突，服务器记录没有被覆盖');const previous=JSON.parse(current.state);upgrade(previous);const s=validateState(b.state);classes.checkState(u,s,previous);s.taskResults=previous.taskResults;
       const logs=Array.isArray(b.logs)?b.logs:[];if(logs.length>500)throw error(400,'单次操作日志过多');
       for(const l of logs){if(!l||typeof l.id!=='string'||l.id.length>100||typeof l.action!=='string'||typeof l.detail!=='string')throw error(400,'操作记录格式无效');audit(u,l.action.slice(0,100),l.detail,u.id+':'+l.id);}
       sql.prepare('INSERT INTO revisions(user_id,version,state,time) VALUES(?,?,?,?)').run(u.id,current.version,current.state,now());
       sql.prepare('DELETE FROM revisions WHERE user_id=? AND id NOT IN (SELECT id FROM revisions WHERE user_id=? ORDER BY id DESC LIMIT 20)').run(u.id,u.id);
       const version=current.version+1,updated=now();sql.prepare('UPDATE users SET state=?,version=?,updated=? WHERE id=?').run(JSON.stringify(s),version,updated,u.id);return{version,updated,taskResults:s.taskResults};});changed(u.id);return json(res,200,result);
   }
   if(route==='/api/tasks/submit'&&req.method==='POST'){
     if(u.role!=='student')throw error(403,'请使用学生账号');const b=await body(req);if(b.studentId!==u.id)throw error(409,'浏览器已切换账号，请重新登录当前学生');if(!['task1','task2','task3','task4','task5','task6'].includes(b.id))throw error(400,'未知任务');
     classes.requireAccess(u,'score',({task1:'recruit',task2:'schedule',task3:'performance',task4:'relations',task5:'payroll',task6:'training'})[b.id]);
     const r=transaction(()=>{const current=sql.prepare('SELECT * FROM users WHERE id=?').get(u.id);if(b.version!==current.version)throw error(409,'版本已变化，请刷新后评分');const s=JSON.parse(current.state);if(s.taskResults[b.id])return snapshot(u);const p=evaluate(s,b.id);if(!p.checks.every(Boolean))throw error(400,'业务步骤尚未完成，服务器拒绝结算');s.taskResults[b.id]={score:p.score,date:now()};sql.prepare('UPDATE users SET state=?,version=version+1,updated=? WHERE id=?').run(JSON.stringify(s),now(),u.id);audit(u,'任务评分',b.id+' / '+p.score+'分（服务器判定）');return snapshot(u);});changed(u.id);return json(res,200,r);
   }
   if(route==='/api/assignments'&&req.method==='GET')return json(res,200,{assignments:sql.prepare('SELECT * FROM assignments ORDER BY rowid').all()});
   if(route==='/api/assignments'&&req.method==='POST'){requireTeacher(u);const b=await body(req);if(typeof b.title!=='string'||b.title.trim().length<5||b.title.length>1000)throw error(400,'任务要求须为5—1000字');sql.prepare('INSERT INTO assignments VALUES(?,?,?)').run(crypto.randomUUID(),b.title.trim(),now().slice(0,10));audit(u,'下发任务',b.title);changed('assignments');return json(res,200,{ok:true});}
   if(route==='/api/teacher/demo/session'&&req.method==='GET'){requireTeacher(u);return json(res,200,demoSnapshot(u));}
   if(route==='/api/teacher/demo/state'&&req.method==='PUT'){
     requireTeacher(u);const b=await body(req),id=demoId(u);if(b.studentId!==id)throw error(409,'演练存档与当前教师身份不匹配');
     const result=transaction(()=>{const current=demoRow(u);if(b.version!==current.version)throw error(409,'演练存档已在其他页面更新，请刷新后重试');const previous=JSON.parse(current.state);upgrade(previous);const s=validateState(b.state);s.taskResults=previous.taskResults;
       const logs=Array.isArray(b.logs)?b.logs:[];if(logs.length>500)throw error(400,'单次操作日志过多');
       for(const l of logs){if(!l||typeof l.id!=='string'||l.id.length>100||typeof l.action!=='string'||typeof l.detail!=='string')throw error(400,'操作记录格式无效');audit({id,name:'教学演练'},l.action.slice(0,100),l.detail,id+':'+l.id);}
       const version=current.version+1,updated=now();sql.prepare('UPDATE teacher_demo SET state=?,version=?,updated=? WHERE teacher_id=?').run(JSON.stringify(s),version,updated,u.id);return{version,updated,taskResults:s.taskResults};});changed(id);return json(res,200,result);
   }
   if(route==='/api/teacher/demo/reset'&&req.method==='POST'){
     requireTeacher(u);const id=demoId(u);const result=transaction(()=>{const current=demoRow(u),version=current.version+1,updated=now();sql.prepare('UPDATE teacher_demo SET state=?,version=?,updated=? WHERE teacher_id=?').run(JSON.stringify(seed()),version,updated,u.id);sql.prepare('DELETE FROM logs WHERE user_id=?').run(id);return{version,updated};});changed(id);return json(res,200,{ok:true,...result});
   }
   if(route==='/api/teacher/demo/submit'&&req.method==='POST'){
     requireTeacher(u);const b=await body(req);if(!['task1','task2','task3','task4','task5','task6'].includes(b.id))throw error(400,'未知任务');const id=demoId(u);if(b.studentId&&b.studentId!==id)throw error(409,'演练存档与当前教师身份不匹配');
     const r=transaction(()=>{const current=demoRow(u);if(b.version!==current.version)throw error(409,'版本已变化，请刷新后评分');const s=JSON.parse(current.state);if(s.taskResults[b.id])return demoSnapshot(u);const p=evaluate(s,b.id);if(!p.checks.every(Boolean))throw error(400,'业务步骤尚未完成，服务器拒绝结算');s.taskResults[b.id]={score:p.score,date:now()};const version=current.version+1,updated=now();sql.prepare('UPDATE teacher_demo SET state=?,version=?,updated=? WHERE teacher_id=?').run(JSON.stringify(s),version,updated,u.id);audit({id,name:'教学演练'},'任务评分',b.id+' / '+p.score+'分（演练判定）');return demoSnapshot(u);});changed(id);return json(res,200,r);
   }
   if(route==='/api/teacher'&&req.method==='GET'){
     requireTeacher(u);const students=sql.prepare("SELECT id,name,class_id,state,version,updated FROM users WHERE role='student' ORDER BY updated DESC").all().map(r=>{const s=JSON.parse(r.state);upgrade(s);return{id:r.id,name:r.name,classId:r.class_id,version:r.version,updated:r.updated,results:s.taskResults,progress:Object.fromEntries(['task1','task2','task3','task4','task5','task6'].map(id=>[id,evaluate(s,id).checks])),summary:{employees:s.employees.filter(e=>e.status!=='离职').length,hires:s.candidates.filter(c=>c.stage==='已录用').length,performance:Object.keys(s.performance).length},recruit:RecruitScore.summary(s.recruitmentV4),recruitOps:recruitDetail(s.recruitmentV4),moduleOps:moduleDetail(s),logCount:sql.prepare('SELECT COUNT(*) AS n FROM logs WHERE user_id=?').get(r.id).n};});
     return json(res,200,{students,logs:sql.prepare("SELECT seq AS id,user_id AS student,name,time,action,detail FROM logs WHERE user_id NOT LIKE '__demo_%' ORDER BY seq DESC LIMIT 200").all(),assignments:sql.prepare('SELECT * FROM assignments ORDER BY rowid').all(),revision:sql.prepare("SELECT value FROM metadata WHERE key='revision'").get().value});
   }
   if(route==='/api/teacher/student'&&req.method==='GET'){requireTeacher(u);const st=sql.prepare("SELECT * FROM users WHERE id=? AND role='student'").get(url.searchParams.get('id'));if(!st)throw error(404,'找不到该学生');return json(res,200,{student:snapshot(st).student,logs:sql.prepare('SELECT seq AS id,user_id AS student,name,time,action,detail FROM logs WHERE user_id=? ORDER BY seq DESC').all(st.id)});}
   if(route==='/api/teacher/reset-password'&&req.method==='POST'){requireTeacher(u);const b=await body(req);if(typeof b.password!=='string'||b.password.length<6||b.password.length>128)throw error(400,'密码至少6位');const result=sql.prepare("UPDATE users SET password=? WHERE id=? AND role='student'").run(hash(b.password),b.id);if(!result.changes)throw error(404,'找不到学生');sql.prepare('DELETE FROM sessions WHERE user_id=?').run(b.id);audit(u,'重置学生密码',b.id);return json(res,200,{ok:true});}
   if(route==='/api/teacher/change-password'&&req.method==='POST'){requireTeacher(u);const b=await body(req);if(!checkPassword(String(b.current||''),u.password)||typeof b.password!=='string'||b.password.length<8||b.password.length>128)throw error(400,'原密码不正确，或新密码不足8位');sql.prepare('UPDATE users SET password=? WHERE id=?').run(hash(b.password),u.id);audit(u,'修改教师密码','已修改');return json(res,200,{ok:true});}
   if(route==='/api/teacher/backup'&&req.method==='GET'){requireTeacher(u);const filename=path.join(dataDir,'backup-'+Date.now()+'.sqlite');await backup(sql,filename);res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="hotel-backup.sqlite"','Cache-Control':'no-store'});const stream=fs.createReadStream(filename);stream.on('close',()=>fs.unlink(filename,()=>{}));stream.pipe(res);return;}
   if(route==='/api/migrate'&&req.method==='POST'){
     if(u.role!=='student')throw error(403,'请使用自己的学生账号');const b=await body(req);if(b.id!==u.id||b.name!==u.name)throw error(400,'旧档案姓名和学号必须与当前账号一致');
     classes.checkState(u,b.state,JSON.parse(u.state));classes.requireAccess(u,'score');if(classes.access(u).modules.length!==7)throw error(423,'旧档迁移仅在全部业务模块开放时允许');
     transaction(()=>{const current=sql.prepare('SELECT * FROM users WHERE id=?').get(u.id);if(current.version!==1)throw error(409,'此账号已操作过，禁止用旧档覆盖；请联系教师处理');const oldResults=b.state?.taskResults||{},s=validateState(b.state);s.taskResults={};for(const id of ['task1','task2','task3','task4','task5','task6'])if(oldResults[id]){const p=evaluate(s,id);if(p.checks.every(Boolean))s.taskResults[id]={score:p.score,date:now()};}sql.prepare('UPDATE users SET state=?,version=2,updated=? WHERE id=?').run(JSON.stringify(s),now(),u.id);audit(u,'迁移离线存档','已迁移业务状态；任务成绩已由服务器重新核算');});changed(u.id);return json(res,200,snapshot(u));
   }
   throw error(404,'接口不存在');
 }
 if(req.method!=='GET')throw error(405,'请求方法无效');
 if(route==='/teacher-chat/idle-sync.js'){res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-cache'});return res.end(fs.readFileSync(path.join(__dirname,'../../shared/teacher-chat/idle-sync.js')));}
 if(route.startsWith('/recruit/')){
  // 招聘六环节仿真为纯静态资源，仅允许白名单扩展名，禁止路径穿越。
  const rel=route.slice('/recruit/'.length);
  if(!rel||rel.includes('..')||!/^[A-Za-z0-9_.-]+$/.test(rel))throw error(404,'页面不存在');
  const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json; charset=utf-8'}[path.extname(rel).toLowerCase()];
  if(!mime)throw error(404,'页面不存在');
  const file=path.join(__dirname,'public','recruit',rel);
  if(!fs.existsSync(file)||!fs.statSync(file).isFile())throw error(404,'页面不存在');
  res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache'});return fs.createReadStream(file).pipe(res);
 }
 const files={'/teacher':'index.html','/student':'index.html','/demo':'index.html','/demo/':'index.html','/':'index.html','/index.html':'index.html','/app.js':'app.js','/curriculum.js':'curriculum.js','/scenario-ui.js':'scenario-ui.js','/recruit-score.js':'recruit-score.js','/recruit-v4.js':'recruit-v4.js','/recruit-board.js':'recruit-board.js','/recruit-overview.js':'recruit-overview.js','/teacher-modules.js':'teacher-modules.js','/online.js':'online.js','/teaching.js':'teaching.js','/classroom.js':'classroom.js','/mobile.js':'mobile.js','/mobile.css':'mobile.css'};
 if(!files[route])throw error(404,'页面不存在');const filename=path.join(__dirname,'public',files[route]);res.writeHead(200,{'Content-Type':route.endsWith('.js')?'application/javascript; charset=utf-8':route.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-cache'});if(files[route]==='index.html'&&process.env.UNIFIED_ACCOUNTS==='1')return res.end(fs.readFileSync(filename,'utf8').replace('</head>','<script src="/accounts/entry.js"></script></head>'));fs.createReadStream(filename).pipe(res);
 }catch(e){if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'服务器暂时无法处理请求，请保留页面稍后重试'});else res.end();if(!e.status)console.error(e);}
}));
const housekeeping=setInterval(()=>{if(!storage.remote)sql.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());for(const [k,v] of rates)if(Date.now()-v.at>60000)rates.delete(k);},60000);housekeeping.unref();
await storage.ready();
server.listen(PORT,HOST,()=>{console.log('Hotel HR online ready: http://localhost:'+PORT);for(const arr of Object.values(os.networkInterfaces()))for(const a of arr)if(a.family==='IPv4'&&!a.internal)console.log('LAN URL: http://'+a.address+':'+PORT);console.log('Database: '+path.join(dataDir,'hotel.sqlite'));});
function shutdown(){server.close(()=>{sql.close();process.exit(0);});setTimeout(()=>process.exit(0),3000).unref();}process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);

})().catch(error=>{console.error('Hotel startup failed:',error.message);process.exit(1)});

