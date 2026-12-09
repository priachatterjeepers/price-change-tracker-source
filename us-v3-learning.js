/* Paired evidence for V3: arithmetic factor walks and launch elasticity. */
(function(root){
'use strict';

const F=typeof module==='object'&&module.exports?require('./us-v2-factors.js'):root.USV2Factors;
const finite=Number.isFinite;
const sum=values=>values.length&&values.every(finite)?values.reduce((s,n)=>s+n,0):null;
const divide=(a,b)=>finite(a)&&finite(b)&&b>0?a/b:null;
const rel=(a,b)=>{const rate=divide(a,b);return finite(rate)?rate-1:null;};
const diff=(a,b)=>finite(a)&&finite(b)?a-b:null;
const day=86400000;
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
 new Date(x+'T00:00:00Z').toString()!=='Invalid Date'&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const groupKey=(group,profile,window)=>JSON.stringify([group,profile,window]);
const FACETS=[['category','Pricing category / Vertical'],['asp','Price band'],['condition','Listing condition'],['store','Store status']];
const FACTOR_VIEWS=Object.freeze(['gmv','gross_tr'].flatMap(metric=>FACETS.map(([facet,label])=>Object.freeze({
 id:metric+'-'+facet,facet,metric,label:(metric==='gmv'?'GMV · ':'Gross variable FVF TR · ')+label
}))));
const PROFILES=['SP only','C2C only'];

function selectWindow(value, fallback){
 if(typeof value==='string')return {window:value};
 return value&&typeof value==='object'?{...value,window:value.window||fallback}:{window:fallback};
}
function normalizeGrain(grain){
 return ['week','weekly','weeks'].includes(grain)?'weeks':'rows';
}
function indexRows(data,grain){
 const indexed=new Map();
 for(const row of data?.[normalizeGrain(grain)]||[]){
  if(!['TY','LY'].includes(row.side)||typeof row.period!=='string')continue;
  const key=groupKey(row.group,row.profile,row.window);
  if(!indexed.has(key))indexed.set(key,new Map());
  const byPeriod=indexed.get(key);
  if(!byPeriod.has(row.period))byPeriod.set(row.period,{period:row.period,duplicate:false});
  const record=byPeriod.get(row.period);
  if(record[row.side])record.duplicate=true;
  record[row.side]=row;
 }
 return indexed;
}
// The feed already aligns LY to the TY period axis. Never replace a missing
// joined record with zero or combine a partial stratum with a full total.
function paired(pair,fee=false){
 const {TY,LY,duplicate}=pair;
 if(duplicate||!TY||!LY||TY.comparison_ready?.sales!==true||LY.comparison_ready?.sales!==true)return false;
 const salesTY=TY.coverage?.sales??TY.days, salesLY=LY.coverage?.sales??LY.days;
 if(!finite(salesTY)||salesTY<=0||salesTY!==salesLY||!finite(TY.gmv)||!finite(LY.gmv))return false;
 if(TY.first_date!==LY.first_date||TY.last_date!==LY.last_date)return false;
 if(!fee)return true;
 return TY.comparison_ready?.revenue===true&&LY.comparison_ready?.revenue===true&&TY.fee_days_paired===true&&LY.fee_days_paired===true&&
  TY.coverage?.revenue===salesTY&&LY.coverage?.revenue===salesLY&&TY.gmv>0&&LY.gmv>0&&finite(TY.gross_fee)&&finite(LY.gross_fee);
}
function selectedPairs(indexed,group,profile,selector,fee){
 const map=indexed.get(groupKey(group,profile,selector.window))||new Map();
 const names=Array.isArray(selector.periods)&&selector.periods.length?new Set(selector.periods):null;
 const chosen=[...map.values()].filter(p=>{
  if(names&&!names.has(p.period)&&!names.has(p.period.slice(0,7)))return false;
  const first=p.TY?.first_date, last=p.TY?.last_date;
  return (!selector.start||(validDate(first)&&first>=selector.start))&&(!selector.end||(validDate(last)&&last<=selector.end));
 }).sort((a,b)=>a.period.localeCompare(b.period));
 return {chosen,usable:chosen.filter(p=>paired(p,fee))};
}
function sameDates(left,right){
 return Boolean(right)&&left.period===right.period&&['TY','LY'].every(side=>
  left[side].first_date===right[side].first_date&&left[side].last_date===right[side].last_date&&
  (left[side].coverage?.sales??left[side].days)===(right[side].coverage?.sales??right[side].days));
}
function alignTo(pairs, reference){
 const lookup=new Map(pairs.map(p=>[p.period,p]));
 const selected=reference.map(base=>lookup.get(base.period)).filter((p,i)=>p&&sameDates(p,reference[i]));
 return {pairs:selected,complete:selected.length===reference.length&&reference.length>0};
}
function aggregate(pairs,feePairs=pairs){
 const sales={ty:sum(pairs.map(p=>p.TY.gmv)),ly:sum(pairs.map(p=>p.LY.gmv))};
 const feeDays={tyGmv:sum(feePairs.map(p=>p.TY.gmv)),lyGmv:sum(feePairs.map(p=>p.LY.gmv)),
  tyFee:sum(feePairs.map(p=>p.TY.gross_fee)),lyFee:sum(feePairs.map(p=>p.LY.gross_fee))};
 const tyRate=divide(feeDays.tyFee,feeDays.tyGmv), lyRate=divide(feeDays.lyFee,feeDays.lyGmv);
 return {...sales,gmvTy:sales.ty,gmvLy:sales.ly,gmvYoY:rel(sales.ty,sales.ly),...feeDays,tyRate,lyRate,
  grossTrTy:tyRate,grossTrLy:lyRate,trChange:diff(tyRate,lyRate),
  days:sum(pairs.map(p=>p.TY.coverage?.sales??p.TY.days))||0,feeDays:sum(feePairs.map(p=>p.TY.coverage?.sales??p.TY.days))||0,
  through:pairs.at(-1)?.TY?.last_date??null,periods:pairs.map(p=>p.period)};
}
function groupRecords(payload,facet,profile,selector,indexed,reference,fee){
 const metadata=new Map((payload?.groups||[]).map(g=>[g.key,g]));
 const codes=[...new Set((payload?.rows||[]).concat(payload?.weeks||[]).filter(r=>
  r.window===selector.window&&r.profile===profile&&r.group!=='total').map(r=>r.group))];
 const buckets=new Map();
 for(const code of codes){
  const meta=metadata.get(code)??{}, inferredStore=String(code).split('|')[1];
  const group=facet==='store'?(meta.store||inferredStore||code):code;
  const label=facet==='store'?group:(meta.label||code);
  if(!buckets.has(group))buckets.set(group,{key:group,label,pairs:[],complete:true});
  const target=buckets.get(group), cells=selectedPairs(indexed,code,profile,selector,fee);
  const matched=alignTo(cells.usable,reference);
  target.complete=target.complete&&matched.complete;
  target.pairs.push(...matched.pairs);
 }
 return [...buckets.values()].map(({key,label,pairs,complete})=>{
  if(!complete)return {key,label};
  const agg=aggregate(pairs);
  return {key,label,ty:agg.ty,ly:agg.ly,tyGmv:agg.tyGmv,lyGmv:agg.lyGmv,tyFee:agg.tyFee,lyFee:agg.lyFee};
 });
}
function condensed(drivers, residual, maxFactors) {
 const limit=Number.isInteger(maxFactors)?Math.min(12,Math.max(1,maxFactors)):5;
 const ranked=drivers.slice().sort((a,b)=>Math.abs(b.value)-Math.abs(a.value)||a.label.localeCompare(b.label));
 const steps=ranked.slice(0,limit);
 if(ranked.length>limit)steps.push({id:'other',label:'Other paired groups',kind:'contribution',
  value:ranked.slice(limit).reduce((n,entry)=>n+entry.value,0)});
 if(finite(residual)&&Math.abs(residual)>1e-12)steps.push({id:'coverage',label:'Scope / unallocated',kind:'coverage',value:residual});
 return steps;
}
function chartFrom(start,end,steps,startLabel,endLabel){
 return [[startLabel,start],...steps.map(row=>[row.label,row.value]),[endLabel,end]];
}
function factorView(payload,{facet=payload?.facet||'category',metric='gmv',window='pre',periods,grain='month',profile='core',maxFactors=5}={}){
 const fee=metric==='gross_tr';
 if(!fee&&metric!=='gmv')throw new TypeError('Choose GMV or gross variable take rate.');
 const selector=selectWindow(typeof window==='string'?{window,periods}:window,'pre');
 const indexed=indexRows(payload,grain);
 const reference=selectedPairs(indexed,'total',profile,selector,fee);
 const totals=aggregate(reference.usable);
 const basis=payload?.source?.[fee?'fee_basis':'scope']??null;
 const period={window:selector.window,periods:totals.periods,through:totals.through,days:totals.days,profile};
 const groupRows=groupRecords(payload,facet,profile,selector,indexed,reference.usable,fee);
 const walkOptions={totals,basis,period};
 const walk=fee?F.takeRateWaterfall(groupRows,walkOptions):F.gmvWaterfall(groupRows,walkOptions);
 const totalMovement=fee?totals.trChange:totals.gmvYoY;
 const drivers=groupRows.filter(r=>fee?finite(r.tyFee)&&finite(r.lyFee):finite(r.ty)&&finite(r.ly)).flatMap(r=>{
  const value=fee?diff(divide(r.tyFee,totals.tyGmv),divide(r.lyFee,totals.lyGmv)):
   divide(r.ty-r.ly,totals.ly);
  return finite(value)?[{id:r.key,key:r.key,label:r.label,kind:'contribution',value}]:[];
 });
 const remainder=finite(totalMovement)?totalMovement-drivers.reduce((n,r)=>n+r.value,0):null;
 const steps=condensed(drivers,remainder,maxFactors);
 const chart=finite(totalMovement)?chartFrom(0,totalMovement,steps,'LY reference',fee?'TY − LY gross TR':'TY/LY GMV growth'):[];
 return {...walk,facet,metric,profile,period,basis,drivers,netChange:totalMovement,remainder,chart,steps,
  chartUnit:fee?'rate':'yoy',absoluteWalk:walk,totals,
  coveredPeriods:reference.usable.length,availablePeriods:reference.chosen.length};
}
function factorComparison(left,right,{maxFactors=5,startLabel='Earlier window',endLabel='Later window'}={}){
 const same=left&&right&&left.metric===right.metric&&left.facet===right.facet&&left.profile===right.profile&&left.basis===right.basis;
 const start=same?left.netChange:null, end=same?right.netChange:null;
 if(!finite(start)||!finite(end))return {status:'pending',start,end,delta:null,steps:[],chart:[],drivers:[],balanced:false};
 const old=new Map(left.drivers.map(r=>[r.key,r])), fresh=new Map(right.drivers.map(r=>[r.key,r]));
 const shared=[...old].filter(([key])=>fresh.has(key)).map(([key,r])=>({id:key,key,label:fresh.get(key).label,
  value:fresh.get(key).value-r.value,kind:'contribution'}));
 const delta=end-start, remainder=delta-shared.reduce((n,r)=>n+r.value,0), steps=condensed(shared,remainder,maxFactors);
 const reconciliationError=end-(start+steps.reduce((n,r)=>n+r.value,0));
 return {status:'ready',start,end,delta,drivers:shared,steps,remainder,reconciliationError,
  balanced:Math.abs(reconciliationError)<=1e-12,chart:chartFrom(start,end,steps,startLabel,endLabel),
  chartUnit:left.chartUnit,basis:left.basis,earlier:left.period,later:right.period,
  coverage:{bothWindows:shared.length,earlier:left.drivers.length,later:right.drivers.length}};
}

function cohortBlock(indexed,profile,selector,reference=null){
 const selected=selectedPairs(indexed,'total',profile,selector,false);
 const feeSelected=selectedPairs(indexed,'total',profile,selector,true);
 const aligned=reference?alignTo(selected.usable,reference):{pairs:selected.usable,complete:selected.usable.length>0};
 const feeAligned=alignTo(feeSelected.usable,aligned.pairs);
 const value=aggregate(aligned.pairs,feeAligned.pairs);
 return {...value,availablePeriods:selected.chosen.length,aligned:aligned.complete,feeComplete:feeAligned.complete,
  eligibleDays:reference?.reduce((n,p)=>n+(p.TY.coverage?.sales??p.TY.days),0)||value.days,matched:aligned.pairs};
}
function comparatorReview(review,profile){
 return review?.profiles?.[profile]??review?.[profile]??{};
}
function controlRead(indexed,preSelector,postSelector,pre,post,profile,review,confirmed){
 const cPre=cohortBlock(indexed,profile,preSelector,pre.matched);
 const cPost=cohortBlock(indexed,profile,postSelector,post.matched);
 const manual=comparatorReview(review,profile);
 const days=cPost.days;
 const coverage=divide(cPre.days+days,pre.days+post.days);
 const evidence={...manual,group:profile,
  periodsMatched:Boolean(confirmed&&cPre.aligned&&cPost.aligned&&pre.days&&post.days),
  scopeAligned:manual.scopeAligned===true,basisAligned:manual.basisAligned===true||manual.feeBasisAligned===true,
  fixedCohort:manual.fixedCohort===true,disjoint:manual.disjoint===true,
  controlExposureChecked:manual.comparatorUnexposed!==false&&
   (manual.controlExposureChecked===true||(manual.exposureReviewed===true&&manual.comparatorUnexposed===true)),
  preTrendChecked:manual.preTrendsPass!==false&&
   (manual.preTrendChecked===true||(manual.preTrendsReviewed===true&&manual.preTrendsPass===true)),
  spilloverChecked:manual.spilloversAcceptable!==false&&
   (manual.spilloverChecked===true||(manual.spilloversReviewed===true&&manual.spilloversAcceptable===true)),
  postDays:days,coverage};
 const effect=F.controlEffect({treated:{pre,post},control:{pre:cPre,post:cPost},evidence});
 const preGap=diff(pre.gmvYoY,cPre.gmvYoY);
 const feeBasis=(cPre.feeComplete&&cPost.feeComplete&&pre.feeComplete&&post.feeComplete);
 let controlFeeShock=null;
 if(feeBasis){
  const treatedNormalized=divide(divide(post.tyRate,post.lyRate),divide(pre.tyRate,pre.lyRate));
  const comparatorNormalized=divide(divide(cPost.tyRate,cPost.lyRate),divide(cPre.tyRate,cPre.lyRate));
  const normalized=divide(treatedNormalized,comparatorNormalized);
  if(finite(normalized))controlFeeShock=normalized-1;
 }
 return {profile,pre:cPre,post:cPost,preGap,controlFeeShock,coverage,...effect};
}
function monthRows(indexed,profile,selector){
 const keyed=indexed.get(groupKey('total',profile,selector.window))||new Map();
 return [...keyed.values()].filter(r=>r.TY&&!r.duplicate).sort((a,b)=>a.period.localeCompare(b.period));
}
function scenarioDivide(effect,shock,minimum){
 return finite(effect)&&finite(shock)&&Math.abs(shock)>=minimum?effect/shock:null;
}
function elasticityPanel(payload,{pre='pre',post='monitor',launch='',asOf='',review={},plannedShock=null,profile='core',
 grain='month',primary='',announcement='',minimumShock=.005}={}){
 const indexed=indexRows(payload,grain);
 const preSelector=selectWindow(pre,'pre');
 const postSelector=selectWindow(post,'monitor');
 const latest=monthRows(indexed,profile,postSelector).map(p=>p.TY.last_date).filter(validDate).sort().at(-1);
 const through=validDate(asOf)?asOf:latest??null;
 const confirmed=validDate(launch)&&validDate(through)&&through>=launch;
 const preCutoff=validDate(announcement)?announcement:validDate(launch)?launch:null;
 const preDates={...preSelector};
 if(preCutoff){
  const end=new Date(Date.parse(preCutoff+'T00:00:00Z')-day).toISOString().slice(0,10);
  if(!preDates.end||preDates.end>end)preDates.end=end;
 }
 if(validDate(through)&&(!preDates.end||preDates.end>through))preDates.end=through;
 const postDates={...postSelector};
 if(confirmed){
  if(!postDates.start||postDates.start<launch)postDates.start=launch;
  if(!postDates.end||postDates.end>through)postDates.end=through;
 }else{
  // A confirmed policy date is essential. The monitor window can contain
  // observed pre-launch data, so it is not used as the post period by default.
  postDates.start='9999-12-31';
 }
 const preValue=cohortBlock(indexed,profile,preDates), postValue=cohortBlock(indexed,profile,postDates);
 const cleanFee=preValue.feeComplete&&postValue.feeComplete;
 const realized=cleanFee?rel(postValue.tyRate,preValue.tyRate):null;
 const seasonality=cleanFee?rel(divide(postValue.tyRate,postValue.lyRate),divide(preValue.tyRate,preValue.lyRate)):null;
 const comparatorList=profile==='core'?PROFILES:[];
 const comparisons=comparatorList.map(p=>controlRead(indexed,preDates,postDates,preValue,postValue,p,review,confirmed));
 const selectedName=primary||review?.primary||'C2C only';
 const chosen=comparisons.find(c=>c.profile===selectedName);
 const rawRatio=divide(divide(postValue.ty,postValue.ly),divide(preValue.ty,preValue.ly));
 const rawEffect=finite(rawRatio)?rawRatio-1:null;
 const eligibility=F.elasticityReadiness({...review,minimumShock,controlReview:chosen?.review,
  launchConfirmed:confirmed,feePre:cleanFee?preValue.tyRate:null,feePost:cleanFee?postValue.tyRate:null,
  feeShockBasisAligned:cleanFee,adjustedEffect:chosen?.adjustedEffect,unadjustedEffect:rawEffect});
 const sensitivity=comparisons.flatMap(c=>[
  {profile:c.profile,basis:'Realized gross TR shock',shock:realized,effect:c.adjustedEffect,
   estimate:scenarioDivide(c.adjustedEffect,realized,minimumShock),eligible:c.review.ready&&cleanFee},
  {profile:c.profile,basis:'Comparator-adjusted gross TR shock',shock:c.controlFeeShock,effect:c.adjustedEffect,
   estimate:scenarioDivide(c.adjustedEffect,c.controlFeeShock,minimumShock),eligible:c.review.ready&&cleanFee},
  {profile:c.profile,basis:'Planned schedule shock · sensitivity',shock:plannedShock,effect:c.adjustedEffect,
   estimate:scenarioDivide(c.adjustedEffect,plannedShock,minimumShock),eligible:c.review.ready&&finite(plannedShock)}
 ]);
 // Monthly rows are descriptive first. Estimates use the same baseline and
 // still require each monthly comparator to pass the coverage thresholds.
 const monthlyIndex=normalizeGrain(grain)==='rows'?indexed:indexRows(payload,'month');
 const preMonthly=selectedPairs(monthlyIndex,'total',profile,preDates,false).usable.map(p=>{
  const selector={...preDates,periods:[p.period]};
  const value=cohortBlock(monthlyIndex,profile,selector);
  const profiles=comparatorList.map(name=>{
   const cohort=cohortBlock(monthlyIndex,name,selector,value.matched);
   return {profile:name,gmvYoY:cohort.aligned?cohort.gmvYoY:null,days:cohort.days};
  });
  return {period:p.period,through:value.through,days:value.days,gmvTy:value.ty,gmvLy:value.ly,gmvYoY:value.gmvYoY,
   grossTrTy:value.tyRate,grossTrLy:value.lyRate,profiles};
 });
 const postMonths=monthRows(monthlyIndex,profile,postDates).filter(p=>confirmed&&
  validDate(p.TY.first_date)&&p.TY.first_date>=postDates.start&&validDate(p.TY.last_date)&&p.TY.last_date<=postDates.end&&
  (!Array.isArray(postDates.periods)||!postDates.periods.length||postDates.periods.includes(p.period)||postDates.periods.includes(p.period.slice(0,7))));
 const monthly=postMonths.map(p=>{
  const selector={...postDates,periods:[p.period]};
  const value=cohortBlock(monthlyIndex,profile,selector);
  const monthlyPre=normalizeGrain(grain)==='rows'?preValue:cohortBlock(monthlyIndex,profile,preDates);
  const raw=rel(divide(value.ty,value.ly),divide(monthlyPre.ty,monthlyPre.ly));
  const feeReady=monthlyPre.feeComplete&&value.feeComplete;
  const shock=feeReady?rel(value.tyRate,monthlyPre.tyRate):null;
  const c=comparatorList.includes(selectedName)?controlRead(monthlyIndex,preDates,selector,monthlyPre,value,selectedName,review,true):null;
  return {period:p.period,through:value.through,days:value.days,gmvTy:value.ty,gmvLy:value.ly,gmvYoY:value.gmvYoY,
   grossTrTy:value.tyRate,grossTrLy:value.lyRate,rawEffect:raw,feeShock:shock,adjustedEffect:c?.adjustedEffect??null,
   estimate:scenarioDivide(c?.adjustedEffect,shock,minimumShock),comparator:c?.profile??null};
 });
 const notes=[
  'Observed fee exposure uses sum of gross variable FVF divided by sum of sales GMV over paired days.',
  'SP and C2C are separate descriptive cohorts. Eligibility requires same scope, reviewed exposure, pre-trends and spillovers.',
  'A cutoff that splits a month requires a separately aligned partial feed or complete post-launch weeks.'
 ];
 return {status:!confirmed?(preValue.days?'pre only':'pending evidence'):!postValue.days?'awaiting post coverage':eligibility.status,
  pre:preValue,post:postValue,through,launch:validDate(launch)?launch:null,profile,
  shock:{realized,seasonality,planned:finite(plannedShock)?plannedShock:null},rawEffect,
  control:{selected:chosen??null,profiles:comparisons},preMonthly,monthly,sensitivity,readiness:eligibility,notes};
}

function sizingRevenueBridge(scenario){
 const {annualBeforeResponse:gross,annualAfterResponse:afterResponse,annualAdsImpact:ads,annualNetIRev:net}=scenario||{};
 if(![gross,afterResponse,ads,net].every(finite)||Math.abs(afterResponse+ads-net)>.01)return [];
 return [
  {label:'Before seller response',order:'first-order effect',start:0,end:gross,value:gross},
  {label:'Seller response',start:gross,end:afterResponse,value:afterResponse-gross},
  {label:'After seller response',order:'second-order effect',start:0,end:afterResponse,value:afterResponse},
  {label:'Ads impact',start:afterResponse,end:net,value:ads},
  {label:'Net iRev',start:0,end:net,value:net}
 ];
}

function implementationDay(rows, date, launch){
 const basket=rows.filter(row=>row.date===date&&finite(row.gmv)&&row.gmv>0);
 const matched=basket.filter(row=>[row.actual,row.old,row.proposed].every(finite));
 const amount=lines=>lines.reduce((total,row)=>total+row.gmv,0);
 const base=amount(matched), eligible=amount(basket);
 const result={eligibleLines:basket.length, matchedLines:matched.length, eligibleGmv:eligible, matchedGmv:base,
  coverage:divide(base,eligible),actual:null,expected:null,old:null,proposed:null,gapBps:null,gapDollars:null};
 if(!base||!validDate(date)||!validDate(launch))return result;
 const charge=field=>matched.reduce((total,row)=>total+row[field],0);
 const expected=charge(date>=launch?'proposed':'old');
 const actual=charge('actual'),gapDollars=actual-expected;
 return {...result,actual:actual/base,expected:expected/base,old:charge('old')/base,proposed:charge('proposed')/base,
  gapBps:1e4*gapDollars/base,gapDollars};
}

function gmvMechanism(baseline,actual){
 const factors=record=>{
  const {listings,sold,gmv}=record||{};
  return [listings,sold,gmv].every(finite)&&listings>0&&sold>0&&gmv>=0?[listings,sold/listings,gmv/sold]:null;
 };
 const start=factors(baseline),end=factors(actual);
 if(!start||!end)return null;
 const orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
 const product=values=>values.reduce((a,b)=>a*b,1);
 const contributions=[0,0,0];
 for(const order of orders){
  const vector=start.slice();
  for(const index of order){
   const before=product(vector);
   vector[index]=end[index];
   contributions[index]+=(product(vector)-before)/orders.length;
  }
 }
 return {baseline:baseline.gmv,actual:actual.gmv,contributions};
}

const api={FACTOR_VIEWS,factorView,factorComparison,elasticityPanel,sizingRevenueBridge,implementationDay,gmvMechanism};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.USV3Learning=api;
})(typeof window==='object'?window:globalThis);
