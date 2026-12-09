/* Evidence adapters for the US FVF story. Fee rates are fractions internally. */
(function(root) {
'use strict';
const DAY = 86400000;
const add = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const days = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1;
const finite = Number.isFinite;
const ratio = (n, d) => finite(n) && finite(d) && d > 0 ? n / d : null;
const yoy = (n, d) => {const r = ratio(n, d); return r === null ? null : r - 1;};
const sum = values => values.length && values.every(finite) ? values.reduce((a, b) => a + b, 0) : null;
const round = (n, places = 2) => Number(n.toFixed(places));
const demoDates = {start:'2029-12-01', announcement:'2030-01-10', launch:'2030-02-07', end:'2030-06-30'};
const categories = [
 ['Cell phones','FC',92,8.5], ['Parts & accessories','FC',35,10.5], ['Trading cards','FC',0,9.2],
 ['Business & industrial','Non-FC',145,12.7], ['Art & collectibles','Non-FC',120,11.7], ['Home & garden','Non-FC',78,11.9]
];
const priceBands = ['<$50','$50–100','$100–500','$500–1K','$1K+'];
const fields = {
 gmv:['GMV','usd'], si:['Sold items','num'], item_count:['Live listings','num'],
 new_item_count:['New listings','num'], ended_item_count:['Ended listings','num'],
 listing_price:['Live listing price','usd'], new_price:['New listing price','usd'], ended_price:['Ended listing price','usd'],
 live_sellers:['Live sellers','num'], new_sellers:['New sellers','num'], churn_sellers:['Churned sellers','num'],
 gross_tr:['Gross variable FVF TR','rate'], net_tr:['Net variable FVF TR','rate'],
 gross_fee:['Gross variable FVF','usd'], net_fee:['Net variable FVF','usd'],
 asp:['Sold ASP','usd'], ads:['Promoted Listings revenue','usd'], subs:['Store subscription revenue','usd']
};
const availability = {
 live_sellers:'Requires a seller lifecycle feed with a fixed cohort and churn definition.',
 new_sellers:'Requires a seller lifecycle feed with a fixed new-seller definition.',
 churn_sellers:'Requires a seller lifecycle feed with a fixed churn definition.',
 new_price:'Requires prices for newly created listings. HDM supplies an average for live listings.',
 ended_price:'Requires prices for ended listings. HDM supplies an average for live listings.',
 ads:'Requires a Promoted Listings revenue feed.',
 subs:'Requires a Store subscription revenue feed.'
};
const liveMetric = (payload, metric, start, end, grain='daily') => {
 if (!payload || !start || !end || start > end || !root.Tracker.metrics[metric]) return [];
 const m = root.Tracker;
 const options = {start,end,grain,control:payload.split?{__cohort:['control']}:{},filters:{}};
 const raw = m.metrics[metric].fee
   ? m.feeSeries(payload.revenue || [],payload.sales || [],metric,'variable',options)
   : m.series(payload[m.metrics[metric].branch] || [],metric,options);
 const scale = fields[metric][1] === 'rate' ? 100 : 1;
 return raw.map(r => ({date:r.period,ty:finite(r.cy)?r.cy/scale:null,ly:finite(r.ly)?r.ly/scale:null,
  ctl:finite(r.control)?r.control/scale:null,ctlLy:finite(r.controlLy)?r.controlLy/scale:null,partial:r.partial,
  yoy:finite(r.yoy)?r.yoy/100:null,controlYoy:finite(r.controlYoy)?r.controlYoy/100:null}));
};
function demoDaily(date, metric, selected, segment, control, band) {
 const t = days('2029-12-01', date) - 1;
 const announced = date >= demoDates.announcement, launched = date >= demoDates.launch;
 const pulse = launched ? Math.min(1,.48 + Math.max(0,days(demoDates.launch,date))*.034) : announced ? .29 : 0;
 const picked = categories.filter(c => (!selected || c[0]===selected) && (!segment || c[1]===segment));
 const rows = picked.map(([label,,shock,oldRate]) => {
  const i = categories.findIndex(c=>c[0]===label);
  const weekday = 1+.14*Math.sin(t*2*Math.PI/7-.3);
  const shape = 1+.055*Math.sin(t*.38+i*.72);
  const bandIndex = priceBands.indexOf(band);
  const bandScale = bandIndex < 0 ? 1 : [.78, .85, 1, 1.24, 1.46][bandIndex];
  const share = bandIndex < 0 ? 1 : [.14, .17, .36, .20, .13][bandIndex];
  const change = shock/145*bandScale;
  const noise = .013*Math.sin(t*1.88+i);
  const ctlNoise = (control==='SP'?.025:control==='C2C'?.012:.018)+.007*Math.sin(t*.31)
    +(launched?(control==='SP'?-.011:control==='C2C'?-.025:.003)*pulse:0);
  const step = (launched && days(demoDates.launch,date)<8 && i===3)?-.17*bandScale:0;
  const baseGmv = (880000+i*141000)*weekday*shape*share;
  const baseSi = baseGmv/(46+i*8);
  const baseListings = (320000+i*41000)*shape*share;
  const baseNew = (5500+i*620)*weekday*shape*share;
  const baseEnded = baseNew*.75;
  const basePrice = bandIndex<0?55+i*12:[34,78,236,735,1490][bandIndex];
  const baseSellers = (71000+i*9500)*share;
  const d = {
   gmv:[baseGmv,.042+noise-(launched?pulse*change*.082:0),baseGmv],
   si:[baseSi,.043+noise-pulse*change*.098,baseGmv],
   item_count:[baseListings,.026+noise-pulse*change*.053,baseGmv],
   new_item_count:[baseNew,.031+noise-pulse*change*.112+step,baseGmv],
   ended_item_count:[baseEnded,.019+noise+pulse*change*.065,baseGmv],
   listing_price:[basePrice,.012+noise+pulse*change*.048,baseListings],
   new_price:[basePrice*.97,.016+noise+pulse*change*.062,baseNew],
   ended_price:[basePrice*1.04,.015+noise+pulse*change*.026,baseEnded],
   live_sellers:[baseSellers,.024+noise-pulse*change*.021,baseGmv],
   new_sellers:[baseSellers*.019,.032+noise-pulse*change*.047,baseGmv],
   churn_sellers:[baseSellers*.008,.013+noise+pulse*change*.046,baseGmv],
   gross_tr:[oldRate/100,launched?shock/(oldRate*100)*(bandIndex<0?1:[1,.98,1,.78,.42][bandIndex])*(1-.07*Math.exp(-Math.max(0,days(demoDates.launch,date))/6)):0,baseGmv],
   asp:[baseGmv/baseSi,(1+.042+noise-(launched?pulse*change*.082:0))/(1+.043+noise-pulse*change*.098)-1,baseSi],
   ads:[baseGmv*.017,.067+noise-(launched?pulse*change*.111:0),baseGmv],
   subs:[baseGmv*.006,.022+noise-(launched?pulse*change*.018:0),baseGmv]
  };
  d.gross_fee = [baseGmv*oldRate/100,(1+d.gmv[1])*(1+d.gross_tr[1])-1,baseGmv];
  d.net_tr = [d.gross_tr[0]*.91,d.gross_tr[1],baseGmv];
  d.net_fee = [d.gross_fee[0]*.91,d.gross_fee[1],baseGmv];
  const [base,response,weight] = d[metric];
  const tyWeight = ['gross_tr','net_tr'].includes(metric) ? d.gmv[0]*(1+d.gmv[1]) : metric==='asp' ? d.si[0]*(1+d.si[1]) : weight*(1+d.item_count[1]);
  return {ty:base*(1+response),ly:base,ctl:base*.29*(1+ctlNoise),ctlLy:base*.29,weight,tyWeight};
 });
 const average = ['listing_price','new_price','ended_price','asp','gross_tr','net_tr'].includes(metric);
 const total = key => {
  const weight = key==='ty'?'tyWeight':'weight';
  // A control cohort is indexed against its own base. Rates and prices stay on their original scale.
  return average?ratio(sum(rows.map(r=>r[key]*r[weight]*(key.startsWith('ctl')?1/.29:1))),sum(rows.map(r=>r[weight])))
   :sum(rows.map(r=>r[key]));
 };
 const ty=total('ty'),ly=total('ly'),ctl=total('ctl'),ctlLy=total('ctlLy');
 return {date,ty,ly,ctl,ctlLy,yoy:yoy(ty,ly),controlYoy:yoy(ctl,ctlLy),
  weights:average ? Object.fromEntries(['ty','ly','ctl','ctlLy'].map(k=>[k,sum(rows.map(r=>r[k==='ty'?'tyWeight':'weight']))])) : null};
}
function demoSeries(metric,start,end,grain,scope,segment,control,band) {
 if (!start || !end || start>end || !fields[metric]) return [];
 const groups=new Map();
 for(let date=start;date<=end;date=add(date,1)){
  const key=grain==='daily'?date:grain==='weekly'?add(date,-new Date(date+'T00:00:00Z').getUTCDay()):grain==='monthly'?date.slice(0,7)+'-01':start;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(demoDaily(date,metric,scope,segment,control,band));
 }
 return [...groups].map(([date,rows])=>{
  const o={date,partial:grain==='weekly'&&rows.length!==7};
  for(const k of ['ty','ly','ctl','ctlLy']){
   if(rows[0].weights)o[k]=ratio(sum(rows.map(r=>r[k]*r.weights[k])),sum(rows.map(r=>r.weights[k])));
   else o[k]=finite(rows[0][k])?sum(rows.map(r=>r[k]))/(['item_count','live_sellers'].includes(metric)?rows.length:1):null;
  }
  o.yoy=yoy(o.ty,o.ly);o.controlYoy=yoy(o.ctl,o.ctlLy);
  return o;
 });
}
function windows(dates) {
 const {start,announcement,launch,end}=dates;
 const valid = Boolean(launch && launch>start);
 const preEnd=valid?add(announcement>start&&announcement<=launch?announcement:launch,-1):end;
 return {pre:[start,preEnd<end?preEnd:end],post:valid&&launch<=end?[launch,end]:null,
  lead:announcement&&announcement<=end?[announcement,launch&&launch<=end?add(launch,-1):end]:null,
  early:valid&&launch<=end?[launch,add(launch,20)<end?add(launch,20):end]:null};
}
function counterfactual(pre,post) {
 if(!pre||!post)return {expected:null,gap:null,raw:null,adjusted:null};
 const preRatio=ratio(pre.ty,pre.ly), ctlPre=ratio(pre.ctl,pre.ctlLy);
 const ctlPost=ratio(post.ctl,post.ctlLy), acceleration=ratio(ctlPost,ctlPre);
 const rawExpected=finite(preRatio)&&finite(post.ly)?post.ly*preRatio:null;
 const expected=finite(rawExpected)&&finite(acceleration)?rawExpected*acceleration:null;
 return {expected,gap:finite(expected)&&finite(post.ty)?post.ty-expected:null,raw:yoy(post.ty,rawExpected),adjusted:yoy(post.ty,expected)};
}
function elasticity(pre,post,preFee,postFee,replayed,eligible) {
 const c=counterfactual(pre,post);
 const shock=yoy(postFee?.ty,preFee?.ty);
 const divide=(n,d)=>finite(n)&&finite(d)&&Math.abs(d)>=.005?n/d:null;
 return {...c,shock,rawE:divide(c.raw,shock),adjustedE:eligible?divide(c.adjusted,shock):null,replayE:eligible?divide(c.adjusted,replayed):null};
}
function bridge(base,actual,listBase,listActual,soldBase,soldActual) {
 const a=ratio(soldBase,listBase),b=ratio(soldActual,listActual),p=ratio(base,soldBase),q=ratio(actual,soldActual);
 if(![a,b,p,q].every(finite))return [];
 return [['Expected',base],['Supply',(listActual-listBase)*a*p],['Sell-through',listActual*(b-a)*p],
  ['Sold ASP',listActual*b*(q-p)],['Actual',actual]];
}
function revenueBridge(expectedGmv,actualGmv,preRate,postRate) {
 if(![expectedGmv,actualGmv,preRate,postRate].every(finite))return [];
 return [['Baseline FVF',expectedGmv*preRate],['GMV movement',(actualGmv-expectedGmv)*preRate],
  ['FVF rate change',actualGmv*(postRate-preRate)],['Actual FVF',actualGmv*postRate]];
}
const required = ['date','pricing_category','gmv_usd','old_fvf_usd','proposed_fvf_usd','actual_fvf_usd'];
function parseMinerva(raw, parseCSV) {
 const seen=new Set();
 return parseCSV(raw).map((r,i)=>{
  const line=i+2, date=r.date?.trim(), category=r.pricing_category?.trim();
  if(required.some(k=>!(k in r)))throw Error('CSV needs ' + required.join(', ') + '.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!finite(Date.parse(date))||add(date,0)!==date||!category||category.length>120)
   throw Error('Check the date and pricing category on row '+line+'.');
  if(r.site?.trim() && r.site.trim().toUpperCase()!=='US')throw Error('Only US rows can be imported (row '+line+').');
  const key=JSON.stringify([date,category]); if(seen.has(key))throw Error('Row '+line+' repeats the date and category. Export one row per pair.');
  seen.add(key);
  function amount(k, optional=false){
   const s=r[k]?.trim();
   if(!s&&optional)return null;
   if(!s||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(s)||!finite(Number(s)))
    throw Error('Use a numeric USD amount in '+k+' on row '+line+'.');
   return Number(s);
  }
  const gmv=amount('gmv_usd'),old=amount('old_fvf_usd'),proposed=amount('proposed_fvf_usd'),actual=amount('actual_fvf_usd'),
    forecast=amount('forecast_fvf_usd',true);
  if(gmv<=0)throw Error('GMV must be positive on row '+line+'.');
  return {date,category,gmv,old,proposed,actual,forecast};
 });
}
const paidStoreProducts = new Set(['3','4','5','102']);
const otherStoreProducts = new Set(['0','1','101']);
const feeNames = {fee_amt:'Fee amount',net_amt:'Net amount (NET_AMT)',final_base_fee:'Final base fee',rack_fee:'Rack fee'};
function numberField(s){
 const value=s?.trim();
 return value&&/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)&&finite(Number(value))?Number(value):null;
}
function idField(v){
 const s=v?.trim();
 return s&&/^[0-9]{1,18}$/.test(s)&&Number(s)>0?s:null;
}
function conditionField(v){
 const s=v?.trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
 if(['new','electronics new','1000','1750'].includes(s))return 'New';
 if(['used','non new','electronics non new','1500','2000','2010','2020','2030','2500','2750','3000','4000','5000','6000'].includes(s))return 'Non New';
 if(['other','others','7000'].includes(s))return 'Others';
 return null;
}
function rawMinerva(rows){
 const headers=rows[0]||{},columns=Object.keys(feeNames).filter(k=>k in headers);
 if(!('line_item' in headers)||!columns.length||!('sale_date' in headers||'trxn_date' in headers||'date' in headers))
  throw Error('Raw Minerva needs ITEM_ID, LINE_ITEM, a sale date, and a fee amount column.');
 if(rows.length>2000)throw Error('Use a raw Minerva sample of up to 2,000 rows.');
 const seen=new Set(), accepted=[],excluded={};
 const skip=reason=>{excluded[reason]=(excluded[reason]||0)+1;};
 for(const [index,r] of rows.entries()){
  const siteText=r.site?.trim().toUpperCase()||'0',site=siteText==='US'?0:Number(siteText);
  if(!['0','100','US'].includes(siteText)){skip('Other site');continue;}
  if(r.fee_type&&r.fee_type.trim().toLowerCase()!=='finalvaluefee20'){skip('Other fee type');continue;}
  if(r.is_special_pricing&&r.is_special_pricing.trim().toUpperCase()!=='REGULAR'){skip('Special pricing');continue;}
  const date=(r.sale_date||r.trxn_date||r.date||'').trim().slice(0,10),item=idField(r.item_id);
  const gmv=numberField(r.line_item);
  if(!item||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!finite(Date.parse(date))||add(date,0)!==date||!finite(gmv)||gmv<=0){
   skip('Invalid item, date, or line item');continue;
  }
  const trx=idField(r.trx_id||r.transaction_id),checkout=idField(r.xo_trxn_id);
  const id=trx||checkout;
  if(id){
   const key=[site,item,id].join(':');
   if(seen.has(key))throw Error('Repeated item and transaction on CSV row '+(index+2)+'. Supply one variable FVF charge per transaction line.');
   seen.add(key);
  }
  const leaf=idField(r.leaf_categ_id||r.leaf_category_id||r.charged_category_hierarchy?.trim().split(':').at(-1));
  const explicit=(r.store_flag||r.store_condition||'').trim().toLowerCase().replace(/[_-]+/g,' ');
  const product=r.subs_at_trxn?.trim();
  const store=['1','store','yes'].includes(explicit)?1:['0','no store','non store','no'].includes(explicit)?0:
   explicit?null:paidStoreProducts.has(product)?1:otherStoreProducts.has(product)?0:null;
  const condition=conditionField(r.item_condition||r.lstg_cndtn||r.item_cndtn_id);
  const listedText=r.listing_date?.trim().slice(0,10);
  const listed=listedText&&/^\d{4}-\d{2}-\d{2}$/.test(listedText)&&finite(Date.parse(listedText))&&
   add(listedText,0)===listedText&&listedText<=date?listedText:null;
  const qty=numberField(r.qty||r.quantity);
  const reported=Object.fromEntries(columns.map(k=>[k,numberField(r[k])]));
  const focusTag=(r.fc_status||r.focus_status||r.fc_share_flag||'').trim().toUpperCase().replace(/[ _-]/g,'');
  const focus=focusTag==='FC'||focusTag==='1'?'FC':focusTag==='NONFC'||focusTag==='0'?'Non-FC':null;
  const pricingId=idField(r.pricing_category_id);
  accepted.push({key:index+1,date,item,site,trx,checkout,leaf,store,condition,listed,gmv,focus,pricingId,
   qty:Number.isSafeInteger(qty)&&qty>0?qty:null,reported});
 }
 if(!accepted.length)throw Error('No eligible US variable FVF charge rows found in this CSV.');
 return {rows:accepted,columns,excluded};
}
function minervaImport(raw,parseCSV){
 const rows=parseCSV(raw);
 const aliases={fee_amount:'fee_amt',line_item_value:'line_item',store_status:'store_condition'};
 const headers=Object.keys(rows[0]).map(original=>{
  const key=original.replace(/[\s-]+/g,'_');
  return [original,aliases[key]||key];
 });
 if(!headers.some(([,key])=>key==='item_id'))return {raw:null,rows:parseMinerva(raw,()=>rows)};
 if(new Set(headers.map(([,key])=>key)).size!==headers.length)throw Error('Repeated Minerva column after normalizing the headers.');
 return {raw:rawMinerva(rows.map(r=>Object.fromEntries(headers.map(([original,key])=>[key,r[original]])))),rows:[]};
}
function lookupRows(rows){
 return rows.filter(r=>r.leaf&&r.store!==null)
  .map(({key,site,item,trx,checkout,date,leaf,condition,store,listed})=>({key,site,item,trx,checkout,date,leaf,condition,store,listed}));
}
function cardFee(rule,gmv,qty,version){
 if(!rule||!finite(gmv)||gmv<=0||!Number.isSafeInteger(qty)||qty<=0)return null;
 const r1=rule[version+'_r1'],t1=rule[version+'_t1'],r2=rule[version+'_r2'],t2=rule.old_t2,r3=rule.old_r3;
 if(!finite(r1)||r1<0||!finite(t1)||t1<0||!['Y','N'].includes(rule.cumulative_yn))return null;
 const cumulative=rule.cumulative_yn==='Y',upper=gmv>t1*qty||(rule.pricing_category_ag==='Athletic Shoes'&&!cumulative&&gmv===t1*qty);
 if(cumulative&&r3!==null&&(!finite(r3)||r3<0||!finite(t2)||t2<t1))return null;
 if(!upper)return gmv*r1;
 if(!finite(r2)||r2<0)return null;
 if(!cumulative)return gmv*r2;
 const second=t1*qty*r1+(gmv-t1*qty)*r2;
 if(r3===null||gmv<=t2*qty)return second;
 return version==='old'||rule.pricing_category_ag==='Watches, Parts & Accessories'?second+(gmv-t2*qty)*(r3-r2):null;
}
function resolvedMinerva(records,lookups,basis){
 const matches=new Map(lookups.map(r=>[r.key,r]));
 return records.map(r=>{
  const match=matches.get(r.key),rule=match?.rule,actual=r.reported[basis],proposed=cardFee(rule,r.gmv,r.qty,'new');
  let status=match?.status||(!r.leaf?'Missing charged leaf':r.store===null?'Unknown store status':
   (!r.condition&&!r.trx&&!r.checkout)?'Missing transaction key':'Awaiting rate lookup');
  if(rule&&!finite(proposed))status=r.qty===null?'Missing quantity':'Unsupported tier or rate';
  if(rule&&!finite(actual))status='Missing selected fee amount';
  return {date:r.date,category:rule?.pricing_category_ag||'Unmatched',leaf:r.leaf,
   store:r.store===1?'Store':r.store===0?'No Store':null,condition:match?.condition||r.condition,focus:r.focus,pricingId:r.pricingId,
   unitValue:r.qty?r.gmv/r.qty:null,gmv:r.gmv,actual,proposed,old:cardFee(rule,r.gmv,r.qty,'old'),forecast:null,status};
 });
}
function launchRates(rows) {
 if (!rows.length) return {old:null,proposed:null,actual:null,forecast:null,gmv:null,gap:null,landed:null,days:0};
 const gmv=sum(rows.map(r=>r.gmv)), rates={};
 for(const field of ['old','proposed','actual','forecast'])rates[field]=ratio(sum(rows.map(r=>r[field])),gmv);
 const lift=finite(rates.proposed)&&finite(rates.old)?rates.proposed-rates.old:null;
 return {...rates,gmv,gap:finite(rates.actual)&&finite(rates.proposed)?(rates.actual-rates.proposed)*10000:null,
  landed:finite(lift)&&finite(rates.actual)&&Math.abs(lift)>=.0001?(rates.actual-rates.old)/lift:null,days:new Set(rows.map(r=>r.date)).size};
}
function demoLaunch(){
 return Array.from({length:21},(_,d)=>categories.map(([category,,shock,oldRate],i)=>{
  const date=add(demoDates.launch,d),gmv=(820000+i*193000)*(1+.10*Math.sin(d*.8)),old=gmv*oldRate/100,
    proposed=old+gmv*shock/10000,forecast=old+(proposed-old)*(.93+.06*d/20);
  return {date,category,gmv,old,proposed,forecast,actual:proposed-gmv*(i===3?Math.max(1,47-5*d):6*Math.exp(-d/4))/10000};
 })).flat();
}
function candidateRows(payload){
 if(!payload)return [];
 const populated=payload.weeks.filter(([, , , rows])=>rows.length);
 // Start with the most recent complete stored week, preserving the source calendar.
 const week=populated.filter(([,a,b])=>days(a,b)===7).at(-1)||populated.at(-1);
 if(!week)return [];
 const [date,,,rows]=week, d=payload.dimensions, nulls=payload.source?.nullCounts;
 const validIndex=payload.source?.rowValidityIndex;
 const amountValid=!nulls?.old_variable_fvf_usd&&!nulls?.proposed_variable_fvf_usd&&!nulls?.priced_gmv_usd;
 const bandLabels=['Unknown','≤ $10','$10–150','$150–1,000','$1,000–2,500','$2,500–5,000','$5,000–7,500','$7,500–10,000','$10,000–<15,000','≥ $15,000'];
 return rows.map(row=>{
  const paired=validIndex===13?row[13]===1:amountValid;
  return {date,category:d[1][row[1]]||'Unmapped',segment:({'1':'FC','0':'Non-FC'})[d[2][row[2]]]||'Unmapped',
   band:bandLabels[Number(d[5][row[5]])]||'Unmapped',gmv:row[9],old:paired?row[10]:null,proposed:paired?row[11]:null,sellers:null};
 });
}
function demoExposure(){
 return categories.flatMap(([category,segment,shock,oldRate],i)=>priceBands.map((band,j)=>{
  const gmv=[.14,.17,.36,.20,.13][j]*(13000000+i*4300000),absShock=shock*[1,.98,1,.78,.42][j];
  return {category,segment,band,gmv,old:gmv*oldRate/100,proposed:gmv*(oldRate/100+absShock/10000),
   // In the synthetic example, each seller is assigned to exactly one exposure cell.
   sellers:Math.round((1+i*.21)*[1180,920,1310,560,310][j])};
 }));
}
function signal(points, reference, minimum=14) {
 // Median absolute deviation is used only with a separate pre-event baseline.
 const xs=reference.map(p=>p.yoy).filter(finite).sort((a,b)=>a-b);
 const med=a=>a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2;
 const center=xs.length>=minimum?med(xs):null;
 const mad=finite(center)?med(xs.map(v=>Math.abs(v-center)).sort((a,b)=>a-b)):null;
 const limit=finite(mad)?Math.max(.025,3*1.4826*mad):null;
 const outliers=finite(limit)?points.filter(p=>finite(p.yoy)&&Math.abs(p.yoy-center)>limit):[];
 return {center,limit,outliers,expected:points.length,available:points.filter(p=>finite(p.yoy)).length};
}
const api={DAY,add,days,ratio,yoy,sum,finite,round,demoDates,categories,priceBands,fields,availability,liveMetric,
 demoSeries,windows,counterfactual,elasticity,bridge,revenueBridge,parseMinerva,minervaImport,feeNames,lookupRows,
 cardFee,resolvedMinerva,required,launchRates,demoLaunch,candidateRows,demoExposure,signal};
if(typeof module==='object'&&module.exports)module.exports=api;else root.USStoryData=api;
})(typeof window==='object'?window:globalThis);
