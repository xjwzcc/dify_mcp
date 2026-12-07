import {DATA} from './operations-data.mjs';
export const CHANNELS=[
 {id:'referral',name:'员工内部推荐',group:'内部推荐',cost:500,exposure:200,valid:8,days:5,description:'由在职员工推荐求职者，按统一标准核对任职资格。'},
 {id:'official',name:'酒店官网 / 官微',group:'自有渠道',cost:300,exposure:400,valid:5,days:10,description:'酒店自有招聘入口，覆盖已有意向和关注酒店的人群。'},
 {id:'industry',name:'酒店专业招聘网站',group:'行业渠道',cost:1200,exposure:1500,valid:30,days:7,description:'如最佳东方，面向酒店、餐饮与旅游服务从业人群。'},
 {id:'general',name:'综合招聘网站',group:'综合渠道',cost:800,exposure:3000,valid:18,days:6,description:'如智联、58同城，覆盖多行业与本地求职人群。'},
 {id:'social',name:'职业社交 / 社群',group:'社交渠道',cost:600,exposure:5000,valid:10,days:12,description:'通过社交账号及就业社群展示岗位，投递进入酒店招聘入口。'},
 {id:'campus',name:'院校与实习基地',group:'校园渠道',cost:0,exposure:150,valid:12,days:20,description:'院校就业服务与实习基地推荐，安排需结合候选人时间。'}
];
export const FIELD_LABELS={title:'职位名称',dept:'所属部门',reportsTo:'汇报对象',headcount:'招聘人数',location:'工作地点',shift:'班次安排',duties:'岗位职责',requirements:'任职资格',salaryMin:'月薪下限（元）',salaryMax:'月薪上限（元）',deadline:'投递截止日期',welfare:'福利待遇',applyMethod:'投递方式'};
export const EMPTY=()=>({schema:3,team:'',job:structuredClone(DATA.blank),assessment:null,assessments:[],published:null,channelSelection:[],channelReason:'',channelSubmitted:null,screening:{},screeningDrafts:{},interviews:{},review:{worst:'',reason:'',action:''},reviewSubmitted:false,logs:[],createdAt:new Date().toISOString()});
export const audit=(s,action,detail)=>s.logs.push({time:new Date().toISOString(),action,detail});
const trim=v=>String(v??'').trim();
const lines=v=>trim(v).split(/[\n；;]+/).map(x=>x.replace(/^[\s\d.、·•\-]+/,'').trim()).filter(Boolean);
const textValue=(j,k)=>trim(j[k]);
const comparable=v=>trim(v).replace(/\s/g,'');
function restrictionHits(text){
 const parts=String(text).split(/[\n；;。]+/).filter(p=>!/^\s*(不设|不限|不限制|不要求|不以|不得|无需|无关)/.test(p.trim()));
 const patterns=[['性别限制',/(限女|限男|男性优先|女性优先|仅招男|仅招女)/],['婚育限制',/(要求|限|仅招|优先).{0,5}(已婚|未婚|已育|未育)|(?:已婚|未婚|已育|未育)(优先|者优先)/],['户籍限制',/本地户口|本市户口|限.{0,6}户籍|本地人优先/],['年龄限制',/\d{2}\s*[-—~至]\s*\d{2}\s*岁|(?:年龄.{0,3})?\d{2}岁以下/],['与岗位无关的体貌限制',/身高.{0,6}\d|体重.{0,6}\d|形象气质佳|五官端正/],['民族宗教限制',/(限|只招|仅限).{0,6}(民族|宗教|籍贯)/]];
 return patterns.filter(([,r])=>parts.some(p=>r.test(p))).map(([label])=>label);
}
export function scoreJob(j){
 const dims=[];const add=(key,label,items)=>{const score=items.reduce((a,x)=>a+x.score,0);dims.push({key,label,max:20,score,items});};
 const item=(label,max,ok,detail,partial=0)=>({label,max,score:ok?max:partial,detail});
 const title=comparable(j.title),d=DATA.demand;
 add('basic','基础信息',[
  item('职位名称',6,title===d.post,title?`填写“${j.title}”，需求岗位为“${d.post}”。`:'未填写职位名称。',/前台|接待/.test(title)?3:0),
  item('所属部门',4,comparable(j.dept)==='前厅部',`填写部门：${textValue(j,'dept')||'未填写'}。`),
  item('汇报关系',4,/前厅主管|前台主管/.test(comparable(j.reportsTo)),`填写汇报对象：${textValue(j,'reportsTo')||'未填写'}。`,textValue(j,'reportsTo')?2:0),
  item('招聘人数',3,Number(j.headcount)===d.headcount,`需求${d.headcount}人；填写${textValue(j,'headcount')||'未填写'}。`),
  item('工作地点',3,textValue(j,'location').length>=5,`工作地点：${textValue(j,'location')||'未填写'}。`)
 ]);
 const duties=lines(j.duties),actions=['办理','处理','接待','解答','录入','核对','协调','登记','结算','接听','跟进','维护','安排','确认','反馈','交接'].filter(w=>trim(j.duties).includes(w));
 const avg=duties.length?duties.reduce((a,v)=>a+v.length,0)/duties.length:0;
 const coverage=[/入住|退房|登记|结算/,/预订|房态|交接/,/咨询|问询|投诉|客诉|宾客/].filter(r=>r.test(j.duties||'')).length;
 add('duty','职责描述',[
  item('职责条目',6,duties.length>=4,`识别到${duties.length}条职责。`,duties.length>=2?3:duties.length?1:0),
  item('工作动作',6,actions.length>=3,`识别到${actions.length}类工作动作${actions.length?'：'+actions.join('、'):''}。`,actions.length>=2?3:actions.length?1:0),
  item('任务覆盖',5,coverage===3,`入住结算、预订交接、宾客服务三类任务覆盖${coverage}类。`,Math.floor(coverage/3*5)),
  item('描述具体程度',3,avg>=8,`每条职责平均${Math.round(avg)}字。`,avg>=5?1:0)
 ]);
 const req=trim(j.requirements),reqLines=lines(req),shift=trim(j.shift),vague=['良好','优秀','较强','气质佳','形象好','吃苦耐劳','有责任心','综合素质'].filter(w=>req.replace(/优秀应届生/g,'应届生').includes(w));
 add('qual','任职资格',[
  item('学历要求',4,/大专|本科|同等学历/.test(req),/大专|本科|同等学历/.test(req)?'写明大专或以上相关学历条件。':'未识别与用人需求一致的学历条件。'),
  item('相关经验',4,/(1\s*年|一\s*年).{0,12}(前台|前厅|酒店)|(?:前台|前厅|酒店).{0,12}(1\s*年|一\s*年)/.test(req),'核对是否写明一年相关酒店前台经验，及应届生放宽条件。',/经验|应届|实习/.test(req)?2:0),
  item('岗位技能',5,/普通话|英语/.test(req)&&/PMS|Opera|系统操作/i.test(req),'核对语言接待和PMS操作两类能力。',/普通话|英语|PMS|Opera|系统操作/i.test(req)?2:0),
  item('轮班条件',4,/轮班|倒班|早.{0,3}中.{0,3}夜|夜班/.test(req+' '+shift),`班次安排：${shift||'未填写'}。`),
  item('条件可判定',3,req.length>=20&&reqLines.length>=3&&!vague.length,req?`任职资格${reqLines.length}条${vague.length?'；存在笼统表述：'+vague.join('、'):''}。`:'未填写任职资格。',req.length>=10?1:0)
 ]);
 const min=Number(j.salaryMin),max=Number(j.salaryMax),pay=min===4500&&max===5500,apply=trim(j.applyMethod),date=trim(j.deadline);
 add('pay','薪酬与应聘',[
  item('薪酬区间',6,pay,`需求4500—5500元/月；填写${trim(j.salaryMin)||'—'}—${trim(j.salaryMax)||'—'}。`,min>0&&max>=min?3:0),
  item('福利待遇',4,trim(j.welfare).length>=8,`福利内容${trim(j.welfare)?'已填写'+trim(j.welfare).length+'字':'未填写'}。`),
  item('投递方式',5,/@|电话|微信|邮箱|扫码|招聘入口|投递链接/.test(apply)&&apply.length>=6,`投递方式：${apply||'未填写'}。`),
  item('投递截止日期',5,/^\d{4}-\d{2}-\d{2}$/.test(date)&&date>='2026-12-07'&&date<=d.arriveBy,`填写${date||'未填写'}；岗位期望${d.arriveBy}前到岗。`)
 ]);
 const all=['title','duties','requirements','welfare','shift'].map(k=>trim(j[k])).join(' '),hits=restrictionHits(all),hasContent=trim(j.title).length>0&&req.length>=10&&trim(j.duties).length>=10;
 add('legal','合规性',[
  item('岗位相关、公平表述',20,hasContent&&!hits.length,!hasContent?'相关内容不足，暂不授予完整表述分。':hits.length?'识别到：'+hits.join('、')+'。':'未识别到性别、婚育、户籍等与岗位无关的限制。',hasContent?Math.max(0,20-hits.length*7):0)
 ]);
 return {total:dims.reduce((a,d)=>a+d.score,0),dims,hits,scoredAt:new Date().toISOString(),ruleVersion:'2026-12-07-v1'};
}
export function submitJob(s){if(s.published)throw Error('已发布职位请先撤回为草稿后修改');const result=scoreJob(s.job);s.assessment={...result,job:structuredClone(s.job)};s.assessments.push(structuredClone(s.assessment));audit(s,'提交岗位信息',`本次评分${result.total}/100`);return result;}
export function publishJob(s){
 if(!s.assessment||JSON.stringify(s.assessment.job)!==JSON.stringify(s.job))throw Error('请先提交当前岗位信息');
 const missing=Object.keys(FIELD_LABELS).filter(k=>!trim(s.job[k]));if(missing.length)throw Error('岗位信息尚未完整：'+missing.map(k=>FIELD_LABELS[k]).join('、'));
 if(s.assessment.total<60||s.assessment.hits.length)throw Error('当前岗位信息仍存在待修正内容，请查看评分明细');
 if(s.job.deadline<'2026-12-07'||s.job.deadline>DATA.demand.arriveBy)throw Error('请核对投递截止日期');
 s.published={job:structuredClone(s.job),time:new Date().toISOString(),id:'JOB-20261207-001'};if(s.channelSubmitted)s.channelSubmitted.status='已投放';audit(s,'发布职位',s.job.title);
}
export function channelTotals(ids){const list=CHANNELS.filter(c=>ids.includes(c.id));return {list,cost:list.reduce((a,c)=>a+c.cost,0),exposure:list.reduce((a,c)=>a+c.exposure,0),valid:list.reduce((a,c)=>a+c.valid,0),days:list.length?Math.max(...list.map(c=>c.days)):null};}
export function submitChannels(s){if(!s.channelSelection.length)throw Error('请选择招聘渠道');const t=channelTotals(s.channelSelection);if(t.cost>3000)throw Error('方案费用超过3000元预算');s.channelSubmitted={ids:[...s.channelSelection],reason:s.channelReason,totals:t,time:new Date().toISOString(),status:s.published?'已投放':'方案已保存'};audit(s,'提交渠道方案',`${t.list.length}个渠道，方案预算${t.cost}元`);}
export function saveDecision(s,id,data){
 if(!DATA.resumes.some(r=>r.id===id))throw Error('候选人不存在');if(!['A','B','C'].includes(data.decision))throw Error('请选择筛选结论');
 if(data.decision!=='A'&&!data.reasons?.length)throw Error('请记录筛选理由');if(!data.reasons?.length&&!trim(data.note))throw Error('请记录筛选依据');
 const prev=s.screening[id];s.screening[id]={...data,time:new Date().toISOString(),history:prev?[...(prev.history||[]),{...prev,history:undefined}]:[]};delete s.screeningDrafts[id];s.reviewSubmitted=false;audit(s,'保存筛选结果',`${DATA.resumes.find(r=>r.id===id).name} / ${data.decision}`);
}
export function screeningCounts(s){const result={total:DATA.resumes.length,decided:0,A:0,B:0,C:0};for(const r of DATA.resumes){const d=s.screening[r.id]?.decision;if(d&&d in result){result[d]++;result.decided++;}}result.pending=result.total-result.decided;return result;}
// 历史案例与本轮候选人分开统计；漏斗和渠道表的数量与费用相互对账。
export const HISTORY={id:'HIS-202611',period:'2026年11月',exposure:3200,apply:96,valid:28,invite:18,attend:11,offered:3,accepted:2,hired:2,retained:2,cycle:23,channels:[
 {name:'酒店专业招聘网站',apply:41,valid:14,attend:5,hired:1,cost:1200},
 {name:'综合招聘网站',apply:34,valid:5,attend:1,hired:0,cost:800},
 {name:'员工内部推荐',apply:9,valid:5,attend:3,hired:1,cost:500},
 {name:'院校推荐',apply:8,valid:4,attend:2,hired:0,cost:0},
 {name:'社群 / 社交媒体',apply:4,valid:0,attend:0,hired:0,cost:600}
]};
export const INDICATORS=[
 ['applyRate','投递转化率',HISTORY.apply/HISTORY.exposure*100,'%',5,'high','投递÷曝光'],
 ['validRate','简历有效率',HISTORY.valid/HISTORY.apply*100,'%',40,'high','有效简历÷投递'],
 ['inviteRate','邀约率',HISTORY.invite/HISTORY.valid*100,'%',70,'high','邀约÷有效简历'],
 ['attendRate','到面率',HISTORY.attend/HISTORY.invite*100,'%',70,'high','到面÷邀约'],
 ['hireRate','面试录用率',HISTORY.hired/HISTORY.attend*100,'%',30,'high','录用÷到面'],
 ['cycle','招聘周期',HISTORY.cycle,'天',15,'low','需求批准至确认到岗'],
 ['cost','单聘成本',HISTORY.channels.reduce((a,c)=>a+c.cost,0)/HISTORY.hired,'元',1000,'low','渠道费用÷录用人数'],
 ['accept','Offer接受率',HISTORY.accepted/HISTORY.offered*100,'%',85,'high','接受÷发出'],
 ['retain','7天留存率',HISTORY.retained/HISTORY.hired*100,'%',90,'high','入职7天仍在岗÷到岗人数']
].map(([key,label,value,unit,target,better,formula])=>({key,label,value:Math.round(value*10)/10,unit,target,better,formula}));
export function submitReview(s){if(!INDICATORS.some(m=>m.key===s.review.worst))throw Error('请选择复盘指标');if(trim(s.review.reason).length<4||trim(s.review.action).length<4)throw Error('请填写判断依据和改进措施');s.reviewSubmitted=true;audit(s,'提交招聘复盘',s.review.worst);}
