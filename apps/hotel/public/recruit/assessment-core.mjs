import {DATA} from './operations-data.mjs';
import {CHANNELS,channelTotals,audit} from './operations-core.mjs';
import {ensureMeasurements,measurementInput} from './measurement-core.mjs';

const text=v=>String(v??'').trim();
const numeric=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v));
const item=(label,max,score,detail)=>({label,max,score:Math.max(0,Math.min(max,Math.round(score))),detail});
const dimension=(key,label,max,items)=>({key,label,max,score:items.reduce((a,x)=>a+x.score,0),items});
const result=dims=>({dims,total:dims.reduce((a,x)=>a+x.score,0),scoredAt:new Date().toISOString(),ruleVersion:'2026-12-07-v4'});

export function ensureState(s){
 s.moduleAssessments??={};s.moduleAssessmentHistory??={};s.selectionRecords??={};s.selectionDrafts??={};s.interviewReceipts??={};s.reportAnswers??={rates:{},weakest:'',action:''};s.reportAnswers.rates??={};ensureMeasurements(s);
 for(const[id,r]of Object.entries(s.interviews||{}))if(r&&!s.selectionRecords[id]&&!s.selectionDrafts[id])s.selectionRecords[id]={...emptySelection(),time:r.time||'',interviewer:r.interviewer||'',mode:r.mode||'',evidence:r.note||'',decision:({推荐:'hire',备选:'reserve',不推荐:'reject'})[r.result]||'',source:'原甄选记录',savedAt:r.savedAt||s.createdAt};
 return s;
}
export function assessmentInput(s,module){
 if(module==='channels')return {selection:[...s.channelSelection].sort(),reason:s.channelReason};
 if(module==='screening')return DATA.resumes.map(r=>({id:r.id,record:s.screening[r.id]||null}));
 if(module==='selection')return {records:s.selectionRecords,drafts:s.selectionDrafts,screening:DATA.resumes.map(p=>[p.id,s.screening[p.id]?.decision||null]),measurements:measurementInput(s)};
 if(module==='measurements')return measurementInput(s);
 if(module==='reports')return {metricVersion:'2026-12-07-seven-rates',answers:s.reportAnswers};
 throw Error('未知评分模块');
}
export function assessmentIsCurrent(s,module){ensureState(s);const r=s.moduleAssessments[module];return !!r&&r.input===JSON.stringify(assessmentInput(s,module));}
export function scoreChannels(s){
 const t=channelTotals(s.channelSelection),d=DATA.demand,reason=text(s.channelReason),within=t.cost<=3000;
 const approved='2026-11-29',windowDays=Math.round((Date.parse(d.arriveBy)-Date.parse(approved))/86400000),eligible=t.list.filter(c=>c.days<=windowDays),reachable=eligible.reduce((a,c)=>a+c.valid,0);
 return result([
  dimension('budget','预算控制',25,[item('渠道方案',10,t.list.length?10:0,`已选择${t.list.length}个渠道。`),item('费用符合预算',15,t.list.length&&within?15:0,`方案费用${t.cost}元；批准预算3000元。`)]),
  dimension('time','到岗时效',25,[item('可满足时限的渠道',15,eligible.length?15:0,`按需求批准日${approved}至到岗日${d.arriveBy}计算${windowDays}天窗口；预计周期在窗口内的渠道${eligible.length}个。`),item('时效安排说明',10,eligible.length&&(t.list.every(c=>c.days<=windowDays)||/补充|储备|后续|分批|优先|时限|周期/.test(reason))?10:0,t.list.some(c=>c.days>windowDays)?'存在超过窗口的渠道，核对是否说明优先投放、补充储备或分批安排。':'所选渠道预计周期均在需求批准至到岗窗口内。')]),
  dimension('supply','人群与供给',25,[item('有效来源覆盖',15,Math.min(15,reachable/Math.max(1,d.headcount*3)*15),`时限内模拟有效简历量${reachable}份，按每个岗位至少3份作为供给参照。`),item('目标人群匹配',10,t.list.length&&/前台|酒店|服务|经验|相关|接待/.test(reason)?10:0,'检查说明是否关联酒店前台岗位、相关经验或接待能力。')]),
  dimension('rationale','决策依据',25,[item('方案说明完整性',10,reason.length>=30?10:reason.length>=10?5:0,`方案说明${reason.length}字。`),item('费用与时效依据',10,(/预算|成本|费用|元/.test(reason)?5:0)+(/到岗|周期|天|时限|紧急/.test(reason)?5:0),'分别核对费用和到岗周期两类依据。'),item('组合与取舍',5,/搭配|组合|补充|主要|优先|储备|对比|集中|取舍/.test(reason)?5:0,'检查渠道组合、主次安排或取舍说明。')])
 ]);
}

// 参照批准需求与可核验履历形成教学评分依据；只在提交后展示。
export const SCREENING_REFERENCE={r01:{decision:'A',reasons:['酒店前台经历、Opera操作、英语和轮班均有证据'],tokens:/前台|Opera|英语|经验|倒班|接待/},r02:{decision:'A',reasons:['本店实习与独立顶岗经历，具备培养基础'],tokens:/实习|顶岗|本店|PMS|培养|经验/},r03:{decision:'A',reasons:['接待与预订经验，英语接待能力，期望薪资在上限内'],tokens:/接待|预订|英语|经验|5500|薪资/},r04:{decision:'B',reasons:['有前台经验，但外语接待需核实或补训'],tokens:/外语|英语|补训|核实|培训/},r05:{decision:'B',reasons:['内部转岗，缺少前台与系统操作证据，需核实培养条件'],tokens:/内部|转岗|前台|系统|学历|经验|评估|培养/},r06:{decision:'C',reasons:['无酒店前台经验且期望6000元超过预算'],tokens:/经验|酒店|前台|薪资|预算|6000/},r07:{decision:'C',reasons:['明确只能白班，与轮班需求冲突'],tokens:/班次|白班|夜班|倒班|轮班/},r08:{decision:'C',reasons:['缺少前台操作经验，期望7000元超过上限'],tokens:/前台|经验|薪资|预算|7000|匹配/},r09:{decision:'C',reasons:['缺少联系方式及经历，暂无法联系或核验；本记录按不通过处理'],tokens:/信息|联系|经历|不完整|缺少|补充/},r10:{decision:'C',reasons:['不接受轮班，前台经验不符且期望9000元超过预算'],tokens:/班次|倒班|轮班|经验|薪资|9000|匹配/}};
export function scoreScreening(s){
 const records=DATA.resumes.map(p=>({p,r:s.screening[p.id],ref:SCREENING_REFERENCE[p.id]}));
 const saved=records.filter(x=>x.r).length,correct=records.filter(x=>x.r?.decision===x.ref.decision).length;
 const reasonCount=records.filter(({r,ref})=>r&&text(r.note).length>=12&&ref.tokens.test(r.note)).length;
 const notes=records.filter(x=>text(x.r?.note).length>=8).length;
 return result([
  dimension('coverage','处理完整性',20,[item('已保存的筛选记录',20,saved*2,`${saved}/10份已保存；未保存草稿不计入。`)]),
  dimension('decisions','岗位匹配判断',40,records.map(({p,r,ref})=>item(`${p.name} · ${r?.decision||'未处理'}`,4,r?.decision===ref.decision?4:0,`参照${ref.decision}类：${ref.reasons.join('；')}。`))),
  dimension('evidence','筛选依据',30,[item('依据与实际缺口对应',20,reasonCount*2,`${reasonCount}/10份文字依据涉及该候选人关键能力或条件。`),item('具体文字记录',10,notes,`${notes}/10份填写了不少于8字的筛选依据。`)]),
  dimension('consistency','记录一致性',10,[item('筛选依据完整',10,records.reduce((a,{r})=>a+(r&&text(r.note).length>=8?1:0),0),'逐份核对A/B/C记录是否填写了明确文字依据。')])
 ]);
}

export const SELECTION_CASES=[
 {id:'r01',interviewer:'周敏 · 前厅部经理',time:'2026-12-08T09:00',mode:'现场',arrival:'attended',scores:{service:5,communication:4,operation:5,risk:4},first:'pass',second:'pass',recommend:'hire',note:'完整演示Opera入住登记、预订核对与账务交接。客诉先安抚、核实并按授权升级。能用英语确认入住信息，接受三班倒；12月9日可到岗。',response:'accepted',arriveBy:'2026-12-09'},
 {id:'r02',interviewer:'周敏 · 前厅部经理',time:'2026-12-08T10:00',mode:'现场',arrival:'attended',scores:{service:4,communication:3,operation:4,risk:4},first:'pass',second:'pass',recommend:'hire',note:'能独立办理入住与退房，熟悉本店PMS与交接。英语入住问询可完成，复杂表达需要支持；面对投诉能请示主管，接受轮班。12月9日可到岗，可安排带教。',response:'accepted',arriveBy:'2026-12-09'},
 {id:'r03',interviewer:'周敏 · 前厅部经理',time:'2026-12-08T11:00',mode:'现场',arrival:'attended',scores:{service:4,communication:5,operation:4,risk:4},first:'pass',second:'pass',recommend:'hire',note:'英语接待、预订核对和跨部门协作回答完整。实际PMS操作可完成，期望月薪5500元；接受轮班，12月10日可到岗。若收到Offer，按面谈明确记录的回复为“拒绝，已接受另一酒店岗位”。',response:'declined',arriveBy:'2026-12-10'},
 {id:'r04',interviewer:'周敏 · 前厅部经理',time:'2026-12-08T14:00',mode:'视频',arrival:'attended',scores:{service:3,communication:2,operation:3,risk:3},first:'hold',second:'notHeld',recommend:'reserve',note:'入住退房基础操作可完成。英语场景无法独立解释早餐时间与订单异常，需要翻译软件；同意参加语言补训。轮班可接受，到岗时间可协商，建议备选。',response:'pending',arriveBy:''},
 {id:'r05',interviewer:'周敏 · 前厅部经理',time:'2026-12-08T15:00',mode:'现场',arrival:'absent',scores:{},first:'notHeld',second:'notHeld',recommend:'reserve',note:'原定面试当天候选人临时无法参加，已联系申请改期。未开展操作测试与面试，不得按完成面试计数。',response:'notSent',arriveBy:''}
];
export const SCORE_DIMENSIONS=[['service','服务意识'],['communication','沟通表达'],['operation','岗位操作'],['risk','风险与账务意识']];
export const emptySelection=()=>({time:'',interviewer:'',mode:'',attendance:'',scores:{service:'',communication:'',operation:'',risk:''},first:'',second:'',decision:'',evidence:'',salary:'',offerStatus:'notSent',replyDate:'',onboardDate:'',probation:'notDue',regularDate:''});
export function selectionCandidates(s){return DATA.resumes.filter(p=>['A','B'].includes(s.screening[p.id]?.decision));}
export function saveSelection(s,id,r){ensureState(s);if(!selectionCandidates(s).some(p=>p.id===id))throw Error('请先将该候选人列为邀约或备选');s.selectionRecords[id]={...structuredClone(r),savedAt:new Date().toISOString()};delete s.selectionDrafts[id];audit(s,'保存甄选与录用记录',DATA.resumes.find(p=>p.id===id).name);}
export function selectionIssues(s,id,r){
 const issues=[];if(!r)return ['未保存甄选记录'];
 const offer=['sent','accepted','declined','onboarded'].includes(r.offerStatus),accepted=['accepted','onboarded'].includes(r.offerStatus);
 if(!r.time||!r.interviewer||!r.mode||!r.attendance)issues.push('面试时间、面试官、方式或到面状态不完整');
 if(r.attendance!=='attended'&&(Object.values(r.scores||{}).some(n=>numeric(n))||r.first==='pass'||r.second==='pass'))issues.push('未实际到面却记录评分或面试通过');
 if(offer&&(r.attendance!=='attended'||r.first!=='pass'||r.second!=='pass'||r.decision!=='hire'))issues.push('发出Offer前需完成两轮面试并作出录用建议');
 if(offer&&(!numeric(r.salary)||Number(r.salary)<4500||Number(r.salary)>5500))issues.push('Offer薪资不在4500—5500元范围');
 if(accepted&&!r.replyDate)issues.push('接受Offer缺少回复日期');
 if(r.replyDate&&r.time&&r.replyDate<r.time.slice(0,10))issues.push('Offer回复日期早于面试');
 if(r.offerStatus==='onboarded'&&(!r.onboardDate||r.onboardDate<r.replyDate||r.onboardDate>DATA.demand.arriveBy))issues.push('到岗日期缺失、早于接受日期或晚于用人期限');
 if(r.offerStatus!=='onboarded'&&r.onboardDate)issues.push('未确认到岗却填写实际到岗日期');
 if(r.probation==='regular'&&(r.offerStatus!=='onboarded'||!r.regularDate||r.regularDate<r.onboardDate))issues.push('转正需要实际到岗及有效转正日期');
 const active=Object.entries(s.selectionRecords||{}).filter(([pid,x])=>pid!==id&&selectionCandidates(s).some(p=>p.id===pid)&&['sent','accepted','onboarded'].includes(x.offerStatus)).length;
 if(['sent','accepted','onboarded'].includes(r.offerStatus)&&active>=DATA.demand.headcount)issues.push('有效Offer与到岗人数已超过批准需求2人');
 return issues;
}
export function scoreSelection(s){ensureState(s);const ps=selectionCandidates(s),max=ps.length||1;
 const cases=ps.map(p=>({p,ref:SELECTION_CASES.find(c=>c.id===p.id),r:s.selectionRecords[p.id]}));
 const saved=cases.filter(x=>x.r).length,ready=cases.filter(x=>x.r?.time&&x.r?.interviewer&&x.r?.mode&&x.r?.attendance).length;
 const appropriate=cases.filter(({r,ref})=>r&&ref&&r.attendance===ref.arrival&&r.first===ref.first&&r.second===ref.second&&r.decision===ref.recommend).length;
 const scoreMatch=cases.reduce((a,{r,ref})=>{if(!r||!ref)return a;if(ref.arrival!=='attended')return a+(Object.values(r.scores||{}).every(v=>!numeric(v))?1:0);return a+SCORE_DIMENSIONS.filter(([k])=>numeric(r.scores?.[k])&&Math.abs(Number(r.scores[k])-ref.scores[k])<=1).length/4;},0);
 const issues=cases.map(({p,r})=>({p,issues:selectionIssues(s,p.id,r)}));
 const consistent=issues.filter(x=>!x.issues.length).length;
 const responses=cases.reduce((a,{r,ref})=>{if(!r||!ref)return a;if(ref.recommend!=='hire')return a+(r.offerStatus==='notSent'?1:0);if(r.offerStatus==='notSent')return a+.5;return a+(ref.response==='accepted'?['accepted','onboarded'].includes(r.offerStatus):r.offerStatus===ref.response?1:0);},0);
 const evidence=cases.filter(x=>text(x.r?.evidence).length>=20&&/核对|入住|退房|英语|语言|PMS|Opera|授权|投诉|账务|操作|到面|改期|翻译/.test(x.r.evidence)).length;
 const aList=DATA.resumes.filter(p=>s.screening[p.id]?.decision==='A'),aMax=aList.length||1;
 const invited=aList.filter(p=>s.invitations[p.id]).length;
 const mbti=aList.filter(p=>s.measurements[p.id]?.mbti?.status==='completed').length;
 const belbin=aList.filter(p=>s.measurements[p.id]?.belbin?.status==='completed').length;
 return result([
  dimension('assessment','测评完成',15,[item('邀约与问卷分配',5,invited/aMax*5,`A类候选人${aList.length}名，已发送邀约${invited}名。`),item('MBTI问卷完成',5,mbti/aMax*5,`${mbti}/${aList.length}名完成MBTI维度问卷。`),item('贝尔宾问卷完成',5,belbin/aMax*5,`${belbin}/${aList.length}名完成贝尔宾团队角色问卷。`)]),
  dimension('records','流程记录',15,[item('候选人记录覆盖',8,saved/max*8,`当前需处理${ps.length}人，已保存${saved}人。`),item('面试安排及到面',7,ready/max*7,`${ready}人的时间、面试官、方式与到面状态完整。`)]),
  dimension('evaluation','面试评价',20,[item('评分与面试证据对应',20,scoreMatch/max*20,'实际到面者逐项与案例评价比对，允许1分差异；未到面者不得填实际评分。')]),
  dimension('judgement','甄选结论',20,[item('初试、复试与录用建议',20,appropriate/max*20,`${appropriate}/${ps.length}人的到面、两轮结论与录用建议符合案例证据。`)]),
  dimension('process','录用流程一致性',20,[item('Offer、到岗与转正记录',12,consistent/max*12,issues.map(x=>`${x.p.name}：${x.issues.join('；')||'未发现流程冲突'}`).join('。')+(ps.length?'':'当前未生成候选名单。')),item('候选人回复记录',8,responses/max*8,'已发出Offer者的回复应与面谈补充资料相符；尚未发出者保留未发出状态，不虚构接受或到岗。')]),
  dimension('evidence','评价依据',10,[item('回答与行动证据',10,evidence/max*10,`${evidence}份记录有不少于20字的岗位相关证据。`)])
 ]);
}

export const REPORT_BATCH={id:'RPT-202610',period:'2026年10月招聘批次（截至2026年12月7日）',post:'前台接待',acquired:150,screened:100,invited:80,attended:63,firstPassed:50,secondPassed:38,offersSent:38,offersAccepted:35,onboarded:30,regular:25,channels:[
 {name:'酒店专业招聘网站',acquired:70,screened:52,invited:42,attended:34,firstPassed:28,secondPassed:21,offersSent:21,offersAccepted:20,onboarded:18,regular:16},
 {name:'员工内部推荐',acquired:30,screened:24,invited:19,attended:16,firstPassed:13,secondPassed:10,offersSent:10,offersAccepted:9,onboarded:8,regular:6},
 {name:'综合招聘网站',acquired:35,screened:18,invited:15,attended:10,firstPassed:7,secondPassed:6,offersSent:6,offersAccepted:5,onboarded:3,regular:2},
 {name:'院校与实习基地',acquired:15,screened:6,invited:4,attended:3,firstPassed:2,secondPassed:1,offersSent:1,offersAccepted:1,onboarded:1,regular:1}
]};
export const REPORT_METRICS=[
 {key:'screenRate',label:'简历合格率',numerator:'screened',denominator:'acquired',unit:'%',formula:'合格简历数 ÷ 去重后的简历获取总数 × 100%'},
 {key:'invitationRate',label:'面试邀约率',numerator:'invited',denominator:'screened',unit:'%',formula:'面试邀约人数 ÷ 简历合格人数 × 100%'},
 {key:'attendanceRate',label:'面试到访率',numerator:'attended',denominator:'invited',unit:'%',formula:'面试到访人数 ÷ 面试邀约人数 × 100%'},
 {key:'interviewRate',label:'初试合格率',numerator:'firstPassed',denominator:'attended',unit:'%',formula:'初试合格人数 ÷ 面试到访人数 × 100%'},
 {key:'secondRate',label:'复试合格率',numerator:'secondPassed',denominator:'firstPassed',unit:'%',formula:'复试合格人数 ÷ 初试合格人数 × 100%'},
 {key:'offerRate',label:'offer接受率',numerator:'offersAccepted',denominator:'offersSent',unit:'%',formula:'接受offer人数 ÷ 发出offer人数 × 100%'},
 {key:'entryRate',label:'入职率',numerator:'onboarded',denominator:'offersAccepted',unit:'%',formula:'实际入职人数 ÷ 接受offer人数 × 100%'}
];
export const BATCH_FIELDS=[['acquired','简历获取'],['screened','初筛合格'],['invited','有效邀约'],['attended','实际到面'],['firstPassed','初试通过'],['secondPassed','复试通过'],['offersSent','发出Offer'],['offersAccepted','接受Offer'],['onboarded','实际入职'],['regular','转正']];
export function metricValue(m,b=REPORT_BATCH){if(!m.denominator)return b[m.numerator];return b[m.denominator]?b[m.numerator]/b[m.denominator]*100:null;}
export function reportAnswerCorrect(m,typed,b=REPORT_BATCH){
 const value=metricValue(m,b);if(value===null||!text(typed)||!numeric(typed))return false;
 const n=Number(typed);if(!m.denominator)return n===value;
 // 接受正确的一位小数，或两位及以上小数的计算结果；不接受直接截断。
 return n>=0&&n<=100&&(Math.abs(n-Number(value.toFixed(1)))<1e-9||Math.abs(n-value)<=0.005+1e-9);
}
export function scoreReports(s){ensureState(s);const a=s.reportAnswers,rates=a.rates||{},evaluations=REPORT_METRICS.map(m=>{const value=metricValue(m),typed=rates[m.key],ok=reportAnswerCorrect(m,typed),calculation=m.denominator?`${REPORT_BATCH[m.numerator]} ÷ ${REPORT_BATCH[m.denominator]} × 100%`:`${REPORT_BATCH[m.numerator]}份`,answer=value===null?'—':m.denominator?`${value.toFixed(2)}%（一位小数${value.toFixed(1)}%）`:`${value}份`;return item(m.label,10,ok?10:0,`填写${text(typed)||'未填写'}${m.unit}；参照${answer}。计算：${calculation}。${m.formula}。`);});
 const weakest=REPORT_METRICS.filter(m=>m.denominator).sort((a,b)=>metricValue(a)-metricValue(b))[0];
 return result([
  dimension('calculation','指标计算',70,evaluations),
  dimension('diagnosis','数据判断',15,[item('相对流失分析',15,a.weakest===weakest.key?15:0,`本批次七项比率中最低为${weakest.label}（${metricValue(weakest).toFixed(1)}%），此项按相对流失比例判断。`)]),
  dimension('action','改进措施',15,[item('针对性行动',10,text(a.action).length>=15&&/岗位|条件|文案|渠道|初筛|任职|来源|资格|精准|要求/.test(a.action)?10:0,'检查是否提出针对简历获取与初筛环节的明确措施。'),item('可执行与可检验',5,/核对|调整|修改|统计|对比|跟踪|每周|下批|下轮|复查|验证|评估/.test(a.action)?5:0,'措施中需有可执行动作或后续验证方式。')])
 ]);
}
export function submitModule(s,module){ensureState(s);const scorer={channels:scoreChannels,screening:scoreScreening,selection:scoreSelection,reports:scoreReports}[module];if(!scorer)throw Error('未知评分模块');const r={...scorer(s),input:JSON.stringify(assessmentInput(s,module))};s.moduleAssessments[module]=r;s.moduleAssessmentHistory[module]??=[];s.moduleAssessmentHistory[module].push(structuredClone(r));audit(s,'提交模块评分',`${module} / ${r.total}分`);return r;}
