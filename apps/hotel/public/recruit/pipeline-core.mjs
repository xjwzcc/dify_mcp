import {DATA} from './operations-data.mjs';
import {audit} from './operations-core.mjs';
import {ensureState,SELECTION_CASES,emptySelection,selectionCandidates} from './assessment-core.mjs';
import {MBTI_QUESTIONS,BELBIN_QUESTIONS,completeQuestionnaire} from './measurement-core.mjs';

// 固定的模拟候选人回执。逐人保存作答数据，重读不会覆盖手工作答或草稿。
const PROFILES={
 r01:{axes:[70,85,45,80],roles:[3,3,4,3,4,5,5,5,3]},
 r02:{axes:[60,70,40,65],roles:[3,4,3,3,3,5,4,4,3]},
 r03:{axes:[85,45,65,60],roles:[4,5,5,4,4,4,3,3,4]},
 r04:{axes:[40,80,60,75],roles:[3,2,3,3,5,4,5,5,4]},
 r05:{axes:[65,65,40,70],roles:[3,4,4,4,3,5,4,4,3]},
 r06:{axes:[75,40,65,40],roles:[4,5,3,4,3,3,3,2,3]},
 r07:{axes:[40,75,50,70],roles:[3,3,3,3,4,4,4,5,3]},
 r08:{axes:[70,40,60,45],roles:[5,4,4,4,3,4,3,3,3]},
 r09:{axes:[50,50,50,50],roles:[3,3,3,3,3,3,3,3,3]},
 r10:{axes:[65,60,70,55],roles:[3,4,3,5,3,3,4,3,4]}
};
export function measurementCandidates(s){return DATA.resumes.filter(p=>s.screening[p.id]?.decision==='A');}
export function receiveMeasurementReceipt(s,id){
 ensureState(s);if(!s.invitations[id]||s.screening[id]?.decision!=='A')throw Error('请先发送该候选人的面试邀约');
 const profile=PROFILES[id];if(!profile)throw Error('本批次没有该候选人的测评回执');
 let count=0;
 for(const type of ['mbti','belbin']){
  const task=s.measurements[id]?.[type];if(task?.status==='completed'||Object.keys(s.measurementDrafts[id+'_'+type]||{}).length)continue;
  let answers;
  if(type==='mbti'){
   const axisIDs=['EI','SN','TF','JP'];
   answers=Object.fromEntries(MBTI_QUESTIONS.map(q=>{const same=MBTI_QUESTIONS.filter(x=>x.axis===q.axis),i=same.findIndex(x=>x.id===q.id),target=profile.axes[axisIDs.indexOf(q.axis)]/25+1,base=Math.floor(target),high=Math.round((target-base)*same.length);const value=Math.min(5,base+(i<high?1:0));return [q.id,q.direction===1?value:6-value];}));
  }else answers=Object.fromEntries(BELBIN_QUESTIONS.map((q,i)=>[q.id,profile.roles[Math.floor(i/2)]]));
  completeQuestionnaire(s,id,type,answers);Object.assign(s.measurements[id][type],{source:'模拟候选人回执',receiptId:`RCPT-${id}-${type}`,receivedAt:new Date().toISOString()});count++;
 }
 if(!count)throw Error('已完成的答卷及未提交的手工作答已保留，无待接收回执');
 audit(s,'接收测评回执',`${id} / ${count}份模拟回执`);return count;
}
export function receiveInterviewRecord(s,id){
 ensureState(s);if(!selectionCandidates(s).some(p=>p.id===id))throw Error('候选人尚未进入甄选名单');
 if(!s.invitations[id])throw Error('请先发送该候选人的面试邀约');
 const c=SELECTION_CASES.find(x=>x.id===id);if(!c)throw Error('本批次暂无该候选人的面试记录');
 if(s.interviewReceipts?.[id])throw Error('面试记录已接收');
 const inv=s.invitations[id],old=s.selectionDrafts[id]||s.selectionRecords[id]||emptySelection();
 const r=structuredClone(old);
 for(const[k,v]of Object.entries({time:inv.time,interviewer:inv.interviewer,mode:inv.mode,attendance:c.arrival}))if(!r[k])r[k]=v;
 s.selectionDrafts[id]=r;s.interviewReceipts??={};s.interviewReceipts[id]={source:'模拟面试实录',receivedAt:new Date().toISOString(),invitationRevision:inv.revision,invitation:structuredClone(inv),case:structuredClone(c)};
 audit(s,'接收面试记录',id);
}
export function candidateStage(s,id){
 const r=s.selectionRecords?.[id],iv=s.invitations?.[id],tasks=s.measurements?.[id]||{};
 if(r?.offerStatus==='onboarded')return '已到岗';
 if(r?.offerStatus==='accepted')return '待入职';
 if(r?.offerStatus==='declined')return '已拒绝Offer';
 if(r?.offerStatus==='sent')return '待Offer回复';
 if(r?.decision==='reject')return '不录用';
 if(r?.decision==='hire')return '待发Offer';
 if(r?.decision==='reserve'||s.screening[id]?.decision==='B')return '备选';
 if((r?.attendance||s.interviewReceipts?.[id]?.case.arrival)==='absent')return '未到面';
 if(s.interviewReceipts?.[id]||r?.attendance==='attended')return '待面试评价';
 if(!iv)return '待发送邀约';
 if(Object.values(tasks).filter(t=>t.status==='completed').length<2)return '待测评回执';
 return '待面试记录';
}
export function receiveOfferReply(s,id){
 ensureState(s);const r=s.selectionDrafts[id]||s.selectionRecords[id],c=SELECTION_CASES.find(x=>x.id===id);
 if(!r||r.offerStatus!=='sent'||r.first!=='pass'||r.second!=='pass'||r.decision!=='hire')throw Error('请先完成面试评价并登记发出Offer');
 if(!c||!['accepted','declined'].includes(c.response))throw Error('本批次暂无该候选人的Offer回复');
 s.selectionDrafts[id]={...structuredClone(r),offerStatus:c.response,replyDate:r.time.slice(0,10)};
 audit(s,'读取模拟Offer回复',`${id} / ${c.response}`);
}
export function receiveOnboarding(s,id){
 ensureState(s);const r=s.selectionDrafts[id]||s.selectionRecords[id],c=SELECTION_CASES.find(x=>x.id===id);
 if(!r||r.offerStatus!=='accepted')throw Error('候选人接受Offer后才可登记到岗');
 if(!c?.arriveBy||c.response!=='accepted')throw Error('本批次暂无该候选人的到岗记录');
 if(!r.replyDate||c.arriveBy<r.replyDate)throw Error('模拟到岗日期早于Offer回复，请核对时间后手动登记');
 s.selectionDrafts[id]={...structuredClone(r),offerStatus:'onboarded',onboardDate:c.arriveBy};audit(s,'读取模拟到岗记录',id);
}
export function pipelineCounts(s){
 const ps=selectionCandidates(s),a=measurementCandidates(s),records=ps.map(p=>s.selectionRecords[p.id]).filter(Boolean);
 return {passed:a.length,invited:a.filter(p=>s.invitations?.[p.id]).length,measured:a.filter(p=>['mbti','belbin'].every(t=>s.measurements?.[p.id]?.[t]?.status==='completed')).length,interviewed:ps.filter(p=>(s.selectionRecords[p.id]?.attendance||s.interviewReceipts?.[p.id]?.case.arrival)==='attended').length,evaluated:records.filter(r=>r.first&&r.second&&r.decision).length,offered:records.filter(r=>['sent','accepted','declined','onboarded'].includes(r.offerStatus)).length,onboarded:records.filter(r=>r.offerStatus==='onboarded').length};
}
