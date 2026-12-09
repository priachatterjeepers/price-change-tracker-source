/* Reconciliations use the same population, dates and fee basis as their headline. */
(function(root) {
'use strict';

const DAY = 86400000;
const finite = Number.isFinite;
const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
const ratio = (a,b) => finite(a)&&finite(b)&&b>0?a/b:null;
const labelOf = (row,index) => String(row.label ?? row.key ?? (index+1));
const date = value => Date.parse(value+'T00:00:00Z');
const iso = value => new Date(value).toISOString().slice(0,10);
const validDate = value => typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&finite(date(value))&&iso(date(value))===value;
const addDays = (value,n) => iso(date(value)+n*DAY);
const countDays = (first,last) => first&&last&&first<=last?Math.round((date(last)-date(first))/DAY)+1:0;
const firstOfMonth = value => value.slice(0,7)+'-01';

function shiftMonth(value,n) {
 const d=new Date(date(value));
 const y=d.getUTCFullYear(), m=d.getUTCMonth()+n;
 const lastDay=new Date(Date.UTC(y,m+1,0)).getUTCDate();
 return iso(Date.UTC(y,m,Math.min(d.getUTCDate(),lastDay)));
}

function validateRows(rows) {
 if(!Array.isArray(rows))throw new TypeError('Pass a list of disjoint strata.');
 const keys=new Set();
 return rows.map((row,i)=>{
  if(!row||typeof row!=='object')throw new TypeError('Each stratum must be a row.');
  const label=labelOf(row,i), key=String(row.key??label);
  if(keys.has(key))throw new TypeError('Strata must have unique keys.');
  keys.add(key);
  return {...row,key,label};
 });
}

function buildWalk(start,end,basis,period,unit,contributions,coverage,extra={}) {
 const names=unit==='usd'?['LY GMV','TY GMV']:['LY observed TR','TY observed TR'];
 if(!finite(start)||!finite(end)){
  return {start:null,end:null,delta:null,steps:[],chart:[],coverage,basis,period,unit,
   balanced:false,reconciliationError:null,status:'pending',...extra};
 }
 const steps=[{id:'base',label:names[0],kind:'total',value:start}];
 let running=start;
 for(const step of contributions){
  if(!finite(step.value))throw new TypeError('Walk contributions must be finite.');
  const entry={kind:'contribution',...step,start:running,end:running+step.value};
  running=entry.end;
  steps.push(entry);
 }
 steps.push({id:'observed',label:names[1],kind:'total',value:end});
 const reconciliationError=end-running;
 const tolerance=unit==='usd'?0.01:1e-12;
 return {start,end,delta:end-start,steps,chart:steps.map(s=>[s.label,s.value]),coverage,basis,period,unit,
  balanced:Math.abs(reconciliationError)<=tolerance,reconciliationError,status:'ready',...extra};
}

function gmvWaterfall(input,{totals=null,basis=null,period=null}={}) {
 const rows=validateRows(input);
 const common=rows.filter(r=>finite(r.ty)&&finite(r.ly));
 const pairedLy=total(common,'ly'), pairedTy=total(common,'ty');
 const allPaired=common.length===rows.length&&rows.length>0;
 const start=finite(totals?.ly)?totals.ly:allPaired?pairedLy:null;
 const end=finite(totals?.ty)?totals.ty:allPaired?pairedTy:null;
 const changes=common.map(r=>{
  const value=r.ty-r.ly, share=ratio(value,start);
  return {id:r.key,label:r.label,value,pp:finite(share)?share*100:null};
 });
 const residual=finite(start)&&finite(end)?(end-start)-(pairedTy-pairedLy):null;
 if(finite(residual)&&(!allPaired||Math.abs(residual)>.005)){
  const share=ratio(residual,start);
  changes.push({id:'coverage',label:'Scope / unallocated',kind:'coverage',value:residual,pp:finite(share)?share*100:null});
 }
 const movement=finite(start)&&finite(end)?ratio(end-start,start):null;
 return buildWalk(start,end,basis,period,'usd',changes,{
  sourceRows:rows.length,pairedRows:common.length,unpairedRows:rows.length-common.length,
  pairedLy,pairedTy,lyShare:ratio(pairedLy,start),tyShare:ratio(pairedTy,end)
 },{yoy:movement,unallocated:residual});
}

const observedSide = (r,s) => finite(r[s+'Fee'])&&finite(r[s+'Gmv'])&&r[s+'Gmv']>0;
const sameDenominator = (record,side) => {
 const actual=record[side+'Gmv'], replay=record['replay'+(side==='ty'?'Ty':'Ly')+'Gmv'];
 return replay==null||(finite(replay)&&Math.abs(replay-actual)<=.01);
};
const hasTyReplay = r => finite(r.tyGmv)&&r.tyGmv>0&&finite(r.oldFeeTy)&&finite(r.proposedFeeTy)&&sameDenominator(r,'ty');

function summarizeReplay(rows,totals=null) {
 const paired=rows.filter(hasTyReplay);
 const gmv=total(paired,'tyGmv');
 const oldFee=total(paired,'oldFeeTy'), proposedFee=total(paired,'proposedFeeTy');
 const pairedObs=paired.filter(r=>observedSide(r,'ty'));
 const obsGmv=total(pairedObs,'tyGmv');
 const oldRate=ratio(oldFee,gmv), proposedRate=ratio(proposedFee,gmv);
 const observedRate=ratio(total(pairedObs,'tyFee'),obsGmv);
 const comparableProposedRate=ratio(total(pairedObs,'proposedFeeTy'),obsGmv);
 const basisGmv=finite(totals?.tyGmv)?totals.tyGmv:
  rows.length&&rows.every(r=>finite(r.tyGmv)&&r.tyGmv>=0)?total(rows,'tyGmv'):null;
 return {oldRate,proposedRate,delta:finite(oldRate)&&finite(proposedRate)?proposedRate-oldRate:null,
  oldFee:paired.length?oldFee:null,proposedFee:paired.length?proposedFee:null,gmv:paired.length?gmv:null,
  observedRate,comparableProposedRate,
  implementationGap:finite(observedRate)&&finite(comparableProposedRate)?observedRate-comparableProposedRate:null,
  comparableObservedGmv:obsGmv,pairedRows:paired.length,observedRows:pairedObs.length,coverage:ratio(gmv,basisGmv)};
}

function sameBasketReplay(input,{totals=null}={}) {
 return summarizeReplay(validateRows(input),totals);
}

function takeRateWaterfall(input,{totals=null,basis=null,period=null}={}) {
 const rows=validateRows(input);
 const common=rows.filter(r=>observedSide(r,'ly')&&observedSide(r,'ty'));
 const lyGmv=total(common,'lyGmv'), tyGmv=total(common,'tyGmv');
 const lyFee=total(common,'lyFee'), tyFee=total(common,'tyFee');
 const commonLyRate=ratio(lyFee,lyGmv), commonTyRate=ratio(tyFee,tyGmv);
 const complete=common.length===rows.length&&rows.length>0;
 const start=observedSide(totals||{},'ly')?ratio(totals.lyFee,totals.lyGmv):complete?commonLyRate:null;
 const end=observedSide(totals||{},'ty')?ratio(totals.tyFee,totals.tyGmv):complete?commonTyRate:null;
 const replay=summarizeReplay(rows,totals);
 const replayCommon=common.filter(r=>hasTyReplay(r)&&finite(r.oldFeeLy)&&sameDenominator(r,'ly'));
 const replayComplete=common.length>0&&replayCommon.length===common.length;
 const coverage={
  sourceRows:rows.length,pairedRows:common.length,replayPairedRows:replayCommon.length,unpairedRows:rows.length-common.length,
  pairedLyGmv:lyGmv,pairedTyGmv:tyGmv,
  lyShare:ratio(lyGmv,totals?.lyGmv??(complete?lyGmv:null)),
  tyShare:ratio(tyGmv,totals?.tyGmv??(complete?tyGmv:null))
 };
 const steps=[], strata=[];
 const push=(id,label,value,kind='contribution')=>steps.push({id,label,value,kind,bps:value*10000});
 if(finite(start)&&finite(end)){
  if(!common.length)push('coverage','Unallocated change',end-start,'coverage');
  else {
   if(Math.abs(commonLyRate-start)>1e-12)push('coverage-ly','Scope / coverage at baseline',commonLyRate-start,'coverage');
   let mix=0, within=0, policy=0;
   for(const r of common){
    const wLy=r.lyGmv/lyGmv, wTy=r.tyGmv/tyGmv;
    const baseLy=(replayComplete?r.oldFeeLy:r.lyFee)/r.lyGmv;
    const baseTy=(replayComplete?r.oldFeeTy:r.tyFee)/r.tyGmv;
    const mixContribution=(wTy-wLy)*baseLy,withinContribution=wTy*(baseTy-baseLy);
    mix+=mixContribution;
    within+=withinContribution;
    strata.push({id:'stratum:'+r.key,label:r.label,value:mixContribution+withinContribution,
     mix:mixContribution,within:withinContribution});
    if(replayComplete)policy+=(r.proposedFeeTy-r.oldFeeTy)/tyGmv;
   }
   if(replayComplete){
    const oldLy=total(common,'oldFeeLy')/lyGmv;
    const proposedTy=total(common,'proposedFeeTy')/tyGmv;
    push('baseline-replay','LY observed to old replay',oldLy-commonLyRate);
    push('between-mix','Mix between strata',mix);
    push('within-mix','Mix within strata on old schedule',within);
    push('policy','Rate schedule on TY basket',policy);
    push('realization','Observed vs proposed replay',commonTyRate-proposedTy,'residual');
   }else{
    push('between-mix','Mix at LY observed rates',mix);
    push('within-observed','Within-stratum observed rate',within);
   }
   if(Math.abs(end-commonTyRate)>1e-12)push('coverage-ty','Scope / coverage at endpoint',end-commonTyRate,'coverage');
  }
 }
 return buildWalk(start,end,basis,period,'rate',steps,coverage,{
  decomposition:replayComplete?'paired-replay':common.length?'observed-only':'unallocated',
  deltaBps:finite(start)&&finite(end)?(end-start)*10000:null,replay,strata
 });
}

function periodWindows({start,asOf,announcement,launch,monthStyle='calendar',comparison='calendar',q1Year=2030}={}) {
 if(!validDate(asOf))return [];
 if(!['calendar','anniversary','30-day'].includes(monthStyle)||!['calendar','retail'].includes(comparison))
  throw new TypeError('Select a supported month and comparison basis.');
 const periods=[];
 const prior = value => comparison==='retail'?addDays(value,-364):shiftMonth(value,-12);
 const make=(id,label,a,b,{planning=false,openEnded=false}={})=>{
  const expectedDays=countDays(a,b);
  const observedThrough=expectedDays&&asOf>=a?(asOf<b?asOf:b):null;
  const days=countDays(a,observedThrough);
  const lyStart=days?prior(a):null, lyEnd=days?prior(observedThrough):null;
  const pairedDays=countDays(lyStart,lyEnd);
  periods.push({id,label,start:a??null,end:b??null,observedThrough,lyStart,lyEnd,
   fullLyStart:expectedDays?prior(a):null,fullLyEnd:expectedDays?prior(b):null,
   days,expectedDays:openEnded?null:expectedDays,pairedDays,complete:Boolean(!openEnded&&days&&days===expectedDays),
   comparable:Boolean(days&&days===pairedDays),planned:planning||Boolean(expectedDays&&!days),openEnded,
   comparison,monthStyle:/^m[123]$/.test(id)?monthStyle:null});
 };
 const a=validDate(announcement)?announcement:null, l=validDate(launch)?launch:null;
 const ordered=a&&l&&a<l;
 const baselineEnd=a&&(!l||ordered)?addDays(a,-1):l?addDays(l,-1):asOf;
 const opening=validDate(start)?start:null;
 make('pre',a?'Pre-announcement baseline':'Pre-launch baseline',opening,opening&&opening<=baselineEnd?baselineEnd:null,{planning:!a&&!l,openEnded:!a&&!l});
 const openAnnouncement=Boolean(a&&!l&&a<=asOf);
 make('announcement','Announcement to launch',ordered||openAnnouncement?a:null,
  ordered?addDays(l,-1):openAnnouncement?asOf:null,{planning:!ordered&&!openAnnouncement,openEnded:openAnnouncement});
 const weekStart=addDays(asOf,-new Date(date(asOf)).getUTCDay());
 make('wtd','Week to date',weekStart,addDays(weekStart,6));
 const current=firstOfMonth(asOf);
 make('mtd','Month to date',current,addDays(shiftMonth(current,1),-1));
 const year=Number.isInteger(q1Year)&&q1Year>=2000&&q1Year<=2099?q1Year:2030;
 make('q1','Q1',year+'-01-01',year+'-03-31');
 for(let i=0;i<3;i++){
  const from=l?monthStyle==='calendar'?(i?shiftMonth(firstOfMonth(l),i):l):
   monthStyle==='anniversary'?shiftMonth(l,i):addDays(l,i*30):null;
  const next=l?monthStyle==='calendar'?shiftMonth(firstOfMonth(l),i+1):
   monthStyle==='anniversary'?shiftMonth(l,i+1):addDays(l,(i+1)*30):null;
  make('m'+(i+1),'M'+(i+1),from,next?addDays(next,-1):null,{planning:!l});
 }
 return periods;
}

function controlReadiness(evidence={}) {
 evidence=evidence??{};
 const minDays=evidence.minPostDays??28, minCoverage=evidence.minCoverage??.95;
 const checks=[
  ['periods','Paired dates',evidence.periodsMatched],
  ['basis','Same pricing and metric basis',evidence.basisAligned??evidence.feeBasisAligned],
  ['scope','Scope aligned',evidence.scopeAligned],
  ['cohorts','Fixed, disjoint cohorts',evidence.fixedCohort&&evidence.disjoint],
  ['exposure','Comparator exposure reviewed',evidence.controlExposureChecked],
  ['trend','Pre-trends reviewed',evidence.preTrendChecked],
  ['spillover','Spillover reviewed',evidence.spilloverChecked],
  ['days','Enough post-launch days',finite(evidence.postDays)&&evidence.postDays>=minDays],
  ['coverage','Adequate matched coverage',finite(evidence.coverage)&&evidence.coverage>=minCoverage]
 ].map(([id,label,ok])=>({id,label,ok:Boolean(ok)}));
 const ready=checks.every(c=>c.ok);
 return {group:evidence.group??null,checks,ready,status:ready?'eligible':'descriptive only',missing:checks.filter(c=>!c.ok).map(c=>c.label)};
}

function cells(row={}) {
 row=row??{};
 return {a:row.preTy??row.pre?.ty,b:row.preLy??row.pre?.ly,
  c:row.postTy??row.post?.ty,d:row.postLy??row.post?.ly};
}

function controlEffect({treated,control,evidence}={}) {
 const review=controlReadiness(evidence);
 const t=cells(treated), c=cells(control);
 const treatmentPre=ratio(t.a,t.b), controlPre=ratio(c.a,c.b), controlPost=ratio(c.c,c.d);
 const comparatorShift=ratio(controlPost,controlPre);
 const expectedWithoutComparator=finite(treatmentPre)&&finite(t.d)?t.d*treatmentPre:null;
 const expectedWithComparator=finite(expectedWithoutComparator)&&finite(comparatorShift)?expectedWithoutComparator*comparatorShift:null;
 const unadjusted=ratio(t.c,expectedWithoutComparator), provisional=ratio(t.c,expectedWithComparator);
 return {review,expectedWithoutComparator,expectedWithComparator,comparatorShift,
  unadjustedEffect:finite(unadjusted)?unadjusted-1:null,
  descriptiveComparatorEffect:finite(provisional)?provisional-1:null,
  adjustedEffect:review.ready&&finite(provisional)?provisional-1:null,
  adjustedDelta:review.ready&&finite(provisional)?t.c-expectedWithComparator:null};
}

function elasticityReadiness(evidence={}) {
 evidence=evidence??{};
 const review=evidence.controlReview??controlReadiness(evidence);
 const change=ratio(evidence.feePost,evidence.feePre);
 const shock=finite(change)?change-1:null;
 const minimumShock=evidence.minimumShock??.005;
 const nontrivial=finite(shock)&&Math.abs(shock)>=minimumShock;
 const effect=evidence.adjustedEffect;
 const checks=[
  {id:'launch',label:'Confirmed launch and post outcomes',ok:Boolean(evidence.launchConfirmed&&finite(effect))},
  {id:'fee',label:'A meaningful realized fee shock on the same basis',ok:Boolean(nontrivial&&evidence.feeShockBasisAligned)},
  {id:'control',label:'Comparator passed review',ok:Boolean(review.ready)},
  {id:'scope',label:'Transport scope and category mix reviewed',ok:Boolean(evidence.transportScopeReviewed)},
  {id:'uncertainty',label:'Uncertainty or sensitivity assessed',ok:Boolean(evidence.uncertaintyReviewed)}
 ];
 const canEstimate=checks.slice(0,3).every(c=>c.ok);
 const canReuse=checks.every(c=>c.ok);
 const interval=canEstimate&&Array.isArray(evidence.interval)&&evidence.interval.length===2&&evidence.interval.every(finite)&&evidence.interval[0]<=evidence.interval[1]?evidence.interval:null;
 return {shock,checks,canEstimate,canReuse,interval,
  estimate:canEstimate?effect/shock:null,
  descriptiveEstimate:nontrivial&&evidence.feeShockBasisAligned&&finite(evidence.unadjustedEffect)?evidence.unadjustedEffect/shock:null,
  status:canReuse?'ready for reuse':canEstimate?'estimate only':'pending evidence',
  missing:checks.filter(c=>!c.ok).map(c=>c.label)};
}

const api={gmvWaterfall,takeRateWaterfall,sameBasketReplay,periodWindows,controlReadiness,controlEffect,elasticityReadiness};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.USV2Factors=api;
})(typeof window==='object'?window:globalThis);
