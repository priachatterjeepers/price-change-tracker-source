(function() {
'use strict';
const D=window.USStoryData, M=window.Tracker, F=window.USExecutiveForecast, T=window.USExecutiveTR, R=window.USExecutiveReadout, $=id=>document.getElementById(id);
const staticExample=window.USStaticExample;
const P=[
 {name:'Pre-launch',label:'Outlook & exposure',question:'Are we on plan?',short:'Plan',when:'US · January announcement → February launch',pages:[
  ['v3-welcome','FVF rate change','','February 2030 sizing'],
  ['v3-medals','Pricing category medals','','Q1 sizing GMV and take rates'],
  ['v3-map','How we’ll track the fee change','','US analysis guide'],
  ['v3-plan','Where did we size the fee change?','','Focus × Store sizing'],
  ['v3-categories','Which categories drive the sizing?','','Blended rates by category'],
  ['v3-choose','Choose an investigation','','US analysis guide'],
  ['v3-supply','Are sellers already changing their behavior?','','Listing and asking-price signals'],
  ['scope','What did we size for the US rate change?','','Rate changes and sized opportunity'],
  ['summary','Where is the market moving today?','','FC × Store · observed summary'],
  ['outlook','Where do we stand heading into the fee change?','The proposed card should lift take rate while marketplace health stays within its normal range.','Observed pace and Q1 outlook'],
  ['q1','How does the Q1 scenario compare with sizing?','GMV and basket mix can move the opportunity before any new fees post.','Q1 sizing and forecast'],
  ['card','Which categories and price bands take the shock?','Thresholds and store schedules create materially different exposure within the same category.','Rate card exposure'],
  ['heat','Which sellers and GMV are most exposed?','A high rate move matters most where it reaches a large seller or GMV pool.','Exposure by effective fee change'],
  ['seller','Which seller cohorts need closer monitoring?','A fixed baseline seller cohort reveals whether exposure or business size drives the change.','Seller size and impact cohorts'],
  ['lead','Did sellers react to the announcement?','New listings or asking prices move before live inventory and GMV.','Announcement signals']
 ]},
 {name:'Launch validation',label:'Implementation',question:'Did the new rates land?',short:'Launch',when:'February · implementation',pages:[
  ['v3-minerva','Did the implemented rate match the card?','','Minerva implementation'],
  ['v2-rates','Did the expected fee change land?','','TR monitor · sizing, replay and observation'],
  ['land','Did the intended fee change land?','Observed gross take rate converges to proposed replay on the same transaction basket.','Replay versus observed'],
  ['gaps','Where does the replay fail to reconcile?','A few pricing categories explain most of the observed versus proposed gap.','Implementation exceptions'],
  ['model','Does the planned lift hold on recent mix?','Old versus proposed rates on the same modeled basket isolate the fee schedule effect.','TR Monitor · weekly replay']
 ]},
 {name:'Initial weeks',label:'Daily & weekly scans',question:'What changed first?',short:'Scans',when:'Launch + 21 days · early impact',pages:[
  ['v3-listing','Are sellers listing less?','','Post-launch supply response'],
  ['v3-pass-through','Are new listings shifting to higher asking prices?','','New listings by asking-price bucket'],
  ['v3-participation','Do the most exposed sellers stop transacting?','','Post-launch seller participation'],
  ['v3-outcome-detail','Where are the signals moving?','','Detailed supply to outcomes scan'],
  ['v3-control','Does the same signal appear in the comparator?','','Selected view and comparator'],
  ['v2-supply','Is supply moving where fees change most?','','Supply and listing price'],
  ['v2-outcomes','Is supply movement reaching GMV?','','Supply to outcomes'],
  ['scan','What moved in the latest scan?','A daily move earns investigation when it breaks its reference band and persists on the weekly view.','Current operating scan'],
  ['pulse','Which supply signal broke first?','Listing starts and asking price move before inventory, seller churn, or GMV.','Early warning trends'],
  ['confirm','Does the daily move persist across weeks?','A genuine shift stays visible on aligned weeks and in pre/post YoY.','Weekly confirmation']
 ]},
 {name:'Monthly reads',label:'Monthly performance',question:'What drove the gap?',short:'Monthly',when:'Monthly · performance and mechanism',pages:[
  ['v3-commercial','Are we delivering the sized iRev and iGMV?','','Monthly performance and targets'],
  ['v3-monitor','Does weaker supply flow through to GMV?','','Supply, productivity and sold price'],
  ['v3-seller-mix','Who stopped listing or changed their mix?','','Fixed seller cohorts'],
  ['v3-spend','Are sellers reallocating monetization spend?','','Promoted Listings and Store subscriptions'],
  ['v3-factors','Which factors explain the movement?','','GMV and take-rate movement'],
  ['v2-factors','What explains the movement?','','Movement by factors'],
  ['funnel','Did the early signals reach the funnel?','Supply and price move first, then GMV and FVF. Secondary monetization can respond later.','Monthly funnel'],
  ['pockets','Which pockets explain the aggregate?','The largest breakage is concentrated by category and price exposure.','Category diagnostics'],
  ['walk','What explains the gap to expected GMV and FVF?','Supply, sell-through and sold price reconcile the GMV gap. GMV and take rate reconcile FVF.','Incrementality and rate walks'],
  ['controls','Does the signal survive a comparator?','The direction holds after seasonal alignment and after varying the reference cohort.','Comparator sensitivity']
 ]},
 {name:'Elasticity',label:'Elasticity',question:'What can we reuse?',short:'Elasticity',when:'Post-launch · response and learning',pages:[
  ['v3-lab','What is the observed FVF elasticity?','','Elasticity learning lab'],
  ['v3-credibility','How credible is the estimate?','','Comparator eligibility and uncertainty'],
  ['v3-heterogeneity','Where does elasticity vary?','','Focus and Non-Focus response by price band'],
  ['v3-elasticity-detail','How do cohort comparisons change the read?','','Detailed elasticity diagnostics'],
  ['v2-elasticity','What can we carry into the next sizing?','','Estimation, confidence and triangulation'],
  ['estimate','What response did a 1% fee increase imply?','The GMV response scales with realized fee exposure after seasonality and comparator adjustment.','Observed and supply based elasticity'],
  ['maturity','Is the estimate stable enough to reuse?','The estimate converges as months mature and survives a replay denominator check.','Monthly stability'],
  ['hetero','Where does elasticity differ by price?','A portfolio value can hide material response differences by category and price band.','Category × price band elasticity']
 ]}
];
const order=P.flatMap((phase,p)=>phase.pages.map(([id,title,hyp,evidence],n)=>({id,title,hyp,evidence,p,n})))
 .filter(page=>!staticExample||page.id.startsWith('v3-'));
const pageMap=new Map(order.map(p=>[p.id,p]));
const businessToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const futureLimit=businessToday();
const milestoneKey='us-fvf-confirmed-milestones';
function milestones(){
 try{
  const map=JSON.parse(localStorage.getItem(milestoneKey)||'{}');
  return Object.fromEntries(['announcement','launch'].filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(map[k]||'')).map(k=>[k,map[k]]));
 }catch{return {};}
}
function persistMilestones(dates){
 try{localStorage.setItem(milestoneKey,JSON.stringify({announcement:dates.announcement,launch:dates.launch}));}catch{}
}
const liveEnd=D.add(futureLimit,-1), projectHorizon='2030-03-31', defaultStart='2029-09-01';
const plannedAnnouncement='2030-01-01',plannedLaunch='2030-02-01';
const demoRequested=!staticExample&&new URLSearchParams(location.search).has('demo');
const state={page:demoRequested?'scope':'v3-welcome',mode:demoRequested?'demo':'live',metric:{},example:Boolean(staticExample),
 dates:{start:defaultStart,announcement:'',launch:'',end:staticExample?.asOf||liveEnd,...(staticExample?{}:milestones())},endPinned:Boolean(staticExample),split:'',splitValues:[],reviewed:false,filters:{},
 scope:'',segment:'',band:'',marketFocus:'',marketBand:'',control:'SP',model:null,live:null,exec:null,manualLive:false,upload:[],launchScope:'',uploadStatus:'',rawImport:null,rawBasis:'',rawRateRows:[],rawBusy:false,rawError:'',rawDetail:'category',
 busy:false,autoBusy:false,liveError:'',modelError:'',lastRefresh:0,sellerBusy:false,seller:null,sellerError:'',trPath:[],trAxis:'',trView:'hierarchy',scanGrain:'daily',status:'',launchRead:'hdm',mobile:'evidence',table:0,grain:'daily',style:'yoy',walk:'gmv'};
const demoLaunch=D.demoLaunch(), demoExposure=D.demoExposure();
const methodLinks={
 scope:'#v3-map',
 card:'#v3-map',
 estimate:'#v3-map'
};
const colors=['#7ce3ce','#9bb5f1','#f1c28b','#e795b7'];
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const compact=Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
const fmt=(x,k='num',signed=false)=>{
 if(!D.finite(x))return '—';
 const lead=x<0?'−':signed&&x>0?'+':'',v=Math.abs(x);
 const s={rate:()=> (v*100).toFixed(2)+'%',yoy:()=> (v*100).toFixed(1)+'%',pp:()=> (v*100).toFixed(1)+' pp',
  bps:()=>v.toFixed(1)+' bp',usd:()=>'$'+compact.format(v),num:()=>compact.format(v),elastic:()=>v.toFixed(2)}[k];
 return lead+(s||(()=>compact.format(v)))();
};
const action=(text,cmd,arg='',cls='small-action')=>`<button class="${cls}" type="button" data-action="${safe(cmd)}" data-value="${safe(arg)}">${safe(text)}</button>`;
const opts=(id,label,options,selected)=>`<select aria-label="${safe(label)}" data-setting="${id}" title="${safe(label)}">${options.map(o=>{const [k,v]=Array.isArray(o)?o:[o,o];return `<option value="${safe(k)}"${k===selected?' selected':''}>${safe(v)}</option>`;}).join('')}</select>`;
const metrics=(page,ids,fallback)=>opts('metric','Metric',ids.map(id=>[id,D.fields[id][0]]),state.metric[page]||fallback||ids[0]);
const table=(headers,rows)=>`<table class="data-table"><thead><tr>${headers.map(h=>`<th scope="col">${safe(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((value,i)=>{
 const c=typeof value==='object'&&value!==null?value:{value};
 const shade=D.finite(c.shade)?` style="--strength:${Math.round(Math.min(54,Math.abs(c.shade)))}%;--heat:${c.shade<0?'#b55675':'#58ab96'}"`:'';
 return i===0?`<th scope="row">${c.html||safe(c.value)}</th>`:`<td class="${c.shade?'heat ':''}${c.tone||''}"${shade}>${safe(c.value)}</td>`;
 }).join('')+'</tr>').join('')}</tbody></table>`;
const stat=(label,value)=>`<div class="stat"><b>${safe(value)}</b><span>${safe(label)}</span></div>`;
const statBand=rows=>`<div class="stat-band">${rows.map(([a,b])=>stat(a,b)).join('')}</div>`;
const empty=(title,message,button='')=>`<div class="empty"><h3>${safe(title)}</h3><p>${safe(message)}</p>${button}</div>`;
const values=(metric,range,grain,override={})=>{
 if(!range||range[0]>range[1])return [];
 const scope=override.scope??state.scope,segment=override.segment??state.marketFocus;
 return state.mode==='demo'?D.demoSeries(metric,...range,grain,scope,segment,override.control||state.control,override.band??state.marketBand):
  D.liveMetric(state.live,metric,...range,grain);
};
const one=(metric,range,override)=>values(metric,range,'period',override)[0];
const dateRange=()=>state.mode==='demo'?D.demoDates:state.dates;
const isDemo=()=>state.mode==='demo';
const reviewed=()=>isDemo()||Boolean(state.live?.split&&state.reviewed);
const marketIds=['new_item_count','item_count','ended_item_count','listing_price','new_price','ended_price','live_sellers','new_sellers','churn_sellers'];
const funnelIds=['gmv','new_item_count','item_count','si','asp','listing_price','gross_fee','net_fee','gross_tr','ads','subs'];
const launchRows=()=>isDemo()?demoLaunch:state.upload;
const exposureRows=()=>isDemo()?demoExposure:D.candidateRows(state.model);
const chartLine=(points,series,unit,config={})=>({type:'line',points,series,unit,...config});
const chartBar=(labels,series,unit)=>({type:'bar',points:labels.map(date=>({date})),series,unit});
const chartWalk=(rows,unit)=>({type:'walk',points:rows.map(([date,value])=>({date,value})),series:[{key:'value',name:'Bridge',color:colors[0]}],unit});
const series=(key,name,color=colors[0],dashed=false)=>({key,name,color,dashed});
function groupRows(rows, key){
 const groups=new Map();
 for(const row of rows){
  const value=row[key];
  if(!groups.has(value))groups.set(value,[]);
  groups.get(value).push(row);
 }
 return groups;
}
function paged(rows,count=5) {
 const total=Math.max(1,Math.ceil(rows.length/count)),n=Math.min(total-1,state.table);
 return {rows:rows.slice(n*count,(n+1)*count),buttons:total>1?`<div class="pager">${n>0?action('←','table',n-1):''} <span>${n+1} / ${total}</span> ${n<total-1?action('→','table',n+1):''}</div>`:''};
}
function periodCaption(range){
 return range?range[0]+' to '+range[1]:'Dates pending';
}
function unavailable(metric, range, fallback='Load evidence for this window in Evidence settings.') {
 if(D.availability[metric]&&!isDemo())return empty('Source needed',D.availability[metric]);
 if(!range)return empty('Window pending','Confirm the event date and load the matching dates.',action('Evidence settings','sources'));
 return empty('Observations pending',fallback,action('Evidence settings','sources'));
}
const BASE_SIZING={};
function toBps(rate){return D.finite(rate)?rate*10000:null;}
function eventDates(){
 return [{date:state.dates.announcement||plannedAnnouncement,label:state.dates.announcement?'Announcement':'Jan announcement · planned'},
  {date:state.dates.launch||plannedLaunch,label:state.dates.launch?'Launch':'Feb launch · planned'}];
}
function executiveTimeline(metric,scoped=false,scenarioLaunch=state.dates.launch){
 if(!F?.monthlyTimeline)return {points:[],latest:null};
 const scopedCut=scoped&&(Object.keys(state.filters).length||state.live?.split);
 const replay=metric==='gross_tr'&&!scopedCut?readTR():null,rate=replay?.forecast;
 return F.monthlyTimeline(scoped?(state.live||state.exec):(state.exec||state.live),metric,{
  start:state.dates.start,end:state.dates.end,horizon:projectHorizon,announcement:state.dates.announcement,
  launch:scenarioLaunch,rateContext:rate?{old:rate.old,proposed:rate.proposed,weeks:replay.weeks.length,
   start:replay.start,end:replay.through}:null});
}
function trendPlot(rows,metric,extra={}){
 return rows?.some(p=>[p.actual,p.tyMtd,p.ly,p.projected,p.ty,p.forecast].some(D.finite))?
  chartLine(rows,[series('actual','Observed TY'),series('tyMtd','TY month to date',colors[0]),series('ly','LY',colors[1]),series('projected','TY baseline forecast',colors[2],true),
    ...(extra.model? [series('proposedTr','Proposed replay · 12 weeks',colors[3],true)]:[])],
   D.fields[metric][1],{events:eventDates()}):null;
}
function latestPoint(metric,payload=state.exec||state.live){
 if(!payload)return null;
 return D.liveMetric(payload,metric,state.dates.start,state.dates.end,'daily').findLast(x=>D.finite(x.ty))||null;
}
let trCache=null;
function readTR(path=[],axis){
 if(!T||!state.model)return null;
 const key=JSON.stringify([path,axis,state.dates.end]);
 if(trCache?.payload!==state.model)trCache={payload:state.model,rows:new Map()};
 const data=trCache.rows;
 if(!data.has(key)){
  if(data.size>=18)data.delete(data.keys().next().value);
  data.set(key,T.analyze(state.model,{asOf:state.dates.end,path,nextAxis:axis,maxWeeks:12}));
 }
 return data.get(key);
}
function executiveTR(){
 const selectedAxis=state.trAxis===''?undefined:Number(state.trAxis);
 return readTR(state.trPath,selectedAxis);
}
function moduleSizing(){
 return F?.SIZING||BASE_SIZING;
}
function execForecast(){
 const after=state.dates.launch||plannedLaunch;
 const market=executiveTimeline('gmv',false,after),sizing=moduleSizing();
 const basis=sizing.gmv??sizing.feeBasisGmv??BASE_SIZING.gmv;
 const lift=D.yoy(sizing.proposedRate,sizing.oldRate)!==null?sizing.proposedRate-sizing.oldRate:BASE_SIZING.lift;
 const tr=executiveTR();
 const scenarioTr=readTR()||tr;
 const q1=(market.points||[]).filter(p=>p.date>='2030-01-01'&&p.date<='2030-03-31');
 const periods=q1.filter(p=>p.date.slice(0,7)>=after.slice(0,7));
 const sumLy=D.sum(q1.map(p=>p.ly)),postLy=D.sum(periods.map(p=>p.postLaunchLy));
 const forecastTy=D.sum(periods.map(p=>p.projectedPostLaunchGmv));
 const seasonalWeight=D.ratio(postLy,sumLy),growth=D.ratio(forecastTy,postLy);
 const refGmv=D.finite(seasonalWeight)?basis*seasonalWeight:null;
 const paceGmv=D.finite(refGmv)&&D.finite(growth)?refGmv*growth:null;
 const ref=D.finite(refGmv)?refGmv*lift:null;
 const projected=D.finite(paceGmv)?paceGmv*lift:null;
 const projectedTotal=D.finite(paceGmv)&&D.finite(sizing.proposedRate)?paceGmv*sizing.proposedRate:null;
 const volume=D.finite(projected)&&D.finite(ref)?projected-ref:null;
 const runRate=scenarioTr?.forecast?.lift;
 // The installed historical replay and workbook have independent provenance. Show
 // the replacement-rate case as sensitivity using the same projected sizing GMV.
 const rateSensitivity=D.finite(paceGmv)&&D.finite(runRate)?paceGmv*(runRate-lift):null;
 return {market,tr:scenarioTr,basis,lift,ref,projected,projectedTotal,volume,rateSensitivity,
  allIn:D.finite(projected)&&D.finite(rateSensitivity)?projected+rateSensitivity:null,seasonalWeight,refGmv,paceGmv,
  growth,start:after,assumption:!state.dates.launch};
}
function timelineMeta(t){
 return t.baseline?.pairedWeeks?t.baseline.pairedWeeks+' matched complete weeks':
  t.coverage?.weeks?t.coverage.weeks+' matched complete weeks':
  (t.baselineWeeks||t.weeks)?(t.baselineWeeks||t.weeks)+' matched complete weeks':'Recent matched baseline';
}
function markedChart(t,metric,model){
 const rows=(t.points||[]).map(p=>({...p,actual:p.actual??p.ty,projected:p.projected??p.forecast,
  proposedTr:model&&p.date>=(state.dates.launch||plannedLaunch).slice(0,7)+'-01'?model.proposed:null}));
 return trendPlot(rows,metric,{model});
}
function pageExecutive(){
 const metric=state.metric.scope||'gmv', t=executiveTimeline(metric), data=execForecast();
 const n=latestPoint('gmv'), r=latestPoint('gross_tr'), projected=data.projected;
 const first=state.autoBusy&&!state.exec, status=first?'Loading live evidence':state.liveError?'HDM load needs attention':
  n?'Observed and forecast evidence':'Awaiting observed data';
 const labels=[
  ['Daily GMV'+(n?' · '+n.date.slice(5):'')+(D.finite(n?.yoy)?' · '+fmt(n.yoy,'yoy',true)+' YoY':''),fmt(n?.ty,'usd')],
  ['Observed gross variable TR'+(r?' · '+r.date.slice(5):''),fmt(r?.ty,'rate')],
  ['Post-launch Q1 gross variable scenario',fmt(projected,'usd',true)]
 ];
 return {source:status,controls:metrics('scope',['gmv','gross_tr','new_item_count'],metric)+action('Readout','readout'),
  html:statBand(labels),plot:markedChart(t,metric,metric==='gross_tr'?data.tr?.forecast:null),
  footer:'US revenue rollup, excluding SP · '+timelineMeta(t)+'. MTD points are partial.',
  head:projected!==null?'Q1 outlook '+fmt(projected,'usd',true):'Start with sizing, then read the pace',
  copy:(D.finite(projected)?fmt(data.volume,'usd',true)+' versus the launch-weighted sizing baseline from GMV pacing. ':'')+
   'Q1 2029 sizing: '+fmt(data.lift*10000,'bps',true)+' gross variable, with Non-Focus contributing to the modeled lift.',
  conf:status,why:state.liveError||(n?'GMV through '+n.date+'. The forecast uses LY seasonality and recent TY/LY · '+(data.assumption?'February start assumed.':'confirmed launch date applied.'):'The tracker opens live data automatically.'),
  next:'q1',nextLabel:'Open the Q1 forecast bridge',
  link:'Open approved sizing context ↗'};
}
function pageQ1(){
 const data=execForecast(),sizing=moduleSizing(), original=sizing.variable??sizing.variableLift??BASE_SIZING.variable;
 if(isDemo())return {...pageScope(),next:'card',nextLabel:'Find the largest proposed changes'};
 const rows=[
  ['Q1 2029 workbook · full quarter',fmt(data.basis,'usd'),fmt(data.lift*10000,'bps',true),fmt(original,'usd',true)],
  ['Launch-weighted baseline',fmt(data.refGmv,'usd'),fmt(data.lift*10000,'bps',true),fmt(data.ref,'usd',true)],
  ['Expected on latest GMV pace',fmt(data.paceGmv,'usd'),fmt(data.lift*10000,'bps',true),fmt(data.projected,'usd',true)],
  ['GMV pacing deviation','—','—',fmt(data.volume,'usd',true)],
  ['Recent replay lift sensitivity','—',fmt(toBps(data.tr?.forecast?.lift),'bps',true),fmt(data.rateSensitivity,'usd',true)]
 ];
 const lastActual=latestPoint('gross_fee');
 const observedRange=state.dates.launch&&lastActual?.date>=state.dates.launch?
  [state.dates.launch,lastActual.date]:null;
 const observed=observedRange?
  D.liveMetric(state.exec||state.live,'gross_fee',...observedRange,'period')[0]?.ty:null;
 return {source:'Sizing and modeled outlook',html:table(['Scenario or driver','Fee basis GMV','Card lift','Gross variable FVF'],rows),
  footer:'The illustrative sizing deck figure is an annualized net iRev scenario. This table models gross variable fees for Q1.',
  head:D.finite(data.volume)?fmt(data.volume,'usd',true)+' volume effect':'Track the variance against the workbook',
  copy:'Allocate the workbook basket by matched LY GMV share after launch. Apply the latest TY/LY pace, then carry the workbook fee lift. The recent modeled lift is a separate sensitivity.',
  conf:D.finite(data.projected)?'Scenario · allocation and pace':'Projection pending',
  why:(data.assumption?'February 1 scenario start. ':'Confirmed launch window. ')+
   'Total gross variable fee scenario '+fmt(data.projectedTotal,'usd')+'; gross posted since launch '+fmt(observed,'usd')+
   (D.finite(observed)?' through '+observedRange[1]+'. ':'. ')+'US HDM pace is a proxy for the workbook basket.',
  next:'card',nextLabel:'See category and price exposure'};
}
function pageCurrentTimeline(id,forced){
 const ids=forced?['gross_tr']:id==='lead'?marketIds:funnelIds;
 const metric=forced||state.metric[id]||(id==='lead'?'new_item_count':'gmv');
 const t=executiveTimeline(metric,true), n=latestPoint(metric,state.live||state.exec);
 const tr=forced&&!Object.keys(state.filters).length&&!state.live?.split?readTR()?.forecast:null;
 const plot=markedChart(t,metric,tr);
 const forecast=(t.points||[]).find(p=>p.date==='2030-03-01');
 const field=D.fields[metric], launch=id==='land'||id==='gaps';
 let body=plot?statBand([['Latest day · '+(n?.date||'pending'),fmt(n?.ty,field[1])],
  [field[1]==='rate'?'Latest vs LY':'Latest daily YoY',field[1]==='rate'?fmt(n?.yoy,'yoy',true):fmt(n?.yoy,'yoy',true)],
  [launch?'Proposed TR · 12-week basket':'March TY baseline',fmt(launch?tr?.proposed:forecast?.projected??forecast?.forecast,field[1])]]):
  unavailable(metric,[state.dates.start,state.dates.end],state.liveError||'Live observations are loading or waiting on coverage.');
 const next=({lead:'scan',funnel:'pockets',land:'model',gaps:'model'})[id];
 const head=launch?'Establish today’s take-rate baseline':id==='lead'?'Read normal movement before announcement':'Follow the funnel into Q1';
 return {source:state.live||state.exec?'Live HDM and baseline projection':'Awaiting HDM',
  controls:launch?(state.rawImport?action('Minerva check','launch-minerva'):minervaActions()):marketControls(id,metric,ids),html:body,plot,
  footer:'Jan and Feb markers show planned milestones until their dates are confirmed. Future TY is projected from LY.',
  head,copy:launch?'The current gross variable take rate provides context. Import Minerva for a same-basket actual versus proposed reconciliation.':
   'Use the observed series through the source date and compare Jan–Mar with the seasonal baseline as actuals arrive.',
  conf:n?'Observed through '+n.date:'Awaiting coverage',
  why:state.liveError||timelineMeta(t)+'. A projected baseline does not measure the fee effect.',
  next,nextLabel:launch?'Inspect the old and proposed replay hierarchy':id==='lead'?'Open the operating scan':'Find pockets behind the total'};
}
const scanMetrics=['gmv','gross_tr','net_fee','new_item_count','item_count','ended_item_count'];
function scanRows(grain){
 const payload=state.live||state.exec;
 if(!payload)return [];
 return scanMetrics.map(metric=>{
  const points=D.liveMetric(payload,metric,state.dates.start,state.dates.end,grain)
   .filter(p=>!p.partial&&D.finite(p.ty));
  const latest=points.at(-1), previous=points.filter(p=>D.finite(p.yoy)).slice(0,D.finite(latest?.yoy)?-1:undefined);
  const end=latest&&grain==='weekly'?D.add(latest.date,6):latest?.date;
  const flag=latest&&D.signal([latest],previous.slice(grain==='weekly'?-12:-56),grain==='weekly'?8:14);
  const status=!latest?'Awaiting metric':!D.finite(latest.yoy)?'LY gap':flag?.outliers.length?'Outside band':
    D.finite(flag?.limit)?'Within band':'Low baseline coverage';
  return {...latest,period:latest?.date,end,metric,grain,status,source:payload.sizingScope?'HDM · US revenue rollup, SP excluded':'HDM · '+(Object.values(state.filters).flat().join(', ')||'US listing sites')+(payload.split?' excluding selected comparator':''),flag};
 });
}
function pageScan(id){
 if(isDemo())return pageTrend('pulse');
 const grain=id==='confirm'?'weekly':id==='pulse'?'daily':state.scanGrain;
 const rows=scanRows(grain),week=scanRows('weekly'),hit=rows.filter(r=>r.status==='Outside band');
 const html=rows.length?table(['Metric','Latest through','TY','YoY','Check'],rows.map(r=>{
  const weekly=week.find(w=>w.metric===r.metric);
  const name={html:action(D.fields[r.metric][0],'scan-metric',r.metric,'table-action')};
  return [name,r.end||'—',fmt(r.ty,D.fields[r.metric][1]),fmt(r.yoy,'yoy',true),
   {value:r.status==='Outside band'&&grain==='daily'&&weekly?.status==='Outside band'&&Math.sign(r.yoy-r.flag.center)===Math.sign(weekly.yoy-weekly.flag.center)?'Daily + weekly flag':r.status,tone:r.status==='Outside band'?'bad':''}];
 })):empty('Waiting for the first live refresh',state.liveError||'The tracker loads HDM as it opens.',action('Refresh evidence','refresh'));
 return {source:'US HDM · observed scan',controls:opts('scan-grain','Scan frequency',[['daily','Daily'],['weekly','Weekly']],grain)+action('Readout','readout'),
  html,footer:(rows[0]?.source||'US HDM')+' · Calendar LY. Weekly labels through Saturday. Rolling signal bands.',
  head:rows.length?(hit.length?hit.length+' '+(grain==='daily'?'daily':'weekly')+' flags to review':'No material flags in the latest read'):'Waiting for current observations',
  copy:'Start with signals that repeat across time grains. Select a metric to inspect the longer observed and projected timeline.',
  conf:rows.some(r=>r.status==='Within band'||r.status==='Outside band')?'Historical signal band':'Coverage pending',
  why:'Daily uses 14 or more matched days. Weekly uses at least eight weeks. Both require a 2.5 pp floor.',
  next:'funnel',nextLabel:'Follow the signal into monthly performance'};
}
function observedMinerva(path){
 if(!state.rawImport)return null;
 const rows=D.resolvedMinerva(state.rawImport.rows,state.rawRateRows,state.rawBasis);
 const matches=r=>path.every(([axis,,label])=>{
  if(axis===1)return r.category===label;
  if(axis===3)return r.store===label;
  if(axis===4)return r.condition===label;
  if(axis===5&&D.finite(r.unitValue)){
   const x=r.unitValue;
   return (x<=10?'≤ $10':x<=150?'$10–150':x<=1000?'$150–1,000':x<=2500?'$1,000–2,500':
    x<=5000?'$2,500–5,000':x<=7500?'$5,000–7,500':x<=10000?'$7,500–10,000':x<15000?'$10,000–<15,000':'≥ $15,000')===label;
  }
  return false;
 });
 const eligible=rows.filter(r=>matches(r)&&finite2(r.actual,r.old,r.proposed));
 if(!eligible.length)return null;
 const rate=D.launchRates(eligible);
 return {...rate,n:eligible.length,from:eligible.map(r=>r.date).sort()[0],through:eligible.map(r=>r.date).sort().at(-1)};
}
function pageExecutiveTR(){
 const t=executiveTR(), axes=t?.axes||[];
 const effective=state.trAxis===''?String(t?.children?.[0]?.axis??axes[0]?.axis??''):state.trAxis;
 const controls=(axes.length?opts('tr-axis','Drill level',axes.map(a=>[String(a.axis),a.label]),effective):'')+
  opts('tr-view','Rate view',[['hierarchy','Hierarchy & effects'],['trend','12-week benchmark'],['validation','Matched actuals']],state.trView);
 const prefix=state.trPath.length?action('↑ Parent','tr-up')+action('US total','tr-root'):'';
 if(!t?.forecast||!t.weeks?.length)return {source:'TR Monitor · candidate',controls:action('Refresh evidence','refresh'),
  html:empty('Weekly replay pending',state.modelError||t?.reason||'The last 12 complete stored weeks are loaded when the tracker opens.'),
  head:'Establish the common priced basket',copy:'The stored replay preserves the source calendar and compares old and proposed rates on common priced GMV.',
  conf:'Pending model coverage',why:'Any missing weeks reduce the usable window.',next:'land',nextLabel:'Open Minerva validation'};
 const kids=paged(t.children||[],4);
 const b=t.bridge||{};
 const topline=statBand([['Old schedule · replay',fmt(t.forecast.old,'rate')],['Proposed · replay',fmt(t.forecast.proposed,'rate')],
  ['Policy lift',fmt(toBps(t.forecast.lift),'bps',true)]]);
 let html=topline+
  (kids.rows.length?table(['Drill into','Old','Proposed','Mix effect','Card effect'],kids.rows.map(c=>[
   {html:action(c.label,'tr-child',JSON.stringify([c.axis,c.code,c.label]),'table-action')},fmt(c.forecast?.old,'rate'),
   fmt(c.forecast?.proposed,'rate'),fmt(toBps(c.bridge?.mix),'bps',true),fmt(toBps(c.bridge?.rate),'bps',true)])):
   table(['Week','Old','Proposed','Lift'],t.weeks.slice(-4).map(w=>[w.week,fmt(w.old,'rate'),fmt(w.proposed,'rate'),fmt(toBps(w.lift),'bps',true)])));
 let plot=null;
 if(state.trView==='trend'){
  html=topline;
  plot=chartLine(t.weeks,[series('old','Old card',colors[1]),series('proposed','Proposed card',colors[0],true)],'rate');
 }
 if(state.trView==='validation'){
  const matched=observedMinerva(state.trPath);
  html=matched?statBand([['Observed · matched Minerva',fmt(matched.actual,'rate')],['Proposed · same lines',fmt(matched.proposed,'rate')],
   ['Observed − proposed',fmt(matched.gap,'bps',true)]])+table(['Export range','Paired lines','Line item value'],
    [[matched.from+' to '+matched.through,fmt(matched.n),fmt(matched.gmv,'usd')]]):
   empty('No paired actuals for this cut','Import Minerva and select a pricing category, Store status, condition, or price band. The candidate’s pricing ID is a workbook mapping ID.',
    action('Open launch validation','page','land'));
 }
 const path=state.trPath.map(p=>p[2]).join(' › ');
 return {source:'TR Monitor · '+t.weeks.length+' complete weeks',controls:prefix+controls,html,plot,extra:state.trView==='hierarchy'?kids.buttons:'',
  footer:(path?path+' · ':'US total · ')+(t.weekBasis||'Stored calendar')+' · through '+(t.through||'unknown')+'.',
  head:t.weeks.length+'-week rate forecast · '+fmt(t.forecast.proposed,'rate'),
  copy:'From reference to recent basket: '+fmt(toBps(b.mix),'bps',true)+' from mix and tier movement on the old card, then '+fmt(toBps(b.rate),'bps',true)+' from the card on the same recent basket.',
  conf:'Modeled candidate · '+fmt(t.forecast.coverage,'yoy')+' priced coverage',
  why:'Comparable cells cover '+fmt(b.currentCoverage,'yoy')+' of recent priced GMV. The matched-actuals view uses imported Minerva only.',
  next:'land',nextLabel:'Compare with observed take rate'};
}

const sellerBaseline={pre_start:'2029-11-01',pre_end:'2029-11-28'};
function pageSellers(){
 if(isDemo())return {...pageHeat(),next:'lead',nextLabel:'See the announcement timeline'};
 const seller=state.seller,summary=seller?.summary,all=seller?.rows||[];
 const size=state.sellerSize||'';
 const rows=all.filter(r=>!size||r.seller_size===size).sort((a,b)=>b.baseline_gmv-a.baseline_gmv);
 const p=paged(rows,5);
 const html=rows.length?table(['Seller size / expected change','Sellers','Baseline GMV','Expected lift','Recent GMV YoY'],p.rows.map(r=>[
  r.seller_size+' / '+r.shock_band,fmt(r.seller_count),fmt(r.baseline_gmv,'usd'),fmt(r.expected_lift,'usd',true),
  fmt(D.yoy(r.recent_gmv,r.prior_year_gmv),'yoy',true)])):
  empty(state.sellerBusy?'Loading seller cohorts':'Seller cut pending',state.sellerError||
   'Size and exposure are fixed using November 1–28. The comparison uses the latest complete week and matched LY.',
   state.sellerBusy?'':action('Load seller scan','seller-refresh'));
 const settings=seller?.settings||sellerBaseline;
 return {source:'US seller cohort · ZIP checkout logic',controls:opts('seller-size','Seller size rank',
  [['','All seller sizes'],...new Set(all.map(r=>r.seller_size))],size)+action('Refresh','seller-refresh'),
  html,extra:p.buttons,footer:'Baseline '+settings.pre_start+' to '+settings.pre_end+
  (settings.recent_start?' · recent '+settings.recent_start+' to '+settings.recent_end:'')+'. US listing sites 0/100, excluding SP and Live.',
  head:summary?fmt(summary.expected_lift,'usd',true)+' on the baseline basket':'Size the exposure before judging response',
  copy:summary?fmt(summary.seller_count)+' sellers in the fixed cohort. Check where exposure and recent GMV movement concentrate.':
   'Start with the largest exposed seller pools. Listing lifecycle requires a separate feed.',
  conf:summary?fmt(summary.pricing_coverage,'yoy')+' of baseline plan GMV repriced':'Awaiting seller coverage',
  why:summary?(seller?.warnings?.find(w=>/missing source days|Under 90%/.test(w))||'Paired checkout replay. Recent movement covers the fixed cohort.'):
   'Movement requires matched date coverage. Estimated gross variable lift comes from the rate card.',
  next:'lead',nextLabel:'Read the announcement timeline'};
}

function pageScope(){
 if(!isDemo())return pageExecutive();
 return {source:'US sizing deck',html:statBand([['Annualized net iRev','illustrative sizing'],['FC net iRev','illustrative sizing'],['Non-FC net iRev','illustrative sizing']]),
  plot:chartBar(['FC','Non-FC'],[{name:'Gross before elasticity',values:[46,233],color:colors[1]},
   {name:'Net after elasticity and ads',values:[37,176],color:colors[0]}],'usdM'),
  footer:'US Q1 2029 sizing ×4, Store and No Store, SP excluded. Rounded segments. Annualized run rate.',
  head:'Start with Non-FC',copy:'The sizing points to a broader Non-FC lift. The FC average can hide sharper changes such as cell phones.',
  conf:'Planning evidence',why:'Sizing sets expectations. Announced schedules and launch results still need reconciliation.',
  next:'card',nextLabel:'Find the biggest fee changes',link:'Open sizing slide ↗'};
}
const examples=[
 ['Cell phones','FC','Store +17.6% rel.','No Store +8.8% rel.'],
 ['Parts & accessories','FC','Store first tier steady','Tier thresholds matter'],
 ['Coins, cards, watches','FC','Limited or zero lift','Compare schedule tiers'],
 ['Core schedules','Non-FC','Store 12.7 → 14.5%','Several categories'],
 ['Consumer electronics','Non-FC','New rises','Non-New near flat']
];
function rateGroup(rows,key){
 const keys=[...new Set(rows.map(r=>r[key]))];
 return keys.map(label=>{const bag=rows.filter(r=>r[key]===label),gmv=D.sum(bag.map(r=>r.gmv));
  return {label,gmv,old:D.ratio(D.sum(bag.map(r=>r.old)),gmv),proposed:D.ratio(D.sum(bag.map(r=>r.proposed)),gmv)};});
}
function pageSizingCards(){
 const s=F.SIZING, key=state.band==='price'?'bands':state.band==='focus'?'focus':'categories';
 const segment=key==='categories'?state.segment:'';
 const rows=s[key].filter(r=>!segment||r.segment===segment).slice().sort((a,b)=>b.lift-a.lift);
 const p=paged(rows,5),first=rows[0];
 const controls=opts('rate-cut','Sizing cut',[['category','Pricing category'],['price','Price band'],['focus','Focus status']],state.band||'category')+
  (key==='categories'?opts('segment','Focus status',[['','All focus groups'],'FC','Non-FC'],segment):'')+action('Recent rate drill','page','model');
 return {source:'Q1 2029 sizing workbook',controls,extra:p.buttons,
  html:table([key==='bands'?'Price band':key==='focus'?'Focus group':'Pricing category','Old TR','Proposed','Δ bp','Incremental FVF','GMV share'],
   p.rows.map(r=>[r.label,fmt(r.oldRate,'rate'),fmt(r.proposedRate,'rate'),fmt(r.bps,'bps',true),fmt(r.lift,'usd',true),fmt(D.ratio(r.gmv,s.feeBasisGmv),'yoy')])),
  footer:'Weighted rates on the Q1 2029 fee-basis GMV. Share uses the full sizing basket. Gross variable FVF.',
  head:first?first.label+' leads this sizing view':'Use the original sizing basket',
  copy:first?fmt(first.lift,'usd',true)+' of same-basket lift. Compare the category mix with the latest 12-week replay.':
   'Switch to the rate hierarchy for the current replay and matched Minerva evidence.',
  conf:'Workbook sizing',why:'Old and proposed schedules are applied to the identical sizing basket. Values exclude per-order fees.',
  next:'seller',nextLabel:'See which seller cohorts carry the change'};
}
function pageCard(){
 if(!isDemo()&&F?.SIZING)return pageSizingCards();
 const rows=exposureRows().filter(r=>!state.segment||r.segment===state.segment);
 const by=state.band==='price'?'band':state.band==='focus'?'segment':'category';
 const cuts=rateGroup(rows,by).sort((a,b)=>b.gmv-a.gmv),total=D.sum(rows.map(r=>r.gmv)),pager=paged(cuts);
 const controls=opts('rate-cut','Exposure cut',[['category','Category'],['price','Price band'],['focus','Focus status']],state.band||'category')+
  opts('segment','Focus status',[['','All focus groups'],'FC','Non-FC'],state.segment);
 const show=c=>finite2(c.old,c.proposed)?(c.proposed-c.old)*10000:null;
 const largest=[...cuts].filter(c=>D.finite(show(c))).sort((a,b)=>Math.abs(show(b))-Math.abs(show(a)))[0];
 return {source:isDemo()?'Synthetic exposure':state.model?'TR Monitor candidate':'US sizing deck',controls,
  html:cuts.length?table([by==='band'?'Price band':by==='segment'?'Focus':'Category','Old TR','Proposed TR','Δ bp','GMV share'],pager.rows.map(c=>[
   by==='category'&&(isDemo()||state.live?.catalog?.category_group?.includes(c.label))?{html:action(c.label,'card-scope',c.label,'table-action')}:c.label,
   fmt(c.old,'rate'),fmt(c.proposed,'rate'),{value:fmt(show(c),'bps',true),shade:(show(c)||0)/3},fmt(D.ratio(c.gmv,total),'yoy')])):
   table(['Example','Focus','Fee movement','Scope'],examples.filter(x=>!state.segment||x[1]===state.segment)),
  extra:cuts.length?pager.buttons:action('Load TR Monitor','sources'),
  footer:rows.length?(isDemo()?'Illustrative old and proposed rates, weighted by priced GMV.':modelBasis()):'Selected fee schedule examples. Category and price band shares are available from TR Monitor.',
  head:largest?largest.label+' has the largest shown move':'Watch thresholds and exceptions',
  copy:largest?fmt(show(largest),'bps',true)+' versus old on the same priced basket. Check whether that change reaches much of the business.':'FC protection and Non-FC breadth can coexist. Check mix and tier boundaries before reading lift.',
  conf:rows.length?'Modeled exposure':'Planning evidence',why:'Weighted replay shows fee exposure on a basket. It does not measure seller response.',
  next:'heat',nextLabel:'Size the exposed seller and GMV pools',link:rows.length?'':'Open rate schedule ↗'};
}
function pageHeat(){
 const rows=exposureRows().filter(r=>!state.segment||r.segment===state.segment);
 const bands=[['Fee cut',-Infinity,-.01],['Flat',-.01,.01],['Up to +50 bp',.01,50.0001],['+50 to +100 bp',50.0001,100.0001],['Above +100 bp',100.0001,Infinity]];
 const usable=rows.filter(r=>r.gmv>0&&finite2(r.old,r.proposed)),total=D.sum(usable.map(r=>r.gmv));
 const sellerTotal=D.sum(usable.map(r=>r.sellers));
 const cuts=bands.map(([label,a,b])=>{
  const population=usable.filter(r=>{const x=(r.proposed-r.old)/r.gmv*10000;return x>=a&&x<b;});
  const gmv=population.length?D.sum(population.map(r=>r.gmv)):0;
  const sellers=D.finite(sellerTotal)?(population.length?D.sum(population.map(r=>r.sellers)):0):null;
  return [label,sellers,D.ratio(sellers,sellerTotal),gmv,D.ratio(gmv,total)];
 });
 const largest=[...cuts].sort((a,b)=>b[3]-a[3])[0];
 const shade=x=>({value:fmt(x,'yoy'),shade:D.finite(x)?x*90:null});
 const controls=opts('segment','Focus status',[['','All focus groups'],'FC','Non-FC'],state.segment);
 return {source:isDemo()?'Synthetic exposure':state.model?'TR Monitor candidate':'Source needed',controls,
  html:usable.length?table(['Fee change','Sellers','Seller share','Priced GMV','GMV share'],
   cuts.map(([label,sellers,sellerShare,gmv,share])=>[label,fmt(sellers),shade(sellerShare),fmt(gmv,'usd'),shade(share)])):
   empty('Exposure not loaded','Load TR Monitor for priced GMV by shock. Live seller exposure needs a distinct seller cohort file.',action('Evidence settings','sources')),
  footer:isDemo()?'Demo sellers are assigned to one exposure cell. Live exposure needs a deduplicated seller cohort.':
   'GMV buckets are modeled group averages. Seller count and share require a distinct seller exposure source.',
  head:usable.length?'Investigate '+largest[0].toLowerCase():'Size risk before tracking outcomes',
  copy:usable.length?fmt(largest[4],'yoy')+' of modeled priced GMV falls in that band. Compare its seller footprint before prioritizing.':'Use the GMV and seller heatmap to decide which listing and churn signals deserve daily review.',
  conf:usable.length?'Exposure, not outcome':'Awaiting evidence',why:usable.length?'Shares use priced GMV only. Seller reach requires an explicit assignment rule.':'The model and seller cohort have separate input requirements.',
  next:isDemo()?'lead':'seller',nextLabel:isDemo()?'Look for earlier seller signals':'Open seller size and exposure cohorts'};
}
const marketFacets={category_group:'Category',fcsd_vrtcl_name:'Focus vertical',lstg_cndtn:'Condition',asp_buckets:'Observed price band'};
function marketControls(id,metric,ids,more=''){
 const catalog=isDemo()?{category_group:D.categories.map(r=>r[0]),fcsd_vrtcl_name:['FC','Non-FC'],asp_buckets:D.priceBands}:state.live?.catalog||{};
 const current=isDemo()?state.scope?['category_group',state.scope]:state.marketFocus?['fcsd_vrtcl_name',state.marketFocus]:
  state.marketBand?['asp_buckets',state.marketBand]:null:Object.entries(state.filters).map(([field,[value]])=>[field,value])[0];
 const cuts=Object.entries(marketFacets).flatMap(([field,label])=>(catalog[field]||[]).filter(x=>x!=='(Unknown)').map(value=>
  [JSON.stringify([field,value]),field==='category_group'?value:label+' · '+value]));
 return (ids.length>1?metrics(id,ids,metric):'')+opts('scope','Evidence scope',[['','US aggregate'],...cuts],current?JSON.stringify(current):'')+more;
}
function anchorControls(id) {
 return opts('view-style','Comparison view',[['yoy','YoY'],['levels','TY vs LY']],state.style)+
  (id==='pulse'?opts('grain','Trend frequency',[['daily','Daily'],['weekly','Weekly']],state.grain):'');
}
function marketPlot(points,metric,mark,extra={}){
 if(state.style==='levels')return chartLine(points,[series('ty','TY'),series('ly','LY',colors[1],true)],D.fields[metric][1],{mark,...extra});
 return chartLine(points,[series('yoy','Impacted YoY'),series('controlYoy','Comparator YoY',colors[1],true)],'yoy',{mark,...extra});
}
function pageTrend(id){
 if(!isDemo()&&(id==='lead'||id==='funnel'))return pageCurrentTimeline(id);
 if(!isDemo()&&!D.windows(dateRange()).early&&state.live)return pageScan(id);
 const d=dateRange(),w=D.windows(d);
 const ids=id==='funnel'?funnelIds:marketIds, fallback=id==='funnel'?'gmv':'new_item_count',metric=state.metric[id]||fallback;
 const range=id==='lead'?w.lead:id==='funnel'?(w.post?[d.start,d.end]:null):w.early;
 const grain=id==='confirm'?'weekly':id==='funnel'?'monthly':id==='pulse'?state.grain:'daily';
 const points=values(metric,range,grain),baseline=values(metric,w.pre,'daily');
 const daily=grain==='daily'?points:values(metric,range,'daily');
 const flags=D.signal(daily,baseline);
 const valid=points.filter(r=>finite2(r.ty,r.ly));
 const periods=[one(metric,w.pre),one(metric,id==='funnel'?w.post:range)],adjustment=D.counterfactual(...periods);
 const obs=valid.at(-1),initial=flags.outliers[0],t=D.fields[metric][0];
 const ctl=marketControls(id,metric,ids,anchorControls(id));
 const plot=valid.length?marketPlot(points,metric,id==='funnel'?d.launch:null,{signal:grain==='daily'&&state.style==='yoy'&&id!=='funnel'?flags:null}):null;
 let html='',head='Confirm the observation window',copy='Load aligned TY and LY evidence before reading a movement.';
 if(!plot)html=unavailable(metric,range);
 else if(id==='funnel'){
  html=statBand([['Latest shown '+t,fmt(obs.ty,D.fields[metric][1])],['Latest shown YoY',fmt(obs.yoy,'yoy',true)],['Post vs prior trend',fmt(adjustment.raw,'yoy',true)]]);
  head=fmt(obs.yoy,'yoy',true)+' latest shown YoY';
  copy='Follow the ordering from listings and prices to sold items, GMV, FVF and secondary monetization. Isolate the first sustained shift.';
 }else{
  const pre=periods[0]?.yoy,post=periods[1]?.yoy;
  html=statBand([['Baseline YoY',fmt(pre,'yoy',true)],['Window YoY',fmt(post,'yoy',true)],['Change vs baseline',fmt(finite2(pre,post)?post-pre:null,'pp',true)]]);
  head=initial?'First daily flag · '+initial.date.slice(5):D.finite(flags.limit)?'No daily flags in this window':'Build the pre-event baseline';
  copy=initial?t+' first crossed its pre-event band at '+fmt(initial.yoy,'yoy',true)+'. Check the corresponding weekly movement and category mix.':
   D.finite(flags.limit)?'Observed days stayed within the investigation band. Look for smaller shifts that persist across weeks.':'At least 14 matched baseline days are needed to flag an unusual daily movement.';
 }
 const confidence=valid.length===points.length&&valid.length?'Window covered':valid.length?'Partial date coverage':'Awaiting observations';
 const detail=id==='funnel'?'The latest plotted month may be partial. Use complete months for formal reporting.':
  flags.available+' of '+flags.expected+' days have matched TY and LY. An unusual day is a prompt to investigate.';
 return {source:isDemo()?'Synthetic walkthrough':state.live?'Live HDM':'Pending live HDM',controls:ctl,html,plot,
  footer:(range?periodCaption(range)+' · ':'')+(id==='funnel'?'Calendar months, launch month can be mixed.':grain==='weekly'?'Sunday–Saturday. Points at range edges may be partial.':'Calendar LY alignment. Missing days remain gaps.'),
  head,copy,conf:confidence,why:detail,next:({'lead':'land','pulse':'confirm','confirm':'funnel','funnel':'pockets'})[id],
  nextLabel:({'lead':'Check whether the fees landed','pulse':'Test whether it persists','confirm':'Check the monthly funnel','funnel':'Find the pockets behind the total'})[id]};
}
const finite2=(...v)=>v.every(D.finite);
function modelBasis(){
 const s=state.model?.source;
 return s?('Candidate · '+s.weekBasis+'. '+(D.candidateRows(state.model)[0]?.date||s.end)+' week start. Priced GMV only.'):'TR Monitor uses gross variable FVF on a common priced basket.';
}
function minervaActions(){
 return action('Import Minerva CSV','upload')+action('Paste CSV','paste')+action('CSV template','template');
}
function pageRawLaunch(id){
 const imported=state.rawImport, received=D.resolvedMinerva(imported.rows,state.rawRateRows,state.rawBasis);
 const after=state.dates.launch&&received.filter(r=>r.date>=state.dates.launch);
 const rows=after?.length?after:received;
 const categories=[...new Set(rows.map(r=>r.category))].sort();
 const scope=id==='land'&&categories.includes(state.launchScope)?state.launchScope:'';
 const scoped=rows.filter(r=>!scope||r.category===scope);
 const matched=scoped.filter(r=>finite2(r.actual,r.old,r.proposed));
 const gross=D.launchRates(scoped.filter(r=>D.finite(r.actual))), repriced=D.launchRates(matched);
 const totalValue=D.sum(scoped.map(r=>r.gmv)), coverage=D.ratio(repriced.gmv,totalValue);
 const basis=D.feeNames[state.rawBasis]||'Fee amount';
 const values=opts('raw-basis','Reported fee column',imported.columns.map(k=>[k,D.feeNames[k]]),state.rawBasis);
 const controls=action('HDM trend','launch-hdm')+values+(id==='land'?opts('launch-scope','Minerva pricing category',[['','All pricing categories'],...categories],scope):
  opts('raw-detail','Reconciliation detail',[['category','Pricing categories'],['coverage','Lookup coverage']],state.rawDetail))+minervaActions();
 const dates=[...new Set(scoped.map(r=>r.date))].sort(), range=[dates[0],dates.at(-1)];
 const preLaunch=range[1]<(dateRange().launch||'2030-02-01');
 const coverageRows=Object.entries(scoped.reduce((out,row)=>{
  const target=out[row.status]||(out[row.status]=[0,0]);target[0]++;target[1]+=row.gmv;return out;
 },{})).sort((a,b)=>b[1][1]-a[1][1]);
 const bucket=matched.length?matched:scoped.filter(r=>D.finite(r.actual));
 const dateRows=groupRows(bucket,'date');
 const points=dates.map(date=>({date,...D.launchRates(dateRows.get(date)||[])}));
 let footer=(preLaunch?'Pre-launch replay · ':'')+periodCaption(range)+' · '+basis+' ÷ line item value.',
   html='',plot=null,extra='';
 if(id==='land'){
  html=statBand([['Old TR · matched lines',fmt(repriced.old,'rate')],
   ['Proposed TR · matched lines',fmt(repriced.proposed,'rate')],
   [matched.length?'Actual TR · matched lines':'Actual TR · all reported lines',fmt(matched.length?repriced.actual:gross.actual,'rate')]]);
  if(bucket.length)plot=chartLine(points,[series('actual',matched.length?'Actual · matched lines':'Actual · all reported lines'),
   series('proposed','Proposed rate card',colors[2],true),series('old','Old rate card',colors[1],true)],'rate');
 }else{
  const byCategory=groupRows(matched,'category');
  const ranked=[...byCategory].map(([label,lines])=>({label,n:lines.length,...D.launchRates(lines),
   amount:D.sum(lines.map(r=>r.actual-r.proposed))})).sort((a,b)=>Math.abs(b.amount)-Math.abs(a.amount));
  if(state.rawDetail==='coverage'||!ranked.length){
   const p=paged(coverageRows);
   html=table(['Lookup status','Charge rows','Line item value'],p.rows.map(([label,[n,total]])=>[label,fmt(n),fmt(total,'usd')]));
   extra=p.buttons;
  }else{
   const p=paged(ranked);extra=p.buttons;
   html=table(['Pricing category','Rows','Old','Proposed','Observed','Gap'],p.rows.map(x=>[
    {html:action(x.label,'launch-category',x.label,'table-action')},x.n,fmt(x.old,'rate'),fmt(x.proposed,'rate'),fmt(x.actual,'rate'),
    {value:fmt(x.gap,'bps',true),shade:x.gap}]));
  }
 }
 const excluded=Object.values(imported.excluded).reduce((a,b)=>a+b,0);
 const coverageText=matched.length+' of '+scoped.length+' lines repriced'+(D.finite(coverage)?' · '+fmt(coverage,'yoy')+' of line item value':'')+
  (excluded?' · '+excluded+' input rows outside scope':'')+'.';
 const comparison=matched.length?'Matched actual vs proposed '+fmt(repriced.gap,'bps',true)+'. Actual across all reported lines is '+fmt(gross.actual,'rate')+'.':
  'Actual uses '+basis+'. Proposed is pending until the charged category, item condition and Store status resolve to the card.';
 const retry=!state.rawBusy&&Boolean(state.rawError)?action('Retry rate lookup','retry-rates'):'';
 return {source:'Minerva charge lines',controls,html,plot,extra:extra||retry,footer,
  head:state.rawBusy?'Matching US rate card':matched.length?(preLaunch?'Compare the pre-launch basket':fmt(repriced.gap,'bps',true)+' versus proposed'):
   'Review unmatched lines',
  copy:state.rawError||comparison,conf:state.rawBusy?'Rate lookup in progress':matched.length?'Matched basket coverage':'Lookup coverage pending',
  why:coverageText+(state.rawBasis==='net_amt'?' Net actual includes promotions.':''),
  next:id==='land'?'gaps':'model',nextLabel:id==='land'?'See pricing categories and lookup coverage':'Compare with TR Monitor'};
}
function pageLaunch(id){
 if(!isDemo()&&state.rawImport&&(id==='gaps'||state.launchRead==='minerva'))return pageRawLaunch(id);
 if(!isDemo()&&!state.upload.length)return pageCurrentTimeline(id,'gross_tr');
 const dates=dateRange(),range=D.windows(dates).early,rows=launchRows(),
  labels=[...new Set(rows.map(r=>r.category))].sort(),scope=labels.includes(state.launchScope)?state.launchScope:'';
 const launchSet=rows.filter(r=>!range||(r.date>=range[0]&&r.date<=range[1]));
 const controls=id==='land'?opts('launch-scope','Minerva pricing category',[['','All pricing categories'],...labels],scope)+minervaActions():minervaActions();
 const visible=launchSet.filter(r=>!scope||r.category===scope);
 const earlyReady=Boolean(range&&visible.length);
 const dateList=earlyReady?Array.from({length:D.days(...range)},(_,i)=>D.add(range[0],i)):[];
 const points=dateList.map(date=>({date,...D.launchRates(visible.filter(r=>r.date===date))}));
 const totals=D.launchRates(visible);
 const recent=points.filter(r=>D.finite(r.gap)).at(-1);
 const prev=points.filter(r=>D.finite(r.gap)).at(-2);
 const closer=prev&&recent&&Math.abs(recent.gap)<Math.abs(prev.gap);
 let head=recent?(Math.abs(recent.gap)<=5?'Latest day is within 5 bp':closer?'The replay gap narrowed':'Observed and proposed still diverge'):'Reconcile on a common basket';
 let copy=recent?'Latest observed minus proposed is '+fmt(recent.gap,'bps',true)+'. Compare the gap across categories before deciding whether the implementation is complete.':
  'Import the raw Minerva charge export to look up the proposed US schedule. A pre-aggregated file can also supply forecast amounts.';
 let plot=null,html='',extra='';
 if(!earlyReady)html=empty(launchSet.length?'Confirm the launch window':rows.length?'No rows in the launch window':'Minerva file needed',
   rows.length?'Set a confirmed launch date and data-through date covering the uploaded observations.':'Import raw US FVF charge lines or a daily pricing-category summary. Fee amounts stay in this tab.',
   launchSet.length?action('Evidence settings','sources'):action('Import Minerva CSV','upload'));
 else if(id==='land'){
  plot=chartLine(points,[series('old','Old card',colors[1],true),series('proposed','Proposed replay',colors[2],true),
   series('actual','Observed'),series('forecast','Forecast',colors[3],true)],'rate');
  html=statBand([['Actual gross TR',fmt(totals.actual,'rate')],['Actual − proposed',fmt(totals.gap,'bps',true)],['Fee lift realized',fmt(totals.landed,'yoy')]]);
 }else{
  const ranked=labels.map(label=>{
   const cohort=launchSet.filter(r=>r.category===label),metrics=D.launchRates(cohort);
   return {label,...metrics,dollars:D.sum(cohort.map(r=>r.actual-r.proposed))};
  }).sort((a,b)=>Math.abs(b.dollars||0)-Math.abs(a.dollars||0));
  const p=paged(ranked);
  html=table(['Pricing category','Proposed','Observed','Gap','Fee gap'],p.rows.map(x=>[
   {html:action(x.label,'launch-category',x.label,'table-action')},fmt(x.proposed,'rate'),fmt(x.actual,'rate'),
   {value:fmt(x.gap,'bps',true),shade:(x.gap||0)*2},fmt(x.dollars,'usd',true)]));
  extra=p.buttons;
  if(ranked.length){head='Check '+ranked[0].label+' first';copy='Largest absolute dollar gap on its imported basket. Check tier mapping, charge timing and export coverage.';}
 }
 const coverage=recent?totals.days+' / '+dateList.length+' dates with imported rows. Category completeness needs reconciliation.':
  state.uploadStatus||'Five basis points is a review threshold. A release decision needs reconciled coverage.';
 return {source:isDemo()?'Synthetic Minerva':state.upload.length?'Minerva import':'Pending Minerva',controls,plot,html,extra,
  footer:state.uploadStatus&&!isDemo()?state.uploadStatus:(recent?periodCaption(range)+' · Gross variable FVF ÷ common GMV.':'Same-basket comparison. Forecast is optional.'),
  head,copy,conf:recent?(isDemo()?'Demo coverage':'Imported coverage'):'Awaiting evidence',why:coverage,
  next:id==='land'&&(!recent||Math.abs(recent.gap)>5||Math.abs(totals.gap)>5)?'gaps':'model',
  nextLabel:id==='land'&&(!recent||Math.abs(recent.gap)>5||Math.abs(totals.gap)>5)?'Find the biggest replay gaps':'Check the latest TR Monitor week'};
}
function pageModel(){
 if(!isDemo())return pageExecutiveTR();
 const rows=exposureRows(),cuts=rateGroup(rows,'segment').sort((a,b)=>b.gmv-a.gmv),all=rateGroup(rows.map(r=>({...r,segment:'Overall'})),'segment')[0];
 const move=x=>finite2(x?.old,x?.proposed)?(x.proposed-x.old)*10000:null;
 const levels=all?statBand([['Old gross TR',fmt(all.old,'rate')],['Proposed gross TR',fmt(all.proposed,'rate')],['Modeled lift',fmt(move(all),'bps',true)]]):'';
 const plot=cuts.some(x=>D.finite(x.old))?chartBar(cuts.map(x=>x.label),[
  {name:'Old rate card',values:cuts.map(x=>x.old),color:colors[1]},
  {name:'Proposed rate card',values:cuts.map(x=>x.proposed),color:colors[0]}],'rate'):null;
 return {source:isDemo()?'Synthetic replay':state.model?'TR Monitor candidate':'Pending TR Monitor',plot,
  html:levels||empty('Load the stored weekly replay','Retrieve the latest complete candidate week from TR Monitor.',action('Evidence settings','sources')),
  footer:isDemo()?'Synthetic common-basket replay.':modelBasis(),
  head:move(all)===null?'Start with the replay':fmt(move(all),'bps',true)+' modeled lift',
  copy:'Compare the paired replay before investigating observed fees. Check calendar, priced coverage and category mix.',
  conf:plot?'Modeled candidate':'Awaiting evidence',why:'Replay estimates the schedule effect on priced transactions. It does not validate Minerva observations.',
  next:'pulse',nextLabel:'Check early supply signals'};
}
function pagePockets(){
 const d=dateRange(),w=D.windows(d);
 if(!isDemo()){
  const info=pageTrend('funnel');
  return {...info,controls:marketControls('funnel',state.metric.funnel||'gmv',funnelIds),
   head:'Compare like with like',copy:'Select a category to load its matching TY and LY history. The HDM request returns one selected population at a time.',
   why:'Observed price bands can change after the event. Use a fixed pre-policy cohort for attribution.',
   next:'walk',nextLabel:'Reconcile the GMV and FVF gap'};
 }
 const ids=['new_item_count','listing_price','gmv','gross_fee','ads'];
 const rows=D.categories.map(([cat])=>({cat,changes:ids.map(metric=>{
  const pre=one(metric,w.pre,{scope:cat}),post=one(metric,w.post,{scope:cat});
  return D.counterfactual(pre,post).adjusted;
 })})).sort((a,b)=>(a.changes[2]??Infinity)-(b.changes[2]??Infinity));
 const p=paged(rows,5),worst=rows[0];
 return {source:'Synthetic walkthrough',html:table(['Category','New listings','Live listing price','GMV','Gross FVF','Ads'],p.rows.map(r=>[
   {html:action(r.cat,'pocket-scope',r.cat,'table-action')},...r.changes.map(v=>({value:fmt(v,'yoy',true),shade:(v||0)*480}))])),
  extra:p.buttons,footer:'Change versus the comparator-adjusted counterfactual. Select a category to read its monthly path.',
  head:worst.cat+' shows the largest demo GMV drag',copy:'Check whether listing and price moves point in the same direction. Confirm across full months and comparison cohorts.',
  conf:'Synthetic diagnostic',why:'Compare stocks, flows and price together. Thin exposure cells and changes in mix weaken the read.',
  next:'walk',nextLabel:'Translate the funnel into a GMV walk'};
}
function attributed(range,w,override={}){
 const rr=key=>[one(key,w.pre,override),one(key,range,override)];
 const [a,b]=rr('gmv'),c=D.counterfactual(a,b),[la,lb]=rr('item_count'),[sa,sb]=rr('si'),[ta,tb]=rr('gross_tr');
 const l=D.counterfactual(la,lb),s=D.counterfactual(sa,sb),[na,nb]=rr('net_tr');
 const walk=reviewed()?D.bridge(c.expected,b?.ty,l.expected,lb?.ty,s.expected,sb?.ty):[];
 return {c,walk,b,ta,tb,revenue:reviewed()?D.revenueBridge(c.expected,b?.ty,na?.ty,nb?.ty):[]};
}
function pageWalk(){
 const w=D.windows(dateRange()),r=attributed(w.post,w),mode=state.walk;
 const rows=mode==='gmv'?r.walk:mode==='revenue'?r.revenue:[];
 const trPoints=mode==='rate'&&finite2(r.ta?.ty,r.tb?.ty)?[
  ['Pre TR',r.ta.ty*10000],['Rate movement',(r.tb.ty-r.ta.ty)*10000],['Post TR',r.tb.ty*10000]
 ]:[];
 const plot=rows.length?chartWalk(rows,'usd'):trPoints.length?chartWalk(trPoints,'bps'):null;
 const gap=rows.length?rows.at(-1)[1]-rows[0][1]:null;
 const keys=[['gmv','iGMV walk'],['revenue','Net iFVF walk'],['rate','Pre → post TR']];
 const baseline=mode==='rate'?r.ta?.ty:rows[0]?.[1], observed=mode==='rate'?r.tb?.ty:rows.at(-1)?.[1];
 const value=(v)=>fmt(v,mode==='rate'?'rate':'usd');
 return {source:isDemo()?'Synthetic walkthrough':state.live?'Live HDM':'Pending live HDM',
  controls:opts('walk','Walk type',keys,mode)+marketControls('walk','gmv',['gmv']),
  plot,html:plot?statBand([['Baseline',value(baseline)],['Observed',value(observed)],
   [mode==='rate'?'Change in TR':'Incremental gap',mode==='rate'?fmt((observed-baseline)*10000,'bps',true):fmt(gap,'usd',true)]]):
   empty('Bridge needs complete coverage',mode==='rate'?'Load pre and post gross FVF with common GMV coverage.':
    'Load aligned pre and post HDM dates and review a comparator before publishing an adjusted bridge.',action('Evidence settings','sources')),
  footer:mode==='revenue'?'Variable FVF after credits. Ads and subscriptions need separate feeds.':
   mode==='rate'?'Observed gross variable FVF divided by in-scope GMV.':'Accounting walk from expected to actual. The deck’s annualized sizing uses a different horizon.',
  head:plot?(mode==='rate'?fmt((observed-baseline)*10000,'bps',true)+' pre to post':fmt(gap,'usd',true)+' vs expected'):'Establish the expected baseline',
  copy:plot?(mode==='gmv'?'The supply, sell-through and sold ASP steps add to the total. Open comparator sensitivity before attributing the gap.':
   mode==='revenue'?'The walk isolates the GMV effect at the pre-rate and applies the realized rate change to observed GMV.':'This rate movement can include mix and implementation effects. Compare against Minerva replay to separate them.'):
   'Use comparable dates and coverage before splitting the change into factors.',
  conf:plot?'Accounting reconciliation':'Awaiting evidence',why:'A component walk explains the arithmetic. Attribution to the fee change depends on comparator quality.',
  next:'controls',nextLabel:'Check whether the gap survives controls'};
}
function pageControls(){
 const w=D.windows(dateRange()),metric=state.metric.controls||'gmv';
 const selected=isDemo()?['SP','C2C','No-change']:state.live?.split?[state.live.splitName]:[];
 const cases=selected.map(name=>{
  const options={control:name},a=one(metric,w.pre,options),b=one(metric,w.post,options),c=D.counterfactual(a,b);
  return [name,a?.controlYoy,b?.controlYoy,c.raw,c.adjusted];
 });
 const [pre,post]=[one(metric,w.pre),one(metric,w.post)],raw=D.counterfactual(pre,post).raw;
 const results=[['No adjustment','—','—',fmt(raw,'yoy',true),'—'],...cases.map(([name,a,b,c,d])=>[
  name,fmt(a,'yoy',true),fmt(b,'yoy',true),fmt(c,'yoy',true),{value:fmt(d,'yoy',true),shade:(d||0)*500}])];
 const has=cases.some(r=>D.finite(r[4]));
 const direction=has&&cases.filter(r=>D.finite(r[4])).every(r=>Math.sign(r[4])===Math.sign(raw));
 return {source:isDemo()?'Synthetic walkthrough':state.live?'Live HDM':'Pending live HDM',
  controls:marketControls('controls',metric,['gmv','new_item_count','item_count','listing_price','gross_fee'])+(!isDemo()?action('Change comparator','sources'):''),
  html:table(['Reference cohort','Pre YoY','Post YoY','Raw signal','Adjusted'],results),
  footer:'Candidate comparator results are sensitivity checks. Compare the same fee exposure, calendar and scope.',
  head:has?(direction?'Direction holds in shown splits':'Comparator changes the read'):'Start with an eligible comparator',
  copy:has?(direction?'Check the size of the adjusted gap, then check that pre-trends and exposure support its use.':'Inspect pre-trends, overlapping exposure and spillovers before using an adjusted estimate.'):
   'SP and C2C are candidates. Verify all-in fees and compare behavior before treating either as an untreated group.',
  conf:has?(reviewed()?'Comparator reviewed':'Descriptive sensitivity'):'Awaiting comparator data',
  why:reviewed()?'A pre-trend check and coverage help interpret the estimate. They do not establish causality on their own.':
   'A reviewed split is required for adjusted elasticity and incremental walks.',
  next:'estimate',nextLabel:'Translate the gap into elasticity'};
}
function elasticityFor(range,pre,override={}){
 const base=attributed(range,{pre},override);
 let rows=exposureRows().filter(r=>!(override.scope??state.scope)||r.category===(override.scope??state.scope));
 if(override.band)rows=rows.filter(r=>r.band===override.band);
 if(override.segment)rows=rows.filter(r=>r.segment===override.segment);
 const agg=rateGroup(rows.map(r=>({...r,segment:'All'})),'segment')[0];
 // A historical candidate week is not the same observed post-event basket.
 const replay=isDemo()?D.yoy(agg?.proposed,agg?.old):null;
 const result=D.elasticity(one('gmv',pre,override),base.b,base.ta,base.tb,replay,reviewed());
 const supplyGap=base.walk.find(x=>x[0]==='Supply')?.[1],supplyOnly=D.ratio(supplyGap,base.c.expected);
 const supply=D.finite(supplyOnly)&&D.finite(result.shock)&&Math.abs(result.shock)>=.005?supplyOnly/result.shock:null;
 return {...result,supply};
}
function pageElastic(id){
 const dates=dateRange(),w=D.windows(dates),r=elasticityFor(w.post,w.pre);
 const rfmt=v=>fmt(v,'elastic',true);
 const badge=isDemo()?'Synthetic walkthrough':state.live?'Live HDM':'Pending live HDM';
 const source=isDemo()?'Illustrative elasticities. Confidence intervals need an approved variance estimate.':
  'Live results are descriptive. Adjusted estimates require comparator review. Supply uses the listing-stock step of the GMV bridge.';
 const shared={source:badge,footer:source,next:id==='estimate'?'maturity':id==='maturity'?'hetero':'scope',
  nextLabel:id==='estimate'?'Check monthly stability':id==='maturity'?'Find category and price differences':'Restart the cycle at exposure'};
 if(id==='estimate'){
  const rows=[['Raw observed',r.rawE],['Comparator adjusted',r.adjustedE],['Supply only',r.supply],['Replay denominator',r.replayE]];
  return {...shared,controls:marketControls('estimate','gmv',['gmv']),
   html:statBand([['Realized relative fee shock',fmt(r.shock,'yoy',true)],
    ['Adjusted GMV gap',fmt(reviewed()?r.gap:null,'usd',true)],['Adjusted elasticity',rfmt(r.adjustedE)]])+
    table(['Method','Elasticity'],rows.map(([a,b])=>[a,rfmt(b)])),
   head:D.finite(r.adjustedE)?rfmt(r.adjustedE)+' observed elasticity':'Validate the fee denominator',
   copy:D.finite(r.adjustedE)?'A 1% relative FVF take-rate change corresponds to '+rfmt(r.adjustedE)+'% estimated GMV response. Compare the supply-only and raw reads.':
    'A near-zero fee move makes elasticity unstable. Confirm aligned dates, comparable cohorts and realized gross variable take rate.',
   conf:D.finite(r.adjustedE)?'Point estimate':'Awaiting eligible evidence',
   why:'Observed and supply-only reads answer different questions. Supply-only uses sell-through at baseline productivity.',
   link:'Open DE method example ↗'};
 }
 if(id==='maturity'){
  const post=w.post,datesIn=[];
  if(post){
   let start=post[0];
   while(start<=post[1]){
    const mDate=new Date(start+'T00:00:00Z'),monthEnd=new Date(Date.UTC(mDate.getUTCFullYear(),mDate.getUTCMonth()+1,0)).toISOString().slice(0,10);
    const end=monthEnd>post[1]?post[1]:monthEnd;
    if(end===monthEnd)datesIn.push([start,end]);
    start=D.add(end,1);
   }
  }
  const points=datesIn.map(range=>({date:range[0],...elasticityFor(range,w.pre)}));
  const adjusted=points.map(p=>p.adjustedE).filter(D.finite);
  const plot=points.some(p=>D.finite(p.rawE))?chartLine(points,[series('rawE','Raw',colors[1],true),
   series('adjustedE','Adjusted'),series('replayE','Replay denominator',colors[2],true)],'elastic'):null;
  const spread=adjusted.length>=2?Math.max(...adjusted)-Math.min(...adjusted):null;
  return {...shared,plot,html:plot?statBand([['Latest adjusted',rfmt(adjusted.at(-1))],['Adjusted range',fmt(spread,'elastic')],['Months estimated',adjusted.length+' / '+points.length]]):
   empty('Monthly estimates pending','Load at least one closed post-launch calendar month. The launch month uses event-to-month-end dates.',action('Evidence settings','sources')),
   head:adjusted.length>=3?'Compare the month-by-month spread':'Let more months mature',
   copy:'Check whether raw and adjusted estimates converge. A same-basket replay can test sensitivity to the fee denominator when available.',
   conf:adjusted.length>=3?'Multiple months available':'Limited time coverage',why:'The current incomplete month is omitted. A narrow spread is descriptive and does not replace uncertainty intervals.'};
 }
 if(!isDemo()){
  return {...shared,html:empty('Fixed price cohorts needed','The live endpoint does not provide matched pre-policy price cohorts at category level. Use the US template to specify the next export.',action('Try synthetic walkthrough','demo')),
   head:'Hold the price band fixed',copy:'Assign cohorts using pre-policy prices. Post-policy reclassification can turn migration into a false elasticity signal.',
   conf:'Awaiting an eligible source',why:'Use the same category, condition and price definitions on both sides of the launch.'};
 }
 const rows=D.categories.map(([label])=>[label,...D.priceBands.map(band=>elasticityFor(w.post,w.pre,{scope:label,band}).adjustedE)]);
 const p=paged(rows,5);
 return {...shared,html:table(['Category',...D.priceBands],p.rows.map(([label,...vals])=>[
  {html:action(label,'elastic-scope',label,'table-action')},...vals.map(v=>({value:rfmt(v),shade:D.finite(v)?v*45:null}))])),
  extra:p.buttons,head:'Test the pockets before reuse',copy:'Select a category to return to its portfolio estimate. Check fee exposure and support for each price band.',
  conf:'Synthetic price cohorts',why:'The demo suppresses near-zero shocks. A live cut requires pre-policy cohorts and credible uncertainty.'};
}
function pageContent(id){
 if(V3?.has(id))return V3.page(id);
 if(V?.has(id)&&!isDemo())return V.page(id);
 switch(id){
 case 'scope':return pageScope();
 case 'outlook':return pageScope();
 case 'summary':return pageTrend('lead');
 case 'v2-supply':return pageTrend('pulse');
 case 'v2-outcomes':return pageTrend('funnel');
 case 'v2-rates':return pageModel();
 case 'v2-factors':return pageWalk();
 case 'v2-elasticity':return pageElastic('estimate');
 case 'q1':return pageQ1();
 case 'seller':return pageSellers();
 case 'scan':return pageScan(id);
 case 'card':return pageCard();
 case 'heat':return pageHeat();
 case 'lead':case 'pulse':case 'confirm':case 'funnel':return pageTrend(id);
 case 'land':case 'gaps':return pageLaunch(id);
 case 'model':return pageModel();
 case 'pockets':return pagePockets();
 case 'walk':return pageWalk();
 case 'controls':return pageControls();
 default:return pageElastic(id);
 }
}
let resizeObserver;
function plotMarkup(plot,title){
 const active=plot.series.filter(s=>plot.type==='bar'?s.values.some(D.finite):plot.points.some(p=>D.finite(p[s.key])));
 const legend=plot.type==='walk'?'':`<div class="legend" aria-hidden="true">${active.map(s=>`<span><i class="${s.dashed?'dashed':''}" style="--swatch:${s.color}"></i>${safe(s.name)}</span>`).join('')}</div>`;
 const fmtPoint=v=>plot.unit==='usdM'?'$'+v+'M':fmt(v,plot.unit,true);
 const desc=plot.type==='walk'?plot.points.map(p=>p.date+' '+fmtPoint(p.value)).join(', '):
  active.map(s=>{
   const ar=plot.type==='bar'?s.values:plot.points.map(p=>p[s.key]);const last=ar.findLastIndex(D.finite);
   return s.name+': '+(last<0?'no coverage':fmtPoint(ar[last])+' at '+plot.points[last].date);
  }).join('. ');
 const tooltip=plot.type==='line'?' tabindex="0" aria-describedby="chart-summary"':'';
 const marks=plot.events?.length?'<div class="markers">'+plot.events.map(e=>'<span>'+safe(e.label)+'</span>').join('')+'</div>':'';
 return legend+marks+`<div class="plot"><canvas id="story-canvas" role="img" aria-label="${safe(title+'. '+desc)}"${tooltip}></canvas></div>`+
  (plot.type==='line'?'<p id="chart-summary" class="plot-summary">Use ← and → on the chart to inspect periods.</p>':'');
}
function drawChart(canvas,plot,highlight=null){
 const bounds=canvas.getBoundingClientRect();
 if(!bounds.width||!bounds.height)return;
 const dpr=Math.min(2,window.devicePixelRatio||1),w=bounds.width,h=bounds.height;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 const ctx=canvas.getContext('2d');
 if(!ctx)return;ctx.scale(dpr,dpr);
 const unit=v=>plot.unit==='usdM'?'$'+compact.format(v)+'M':fmt(v,plot.unit);
 const points=plot.points,arr=plot.series;
 const left=w<370?43:52,right=9,top=13,bottom=h<105?20:29,spanX=Math.max(1,w-left-right),spanY=Math.max(1,h-top-bottom);
 let graphValues=(plot.type==='bar'?arr.flatMap(s=>s.values):points.flatMap(p=>arr.map(s=>p[s.key]))).filter(D.finite);
 const walk=plot.type==='walk';
 let walkBoxes;
 if(walk){
  let value=points[0].value;
  walkBoxes=points.map((p,i)=>{
   if(!i||i===points.length-1)return {a:0,b:p.value};
   const box={a:value,b:value+p.value};value=box.b;return box;
  });
  graphValues=walkBoxes.flatMap(({a,b},i)=>i&&i<points.length-1?[a,b]:[b]);
 }
 if(plot.type==='bar')graphValues.push(0);
 if(!graphValues.length)return;
 if(D.finite(plot.signal?.limit))graphValues.push(plot.signal.center+plot.signal.limit,plot.signal.center-plot.signal.limit);
 let min=Math.min(...graphValues),max=Math.max(...graphValues),padding=(max-min||Math.abs(max)*.1||1)*.12;
 min-=padding;max+=padding;
 if(plot.type==='bar'&&Math.min(...graphValues)>=0)min=0;
 if(!(max>min)){max=min+1;}
 const y=v=>top+spanY*(max-v)/(max-min);
 const x=i=>left+(plot.type==='line'?(points.length===1?.5:i/(points.length-1)):(i+.5)/points.length)*spanX;
 ctx.font='10px -apple-system, sans-serif';ctx.textBaseline='middle';
 const tickCount=h>220?5:4;
 const ticks=M.chartAxis([min,max],false,tickCount).ticks.filter(v=>v>=min&&v<=max);
 if(plot.type==='bar'&&min===0&&!ticks.includes(0))ticks.unshift(0);
 for(const v of ticks){
  const yy=y(v);
  ctx.beginPath();ctx.strokeStyle='#293e4c';ctx.lineWidth=1;ctx.moveTo(left,yy);ctx.lineTo(w-right,yy);ctx.stroke();
  ctx.fillStyle='#a7bcc8';ctx.textAlign='right';ctx.fillText(unit(v),left-6,yy);
 }
 if(plot.type==='line'){
  const eventPoints=[...(plot.events||[]),...(plot.mark?[{date:plot.mark}]:[])];
  for(const marker of eventPoints){
   const mark=points.findIndex(p=>p.date.slice(0,7)===marker.date.slice(0,7));
   if(mark<0)continue;
   ctx.strokeStyle='#f0c791';ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x(mark),top);ctx.lineTo(x(mark),top+spanY);ctx.stroke();ctx.setLineDash([]);
  }
  if(D.finite(plot.signal?.limit)){
   const {center,limit}=plot.signal,hi=y(center+limit),lo=y(center-limit);
   ctx.fillStyle='#77e8c012';ctx.fillRect(left,hi,spanX,lo-hi);
  }
  for(const s of arr){
   let open=false;ctx.beginPath();ctx.setLineDash(s.dashed?[5,5]:[]);ctx.lineWidth=s.dashed?1.65:2.6;ctx.strokeStyle=s.color;
   points.forEach((p,i)=>{
    if(!D.finite(p[s.key])){open=false;return;}
    const xx=x(i),yy=y(p[s.key]);if(open)ctx.lineTo(xx,yy);else ctx.moveTo(xx,yy);open=true;
   });ctx.stroke();ctx.setLineDash([]);
   points.forEach((p,i)=>{
    if(D.finite(p[s.key])&&(points.length<=14||i===highlight||plot.signal?.outliers.some(o=>o.date===p.date)&&s.key==='yoy')){
     ctx.fillStyle=plot.signal?.outliers.some(o=>o.date===p.date)&&s.key==='yoy'?'#f0c791':s.color;
     ctx.beginPath();ctx.arc(x(i),y(p[s.key]),i===highlight?4:2.6,0,Math.PI*2);ctx.fill();
    }
   });
  }
  if(Number.isInteger(highlight)){
   ctx.strokeStyle='#b1c6d3';ctx.globalAlpha=.6;ctx.beginPath();ctx.moveTo(x(highlight),top);ctx.lineTo(x(highlight),top+spanY);ctx.stroke();ctx.globalAlpha=1;
  }
 } else if(walk){
  const bw=Math.min(84,spanX/points.length*.58);
  const low=min>0?min:max<0?max:0;
  ctx.textAlign='center';
  walkBoxes.forEach((b,i)=>{
   const total=i===0||i===points.length-1,vy=y(total?low:b.a),yy=y(b.b),xx=x(i);
   ctx.fillStyle=total?colors[1]:b.b>=b.a?colors[0]:'#f6a1aa';
   ctx.fillRect(xx-bw/2,Math.min(vy,yy),bw,Math.max(2,Math.abs(vy-yy)));
   ctx.fillStyle='#e9f3f3';ctx.fillText(unit(points[i].value),xx,Math.max(7,Math.min(vy,yy)-8));
   if(i<walkBoxes.length-1){ctx.strokeStyle='#73929b';ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(xx+bw/2,yy);ctx.lineTo(x(i+1)-bw/2,yy);ctx.stroke();ctx.setLineDash([]);}
  });
 } else {
  const bw=Math.min(60,spanX/Math.max(1,points.length)*.66/arr.length);
  for(let j=0;j<arr.length;j++){
   const s=arr[j];ctx.fillStyle=s.color;
   s.values.forEach((v,i)=>{if(!D.finite(v))return;const base=y(0),yy=y(v);ctx.fillRect(x(i)+(j-arr.length/2)*bw+1,Math.min(base,yy),Math.max(2,bw-3),Math.max(1,Math.abs(yy-base)));});
  }
 }
 ctx.fillStyle='#afc3cd';ctx.textAlign='center';
 const showEvery=plot.type==='line'?Math.max(1,Math.ceil(points.length/(w>550?8:5))):1;
 for(let i=0;i<points.length;i++){
  if(i%showEvery!==0)continue;
  const label=points[i].date;
  const axisLabel=plot.events?.length?new Date(label+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',timeZone:'UTC'}):/^\d{4}-/.test(label)?label.slice(5):label;
  ctx.fillText(axisLabel,Math.min(w-23,Math.max(24,x(i))),top+spanY+11,
   plot.type==='line'?50:Math.max(24,spanX/points.length-4));
 }
}
function mountPlot(plot){
 resizeObserver?.disconnect();
 const canvas=$('story-canvas');
 if(!canvas||!plot)return;
 let position=null;
 const draw=()=>drawChart(canvas,plot,position);
 resizeObserver=new ResizeObserver(draw);resizeObserver.observe(canvas);draw();
 if(plot.type!=='line')return;
 const inspect=i=>{
  position=Math.max(0,Math.min(plot.points.length-1,i));
  const x=plot.points[position];
  $('chart-summary').textContent=x.date+' · '+plot.series.filter(s=>D.finite(x[s.key])).map(s=>s.name+' '+fmt(x[s.key],plot.unit)).join(' · ');
  draw();
 };
 canvas.addEventListener('focus',()=>{if(position===null)inspect(plot.points.length-1);});
 canvas.addEventListener('keydown',e=>{
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  e.preventDefault();e.stopPropagation();inspect((position??0)+(e.key==='ArrowLeft'?-1:1));
 });
 canvas.addEventListener('pointermove',e=>{
  const width=canvas.getBoundingClientRect().width,left=width<370?43:52;
  inspect(Math.round((e.offsetX-left)/Math.max(1,width-left-9)*(plot.points.length-1)));
 });
 canvas.addEventListener('pointerleave',()=>{
  if(document.activeElement===canvas)return;
  position=null;$('chart-summary').textContent='Use ← and → on the chart to inspect periods.';draw();
 });
}
function render({flip=false}={}){
 const now=pageMap.get(state.page),phase=P[now.p],content=pageContent(now.id),idx=order.indexOf(now);
 const v3=V3?.has(now.id);
 document.title=(v3?'FVF Change Tracker · ':'US FVF Tracker · ')+phase.name;
 $('page').classList.toggle('v3-page',Boolean(v3));
 $('page').classList.toggle('v3-investigation',Boolean(content.sidebar));
 const sidebar=$('investigation-nav');
 sidebar.hidden=!content.sidebar;
 if(sidebar.innerHTML!==(content.sidebar||''))sidebar.innerHTML=content.sidebar||'';
 const book=document.querySelector('.book');
 const entry=['v3-welcome','v3-medals','v3-map','v3-choose'].includes(now.id);
 book.classList.toggle('v3-entry',entry);
 if(now.id==='v3-welcome')$('tracker-home').setAttribute('aria-current','page');
 else $('tracker-home').removeAttribute('aria-current');
 $('mode-label').textContent=isDemo()?'Synthetic demo':state.autoBusy?'Loading live…':'Live settings';
 $('refresh-button').disabled=state.autoBusy||state.busy||isDemo();
 const expectation=content.expectation||now.hyp;
 $('page-header').innerHTML=entry?'':`<div><p class="eyebrow">${safe(v3?content.kicker||'February 2030':phase.when)}</p><h1 id="question" tabindex="-1">${safe(content.title||now.title)}</h1>${expectation?' <p class="hypothesis"><strong>'+(v3?'Expected':'Hypothesis')+'</strong> · '+safe(expectation)+'</p>':''}</div><span class="source-indicator ${isDemo()?'demo':''}"><i></i>${safe(content.source)}</span>${v3?'':action(state.mobile==='evidence'?(content.mode==='v2-split'?'Sizing':'Readout'):'Evidence','mobile','','small-action mobile-view')}`;
 const foot=`<footer class="ev-footer"><p class="fine">${safe(content.footer)}</p>${content.extra||''}</footer>`;
 const evidence=$('evidence');
 const previousStage=evidence.firstElementChild;
 const scrollTop=!flip&&previousStage?.dataset.v3Stage===now.id?previousStage.scrollTop:0;
 evidence.innerHTML=v3?`<div class="v3-stage" data-v3-stage="${safe(now.id)}"${entry?'':' tabindex="0" role="region" aria-label="Investigation content"'}>${content.html||''}</div>`:
  `<header class="ev-head"><div><p class="eyebrow">Observation</p><h2>${safe(now.evidence)}</h2></div><div class="controls">${content.controls||''}</div></header><div class="evidence-body">${content.html||''}${content.plot?plotMarkup(content.plot,now.evidence):''}</div>${foot}`;
 if(v3&&scrollTop)evidence.firstElementChild.scrollTop=scrollTop;
 const confidence=/await|pending|partial|limited|planning/i.test(content.conf)?'warn':'';
 const resource=content.link?`<a class="fine" href="${safe(methodLinks[now.id])}" target="_blank" rel="noopener noreferrer">${safe(content.link)}</a>`:'';
 $('readout').innerHTML=`<div class="confidence ${confidence}"><span class="eyebrow">Confidence</span><strong>${safe(content.conf)}</strong><p>${safe(content.why)}</p></div>
  <div class="read-middle"><div><span class="eyebrow">Learning</span><h2>${safe(content.head)}</h2><p class="read-copy">${safe(content.copy)}</p></div>${resource}</div>
  <div class="read-next"><span class="eyebrow">Next step</span>${action(content.nextLabel+' →','page',content.next,'accent')}
  ${!isDemo()&&now.id==='scope'?action('Try the synthetic walkthrough','demo','','small-action'):''}</div>`;
 $('pages').innerHTML=isDemo()?action('Hypothesis map','map','','ghost map-open'):
  action('Analysis guide','page','v3-choose','ghost map-open');
 $('prev').disabled=idx===0;$('next').innerHTML=idx===order.length-1?'<span>Restart</span> ↻':'<span>Next</span> →';
 $('next').setAttribute('aria-label',idx===order.length-1?'Restart the learning cycle':'Next page');
 if(v3){$('prev').disabled=!V3.adjacent(now.id,-1);$('next').disabled=!V3.adjacent(now.id,1);}
 else $('next').disabled=false;
 $('page').querySelector('.story-layout').dataset.mobile=state.mobile;
 if(flip){$('page').dataset.turn='false';requestAnimationFrame(()=>$('page').dataset.turn='true');}
 mountPlot(content.plot);
 V?.decorate(now.id,content);
 if(v3)V3.decorate(now.id);
 window.USGuidedTour?.sync(now.id);
}
function move(id,{focus=true}={}){
 if(!pageMap.has(id))return;
 state.page=id;state.table=0;state.mobile='evidence';
 history.replaceState(null,'','#'+id);render({flip:true});
 if(focus)$('question').focus({preventScroll:true});
 if(V3?.has(id))V3.enter(id);
 else if(!isDemo()&&V?.has(id))V.enter(id);
 else if(!isDemo()&&!state.exec&&!state.autoBusy)loadExecutive();
 if(id==='seller'&&!isDemo()&&!state.seller&&!state.sellerBusy)loadSellers();
}
function adjacent(offset){
 if(V3?.has(state.page)){
  const dest=V3.adjacent(state.page,offset);if(dest)move(dest);return;
 }
 const i=order.indexOf(pageMap.get(state.page))+offset, dest=order[i]||(i===order.length?order[0]:null);
 if(dest)move(dest.id);
}
function switchMode(mode){
 if(!['live','demo'].includes(mode))return;
 state.mode=mode;state.table=0;state.band='';state.segment='';state.marketFocus='';state.marketBand='';state.scope=mode==='live'?(state.filters.category_group?.[0]||''):'';
 const url=new URL(location.href);if(mode==='demo')url.searchParams.set('demo','1');else url.searchParams.delete('demo');
 if(mode==='demo'&&V3?.has(state.page)){state.page='scope';url.hash='scope';}
 history.replaceState(null,'',url);if($('source-dialog').open)$('source-dialog').close();render({flip:true});
 if(mode==='live'&&V3?.has(state.page))V3.enter(state.page);
 else if(mode==='live'&&V?.has(state.page))V.enter(state.page);
 else if(mode==='live'&&!state.exec&&!state.autoBusy)loadExecutive();
}
function fillSources(){
 const d=state.dates;
 $('start-date').value=d.start;$('announcement-date').value=d.announcement;
 $('launch-date').value=d.launch;$('end-date').value=d.end;
 $('end-date').max=businessToday();
 $('control-field').value=state.split;$('control-value').value=state.splitValues.join(', ');
 $('control-reviewed').checked=state.reviewed;
 $('mode-selection').querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===state.mode));
 sourceStatus(state.status);
}
function sourceStatus(status){
 state.status=status;
 $('source-status').textContent=status;
 $('live-form').querySelector('button[type="submit"]').disabled=state.busy;
 $('apply-dates').disabled=state.busy;
 $('load-model').disabled=state.busy;
}
function parseDates(){
 const dates={start:$('start-date').value,announcement:$('announcement-date').value,launch:$('launch-date').value,end:$('end-date').value};
 if(!dates.start||!dates.end||dates.start>dates.end||D.days(dates.start,dates.end)>420)
  throw Error('Choose a valid window up to 420 days.');
 if(dates.announcement&&dates.announcement<=dates.start)throw Error('Start the baseline before announcement.');
 if(dates.launch&&(dates.launch<=dates.start||dates.announcement&&dates.launch<=dates.announcement))
  throw Error('Launch must follow the baseline and announcement.');
 if(dates.end>businessToday())throw Error('Data through cannot be in the future.');
 return dates;
}
function parseSettings(){
 const dates=parseDates();
 const split=$('control-field').value;
 const splitValues=split?[...new Set($('control-value').value.split(',').map(x=>x.trim()).filter(Boolean))]:[];
 if(split&&!splitValues.length)throw Error('Enter a value for the selected comparator split.');
 return {dates,split,splitValues,reviewed:Boolean(split&&$('control-reviewed').checked)};
}
async function get(path, params={}){
 if(staticExample)return staticExample.get(path,params);
 const response=await fetch(path+'?'+new URLSearchParams(params),{cache:'no-store'});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'The source could not be loaded.');
 return data;
}
async function loadLive(settings,filters={}){
 if(currentRefresh)await currentRefresh;
 await warehouseTail;
 if(state.busy||state.sellerBusy||state.rawBusy)return;
 const oldScope=state.filters.category_group?.[0]||'';
 const dims=EXEC_DIMS;
 const scope=filters.category_group?.[0]||'';
 const control=settings.split?{[settings.split]:settings.splitValues}:{};
 const sizingScope=Boolean(!settings.split&&state.live?.sizingScope);
 const requestFilters=sizingScope?{...SIZING_SCOPE,...filters}:filters;
 state.busy=true;sourceStatus('Loading US metrics from HDM…');render();
 try{
  const data=await get('/api/metrics',{site:'US',start:settings.dates.start,end:settings.dates.end>projectHorizon?settings.dates.end:projectHorizon,dimensions:dims.join(','),
   filters:JSON.stringify(requestFilters),control:JSON.stringify(control)});
  const catalog=Object.keys(filters).length&&state.live?state.live.catalog:data.catalog;
  const split=Boolean(settings.split);
  const observedSplit=split&&[...data.sales,...data.listings].some(r=>r.__cohort==='control');
  const splitName=split?({'sp_flag':'SP flag','b2c_c2c':'C2C / B2C','price_change_yn':'Fee-change flag'}[settings.split])+': '+settings.splitValues.join(', '):'';
  state.live={...data,catalog,split,splitName,sizingScope};state.manualLive=true;
  Object.assign(state,settings,{filters,scope,mode:'live'});persistMilestones(settings.dates);
  const url=new URL(location.href);url.searchParams.delete('demo');history.replaceState(null,'',url);
  const msg='Loaded '+data.sales.length+' sales and '+data.listings.length+' listing date/cohort rows.'+
   (split&&!observedSplit?' Comparator values returned no rows.':'')+(data.warnings?.length?' '+data.warnings.join(' '):'');
  sourceStatus(msg);
  if($('source-dialog').open&&data.sales.length&&!data.warnings?.length&&(!split||observedSplit))$('source-dialog').close();
 }catch(error){
  state.scope=oldScope;sourceStatus(error.message);
  if(!$('source-dialog').open)$('source-dialog').showModal();
 }finally{state.busy=false;sourceStatus(state.status);render();}
}
async function loadModel(){
 if(currentRefresh)await currentRefresh;
 await warehouseTail;
 if(state.busy||state.sellerBusy||state.rawBusy)return;
 state.busy=true;sourceStatus('Loading the stored US weekly replay…');
 try{
  state.model=await get('/api/pricing-model',{site:'US',row_validity:'1',recent:'12'});
  state.mode='live';state.segment='';state.scope=state.filters.category_group?.[0]||'';
  const url=new URL(location.href);url.searchParams.delete('demo');history.replaceState(null,'',url);
  sourceStatus('Loaded '+state.model.source.rowCount+' candidate rows. '+state.model.source.weekBasis+'.');
  if($('source-dialog').open)$('source-dialog').close();
 }catch(error){sourceStatus(error.message);}
 finally{state.busy=false;sourceStatus(state.status);render();}
}
function chooseDemoScope(field,value){
 state.scope=field==='category_group'?value:'';
 state.marketFocus=field==='fcsd_vrtcl_name'?value:'';
 state.marketBand=field==='asp_buckets'?value:'';
}
function setScope(value,field='category_group'){
 if(isDemo()){chooseDemoScope(field,value);render();return;}
 if(state.live)loadLive({dates:state.dates,split:state.split,splitValues:state.splitValues,reviewed:state.reviewed},value?{[field]:[value]}:{});
 else{$('source-dialog').showModal();fillSources();}
}
function downloadTemplate(){
 const header=[...D.required,'forecast_fvf_usd','site'];
 const blob=new Blob([header.join(',')+'\n'],{type:'text/csv'});
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='us-minerva-template.csv';link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
async function loadMinervaRates(){
 const imported=state.rawImport;
 if(!imported||state.rawBusy)return;
 const rows=D.lookupRows(imported.rows);
 if(!rows.length){state.rawError='This export has no complete lookup keys.';render();return;}
 state.rawBusy=true;state.rawError='';render();
 try{
  if(currentRefresh)await currentRefresh;
  await warehouseTail;
  if(state.rawImport!==imported)return;
  const response=await fetch('/api/minerva-rate-lookup',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({rows})});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'The rate card could not be loaded.');
  if(state.rawImport===imported)state.rawRateRows=result.rows;
 }catch(error){if(state.rawImport===imported)state.rawError=error.message;}
 finally{if(state.rawImport===imported){state.rawBusy=false;render();}}
}
function acceptMinerva(raw,label){
 const target=state.page==='v3-minerva'?'v3-minerva':'land';
 if(raw.length>8*1024*1024)throw Error('Use a CSV export of up to 8 MB.');
 const parsed=D.minervaImport(raw,M.parseCSV);
 state.upload=parsed.rows;state.launchScope='';state.rawImport=parsed.raw;state.launchRead=parsed.raw?'minerva':'hdm';
 state.rawRateRows=[];state.rawError='';state.rawBusy=false;state.rawDetail='category';
 const choices=parsed.raw?.columns||[];
 state.rawBasis=choices.includes('fee_amt')?'fee_amt':choices.includes('net_amt')?'net_amt':choices[0]||'';
 state.uploadStatus='Imported '+(parsed.raw?.rows.length??parsed.rows.length)+' US '+(parsed.raw?'charge lines':'date/category rows')+' · '+label;
 switchMode('live');move(target);
 if(parsed.raw)loadMinervaRates();
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const value=b.dataset.value;
 switch(b.dataset.action){
 case 'page':if($('map-dialog').open)$('map-dialog').close();move(value);break;
 case 'refresh':loadExecutive();break;
 case 'map':openHypothesisMap();break;
 case 'readout':$('readout-dialog').showModal();break;
 case 'report':exportReadout(value);break;
 case 'scan-metric':state.metric.funnel=value;move('funnel');break;
 case 'seller-refresh':loadSellers(true);break;
 case 'tr-child':state.trPath.push(JSON.parse(value));state.trAxis='';state.table=0;render();break;
 case 'tr-up':state.trPath.pop();state.trAxis='';state.table=0;render();break;
 case 'tr-root':state.trPath=[];state.trAxis='';state.table=0;render();break;
 case 'mobile':state.mobile=state.mobile==='evidence'?'readout':'evidence';render();document.querySelector('.mobile-view')?.focus();break;
 case 'table':state.table=Number(value);render();document.querySelector('.pager button')?.focus();break;
 case 'sources':fillSources();$('source-dialog').showModal();break;
 case 'demo':switchMode('demo');break;
 case 'upload':$('minerva-file').click();break;
 case 'paste':$('minerva-error').textContent='';$('minerva-dialog').showModal();break;
 case 'template':downloadTemplate();break;
 case 'retry-rates':loadMinervaRates();break;
 case 'launch-hdm':state.launchRead='hdm';move('land');break;
 case 'launch-minerva':state.launchRead='minerva';move('land');break;
 case 'card-scope':if(isDemo()){chooseDemoScope('category_group',value);move('lead');}else{move('lead');setScope(value);}break;
 case 'pocket-scope':chooseDemoScope('category_group',value);move('funnel');break;
 case 'elastic-scope':chooseDemoScope('category_group',value);move('estimate');break;
 case 'launch-category':state.launchScope=value;state.launchRead='minerva';move('land');break;
 }
});
document.addEventListener('change',e=>{
 const key=e.target.dataset.setting;if(!key)return;const value=e.target.value;
 if(key==='scope'){const [field,label]=value?JSON.parse(value):['category_group',''];setScope(label,field);return;}
 if(key==='metric')state.metric[state.page==='pockets'?'funnel':state.page]=value;
 if(key==='launch-scope')state.launchScope=value;
 if(key==='raw-basis')state.rawBasis=value;
 if(key==='raw-detail')state.rawDetail=value;
 if(key==='tr-axis')state.trAxis=value;
 if(key==='tr-view')state.trView=value;
 if(key==='scan-grain')state.scanGrain=value;
 if(key==='seller-size')state.sellerSize=value;
 if(key==='rate-cut')state.band=value;
 if(key==='view-style')state.style=value;
 if(['segment','grain','walk'].includes(key))state[key]=value;
 state.table=0;render();document.querySelector('select[data-setting="'+key+'"]')?.focus({preventScroll:true});
});
$('refresh-button').onclick=()=>{if(V3?.has(state.page))V3.enter(state.page,true);else if(V?.has(state.page)&&!isDemo())V.refresh?.(state.page);else loadExecutive();};
$('source-button').onclick=()=>{fillSources();$('source-dialog').showModal();};
$('methods-button').onclick=()=>$('methods-dialog').showModal();
$('mode-selection').addEventListener('click',e=>{const mode=e.target.closest('[data-mode]')?.dataset.mode;if(mode)switchMode(mode);});
$('live-form').addEventListener('submit',e=>{
 e.preventDefault();try{state.endPinned=true;loadLive(parseSettings(),state.filters);}
 catch(error){sourceStatus(error.message);}
});
$('load-model').onclick=loadModel;
$('apply-dates').onclick=()=>{
 try{
  const dates=parseDates();
  if(dates.start!==state.dates.start||dates.end!==state.dates.end){state.live=null;state.exec=null;state.manualLive=false;state.filters={};}
  state.dates=dates;state.endPinned=true;persistMilestones(dates);sourceStatus('Date windows updated.');switchMode('live');
 }catch(error){sourceStatus(error.message);}
};
$('control-field').onchange=()=>{$('control-reviewed').checked=false;};
$('control-value').oninput=()=>{$('control-reviewed').checked=false;};
$('minerva-file').addEventListener('change',async e=>{
 const input=e.target,file=input.files[0];input.value='';if(!file)return;
 try{
  if(!/\.csv$/i.test(file.name)||file.size>8*1024*1024)throw Error('Select a CSV export of up to 8 MB.');
  acceptMinerva(await file.text(),file.name);
 }catch(error){
  state.uploadStatus='Import failed: '+error.message+(state.upload.length?' Previous file is still active.':'');
  render();window.alert(state.uploadStatus);
 }
});
$('minerva-form').addEventListener('submit',e=>{
 e.preventDefault();
 try{
  acceptMinerva($('minerva-text').value,'Pasted CSV');
  $('minerva-text').value='';$('minerva-dialog').close();$('question').focus();
 }catch(error){$('minerva-error').textContent=error.message;}
});
$('prev').onclick=()=>adjacent(-1);$('next').onclick=()=>adjacent(1);
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||/^(INPUT|TEXTAREA|SELECT|BUTTON|A|CANVAS)$/.test(e.target.tagName)||
  document.querySelector('dialog[open]'))return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();adjacent(e.key==='ArrowLeft'?-1:1);}
});
window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(pageMap.has(id)&&id!==state.page)move(id);});
const EXEC_DIMS=['site_name','category_group','sp_flag','b2c_c2c','price_change_yn','lstg_cndtn','asp_buckets','fcsd_vrtcl_name','rev_rollup'];
const SIZING_SCOPE={rev_rollup:['US'],sp_flag:['0']};
let currentRefresh=null;
function loadExecutive(){
 if(isDemo()||state.busy||state.sellerBusy||state.rawBusy)return currentRefresh;
 if(currentRefresh)return currentRefresh;
 if(!state.endPinned)state.dates.end=D.add(businessToday(),-1);
 state.autoBusy=true;state.liveError='';state.modelError='';render();
 const dates={...state.dates};
 currentRefresh=(async()=>{
  await warehouseTail;
  try{
   const data=await get('/api/metrics',{site:'US',start:dates.start,end:dates.end>projectHorizon?dates.end:projectHorizon,
    dimensions:EXEC_DIMS.join(','),filters:JSON.stringify(SIZING_SCOPE),executive:'1'});
   state.exec={...data,split:false,sizingScope:true};
   if(!state.manualLive)state.live=state.exec;
   if(!data.sales?.length)state.liveError='No eligible sales rows in the current date window.';
   else if(data.warnings?.length)state.liveError=data.warnings.join(' ');
  }catch(e){state.liveError=e.message+(state.exec?' Previously loaded observations are shown.':'');}
  render();
  try{state.model=await get('/api/pricing-model',{site:'US',row_validity:'1',recent:'12'});}
  catch(e){state.modelError=e.message+(state.model?' Previously loaded replay is shown.':'');}
 })().finally(()=>{
  state.autoBusy=false;state.lastRefresh=Date.now();currentRefresh=null;
  render();
  if(state.page==='seller'&&!isDemo()&&!state.seller&&!state.sellerBusy&&!state.sellerError)loadSellers();
 });
 return currentRefresh;
}
async function loadSellers(refresh=false){
 if(isDemo()||state.sellerBusy||state.busy||state.rawBusy)return;
 if(currentRefresh){await currentRefresh;if(state.page==='seller'&&!state.sellerBusy)loadSellers(refresh);return;}
 await warehouseTail;
 if(state.sellerBusy)return;
 const latest=latestPoint('gmv');
 const anchor=latest?.date||state.dates.end;
 const weekEnd=D.add(anchor,-((new Date(anchor+'T00:00:00Z').getUTCDay()+1)%7));
 const recent=weekEnd>sellerBaseline.pre_end?{recent_start:D.add(weekEnd,-6),recent_end:weekEnd}:{};
 state.sellerBusy=true;state.sellerError='';render();
 try{state.seller=await get('/api/us-seller-scan',{...sellerBaseline,...recent});}
 catch(e){state.sellerError=e.message+(state.seller?' Prior loaded seller view is shown.':'');}
 finally{state.sellerBusy=false;render();}
}
function openHypothesisMap(){
 $('hypothesis-list').innerHTML=order.map(p=>`<button type="button" class="ghost" data-action="page" data-value="${p.id}"${p.id===state.page?' aria-current="page"':''}>
  <span>${safe(P[p.p].label)}</span><strong>${safe(p.title)}</strong></button>`).join('');
 $('map-dialog').showModal();
}
function imageForPlot(plot){
 if(!plot)return '';
 const canvas=document.createElement('canvas');
 Object.assign(canvas.style,{position:'fixed',left:'-9999px',width:'880px',height:'335px'});
 document.body.append(canvas);
 try{drawChart(canvas,plot);return canvas.toDataURL('image/png');}
 finally{canvas.remove();}
}
function reportPackage(){
 const asOf=latestPoint('gmv')?.date||state.dates.end;
 const list=['scope','summary','q1','v2-rates','land','scan','v2-factors','v2-elasticity'];
 return {asOf,mode:isDemo()?'Synthetic walkthrough':'US FVF operating read',
  sections:list.map(id=>{
   const config=pageMap.get(id),c=pageContent(id);
   const markup=new DOMParser().parseFromString(c.html||'','text/html');
   const data=[...markup.querySelectorAll('.stat')].map(e=>e.querySelector('span')?.textContent+' · '+e.querySelector('b')?.textContent);
   data.push(...[...markup.querySelectorAll('.v2-numbers>div')].map(e=>[...e.children].map(child=>child.textContent.trim()).join(' · ')));
   if(!data.length)data.push(...[...markup.querySelectorAll('tbody tr')].slice(0,4).map(r=>[...r.cells].map(cell=>cell.textContent).join(' · ')));
   data.push(...[...markup.querySelectorAll('.v2-source-line')].map(e=>e.textContent.trim().replace(/\s+/g,' ')));
   return {phase:P[config.p].label,title:config.title,hypothesis:config.hyp,
    highlights:[...data,c.head+'. '+c.copy],confidence:c.conf+' · '+c.why+' '+c.footer,
    chartTitle:config.evidence,chart:imageForPlot(c.plot)};
  })};
}
function fileDownload(content,name,type){
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));
 link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function exportReadout(kind){
 if(!R){$('report-status').textContent='Report module unavailable. Refresh the tracker.';return;}
 try{
  const date=latestPoint('gmv')?.date||state.dates.end;
  if(kind==='csv'){
   const rows=[...scanRows('daily'),...scanRows('weekly')];
   if(!rows.length){$('report-status').textContent='Load live evidence before exporting an observed scan.';return;}
   fileDownload(R.scanCsv(date,rows),'us-fvf-scan-'+date+'.csv','text/csv;charset=utf-8');
  }else{
   const report=reportPackage();
   if(kind==='copy')await navigator.clipboard.writeText(R.talkingPoints(report));
   else fileDownload(R.slideHtml(report),'us-fvf-readout-'+date+'.html','text/html;charset=utf-8');
  }
  $('report-status').textContent=kind==='copy'?'Talking points copied.':'Download prepared.';
 }catch(error){$('report-status').textContent=error.message;}
}

let warehouseTail=Promise.resolve(), v2PlanPending=null, sellerV2Pending=null, sellerV2Data=null, sellerV2Error='';
async function requestStoryEvidence(path,params){
 const deadline=Date.now()+240000;
 for(;;){
  try{return await get(path,params);}
  catch(error){
   const busy=/another HDM request|initial evidence load is still running/i.test(error.message);
   if(!path.startsWith('/api/us-v3-')||!busy||Date.now()>=deadline)throw error;
   await new Promise(resolve=>setTimeout(resolve,7500));
  }
 }
}
function queueV2(path,params){
 const previous=warehouseTail;
 const v1=currentRefresh;
 const work=previous.then(async()=>{
  // A V1 refresh captures the current tail before it starts. Never wait on
  // requests enqueued after that capture in both directions.
  if(v1)await v1;
  return requestStoryEvidence(path,params);
 });
 warehouseTail=work.then(()=>undefined,()=>undefined);
 return work;
}
function loadV2Plan(refresh=false){
 if(isDemo()||v2PlanPending||(!refresh&&state.model))return v2PlanPending;
 v2PlanPending=queueV2('/api/pricing-model',{site:'US',row_validity:'1',recent:'12'})
  .then(d=>{state.model=d;state.modelError='';})
  .catch(error=>{state.modelError=error.message;})
  .finally(()=>{v2PlanPending=null;contextRender();});
 return v2PlanPending;
}
function contextRender(){render();}
function loadSellerV2(refresh=false,observedThrough){
 if(window.USV3?.sellerDecilesDeferred)return;
 if(sellerV2Pending||(!refresh&&sellerV2Data?.grouping==='decile'))return;
 const date=observedThrough||latestPoint('gmv')?.date||state.dates.end;
 const weekEnd=D.add(date,-((new Date(date+'T00:00:00Z').getUTCDay()+1)%7));
 const recent={recent_start:D.add(weekEnd,-6),recent_end:weekEnd};
 sellerV2Error='';
 sellerV2Pending=queueV2('/api/us-seller-scan',{pre_start:'2029-01-01',pre_end:'2029-03-31',...recent,grouping:'decile'})
  .then(d=>{sellerV2Data=d;})
  .catch(async error=>{
   sellerV2Error=error.message;render();
   if(sellerV2Data?.rows?.length)return;
   sellerV2Data=state.seller||await queueV2('/api/us-seller-scan',{...sellerBaseline,...recent});
  })
  .catch(error=>{sellerV2Error+=' '+error.message;})
  .finally(()=>{sellerV2Pending=null;render();});
}
const V=window.USV2?.install({D,action,fmt,safe,table,statBand,empty,chartWalk,chartLine,series,drawChart,
 state:()=>state,request:queueV2,loadPlan:loadV2Plan,loadSellerDeciles:loadSellerV2,
 sellerDeciles:()=>window.USV3?.sellerDecilesDeferred?{rows:[],message:'Fixed seller exposure cohorts are deferred.'}:
  sellerV2Data?{...sellerV2Data,message:sellerV2Error||null}:sellerV2Error?{rows:[],message:sellerV2Error}:null,
 render,move});
const V3=window.USV3?.install({D,action,fmt,safe,chartWalk,chartLine,series,drawChart,
 state:()=>state,request:queueV2,render,move,businessToday,supplyPostStart:plannedAnnouncement,plannedLaunch});

const initial=location.hash.slice(1);if(pageMap.has(initial))state.page=initial;
if(staticExample)Object.assign(state,staticExample.minerva(D));
render();
if(!isDemo()){if(V3?.has(state.page))V3.enter(state.page);else if(V?.has(state.page))V.enter(state.page);else loadExecutive();}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&!isDemo()&&Date.now()-state.lastRefresh>15*60*1000){
  if(V3?.has(state.page))V3.enter(state.page);else if(V?.has(state.page))V.enter(state.page);else loadExecutive();
 }
});
})();
