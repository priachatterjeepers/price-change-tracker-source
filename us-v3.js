(function createV3(root) {
'use strict';

const paths=['v3-welcome','v3-map','v3-plan','v3-categories','v3-choose','v3-monitor','v3-control','v3-factors','v3-lab'];
const postRoutes={listing:'v3-listing',price:'v3-pass-through',seller:'v3-participation'};
const postSequence=['v3-minerva',...Object.values(postRoutes)];
const monthlyRoutes=['v3-commercial','v3-monitor','v3-seller-mix','v3-spend'];
const elasticityRoutes=['v3-lab','v3-credibility','v3-heterogeneity'];
const investigationViews=['v3-plan','v3-categories','v3-supply',...postSequence,'v3-control','v3-factors','v3-outcome-detail','v3-elasticity-detail',...monthlyRoutes,...elasticityRoutes];
const sellerDecilesDeferred=true;
const views=new Set([...paths,...investigationViews,'v3-medals']);
const entryViews=['v3-welcome','v3-medals','v3-map','v3-choose'];
const windows=['sizing','pre','monitor'];
const names={sizing:'Q1 ’29',pre:'Oct–Dec ’29',monitor:'Jan–Mar ’30'};
const windowName=(window,data)=>window==='pre'&&data?.reviewedPreThrough?
 `Pre through ${data.reviewedPreThrough}`:names[window];
const phaseCodes={sizing:'Q1',pre:'Pre',monitor:'Post'};
const facets={vertical:'Verticals',seller:'Seller deciles',asp:'ASP buckets',category:'Pricing category',
 condition:'Item condition',store:'Store status',focus:'Focus status',categoryAsp:'Category × ASP'};
const labels={live_listings:'Live',new_listings:'New',ended_listings:'Ended',listing_price:'ALP',
 si:'Sold',asp:'ASP',gmv:'GMV',first14_gmv:'14-day GMV',gross_tr:'TR'};
const definitions={live_listings:'Average live listings per covered day',new_listings:'Listings started in the period',
 ended_listings:'Listings ended in the period',listing_price:'Total tracked asking price divided by active listing-days',
 si:'Sold items',asp:'Sales GMV per sold item',gmv:'Sales GMV',first14_gmv:'GMV earned in the first 14 days of a new listing, with mature cohorts only',
 gross_tr:'Observed gross variable FVF divided by sales GMV on the same covered days'};
const supply=['live_listings','new_listings','ended_listings','listing_price'];
const supplyCompareMetrics=['new_listings','ended_listings','live_listings','listing_price'];
const sellerListingMetrics=['live_listings','new_listings','ended_listings'];
const supplyTabs=[['market','Market'],['vertical','Verticals'],['asp','ASP buckets']];
const priceTabs=supplyTabs.filter(([key])=>key!=='asp');
const listingTabsFor=mode=>mode==='price'?priceTabs:supplyTabs;
const askingPriceBands=[['new_under_50','Under $50'],['new_50_100','$50–<100'],['new_100_500','$100–<500'],
 ['new_500_1000','$500–<1,000'],['new_1000_plus','$1,000+']];
const priceBandLabels=new Map(askingPriceBands);
const mixBandLabels=new Map(askingPriceBands.map(([key,label])=>[`mix:${key}`,label]));
// Published HDM price-bucket labels provide the row structure before a response is available.
const publishedAspBuckets=['<10','[10,20)','[20,30)','[30,50)','[50,100)','[100,200)','[200,250)','[250,300)',
 '[300,400)','[400,500)','[500,750)','[750,1000)','[1000,2000)','2K+'];
const listingSignalFloor=.01, priceSignalFloor=.005;
const outcome=['si','asp','gmv','first14_gmv'];
const monitorFacets=['vertical','seller','asp'];
const profiles=[['SP only','Special Pricing'],['C2C only','C2C']];
const source='US B2C · regular pricing';
const workbook='#v3-map';
const joins={core:'Core B2C','SP only':'SP','C2C only':'C2C'};
const finite=Number.isFinite;
const indexCache=new WeakMap();
const fmtKey=metric=>metric==='gross_tr'?'rate':metric==='gmv'||metric==='asp'||metric==='listing_price'||metric==='first14_gmv'?'usd':'num';
const sum=values=>values.length&&values.every(finite)?values.reduce((a,b)=>a+b,0):null;
const ratio=(a,b)=>finite(a)&&finite(b)&&b>0?a/b:null;
const yoy=(a,b)=>{const r=ratio(a,b);return finite(r)?r-1:null;};
const norm=v=>String(v??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const basis=metric=>supply.includes(metric)||priceBandLabels.has(metric)||mixBandLabels.has(metric)?'listings':
 ['gross_tr','gross_fee'].includes(metric)?'revenue':'sales';
const comparable=(r,metric)=>r.comparison_ready?.[basis(metric)]===true&&
 (metric!=='gross_tr'||(r.fee_days_paired&&r.comparison_ready.sales===true));
const isoMonth=date=>date?.slice(0,7);
const newBand=()=>({focus:'',store:'',panels:Object.fromEntries(monitorFacets.map(f=>[f,{supply:false,outcome:true,page:0,metricPage:0}]))});

function pairedRows(data,group,window,profile=data?.profile||'core',frequency='rows'){
 if(!data)return [];
 if(!indexCache.has(data))indexCache.set(data,{});
 const indices=indexCache.get(data);
 if(!indices[frequency]){
  const index=new Map();
  for(const row of data[frequency]||[]){
   const key=JSON.stringify([row.group,row.window,row.profile]);
   if(!index.has(key))index.set(key,[]);
   index.get(key).push(row);
  }
  indices[frequency]=index;
 }
 return indices[frequency].get(JSON.stringify([group,window,profile]))||[];
}
function aggregate(rows,metric){
 const total=key=>sum(rows.map(r=>r[key]));
 if(metric==='asp')return ratio(total('gmv'),total('si'));
 if(metric==='listing_price')return ratio(total('item_price_sum'),total('item_count'));
 if(metric==='live_listings')return ratio(total('item_count'),total('listing_day_count'));
 if(metric==='gross_tr')return ratio(total('gross_fee'),total('gmv'));
 if(mixBandLabels.has(metric))return ratio(total(metric.slice(4)),total('new_listings'));
 return total(metric);
}
function evidenceRead(data,group,window,metric,{profile,frequency='rows',month='',period='',periods}={}){
 const rows=pairedRows(data,group,window,profile,frequency)
  .filter(r=>comparable(r,metric)&&(!month||isoMonth(r.period)===month)&&(!period||r.period===period)&&(!periods||periods.has(r.period)));
 const sides=['TY','LY'].map(s=>rows.filter(r=>r.side===s));
 const both=new Set(sides[1].map(r=>r.period));
 const tyRows=sides[0].filter(r=>both.has(r.period));
 const tyPeriods=new Set(tyRows.map(r=>r.period));
 const lyRows=sides[1].filter(r=>tyPeriods.has(r.period));
 const ty=aggregate(tyRows,metric),ly=aggregate(lyRows,metric);
 const growth=mixBandLabels.has(metric)?(finite(ty)&&finite(ly)?ty-ly:null):yoy(ty,ly);
 return {ty,ly,yoy:growth,count:tyRows.length,last:tyRows.map(r=>r.last_date||r.period).sort().at(-1)||''};
}
function weekly(data,group,metric,profile,{selected=windows,elapsed,lastStart,postStart}={}){
 const spans=selected.includes('sizing')&&selected.includes('pre')&&!elapsed?
  [...selected,'trend']:selected;
 return spans.flatMap(w=>{
  const weeks=new Set(pairedRows(data,group,w,profile,'weeks').filter(r=>!lastStart||
   (r.expected_days===7&&r.period<=lastStart&&(w!=='monitor'||Boolean(postStart&&r.period>=postStart)))).map(r=>r.period));
  return [...weeks].filter(date=>!elapsed?.[w]||elapsed[w].has(date))
   .map(date=>({date,yoy:evidenceRead(data,group,w,metric,{profile,frequency:'weeks',period:date}).yoy}));
 }).filter(row=>finite(row.yoy)).sort((a,b)=>a.date.localeCompare(b.date));
}
function sellerWeeklyTotal(data,keys){
 if(!data?.weeks?.length||!keys.size)return null;
 const periods=new Map();
 for(const row of data.weeks){
  if(!keys.has(row.group))continue;
  const key=`${row.window}|${row.side}|${row.period}`;
  if(!periods.has(key))periods.set(key,[]);
  periods.get(key).push(row);
 }
 const totals=[...periods.values()].flatMap(rows=>{
  const first=rows[0];
  if(new Set(rows.map(row=>row.group)).size!==keys.size||rows.length!==keys.size||
   rows.some(row=>!comparable(row,'live_listings')||row.listing_day_count!==first.listing_day_count))return [];
  const fields=['item_count','new_listings','ended_listings',...priceBandLabels.keys()];
  return [{...first,group:'total',...Object.fromEntries(fields.map(field=>[field,sum(rows.map(row=>row[field]))]))}];
 });
 return {weeks:totals};
}
function supplyWindows(data,profile,left,right,post,group='total',metric='live_listings'){
 const coverage=data?.coverage?.[basis(metric)]?.['monitor TY'];
 if(right!=='monitor'||(!post&&(!coverage||coverage.days>=coverage.expected_days)))return null;
 // Compare the same number of covered, seven-day retail weeks from the start of each window.
 const complete=window=>pairedRows(data,group,window,profile,'weeks')
  .filter(row=>row.side==='TY'&&row.expected_days===7&&comparable(row,metric)&&
   (!post||window!=='monitor'||(post.start&&row.period>=post.start&&row.period<=post.lastStart)))
  .map(row=>row.period).sort();
 const a=complete(left),b=complete(right),count=Math.min(a.length,b.length);
 return {count,[left]:new Set(a.slice(0,count)),[right]:new Set(b.slice(0,count))};
}
function supplyComparison(data,group,metric,profile,[left,right],post){
 const elapsed=supplyWindows(data,profile,left,right,post,data?.facet==='seller'?group:'total',metric);
 const values=windows.map(window=>evidenceRead(data,group,window,metric,elapsed?.[window]?
  {profile,frequency:'weeks',periods:elapsed[window]}:{profile}));
 const a=values[windows.indexOf(left)],b=values[windows.indexOf(right)];
 const comparableWeeks=!elapsed||(elapsed.count>0&&a.count===elapsed.count&&b.count===elapsed.count);
 return {values,a,b,left,right,elapsed,delta:comparableWeeks&&finite(a.yoy)&&finite(b.yoy)?b.yoy-a.yoy:null};
}
function supplyScales(rows){
 return Object.fromEntries(supplyCompareMetrics.map((metric,index)=>{
  const magnitudes=rows.flatMap(row=>row.reads[index].map(read=>read.delta))
   .filter(finite).map(Math.abs).sort((a,b)=>a-b);
  const pick=q=>magnitudes[Math.floor((magnitudes.length-1)*q)]||0;
  const threshold=Math.max(metric==='listing_price'?priceSignalFloor:listingSignalFloor,pick(.6));
  return [metric,{threshold,ceiling:Math.max(threshold*2,pick(.9))}];
 }));
}
function install(context){
 const {D,action,fmt,safe,chartWalk,chartLine,series,drawChart}=context;
 const live=context.state;
 const plan=()=>root.USV3Sizing;
 const calc=()=>root.USV3Learning;
 const state={
  bands:[newBand(),newBand()],split:false,anchor:0,control:'C2C only',controlBand:0,
  categoryFocus:'FC',transactionOpen:false,transactionValidation:null,transactionAsOf:'',
  transactionPending:false,transactionError:'',transactionCategory:'',transactionPage:0,
  comparison:'',month:'',factorLevel:'vertical',labComparison:'',labLevel:'focus',labFocus:'FC',labStore:'Store',labPage:0,
  mobileFacet:'vertical',minervaWindow:'',reviewedControls:new Set(),
  supplyPeriods:'',postPeriods:'',supplyComparator:'',supplyTabs:{broad:'market',listing:'market',price:'market',mechanism:'market'},
  priceYoyPeriod:'',priceBands:null,priceBandsError:'',listingSnapshot:null,listingSnapshotError:'',
  monthlySnapshot:null,monthlyError:'',monthlyPending:false,mechanismPeriods:'pre-post',sellerMixPeriods:'pre-post',mixTrendCohort:'',
  spendSnapshot:null,spendError:'',spendPending:false,
  sellerSnapshots:{},sellerSnapshotErrors:{}
 };
 let listingSnapshotPending=false;
 let priceBandSnapshotPending=false;
 const sellerSnapshotsPending=new Set();
 const loaded=new Map(),pending=new Map(),errors=new Map(),pointData=new Map(),labData=new Map();
 const defaultChoice=()=>live().dates.end>='2030-01-01'?'size-post':'size-pre';
 const choicePairs={'size-pre':['sizing','pre'],'size-post':['sizing','monitor'],'pre-post':['pre','monitor']};
 const choiceLabels=[['size-pre','Sizing → Pre'],['size-post','Sizing → Jan onward'],['pre-post','Pre → Jan onward']];
 const sourceLink=(label,url=workbook)=>`<a class="v3-link" href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(label)} ↗</a>`;
 const button=(label,cmd,value='',title='')=>`<button type="button" class="v3-button" data-v3-command="${safe(cmd)}" data-v3-value="${safe(value)}"${title?` title="${safe(title)}"`:''}>${safe(label)}</button>`;
 const picker=(field,label,values,value,band)=>`<label class="v3-picker"><span>${safe(label)}</span><select aria-label="${safe(label)}" data-v3-setting="${safe(field)}"${band!==undefined?` data-v3-band="${band}"`:''}>${values.map(([key,text])=>`<option value="${safe(key)}"${key===value?' selected':''}>${safe(text)}</option>`).join('')}</select></label>`;
 const focusOptions=[['','All'],['FC','Focus'],['Non-FC','Non-Focus']];
 const storeOptions=[['','All'],['Store','Store'],['No Store','Non-Store']];
 const periodLegend=`<div class="v3-periods"><span>Q1 sizing ’29</span><span>Oct–Dec ’29</span><span>Jan–Mar ’30</span></div>`;
 const info=(message,extra='')=>`<p class="v3-info" role="status">${safe(message)}${extra?' '+extra:''}</p>`;
 const small=(title,copy)=>`<div class="v3-metric"><span>${safe(title)}</span><strong>${safe(copy)}</strong></div>`;
 function columns(headers,rows,kind=''){
  return `<table class="v3-table ${kind}"><thead><tr>${headers.map(h=>`<th scope="col">${safe(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((cell,i)=>{
   const inner=cell&&typeof cell==='object'?cell.html:safe(cell);
   return i===0?`<th scope="row">${inner}</th>`:`<td>${inner}</td>`;
  }).join('')}</tr>`).join('')}</tbody></table>`;
 }
 const selectMatch=(scope,profile,weekly)=>JSON.stringify([scope.focus||'',scope.store||'',profile,weekly]);
 function keyOf(facet,scope={},profile='core',weekly=true){return `${facet}:${selectMatch(scope,profile,weekly)}`;}
 const dataFor=(facet,scope={},profile='core',weekly=true)=>loaded.get(keyOf(facet,scope,profile,weekly));
 const errorFor=(facet,scope={},profile='core',weekly=true)=>errors.get(keyOf(facet,scope,profile,weekly));
 const factorFacets=()=>[state.factorLevel,'asp','condition','store'];
 function refreshEvidenceView(){
  const {page}=live();
  if(views.has(page)&&!entryViews.includes(page))context.render();
 }
 function ensureListingSnapshot(force){
  if(listingSnapshotPending||(!force&&(state.listingSnapshot||state.listingSnapshotError)))return;
  listingSnapshotPending=true;
  context.request('/api/us-v3-listing-snapshot',{}).then(snapshot=>{
   if(snapshot.version!==1||!snapshot.profiles?.core?.vertical)throw Error('The listing snapshot has an unsupported format.');
   for(const [profile,facets] of Object.entries(snapshot.profiles)){
    for(const [facet,data] of Object.entries(facets))loaded.set(keyOf(facet,{},profile),
     {...data,reviewedPreThrough:snapshot.pre_month_end});
   }
   state.listingSnapshot=snapshot;
   state.listingSnapshotError='';
  }).catch(error=>{state.listingSnapshotError=error.message;}).finally(()=>{
   listingSnapshotPending=false;
   refreshEvidenceView();
  });
 }
 function ensureSellerSnapshot(force,baseline){
  if(sellerSnapshotsPending.has(baseline)||(!force&&(state.sellerSnapshots[baseline]||state.sellerSnapshotErrors[baseline])))return;
  sellerSnapshotsPending.add(baseline);
  context.request('/api/us-v3-seller-snapshot',baseline==='pre'?{baseline:'pre'}:{}).then(snapshot=>{
   if(snapshot.version!==1||snapshot.groups?.length!==10)throw Error('The seller snapshot has an unsupported format.');
   state.sellerSnapshots[baseline]=snapshot;
   delete state.sellerSnapshotErrors[baseline];
  }).catch(error=>{state.sellerSnapshotErrors[baseline]=error.message;}).finally(()=>{
   sellerSnapshotsPending.delete(baseline);
   refreshEvidenceView();
  });
 }
 function ensureMonthlySnapshot(force){
  if(state.monthlyPending||(!force&&(state.monthlySnapshot||state.monthlyError)))return;
  state.monthlyPending=true;
  context.request('/api/us-v3-monthly-snapshot',{}).then(snapshot=>{
   if(snapshot.version!==1||!snapshot.profiles?.core?.summary)throw Error('The monthly baseline has an unsupported format.');
   state.monthlySnapshot=snapshot;
   state.monthlyError='';
  }).catch(error=>{state.monthlyError=error.message;}).finally(()=>{
   state.monthlyPending=false;
   refreshEvidenceView();
  });
 }
 function ensureSpendSnapshot(force){
  if(state.spendPending||(!force&&(state.spendSnapshot||state.spendError)))return;
  state.spendPending=true;
  context.request('/api/us-v3-spend-snapshot',{}).then(snapshot=>{
   if(snapshot.version!==1||!snapshot.rows?.length)throw Error('Seller spend data has an unsupported format.');
   state.spendSnapshot=snapshot;
   state.spendError='';
  }).catch(error=>{state.spendError=error.message;}).finally(()=>{
   state.spendPending=false;
   refreshEvidenceView();
  });
 }
 function ensurePriceBandSnapshot(force){
  if(priceBandSnapshotPending||(!force&&(state.priceBands||state.priceBandsError)))return;
  priceBandSnapshotPending=true;
  context.request('/api/us-v3-price-band-snapshot',{}).then(snapshot=>{
   if(snapshot.version!==1||!snapshot.profiles?.core?.market)throw Error('The price-band snapshot has an unsupported format.');
   state.priceBands=snapshot;
   state.priceBandsError='';
  }).catch(error=>{state.priceBandsError=error.message;}).finally(()=>{
   priceBandSnapshotPending=false;
   refreshEvidenceView();
  });
 }
 function ensureFacets(facetList,scope={},profile='core',weekly=true,force=false){
  const requested=facetList.filter(f=>{
   const k=keyOf(f,scope,profile,weekly);
   const richer=!weekly&&dataFor(f,scope,profile,true);
   return !pending.has(k)&&(force||(!richer&&!loaded.has(k)&&!errors.has(k)));
  });
  if(!requested.length)return;
  const keys=requested.map(f=>keyOf(f,scope,profile,weekly));
  const params={site:'US',profile,include_weekly:weekly?'1':'0',
   ...(requested.length===1?{facet:requested[0]}:{facets:requested.join(',')}),
   ...(scope.focus?{focus:scope.focus}:{}),...(scope.store?{store:scope.store}:{})};
  for(const k of keys)pending.set(k,true);
  context.request('/api/us-v3-evidence',params).then(result=>{
   requested.forEach((facet,i)=>{
    const data=result.facets?.[facet]||(requested.length===1?result:null);
    if(data){loaded.set(keys[i],data);errors.delete(keys[i]);}
    else errors.set(keys[i],'The warehouse response did not include this cut.');
   });
  }).catch(error=>keys.forEach(k=>errors.set(k,error.message))).finally(()=>{
   keys.forEach(k=>pending.delete(k));
   refreshEvidenceView();
  });
 }
 function sellerKey(scope){return keyOf('seller',scope);}
 function ensureSellers(scope,force){
  if(sellerDecilesDeferred)return;
  const key=sellerKey(scope);
  if(pending.has(key)||(!force&&(loaded.has(key)||errors.has(key))))return;
  pending.set(key,true);
  const params={...(scope.focus?{focus:scope.focus}:{}),...(scope.store?{store:scope.store}:{})};
  context.request('/api/us-v3-sellers',params).then(result=>{loaded.set(key,result);errors.delete(key);})
   .catch(error=>errors.set(key,error.message)).finally(()=>{
    pending.delete(key);refreshEvidenceView();
   });
 }
 function ensureExposure(scope,facet,force){
  const key=keyOf('exposure:'+facet,scope);
  if(pending.has(key)||(!force&&(loaded.has(key)||errors.has(key))))return;
  pending.set(key,true);
  const params={site:'US',facet,...(scope.focus?{focus:scope.focus}:{}),...(scope.store?{store:scope.store}:{})};
  context.request('/api/us-v3-exposure',params).then(result=>{loaded.set(key,result);errors.delete(key);})
   .catch(error=>errors.set(key,error.message)).finally(()=>{
    pending.delete(key);refreshEvidenceView();
   });
 }
 function enter(id,force=false){
  closePopup();
  if(live().mode==='demo')return;
  if(id==='v3-supply'){
   ensureListingSnapshot(force);
   return;
  }
  if(id==='v3-minerva'){
   if(state.transactionOpen)ensureTransactionValidation(force);
   return;
  }
  if(id==='v3-spend'){
   ensureSpendSnapshot(force);
   return;
  }
  if(id==='v3-commercial'||id==='v3-monitor'){
   ensureMonthlySnapshot(force);
   if(id==='v3-commercial'){
    if(force&&postStarted())ensureFacets(['summary'],{},'core',false,force);
    return;
   }
   ensureListingSnapshot(force);
   const cuts=supplyScopes();
   const filtered=cuts.some(({scope,profile})=>scope.focus||scope.store||profile!=='core');
   if(!filtered&&!postStarted())return;
   for(const {scope,profile} of cuts)ensureFacets(['vertical','asp','summary'],scope,profile,true,force);
   const scope=cuts[0].scope;
   ensureFacets(['focus'],scope.store?{store:scope.store}:{},'core',true,force);
   ensureFacets(['store'],scope.focus?{focus:scope.focus}:{},'core',true,force);
   for(const [profile] of profiles)ensureFacets(['summary'],scope,profile,true,force);
   return;
  }
  if(id===postRoutes.seller||id==='v3-seller-mix'){
   const comparison=resolveSupplyComparison(true,id);
   ensureSellerSnapshot(force,sellerBaseline(comparison));
   return;
  }
  const comparison=resolveSupplyComparison(id!== 'v3-supply');
  if(id===postRoutes.price){
   ensureListingSnapshot(force);
   ensurePriceBandSnapshot(force);
   return;
  }
  // This estimate reads the already loaded evidence. Load detail by explicit refresh.
  if(elasticityRoutes.includes(id))return;
  if(id==='v3-elasticity-detail'&&(!force||!postStarted()))return;
  if(id===postRoutes.listing&&comparison.key==='size-pre'){
   ensureListingSnapshot(force);
   if(!supplyScopes().some(({scope})=>scope.focus||scope.store))return;
  }
  // Post-launch placeholders use any evidence already loaded by the tracker.
  // Only an explicit pre-launch context selection uses the existing live reads.
  if(id===postRoutes.listing&&comparison.key!=='size-pre')return;
  if(id===postRoutes.listing){
   for(const {scope,profile} of supplyScopes()){
    const wholeMarket=profile==='core'&&!scope.focus&&!scope.store;
    ensureFacets(wholeMarket?['vertical','asp','focus','store']:['vertical','asp'],scope,profile,true,force);
    if(profile==='core')ensureExposure(scope,'asp',force);
   }
   ensureFacets(['focus'],{store:state.bands[0].store},'core',true,force);
   ensureFacets(['store'],{focus:state.bands[0].focus},'core',true,force);
   const scope=state.bands[0];
   for(const [profile] of profiles){
    if(!dataFor('vertical',scope,profile)&&!pending.has(keyOf('vertical',scope,profile)))ensureFacets(['summary'],scope,profile,true,force);
   }
  }else if(id==='v3-outcome-detail'){
   const bands=state.split?state.bands:[state.bands[0]];
   for(const band of bands){
    ensureFacets(['vertical','asp'],band,'core',true,force);
    ensureExposure(band,'asp',force);
   }
  }else if(id==='v3-control'){
   const band=state.bands[state.controlBand];
   ensureFacets(['vertical','asp'],band,'core',true,force);
   ensureFacets(['vertical','asp','summary'],band,state.control,true,force);
   ensureSellers(band,force);
   ensureExposure(band,'asp',force);
  }else if(id==='v3-factors'){
   ensureFacets(factorFacets(),state.bands[state.anchor],'core',false,force);
  }else if(id==='v3-elasticity-detail'){
   const scope=labScope();
   ensureFacets([state.labLevel],scope,'core',true,force);
   ensureFacets([state.labLevel],scope,state.control,true,force);
   if(['asp','categoryAsp'].includes(state.labLevel))ensureExposure(scope,state.labLevel,force);
  }
 }
 function postStarted(){
  const {launch,end}=live().dates;
  return Boolean(launch&&end&&end>=launch);
 }
 function adjacent(id,offset){
  if(entryViews.includes(id))return null;
  const sequence=['v3-choose','v3-plan','v3-categories','v3-supply',...postSequence,...monthlyRoutes,...elasticityRoutes];
  if(['v3-control','v3-factors','v3-outcome-detail'].includes(id))return offset<0?'v3-monitor':'v3-commercial';
  if(id==='v3-elasticity-detail')return offset<0?'v3-lab':'v3-credibility';
  return sequence[sequence.indexOf(id)+offset]||null;
 }
 function coverArrow(destination,label){
  return `<div class="v3-cover-action">
   <button type="button" class="v3-cover-arrow" data-action="page" data-value="${safe(destination)}" aria-label="${safe(label)}" title="${safe(label)}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v15m-6-6 6 6 6-6"/></svg>
   </button>
  </div>`;
 }
 function welcome(){
  const h=plan()?.headline||{},scenario=h.scenario||{},matrix=plan()?.exposureMatrix();
  const wholeMillions=value=>finite(value)?`${value<0?'−':'+'}$${Math.round(Math.abs(value)/1e6)}M`:'—';
  const share=tenths=>(tenths/10).toFixed(1)+'%';
  const valueCell=cell=>{
   const title=`${fmt(cell.amount,'usd')} · ${(cell.share*100).toFixed(3)}% of the Q1 sizing basket`;
   return `<td><span tabindex="0" title="${safe(title)}"
    style="--share-ink:${Math.min(55,Math.round(cell.share*190))}%">${share(cell.tenths)}</span></td>`;
  };
  const bridge=calc()?.sizingRevenueBridge(scenario)||[];
  const bridgeCeiling=Math.max(1,...bridge.map(step=>step.end));
  const exposureBar=matrix?`<div class="v3-cover-distribution" aria-label="Total GMV share by relative take-rate change">
   <div class="v3-exposure-bar" aria-hidden="true">${matrix.bands.map((band,i)=>{
    const portion=matrix.rows.reduce((total,row)=>total+row.cells[i].share,0);
    return `<span style="--portion:${portion};--band-color:var(--band-${i})"></span>`;
   }).join('')}</div>
   <ul>${matrix.bands.map((band,i)=>`<li style="--band-color:var(--band-${i})"><span>${safe(band)}</span><b>${share(matrix.totals[i])}</b></li>`).join('')}</ul>
   </div>`:'';
  const table=matrix?`<table class="v3-cover-table">
   <caption>Share of Q1 sizing GMV by relative take-rate change</caption>
   <thead><tr><th scope="col">Seller cohort</th>${matrix.bands.map(band=>`<th scope="col">${safe(band)}</th>`).join('')}</tr></thead>
   <tbody>${matrix.rows.map(row=>`<tr><th scope="row">${safe(row.focus)} <span>×</span> ${safe(row.store)}</th>${row.cells.map(valueCell).join('')}</tr>`).join('')}</tbody>
   <tfoot><tr><th scope="row">All cohorts</th>${matrix.totals.map(total=>`<td>${share(total)}</td>`).join('')}</tr></tfoot>
  </table>`:info('The Q1 exposure matrix is unavailable.');
  return {html:`<div class="v3-cover">
   <header class="v3-cover-header"><div><p class="eyebrow">US FVF change · February 2030</p><h1 id="question" tabindex="-1">What value did we size?</h1></div></header>
   <div class="v3-cover-content">
    <dl class="v3-cover-kpis">
     <div class="v3-cover-hero"><dt>Modeled net iRev</dt><dd>${wholeMillions(scenario.annualNetIRev)}</dd><span>Annualized run rate · Q1 2029 × 4</span></div>
     <div class="v3-cover-bridge">${bridge.map((step,i)=>`<div class="${step.order?'v3-order-step':''}"><span>${safe(step.label)}${step.order?` <small>(${safe(step.order)})</small>`:''}</span><i class="${i===bridge.length-1?'net':step.value<0?'offset':'gross'}" aria-hidden="true" style="--left:${Math.min(step.start,step.end)/bridgeCeiling*100}%;--length:${Math.abs(step.end-step.start)/bridgeCeiling*100}%"></i><b>${wholeMillions(step.value)}</b></div>`).join('')}</div>
     <div class="v3-cover-secondary">
      <div><dt>Modeled GMV breakage</dt><dd>${wholeMillions(h.annualGmvBreakage)}</dd></div>
      <div><dt>Blended variable TR</dt><dd class="v3-cover-rate">${fmt(h.currentTR,'rate')} <span aria-label="to">→</span> ${fmt(h.proposedTR,'rate')}</dd><span>${fmt(h.liftBps,'bps',true)} · Old to proposed</span></div>
     </div>
    </dl>
    <section class="v3-cover-exposure" aria-labelledby="v3-exposure-title">
     <header><h2 id="v3-exposure-title">Where the fee change lands</h2><span>${fmt(matrix?.gmv,'usd')} · ${matrix?'100.0%':'—'}</span></header>
     ${exposureBar}${table}
     <p>Relative change is proposed variable take rate divided by old take rate, minus one, on the same sizing basket.</p>
    </section>
   </div>
   ${coverArrow('v3-medals','Explore pricing categories')}
   <aside class="v3-cover-foot" aria-label="Sizing assumptions">
    <span><strong>Basis</strong> Q1 2029 × 4, including seller response · ${sourceLink('Sizing workbook')}</span>
    <span><strong>Includes</strong> US B2C and C2C · paid Store and Non-Store · tax in fee base</span>
    <span><strong>Excludes</strong> Special Pricing · fixed order fees from variable TR</span>
   </aside>
  </div>`};
 }
 const medalIcons={
  'Business & Industrial':'M4 19h16M6 19V9l5 3V8l7 4v7m-3-9V5h3v7M9 15v1m5-1v1',
  'Collectibles':'M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6Z',
  'Collectibles:TC':'m9 3 10 4-5 14-10-4L9 3Zm4 6 2 4-4 2-2-4 4-2Z',
  'Electronics':'M7 7h10v10H7Zm3 3h4v4h-4ZM9 7V4m6 3V4M9 17v3m6-3v3M7 9H4m3 6H4m13-6h3m-3 6h3',
  'Fashion':'m8 4-5 4 2 4 3-2v10h8V10l3 2 2-4-5-4a4 4 0 0 1-8 0Z',
  'Home & Garden':'m3 11 9-8 9 8m-3-2v11H6V9m4 11v-6h4v6',
  'Lifestyle':'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-8a12 12 0 0 1 0 16m0-16a12 12 0 0 0 0 16M4 12h16',
  'Media':'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  'Parts & Accessories':'M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM12 5V3m7 9h2m-9 7v2m-7-9H3'
 };
 const medalShare=value=>value>0&&value<.001?'<0.1%':fmt(value,'yoy');
 function medalDeck(){
  const sizing=plan(),rows=sizing?.medalGroups()||[];
  const bands=rows[0]?.groups[0]?.bands||[];
  const gmvTitle=(gmv,share)=>safe(`${fmt(gmv,'usd')} Q1 GMV · ${(share*100).toFixed(4)}% of combined FC and Non-FC`);
  const medal=({label,gmv,share,bands,pricingCategories},focus)=>{
   const icon=medalIcons[label]||medalIcons[label.split(':')[0]];
   const table=columns(['Pricing category AG','GMV share','Old TR','Proposed TR','Relative change'],pricingCategories.map(item=>[
    item.label,{html:`<span title="${gmvTitle(item.gmv,item.q1GmvShare)}">${safe(medalShare(item.q1GmvShare))}</span>`},
    fmt(item.oldTR,'rate'),fmt(item.proposedTR,'rate'),fmt(item.relativeIncrease,'yoy',true)
   ]),'v3-medal-table');
   return `<li>
    <button type="button" class="v3-medal" data-v3-medal aria-expanded="false" aria-controls="v3-medal-details">
     <span class="v3-medal-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${icon||'M4 8l8-4 8 4v8l-8 4-8-4zm0 0 8 4 8-4m-8 4v8'}"/></svg></span>
     <span class="v3-medal-name">${safe(label)}</span>
     <strong title="${gmvTitle(gmv,share)}">${safe(medalShare(share))}</strong>
     <span class="v3-medal-buckets">${bands.map(band=>`<span class="${band.level}"
      title="${safe(band.label)} relative change · ${gmvTitle(band.gmv,band.share)}"><span class="v3-medal-sr">${safe(band.label)} relative change, </span>${safe(medalShare(band.share))}</span>`).join('')}</span>
    </button>
    <template><h2>${safe(label)} <span>${safe(focus)}</span></h2>${table}</template>
   </li>`;
  };
  return {html:`<div class="v3-medals">
   <header class="v3-medals-header"><div><p class="eyebrow">US market · Q1 2029 sizing</p>
    <h1 id="question" tabindex="-1">Where the fee change lands</h1></div></header>
   ${bands.length?`<div class="v3-medal-legend">
    <span>Share of all Q1 sizing GMV</span>
    <span class="v3-medal-legend-bands">Relative TR change ${bands.map(({label,level})=>`<span class="${level}">${safe(label)}</span>`).join('')}</span>
   </div>
   <div class="v3-medal-board">${rows.map(({focus,groups})=>`<section class="v3-medal-row" aria-label="${safe(focus)} category groups">
    <h2>${safe(focus)}</h2><ul style="--medal-columns:${Math.max(1,groups.length)}">${groups.map(group=>medal(group,focus)).join('')}</ul>
   </section>`).join('')}</div>`:info('The Q1 sizing breakdown is unavailable.')}
   <div class="v3-medal-inspector">
    <div class="v3-medal-inspector-note"><span>Hover or focus a medal to see pricing categories.</span>${sourceLink('Sizing workbook',sizing?.sources.main)}</div>
    <section id="v3-medal-details" class="v3-medal-details" aria-label="Pricing category details" hidden></section>
   </div>
   ${coverArrow('v3-choose','Continue to the investigation timeline')}
  </div>`};
 }
 function openMedal(medal){
  const deck=medal.closest('.v3-medals'),detail=deck.querySelector('#v3-medal-details');
  if(medal.getAttribute('aria-expanded')==='true')return;
  deck.querySelector('[data-v3-medal][aria-expanded="true"]')?.setAttribute('aria-expanded','false');
  detail.replaceChildren(medal.nextElementSibling.content.cloneNode(true));
  detail.hidden=false;
  medal.setAttribute('aria-expanded','true');
 }
 function closeMedal(){
  const detail=document.querySelector('#v3-medal-details:not([hidden])');
  if(!detail)return;
  detail.closest('.v3-medals').querySelector('[data-v3-medal][aria-expanded="true"]')?.setAttribute('aria-expanded','false');
  detail.hidden=true;
  detail.replaceChildren();
 }
 const journey=[
  {phase:'Opportunity',period:'Q1 sizing baseline',preview:'opportunity',questions:[
   {title:'What value did we size?',body:'Revenue bridge and GMV breakage.',icon:'pulse',view:'finance',route:'v3-welcome',status:'Modeled'},
   {title:'Where does the fee change land?',body:'GMV-weighted fee exposure by cohort.',icon:'mix',view:'exposure',route:'v3-medals',status:'Modeled'},
   {title:'Which categories and rates drive it?',body:'Store and Non-Store rate cards by Focus group.',icon:'price',view:'rates',route:'v3-categories',status:'Modeled'}
  ]},
  {phase:'Execution',period:'Announcement to first weeks',preview:'supply',questions:[
   {title:'Are sellers already changing their behavior?',body:'Supply around announcement.',icon:'pulse',view:'supply',route:'v3-supply'},
   {title:'Did the implemented rate match the card?',body:'Fee gaps on matched charges.',icon:'check',view:'minerva',route:'v3-minerva'},
   {title:'Are sellers listing less?',body:'Listing creation, endings and live supply.',icon:'listings',view:'listing',route:postRoutes.listing},
   {title:'Are new listings shifting to higher asking prices?',body:'New listing counts by asking-price bucket.',icon:'price',view:'price',route:postRoutes.price},
   {title:'Do the most exposed sellers stop transacting?',body:'Participation in fixed Q1 cohorts.',icon:'seller',view:'seller',route:postRoutes.seller,status:'Deferred'}
  ]},
  {phase:'Monthly performance',period:'Complete months',preview:'outcome',questions:[
   {title:'Are we delivering the sized iRev and iGMV?',body:'Monthly incremental outcomes.',icon:'check',view:'commercial',route:'v3-commercial',status:'Targets pending'},
   {title:'Does weaker supply flow through to GMV?',body:'Separate supply, productivity and sold price.',icon:'funnel',view:'outcome',route:'v3-monitor'},
   {title:'Who stopped listing or changed their mix?',body:'Four-week activity by size and exposure.',icon:'mix',view:'mix',route:'v3-seller-mix',status:'Deferred'},
   {title:'Are sellers reallocating monetization spend?',body:'Promoted Listings and Store subscriptions.',icon:'seller',view:'spend',route:'v3-spend'}
  ]},
  {phase:'Elasticity',period:'Once evidence matures',preview:'elasticity',questions:[
   {title:'What is the observed FVF elasticity?',body:'GMV response relative to realized and replayed fee shocks.',icon:'pulse',view:'elasticity',route:'v3-lab'},
   {title:'How credible is the estimate?',body:'Comparator eligibility, fit and uncertainty.',icon:'check',view:'credibility',route:'v3-credibility'},
   {title:'Where does elasticity vary?',body:'Category × baseline price band, by Focus status.',icon:'mix',view:'heterogeneity',route:'v3-heterogeneity'}
  ]}
 ];
 const routeQuestions=journey.flatMap(chapter=>chapter.questions);
 const sidebarTitles={
  finance:'Financial opportunity',exposure:'Fee exposure',rates:'Pricing categories',
  supply:'Early seller signals',minerva:'Rate-card validation',listing:'Listing response',price:'Price pass-through',
  seller:'Seller participation',commercial:'Target vs actual',outcome:'Supply to GMV',mix:'Seller listing mix',spend:'Ads & Store spend',
  elasticity:'Observed elasticity',credibility:'Estimate credibility',heterogeneity:'Elasticity by cohort'
 };
 const journeyIcons={
  pulse:'M2 12h4l3-6 4 12 3-6h6',
  check:'M8 16H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v4M3 9h18m-9 7 3 3 6-7',
  listings:'M3 5h11M3 10h8M3 15h5m9-7v12m-4-4 4 4 4-4',
  price:'M21 11 11 21l-8-8V3h10l8 8ZM7.5 7.5h.01',
  seller:'M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m17-13v6m-3-3h6M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  funnel:'M3 4h18l-7 8v6l-4 2v-8L3 4Z',
  mix:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
 };
 function journeyStatus(question){
  if(['seller','mix'].includes(question.view)&&state.sellerSnapshots[postStarted()?'pre':'q1']){
   return question.view==='seller'?(state.sellerSnapshots[postStarted()?'pre':'q1'].listings?'Evidence loaded':'Sales evidence loaded'):
    'Four-week mix read pending';
  }
  if(question.status)return question.status;
  if(question.view==='spend')return state.spendSnapshot?'Evidence loaded':'Complete months on demand';
  if(question.view==='price'&&state.priceBands&&!postStarted())return 'Evidence loaded';
  if(question.view==='minerva'){
   const active=live();
   if(active.rawBusy)return 'Matching sample';
   if(active.rawError)return 'Lookup failed';
   return active.rawRateRows?.some(row=>row.rule)?'Matched sample':'Sample pending';
  }
  if(question.view==='supply'){
   const current=dataFor('vertical',state.bands[0]);
   const failed=state.listingSnapshotError||errorFor('vertical',state.bands[0]);
   if(failed)return current?'Stale evidence':'Refresh needed';
   return current?.rows?.length?'Evidence loaded':'Evidence on demand';
  }
  if(postStarted()&&['listing','price'].includes(question.view)){
   const data=dataFor('vertical',state.bands[0]);
   const {launch,end}=live().dates;
   const matched=supplyWindows(data,'core','pre','monitor',{start:launch,lastStart:D.add(end,-6)});
   if(matched?.count)return 'Matched weeks';
  }
  return postStarted()?'Coverage pending':'Awaiting launch';
 }
 function journeyQuestion(question,sidebar,active=''){
  const {title,body,icon,view,route}=question;
  const status=journeyStatus(question);
  return `<li><a class="v3-button v3-route-link" href="#${safe(route)}" data-v3-command="journey-open"
   data-v3-value="${safe(view)}"${view===active?' aria-current="page"':''}${sidebar?' aria-label="'+safe(title)+'"':''}>
   <span class="v3-question-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
   stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${journeyIcons[icon]}"/></svg></span>
   <span class="v3-route-copy"><strong>${safe(sidebar?sidebarTitles[view]:title)}</strong><small>${safe(body)}</small></span>
   ${sidebar?'':`<span class="v3-route-status" data-state="${status==='Modeled'||status==='Evidence loaded'?'ready':status==='Deferred'?'deferred':'pending'}">${safe(status)}</span>`}
   </a></li>`;
 }
 function journeySidebar(id){
  const active=routeQuestions.find(question=>question.route===id)?.view||
   ({'v3-plan':'finance','v3-control':'outcome','v3-factors':'outcome','v3-outcome-detail':'outcome','v3-elasticity-detail':'elasticity'})[id];
  return `<header><h2>Investigations</h2>${action('Full timeline','page','v3-choose','v3-button')}</header>
   <div class="v3-side-timeline">${journey.map(({phase,questions})=>`<section class="v3-journey-phase">
    <div class="v3-side-phase"><span class="v3-phase-dot" aria-hidden="true"></span><h3>${safe(phase)}</h3></div>
    <ul>${questions.map(question=>journeyQuestion(question,true,active)).join('')}</ul></section>`).join('')}</div>`;
 }
 const journeyPreviews={
  minerva:`<figcaption><strong>Take-rate spot check</strong><span>Minerva</span></figcaption>
   <div class="v3-preview-check">
    <span>Before launch</span><b>Old card</b><i aria-hidden="true">↔</i><b>Observed</b>
    <span>After launch</span><b>New card</b><i aria-hidden="true">↔</i><b>Observed</b>
   </div>`,
  supply:`<figcaption><strong>Supply signals</strong><span>Hypotheses</span></figcaption>
   <div class="v3-preview-trends">
    <div><b>Listings <span aria-label="fall">↓</span></b><svg viewBox="0 0 96 38" preserveAspectRatio="none" aria-hidden="true">
     <path class="v3-trend-grid" d="M0 7H96M0 20H96M0 33H96"/>
     <path class="v3-trend-line" pathLength="1" d="M1 7L19 10L38 9L56 18L76 22L95 31"/>
    </svg></div>
    <div><b>Asking price <span aria-label="rises">↑</span></b><svg viewBox="0 0 96 38" preserveAspectRatio="none" aria-hidden="true">
     <path class="v3-trend-grid" d="M0 7H96M0 20H96M0 33H96"/>
     <path class="v3-trend-line" pathLength="1" d="M1 30L19 28L38 29L56 21L76 13L95 8"/>
    </svg></div>
   </div>`,
  outcome:`<figcaption><strong>From listings to GMV</strong><span>Funnel</span></figcaption>
   <div class="v3-preview-flow">
    <span>Listings</span><i aria-hidden="true">→</i><span>Sold items<br>× ASP</span><i aria-hidden="true">→</i><b>GMV</b>
   </div>`
 };
 function journeyPage(){
  const launch=live().dates.launch;
  const preview=(name)=>journeyPreviews[name]|| (name==='opportunity'?
   '<figcaption><strong>Financial bridge</strong><span>Sizing</span></figcaption><div class="v3-preview-flow"><span>Gross lift</span><i>→</i><span>Seller + Ads response</span><i>→</i><b>Net iRev</b></div>':
   '<figcaption><strong>Estimate credibility</strong><span>Methods</span></figcaption><div class="v3-preview-flow"><span>Fee shock</span><i>→</i><span>GMV response</span><i>→</i><b>Elasticity</b></div>');
  const groups=journey.map(({phase,period,questions,preview:name},i)=>`<section class="v3-journey-phase" aria-labelledby="v3-phase-${i}">
   <header class="v3-phase-header"><span class="v3-phase-dot" aria-hidden="true"></span><span class="v3-phase-period">${safe(period)}</span>
   <h2 id="v3-phase-${i}">${safe(phase)}</h2></header>
   <figure class="v3-preview" style="--guide-start:${i*2.8}s">${preview(name)}</figure>
   <ul>${questions.map(question=>journeyQuestion(question,false)).join('')}</ul>
  </section>`).join('');
  return {html:`<div class="v3-journey v3-journey-index v3-master-journey">
   <header class="v3-journey-header"><div><p class="eyebrow">US FVF change tracker</p>
    <h1 id="question" tabindex="-1">Choose an investigation</h1>
    <p class="v3-journey-instruction">Select a question below to open its evidence. <span aria-hidden="true">↓</span></p></div>
    <p class="v3-journey-date"><span>Launch · ${launch?'confirmed':'planned'}</span><strong>${safe(launch||context.plannedLaunch)}</strong></p>
   </header>
   <div class="v3-journey-stages">${groups}</div>
  </div>`};
 }
 function openJourneyView(view){
  const question=routeQuestions.find(item=>item.view===view);
  if(question)context.move(question.route);
 }
 function planView(){
  const sizing=plan(),rows=sizing?.segments||[];
  return {source:'Increase BaseRate by 1%',kicker:'US sizing workbook',expectation:'The largest fee opportunity sits in Non-Focus Store.',html:`
   <div class="v3-sheet">${columns(['Cohort','Fee change','GMV breakage','iRev sized'],
    rows.map(r=>[r.label,fmt(r.relativeIncrease,'yoy',true),
      fmt(r.annualGmvBreakage,'usd',true),fmt(r.annualNetAfterResponse,'usd',true)]),'v3-plan-table')}</div>
   <div class="v3-actions">${action('See pricing categories →','page','v3-categories','accent')}${sourceLink('Sizing formulas')}
   <span class="v3-note" tabindex="0" title="The workbook planning basket covers B2C and C2C. The annualized scenario uses separate after-response sizing assumptions and deducts Ads.">Model before Ads ${fmt(sizing?.headline?.annualNetAfterResponse,'usd',true)} · Scenario before Ads ${fmt(sizing?.headline?.scenario?.annualAfterResponse,'usd',true)} · Net ${fmt(sizing?.headline?.scenario?.annualNetIRev,'usd',true)}</span></div>`};
 }
 function pager(field,number,pages,prefix=''){
  if(pages<=1)return '';
  return `<div class="v3-pager">${button('‹',field,`${prefix}${Math.max(0,number-1)}`,'Previous rows')}
   <span>${number+1} of ${pages}</span>${button('›',field,`${prefix}${Math.min(number+1,pages-1)}`,'More rows')}</div>`;
 }
 function categories(){
  const focus=state.categoryFocus;
  const rows=plan()?.forScope({focus}).categories||[];
  const rateCell=(schedule,blended)=>schedule||{html:finite(blended)?
   `<span class="v3-rate-blend" title="Tier schedule unavailable in the sizing reference">${safe(fmt(blended,'rate'))} blended</span>`:'—'};
  const rateTable=(store,label,oldKey,proposedKey)=>{
   const byCategory=new Map((plan()?.forScope({focus,store}).categories||[]).map(row=>[row.key,row]));
   return `<section class="v3-rate-card" aria-label="${label} rate card"><h2>${label}</h2>
    ${columns(['Pricing category','Old schedule','Proposed schedule'],rows.map(({key,label})=>{
     const rate=byCategory.get(key);
     return [label,rateCell(rate?.slide?.[oldKey],rate?.oldTR),rateCell(rate?.slide?.[proposedKey],rate?.proposedTR)];
    }),'v3-rate-card-table')}</section>`;
  };
  return {source:'US sizing workbook rate card',kicker:'US pricing · Q1 2029 sizing',
   html:`<div class="v3-toolbar v3-rate-card-toolbar"><div class="v3-focus-toggle" role="group" aria-label="Focus group">
    ${[['FC','Focus'],['Non-FC','Non-Focus']].map(([value,label])=>`<button type="button" class="v3-button"
     data-v3-command="rate-focus" data-v3-value="${value}" aria-pressed="${focus===value}">${label}</button>`).join('')}
   </div>${sourceLink('Workbook rate card',plan()?.sources.slides)}</div>
   <p class="v3-note">Rates and thresholds follow the workbook. Rows marked blended show the modeled take rate where a tier schedule is unavailable.</p>
   <div class="v3-rate-card-grid">${rateTable('Store','Store','storeOld','storeProposed')}
    ${rateTable('No Store','Non-Store','noStoreOld','noStoreProposed')}</div>`};
 }
 function minervaSpot(){
  const s=live(),raw=s.rawImport;
  const mixed=Boolean(s.dates.launch&&raw?.rows.some(r=>r.date>=s.dates.launch)&&raw.rows.some(r=>r.date<s.dates.launch));
  const cut=mixed?(state.minervaWindow||'post'):'';
  const toolbar=s.example?'<p class="v3-note">Illustrative fee sample</p>':`<div class="v3-toolbar">${action(raw?'Replace CSV':'Upload Minerva CSV','upload','','accent')}
   ${action('Paste CSV','paste','','ghost')}${s.rawError?action('Retry lookup','retry-rates','','ghost'):''}
   ${raw?picker('feeBasis','Observed fee',raw.columns.map(key=>[key,D.feeNames[key]]),s.rawBasis):''}
   ${mixed?picker('minervaWindow','Sample dates',[['post','On/after launch'],['pre','Before launch']],cut):''}</div>`;
  if(!raw)return `${toolbar}<p class="v3-note">Use an export with item ID, condition, Store status, line-item value and fee amount.</p>
   ${s.uploadStatus?info(s.uploadStatus):''}`;
  const rows=D.resolvedMinerva(raw.rows,s.rawRateRows,s.rawBasis)
   .filter(r=>!cut||(cut==='post'?r.date>=s.dates.launch:r.date<s.dates.launch));
  if(s.rawBusy||s.rawError)return toolbar+info(s.rawBusy?'Looking up the US rate card…':s.rawError);
  const matched=rows.filter(row=>[row.old,row.proposed,row.actual].every(finite));
  const dates=rows.map(row=>row.date).sort();
  const stage=dates.at(-1)<(s.dates.launch||context.plannedLaunch)?'Pre-launch sample':s.dates.launch?'Launch-period sample':'Launch date unconfirmed';
  const groups=new Map();
  for(const row of rows){
   const key=JSON.stringify([row.category,row.store,row.condition]);
   if(!groups.has(key))groups.set(key,{row,matched:[]});
   if([row.old,row.proposed,row.actual].every(finite))groups.get(key).matched.push(row);
  }
  const detail=[...groups.values()].sort((a,b)=>a.row.category.localeCompare(b.row.category)||
   String(a.row.store).localeCompare(String(b.row.store))||String(a.row.condition).localeCompare(String(b.row.condition)))
   .map(({row,matched})=>{
    const rates=D.launchRates(matched);
    return [row.category,row.store==='No Store'?'Non-Store':row.store||'Unknown',row.condition||'Unknown',
     fmt(rates.old,'rate'),fmt(rates.proposed,'rate'),fmt(rates.actual,'rate'),fmt(matched.length,'num')];
   });
  const rates=D.launchRates(matched),coverage=ratio(rates.gmv,sum(rows.map(r=>r.gmv)));
  return `${toolbar}<p class="v3-note">${safe(stage)} · ${safe(dates[0]||'—')} to ${safe(dates.at(-1)||'—')} ·
   ${matched.length} of ${rows.length} charge lines matched${finite(coverage)?` · ${fmt(coverage,'yoy')} of line-item value`:''}</p>
   <div class="v3-sheet v3-validation-table">${columns(['Pricing category','Store status','Condition','Old TR','Proposed TR','Observed TR','Matched lines'],
    [['All matched lines','—','—',fmt(rates.old,'rate'),fmt(rates.proposed,'rate'),fmt(rates.actual,'rate'),fmt(matched.length,'num')],...detail])}</div>`;
 }
 function ensureTransactionValidation(force=false){
  const asOf=live().dates.end;
  if(live().mode==='demo'||!asOf||state.transactionPending||(!force&&state.transactionAsOf===asOf))return;
  state.transactionAsOf=asOf;
  state.transactionPending=true;
  state.transactionValidation=null;
  state.transactionError='';
  state.transactionCategory='';
  state.transactionPage=0;
  refreshEvidenceView();
  context.request('/api/us-v3-tr-validation',{as_of:asOf}).then(data=>{
   state.transactionValidation=data;
  }).catch(error=>{state.transactionError=error.message;}).finally(()=>{
   state.transactionPending=false;
   if(live().page==='v3-minerva'&&state.transactionOpen&&live().dates.end!==asOf)ensureTransactionValidation();
   else refreshEvidenceView();
  });
 }
 function transactionValidation(){
  const data=state.transactionAsOf===live().dates.end?state.transactionValidation:null;
  const categories=[...new Set(data?.rows.map(row=>row.category)||[])];
  const rows=data?.rows.filter(row=>!state.transactionCategory||row.category===state.transactionCategory)||[];
  const pageSize=25,pages=Math.max(1,Math.ceil(rows.length/pageSize)),page=Math.min(state.transactionPage,pages-1);
  return `<details class="v3-secondary-evidence v3-transaction-validation" data-v3-transaction-validation${state.transactionOpen?' open':''}>
   <summary>Transaction-table take rates</summary>
   <p class="v3-note">The latest complete US regular B2C week. Old and proposed fees are replayed on the published transaction GMV used for observed gross variable FVF.</p>
   ${state.transactionPending?info('Matching transaction rows to posted fees…'):state.transactionError?
    info(state.transactionError,button('Retry','transaction-retry')):data?`
    <div class="v3-toolbar">${picker('transactionCategory','Pricing category',[['','All categories'],...categories.map(c=>[c,c])],state.transactionCategory)}
     <p class="v3-note">${safe(data.start)} to ${safe(data.end)} · posted through ${safe(data.posted_through)} · ${fmt(data.coverage,'yoy')} of eligible GMV matched</p></div>
    <div class="v3-sheet v3-validation-table">${columns(['Pricing category','Store status','Condition','ASP bucket','Old blended TR','Proposed blended TR','Observed blended TR'],
     rows.slice(page*pageSize,(page+1)*pageSize).map(row=>[row.category,row.store,row.condition,row.asp,
      ...['old','proposed','observed'].map(key=>({html:`<span title="${safe(`${fmt(row.matched_lines,'num')} matched lines · ${fmt(row.coverage,'yoy')} of eligible GMV`)}">${fmt(row[key],'rate')}</span>`}))]))}</div>
    <div class="v3-actions">${pager('transactionPage',page,pages)}</div>`:''}
   </details>`;
 }
 function minerva(){
  return {source:'US rate card and matched fees',expectation:'Observed take rate should track the applicable card on the same matched transactions.',
   html:`<section class="v3-minerva-spot" aria-label="Minerva spot check"><h2>Minerva spot check</h2>${minervaSpot()}</section>
    ${transactionValidation()}`};
 }
 function estimateShock(facet,scope,group){
  if(facet==='asp'||facet==='categoryAsp'){
   const exposure=loaded.get(keyOf('exposure:'+facet,scope));
   const candidates=exposure?.facets?.[facet]||exposure?.rows||[];
   const row=candidates.find(r=>r.key===group.key);
   return row&&finite(row.relative_increase)&&row.pricing_coverage>=.9?row.relative_increase:null;
  }
  const value=plan()?.shock?.(facet,scope,group);
  if(finite(value))return value;
  if(finite(value?.relativeIncrease))return value.relativeIncrease;
  const axis={asp:'asp',category:'category',focus:'focus',store:'store',condition:'condition'}[facet];
  if(!axis)return null;
  const rows=root.USV2Sizing?.axisRows(axis,scope)||[];
  const row=rows.find(r=>[r.key,r.label].some(key=>norm(key)===norm(group.label||group.key)));
  return row?yoy(row.proposed,row.old):null;
 }
 function supplyScopes(){
  const cuts=[{scope:state.bands[0],profile:'core',label:'A'}];
  if(state.supplyComparator){
   const separateScope=state.supplyComparator==='scope';
   cuts.push({
    scope:state.bands[separateScope?1:0],
    profile:separateScope?'core':state.supplyComparator,
    label:'B'
   });
  }
  return cuts;
 }
 function supplyRow({data,group,label=group.label,profile='core',shock=null,cut='',facet},comparison){
  return {data,group,label,profile,shock,cut,facet,reads:supplyCompareMetrics.map(metric=>
   comparison.transitions.map(pair=>supplyComparison(data,group.key,metric,profile,pair,comparison.post)))};
 }
 function supplyDeltaCell(row,metric,read,scale){
  const {delta,a,b,values,left,right,elapsed}=read;
  if(!finite(delta))return '<td class="v3-supply-missing" title="No matched coverage for this comparison.">—</td>';
  const key=String(pointData.size+1);
  const {group,profile}=row;
  const data=read.detailData||row.data;
  pointData.set(key,{data,group,metric,values,profile,selected:[left,right],elapsed});
  const directional=['new_listings','live_listings','si','gmv'].includes(metric);
  const tone=directional?(delta<0?'decline':'growth'):(delta<0?'fall':'rise');
  const magnitude=Math.abs(delta);
  const weight=magnitude<scale.threshold?0:26+Math.round(Math.min(1,(magnitude-scale.threshold)/(scale.ceiling-scale.threshold))*51);
  const display=fmt(magnitude<.0005?0:delta,'pp',true).replace(' pp','');
  const detail=`${windowName(right,data)} ${fmt(b.yoy,'yoy',true)} minus ${windowName(left,data)} ${fmt(a.yoy,'yoy',true)}`;
  return `<td><button type="button" class="v3-delta-value ${tone}" style="--weight:${weight}%" data-v3-point="${key}"
   aria-label="${safe(row.label+' · '+definitions[metric]+' · '+display+' percentage points. '+detail+'. Weekly detail')}">${display}</button></td>`;
 }
 function supplyDetailSection(facet,cuts,comparison){
  const selected=cuts.map(cut=>({...cut,data:dataFor(facet,cut.scope,cut.profile)}));
  const allGroups=new Map();
  for(const {data} of selected){
   for(const group of data?.groups||[]){
    if(group.key!=='total')allGroups.set(group.key,group);
   }
  }
  const fallback=facet==='asp'?
   [...publishedAspBuckets.map((label,i)=>String(i+1).padStart(2,'0')+'. '+label),'Unknown'].map(label=>({key:label,label})):
   (plan()?.forScope(cuts[0].scope).verticals||[]).map(({key,label})=>({key,label}));
  const labelKey=label=>norm(label.replace(/^\d+\.\s*/,''));
  const foundLabels=new Set([...allGroups.values()].map(group=>labelKey(group.label)));
  for(const group of fallback)if(!foundLabels.has(labelKey(group.label)))allGroups.set(group.key,group);
  const aspOrder=group=>Number(/^(\d+)\./.exec(group.label)?.[1]??Infinity);
  const groups=[...allGroups.values()].map(group=>({group,shock:estimateShock(facet,cuts[0].scope,group)}));
  groups.sort((a,b)=>facet==='asp'?
   aspOrder(a.group)-aspOrder(b.group)||a.group.label.localeCompare(b.group.label,undefined,{numeric:true}):
   (b.shock??-Infinity)-(a.shock??-Infinity)||a.group.label.localeCompare(b.group.label));
  const rows=groups.flatMap(({group,shock})=>selected.map(({data,scope,profile,label})=>supplyRow({
   data,group,profile,facet,cut:cuts.length>1?label:'',
   label:facet==='asp'?group.label.replace(/^\d+\.\s*/,''):group.label,
   shock:profile==='core'?(label==='A'?shock:estimateShock(facet,scope,group)):null
  },comparison)));
  const status=selected.flatMap(cut=>{
   const error=errorFor(facet,cut.scope,cut.profile);
   if(!error&&(cut.data||comparison.post&&comparison.key!=='size-pre'))return [];
   return [{label:cuts.length>1?cut.label:'',error:error&&cut.data?'Refresh failed. Showing the previous same-scope snapshot. '+error:error}];
  });
  return {title:facets[facet],rows,status};
 }
 function supplyMarketSections(comparison,scope){
  const market=dataFor('vertical',scope);
  const total={key:'total',label:'All items'};
  const pair=(facet,title,eligibleScope,groups)=>({
   title,rows:groups.map(([key,label])=>{
    const group={key,label};
    return supplyRow({data:dataFor(facet,eligibleScope),group,shock:estimateShock(facet,eligibleScope,group)},comparison);
   })
  });
  const controls=profiles.map(([profile,label])=>({
   profile,label,data:dataFor('vertical',scope,profile)||dataFor('summary',scope,profile)
  }));
  const focusScope=scope.store?{store:scope.store}:{},storeScope=scope.focus?{focus:scope.focus}:{};
  return [
   {title:'Overall · regular B2C',rows:[supplyRow({
    data:market,group:total,shock:plan()?.shock('focus',scope)?.relativeIncrease??null
   },comparison)]},
   pair('focus','Focus vs Non-focus',focusScope,[['FC','Focus'],['Non-FC','Non-focus']]),
   pair('store','Store vs Non-store',storeScope,[['Store','Store'],['No Store','Non-store']]),
   {title:'Special Pricing vs C2C',rows:controls.map(({profile,label,data})=>supplyRow({
    data,group:total,label,profile
   },comparison)),status:controls.filter(control=>!control.data&&(!comparison.post||comparison.key==='size-pre')).map(({profile,label})=>({
    label,error:errorFor('summary',scope,profile)||errorFor('vertical',scope,profile)
   }))}
  ];
 }
 function supplyMatrix(sections,transitions,scales,exposureCeiling,label,mode,
                       {showShare=false,metrics=supplyCompareMetrics}={}){
  const primary=mode==='listing'?'new_listings':null;
  const multi=transitions.length>1,span=2+Number(showShare)+metrics.length*transitions.length;
  const fixedCol=multi?' rowspan="2"':'';
  const headers=metrics.map(metric=>{
   return `<th scope="${multi?'colgroup':'col'}"${multi?' colspan="2"':''}${metric===primary?' class="v3-primary-metric"':''}
    title="${safe(definitions[metric])}">${labels[metric]} <small>pp</small></th>`;
  }).join('');
  const subheaders=multi?`<tr>${metrics.map(()=>'<th scope="col">S→P</th><th scope="col">P→Post</th>').join('')}</tr>`:'';
  const missing='<td class="v3-supply-missing">—</td>';
  return `<table class="v3-supply-table" aria-label="${safe(label)}">
   <thead><tr><th scope="col"${fixedCol}>${mode==='seller'||showShare?'Decile':'Cohort'}</th>${showShare?`<th scope="col"${fixedCol}>GMV share <small>%</small></th>`:''}<th scope="col"${fixedCol}>FVF Δ <small>%</small></th>${headers}</tr>${subheaders}</thead>
   ${sections.map(({title,rows,status,placeholder})=>`<tbody>
    <tr class="v3-supply-band"><th scope="rowgroup" colspan="${span}">${safe(title)}</th></tr>
    ${status?.length?`<tr><td colspan="${span}">${status.map(({label,error})=>info(`${label?label+' · ':''}${error||'Reading matched listing periods…'}`,error?button('Retry','retry-view'):'')).join('')}</td></tr>`:''}
    ${placeholder?`<tr class="v3-supply-placeholder"><th scope="row">${safe(placeholder)}</th>${'<td>—</td>'.repeat(span-1)}</tr>`:
     rows.map(row=>{
      const {shock,profile,cut}=row;
      const weight=finite(shock)?Math.round(Math.min(1,Math.abs(shock)/exposureCeiling)*60):0;
      const fvfTitle=profile==='core'?'Relative FVF change on the Q1 sizing or repriced baseline basket.':'Separate FVF exposure is unavailable for this comparator.';
      return `<tr${cut?` data-cut="${cut}"`:''}><th scope="row">${cut?`<span class="v3-cut-mark" data-cut="${cut}">${cut}</span>`:''}${safe(row.label)}</th>
       ${showShare?`<td>${fmt(row.gmvShare,'rate')}</td>`:''}
       <td><span class="v3-supply-fvf" title="${safe(fvfTitle)}" style="--weight:${weight}%">${fmt(shock,row.sellerRead?'rate':'yoy',true)}</span></td>
       ${metrics.map(metric=>{
        const reads=row.reads?.[supplyCompareMetrics.indexOf(metric)]||row.outcomeReads?.[metric];
        const scale=scales[metric]||{threshold:.01,ceiling:.1};
        return reads?reads.map(read=>supplyDeltaCell(row,metric,read,scale)).join(''):missing.repeat(transitions.length);
       }).join('')}</tr>`;
     }).join('')}
   </tbody>`).join('')}</table>`;
 }
 const transitionName=([left,right])=>`${left==='sizing'?'Sizing':'Pre'} → ${right==='pre'?'Pre':'Post'}`;
 const supplyPeriodChoices=[
  ['size-pre','Sizing vs Pre'],['pre-post','Pre vs Post'],['size-post','Sizing vs Post'],['all','Sizing vs Pre vs Post']
 ];
 function resolveSupplyComparison(postLaunch,route=live().page){
  const sellerPre=route===postRoutes.seller&&state.sellerSnapshots.q1&&!postStarted();
  const listingPre=[postRoutes.listing,postRoutes.price].includes(route)&&!postStarted();
  const field=route==='v3-monitor'?'mechanismPeriods':route==='v3-seller-mix'?'sellerMixPeriods':postLaunch?'postPeriods':'supplyPeriods';
  const key=postLaunch?state[field]||(sellerPre||listingPre?'size-pre':'pre-post'):
   state.supplyPeriods||(postStarted()?'pre-post':'size-pre');
  const transitions=key==='all'?[choicePairs['size-pre'],choicePairs['pre-post']]:[choicePairs[key]];
  const dates=live().dates;
  const post=postLaunch||transitions.some(pair=>pair[1]==='monitor')?{start:dates.launch,lastStart:D.add(dates.end,-6)}:null;
  return {key,transitions,post,field};
 }
 function supplyToolbar(comparison,cuts){
  const cutPicker=(index,suffix)=>picker('focus','Focus'+suffix,focusOptions,state.bands[index].focus,index)+
   picker('store','Store'+suffix,storeOptions,state.bands[index].store,index);
  return `<div class="v3-toolbar v3-supply-toolbar">
   ${picker(comparison.field,'Periods',supplyPeriodChoices,comparison.key)}
   ${cutPicker(0,cuts.length>1?' A':'')}
   ${picker('supplyComparator','Compare detail with',[['','None'],['scope','Another Focus / Store cut'],...profiles],state.supplyComparator)}
   ${state.supplyComparator==='scope'?cutPicker(1,' B'):''}
   <label class="v3-picker" title="Comparator eligibility must be approved before adjusted evidence can be shown."><span>Evidence mode</span>
    <select aria-label="Evidence mode"><option>Descriptive</option><option disabled>Control-adjusted · pending review</option></select></label>
  </div>`;
 }
 function postStatus(comparison,data,group='total'){
  const {key,post,transitions}=comparison;
  if(!post)return '';
  if(key==='size-pre')return info('Pre-launch context · Q1 sizing compared with the pre-announcement window.');
  if(!post.start)return info(`Post-launch evidence pending · ${context.plannedLaunch} planned launch. Confirm launch in Live settings.`);
  const matched=transitions.find(pair=>pair[1]==='monitor');
  if(!matched)return '';
  const elapsed=supplyWindows(data,'core',...matched,post,group);
  if(!elapsed?.count)return info(`Post-launch evidence pending · Awaiting a complete matched week after ${post.start}.`);
  return info(`${elapsed.count} matched full ${elapsed.count===1?'week':'weeks'} from the confirmed launch on ${post.start}.`);
 }
 function supplyCoverage(cuts,comparison){
  const {transitions,post}=comparison;
  const used=[...new Set(transitions.flat())];
  const coverage=cuts.map(({scope,profile,label})=>{
   const data=dataFor('vertical',scope,profile);
   const postPair=transitions.find(pair=>pair[1]==='monitor');
   const elapsed=postPair?supplyWindows(data,profile,...postPair,post):null;
   const through=used.map(w=>{
    const value=elapsed?.[w]?evidenceRead(data,'total',w,'live_listings',{profile,frequency:'weeks',periods:elapsed[w]}):
     evidenceRead(data,'total',w,'live_listings',{profile});
    return `${phaseCodes[w]} ${value.last||'pending'}`;
   });
   return `${cuts.length>1?label+' · ':''}${through.join(' · ')}${elapsed?.count?` · ${elapsed.count} paired weeks`:''}`;
  }).join(' | ');
  return `<p class="v3-note v3-supply-coverage" title="Matched listing coverage. Hover over a value for weekly detail.">${safe(coverage)}</p>`;
 }
 function supplyCutLegend(comparison,cuts){
  const {key}=comparison;
  const cutLabel=(scope,profile)=>[joins[profile],scope.focus||'all Focus groups',scope.store==='No Store'?'Non-Store':scope.store||'all Store statuses'].join(' · ');
  return cuts.length>1||key==='all'?`<div class="v3-supply-cut-legend">
   ${cuts.length>1?cuts.map(({scope,profile,label})=>`<span><b class="v3-cut-mark" data-cut="${label}">${label}</b> ${safe(cutLabel(scope,profile))}</span>`).join(''):''}
   ${key==='all'?'<span>S→P · Sizing → Pre</span><span>P→Post · Pre → Post</span>':''}
  </div>`:'';
 }
 function supplyHeadlines(entries,overall,comparison){
  return `<div class="v3-inline-metrics v3-post-metrics">${entries.map(([metric,title])=>{
   const reads=overall?.reads[supplyCompareMetrics.indexOf(metric)];
   if(!reads)return small(title,'—');
   return `<div class="v3-metric"><span>${safe(title)}</span>${reads.map((read,i)=>
    `<div class="v3-post-value"><strong>${fmt(read.delta,'pp',true)}</strong>${reads.length>1?`<small>${safe(transitionName(comparison.transitions[i]))}</small>`:''}</div>`
   ).join('')}</div>`;
  }).join('')}</div>`;
 }
 function supplyTimeline(cuts,comparison,metrics,{read,fullWeeks=false,caption}={}){
  const {start:launch}=comparison.post||{};
  const selected=[...new Set(comparison.transitions.flat())];
  const readSource=read||(({scope,profile})=>({data:dataFor('vertical',scope,profile)||dataFor('summary',scope,profile)}));
  const elapsed=comparison.transitions.find(pair=>pair[1]==='monitor');
  const cutoff=live().dates.end;
  const datasets=metrics.map(metric=>cuts.map(cut=>{
   const {data,group='total'}=readSource(cut,metric);
   const bounds=elapsed&&!fullWeeks?supplyWindows(data,cut.profile,...elapsed,comparison.post,group,metric):null;
   return weekly(data,group,metric,cut.profile,{selected,elapsed:bounds,
    ...(fullWeeks?{lastStart:D.add(cutoff,-6),postStart:launch}:{})}).filter(row=>row.date<=cutoff);
  }));
  const dates=[...new Set(datasets.flat(2).map(point=>point.date))].sort();
  if(!dates.length)return '';
  const week=7*86400000,time=date=>Date.parse(date+'T00:00:00Z');
  const position=new Map(dates.map((date,i)=>[date,6+228*i/Math.max(1,dates.length-1)]));
  const gap=(before,after)=>time(after)-time(before)>week;
  const hasGaps=datasets.some(sets=>sets.some(points=>points.some((point,i)=>i>0&&gap(points[i-1].date,point.date))));
  const markers=[['Announcement',live().dates.announcement],['Launch',launch||live().dates.launch]].flatMap(([label,date])=>{
   if(position.has(date))return [{label,date,x:position.get(date)}];
   const later=dates.findIndex(weekStart=>weekStart>date);
   if(!date||later<1||gap(dates[later-1],dates[later]))return [];
   const before=dates[later-1],after=dates[later];
   const fraction=(time(date)-time(before))/(time(after)-time(before));
   return [{label,date,x:position.get(before)+fraction*(position.get(after)-position.get(before))}];
  }).map(({label,date,x})=>`<line class="v3-trend-marker" x1="${x}" x2="${x}" y1="5" y2="44"><title>${label} ${safe(date)}</title></line>`).join('');
  return `<section class="v3-weekly-strip" aria-label="Aligned weekly trends"><header><h2>Weekly YoY</h2>
   <p>${safe(caption||(cuts.length>1?'Cut A in teal · Cut B in blue':'Selected cut'))}${hasGaps?' · Dashes bridge weeks without matched data.':''}</p></header>
   <div class="v3-weekly-panels${metrics.length>5?' v3-weekly-panels-wide':''}">${datasets.map((sets,i)=>{
    const metric=metrics[i],mix=mixBandLabels.has(metric),name=mixBandLabels.get(metric)||labels[metric];
    const display=value=>fmt(value,mix?'pp':'yoy',true);
    const points=sets.flat();
    if(!points.length)return `<figure><figcaption>${safe(name)}</figcaption><p>Awaiting matched weeks</p></figure>`;
    const ys=points.map(p=>p.yoy);
    const floor=Math.min(0,...ys),ceiling=Math.max(0,...ys);
    const y=value=>43-36*(value-floor)/Math.max(.001,ceiling-floor);
    const lines=sets.map((values,j)=>{
     const coordinates=point=>`${position.get(point.date).toFixed(1)} ${y(point.yoy).toFixed(1)}`;
     const solid=[],bridges=[];
     for(const [index,point] of values.entries()){
      const previous=values[index-1];
      const separated=previous&&gap(previous.date,point.date);
      solid.push((!previous||separated?'M':'L')+coordinates(point));
      if(separated)bridges.push('M'+coordinates(previous)+'L'+coordinates(point));
     }
     return `<g class="set-${j}"><path d="${solid.join(' ')}"/>
      ${bridges.length?`<path class="v3-weekly-gap" d="${bridges.join(' ')}"><title>Weeks without matched data</title></path>`:''}
      ${values.map(p=>`<circle cx="${position.get(p.date)}" cy="${y(p.yoy)}" r="1.6"><title>${safe(p.date+' · '+display(p.yoy))}</title></circle>`).join('')}</g>`;
    }).join('');
    return `<figure><figcaption>${safe(name)}<b>${display(sets[0].at(-1)?.yoy)}</b></figcaption>
     <svg viewBox="0 0 240 48" role="img" aria-label="${safe(name)} weekly YoY${mix?' share difference':''}"><line class="v3-trend-zero" x1="5" x2="235" y1="${y(0)}" y2="${y(0)}"/>
     ${markers}${lines}</svg></figure>`;
   }).join('')}</div><p class="v3-note">Observed weeks at equal spacing · ${dates[0]} to ${dates.at(-1)} (week starts)</p></section>`;
 }
 function listingTabs(mode,render){
  const selected=state.supplyTabs[mode],tabs=listingTabsFor(mode);
  const next=tabs[tabs.findIndex(([key])=>key===selected)+1]?.[0]||'seller';
  const sellerView=mode==='mechanism'?'mix':'seller';
  const sellerRoute=routeQuestions.find(({view})=>view===sellerView).route;
  return `<div class="v3-supply-nav"><div class="v3-supply-tabs" role="tablist" aria-label="Listing analysis">
   ${tabs.map(([tab,label])=>`<button type="button" role="tab" id="v3-supply-tab-${tab}" aria-controls="v3-supply-tab-panel"${next===tab?' data-next-section':''}
    aria-selected="${selected===tab}" tabindex="${selected===tab?0:-1}" data-v3-command="supply-tab" data-v3-value="${tab}">${label}</button>`).join('')}</div>
   <a href="#${sellerRoute}"${next==='seller'?' data-next-section':''} data-v3-command="journey-open" data-v3-value="${sellerView}">Seller deciles <span aria-hidden="true">→</span></a></div>
   <div class="v3-supply-tab-panel" id="v3-supply-tab-panel" role="tabpanel" aria-labelledby="v3-supply-tab-${selected}" tabindex="0">
    ${render(selected)}</div>`;
 }
 function supplyView(mode='broad'){
  const listing=mode==='listing';
  const comparison=resolveSupplyComparison(listing);
  const {key,transitions}=comparison,cuts=supplyScopes(),scope=cuts[0].scope;
  const vertical=supplyDetailSection('vertical',cuts,comparison),asp=supplyDetailSection('asp',cuts,comparison);
  const market=supplyMarketSections(comparison,scope);
  const detailRows=[...vertical.rows,...asp.rows].filter(row=>row.profile==='core'&&row.cut!=='B');
  const scales=supplyScales(detailRows);
  const exposureCeiling=Math.max(.01,...[...market,vertical,asp]
   .flatMap(section=>section.rows.map(row=>Math.abs(row.shock??0))));
  const matrix=(sections,label)=>`<div class="v3-table-panel">${supplyMatrix(sections,transitions,scales,exposureCeiling,label,mode)}</div>`;
  const panes={market:()=>matrix(market,'Market comparisons'),vertical:()=>matrix([vertical],'Verticals'),
   asp:()=>matrix([asp],'ASP buckets')};
  const tableView=listingTabs(mode,tab=>key==='all'?`<div class="v3-supply-three">${panes[tab]()}</div>`:panes[tab]());
  const headlines=listing?[
   ['new_listings','New listing YoY change'],['ended_listings','Ended listing YoY change'],['live_listings','Live listing YoY change']
  ]:[];
  const expectation=listing?'Higher fee exposure could slow new listing creation and accelerate listing endings.':
   'Listing activity and asking prices could move first in the most exposed cohorts.';
  const kicker=listing?'US supply behavior · Listing response':'US supply behavior';
  const trendMetrics=listing?supplyCompareMetrics.slice(0,3):supplyCompareMetrics;
  const overview=`${headlines.length?supplyHeadlines(headlines,market[0].rows[0],comparison):''}
   ${supplyTimeline(cuts,comparison,trendMetrics)}`;
  const marketSnapshot=state.listingSnapshot;
  const snapshotStatus=key!=='size-pre'?'':state.listingSnapshotError?
   info(marketSnapshot?'Showing the previous reviewed snapshot. '+state.listingSnapshotError:state.listingSnapshotError):
   marketSnapshot?info(`Reviewed listing snapshot · Pre monthly comparison through ${marketSnapshot.pre_month_end} · weekly cutoff ${marketSnapshot.weekly_through}.`+
    (cuts.some(cut=>cut.scope.focus||cut.scope.store)?' Further Focus / Store filters require a separately reviewed cut.':'')+
    ' ASP fee exposure requires a separate pricing replay.'):
    info('The reviewed listings snapshot is pending.');
  return {source,kicker,expectation,html:`${supplyToolbar(comparison,cuts)}
   ${snapshotStatus}
   ${postStatus(comparison,market[0].rows[0].data)}
   ${overview}
   <div class="v3-supply-caption">
    <span>US B2C · Regular pricing</span>
    <span class="v3-supply-legend"><span class="growth">Supply ↑</span><span class="decline">Supply ↓</span>
     <span class="rise">Ended / ALP ↑</span><span class="fall">Ended / ALP ↓</span></span>
   </div>
   ${supplyCutLegend(comparison,cuts)}
   ${tableView}
   ${supplyCoverage(cuts,comparison)}`};
 }
 function pricePeriod(comparison,label='Listing YoY for'){
  const periods=[...new Set(comparison.transitions.flat())];
  const selected=periods.includes(state.priceYoyPeriod)?state.priceYoyPeriod:periods.at(-1);
  return {selected,control:picker('priceYoyPeriod',label,periods.map(period=>[period,phaseCodes[period]]),selected)};
 }
 function priceBandRow(facet,row,scope,profile=row.profile){
  const data=state.priceBands?.profiles[profile]?.[facet];
  const key=[scope.focus||'All',scope.store||'All',row.group.key].join('|');
  return {...row,data,profile,group:{key,label:row.label}};
 }
 function priceSections(facet,cuts,comparison){
  if(facet!=='market'){
   const section=supplyDetailSection(facet,cuts,comparison);
   return [{title:section.title,rows:section.rows.map(row=>
    priceBandRow(facet,row,cuts[row.cut==='B'?1:0].scope))}];
  }
  const sections=cuts.map(({scope,profile,label})=>supplyMarketSections(comparison,scope).map((section,index)=>({
   title:section.title,rows:section.rows.map(row=>{
    const rowScope=index===1?{...scope,focus:row.group.key}:index===2?{...scope,store:row.group.key}:scope;
    return priceBandRow(facet,{...row,group:{key:'total'},cut:cuts.length>1?label:''},rowScope,index===3?row.profile:profile);
   })
  })));
  const distinctScopes=cuts.length===2&&
   (cuts[1].scope.focus!==cuts[0].scope.focus||cuts[1].scope.store!==cuts[0].scope.store);
  return sections[0].map((section,index)=>({...section,rows:section.rows.flatMap((row,j)=>
   cuts.length===2&&(index!==3||distinctScopes)?
    [row,sections[1][index].rows[j]]:[row])}));
 }
 function priceBandCell(row,comparison,period,metric){
  if(!row.data)return '<td class="v3-supply-missing" title="No matched listing evidence">—</td>';
  const pair=comparison.transitions.find(([,right])=>right===period)||comparison.transitions.find(p=>p.includes(period));
  const {values,elapsed}=supplyComparison(row.data,row.group.key,metric,row.profile,pair,comparison.post);
  const value=values[windows.indexOf(period)];
  if(!finite(value.yoy))return '<td class="v3-supply-missing" title="No matched listing evidence">—</td>';
  const key=String(pointData.size+1),display=fmt(value.yoy,'yoy',true);
  pointData.set(key,{...row,metric,values,selected:pair,elapsed});
  const tone=value.yoy<0?'decline':'growth',weight=Math.min(72,Math.round(Math.abs(value.yoy)*120));
  return `<td><button type="button" class="v3-delta-value ${tone}" style="--weight:${weight}%" data-v3-point="${key}"
   aria-label="${safe(`${row.label} · ${priceBandLabels.get(metric)} · ${phaseCodes[period]} YoY ${display}. Weekly detail`)}">${display}</button></td>`;
 }
 function mixBandCell(row,comparison,period,metric){
  if(!row.data)return '<td class="v3-supply-missing">—</td>';
  const pair=comparison.transitions.find(([,right])=>right===period)||comparison.transitions.find(p=>p.includes(period));
  const args=[row.data,row.group.key],tail=[row.profile,pair,comparison.post];
  const band=supplyComparison(...args,metric,...tail),total=supplyComparison(...args,'new_listings',...tail);
  const before=ratio(band.a.ty,total.a.ty),after=ratio(band.b.ty,total.b.ty);
  if(!finite(before)||!finite(after))return '<td class="v3-supply-missing" title="No matched listing evidence">—</td>';
  const delta=after-before,tone=delta<0?'fall':'rise',weight=Math.min(72,Math.round(Math.abs(delta)*480));
  return `<td><span class="v3-supply-fvf ${tone}" tabindex="0" style="--weight:${weight}%"
   title="${safe(`${phaseCodes[pair[0]]} ${fmt(before,'yoy')} → ${phaseCodes[pair[1]]} ${fmt(after,'yoy')}`)}">${fmt(delta,'pp',true)}</span></td>`;
 }
 function priceBandMatrix(sections,comparison,period,title,{rowTitle='Cohort',showShare=false,showShock=false,mix=false}={}){
  const span=1+askingPriceBands.length+Number(showShare)+Number(showShock);
  return `<div class="v3-table-panel"><table class="v3-supply-table v3-price-band-table" aria-label="${safe(title)}">
   <thead><tr><th scope="col">${safe(rowTitle)}</th>${showShare?'<th scope="col">GMV share</th>':''}
    ${showShock?'<th scope="col">FVF Δ</th>':''}${askingPriceBands.map(([,label])=>`<th scope="col">${safe(label)}</th>`).join('')}</tr></thead>
   ${sections.map(section=>`<tbody><tr class="v3-supply-band"><th scope="rowgroup" colspan="${span}">${safe(section.title)}</th></tr>
    ${section.rows.length?section.rows.map(row=>`<tr${row.cut?` data-cut="${row.cut}"`:''}>
     <th scope="row">${row.cut?`<span class="v3-cut-mark" data-cut="${row.cut}">${row.cut}</span>`:''}${safe(row.label)}</th>
     ${showShare?`<td>${fmt(row.gmvShare,'rate')}</td>`:''}${showShock?`<td>${fmt(row.shock,'rate',true)}</td>`:''}
     ${askingPriceBands.map(([metric])=>(mix?mixBandCell:priceBandCell)(row,comparison,period,metric)).join('')}</tr>`).join(''):
     `<tr><td colspan="${span}" class="v3-supply-missing">Seller ranking evidence unavailable for this period.</td></tr>`}</tbody>`).join('')}
  </table></div>`;
 }
 function priceTabContent(tab,comparison,cuts,period){
  return priceBandMatrix(priceSections(tab,cuts,comparison),comparison,period,
   `New listing YoY · ${priceTabs.find(([key])=>key===tab)[1]}`);
 }
 function priceBucketView(){
  const comparison=resolveSupplyComparison(true),cuts=supplyScopes(),period=pricePeriod(comparison);
  const primary=dataFor('vertical',cuts[0].scope);
  return {source,kicker:'US pricing behavior',expectation:'If sellers pass on the fee, new listings may shift toward higher asking-price buckets.',
   html:`${supplyToolbar(comparison,cuts)}${postStatus(comparison,primary)}${supplyCutLegend(comparison,cuts)}
    <div class="v3-toolbar">${period.control}<p class="v3-note">New listing count YoY · hover for the period comparison</p></div>
    ${state.priceBandsError?info(state.priceBandsError,button('Retry','retry-view')):''}
    ${listingTabs('price',tab=>priceTabContent(tab,comparison,cuts,period.selected))}${supplyCoverage(cuts,comparison)}`};
 }
 function sellerBaseline(comparison){
  if(!postStarted())return 'q1';
  return ['size-pre','all'].includes(comparison.key)?'q1':'pre';
 }
 function sellerSnapshotRows(cuts,baseline='q1',comparison,rank='fee'){
  const wholeScope=!cuts[0].scope.focus&&!cuts[0].scope.store;
  const snapshot=wholeScope?state.sellerSnapshots[baseline]:null;
  const size=rank==='gmv';
  const catalogue=size?snapshot?.listings?.gmv_groups||[]:snapshot?.groups||decileRows().map(label=>({label}));
  return catalogue.map((group,index)=>{
   const attributes={label:group.label||`D${index+1}`,profile:'core',shock:group.relative_shock,
    sellerRead:group.key||group.periods?group:null,gmvShare:group.gmv_share};
   if(!snapshot?.listings||!comparison)return attributes;
   return {...supplyRow({...attributes,data:snapshot.listings,group,facet:'seller'},comparison),...attributes};
  });
 }
 function participationView(mix=false){
  const comparison=resolveSupplyComparison(true,mix?'v3-seller-mix':postRoutes.seller),cuts=[{scope:{},profile:'core'}];
  const ends=comparison.transitions.map(([,end])=>end);
  const mixPeriod=ends.includes(state.priceYoyPeriod)?state.priceYoyPeriod:ends.at(-1);
  const period=mix?{selected:mixPeriod,control:ends.length>1?
   picker('priceYoyPeriod','Price-mix periods',comparison.transitions.map(pair=>[pair[1],transitionName(pair)]),mixPeriod):''}:
   pricePeriod(comparison,'Price-band YoY for');
  const baseline=sellerBaseline(comparison);
  const snapshot=state.sellerSnapshots[baseline];
  const baselineLabel=baseline==='q1'?'Q1':'pre-period';
  const deciles=sellerSnapshotRows(cuts,baseline,comparison);
  const sizes=sellerSnapshotRows(cuts,baseline,comparison,'gmv');
  const mixTrend=mix?sellerMixTimeline(snapshot?.listings,deciles,sizes,cuts,comparison):null;
  const scales=supplyScales([...deciles,...sizes].filter(row=>row.reads));
  const ceiling=Math.max(.01,...[...deciles,...sizes].map(row=>Math.abs(row.shock??0)));
  const quadrants=[{ranking:'FVF exposure',rows:deciles,showShare:false},{ranking:`${baselineLabel} GMV share`,rows:sizes,showShare:true}];
  const panels=quadrants.map(({ranking,rows,showShare})=>{
   const totalsTitle=`${ranking} · Listing totals`;
   const priceTitle=`${ranking} · ${mix?'New-listing price mix (pp)':'New listing YoY by asking price'}`;
   const totals={title:totalsTitle,rows,placeholder:rows.length?'':'GMV-share deciles unavailable for this period'};
   return `<div class="v3-table-panel">${supplyMatrix([totals],comparison.transitions,scales,ceiling,totalsTitle,
    'seller',{showShare,metrics:sellerListingMetrics})}</div>
    ${priceBandMatrix([{title:priceTitle,rows}],comparison,period.selected,priceTitle,{rowTitle:'Decile',showShare,showShock:true,mix})}`;
  }).join('');
  return {source,kicker:mix?'US monthly performance':'US seller behavior · Post-launch investigation',
   expectation:mix?'Highly exposed sellers may reduce listing activity or shift the price mix of new inventory.':
    'The highest-exposure sellers may transact less often or reduce listing activity.',
   html:`<div class="v3-toolbar">${picker(comparison.field,'Periods',supplyPeriodChoices,comparison.key)}
    ${period.control}${mixTrend?.control||''}</div>
    ${info(snapshot?`Fixed ${baselineLabel} seller cohort. `+
      (snapshot.listings?`Monthly listings through ${snapshot.pre_month_end} · weekly through ${snapshot.listings.weekly_through}.`:'Listing evidence is awaiting a reviewed warehouse result.'):
      `Seller participation awaits the fixed ${baselineLabel} seller snapshot.`)}
    ${mix?postStatus(comparison,snapshot?.listings,deciles[0]?.group?.key):''}
    ${mixTrend?.chart||''}${supplyCutLegend(comparison,cuts)}
    <div class="v3-supply-grid${comparison.key==='all'?' v3-supply-three':''} v3-participation-board">${panels}</div>
    ${mix?'<p class="v3-note">The price mix compares each band’s share of the decile’s new listings across periods. Four-week seller inactivity and within-seller shifts require separate aggregation.</p>':''}
    <p class="v3-note">D1 is lowest and D10 highest within each ranking. Both rankings use the same fixed sellers and equal seller counts.</p>`};
 }
 function sellerMixTimeline(listings,deciles,sizes,cuts,comparison){
  const choices=[['','All ranked sellers'],...[[deciles,'FVF exposure'],[sizes,'GMV share']].flatMap(([rows,label])=>
   rows.filter(row=>row.group).map(row=>[row.group.key,`${label} · ${row.label}`]))];
  const group=choices.some(([key])=>key===state.mixTrendCohort)?state.mixTrendCohort:'';
  const total=group?null:sellerWeeklyTotal(listings,new Set(deciles.flatMap(row=>row.group?[row.group.key]:[])));
  return {control:choices.length>1?picker('mixTrendCohort','Weekly trend cohort',choices,group):'',
   chart:supplyTimeline(cuts,comparison,[...sellerListingMetrics,...mixBandLabels.keys()],{
    fullWeeks:true,read:()=>group?{data:listings,group}:{data:total},
    caption:'Listing totals in % · Asking-price mix in pp of new listings'
   })};
 }
 function metricCell(data,group,metric,profile){
  const values=windows.map(w=>evidenceRead(data,group.key,w,metric,{profile}));
  const key=String(pointData.size+1);
  pointData.set(key,{data,group,metric,values,profile});
  const title=windows.map((w,i)=>`${names[w]} ${fmt(values[i].yoy,'yoy',true)}`).join(' · ');
  const display=values.map((v,i)=>{
   const strength=finite(v.yoy)?Math.min(72,Math.round(Math.abs(v.yoy)*230)):0;
   return `<span class="${finite(v.yoy)?v.yoy<0?'negative':'positive':'missing'}" style="--weight:${strength}%" title="${safe(names[windows[i]])}">${fmt(v.yoy,'yoy',true)}</span>`;
  }).join('');
  return {html:`<button type="button" class="v3-heat-value" data-v3-point="${key}" aria-label="${safe(group.label+' '+definitions[metric]+'. '+title+'. Weekly detail')}">${display}</button>`};
 }
 function mapCard(facet,band,bandIndex,{compare=false,profile='core',compact=false}={}){
  if(facet==='seller'&&sellerDecilesDeferred)return `<section class="v3-map-card" data-v3-facet="seller" aria-label="Seller deciles">
   <header><h2>Seller deciles</h2></header>${info('Fixed seller exposure cohorts are deferred.')}</section>`;
  const panel=band.panels[facet];
  const seller=facet==='seller';
  const controlSeller=seller&&profile!=='core';
  const data=seller?(controlSeller?dataFor('summary',band,profile):loaded.get(sellerKey(band))):dataFor(facet,band,profile);
  const available=[...(panel.supply?supply:[]),...(panel.outcome?['gmv','si','asp','first14_gmv']:[])];
  const cap=innerWidth>=1500?4:innerWidth>=1160?3:2;
  const metricPages=Math.max(1,Math.ceil(available.length/cap)),mp=Math.min(panel.metricPage,metricPages-1);
  const metrics=available.slice(mp*cap,mp*cap+cap);
  const rowCap=compact?3:6;
  const groups=controlSeller?(data?[{key:'total',label:joins[profile]+' aggregate'}]:[]):(data?.groups||[]).filter(g=>g.key!=='total');
  const sorted=groups.map(g=>({group:g,shock:profile==='core'?(seller?g.relative_shock:estimateShock(facet,band,g)):0}))
   .sort((a,b)=>(b.shock??-Infinity)-(a.shock??-Infinity)||a.group.label.localeCompare(b.group.label));
  const pages=Math.max(1,Math.ceil(sorted.length/rowCap)),p=Math.min(panel.page,pages-1);
  const buttonGroup=(name,label)=>`<button type="button" data-v3-command="heat-group" data-v3-value="${bandIndex}|${facet}|${name}"
   aria-expanded="${panel[name]}" title="${safe(name==='supply'?'Live, new, ended and average listing price':'Sold, ASP, GMV and first-14-day GMV')}">${safe(label)}</button>`;
  const error=errorFor(controlSeller?'summary':facet,band,profile);
  const topic=error||'Reading matching periods from HDM.';
  const groupNames=controlSeller?`${joins[profile]} aggregate` : facets[facet];
  return `<section class="v3-map-card" data-v3-facet="${facet}" aria-label="${safe(groupNames)}">
   <header><h2>${safe(groupNames)}</h2><div class="v3-group-buttons">${buttonGroup('supply','Supply behaviour')}${buttonGroup('outcome','Outcome signals')}</div></header>
   ${data&&sorted.length?`<div class="v3-sheet v3-heat-sheet">${columns(['Cohort','FVF Δ',...metrics.map(m=>labels[m])],
    sorted.slice(p*rowCap,p*rowCap+rowCap).map(({group,shock})=>[
     seller&&finite(group.seller_count)?{html:`<span title="${safe(fmt(group.seller_count)+' fixed Q1 sellers · '+fmt(group.pricing_coverage,'yoy')+' priced GMV')}" tabindex="0">${safe(group.label)}</span>`}:group.label,
     fmt(shock,'yoy',true),...metrics.map(m=>metricCell(data,group,m,profile))]),'v3-heat-table')}</div>
   <div class="v3-map-paging">${pager('heat-metric',mp,metricPages,`${bandIndex}|${facet}|`)}${pager('heat-page',p,pages,`${bandIndex}|${facet}|`)}</div>`:info(data?'No eligible cohorts in this cut.':topic,error?button('Retry','retry-view'):'' )}
   </section>`;
 }
 function bandToolbar(index,legend){
  const band=state.bands[index];
  const suffix=state.split?` ${legend.toLowerCase()}`:'';
  return `<div class="v3-toolbar v3-band-tools">${state.split?`<strong>${legend}</strong>`:''}
   ${picker('focus',`Focus${suffix}`,focusOptions,band.focus,index)}
   ${picker('store',`Store${suffix}`,storeOptions,band.store,index)}
   ${button(state.split?`Compare ${legend.toLowerCase()} with SP or C2C`:'Compare with SP or C2C','compare-band',index)}</div>`;
 }
 function heatRow(band,index,options){
  return `<div class="v3-maps">${monitorFacets.map(f=>mapCard(f,band,index,options)).join('')}</div>`;
 }
 function monitor(){
  const data=dataFor('vertical',state.bands[0]);
  const window=live().dates.end>='2030-01-01'?'monitor':'pre';
  const latest=data?.coverage?.sales?.[window+' TY']?.last_date;
  const closed=evidenceRead(data,'total',window,'gmv').last;
  const latestText=latest?`Sales through ${latest}${closed&&latest>closed?' · closed months to '+closed:''}`:'US B2C non-SP sales';
  const industrial=data?.groups.find(g=>norm(g.label)==='businessindustrial');
  const gmv=industrial?evidenceRead(data,industrial.key,window,'gmv'):null;
  const sold=industrial?evidenceRead(data,industrial.key,window,'si'):null;
  const signal=finite(gmv?.yoy)&&finite(sold?.yoy)?`<p class="v3-signal"><strong>Business &amp; Industrial</strong>
   <span>GMV ${fmt(gmv.yoy,'yoy',true)} · Units ${fmt(sold.yoy,'yoy',true)} YoY</span></p>`:'';
  return {source,kicker:'US eligible B2C',expectation:'Listing and asking-price signals appear before sold items and GMV move.',
   html:`<div class="v3-toolbar v3-monitor-toolbar">${periodLegend}
    <label class="v3-switch"><input type="checkbox" data-v3-setting="split"${state.split?' checked':''}> Compare Focus or Store cuts</label>
    <span class="v3-note">${safe(latestText)}</span>
    ${picker('mobileFacet','Heat map',monitorFacets.map(f=>[f,facets[f]]),state.mobileFacet)}</div>
   ${signal}
   <div class="v3-monitor-grid${state.split?' split':''}" data-v3-mobile-facet="${state.mobileFacet}">
    <section class="v3-band">${bandToolbar(0,'Upper')}${heatRow(state.bands[0],0,{compact:state.split})}</section>
    ${state.split?`<section class="v3-band">${bandToolbar(1,'Lower')}${heatRow(state.bands[1],1,{compact:true})}</section>`:''}
   </div><div class="v3-actions v3-monitor-actions">${action('Movement by factors →','page','v3-factors','ghost')}
    <span class="v3-note" title="Listings are B2C non-SP with Live inseparable. Sold and GMV exclude Live. The published sources have no linked first-14-day listing cohort.">YoY · Matched periods · Listings include Live · Hover for weekly detail</span></div>`};
 }
 function control(){
  const i=state.controlBand,b=state.bands[i];
  const scopeLabel=[b.focus||'All Focus groups',b.store||'all Store statuses'].join(' · ');
  const top=heatRow(b,i,{compact:true,profile:'core'});
  const bottom=heatRow(b,i,{compact:true,profile:state.control,compare:true});
  return {source:'Comparison cohorts',kicker:'US sensitivity check',expectation:'A difference from SP or C2C helps identify which signals deserve launch follow-up.',
   html:`<div class="v3-toolbar v3-monitor-toolbar">${periodLegend}
    ${picker('control','Compare with',profiles,state.control)}${picker('mobileFacet','Heat map',monitorFacets.map(f=>[f,facets[f]]),state.mobileFacet)}</div>
    <div class="v3-monitor-grid split" data-v3-mobile-facet="${state.mobileFacet}">
     <section class="v3-band"><div class="v3-band-title">Selected view · ${safe(scopeLabel)}</div>${top}</section>
     <section class="v3-band"><div class="v3-band-title" title="Comparator exposure requires separate validation.">${safe(joins[state.control])} comparator · 0% assumed FVF change</div>${bottom}</section></div>
    <div class="v3-actions">${action('Movement by factors →','page','v3-factors','accent')}${action('Back to signals','page','v3-monitor','ghost')}
    <span class="v3-note" title="A market comparator aggregate is shown alongside the fixed treatment deciles. It does not rank comparable sellers.">Sales exclude Live · Listings include Live</span></div>`};
 }
 function pairSettings(lab=false){
  const key=(lab?state.labComparison:state.comparison)||defaultChoice();
  const [left,right]=choicePairs[key];
  return {key,left,right};
 }
 function factors(){
  const {key,left,right}=pairSettings();
  const band=state.bands[state.anchor], learning=calc();
  const renderCard=(facet,metric)=>{
   const d=dataFor(facet,band,'core',false)||dataFor(facet,band);
   if(!d||!learning)return `<section class="v3-water-card"><h2>${safe(facets[facet])}</h2>${info(errorFor(facet,band,'core',false)||'Reading the covered periods…')}</section>`;
   const periods=state.month?[state.month+'-01']:undefined;
   const options={facet,metric,profile:'core'};
   const a=learning.factorView(d,{...options,window:left});
   const b=learning.factorView(d,{...options,window:right,...(right==='monitor'&&periods?{periods}: {})});
   const c=learning.factorComparison(a,b,{maxFactors:3,startLabel:names[left],endLabel:names[right]});
   return waterCard(facet,metric,c,a,b,left,right);
  };
  return {source,kicker:'US movement by factors',expectation:'A small set of factors explains the change between the matched periods.',html:`
   <div class="v3-toolbar">${picker('comparison','Periods',choiceLabels,key)}
   ${picker('factorLevel','Business cut',[['vertical','Vertical'],['category','Pricing category']],state.factorLevel)}
   ${picker('month','Monitoring month',[['','All covered'],['2030-01','M1 · Jan'],['2030-02','M2 · Feb'],['2030-03','M3 · Mar']],state.month)}
   <span class="v3-note">${safe([band.focus,band.store].filter(Boolean).join(' · ')||'All Focus and Store groups')}</span></div>
   <div class="v3-factors" aria-label="Eight waterfall charts">
     <div class="v3-water-row" aria-label="GMV YoY">${factorFacets().map(f=>renderCard(f,'gmv')).join('')}</div>
     <div class="v3-water-row" aria-label="Take rate YoY">${factorFacets().map(f=>renderCard(f,'gross_tr')).join('')}</div>
   </div><div class="v3-actions">${action('Elasticity learning lab →','page','v3-lab','accent')}</div>`};
 }
 function waterCard(facet,metric,result,a,b,left,right){
  const rate=metric==='gross_tr', unit=rate?'bps':'pp', scale=rate?10000:1;
  const fmtValue=v=>fmt(finite(v)?v*scale:null,unit,true);
  const numbers=result?.chart||[];
  const points=numbers.length?numbers:(finite(a?.netChange)?a.chart:[]);
  const title=`${rate?'TR':'GMV'} · ${facets[facet]}`;
  if(!points.length)return `<section class="v3-water-card"><h2>${safe(title)}</h2>${info('Awaiting matched coverage.')}</section>`;
  const values=points.map((row,i)=>{const [label,value]=Array.isArray(row)?row:[row.label,row.value];return [label||String(i+1),value];});
  const hasBridge=numbers.length>1;
  let level=0;
  const bars=values.map(([label,value],i)=>{
   const total=i===0||i===values.length-1;
   const start=total?0:level,end=total?value:level+value;
   level=end;return {label,value,start,end,total};
  });
  const min=Math.min(0,...bars.flatMap(x=>[x.start,x.end])), max=Math.max(0,...bars.flatMap(x=>[x.start,x.end]));
  const span=max-min||.001;
  const body=bars.map(x=>{
   const low=(Math.min(x.start,x.end)-min)/span*100,height=Math.max(1.25,Math.abs(x.end-x.start)/span*100);
   const label=`${x.label} ${fmtValue(x.value)}`;
   return `<div class="v3-water-column"><button type="button" class="v3-water-bar ${x.total?'total':x.value<0?'negative':'positive'}"
    style="--height:${height}%;--low:${low}%" title="${safe(label)}" aria-label="${safe(label)}"></button><span title="${safe(x.label)}">${safe(x.label)}</span></div>`;
  }).join('');
  const through=hasBridge?b.period?.through:a.period?.through;
  return `<section class="v3-water-card"><h2>${safe(title)}</h2><p title="${safe(through?'Complete matched dates through '+through:'Date coverage pending')}">${hasBridge?fmtValue(values[0][1])+' → ':''}${fmtValue(values.at(-1)[1])}${hasBridge?'':` · ${safe(names[right])} pending`}</p>
   <div class="v3-water-bars" style="--zero:${(-min)/span*100}%">${body}</div></section>`;
 }
 function labScope(){return state.labLevel==='categoryAsp'?{focus:state.labFocus,store:state.labStore}:{};}
 function labReviewKey(){
  const scope=labScope();
  return JSON.stringify([state.control,pairSettings(true).key,state.labLevel,scope.focus,scope.store]);
 }
 function lab(){
  const {key,left,right}=pairSettings(true),scope=labScope(),level=state.labLevel;
  const observed=dataFor(level,scope),controlData=dataFor(level,scope,state.control);
  const groupRows=(observed?.groups||[]).filter(g=>g.key!=='total');
  const pages=Math.max(1,Math.ceil(groupRows.length/8)),p=Math.min(state.labPage,pages-1);
  const built=groupRows.slice(p*8,p*8+8).map(group=>{
   const shock=estimateShock(level,scope,group);
   const a=evidenceRead(observed,group.key,left,'gmv'),b=evidenceRead(observed,group.key,right,'gmv');
   const result=labEstimate(observed,controlData,group,left,right,shock);
   const key=String(labData.size+1);labData.set(key,{observed,controlData,group,left,right,shock,result});
   const elasticity=result?.readiness?.estimate;
   const adjusted=result?.control?.selected?.adjustedEffect;
   const gmv=finite(adjusted)?adjusted:(finite(a.yoy)&&finite(b.yoy)?b.yoy-a.yoy:null);
   const detail=(value,label)=>({html:`<button class="v3-lab-cell" type="button" data-v3-command="lab-detail" data-v3-value="${key}"
    aria-label="${safe(group.label+' '+label+' '+value+'. Open supply and monthly detail')}" title="Open supply and monthly detail">${safe(value)}</button>`});
   return [detail(group.label+' ↗','cohort'),detail(fmt(elasticity,'elastic'),'elasticity'),
    detail(fmt(result?.shock?.realized??shock,'yoy',true),'FVF change'),detail(fmt(gmv,finite(adjusted)?'yoy':'pp',true),'GMV movement'),
    detail(fmt(a.yoy,'yoy',true),names[left]),detail(fmt(b.yoy,'yoy',true),names[right])];
  });
  return {source:'US elasticity learning lab',kicker:'US pricing response',expectation:'GMV response scales with realized fee exposure where comparator and coverage checks pass.',html:`
   <div class="v3-toolbar">${picker('labLevel','Level',[['focus',facets.focus],['store',facets.store],['asp',facets.asp],['categoryAsp',facets.categoryAsp]],level)}
    ${picker('control','Comparator',profiles,state.control)}${picker('labComparison','Periods',choiceLabels,key)}
    ${level==='categoryAsp'?picker('labFocus','Focus',focusOptions.slice(1),state.labFocus)+picker('labStore','Store',storeOptions.slice(1),state.labStore):''}</div>
   <div class="v3-sheet">${built.length?columns(['Cohort','Elasticity','FVF Δ','GMV movement',names[left],names[right]],built,'v3-lab-table'):
    info(errorFor(level,scope)||'Reading the selected cohorts from HDM.')}</div>
   <div class="v3-actions">${pager('labPage',p,pages)}
    <span class="v3-note" title="Before launch, FVF shows the sizing reference and GMV movement is the percentage-point change in observed YoY. After launch, the estimate requires a verified comparator and a realized fee shock.">${live().dates.launch?'Requires realized fee exposure and reviewed control.':'Pre-launch baseline · sized FVF delta.'}</span>
    <label class="v3-switch v3-review-control" title="Confirm a fixed, disjoint comparator with aligned scope and definitions, checked policy exposure, parallel trends and spillovers.">
    <input type="checkbox" data-v3-setting="reviewControl"${state.reviewedControls.has(labReviewKey())?' checked':''}> Comparator reviewed</label>
    ${action('Evidence settings','sources','','ghost')}</div>`};
 }
 function labEstimate(observed,controlData,group,left,right,shock){
  if(!calc()?.elasticityPanel)return null;
  const matched=frequency=>[...(observed?.[frequency]||[]),...(controlData?.[frequency]||[])]
   .filter(r=>r.group===group.key).map(r=>({...r,group:'total'}));
  const combined={...observed,rows:matched('rows'),weeks:matched('weeks')};
  const active=live();
  const reviewed=state.reviewedControls.has(labReviewKey());
  const review=reviewed?{scopeAligned:true,basisAligned:true,disjoint:true,fixedCohort:true,
   controlExposureChecked:true,preTrendChecked:true,spilloverChecked:true}:{};
  return calc().elasticityPanel(combined,{pre:{window:left},post:{window:right},
   launch:active.dates.launch,announcement:active.dates.announcement,asOf:active.dates.end,plannedShock:shock,profile:'core',
   review:{primary:state.control,profiles:{[state.control]:review}}});
 }
 const monthScopes=[
  {label:'US regular B2C',facet:'vertical',group:'total'},
  {label:'FC',facet:'focus',group:'FC'},{label:'Non-FC',facet:'focus',group:'Non-FC'}
 ];
 const decileRows=()=>Array.from({length:10},(_,i)=>'D'+(i+1));
 const section=(title,body,description='')=>`<section class="v3-decision-section"><header><h2>${safe(title)}</h2>${description?`<p>${safe(description)}</p>`:''}</header>${body}</section>`;
 const methodTable=(headers,rows)=>`<div class="v3-sheet v3-decision-table">${columns(headers,rows)}</div>`;
 function completedMonths(data,group,profile,window,metric){
  const {launch,end,announcement}=live().dates;
  const boundary=announcement||launch;
  const monthEnd=period=>D.add(period.slice(0,7)+'-28',4).slice(0,7)+'-01';
  return new Set(pairedRows(data,group,window,profile).filter(row=>{
   const last=D.add(monthEnd(row.period),-1);
   return row.side==='TY'&&comparable(row,metric)&&row.first_date===row.period&&row.last_date===last&&last<=end&&
    (window==='monitor'?Boolean(launch&&row.period>=launch):(!boundary||last<boundary));
  }).map(row=>row.period));
 }
 function monthlySource(facet,scope={},profile='core'){
  const recent=dataFor(facet,scope,profile)||dataFor(facet,scope,profile,false);
  if(recent?.rows?.some(row=>row.comparison_ready?.sales))return recent;
  if(!scope.store&&!scope.focus)return state.monthlySnapshot?.profiles?.[profile]?.[facet];
  return recent;
 }
 function commercialView(){
  const sizing=plan()?.headline,scenario=sizing?.scenario;
  const score=[['Modeled GMV breakage',scenario?.annualGmvBreakage,'usd'],['Modeled net iRev',scenario?.annualNetIRev,'usd'],
   ['Blended take-rate lift',sizing?.liftBps,'bps']];
  const metrics=[['GMV','gmv','usd'],['Gross variable FVF','gross_fee','usd'],['Gross variable take rate','gross_tr','rate']];
  const preData=state.monthlySnapshot?.profiles?.core?.summary||monthlySource('summary');
  const postData=dataFor('summary',{},'core',false)||dataFor('summary');
  const reads=metrics.map(([label,metric,unit])=>{
   const pre=evidenceRead(preData,'total','pre',metric,{periods:completedMonths(preData,'total','core','pre',metric)});
   const post=evidenceRead(postData,'total','monitor',metric,{periods:completedMonths(postData,'total','core','monitor',metric)});
   return {label,metric,unit,pre,post};
  });
  const liveMonth=reads.some(row=>row.post.count);
  const preEnd=reads[0].pre.last;
  const observations=reads.map(({label,metric,unit,pre,post})=>[label,fmt(pre.ty,unit),fmt(pre.ly,unit),
   fmt(metric==='gross_tr'&&finite(pre.ty)&&finite(pre.ly)?(pre.ty-pre.ly)*10000:pre.yoy,metric==='gross_tr'?'bps':'yoy',true),
   ...(liveMonth?[fmt(post.ty,unit),fmt(post.ly,unit)]:[])]);
  const preStatus=state.monthlyError?info(state.monthlyError,button('Retry','retry-view')):
   state.monthlyPending?info('Reading the reviewed pre-launch baseline…'):'';
  return {source,kicker:'US monthly performance',expectation:'Incremental revenue should land within the modeled GMV breakage.',
   html:`${section('Sizing benchmarks',methodTable(['Measure','Workbook sizing'],score.map(([label,value,unit])=>[label,fmt(value,unit,true)])),
    'Dollar amounts are annualized from Q1 2029. Approved monthly targets and a verified post-launch counterfactual are pending.')}
    ${section('Pre-launch marketplace baseline',preStatus+methodTable(['Measure','Pre TY','Pre LY','YoY',...(liveMonth?['Post TY','Post LY']:[])],observations),
     preEnd?`US regular B2C · complete matched months through ${preEnd}`:'US regular B2C · complete matched months')}`};
 }
 function mechanismView(){
  const comparison=resolveSupplyComparison(true,'v3-monitor'),{key,transitions}=comparison,cuts=supplyScopes(),scope=cuts[0].scope;
  const market=supplyMarketSections(comparison,scope),vertical=supplyDetailSection('vertical',cuts,comparison);
  const asp=supplyDetailSection('asp',cuts,comparison);
  const listingMetrics=['live_listings','new_listings'],outcomeMetrics=['si','asp','gmv'];
  const metrics=[...listingMetrics,...outcomeMetrics];
  const chart=supplyTimeline(cuts,comparison,metrics,{fullWeeks:true,read:({scope,profile},metric)=>({
   data:listingMetrics.includes(metric)?dataFor('vertical',scope,profile)||dataFor('summary',scope,profile):
    monthlySource('vertical',scope,profile)||monthlySource('summary',scope,profile)
  })});
  const attach=(row,facet,cutScope)=>{
   const data=monthlySource(facet,cutScope,row.profile)||(!cutScope.focus&&!cutScope.store&&row.group.key==='total'?
    monthlySource('summary',cutScope,row.profile):null);
   return {...row,outcomeReads:Object.fromEntries(outcomeMetrics.map(metric=>[metric,transitions.map(pair=>{
    const read=supplyComparison(data,row.group.key,metric,row.profile,pair,comparison.post);
    return {...read,detailData:data};
   })]))};
  };
  const marketFacets=['vertical','focus','store','summary'];
  const marketScopes=[scope,scope.store?{store:scope.store}:{},scope.focus?{focus:scope.focus}:{},scope];
  const toMarket=market.map((section,i)=>({...section,rows:section.rows.map(row=>attach(row,marketFacets[i],marketScopes[i]))}));
  const forFacet=(section,facet)=>({...section,rows:section.rows.map(row=>attach(row,facet,cuts[row.cut==='B'?1:0].scope))});
  const panes={market:toMarket,vertical:[forFacet(vertical,'vertical')],asp:[forFacet(asp,'asp')]};
  const scales=supplyScales([...vertical.rows,...asp.rows]);
  const matrix=tab=>`<div class="v3-table-panel${key==='all'?' v3-supply-three':''}">${supplyMatrix(panes[tab],transitions,scales,.15,
   `Supply to GMV · ${supplyTabs.find(([id])=>id===tab)[1]}`,'listing',{metrics})}</div>`;
  return {source,kicker:'US monthly performance',expectation:'A change in listing activity may be followed by movement in sold items, selling price, and GMV.',
   html:`${supplyToolbar(comparison,cuts)}${postStatus(comparison,market[0].rows[0].data)}
    ${state.monthlyError?info(state.monthlyError,button('Retry','retry-view')):''}
    ${chart}${supplyCutLegend(comparison,cuts)}
    ${listingTabs('mechanism',matrix)}
    <p class="v3-note">Cells show changes in YoY growth in percentage points. Select a value for its matched periods and weekly detail.</p>
    <div class="v3-actions">${action('Movement by factors →','page','v3-factors','ghost')}${action('Compare cohorts','page','v3-control','ghost')}</div>`};
 }
 function sellerMixView(){
  return participationView(true);
 }
 function spendView(){
  const rows=state.spendSnapshot?.rows||[];
  const {end,launch,announcement}=live().dates;
  const nextMonth=month=>D.add(month.slice(0,7)+'-28',4).slice(0,7)+'-01';
  const lastDay=month=>D.add(nextMonth(month),-1);
  const dates=[...new Set(rows.map(row=>row.month))].filter(month=>lastDay(month)<=end).sort();
  const prior=month=>`${Number(month.slice(0,4))-1}${month.slice(4)}`;
  const formatMonth=new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
  const dateLabel=value=>formatMonth.format(new Date(value));
  const sizingStart='2029-01-01',preStart='2029-10-01',preEnd=announcement&&(!launch||announcement<launch)?announcement:launch;
  const periods=[
   {label:'Sizing',months:dates.filter(date=>date>=sizingStart&&date<'2029-04-01'),pending:'Q1 actuals pending'},
   {label:'Pre',months:dates.filter(date=>date>=preStart&&date<'2030-01-01'&&(!preEnd||lastDay(date)<preEnd)),pending:'Complete months pending'},
   {label:'Post',months:dates.filter(date=>launch&&date>=launch),pending:launch?'First complete month pending':'Awaiting launch'}
  ];
  const range=({months,pending})=>months.length?
   `${dateLabel(months[0])}${months.length>1?` – ${dateLabel(months.at(-1))} · ${months.length} months`:''}`:pending;
  const cohorts=[['B2C','B2C · rate card changed'],['C2C','C2C'],['SP','SP']];
  const measures=[['store_spend','Store subscription spend','usd'],['pl_revenue','PL revenue','usd'],['pl_penetration','PL penetration','rate']];
  const axis=[];
  for(let month=sizingStart;month<=dates.at(-1);month=nextMonth(month))axis.push(month);
  const rowsFor=(cohort)=>new Map(rows.filter(row=>row.cohort===cohort).map(row=>[row.month,row]));
  const sumField=(data,months,key)=>sum(months.map(month=>data.get(month)?.[key]));
  const measure=(data,months,key)=>key==='pl_penetration'?
   ratio(sumField(data,months,'pl_revenue'),sumField(data,months,'gmv')):sumField(data,months,key);
  const annualChange=(value,previous,unit)=>unit==='rate'?
   (finite(value)&&finite(previous)?(value-previous)*10000:null):yoy(value,previous);
  const body=cohorts.map(([cohort,cohortLabel])=>{
   const data=rowsFor(cohort);
   return `<tbody>${measures.map(([metric,label,unit],metricIndex)=>{
    const points=axis.map(date=>({date,ty:measure(data,[date],metric),ly:measure(data,[prior(date)],metric)}));
    const reads=periods.map(period=>{
     const value=measure(data,period.months,metric),previous=measure(data,period.months.map(prior),metric);
     return {...period,value,previous,delta:annualChange(value,previous,unit)};
    });
    const cells=reads.map((read,index)=>{
     const key=String(pointData.size+1),display=fmt(read.value,unit);
     const change=finite(read.delta)?`${fmt(read.delta,unit==='rate'?'bps':'yoy',true)} YoY`:'';
     pointData.set(key,{monthly:{label,cohortLabel,unit,points,reads,selected:index}});
     return `<td><button type="button" class="v3-spend-value" data-v3-point="${key}" aria-label="${safe(
      `${cohortLabel} · ${label} · ${read.label} ${finite(read.value)?display:read.pending}. Monthly trend`)}">
      <strong>${display}</strong>${change?`<small>${change}</small>`:''}</button></td>`;
    }).join('');
    return `<tr>${metricIndex===0?`<th scope="rowgroup" rowspan="${measures.length}">${safe(cohortLabel)}</th>`:''}<th scope="row">${safe(label)}</th>${cells}</tr>`;
   }).join('')}</tbody>`;
  }).join('');
  const table=`<div class="v3-sheet v3-decision-table v3-spend-table"><table class="v3-table" aria-label="Seller spend by period">
   <thead><tr><th scope="col">Seller cohort</th><th scope="col">Measure</th>${periods.map(period=>
    `<th scope="col">${period.label}<small>${safe(range(period))}</small></th>`).join('')}</tr></thead>${body}</table></div>`;
  const status=state.spendError?info(state.spendError,button('Retry','retry-view')):
   state.spendPending?info('Reading monthly seller spend…'):!dates.length?info('Monthly seller spend is awaiting a complete sales and billing month.') :'';
  return {source:'US seller spend',kicker:'US monthly performance',expectation:'Seller spend on ads and Store subscriptions may shift after the FVF change.',
   html:`${status}${table}<p class="v3-note">Hover or select a value for its monthly trend. Spend is in USD. PL penetration is PL revenue ÷ GMV for the same sellers.</p>
    <p class="v3-note">B2C includes regular sellers with a checkout flagged for a rate-card change that month. Post uses complete months starting on or after the confirmed launch.</p>`};
 }
 function elasticityRead(scope){
  const data=dataFor(scope.facet,{},'core');
  const rows=data?.rows?.filter(row=>row.group===scope.group).map(row=>({...row,group:'total'}));
  const {dates}=live();
  if(!rows?.length||!calc())return null;
  return calc().elasticityPanel({rows},{launch:dates.launch,asOf:dates.end,announcement:dates.announcement});
 }
 function elasticityView(){
  const reads=monthScopes.map(scope=>({scope,result:elasticityRead(scope)}));
  const table=methodTable(['Cohort / period','Realized FVF shock (%)','Raw GMV response (%)','GMV gap ($M)','Raw E','Adjusted E','Replay E','Interval'],
   reads.flatMap(({scope,result})=>['Month 1','Month 2','Month 3','Cumulative'].map((period,i)=>{
    const month= result?.monthly.find(row=>row.period.slice(0,7)===launchMonth(i));
    const complete=finite(month?.rawEffect)&&month.days===daysInMonth(month.period);
    return [scope.label+' · '+period,fmt(complete?month.feeShock:null,'yoy',true),
     fmt(complete?month.rawEffect:null,'yoy',true),'—','—','—','—','—'];
   })));
  function launchMonth(offset){
   const launch=live().dates.launch;
   if(!launch||offset>2)return '';
   const month=Number(launch.slice(5,7))-1+offset;
   return new Date(Date.UTC(Number(launch.slice(0,4)),month,1)).toISOString().slice(0,7);
  }
  function daysInMonth(date){return Number(D.add(D.add(date.slice(0,7)+'-28',4).slice(0,7)+'-01',-1).slice(-2));}
  return {source,kicker:'US elasticity',expectation:'A larger relative FVF shock may correspond to a larger GMV response after accounting for market movement.',
   html:`${info('Estimates await validated comparators, matched fee coverage and an approved minimum shock.')}
    ${section('Observed response and estimator readiness',table,'Raw GMV response carries forward pre-policy YoY growth. Adjusted GMV response also uses movement in an eligible comparator.')}
    <div class="v3-actions">${action('Review credibility →','page','v3-credibility','accent')}${action('View cohort variation','page','v3-heterogeneity','ghost')}
     ${action('Detailed cohort diagnostics','page','v3-elasticity-detail','ghost')}</div>`};
 }
 function credibilityView(){
  const required=['All-in fee exposure, including fixed fees','Matched pre-trends and common support','Spillovers, promotions and other changes','Coverage, maturity and shock size','Uncertainty and dependence'];
  return {source,kicker:'US elasticity',expectation:'An estimate is suitable for future sizing only when its comparison, denominator and uncertainty stand up to review.',
   html:`${section('Comparator eligibility',methodTable(['Review','Special Pricing','C2C'],
    required.map(label=>[label,'Pending','Pending'])),'The comparison cohorts remain descriptive until all eligibility checks are validated.')}
   ${section('Counterfactual for post-launch GMV',
    '<div class="v3-mechanism-equation"><span>Impacted post LY GMV</span><b>×</b><span>Impacted pre TY / LY</span><b>×</b><span>Comparator post YoY ratio / pre YoY ratio</span></div>',
    'The elasticity numerator is observed GMV relative to this expected GMV. The denominator is the relative realized TR change, or the fixed-basket replay shock for sensitivity.')}
    ${info('Pre-trend fit, monthly stability and uncertainty require matched evidence and validated inference.')}`};
 }
 function heterogeneityView(){
  const tops=['Pricing category','< $50','$50–100','$100–500','$500–1K','$1K+'];
  const groups=plan()?.medalGroups()||[];
  return {source,kicker:'US elasticity',expectation:'The GMV response may vary across pricing categories and fixed baseline price bands.',
   html:`${info('Cohort estimates need approved price-band assignments, a comparable baseline and sufficient shock and coverage.')}
   <div class="v3-decision-grid">${groups.map(({focus,groups:verticals})=>section(focus,
    methodTable(tops,['Total',...verticals.flatMap(vertical=>vertical.pricingCategories.map(category=>category.label))]
     .map(label=>[label,'—','—','—','—','—'])))).join('')}</div>
    <p class="v3-note">Each cell is an elasticity estimate. A dash indicates an unavailable estimate. Exact band boundaries remain subject to validation.</p>`};
 }
 function evidenceBar(id,population){
  const active=live(),{launch,end,announcement}=active.dates;
  const question=routeQuestions.find(item=>item.route===id);
  const scope=state.bands[0],data=dataFor('vertical',scope);
  const isSupply=['v3-supply','v3-monitor',...Object.values(postRoutes)].includes(id);
  const isCachedView=isSupply||monthlyRoutes.includes(id)||elasticityRoutes.includes(id);
  const comparison=isSupply?resolveSupplyComparison(id!=='v3-supply',id):null;
  const windowsUsed=comparison?.transitions.map(transitionName).join(' · ');
  const latest=isCachedView?Object.values(data?.coverage||{}).flatMap(branch=>
   Object.entries(branch).filter(([key])=>key.endsWith(' TY')).map(([,coverage])=>coverage.last_date))
   .filter(date=>date&&date<=end).sort().at(-1):null;
  const status=question?journeyStatus(question):id==='v3-plan'?'Modeled':'Source-specific';
  return `<div class="v3-evidence-bar" aria-label="Evidence context">
   <span><i aria-hidden="true"></i><strong>${safe(status)}</strong></span>
   <span>${safe(population||source)}</span>
   <span>${launch?'Confirmed':'Planned'} launch <b>${safe(launch||context.plannedLaunch)}</b></span>
   ${announcement?`<span>Announcement <b>${safe(announcement)}</b></span>`:''}
   ${windowsUsed?`<span>${safe(windowsUsed)}</span>`:''}
   <span>As of <b>${safe(end||'—')}</b></span>
   ${latest?`<span>Latest covered date <b>${safe(latest)}</b></span>`:''}
  </div>`;
 }
 function page(id){
  pointData.clear();labData.clear();
  const builders={'v3-welcome':welcome,'v3-medals':medalDeck,'v3-map':()=>journeyPage(),'v3-plan':planView,'v3-categories':categories,'v3-choose':()=>journeyPage(true),'v3-supply':()=>supplyView(),
   [postRoutes.listing]:()=>supplyView('listing'),[postRoutes.price]:priceBucketView,[postRoutes.seller]:participationView,
   'v3-minerva':minerva,'v3-monitor':mechanismView,'v3-control':control,'v3-factors':factors,'v3-lab':elasticityView,
   'v3-commercial':commercialView,'v3-seller-mix':sellerMixView,'v3-spend':spendView,
   'v3-credibility':credibilityView,'v3-heterogeneity':heterogeneityView,'v3-outcome-detail':monitor,'v3-elasticity-detail':lab};
  const result=builders[id]();
  if(investigationViews.includes(id)){
   result.sidebar=journeySidebar(id);
   result.html=evidenceBar(id,result.source)+result.html;
  }
  return result;
 }
 let popup=null, anchor=null, pinned=false, timer;
 function closePopup(){
  clearTimeout(timer);popup?.remove();popup=null;anchor=null;pinned=false;
 }
 function openTrend(target,lock=false){
  const point=pointData.get(target.dataset.v3Point);
  if(!point||(anchor===target&&!lock))return;
  closePopup();anchor=target;pinned=lock;
  const trend=point.monthly?monthlyTrend(point.monthly):weeklyTrend(point);
  const {kind,title,description,summary,annotation,plot,empty}=trend;
  popup=document.createElement('aside');popup.className='v3-tooltip';popup.setAttribute('aria-label',`${kind} evidence`);
  popup.innerHTML=`<header><div><strong>${safe(title)}</strong><p>${safe(description)}</p></div>${button('×','close-pop','',`Close ${kind.toLowerCase()} detail`)}</header>
   <div class="v3-tooltip-values">${summary}</div>${annotation?`<p class="v3-note">${safe(annotation)}</p>`:''}
   ${plot?`<canvas role="img" aria-label="${safe(`${kind} trend · ${description}`)}"></canvas>`:`<p class="v3-note">${safe(empty)}</p>`}`;
  document.body.append(popup);
  const box=target.getBoundingClientRect(),size=popup.getBoundingClientRect();
  popup.style.left=Math.max(8,Math.min(innerWidth-size.width-8,box.left+box.width/2-size.width/2))+'px';
  popup.style.top=Math.max(8,box.bottom+size.height+8<innerHeight?box.bottom+4:box.top-size.height-4)+'px';
  if(plot)drawChart(popup.querySelector('canvas'),plot);
  popup.addEventListener('pointerenter',()=>clearTimeout(timer));
  popup.addEventListener('pointerleave',()=>{if(!pinned)timer=setTimeout(closePopup,130);});
 }
 function weeklyTrend(point){
  const {data,group,metric,values,profile,selected=windows,elapsed}=point;
  const points=weekly(data,group.key,metric,profile,{selected,elapsed});
  const summary=selected.map(window=>{
   const value=values[windows.indexOf(window)];
   return `<div><span>${safe(windowName(window,data))}</span><b>${fmt(value.yoy,'yoy',true)}</b>
    <small>${fmt(value.ty,fmtKey(metric))} / ${fmt(value.ly,fmtKey(metric))}</small></div>`;
  }).join('');
  const metricTitle=priceBandLabels.has(metric)?`New listings · ${priceBandLabels.get(metric)}`:definitions[metric];
  const shown=selected.map(window=>values[windows.indexOf(window)].yoy);
  const change=priceBandLabels.has(metric)&&shown.length===2&&shown.every(finite)?shown[1]-shown[0]:null;
  return {kind:'Weekly',title:group.label,description:metricTitle+(elapsed?` · ${elapsed.count} matched weeks per window`:''),summary,
   annotation:finite(change)?`Change in YoY ${fmt(change,'pp',true)}`:'',
   plot:points.length?chartLine(points,[series('yoy','Weekly YoY')],'yoy'):null,
   empty:metric==='first14_gmv'?'Requires a linked listing cohort.':'Weekly comparison is pending matched coverage.'};
 }
 function monthlyTrend({label,cohortLabel,unit,points,reads,selected}){
  const active=reads[selected];
  const summary=reads.map((read,index)=>`<div${index===selected?' data-current':''}><span>${read.label}</span><b>${fmt(read.value,unit)}</b>
   <small>${finite(read.previous)?`Prior year ${fmt(read.previous,unit)}`:read.months.length?'Prior year pending':safe(read.pending)}</small></div>`).join('');
  const hasActual=points.some(row=>finite(row.ty)),hasPrior=points.some(row=>finite(row.ly));
  const change=finite(active.delta)?` · ${fmt(active.delta,unit==='rate'?'bps':'yoy',true)} YoY`:'';
  const ink=[series('ty','This year'),...(hasPrior?[series('ly','Prior year','#a0b7f2',true)]:[])];
  const events=active.months.length?[...new Set([active.months[0],active.months.at(-1)])].map(date=>({date})):[];
  return {kind:'Monthly',title:cohortLabel,description:`${label} · ${active.label}`,summary,
   annotation:[!active.months.length?active.pending:'',hasActual?hasPrior?'Teal · this year / dashed blue · prior year':'Teal · observed':''].filter(Boolean).join(' · ')+change,
   plot:hasActual?chartLine(points,ink,unit,{events}):null,empty:'Awaiting a complete month of spend data.'};
 }
 function labDetail(detail){
  if(!detail)return;
  document.querySelector('#v3-lab-dialog')?.remove();
  const {observed,group,left,right,result}=detail;
  const monthSeries=(result?.monthly||[]).filter(row=>result?.readiness?.canEstimate).flatMap(row=>{
   const value=row.estimate??row.elasticity??row.adjustedElasticity;
   const date=row.period??row.month??row.date;
   return date&&finite(value)?[{date:date.length===7?date+'-01':date,estimate:value}]:[];
  });
  const preSeries=(result?.preMonthly||[]).filter(row=>finite(row.gmvYoY)).map(row=>({date:row.period,gmv:row.gmvYoY}));
  const metrics=[...supply,...outcome].map(m=>[definitions[m],fmt(evidenceRead(observed,group.key,left,m).yoy,'yoy',true),
   fmt(evidenceRead(observed,group.key,right,m).yoy,'yoy',true)]);
  const dialog=document.createElement('dialog');dialog.id='v3-lab-dialog';dialog.setAttribute('aria-label',group.label+' elasticity detail');
  dialog.innerHTML=`<form method="dialog" class="dialog-head"><h2>${safe(group.label)}</h2><button class="ghost close" aria-label="Close">×</button></form>
   ${columns(['Supply and outcomes',names[left],names[right]],metrics)}
   <h3>${monthSeries.length?'Monthly elasticity':'Monthly pre-launch GMV YoY'}</h3>${monthSeries.length?'<canvas role="img" aria-label="Elasticity by month"></canvas>':
    preSeries.length?'<canvas role="img" aria-label="Observed GMV year over year by month"></canvas>':'<p class="v3-note">Monthly estimates require matched post-launch fees and a reviewed comparator.</p>'}`;
  document.body.append(dialog);dialog.showModal();dialog.addEventListener('close',()=>dialog.remove());
  if(monthSeries.length)drawChart(dialog.querySelector('canvas'),chartLine(monthSeries,[series('estimate','Elasticity')],'elastic'));
  else if(preSeries.length)drawChart(dialog.querySelector('canvas'),chartLine(preSeries,[series('gmv','Observed GMV YoY')],'yoy'));
 }
 function decorate(){
  if(anchor&&!anchor.isConnected)closePopup();
 }
 document.addEventListener('pointerover',e=>{
  const medal=e.target.closest('[data-v3-medal]');
  if(medal&&e.pointerType!=='touch')openMedal(medal);
  const target=e.target.closest('[data-v3-point]');
  if(target&&!pinned){clearTimeout(timer);openTrend(target);}
 });
 document.addEventListener('pointerout',e=>{
  const target=e.target.closest('[data-v3-point]');
  if(target&&!target.contains(e.relatedTarget)&&!pinned)timer=setTimeout(closePopup,140);
 });
 document.addEventListener('focusin',e=>{
  const medal=e.target.closest('[data-v3-medal]');
  if(medal)openMedal(medal);
  const target=e.target.closest('[data-v3-point]');if(target&&!pinned)openTrend(target);
 });
 const supplyTabMode=()=>({[postRoutes.listing]:'listing',[postRoutes.price]:'price','v3-monitor':'mechanism'})[live().page]||'broad';
 function selectSupplyTab(value){
  const mode=supplyTabMode();
  state.supplyTabs[mode]=value;
  closePopup();
  context.render();
  document.querySelector('[data-v3-command="supply-tab"][aria-selected="true"]')?.focus({preventScroll:true});
 }
 document.addEventListener('keydown',e=>{
  if(e.target.closest?.('[data-v3-command="supply-tab"]')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
   const tabs=listingTabsFor(supplyTabMode());
   const current=tabs.findIndex(([key])=>key===e.target.dataset.v3Value),last=tabs.length-1;
   const next=e.key==='Home'?0:e.key==='End'?last:(current+(e.key==='ArrowLeft'?last:1))%tabs.length;
   e.preventDefault();
   selectSupplyTab(tabs[next][0]);
   return;
  }
  if(e.key!=='Escape')return;
  if(popup)closePopup();
  if(live().page==='v3-medals')closeMedal();
 });
 document.addEventListener('toggle',e=>{
  if(!e.target.isConnected||!e.target.matches?.('[data-v3-transaction-validation]'))return;
  state.transactionOpen=e.target.open;
  if(state.transactionOpen)ensureTransactionValidation();
 },true);
 document.addEventListener('change',e=>{
  const field=e.target.dataset.v3Setting;if(!field)return;
  const value=e.target.type==='checkbox'?e.target.checked:e.target.value;
  if(field==='feeBasis')live().rawBasis=value;
  else if(field==='reviewControl'){if(value)state.reviewedControls.add(labReviewKey());else state.reviewedControls.delete(labReviewKey());}
  else if(field==='focus'||field==='store'){
   const band=state.bands[Number(e.target.dataset.v3Band)];band[field]=value;
   for(const p of Object.values(band.panels))p.page=0;
  }else state[field]=value;
  if(field==='split'&&!state.split)state.anchor=0;
  if(field.startsWith('lab'))state.labPage=0;
  if(field==='transactionCategory')state.transactionPage=0;
  if(field==='month'&&value&&pairSettings().right!=='monitor')state.comparison='size-post';
  const focusField=[field,e.target.dataset.v3Band];
  enter(live().page);context.render();
  [...document.querySelectorAll('[data-v3-setting]')].find(el=>el.dataset.v3Setting===focusField[0]&&el.dataset.v3Band===focusField[1])?.focus({preventScroll:true});
 });
 document.addEventListener('click',e=>{
  const medal=e.target.closest('[data-v3-medal]');
  if(medal){openMedal(medal);return;}
  const point=e.target.closest('[data-v3-point]');
  if(point){if(anchor===point&&pinned)closePopup();else openTrend(point,true);return;}
  const target=e.target.closest('[data-v3-command]');if(!target)return;
  const cmd=target.dataset.v3Command,value=target.dataset.v3Value;
  if(cmd==='journey-open'){e.preventDefault?.();openJourneyView(value);return;}
  if(cmd==='supply-tab'){selectSupplyTab(value);return;}
  if(cmd==='rate-focus'){
   state.categoryFocus=value;
   context.render();
   document.querySelector('[data-v3-command="rate-focus"][aria-pressed="true"]')?.focus({preventScroll:true});
   return;
  }
  if(cmd==='close-pop'){closePopup();return;}
  if(cmd==='retry-view'){enter(live().page,true);context.render();return;}
  if(cmd==='transaction-retry'){ensureTransactionValidation(true);return;}
  if(cmd==='compare-band'){state.controlBand=Number(value);state.anchor=state.controlBand;context.move('v3-control');return;}
  if(cmd==='lab-detail'){labDetail(labData.get(value));return;}
  if(['transactionPage','labPage'].includes(cmd))state[cmd]=Number(value);
  if(['heat-page','heat-metric','heat-group'].includes(cmd)){
   const [i,facet,name]=value.split('|'), panel=state.bands[Number(i)].panels[facet];
   if(cmd==='heat-page')panel.page=Number(name);
   else if(cmd==='heat-metric')panel.metricPage=Number(name);
   else{panel[name]=!panel[name];panel.metricPage=0;}
  }
  context.render();
 });
 for(const breakpoint of ['(min-width: 1160px)','(min-width: 1500px)']){
  matchMedia(breakpoint).addEventListener('change',()=>{if(views.has(live().page))context.render();});
 }
 return {has:id=>views.has(id),page,enter,adjacent,decorate};
}
root.USV3={install,evidenceRead,weekly,sellerDecilesDeferred};
})(window);
