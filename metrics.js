(function(root){
'use strict';
const DAY=86400000;
const sites={US:{label:'United States',revenue:true},UK:{label:'United Kingdom',revenue:true}};
const dimensions={site_name:'Site',item_site_id:'Site ID',rev_rollup:'Rev rollup',bsns_vrtcl_name:'Business vertical',fcsd_vrtcl_name:'Focus vertical',category_group:'Category group',lstg_cndtn:'Listing condition',asp_buckets:'ASP bucket',active_cbt_flag:'CBT flag',sp_flag:'SP flag',managed_seller_flag:'Managed seller',top_seller_flag:'Top impacted seller',store_type:'Store type',b2c_c2c:'B2C / C2C',price_change_yn:'Source price-change flag'};
const metrics={gmv:{label:'GMV',branch:'sales',field:'gmv',unit:'USD'},si:{label:'Sold items',branch:'sales',field:'si'},asp:{label:'Sales ASP',branch:'sales',num:'gmv',den:'si',unit:'USD'},item_count:{label:'Active listings · daily average',branch:'listings',field:'item_count',average:true},new_item_count:{label:'New listings',branch:'listings',field:'new_item_count'},ended_item_count:{label:'Ended listings',branch:'listings',field:'ended_item_count'},listing_price:{label:'Average listing price',branch:'listings',num:'item_price_sum',den:'priced_item_count',unit:'USD'}};
const feeTypes={variable:{label:'FVF Variable',gross:'fvf_var_g',credit:'fvf_var_c'}};
const feeFields=Object.values(feeTypes).flatMap(f=>[f.gross,f.credit]);
Object.assign(metrics,{
 net_tr:{label:'Net TR',branch:'revenue',num:'net_fee',den:'gmv',factor:100,unit:'%',fee:true},
 gross_tr:{label:'Gross TR',branch:'revenue',num:'gross_fee',den:'gmv',factor:100,unit:'%',fee:true},
 net_fee:{label:'Net Fee',branch:'revenue',field:'net_fee',unit:'USD',fee:true},
 gross_fee:{label:'Gross Fee',branch:'revenue',field:'gross_fee',unit:'USD',fee:true}
});
function date(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s+'T00:00:00Z'))||iso(Date.parse(s+'T00:00:00Z'))!==s)throw Error('Invalid date: '+s);return Date.parse(s+'T00:00:00Z');}
function iso(t){return new Date(t).toISOString().slice(0,10);}
function parseCSV(text){
 text=text.replace(/^\uFEFF/,'');let rows=[],row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(quoted||cell==='')quoted=!quoted;else throw Error('Malformed CSV quoting');}else if(!quoted&&(c===','||c==='\n'||c==='\r')){row.push(cell);cell='';if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;if(row.some(x=>x!==''))rows.push(row);row=[];}}else cell+=c;}
 if(quoted)throw Error('Unclosed CSV quote');if(cell||row.length){row.push(cell);rows.push(row);}if(rows.length<2)throw Error('CSV needs a header and data');
 const headers=rows.shift().map(x=>x.trim().toLowerCase());if(new Set(headers).size!==headers.length)throw Error('Duplicate CSV columns');
 return rows.map((r,i)=>{if(r.length!==headers.length)throw Error('Column count mismatch at row '+(i+2));return Object.fromEntries(headers.map((h,j)=>[h,r[j]]));});
}
function normalize(rows,branch){const fields=branch==='revenue'?feeFields:branch==='sales'?['gmv','si']:['item_count','new_item_count','ended_item_count','item_price_sum','priced_item_count'];
 return rows.map((r,i)=>{for(const k of ['cal_dt',...fields])if(!(k in r))throw Error('Missing '+k+' in '+branch+' CSV');const x={...r};date(x.cal_dt);for(const k of Object.keys(dimensions)){if(k in x)x[k]=x[k]==null||/^(null|\\N)?$/i.test(String(x[k]).trim())?'(Unknown)':String(x[k]);}
 for(const k of fields){const v=r[k];x[k]=v==null||/^(null|\\N)?$/i.test(String(v).trim())?null:Number(v);if(x[k]!==null&&!Number.isFinite(x[k]))throw Error('Invalid numeric '+k+' at row '+(i+2));}
 if(branch==='revenue'&&!('__cohort' in x)){delete x.asp_buckets;if('asp_buckets_usd' in r)x.asp_buckets=r.asp_buckets_usd==null||String(r.asp_buckets_usd).trim()===''?'(Unknown)':String(r.asp_buckets_usd);}
 return x;});}
function matches(row,rules){return Object.entries(rules).every(([k,vals])=>!vals.length||vals.includes(row[k]));}
function prior(s){const d=new Date(date(s));const m=d.getUTCMonth();d.setUTCFullYear(d.getUTCFullYear()-1);return d.getUTCMonth()===m?iso(+d):null;}
function bucket(s,grain,start){const t=date(s);return grain==='weekly'?iso(t-new Date(t).getUTCDay()*DAY):grain==='monthly'?s.slice(0,7)+'-01':grain==='period'?start:s;}
function strictSum(rows,key){return !rows.length||rows.some(r=>r[key]==null)?null:rows.reduce((a,r)=>a+r[key],0);}
function value(rows,m,days){if(m.num){const n=strictSum(rows,m.num),d=strictSum(rows,m.den);return n===null||d===null||d===0?null:n/d*(m.factor||1);}const n=strictSum(rows,m.field);return n===null?null:n/(m.average?days:1);}
function series(rows,key,opts){const m=metrics[key],filtered=rows.filter(r=>matches(r,opts.filters||{})),control=opts.control||{},hasControl=Object.keys(control).length>0;
 const byDate=new Map();for(const r of filtered){if(!byDate.has(r.cal_dt))byDate.set(r.cal_dt,[]);byDate.get(r.cal_dt).push(r);}
 const groups=new Map();for(let t=date(opts.start);t<=date(opts.end);t+=DAY){const s=iso(t),b=bucket(s,opts.grain,opts.start);if(!groups.has(b))groups.set(b,[]);groups.get(b).push(s);}
 function measure(dates,isControl,ly){let selected=[],complete=true;for(const d of dates){const s=ly?prior(d):d;const rs=s?byDate.get(s):null;const cohort=(rs||[]).filter(r=>!hasControl||matches(r,control)===isControl);if(!cohort.length)complete=false;selected.push(...cohort);}return complete?value(selected,m,dates.length):null;}
 return [...groups].map(([period,dates])=>{const cy=measure(dates,false,false),ly=measure(dates,false,true),cc=hasControl?measure(dates,true,false):null,cl=hasControl?measure(dates,true,true):null;const event=opts.event;return {period,days:dates.length,partial:opts.grain==='weekly'&&dates.length!==7,phase:!event?'Not set':dates.every(d=>d<event)?'Pre':dates.every(d=>d>=event)?'Post':'Mixed',cy,ly,yoy:cy===null||ly===null||ly===0?null:(cy/ly-1)*100,control:cc,controlLy:cl,controlYoy:cc===null||cl===null||cl===0?null:(cc/cl-1)*100};});
}
// Facts are filtered and summed independently: never join dimension rows, which
// would multiply fees and GMV. Missing date/cohort coverage stays unknown.
function feeSeries(revenue,sales,key,feeType,opts){
 const fee=feeTypes[feeType];if(!fee)throw Error('Unknown fee type');
 const rules=opts.control||{},hasControl=Object.keys(rules).length>0;
 const byDate=rows=>{const map=new Map();for(const row of rows.filter(r=>matches(r,opts.filters||{}))){const group=hasControl&&matches(row,rules)?'control':'comparison',id=row.cal_dt+'|'+group;if(!map.has(id))map.set(id,[]);map.get(id).push(row);}return map;};
 const rev=byDate(revenue),gmv=byDate(sales),ids=new Set([...rev.keys(),...gmv.keys()]);
 const counterBad=(r,k)=>k in r&&(r[k]==null||String(r[k]).trim()===''||!Number.isFinite(Number(r[k]))||Number(r[k])!==0);
 function sumFee(rows,field){
  if(!rows.length||rows.some(r=>!(field in r)||r[field]===undefined)||rows.some(r=>counterBad(r,'null_converted_amount_rows')))return null;
  // Conditional SUM NULL is absence only with an explicit clean conversion counter.
  if(rows.some(r=>r[field]===null&&!(r.null_converted_amount_rows!=null&&String(r.null_converted_amount_rows).trim()!==''&&Number(r.null_converted_amount_rows)===0)))return null;
  return rows.reduce((sum,r)=>sum+(r[field]??0),0);
 }
 const combined=[...ids].map(id=>{const [cal_dt,__fee_cohort]=id.split('|'),rs=rev.get(id)||[],ss=gmv.get(id)||[];
  const gross=sumFee(rs,fee.gross),credit=sumFee(rs,fee.credit);
  const denominator=ss.some(r=>counterBad(r,'missing_gmv_count')||counterBad(r,'gmv_suppressed_transaction_count'))?null:strictSum(ss,'gmv');
  return {cal_dt,__fee_cohort,gross_fee:gross,net_fee:gross===null||credit===null?null:gross-credit,gmv:denominator};
 });
 return series(combined,key,{...opts,filters:{},control:hasControl?{__fee_cohort:['control']}:{}}).map(r=>metrics[key].unit==='%'?{...r,yoy_pp:r.cy===null||r.ly===null?null:r.cy-r.ly,control_yoy_pp:r.control===null||r.controlLy===null?null:r.control-r.controlLy}:r);
}

// One shared scale per chart preserves comparability between visible series.
function axisDomain(values,zero=false){
 const valid=values.filter(v=>typeof v==='number'&&Number.isFinite(v));
 if(!valid.length)return [0,1];
 let lo=Math.min(...valid),hi=Math.max(...valid);
 if(zero){lo=Math.min(0,lo);hi=Math.max(0,hi);}
 const pad=(hi-lo)*.08 || Math.max(Math.abs(hi)*.01,1);
 return [zero&&lo===0?0:lo-pad,zero&&hi===0?0:hi+pad];
}
// Calendar defaults use the same business timezone as the local dashboard.
function lastCompleteMonth(now=new Date(),timeZone='Asia/Kolkata'){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit'}).formatToParts(now);
 const year=Number(parts.find(p=>p.type==='year').value),month=Number(parts.find(p=>p.type==='month').value);
 return {start:iso(Date.UTC(year,month-2,1)),end:iso(Date.UTC(year,month-1,1)-DAY)};
}
// Rounded, evenly spaced ticks with a shared domain for all visible lines.
function chartAxis(values,zero=false,target=5){
 let [a,b]=axisDomain(values,zero);if(a===b)b=a+1;
 const rough=(b-a)/(target-1),power=10**Math.floor(Math.log10(rough));
 const fraction=rough/power,step=([1,2,2.5,5,10].find(n=>n>=fraction)||10)*power;
 const lo=Math.floor(a/step)*step,hi=Math.ceil(b/step)*step;
 const ticks=Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>Number((lo+i*step).toPrecision(12)));
 return {lo:ticks[0],hi:ticks.at(-1),step,ticks};
}
function axisLabel(value,step,unit=''){
 const scale=unit==='%'?1:Math.abs(value)>=1e9?1e9:Math.abs(value)>=1e6?1e6:Math.abs(value)>=1e3?1e3:1;
 const scaledStep=step/scale;
 let digits=0;while(digits<8&&Math.abs(scaledStep*10**digits-Math.round(scaledStep*10**digits))>1e-7)digits++;
 const suffix=unit==='%'?'%':scale===1e9?'B':scale===1e6?'M':scale===1e3?'K':'';
 return Intl.NumberFormat('en-US',{maximumFractionDigits:digits}).format(Object.is(value,-0)?0:value/scale)+suffix;
}
function indexed(data,keys){
 // An entirely absent LY/control series must not hide available CY values.
 const available=keys.filter(k=>data.some(r=>typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]>0));
 const base=available.length?data.find(r=>available.every(k=>typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]>0)):null;
 return {baseline:base?.period||null,available,data:data.map(r=>({...r,...Object.fromEntries(keys.map(k=>[k,!base||!available.includes(k)||r[k]===null?null:100*r[k]/base[k]]))}))};
}

function pricingActual(row){
 const present=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
 const flaggedRows=present(row.bad)?Math.max(0,Number(row.bad)):null;
 let reason='';
 if(!(Number(row.sales_rows)>0))reason='No matching sales rows';
 else if(!(Number(row.fee_rows)>0))reason='No matching revenue rows';
 else if(!present(row.gmv)||!(Number(row.gmv)>0))reason='GMV is missing or not positive';
 else if(!present(row.fee))reason='Gross variable FVF is missing';
 const rate=reason?null:Number(row.fee)/Number(row.gmv);
 if(rate!==null&&!Number.isFinite(rate))reason='Rate cannot be calculated';
 return {rate:reason?null:rate,flaggedRows,reason};
}

function pricingEffective(row,schedule){
 const present=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
 const gmv=Number(row[schedule+'_modeled_gmv']),si=Number(row[schedule+'_modeled_si']);
 const variable=row[schedule+'_variable_fee'];
 const excludedGroups=Number(row[schedule+'_excluded_transactions']??row[schedule+'_excluded_groups'])||0;
 const excludedUnit=row[schedule+'_excluded_transactions']!==undefined?'transaction rows':'daily groups';
 const unreconciledGroups=Number(row.model_unreconciled_groups)||0;
 const coverage=Number(row.model_available_gmv)>0?gmv/Number(row.model_available_gmv):null;
 let reason='';
 if(!(gmv>0)||!(si>0)||!present(variable))reason='No sales groups with usable GMV, SI and tier rates';
 const variableRate=reason?null:Number(variable)/gmv;
 const estimatedFee=reason?null:Number(variable);
 return {rate:estimatedFee===null?null:estimatedFee/gmv,variableRate,estimatedFee,gmv,si,coverage,excludedGroups,excludedUnit,unreconciledGroups,reason};
}

const api={sites,lastCompleteMonth,chartAxis,axisLabel,axisDomain,indexed,dimensions,metrics,feeTypes,feeFields,feeSeries,pricingActual,pricingEffective,date,iso,parseCSV,normalize,matches,prior,bucket,series};if(typeof module!=='undefined')module.exports=api;root.Tracker=api;
})(globalThis);
