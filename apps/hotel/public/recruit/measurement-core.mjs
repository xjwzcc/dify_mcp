import {DATA} from './operations-data.mjs';
import {audit} from './operations-core.mjs';

// 原创教学问卷，采用相关维度/角色框架；不复制官方量表题目或常模。
export const MBTI_AXES=[{id:'EI',first:'E',second:'I',firstName:'外向',secondName:'内向'},{id:'SN',first:'S',second:'N',firstName:'实感',secondName:'直觉'},{id:'TF',first:'T',second:'F',firstName:'思考',secondName:'情感'},{id:'JP',first:'J',second:'P',firstName:'判断',secondName:'知觉'}];
export const MBTI_QUESTIONS=[
 ['EI',1,'在接待新团队时，我通常会主动开启交流。'],['EI',-1,'开始一项新任务前，我更习惯独自整理想法。'],['EI',1,'与同事讨论工作时，我常在交流过程中形成想法。'],['EI',-1,'长时间对客服务后，我倾向安静地恢复精力。'],['EI',1,'在陌生工作小组中，我愿意主动介绍彼此。'],
 ['SN',1,'接到新预订任务，我首先关注日期、人数和具体要求。'],['SN',-1,'面对服务问题，我常先考虑可能的新方案。'],['SN',1,'学习新系统时，我更喜欢按明确步骤逐项练习。'],['SN',-1,'讨论服务改进时，我容易看到不同流程之间的联系。'],['SN',1,'判断工作进展时，我更依靠已核实的具体记录。'],
 ['TF',1,'需要在多种方案中选择时，我先比较规则、成本与结果。'],['TF',-1,'处理团队分歧时，我首先留意各方的感受。'],['TF',1,'讨论工作改进时，我倾向直接指出逻辑中的问题。'],['TF',-1,'安排协作方式时，我会优先考虑他人能否接受。'],['TF',1,'遇到特殊请求，我通常先核对一致的判断原则。'],
 ['JP',1,'当班前，我喜欢先列好计划与待办顺序。'],['JP',-1,'出现新信息时，我愿意随时调整原先的安排。'],['JP',1,'任务接近截止时间时，我更希望尽早确认最终方案。'],['JP',-1,'探索新服务方案时，我喜欢保留多种可能。'],['JP',1,'交接工作时，我习惯逐项确认已完成与未完成内容。']
].map(([axis,direction,text],i)=>({id:'M'+String(i+1).padStart(2,'0'),axis,direction,text}));
export const BELBIN_ROLES=[
 {id:'PL',name:'智多星',description:'提出新思路和替代方案',probe:'请举例说明你提出的新方案怎样经过核实并落地。'},
 {id:'RI',name:'外交家',description:'连接资源、主动探索外部信息',probe:'你如何核实外部信息，并把资源对接到具体任务？'},
 {id:'CO',name:'协调者',description:'明确目标、协调成员与分工',probe:'请说明一次你协调分工并确认责任的具体经历。'},
 {id:'SH',name:'推进者',description:'推动进度、应对阻力',probe:'紧迫任务中，你如何推动进度并兼顾同事的意见？'},
 {id:'ME',name:'审议员',description:'比较证据、分析风险与可行性',probe:'你如何在审慎核实与及时处理客人需求之间安排优先顺序？'},
 {id:'TW',name:'凝聚者',description:'倾听、支持和促进协作',probe:'发生分歧时，你如何支持同事并完成当班任务？'},
 {id:'IM',name:'实干家',description:'将计划转化为稳定执行',probe:'流程发生变化时，你如何调整原有执行方式？'},
 {id:'CF',name:'完成者',description:'检查细节、追踪交付质量',probe:'请举例说明你检查账务或交接细节并按时完成任务的做法。'},
 {id:'SP',name:'专业者',description:'深入专门知识并提供技术支持',probe:'你如何把专业知识解释给不同经验的同事，并支持协作？'}
];
export const BELBIN_QUESTIONS=[
 ['PL','遇到服务难题时，我会尝试提出不同于现行做法的方案。'],['PL','小组讨论停滞时，我常能提供新的切入角度。'],
 ['RI','我愿意联系其他部门或外部伙伴，寻找可用资源。'],['RI','我经常把新获得的信息带回团队并探索合作机会。'],
 ['CO','团队开始任务时，我会帮助大家明确目标与责任。'],['CO','我愿意根据同事的特点协调分工，并确认彼此理解一致。'],
 ['SH','面对紧迫的接待任务，我会主动推动大家继续行动。'],['SH','进度受阻时，我倾向尽快确认下一步并推进执行。'],
 ['ME','我习惯比较不同方案的证据与风险，再提出判断。'],['ME','我能指出计划中的不确定条件，并建议如何核实。'],
 ['TW','同事压力较大时，我会先倾听并提供力所能及的支持。'],['TW','团队出现分歧时，我会尝试帮助双方继续合作。'],
 ['IM','我善于把服务计划拆解成可执行的具体步骤。'],['IM','对于重复而必要的日常工作，我能保持稳定执行。'],
 ['CF','任务结束前，我会仔细检查遗漏和错误。'],['CF','我会追踪交接事项，直到确认结果完整。'],
 ['SP','我愿意持续学习某项系统或业务知识，形成专长。'],['SP','同事遇到专业问题时，我能提供准确、可核查的解释。']
].map(([role,text],i)=>({id:'B'+String(i+1).padStart(2,'0'),role,text}));
export const QUESTIONNAIRES={mbti:{name:'MBTI维度问卷',version:'教学版1.0',questions:MBTI_QUESTIONS},belbin:{name:'贝尔宾团队角色问卷',version:'教学版1.0',questions:BELBIN_QUESTIONS}};
export function ensureMeasurements(s){s.invitations??={};s.measurements??={};s.measurementNotes??={};s.measurementDrafts??={};return s;}
export function sendInvitation(s,id,invitation){
 ensureMeasurements(s);const p=DATA.resumes.find(p=>p.id===id);if(!p||s.screening[id]?.decision!=='A')throw Error('请先将候选人筛选为A类邀约');
 if(!p.email&&!p.phone)throw Error('缺少候选人联系方式');
 if(!invitation.time||!Number.isFinite(Date.parse(invitation.time))||!String(invitation.interviewer||'').trim()||!String(invitation.location||'').trim()||!['现场','视频'].includes(invitation.mode))throw Error('请填写面试时间、面试官、方式和地点');
 if(invitation.time.slice(0,10)>'2026-12-10'||invitation.time.slice(0,10)<'2026-12-07')throw Error('请核对面试时间，应在12月7日至12月10日之间');
 const prev=s.invitations[id];s.invitations[id]={...invitation,candidate:id,recipient:p.email||p.phone,channel:'站内模拟发送',status:'sent',sentAt:new Date().toISOString(),revision:(prev?.revision||0)+1,history:prev?[...(prev.history||[]),{...prev,history:undefined}]:[]};
 s.measurements[id]??={};for(const type of Object.keys(QUESTIONNAIRES)){s.measurements[id][type]??={type,status:'pending',version:QUESTIONNAIRES[type].version,answers:{},result:null,createdAt:new Date().toISOString()};}
 audit(s,'发送面试邀约',`${p.name} / ${invitation.time} / 同步分配MBTI与贝尔宾问卷`);
}
export function computeMBTI(answers){
 const axes=MBTI_AXES.map(a=>{const qs=MBTI_QUESTIONS.filter(q=>q.axis===a.id);const sum=qs.reduce((n,q)=>n+(q.direction===1?Number(answers[q.id]):6-Number(answers[q.id])),0),firstScore=Math.round((sum/qs.length-1)/4*100),secondScore=100-firstScore,letter=firstScore>=55?a.first:firstScore<=45?a.second:'X';return {...a,firstScore,secondScore,letter,tendency:letter==='X'?'两侧接近':letter===a.first?a.firstName:a.secondName};});
 return {type:axes.map(a=>a.letter).join(''),axes,summary:axes.map(a=>`${a.first}/${a.second}：${a.tendency}`).join('；')};
}
export function computeBelbin(answers){const roles=BELBIN_ROLES.map((r,index)=>{const qs=BELBIN_QUESTIONS.filter(q=>q.role===r.id),score=Math.round((qs.reduce((a,q)=>a+Number(answers[q.id]),0)/qs.length-1)/4*100);return {...r,score,index};}).sort((a,b)=>b.score-a.score||a.index-b.index);const cutoff=roles[2].score;return {roles,top:roles.filter(r=>r.score>=cutoff).map(r=>r.id),summary:roles.filter(r=>r.score>=cutoff).map(r=>`${r.name}${r.score}分`).join('、')};}
export function completeQuestionnaire(s,id,type,answers){
 ensureMeasurements(s);if(s.screening[id]?.decision!=='A'||!s.invitations[id])throw Error('请先保存A类筛选结果并发送面试邀约');
 const q=QUESTIONNAIRES[type],task=s.measurements[id]?.[type];if(!q||!task)throw Error('该问卷未分配');
 if(!q.questions.every(x=>Number.isInteger(Number(answers[x.id]))&&Number(answers[x.id])>=1&&Number(answers[x.id])<=5))throw Error('请完成全部题目，每题选择1—5分');
 const clean=Object.fromEntries(q.questions.map(x=>[x.id,Number(answers[x.id])]));const previous=task.status==='completed'?{answers:task.answers,result:task.result,completedAt:task.completedAt}:null;
 task.history??=[];if(previous)task.history.push(structuredClone(previous));Object.assign(task,{answers:clean,status:'completed',source:'候选人手工作答',receiptId:null,receivedAt:null,completedAt:new Date().toISOString(),result:type==='mbti'?computeMBTI(clean):computeBelbin(clean)});delete s.measurementDrafts[id+'_'+type];
 audit(s,'完成候选人测评',`${DATA.resumes.find(p=>p.id===id).name} / ${q.name}`);
}
export function measurementInput(s){ensureMeasurements(s);return {eligible:DATA.resumes.filter(p=>s.screening[p.id]?.decision==='A').map(p=>p.id),invitations:s.invitations,measurements:s.measurements,notes:s.measurementNotes};}
export function scoreMeasurements(s){
 ensureMeasurements(s);const ps=DATA.resumes.filter(p=>s.screening[p.id]?.decision==='A'),n=ps.length||1;
 const items=(label,max,count,detail)=>({label,max,score:Math.round(max*count/n),detail});
 const invited=ps.filter(p=>s.invitations[p.id]).length,mbti=ps.filter(p=>s.measurements[p.id]?.mbti?.status==='completed').length,belbin=ps.filter(p=>s.measurements[p.id]?.belbin?.status==='completed').length;
 const completed=p=>s.measurements[p.id]?.mbti?.status==='completed'&&s.measurements[p.id]?.belbin?.status==='completed';
 const noteCount=ps.filter(p=>completed(p)&&String(s.measurementNotes[p.id]?.interpretation||'').trim().length>=20).length;
 const probes=ps.filter(p=>completed(p)&&String(s.measurementNotes[p.id]?.probe||'').trim().length>=15&&/如何|举例|描述|说明|核实|具体|经历|流程|账务|交接|客诉/.test(s.measurementNotes[p.id].probe)).length;
 const limit=ps.filter(p=>completed(p)&&/结合|面试|证据|自述|倾向|不代表|不能|单独|参考|核实/.test(s.measurementNotes[p.id]?.interpretation||'')).length;
 const groups=[['invitation','邀约与分配',20,[items('邀约及双问卷分配',20,invited,`当前A类候选人${ps.length}名，已发送邀约${invited}名。`)]],['completion','问卷完成记录',40,[items('MBTI维度问卷',20,mbti,`${mbti}/${ps.length}名完成。`),items('贝尔宾角色问卷',20,belbin,`${belbin}/${ps.length}名完成。`)]],['interpretation','结果解读',20,[items('完整解读记录',10,noteCount,`${noteCount}份解读不少于20字。`),items('结合证据与边界',10,limit,'解读需区分自述倾向与岗位胜任表现，并结合面试证据核实。')]],['verification','面试核验',20,[items('岗位相关追问',20,probes,`${probes}份问题不少于15字，并要求具体行为或经历证据。`)]]];
 const dims=groups.map(([key,label,max,items])=>({key,label,max,items,score:items.reduce((a,x)=>a+x.score,0)}));return {total:dims.reduce((a,x)=>a+x.score,0),dims,scoredAt:new Date().toISOString(),ruleVersion:'2026-12-07-measurements-v1'};
}
