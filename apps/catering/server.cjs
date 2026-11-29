'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {openDatabase}=require('../../storage/database.cjs');
const courseSession=require('../../storage/course-session.cjs');
const {businessState}=require('./business-state.cjs');
const demoState=require('./demo-data.cjs');
const {createClassroomData,dataScope,isExperimentalClass,studentSummary,revisionHistory}=require('./classroom-data.cjs');
(async()=>{
const dir=process.env.DATA_DIR||path.join(__dirname,'data');fs.mkdirSync(dir,{recursive:true});const storage=await openDatabase('catering',path.join(dir,'emenu.sqlite'));const db=storage.db;
db.exec(`PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA journal_mode=${process.env.SQLITE_JOURNAL_MODE==='DELETE'?'DELETE':'WAL'}; CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,role TEXT,hash TEXT,state TEXT); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,id TEXT); CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,record TEXT); CREATE TABLE IF NOT EXISTS submissions(id TEXT PRIMARY KEY,record TEXT); CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,record TEXT); CREATE TABLE IF NOT EXISTS classes(id TEXT PRIMARY KEY,record TEXT NOT NULL); CREATE TABLE IF NOT EXISTS class_students(student_id TEXT PRIMARY KEY,class_id TEXT NOT NULL);`);
if(!db.prepare('PRAGMA table_info(sessions)').all().some(c=>c.name==='expires'))db.exec('ALTER TABLE sessions ADD COLUMN expires INTEGER NOT NULL DEFAULT 0');
const hash=p=>{const s=crypto.randomBytes(16).toString('hex');return s+':'+crypto.scryptSync(p,s,32).toString('hex')},check=(p,h)=>{const [s,k]=h.split(':');return crypto.timingSafeEqual(Buffer.from(k,'hex'),crypto.scryptSync(p,s,32))};
const cfg=path.join(dir,'login.json');if(!storage.remote&&!fs.existsSync(cfg))fs.writeFileSync(cfg,JSON.stringify({teacherPassword:process.env.TEACHER_PASSWORD||crypto.randomBytes(18).toString('base64url'),classCode:process.env.CLASS_CODE||crypto.randomBytes(9).toString('base64url')},null,2));const config=storage.remote?{teacherPassword:process.env.TEACHER_PASSWORD,classCode:process.env.CLASS_CODE}:JSON.parse(fs.readFileSync(cfg));
db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)').run('teacher','授课教师','teacher',hash(config.teacherPassword),'{}');
const initial=()=>{const original=require('./native-seed.cjs')();return{version:0,restaurant:'吴山苑餐厅',original,menu:original.menu.map(d=>({id:d.id,name:d.name,category:d.cat,price:d.price,cost:0,stock:0,description:d.desc,on:true})),orders:[],logs:[]}};
for(const [id,title,steps] of [['T1','电子菜单设计与规格定价','完善至少5道菜的信息、分类、图片与多规格定价；核对价格差异并说明菜单设计依据。'],['T2','顾客点餐与订单核对','为A01创建订单，选择规格、口味和整单备注，核对菜品与数量；用订单码完成扫码订单收入。'],['T3','后厨协同与出餐','接单、制作、出餐，处理缺货或特殊要求，说明前后场协同方法。'],['T4','结账与经营复盘','完成模拟收款，核对已收与待收金额，分析销量结构与经营改进措施。']])db.prepare('INSERT OR IGNORE INTO tasks VALUES(?,?)').run(id,JSON.stringify({id,title,steps,deliverable:'提交操作证据、结果分析和改进反思（至少30字）',rubric:'操作准确40分、服务与风险意识30分、分析反思30分',published:true,maxScore:100}));
const rows=t=>db.prepare('SELECT record FROM '+t).all().map(x=>JSON.parse(x.record));const put=(t,id,r)=>db.prepare('INSERT OR REPLACE INTO '+t+' VALUES(?,?)').run(id,JSON.stringify(r));
/* 班级管理：只新增班级与归班映射，不改写任何学生行，也不触碰学生的业务存档。 */
const DEFAULT_CLASS={id:'default',name:'默认教学班',note:'未归班学生自动归入本班',createdAt:'2026-11-24T00:00:00.000Z'};
db.prepare('INSERT OR IGNORE INTO classes VALUES(?,?)').run(DEFAULT_CLASS.id,JSON.stringify(DEFAULT_CLASS));
const presence=new Map();
const classroom=createClassroomData({db,storage,presence});
const {classList,saveStudentState,getSubmission,putSubmission,allSubmissionSummaries}=classroom;
const classOf=id=>db.prepare('SELECT class_id FROM class_students WHERE student_id=?').get(id)?.class_id||'default';
const classExists=id=>Boolean(db.prepare('SELECT 1 FROM classes WHERE id=?').get(id));
function saveClass(b){
  const name=String(b.name||'').trim(),note=String(b.note||'').trim().slice(0,100);
  if(!name||name.length>30)fail('班级名称需为1—30个字符');
  if(b.id==='default')fail('默认教学班不能修改，可直接调整学生归班');
  const id=b.id?String(b.id):crypto.randomUUID();
  if(b.id&&!classExists(id))fail('班级不存在');
  const existing=b.id?JSON.parse(db.prepare('SELECT record FROM classes WHERE id=?').get(id).record):null;
  const record={id,name,note,createdAt:existing?.createdAt||new Date().toISOString()};
  if(isExperimentalClass(record)||(existing&&isExperimentalClass(existing)))record.experimental=true;
  put('classes',id,record);
  return{ok:true,class:{...record,count:classList().find(c=>c.id===id)?.count||0}};
}
function moveStudent(b){
  const studentId=String(b.studentId||''),classId=String(b.classId||'default');
  if(!db.prepare("SELECT 1 FROM users WHERE id=? AND role='student'").get(studentId))fail('学生不存在',404);
  if(!classExists(classId))fail('班级不存在',404);
  if(classId==='default')db.prepare('DELETE FROM class_students WHERE student_id=?').run(studentId);
  else db.prepare('INSERT INTO class_students(student_id,class_id) VALUES(?,?) ON CONFLICT(student_id) DO UPDATE SET class_id=excluded.class_id').run(studentId,classId);
  return{ok:true,studentId,classId};
}
const send=(r,s,v,h={})=>{r.writeHead(s,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...h});r.end(JSON.stringify(v))};const fail=(m,status=400)=>{throw Object.assign(Error(m),{status})};
const housekeeping=setInterval(()=>{if(!storage.remote)db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now())},60000);housekeeping.unref();
const accountBridge=require('../../storage/account-bridge.cjs')({
 get:id=>db.prepare('SELECT * FROM users WHERE id=?').get(id),check:(password,u)=>check(password,u.hash),
 enrollment:()=>{},
 create:b=>db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(b.id,b.name,b.role,hash(b.provision),b.role==='student'?JSON.stringify(initial()):'{}'),
 session:u=>{const token=courseSession.create(u.role);db.prepare('INSERT INTO sessions(token,id,expires) VALUES(?,?,?)').run(token,u.id,Date.now()+8*60*60*1000);return{token,cookie:'emenu_source_session='+token+'; HttpOnly; SameSite=Strict; Path=/catering/; Max-Age=28800'+(process.env.SECURE_COOKIE==='1'?'; Secure':'')}},
 revoke:token=>db.prepare('DELETE FROM sessions WHERE token=?').run(token),
 revokeTeacher:id=>db.prepare('DELETE FROM sessions WHERE id=?').run(id)
});
const agentBridge=require('../../agent/course-adapter.cjs')({db,course:'catering'});
/* 实时扫码点单：二维码由稳定密钥对学号派生，重启不变；顾客订单只追加到该学生店铺，
   班级表只保存归班映射；扫码订单只追加新订单、不改写历史订单，学生业务存档保持原样。 */
const DEFAULT_TABLES=['A01','A02','A03','A04','B01','B02'];
const MODS=['少油','少盐','免葱','免蒜','加急'];
/* 顾客下单时可选支付方式；结账时收银台仍以实际收款方式为准。 */
const PAY_METHODS={wx:'微信支付',zfb:'支付宝',cash:'现金',credit:'信用卡',debit:'储蓄卡',meituan:'美团团购',dianping:'大众点评团购'};
const QR_SECRET=process.env.QR_CHANNEL_KEY||'wushanyuan-catering-qr-v1';
const qrToken=id=>crypto.createHmac('sha256',QR_SECRET).update('qr|'+id).digest('base64url').slice(0,22);
const qrRates=new Map();
function sessionUser(req){
  const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('emenu_source_session='))?.slice(21);
  return db.prepare('SELECT u.id,u.role FROM users u JOIN sessions s ON u.id=s.id WHERE s.token=? AND s.expires>?').get(token||'',Date.now())||null;
}
function qrStudent(token){
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{16,64}$/.test(token))return null;
  for(const row of db.prepare("SELECT id,name,state FROM users WHERE role='student'").all())
    if(qrToken(row.id)===token)return row;
  return null;
}
function qrMenu(row){
  const state=JSON.parse(row.state||'{}'),src=state.original||{};
  const cats=Array.isArray(src.cats)?src.cats:[],menu=Array.isArray(src.menu)?src.menu:[],token=qrToken(row.id);
  return{ok:true,token,restaurant:src.restaurant||state.restaurant||(row.name+'的餐厅'),
    student:{id:row.id,name:row.name},open:src.open!==false,
    tables:Array.isArray(src.tables)&&src.tables.length?src.tables:DEFAULT_TABLES,cats,updated:Date.now(),
    menu:menu.slice(0,80).map(d=>({id:String(d.id),name:String(d.name||''),cat:String(d.cat||''),
      price:Number(d.price)||0,unit:String(d.unit||''),emoji:String(d.emoji||'🍽️'),desc:String(d.desc||'').slice(0,80),
      img:d.img&&String(d.img).startsWith('data:image/')?'/catering/api/qr/'+token+'/image?id='+encodeURIComponent(String(d.id))+'&v='+crypto.createHash('sha1').update(String(d.img)).digest('hex').slice(0,10):(/^https?:\/\//i.test(String(d.img||''))?String(d.img):''),
      soldOut:!!d.soldOut,specs:Array.isArray(d.specs)?d.specs.map(s=>String(s.n)).slice(0,8):[],
      specPrice:d.specPrice&&typeof d.specPrice==='object'?d.specPrice:{}}))};
}
/* 学生上传的菜品图保存在原始菜单的 img（通常为压缩后的 data URL）。
   点单页单独取图并缓存，菜单 JSON 只带图片地址，避免把整份图片塞进接口。 */
function qrImage(row,url,res){
  const state=JSON.parse(row.state||'{}'),src=state.original||{},id=String(url.searchParams.get('id')||'');
  const dish=(Array.isArray(src.menu)?src.menu:[]).find(d=>d&&String(d.id)===id);
  if(!dish||!dish.img)fail('菜品图片不存在',404);
  const raw=String(dish.img);
  const m=/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if(!m)fail('图片格式不支持',404);
  const body=Buffer.from(m[2].replace(/\s+/g,''),'base64');
  if(!body.length||body.length>2000000)fail('图片大小无效',413);
  res.writeHead(200,{'Content-Type':m[1].toLowerCase().replace('image/jpg','image/jpeg'),'Content-Length':body.length,'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'});
  res.end(body);
}
function qrOrder(row,b){
  const state=JSON.parse(row.state||'{}'),src=state.original;
  if(!src||!Array.isArray(src.menu)||!src.menu.length)fail('本店菜单尚未设计，暂不能点单',409);
  if(src.open===false)fail('本店已暂停点单，请稍后再试',409);
  const tables=Array.isArray(src.tables)&&src.tables.length?src.tables:DEFAULT_TABLES;
  const table=String(b.table||'').trim();
  if(!tables.includes(table))fail('桌号无效，请重新扫码',400);
  const items=Array.isArray(b.items)?b.items.slice(0,30):[];
  if(!items.length)fail('请先选择菜品',400);
  const orders=Array.isArray(src.orders)?src.orders:[];
  if(orders.length>=480)fail('本店订单数量已达课堂上限，请联系店员',409);
  const built=[];
  for(const it of items){
    if(!it||typeof it!=='object')fail('菜品数据无效',400);
    const d=src.menu.find(x=>x&&String(x.id)===String(it.id));
    if(!d)fail('菜品不存在或已下架',400);
    if(d.soldOut)fail('「'+d.name+'」已沽清',409);
    const qty=Number(it.qty);
    if(!Number.isInteger(qty)||qty<1||qty>20)fail('菜品数量需为 1—20 份',400);
    let spec='',price=Number(d.price)||0;
    if(Array.isArray(d.specs)&&d.specs.length){
      spec=String(it.spec||d.specs[0].n);
      if(!d.specs.some(s=>String(s.n)===spec))fail('菜品规格无效',400);
      if(d.specPrice&&d.specPrice[spec]!=null)price=Number(d.specPrice[spec])||0;
    }
    const mods=Array.isArray(it.mods)?it.mods.slice(0,5).map(m=>String(m)).filter(m=>MODS.includes(m)):[];
    built.push({name:d.name+(spec?'（'+spec+'）':''),price,qty,mods,dishId:String(d.id)});
  }
  const guests=Math.min(30,Math.max(1,Number.isInteger(Number(b.guests))?Number(b.guests):2));
  const note=String(b.note||'').replace(/[\u0000-\u001f]/g,'').slice(0,200);
  const pay=String(b.pay||'wx');
  if(!PAY_METHODS[pay])fail('支付方式无效',400);
  let seq=Math.max(Number(src.seq)||100,...orders.map(o=>{const m=/(\d+)$/.exec(String(o.no||''));return m?Number(m[1]):0;}))+1;
  let no;
  do{no=table+'-'+String(seq).slice(-3);seq+=1;}while(orders.some(o=>o&&o.no===no));
  const now=new Date(),hm=('0'+now.getHours()).slice(-2)+':'+('0'+now.getMinutes()).slice(-2);
  const order={no,table,items:built,orderNote:note,guests,status:'new',ts:now.getTime(),timeHM:hm,payMethod:pay,payName:PAY_METHODS[pay],paySource:'customer'};
  const next=state;
  next.original=Object.assign({},src,{orders:orders.concat([order]),seq});
  /* 同步维护一份映射后的订单摘要，教师面板与营业统计无需等待学生再次保存 */
  const mapped=built.map(i=>({...i,cost:0})),total=mapped.reduce((a,i)=>a+i.price*i.qty,0);
  next.orders=(Array.isArray(state.orders)?state.orders:[]).concat([{id:no,table,note,items:mapped,total,payable:total,status:'待接单',time:now.toISOString()}]);
  next.version=(Number(state.version)||0)+1;
  saveStudentState(row.id,next);
  return{ok:true,no,table,status:'new',total:built.reduce((a,i)=>a+i.price*i.qty,0),timeHM:hm,payMethod:pay,payName:PAY_METHODS[pay]};
}
function qrStatus(row,b){
  const no=String(b.no||'');
  const state=JSON.parse(row.state||'{}'),src=state.original||{};
  const orders=Array.isArray(src.orders)?src.orders:[];
  const order=orders.find(o=>o&&o.no===no);
  if(!order)return{ok:false,no,status:'missing'};
  const queue=order.status==='new'?orders.filter(o=>o.status==='new'&&Number(o.ts)<Number(order.ts)).length+1:0;
  return{ok:true,no,status:order.status,table:order.table,items:order.items,orderNote:order.orderNote||'',
    guests:order.guests||0,timeHM:order.timeHM||'',queue,payable:order.settle!=null?order.settle:null,
    payMethod:order.payMethod||'',payName:order.payMethod?(PAY_METHODS[order.payMethod]||order.payMethod):''};
}
function qrRate(token,kind){
  const now=Date.now();
  let r=qrRates.get(token);
  if(!r||now-r.at>60000)r={at:now,req:0,ord:0};
  r.req+=1;if(kind==='order')r.ord+=1;qrRates.set(token,r);
  if(qrRates.size>1000)for(const [k,v] of qrRates)if(now-v.at>3600000)qrRates.delete(k);
  return kind==='order'?r.ord<=30:r.req<=1200;
}
function notePresence(id,page,section){
  const now=Date.now();
  presence.set(id,{page:String(page||'').slice(0,40),section:String(section||'').slice(0,20),at:now});
  if(presence.size>2000)for(const [k,v] of presence)if(now-v.at>86400000)presence.delete(k);
}

const server=http.createServer(storage.wrap(async(req,res)=>{try{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','SAMEORIGIN');const url=new URL(req.url,'http://localhost');const route=url.pathname.replace(/^\/catering(?=\/|$)/,'')||'/';
if(!route.startsWith('/api/')&&!['GET','HEAD'].includes(req.method))fail('页面仅支持读取',405);
if(req.method!=='GET'&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)fail('拒绝跨站请求',403);
let b={};if(req.method==='POST'){req.setEncoding('utf8');let s='';for await(const c of req){s+=c;if(s.length>16000000)fail('数据过大')}b=JSON.parse(s||'{}')}
if(route==='/api/health'&&req.method==='GET')return send(res,200,{ok:true,product:'catering'});
if(route.startsWith('/api/')){const okMethod=/^\/api\/qr\/[A-Za-z0-9_-]{16,64}\/image$/.test(route)?req.method==='GET':(route==='/api/classes'?['GET','POST'].includes(req.method):(['/api/snapshot','/api/submission-detail','/api/teaching-demo'].includes(route)?req.method==='GET':req.method==='POST'));if(!okMethod)fail('请求方法无效',405);}
/* 扫码顾客端公共接口：无需登录，按码限流，只读菜单 / 下单 / 查状态 */
const qrApi=/^\/api\/qr\/([A-Za-z0-9_-]{16,64})(?:\/(order|status|image))?$/.exec(route);
if(qrApi){
  const token=qrApi[1],action=qrApi[2]||'menu',row=qrStudent(token);
  if(!row)fail('点单二维码无效，请让店员重新生成',404);
  if(action==='image')return qrImage(row,url,res);
  if(!qrRate(token,action))fail('操作过于频繁，请稍后再试',429);
  if(action==='menu')return send(res,200,qrMenu(row));
  if(action==='order')return send(res,200,qrOrder(row,b));
  return send(res,200,qrStatus(row,b));
}
if(route==='/api/agent-bridge')return send(res,200,agentBridge(req,b));
if(route==='/api/account-bridge')return send(res,200,accountBridge(req,b));
if(route==='/api/login'){if(process.env.UNIFIED_ACCOUNTS==='1')fail('请使用独立的学生端或教师端登录入口',410);const id=b.role==='teacher'?'teacher':String(b.id||'').trim();if((b.role!=='teacher'&&id==='teacher')||! /^[a-zA-Z0-9_-]{1,40}$/.test(id)||typeof b.password!=='string'||!b.password||b.password.length>128)fail('请输入有效学号与密码');let u=db.prepare('SELECT * FROM users WHERE id=?').get(id);if(!u){if(b.role==='teacher'||b.classCode!==config.classCode)fail('班级口令错误',403);if(!String(b.name||'').trim()||b.password.length<6)fail('首次进入请填姓名并设置至少6位密码');db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,String(b.name).slice(0,30),'student',hash(b.password),JSON.stringify(initial()));u=db.prepare('SELECT * FROM users WHERE id=?').get(id)}if(!check(b.password,u.hash))fail('账号或密码错误',401);const token=crypto.randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions(token,id,expires) VALUES(?,?,?)').run(token,id,Date.now()+8*60*60*1000);return send(res,200,{ok:true},{'Set-Cookie':'emenu_source_session='+token+'; HttpOnly; SameSite=Strict; Path=/catering/; Max-Age=28800'+(process.env.SECURE_COOKIE==='1'?'; Secure':'')})}
if(route.startsWith('/api/')){const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('emenu_source_session='))?.slice(21);const u=db.prepare('SELECT u.* FROM users u JOIN sessions s ON u.id=s.id WHERE s.token=? AND s.expires>?').get(token||'',Date.now());if(!u||!courseSession.allowed(u,token))fail('请先登录对应入口；旧教师登录已失效',401);const teacher=()=>{if(u.role!=='teacher')fail('仅教师可操作',403)};
if(route==='/api/logout'){db.prepare('DELETE FROM sessions WHERE token=?').run(token);return send(res,200,{ok:true},{'Set-Cookie':'emenu_source_session=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/catering/'})}
if(route==='/api/qr-code'){if(u.role!=='student')fail('仅学生可生成点单码',403);return send(res,200,{ok:true,path:'/catering/qr/'+qrToken(u.id)})}
if(route==='/api/presence'){if(u.role!=='student')fail('仅学生可同步页面状态',403);notePresence(u.id,b.page,b.section);return send(res,200,{ok:true})}
if(route==='/api/qr-orders'){
  if(u.role!=='student')fail('仅学生可读取扫码订单',403);
  const st=JSON.parse(u.state||'{}'),src=st.original||{};
  return send(res,200,{ok:true,version:Number(st.version)||0,seq:Number(src.seq)||0,orders:Array.isArray(src.orders)?src.orders:[]});
}
if(route==='/api/student-view'){
  if(u.role!=='teacher')fail('仅教师可查看学生页面',403);
  const s=db.prepare("SELECT id,name,state FROM users WHERE role='student' AND id=?").get(String(b.id||''));
  if(!s)fail('学生不存在',404);
  return send(res,200,{user:{id:s.id,name:s.name},state:JSON.parse(s.state||'{}'),classId:classOf(s.id),presence:presence.get(s.id)||null,qrPath:'/catering/qr/'+qrToken(s.id)});
}
/* 教师班级管理：按班级归类学生与经营数据，学生业务存档保持原样 */
if(route==='/api/classes'){
  if(u.role!=='teacher')fail('仅教师可管理班级',403);
  if(req.method==='GET')return send(res,200,{ok:true,classes:classList()});
  return send(res,200,saveClass(b));
}
if(route==='/api/classes/move'){
  if(u.role!=='teacher')fail('仅教师可管理班级',403);
  return send(res,200,moveStudent(b));
}
/* 教学演示：只返回只读的完整示例经营数据，不落库、不影响任何学生账号 */
if(route==='/api/teaching-demo'){
  if(u.role!=='teacher')fail('仅教师可打开教学演示',403);
  return send(res,200,{ok:true,user:{id:'demo',name:'教学演示'},state:{version:0,original:demoState()},demo:true});
}
if(route==='/api/submission-detail'){
  const record=getSubmission(url.searchParams.get('id')||'');
  if(!record||(u.role!=='teacher'&&record.studentId!==u.id))fail('提交不存在',404);
  const {evidence,history,...details}=record;
  return send(res,200,u.role==='teacher'?{...details,evidence,history:revisionHistory(record)}:details);
}
if(route==='/api/snapshot'){
  const user={id:u.id,name:u.name,role:u.role};
  const view=url.searchParams.get('view');
  if(view==='session')return send(res,200,{user});
  if(view==='classroom'){
    if(u.role==='teacher'){
      const section=url.searchParams.get('section')||'overview';
      const params=url.searchParams;
      const scope=dataScope(params);
      const tasks=()=>rows('tasks');
      let content;
      switch(section){
        case 'overview': {
          const classes=classList(false,scope);
          content={overview:classroom.overview(params,classes),classes,publishedTasks:tasks().filter(t=>t.published).length};
          break;
        }
        case 'students': content={...classroom.studentPage(params,true),classes:classList(false,scope),publishedTasks:tasks().filter(t=>t.published).length}; break;
        case 'classes': content={...classroom.studentPage(params,false),classes:classList(true,scope)}; break;
        case 'submissions': content={...classroom.submissionPage(params),classes:classList(false,scope)}; break;
        case 'tasks': content={tasks:tasks()}; break;
        case 'messages': content={messages:rows('messages'),recipients:db.prepare("SELECT id,name FROM users WHERE role='student' ORDER BY id").all()}; break;
        case 'demo': content={}; break;
        default: fail('页面不存在',404);
      }
      return send(res,200,{user,...content});
    }
    const submissions=Array.from(allSubmissionSummaries().values()).filter(s=>s.studentId===u.id);
    return send(res,200,{user,state:JSON.parse(u.state),tasks:rows('tasks').filter(t=>t.published),submissions,
      messages:rows('messages').filter(m=>m.target==='all'||m.target===u.id)});
  }
  const snapshot={user,state:JSON.parse(u.state)};
  if(url.searchParams.get('view')==='business')return send(res,200,snapshot);
  return send(res,200,{...snapshot,tasks:rows('tasks').filter(t=>u.role==='teacher'||t.published),submissions:rows('submissions').filter(s=>u.role==='teacher'||s.studentId===u.id),messages:rows('messages').filter(m=>u.role==='teacher'||m.target==='all'||m.target===u.id),classes:u.role==='teacher'?classList():[],students:u.role==='teacher'?db.prepare("SELECT id,name,state FROM users WHERE role='student'").all().map(s=>({id:s.id,name:s.name,classId:classOf(s.id),presence:presence.get(s.id)||null,summary:studentSummary(JSON.parse(s.state||'{}'))})):[]});
}
if(route==='/api/business-state'){
  if(u.role!=='student'||b.studentId!==u.id)fail('请确认当前登录的是原学生账号',403);
  if(!Number.isSafeInteger(b.version)||b.version<0)fail('存档版本无效');
  const {state,changed,merged}=businessState(JSON.parse(u.state),b);
  if(changed)saveStudentState(u.id,state);
  return send(res,200,{version:state.version||0,merged});
}
if(route==='/api/state'){
  if(u.role!=='student')fail('仅学生可保存');
  if(b.studentId!==undefined&&b.studentId!==u.id)fail('当前登录账号已切换，请确认原学号后重试',403);
  if(!b.state||!Array.isArray(b.state.menu)||!Array.isArray(b.state.orders)||!Array.isArray(b.state.logs)||b.state.menu.length>100||b.state.orders.length>500)fail('业务数据格式错误');for(const d of b.state.menu)if(!d.name||!Number.isFinite(d.price)||d.price<=0||!Number.isFinite(d.cost)||d.cost<0||!Number.isInteger(d.stock)||d.stock<0)fail('菜品价格、成本或库存无效');const previous=JSON.parse(db.prepare('SELECT state FROM users WHERE id=?').get(u.id).state);if((b.state.version||0)!==(previous.version||0))fail('存档已在其他页面更新，请重新进入业务页面',409);if(b.state.original){const n=b.state.original;if(!Array.isArray(n.menu)||!Array.isArray(n.orders)||!Array.isArray(n.cats)||!Number.isInteger(n.seq)||n.menu.length>100||n.orders.length>500)fail('原项目业务格式错误');for(const o of n.orders)if(!['new','cooking','done','paid'].includes(o.status)||!Array.isArray(o.items)||o.items.some(i=>!Number.isFinite(i.price)||i.price<0||!Number.isInteger(i.qty)||i.qty<1))fail('订单数据无效');}b.state.version=(previous.version||0)+1;saveStudentState(u.id,b.state);return send(res,200,{ok:true,version:b.state.version});
}
if(route==='/api/task'){teacher();if(!b.title?.trim()||!b.steps?.trim()||!b.deliverable?.trim()||!b.rubric?.trim())fail('请完善任务内容');const id=b.id||crypto.randomUUID();if(Array.from(allSubmissionSummaries().values()).some(s=>s.taskId===id))fail('已有提交，请新建工单调整评价要求');put('tasks',id,{...b,id,maxScore:100});return send(res,200,{ok:true})}
if(route==='/api/submit'){if(u.role!=='student')fail('仅学生可提交');const task=rows('tasks').find(t=>t.id===b.taskId&&t.published);if(!task)fail('工单未发布');if(!b.content||b.content.trim().length<30)fail('成果与反思至少30字');const id=task.id+'_'+u.id,old=getSubmission(id);if(old&&old.status!=='退回修改')fail('已提交，等待教师处理');putSubmission({id,taskId:task.id,title:task.title,studentId:u.id,name:u.name,content:b.content,status:'待批阅',score:null,feedback:'',time:new Date().toISOString(),evidence:JSON.parse(u.state),history:old?[...revisionHistory(old),{...old,history:undefined}]:[]});return send(res,200,{ok:true})}
if(route==='/api/review'){teacher();const s=getSubmission(b.id);if(!s)fail('提交不存在');if(!Number.isFinite(b.score)||b.score<0||b.score>100||!['已评价','退回修改'].includes(b.status)||!b.feedback?.trim())fail('请输入0—100分和反馈');putSubmission({...s,history:revisionHistory(s),score:b.score,feedback:b.feedback,status:b.status});return send(res,200,{ok:true})}
if(route==='/api/message'){const target=u.role==='teacher'?b.target:u.id;if(target!=='all'&&!db.prepare("SELECT id FROM users WHERE id=? AND role='student'").get(target))fail('学生不存在');if(!b.content||b.content.trim().length<5)fail('留言至少5字');const id=crypto.randomUUID();put('messages',id,{id,target,name:u.name,role:u.role,content:b.content.slice(0,2000),time:new Date().toISOString()});return send(res,200,{ok:true})}fail('接口不存在',404)}
if(route==='/teacher-chat/idle-sync.js'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-cache'});return res.end(fs.readFileSync(path.join(__dirname,'../../shared/teacher-chat/idle-sync.js')));}
const qrPage=/^\/qr\/([A-Za-z0-9_-]{16,64})$/.exec(route);
if(qrPage&&['GET','HEAD'].includes(req.method)){
  if(!qrStudent(qrPage[1]))fail('点单二维码无效，请让店员重新生成',404);
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'});
  return res.end(req.method==='HEAD'?undefined:fs.readFileSync(path.join(__dirname,'public','qr.html')));
}
if(route==='/view.html'){const who=sessionUser(req);if(!who||who.role!=='teacher')fail('仅教师可查看学生页面',403)}
if(route==='/original.html'){const who=sessionUser(req);if(!who)fail('请先登录',401);}const files={'/teacher':'index.html','/student':'index.html','/original.html':'original.html','/customer.html':'original.html','/view.html':'original.html','/native-bridge.js':'native-bridge.js','/qr.js':'qr.js','/qr.css':'qr.css','/':'index.html','/app.js':'app.js','/style.css':'style.css'};if(!files[route])fail('页面不存在',404);res.writeHead(200,{'Content-Type':route.endsWith('.js')?'text/javascript; charset=utf-8':route.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':route.endsWith('.js')||route.endsWith('.css')?'no-cache':'no-store'});let content=fs.readFileSync(path.join(__dirname,'public',files[route]));if(files[route]==='index.html'&&process.env.UNIFIED_ACCOUNTS==='1')content=content.toString().replace('</head>','<script src="/accounts/entry.js"></script></head>');res.end(content);
}catch(e){send(res,e.status||400,{error:e.message})}}));await storage.ready();server.listen(Number(process.env.PORT||8791),process.env.HOST||'0.0.0.0',()=>console.log('电子菜单教学系统 http://localhost:'+(process.env.PORT||8791)));

function shutdown(){server.close(()=>{db.close();process.exit(0)});setTimeout(()=>process.exit(0),3000).unref()}process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);

})().catch(error=>{console.error('Catering startup failed:',error.message);process.exit(1)});
