import {DATA} from './operations-data.mjs';
import {submitChannels} from './operations-core.mjs';
import {ensureState,assessmentIsCurrent,SELECTION_CASES,SCORE_DIMENSIONS,emptySelection,selectionCandidates,saveSelection,REPORT_BATCH,REPORT_METRICS,BATCH_FIELDS,metricValue,submitModule} from './assessment-core.mjs';
import {pipelineCounts,receiveInterviewRecord,receiveOfferReply,receiveOnboarding} from './pipeline-core.mjs';
import {candidateRegister} from './pipeline-ui.mjs';
import {funnelProgress,funnelGeometry} from './report-funnel.mjs';

export function createModules(ctx){
 const {getState,esc,btn,heading,modal,change,render,toast}=ctx,$=q=>document.querySelector(q);let selected=null,selectionView='measurement';
 const s=()=>ensureState(getState());
 const labels={attended:'已到面',absent:'未到面',cancelled:'已取消',pass:'通过',hold:'待定',fail:'不通过',notHeld:'未开展',hire:'录用建议',reserve:'备选',reject:'不录用',notSent:'未发出',sent:'已发出待回复',accepted:'已接受',declined:'已拒绝',onboarded:'已确认到岗',notDue:'未到考核期',regular:'已转正',left:'试用期离职'};
 const options=(values,current,blank=true)=>`${blank?'<option value=""></option>':''}${values.map(v=>`<option value="${v}" ${current===v?'selected':''}>${labels[v]||v}</option>`).join('')}`;
 const select=(name,label,values,value)=>`<label class="field"><span>${label}</span><select name="${name}">${options(values,value)}</select></label>`;
 const input=(name,label,type,value)=>`<label class="field"><span>${label}</span><input type="${type}" name="${name}" value="${esc(value)}" ${type==='number'?'min="0" step="1"':''} ${type==='text'?'maxlength="200"':''}></label>`;
 function assessment(module){const r=s().moduleAssessments[module];if(!r)return '';return `<section class="panel module-score" id="moduleScore"><div class="panel-head"><h2>评分明细</h2><span class="badge ${assessmentIsCurrent(s(),module)?'':'amber'}">${assessmentIsCurrent(s(),module)?'已提交':'内容已更新，需重新提交'}</span></div><div class="score-summary"><strong>${r.total}</strong><span>/ 100</span><p>${new Date(r.scoredAt).toLocaleString('zh-CN')}</p></div><div class="module-dimensions">${r.dims.map(d=>`<article class="dimension"><div class="row between"><h3>${d.label}</h3><b>${d.score} / ${d.max}</b></div><div class="progress-track"><span style="width:${d.score/d.max*100}%"></span></div>${d.items.map(it=>`<div class="score-detail"><div><b>${esc(it.label)}</b><p>${esc(it.detail)}</p></div><span class="${it.score===it.max?'achieved':'deduction'}">${it.score} / ${it.max}</span></div>`).join('')}</article>`).join('')}</div><p class="score-method">评分依据为本批次业务数据、记录完整性和规则核对。岗位判断与文字质量可由教师复核。</p></section>`;}
 function scoreButton(module){return btn('module-submit','提交评分','',`data-module="${module}"`,'check');}
 function selectionPage(){
  const state=s(),ps=selectionCandidates(state);if(!ps.some(p=>p.id===selected))selected=ps[0]?.id;
  const n=pipelineCounts(state);
  return heading('甄选与录用',scoreButton('selection'))+
   `<div class="business-stats">${[['候选名单',ps.length,'人'],['测评完成',n.measured,'人'],['已保存评价',n.evaluated,'人'],['实际到岗',n.onboarded,'人']].map(([a,b,u])=>`<div><span>${a}</span><strong>${b}<small>${u}</small></strong></div>`).join('')}</div>`+
   (!ps.length?`<section class="panel empty-state"><h2>暂无甄选候选人</h2><p>候选名单来自已保存的A类邀约及B类备选记录。</p>${btn('to-candidates','简历筛选','secondary')}</section>`:
   candidateRegister(state,ps,selected,esc,'selection-person')+`<div id="selectionDetail">${selectionDetail()}</div>`)+assessment('selection');
 }
 function selectionDetail(){
  const p=DATA.resumes.find(x=>x.id===selected);if(!p)return '';const state=s(),inv=state.invitations?.[p.id],r=state.selectionDrafts[p.id]||state.selectionRecords[p.id]||{...emptySelection(),time:inv?.time||'',interviewer:inv?.interviewer||'',mode:inv?.mode||''},c=SELECTION_CASES.find(x=>x.id===p.id);
  return `<section class="panel selection-record"><div class="panel-head"><div><h2>${p.name} · 甄选记录</h2><p class="record-subtitle">${p.id.toUpperCase()} · ${p.edu} · 期望薪资${p.expectSalary||'未填写'}元/月 · ${esc(p.shift)||'班次未说明'}</p></div><div class="row gap">${btn('selection-to-screening','查看筛选记录','secondary',`data-id="${p.id}"`)}</div></div><div class="record-tabs" role="tablist" aria-label="候选人记录">${[['measurement','测评结果'],['interview','面试记录与评价'],['offer','录用与入职']].map(([id,t])=>`<button role="tab" id="tab-${id}" aria-controls="pane-${id}" aria-selected="${selectionView===id}" data-action="selection-tab" data-view="${id}">${t}</button>`).join('')}</div>
   <div id="pane-measurement" role="tabpanel" aria-labelledby="tab-measurement" ${selectionView==='measurement'?'':'hidden'}>${ctx.measurementPanel?ctx.measurementPanel(p.id):ctx.measurementResults?ctx.measurementResults(p.id):''}</div>
   <form id="selectionRecordForm" data-id="${p.id}" class="${selectionView==='measurement'?'is-measurement':''}"><div id="pane-interview" role="tabpanel" aria-labelledby="tab-interview" ${selectionView==='interview'?'':'hidden'}>${c?`<section class="case-record"><div class="panel-head"><h3>面试实录 · 模拟资料</h3>${state.interviewReceipts?.[p.id]?'<span class="badge">已接收</span>':inv?btn('receive-interview-record','接收面试记录','secondary small',`data-id="${p.id}"`,'download'):'<span class="badge amber">待发送邀约</span>'}</div><p>${esc(c.note)}</p><span class="case-interviewer">${state.interviewReceipts?.[p.id]?esc(inv?.time.replace('T',' '))+' · '+esc(inv?.interviewer):'案例记录人：'+esc(c.interviewer)} · ${labels[c.arrival]}</span></section>`:`<section class="case-record"><h3>面试资料</h3><p>本批次暂无该候选人的面试实录。</p></section>`}<section class="form-section"><h3>面试安排与到面</h3><div class="form-grid">${input('time','面试时间','datetime-local',r.time)}${input('interviewer','面试官','text',r.interviewer)}${select('mode','面试方式',['现场','视频'],r.mode)}${select('attendance','到面状态',['attended','absent','cancelled'],r.attendance)}</div></section><section class="form-section"><h3>面试评价</h3><div class="form-grid">${SCORE_DIMENSIONS.map(([k,label])=>select('score_'+k,label+'（1—5分）',['1','2','3','4','5'],String(r.scores?.[k]??''))).join('')}${select('first','初试结论',['pass','hold','fail','notHeld'],r.first)}${select('second','复试结论',['pass','hold','fail','notHeld'],r.second)}${select('decision','甄选建议',['hire','reserve','reject'],r.decision)}<label class="field full"><span>评价依据与处理意见</span><textarea name="evidence" maxlength="2500">${esc(r.evidence)}</textarea></label></div></section></div>
   <div id="pane-offer" role="tabpanel" aria-labelledby="tab-offer" ${selectionView==='offer'?'':'hidden'}><section class="case-record"><div class="panel-head"><h3>录用业务记录</h3><span class="badge gray">${labels[r.offerStatus]||'未发出'}</span></div><p>${c?.response==='accepted'?'模拟候选人回复：接受Offer；可到岗日期 '+c.arriveBy+'。':c?.response==='declined'?'模拟候选人回复：拒绝Offer，已接受另一酒店岗位。':'本批次暂无Offer回复或到岗资料。'}</p><div class="row gap">${btn('receive-offer-reply','读取Offer回复','secondary small',`data-id="${p.id}"`)}${btn('receive-onboarding','读取到岗记录','secondary small',`data-id="${p.id}"`)}</div></section><section class="form-section"><h3>Offer与入职登记</h3><div class="form-grid">${input('salary','Offer月薪（元）','number',r.salary)}${select('offerStatus','Offer及到岗状态',['notSent','sent','accepted','declined','onboarded'],r.offerStatus)}${input('replyDate','候选人回复日期','date',r.replyDate)}${input('onboardDate','实际到岗日期','date',r.onboardDate)}${select('probation','试用期状态',['notDue','regular','left'],r.probation)}${input('regularDate','转正日期','date',r.regularDate)}</div></section></div><div class="form-footer"><span class="record-save-state">${r.savedAt?'上次保存 '+new Date(r.savedAt).toLocaleString('zh-CN'):'尚未保存'}</span>${btn('save-selection-record','保存记录','secondary','','check')}</div></form></section>`;
 }
 function readSelection(){const form=$('#selectionRecordForm');if(!form)return null;const f=Object.fromEntries(new FormData(form)),scores=Object.fromEntries(SCORE_DIMENSIONS.map(([k])=>[k,f['score_'+k]===''?'':Number(f['score_'+k])]));for(const[k]of SCORE_DIMENSIONS)delete f['score_'+k];return {id:form.dataset.id,record:{...f,scores}};}
 function funnel(){
  const rates=s().reportAnswers.rates,count=funnelProgress(rates),geometry=funnelGeometry(rates),colors=['#9b8156','#9e885f','#7c966e','#658477','#527b68','#3e6858','#2c5047'];
  const parts=REPORT_METRICS.map((m,i)=>{
   const y=8+i*78,shown=i<count;
   return '<g data-funnel-stage="'+m.key+'" class="funnel-stage '+(shown?'revealed':'')+'" aria-hidden="'+!shown+'"><text class="funnel-label" x="20" y="'+(y+22)+'" font-size="18">'+m.label+'</text><text class="funnel-answer" x="440" y="'+(y+22)+'" text-anchor="end" font-size="19">'+esc(rates[m.key]??'')+'%</text><rect class="funnel-bar" x="'+(230-geometry[i].width/2)+'" y="'+(y+38)+'" width="'+geometry[i].width+'" height="24" rx="4" fill="'+colors[i]+'"/></g>';
  }).join('');
  return '<svg class="report-funnel" viewBox="0 0 460 560" role="img" aria-label="招聘指标，条形长度随填写的百分比变化"><title>招聘指标 · 填写结果</title>'+parts+'</svg>';
 }
 function updateFunnel(){
  const svg=$('.report-funnel');if(!svg)return;
  const rates=s().reportAnswers.rates,count=funnelProgress(rates),geometry=funnelGeometry(rates);
  svg.querySelectorAll('[data-funnel-stage]').forEach((g,i)=>{const m=REPORT_METRICS[i],shown=i<count;g.classList.toggle('revealed',shown);g.setAttribute('aria-hidden',String(!shown));g.querySelector('.funnel-answer').textContent=String(rates[m.key]??'')+'%';const bar=g.querySelector('.funnel-bar');bar.setAttribute('width',String(geometry[i].width));bar.setAttribute('x',String(230-geometry[i].width/2));});
 }
 function currentRegister(){
  const state=s(),n=pipelineCounts(state),ps=selectionCandidates(state);
  return '<section class="panel current-register"><div class="panel-head"><h2>当前招聘批次</h2><span class="badge">本轮操作实时数据</span></div><div class="business-stats">'+[['筛选通过',n.passed],['已发送邀约',n.invited],['测评完成',n.measured],['实际到面',n.interviewed],['已保存评价',n.evaluated],['发出Offer',n.offered],['实际到岗',n.onboarded]].map(([l,n])=>'<div><span>'+l+'</span><strong>'+n+'</strong></div>').join('')+'</div></section>'+(ps.length?candidateRegister(state,ps,null,esc,'report-to-selection'):'');
 }
 function reportsPage(){
  const state=s(),a=state.reportAnswers,r=state.moduleAssessments.reports,current=assessmentIsCurrent(state,'reports');
  return heading('数据报表',btn('print','打印报表','secondary','','file')+scoreButton('reports'))+currentRegister()+
   `<div class="batch-header"><div><h2>${REPORT_BATCH.post} · 招聘批次报表</h2><p>${REPORT_BATCH.period}</p></div><span class="badge gray">${REPORT_BATCH.id}</span></div><section class="panel report-source"><div class="panel-head"><h2>批次业务数据</h2><span class="badge gray">固定模拟批次</span></div><div class="batch-numbers">${BATCH_FIELDS.map(([k,label])=>`<div><span>${label}</span><b>${REPORT_BATCH[k]}</b></div>`).join('')}</div></section><div class="report-workspace"><section class="panel"><div class="panel-head"><h2>招聘漏斗</h2></div>${funnel()}</section><section class="panel report-calculations"><div class="panel-head"><h2>招聘指标</h2><span class="badge ${r&&!current?'amber':'gray'}">${r?(current?'已提交':'已修改，未重新提交'):'未提交'}</span></div><form id="reportMetricsForm"><div class="table-wrap"><table class="metric-entry-table"><thead><tr><th>指标名称</th><th>定义 / 计算公式</th><th>填写结果</th></tr></thead><tbody>${REPORT_METRICS.map(m=>`<tr><td>${m.label}</td><td>${m.formula}</td><td><label class="metric-answer"><input type="number" name="rate_${m.key}" min="0" ${m.denominator?'max="100" step="any"':'step="1"'} value="${esc(a.rates[m.key])}" aria-label="${m.label}"><span>${m.unit}</span></label></td></tr>`).join('')}</tbody></table></div><section class="form-section report-analysis"><h3>报表分析</h3><div class="form-grid"><label class="field full"><span>本批次相对流失比例最高的环节</span><select name="weakest"><option value=""></option>${REPORT_METRICS.filter(m=>m.denominator).map(m=>`<option value="${m.key}" ${a.weakest===m.key?'selected':''}>${m.label.replace('率','环节')}</option>`).join('')}</select></label><label class="field full"><span>改进措施与跟踪方式</span><textarea name="action" maxlength="2500">${esc(a.action)}</textarea></label></div></section><div class="form-footer"><span class="record-save-state">百分比可保留一位小数。</span></div></form></section></div><section class="panel"><div class="panel-head"><h2>渠道批次明细</h2><span class="badge gray">${REPORT_BATCH.id}</span></div><div class="table-wrap"><table><thead><tr><th>渠道</th>${[['acquired','获取'],['screened','初筛'],['invited','邀约'],['attended','到面'],['firstPassed','初试'],['secondPassed','复试'],['offersSent','发出Offer'],['offersAccepted','接受Offer'],['onboarded','入职'],['regular','转正']].map(([,l])=>`<th>${l}</th>`).join('')}</tr></thead><tbody>${REPORT_BATCH.channels.map(c=>`<tr><td>${c.name}</td>${BATCH_FIELDS.map(([k])=>`<td>${c[k]}</td>`).join('')}</tr>`).join('')}<tr class="total-row"><td>合计</td>${BATCH_FIELDS.map(([k])=>`<td>${REPORT_BATCH[k]}</td>`).join('')}</tr></tbody></table></div></section>${assessment('reports')}`;
 }
 function markDirty(module){const el=$('#moduleScore .panel-head .badge');if(el){el.className='badge amber';el.textContent='内容已更新，需重新提交';}}
 function onInput(e){
  if(e.target.closest('#selectionRecordForm')){const x=readSelection();s().selectionDrafts[x.id]=x.record;markDirty('selection');return true;}
  if(e.target.closest('#reportMetricsForm')){const f=Object.fromEntries(new FormData($('#reportMetricsForm'))),rates=Object.fromEntries(REPORT_METRICS.map(m=>[m.key,f['rate_'+m.key]]));s().reportAnswers={rates,weakest:f.weakest,action:f.action};updateFunnel();markDirty('reports');const badge=$('.report-calculations .panel-head .badge');if(badge){badge.textContent='已修改，未重新提交';badge.className='badge amber';}return true;}
  return false;
 }
 function onAction(a,el){
  if(a==='to-candidates'){ctx.go('candidates');return true;}
  if(a==='report-to-selection'){openSelection(el.dataset.id);return true;}
  if(a==='selection-person'){selected=el.dataset.id;selectionView='measurement';render();return true;}
  if(a==='selection-tab'){selectionView=el.dataset.view;render();return true;}
  if(a==='selection-to-measurements'){selectionView='measurement';render();return true;}
  if(a==='selection-to-screening'){ctx.openScreening(el.dataset.id);return true;}
  if(['receive-interview-record','receive-offer-reply','receive-onboarding'].includes(a)){const x=readSelection();if(change(state=>{if(x)state.selectionDrafts[x.id]=x.record;({'receive-interview-record':receiveInterviewRecord,'receive-offer-reply':receiveOfferReply,'receive-onboarding':receiveOnboarding}[a])(state,el.dataset.id);})){render();toast(a==='receive-interview-record'?'模拟面试记录已接收，安排与到面信息已带入。':'模拟业务数据已带入，请核对并保存记录。');}return true;}
  if(a==='save-selection-record'){const x=readSelection();if(change(state=>saveSelection(state,x.id,x.record))){render();toast('甄选与录用记录已保存。');}return true;}
  if(a==='module-submit'){
   const module=el.dataset.module;
   const form=$('#selectionRecordForm');
   const hasData=!!form&&Array.from(form.elements).some(x=>(x.type==='radio'||x.type==='checkbox')?x.checked:String(x.value||'').trim());
   const record=module==='selection'&&selectionView!=='measurement'&&hasData?readSelection():null;
   if(change(state=>{if(record)saveSelection(state,record.id,record.record);if(module==='channels'&&state.channelSelection.length)submitChannels(state);submitModule(state,module);})){render();$('#moduleScore')?.scrollIntoView({behavior:'smooth',block:'start'});}
   return true;
  }
  return false;
 }
 function openSelection(id,view='measurement'){selected=id;selectionView=view;ctx.go('selection');}
 return {assessment,scoreButton,selectionPage,reportsPage,onInput,onAction,markDirty,openSelection};
}
