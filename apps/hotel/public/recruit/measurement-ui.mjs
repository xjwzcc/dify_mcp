import {DATA} from './operations-data.mjs';
import {audit} from './operations-core.mjs';
import {ensureMeasurements,sendInvitation,QUESTIONNAIRES,completeQuestionnaire} from './measurement-core.mjs';
import {measurementCandidates,receiveMeasurementReceipt} from './pipeline-core.mjs';

export function createMeasurementUI(ctx){
 const {getState,esc,btn,modal,change,render,toast}=ctx,$=q=>document.querySelector(q);
 const s=()=>ensureMeasurements(getState());
 function inviteButton(id){return s().screening[id]?.decision==='A'?btn('send-invitation',s().invitations[id]?'查看邀约与测评发放':'发送面试邀约与测评','secondary',`data-id="${id}"`,'send'):'';}
 function invitationCard(id){const state=s(),iv=state.invitations[id];if(!iv)return '';return `<section class="invitation-confirmation"><div><h3>面试邀约已发送</h3><p>${esc(iv.time.replace('T',' '))} · ${esc(iv.mode)} · ${esc(iv.interviewer)}</p><p>${esc(iv.location)} · 接收人 ${esc(iv.recipient)}</p></div><div><span class="badge">双问卷已分配</span>${btn('open-measurements','查看测评结果','secondary small',`data-id="${id}"`)}</div></section>`;}
 function resultHTML(id,compact=false){
  const state=s(),tasks=state.measurements[id]||{},mbti=tasks.mbti,belbin=tasks.belbin;
  return `<section class="measurement-result ${compact?'compact':''}"><div class="panel-head"><h2>MBTI与贝尔宾测评结果</h2><span class="badge gray">候选人自评 · 教学问卷</span></div>${!state.invitations[id]?'<p class="muted">暂无测评结果。</p>':
  `<div class="measurement-results-grid"><section><div class="row between"><h3>MBTI维度倾向</h3><span class="badge ${mbti?.status==='completed'?'':'gray'}">${mbti?.status==='completed'?'已完成':'待作答'}</span></div>${mbti?.result?`<div class="type-result">${mbti.result.type}<small>自述倾向</small></div>${mbti.result.axes.map(a=>`<div class="axis-result"><div><span>${a.first} ${a.firstName}</span><b>${a.firstScore}% / ${a.secondScore}%</b><span>${a.second} ${a.secondName}</span></div><div class="axis-track"><span style="width:${a.firstScore}%"></span><i></i></div><p>${a.first}/${a.second}：${a.tendency}</p></div>`).join('')}`:'<p class="empty-result">完成问卷后显示四个维度。</p>'}</section><section><div class="row between"><h3>贝尔宾团队角色</h3><span class="badge ${belbin?.status==='completed'?'':'gray'}">${belbin?.status==='completed'?'已完成':'待作答'}</span></div>${belbin?.result?`<p class="top-role-result">主要倾向：${esc(belbin.result.summary)}</p><div class="role-results">${belbin.result.roles.map(r=>`<div class="role-result"><span>${r.name}</span><div><i style="width:${r.score}%"></i></div><b>${r.score}</b></div>`).join('')}</div>`:'<p class="empty-result">完成问卷后显示九种角色的相对得分。</p>'}</section></div><p class="measurement-boundary">原创教学问卷，非官方MBTI或贝尔宾量表。结果反映本次自述倾向，供面试追问参考，不计为岗位能力合格结论。</p>`}</section>`;
 }
 function candidatePanel(id){
  const state=s(),ps=measurementCandidates(state);
  const p=ps.find(p=>p.id===id),iv=p&&state.invitations[p.id];
  if(!p)return `<section class="empty-state"><h2>该候选人未进入测评</h2><p>只有筛选结论为 A 的候选人会收到面试邀约与两份问卷。</p></section>`;
  return `<section class="panel measurement-detail"><div class="panel-head"><div><h2>${p.name} · 测评记录</h2><p>${p.id.toUpperCase()} · ${esc(p.edu)} · ${esc(p.phone||p.email||'无联系方式')}</p></div><div class="row gap">${inviteButton(p.id)}${btn('measurement-to-selection','面试与录用记录','secondary',`data-id="${p.id}"`)}</div></div><p class="screening-evidence">筛选依据：${esc(state.screening[p.id]?.note)||'未填写'}</p>${iv?`<p class="measurement-invite-info">面试：${esc(iv.time.replace('T',' '))} · ${esc(iv.location)} · ${iv.channel}</p><div class="receipt-toolbar"><span>候选人测评回执 · 模拟数据</span>${['mbti','belbin'].some(t=>state.measurements[p.id]?.[t]?.status!=='completed'&&!Object.keys(state.measurementDrafts[p.id+'_'+t]||{}).length)?btn('receive-measurement-receipt','接收测评回执','',`data-id="${p.id}"`,'download'):'<span class="badge">已接收 / 已作答</span>'}</div>`:'<p class="pending-status">待发送面试邀约 · 两份问卷尚未分配</p>'}<div class="questionnaire-cards">${Object.entries(QUESTIONNAIRES).map(([type,q])=>{const task=state.measurements[p.id]?.[type];return `<section><div><h3>${q.name}</h3><p>${q.questions.length}题 · ${q.version}</p><span class="badge ${task?.status==='completed'?'':'gray'}">${task?.status==='completed'?'已完成':iv?'待作答':'未分配'}</span>${task?.source?`<p>${esc(task.source)} · ${esc(task.receiptId)}</p>`:''}</div>${iv?btn('answer-questionnaire',task?.status==='completed'?'查看 / 重新作答':'候选人作答','secondary small',`data-id="${p.id}" data-type="${type}"`):''}</section>`;}).join('')}</div>${iv?resultHTML(p.id,true):''}</section>`;
 }
 function readAnswers(){const form=$('#questionnaireForm');if(!form)return null;return {id:form.dataset.id,type:form.dataset.type,answers:Object.fromEntries(new FormData(form))};}
 function openQuestionnaire(id,type){const state=s(),q=QUESTIONNAIRES[type],p=DATA.resumes.find(p=>p.id===id),task=state.measurements[id]?.[type],answers=state.measurementDrafts[id+'_'+type]||task?.answers||{};if(!task){toast('请先发送邀约并分配问卷');return;}
  modal(`${p.name} · ${q.name}`,`<div class="questionnaire-intro"><b>${q.version} · ${q.questions.length}题</b><p>请按日常工作中的实际偏好作答：1 很不符合，2 较不符合，3 中立，4 较符合，5 很符合。</p><span>作答身份：${p.name}（系统内模拟候选人作答）</span></div><form id="questionnaireForm" data-id="${id}" data-type="${type}">${q.questions.map((x,i)=>`<section class="question-item"><h3>${i+1}. ${x.text}</h3><div class="likert-options">${[1,2,3,4,5].map(n=>`<label><input type="radio" name="${x.id}" value="${n}" ${Number(answers[x.id])===n?'checked':''}><span>${n}</span></label>`).join('')}</div></section>`).join('')}</form><p class="measurement-boundary">自评结果仅供面试追问参考。所有题目为原创教学题，不提供官方量表结论。</p>`,btn('close','暂存并关闭','secondary')+btn('submit-questionnaire','提交问卷','','','check'));
  $('#dialog').classList.add('questionnaire-dialog');$('#dialog').scrollTop=0;
 }
 function onAction(action,el){
  const id=el.dataset.id;
  if(action==='receive-measurement-receipt'){if(change(state=>receiveMeasurementReceipt(state,id))){render();toast('模拟测评回执已接收，结果已同步到甄选与录用。');}return true;}
  if(action==='measurement-to-selection'){ctx.openSelection(id,'interview');return true;}
  if(action==='screening-to-measurements'){open(id);return true;}
  if(action==='screening-to-selection'){ctx.openSelection(id);return true;}
  if(action==='send-invitation'){
   const state=s(),p=DATA.resumes.find(p=>p.id===id),v=state.invitations[id]||{};
   modal('面试邀约 · '+p.name,`<form id="invitationForm" data-id="${id}"><div class="form-grid"><label class="field"><span>面试时间</span><input type="datetime-local" name="time" value="${esc(v.time)}"></label><label class="field"><span>面试官</span><input name="interviewer" maxlength="100" value="${esc(v.interviewer)}"></label><label class="field"><span>面试方式</span><select name="mode"><option value=""></option><option ${v.mode==='现场'?'selected':''}>现场</option><option ${v.mode==='视频'?'selected':''}>视频</option></select></label><label class="field"><span>面试地点 / 视频会议安排</span><input name="location" maxlength="200" value="${esc(v.location)}"></label></div></form><div class="invitation-package"><h3>同步分配测评</h3><span class="badge">MBTI维度问卷 · 20题</span><span class="badge">贝尔宾团队角色问卷 · 18题</span><p>接收人：${esc(p.email||p.phone)} · 站内模拟发送</p></div>`,btn('close','取消','secondary')+btn('confirm-invitation','发送邀约与测评','','','send'));return true;
  }
  if(action==='confirm-invitation'){const form=$('#invitationForm'),id=form.dataset.id,v=Object.fromEntries(new FormData(form));if(change(state=>sendInvitation(state,id,v))){$('#dialog').close();render();toast('面试邀约已登记，MBTI与贝尔宾问卷已分配。');}return true;}
  if(action==='open-measurements'){ctx.openSelection(id,'measurement');return true;}
  if(action==='measurement-to-candidates'){ctx.go('candidates');return true;}
  if(action==='answer-questionnaire'){openQuestionnaire(id,el.dataset.type);return true;}
  if(action==='submit-questionnaire'){const r=readAnswers();if(change(state=>completeQuestionnaire(state,r.id,r.type,r.answers))){$('#dialog').close();render();toast('问卷已完成，甄选与录用中的测评结果已更新。');}return true;}
  return false;
 }
 function onInput(e){
  if(e.target.closest('#questionnaireForm')){const r=readAnswers();s().measurementDrafts[r.id+'_'+r.type]=r.answers;return true;}
  return false;
 }
 function open(id){ctx.openSelection(id,'measurement');}
 return {candidatePanel,inviteButton,invitationCard,resultHTML,onAction,onInput,open};
}
