import {REPORT_METRICS} from './assessment-core.mjs';

// 展开仅表示按顺序填写了有效数值，正确性由提交评分判定。
export function funnelProgress(rates={}){
 let count=0;
 for(const m of REPORT_METRICS){
  const raw=String(rates[m.key]??'').trim(),value=Number(raw);
  if(!raw||!Number.isFinite(value)||value<0||(m.denominator?value>100:!Number.isInteger(value)))break;
  count++;
 }
 return count;
}

// 每项独立使用学生填写的百分比绘制，不排序或累计相乘。
export function funnelGeometry(rates={},maxWidth=420){
 return REPORT_METRICS.map(m=>{
  const raw=String(rates[m.key]??'').trim(),n=Number(raw),value=raw&&Number.isFinite(n)&&n>=0&&n<=100?n:null;
  return {key:m.key,value,width:value===null?0:value/100*maxWidth};
 });
}
