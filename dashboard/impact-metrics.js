(function(root){
'use strict';
const T=typeof module!=='undefined'?require('./metrics.js'):root.Tracker,DAY=86400000;
const fees=Object.fromEntries(Object.entries(T.feeTypes).map(([k,v])=>[k,{label:v.label,fields:[v.gross]}]));
function validate(s){
 const dates=['pre_start','pre_end','post_start','post_end'].map(k=>T.date(s[k]));
 if(!(dates[0]<=dates[1]&&dates[1]<dates[2]&&dates[2]<=dates[3])||(dates[3]-dates[0])/DAY>3660)throw Error('Pre must finish before post starts; the total span must be ten years or less.');
 for(const group of ['control','impacted']){
  const rules=s[group];if(!rules||!Object.keys(rules).length||Object.entries(rules).some(([k,v])=>!(k in T.dimensions)||!Array.isArray(v)||!v.length||v.some(x=>typeof x!=='string')))throw Error('Select at least one rule with values for each group.');
 }
 if(!(s.fee in fees))throw Error('Select a valid fee measure.');
 return s;
}
function dates(start,end){const out=[];for(let d=T.date(start);d<=T.date(end);d+=DAY)out.push(T.iso(d));return out;}
const positive=x=>Number.isFinite(x)&&x>0;
function calculate(x){
 const valid=['ip','ipl','iq','iql','cp','cpl','cq','cql'].every(k=>positive(x[k]));
 const controlPre=positive(x.cp)&&positive(x.cpl)?x.cp/x.cpl:null,controlPost=positive(x.cq)&&positive(x.cql)?x.cq/x.cql:null;
 const adjustment=valid?controlPost/controlPre:null,baseline=valid?x.iql*x.ip/x.ipl:null,expected=valid?baseline*adjustment:null;
 const response=valid?x.iq/expected-1:null,gap=valid?x.iq-expected:null;
 const preRate=positive(x.ip)&&Number.isFinite(x.preFee)?x.preFee/x.ip:null,postRate=positive(x.iq)&&Number.isFinite(x.postFee)?x.postFee/x.iq:null;
 const feeChange=positive(preRate)&&positive(postRate)?postRate/preRate-1:null;
 return {controlPre,controlPost,adjustment,baseline,expected,response,gap,preRate,postRate,feeChange,elasticity:response!==null&&feeChange!==null&&Math.abs(feeChange)>1e-9?response/feeChange:null};
}
function analyze(sales,revenue,s,preaggregated=false){
 validate(s);
 const periods={pre:dates(s.pre_start,s.pre_end),post:dates(s.post_start,s.post_end)};
 periods.preLY=periods.pre.map(d=>T.iso(T.date(d)-364*DAY));periods.postLY=periods.post.map(d=>T.iso(T.date(d)-364*DAY));
 const relevant=new Set(Object.values(periods).flat()),groups={sales:{control:new Map(),impacted:new Map()},revenue:{control:new Map(),impacted:new Map()}};
 for(const [branch,rows] of [['sales',sales],['revenue',revenue]])for(const row of rows){
  if(!relevant.has(row.cal_dt))continue;
  const c=preaggregated?row.__cohort==='control':T.matches(row,s.control),i=preaggregated?row.__cohort==='comparison':T.matches(row,s.impacted);
  if((c&&i)||(preaggregated&&row.__cohort==='overlap'))throw Error('The control and impacted groups overlap. Change the rules so each record belongs to at most one group.');
  const g=c?'control':i?'impacted':null;if(!g)continue;
  const map=groups[branch][g];if(!map.has(row.cal_dt))map.set(row.cal_dt,[]);map.get(row.cal_dt).push(row);
 }
 function dayValue(branch,group,day){
  const rows=groups[branch][group].get(day);if(!rows?.length)return null;
  if(branch==='sales'){
   if(rows.some(r=>!Number.isFinite(r.gmv)||['missing_gmv_count','gmv_suppressed_transaction_count'].some(k=>k in r&&(r[k]===null||Number(r[k])!==0))))return null;
   return rows.reduce((n,r)=>n+r.gmv,0);
  }
  const fields=fees[s.fee].fields;
  if(rows.some(r=>r.null_converted_amount_rows==null||Number(r.null_converted_amount_rows)!==0||fields.some(k=>!(k in r)||(r[k]!=null&&!Number.isFinite(r[k])))))return null;
  return rows.reduce((n,r)=>n+fields.reduce((v,k)=>v+(r[k]??0),0),0);
 }
 const coverage=[];
 function sum(branch,group,period){const values=periods[period].map(d=>dayValue(branch,group,d)),count=values.filter(v=>v!==null).length;coverage.push({branch,group,period,days:values.length,available:count});return count===values.length?values.reduce((a,b)=>a+b,0):null;}
 const x={ip:sum('sales','impacted','pre'),ipl:sum('sales','impacted','preLY'),iq:sum('sales','impacted','post'),iql:sum('sales','impacted','postLY'),cp:sum('sales','control','pre'),cpl:sum('sales','control','preLY'),cq:sum('sales','control','post'),cql:sum('sales','control','postLY'),preFee:sum('revenue','impacted','pre'),postFee:sum('revenue','impacted','post')};
 const result=calculate(x),factor=result.adjustment!==null?x.ip/x.ipl*result.adjustment:null;
 const daily=periods.post.map(day=>{const actual=dayValue('sales','impacted',day),ly=dayValue('sales','impacted',T.iso(T.date(day)-364*DAY));return {date:day,actual,expected:ly!==null&&factor!==null?ly*factor:null};});
 return {...result,inputs:x,coverage,periods,daily};
}
const api={fees,validate,calculate,analyze};if(typeof module!=='undefined')module.exports=api;root.ImpactMetrics=api;
})(typeof globalThis!=='undefined'?globalThis:this);
