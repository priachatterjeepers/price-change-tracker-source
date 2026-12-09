(function(root){
'use strict';
const {workbook,modelAxes,pricingNames,modelMeta,packed}=root.USStaticExample.sizing;
const sources=workbook.sources;
const axes=['focus','store','category','vertical','condition','asp'];
const metrics=['gmv','planGmv','oldFee','proposedFee','q1GmvBreakage','q1NetBeforeResponse','q1NetAfterResponse','soldItems'];
const finite=Number.isFinite;
const ratio=(a,b)=>finite(a)&&finite(b)&&b>0?a/b:null;
const priceBands=['Unknown','≤ $10','$10–150','$150–1,000','$1,000–2,500','$2,500–5,000','$5,000–7,500','$7,500–10,000','$10,000–15,000','$15,000+'];
const displayAliases={
 'Art, Antiques & Collecitbles':'Art, Antiques & Collectibles',
 'Food Trucks & Commerical Printing':'Food Trucks & Commercial Printing',
 'H&G/baby/Pet Supplies':'Home & Garden, Baby & Pet',
 'H&G/baby/Pet Supplies - Non New':'Home & Garden, Baby & Pet · Non New',
 'Womens Bags & Handbags':'Women’s Bags & Handbags',
 'SportingGoods, Travel & Everything Else':'Sporting Goods, Travel & Everything Else'
};
const verticalAliases={
 'B&I':'Business & Industrial','Business and Industrial':'Business & Industrial',
 'Tech.':'Electronics','Technology':'Electronics','H&G':'Home & Garden',
 'P&A':'Parts & Accessories','Collect.':'Collectibles','Collect.:Rest':'Collectibles',
 'Collectibles:Rest':'Collectibles','Collectibles:TC':'Collectibles','Collectibles:Bullion':'Collectibles'
};
const readNames=ids=>ids.map(id=>pricingNames[id]).sort((a,b)=>a.localeCompare(b));
const clean=value=>String(value??'').trim();
const defaultValue=value=>['','all','total','us','any','aggregate'].includes(clean(value).toLowerCase());
const display=(axis,value)=>axis==='focus'&&value==='NON FC'?'Non-FC':
 axis==='category'?displayAliases[value]||value:axis==='asp'?priceBands[Number(value)]||value:value;
function normalize(axis,value){
 const v=clean(value),lower=v.toLowerCase();
 switch(axis){
 case 'focus':return ['1','fc','focus'].includes(lower)?'FC':
  ['0','non fc','non-fc','nonfc','non focus','non-focus'].includes(lower)?'NON FC':v;
 case 'store':return ['1','store','paid store'].includes(lower)?'Store':
  ['0','no store','no-store','non store','non-store','nostore','nonstore'].includes(lower)?'No Store':v;
 case 'condition':return ['1','new'].includes(lower)?'New':
  ['2','non new','non-new','nonnew','used'].includes(lower)?'Non New':['3','other','others'].includes(lower)?'Others':v;
 case 'vertical':return verticalAliases[v]||v;
 case 'asp':return priceBands.indexOf(v)>=0?String(priceBands.indexOf(v)):/^0[0-9]:/.test(v)?String(Number(v.slice(0,2))):v;
 case 'category':return Object.entries(displayAliases).find(([,name])=>name===v)?.[0]||
  (v==='Consumer Electronics - New'?'Consumer Electronics':v);
 default:return v;
 }
}
const data=packed.map(row=>{
 const tags=row.slice(0,6).map((x,i)=>normalize(axes[i],modelAxes[i][x]));
 const amounts=row.slice(6,14).map((x,i)=>i===7?x:x/10000);
 return {tags,amounts,names:row[14]};
});
function selected(settings={}){
 const filters=axes.map(axis=>settings[axis]??(axis==='asp'?settings.price:axis==='focus'?settings.fc:undefined))
  .map((value,i)=>Array.isArray(value)?value.filter(v=>!defaultValue(v)).map(v=>normalize(axes[i],v)):
   defaultValue(value)?[]:[normalize(axes[i],value)]);
 return filters.every(items=>!items.length)?data:data.filter(row=>
  filters.every((list,i)=>!list.length||list.includes(row.tags[i])));
}
const basis='Q1 2029 workbook chargeable sales (AK), gross variable FVF (AN/AQ), Store and No Store, SP excluded. Includes C2C where present.';
const responseBasis='Workbook Model: AT modeled GMV breakage, AW/AX net variable FVF after 0.90 factor before/after modeled response; no ads or fixed fees.';
const scenarioBasis='Annualized sizing scenario, Increase BaseRate U:Z. After response uses category assumptions and summary ads impact. Approved target pending.';
function summarize(rows){
 if(!rows.length)return {gmv:null,planGmv:null,oldFee:null,proposedFee:null,q1GmvBreakage:null,q1NetBeforeResponse:null,
  q1NetAfterResponse:null,soldItems:null,old:null,proposed:null,lift:null,liftBps:null,relativeIncrease:null,deltaFee:null,
  annualGmvBreakage:null,annualNetBeforeResponse:null,annualNetAfterResponse:null,pricingNames:[],pricingNamesText:''};
 const amounts=Array(metrics.length).fill(0),names=new Set();
 for(const row of rows){
  for(let i=0;i<amounts.length;i++)amounts[i]+=row.amounts[i];
  for(const name of row.names)names.add(name);
 }
 const result=Object.fromEntries(metrics.map((k,i)=>[k,amounts[i]]));
 const {gmv,oldFee,proposedFee,q1GmvBreakage,q1NetBeforeResponse,q1NetAfterResponse}=result;
 const old=ratio(oldFee,gmv),proposed=ratio(proposedFee,gmv),deltaFee=proposedFee-oldFee;
 const lift=ratio(deltaFee,gmv), listed=readNames([...names]);
 return {...result,old,proposed,oldTR:old,proposedTR:proposed,lift,liftBps:lift===null?null:lift*10000,
  relativeIncrease:ratio(deltaFee,oldFee),deltaFee,q1GrossLift:deltaFee,annualGmvBreakage:q1GmvBreakage*4,
  annualNetBeforeResponse:q1NetBeforeResponse*4,annualNetAfterResponse:q1NetAfterResponse*4,
  pricingNames:listed,pricingNamesText:listed.join(', ')};
}
const exactLift=(workbook.proposedTR-workbook.currentTR)*workbook.q1Gmv;
const headline={...summarize(data),...Object.fromEntries(metrics.map((k,i)=>[k,modelMeta.totals[i]])),
 gmv:workbook.q1Gmv,q1Gmv:workbook.q1Gmv,modeledGmv:workbook.q1Gmv,source:sources.main,basis,responseBasis,
 oldFee:workbook.oldFee,proposedFee:workbook.proposedTR*workbook.q1Gmv,
 currentTR:workbook.currentTR,proposedTR:workbook.proposedTR,old:workbook.currentTR,proposed:workbook.proposedTR,
 lift:workbook.proposedTR-workbook.currentTR,liftBps:(workbook.proposedTR-workbook.currentTR)*10000,
 deltaFee:exactLift,q1GrossLift:exactLift,
 annualGmvBreakage:workbook.pivotChecks.annualGmvBreakage,
 annualNetBeforeResponse:workbook.pivotChecks.annualBeforeResponse,
 annualNetAfterResponse:workbook.pivotChecks.annualAfterResponse,
 scenario:{...workbook.scenario.all,basis:scenarioBasis,source:sources.main},
 sourceModifiedAt:workbook.captured,formulaRefs:workbook.formulaRefs,modelMeta};
const activeValues={currentTR:headline.currentTR,proposedTR:headline.proposedTR,q1Gmv:headline.q1Gmv,
 ...workbook.scenario.all,
 platformFeeFc:workbook.assumptions.platformFeeFc,platformFeeNonFc:workbook.assumptions.platformFeeNonFc,
 excludeTax:workbook.assumptions.excludeTax,
 minPostResponseRetention:workbook.assumptions.minPostResponseRetention,modeledFeeNetFactor:workbook.assumptions.modeledFeeNetFactor,
 annualization:workbook.assumptions.annualization};
const assumptionFields=[
 ['currentTR','Q1 old variable TR','rate','R3','main',true],
 ['proposedTR','Q1 proposed variable TR','rate','R5','main',true],
 ['q1Gmv','Q1 chargeable sales','usd','J42','pivot',true],
 ['annualBeforeResponse','Scenario before response','usd','U5','main',true],
 ['annualAfterResponse','Scenario after response, before ads','usd','V5','main',true],
 ['annualGmvBreakage','Scenario GMV breakage','usd','W5','main',true],
 ['annualAdsImpact','Scenario ads impact','usd','Y5','main',true],
 ['annualNetIRev','Scenario net iRev','usd','Z5','main',false],
 ['platformFeeFc','FC platform fee input','rate','F3','main',false],
 ['platformFeeNonFc','Non-FC platform fee input','rate','G3','main',false],
 ['excludeTax','Exclude tax from proposed fee basis','flag','F5','main',false],
 ['minPostResponseRetention','Category response floor','rate','Y14','main',false],
 ['modeledFeeNetFactor','Model gross-to-net factor','rate','AW18','model',false],
 ['annualization','Annualization multiplier','multiple','AY18','model',false]
].map(([key,label,unit,cell,source,editable])=>({key,label,unit,value:activeValues[key],cell,source:sources[source],editable,
 formula:workbook.formulaRefs[key]||workbook.formulaRefs['scenario'+key[0].toUpperCase()+key.slice(1)]||null}));
const focalOrder=['FC|Store','FC|No Store','NON FC|Store','NON FC|No Store'];
const exposureBands=[
 {label:'< 5%',level:'low'},
 {label:'5–50%',level:'medium'},
 {label:'> 50%',level:'high'}
];
function exposureBandIndex(oldFee,proposedFee){
 if(!finite(oldFee)||oldFee<=0||!finite(proposedFee))return null;
 // On the same basket, the relative TR change is the fee lift / old fee.
 const lift=proposedFee-oldFee;
 return lift<.05*oldFee?0:lift<=.5*oldFee?1:2;
}
function exposureMatrix(){
 const amounts=new Map(focalOrder.map(key=>[key,[0,0,0]]));
 let total=0;
 for(const {tags,amounts:values} of data){
  const [gmv,,oldFee,proposedFee]=values;
  const line=amounts.get(tags.slice(0,2).join('|'));
  const band=exposureBandIndex(oldFee,proposedFee);
  if(!line||!finite(gmv)||gmv<=0||band===null)return null;
  line[band]+=gmv;
  total+=gmv;
 }
 if(!total||Math.abs(total-headline.q1Gmv)>.01)return null;
 // Allocate tenths of a point across all cells, so displayed values close at 100.0%.
 const cells=[...amounts.values()].flat().map((amount,index)=>{
  const share=amount/total,exact=1000*share;
  return {index,amount,share,tenths:Math.floor(exact),remainder:exact-Math.floor(exact)};
 });
 const unassigned=1000-cells.reduce((sum,cell)=>sum+cell.tenths,0);
 for(const cell of [...cells].sort((a,b)=>b.remainder-a.remainder||a.index-b.index).slice(0,unassigned))cell.tenths++;
 const rows=focalOrder.map((key,i)=>{
  const [focus,store]=key.split('|');
  return {focus:display('focus',focus),store:store==='No Store'?'Non-Store':store,cells:cells.slice(i*3,i*3+3)};
 });
 const totals=exposureBands.map((_,i)=>rows.reduce((sum,row)=>sum+row.cells[i].tenths,0));
 return {bands:exposureBands.map(band=>band.label),rows,totals,gmv:total};
}
const mainByCategory=new Map(workbook.maincat.map(row=>[row.label,row]));
const sourcesByRow=new Map(workbook.slideRows.map(row=>[row.mainRow,row]));
function groupRows(rows,facet){
 const map=new Map(),axis=axes.indexOf(facet);
 if(facet!=='focusStore'&&axis<0)return [];
 for(const row of rows){
  const key=facet==='focusStore'?row.tags.slice(0,2).join('|'):row.tags[axis];
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(row);
 }
 const totals=summarize(rows),pool=headline.q1Gmv;
 return [...map].map(([key,subset])=>{
  const m=summarize(subset),sample=subset[0].tags;
  const detail=facet==='category'?mainByCategory.get(key):null;
  const slide=detail?sourcesByRow.get(detail.row):null;
  const label=facet==='focusStore'?(display('focus',sample[0])+' × '+sample[1]):display(facet,key);
  return {key,label,facet,...m,gmvShare:ratio(m.gmv,pool),q1GmvShare:ratio(m.gmv,pool),
   scopeGmvShare:ratio(m.gmv,totals.gmv),grossLiftShare:ratio(m.deltaFee,headline.q1GrossLift),
   ...(facet==='focusStore'||facet==='category'?{focus:sample[0]}:{}),...(facet==='focusStore'?{store:sample[1]}:{}),
   ...(facet==='category'?{categoryName:detail?.vertical||sample[3]}:{}),
   ...(detail?{mainRow:detail.row,mainOld:detail.old,mainProposed:detail.proposed,mainRelativeStore:detail.relativeStore,
    mainRelativeNoStore:detail.relativeNoStore,scenarioAfterResponse:detail.scenarioAfterResponse,
    mainDisplayGmv:detail.displayGmv,source:sources.main,vertical:normalize('vertical',detail.vertical)}:{}),
   ...(slide?{slideRow:slide.row,slideLabel:slide.label,slide}:{}),
   basis,responseBasis};
 }).sort((a,b)=>facet==='focusStore'?focalOrder.indexOf(a.key)-focalOrder.indexOf(b.key):
  (b.gmv||0)-(a.gmv||0)||a.label.localeCompare(b.label));
}
function profileMatch(settings){
 const profile=clean(settings?.profile).toLowerCase();
 if(defaultValue(profile)||['non-sp','non sp','sp excluded'].includes(profile))return true;
 return false;
}
function forScope(settings={}){
 const rows=selected(settings),summary=summarize(rows),profileAligned=profileMatch(settings);
 return {...summary,summary,categories:groupRows(rows,'category'),segments:groupRows(rows,'focusStore'),
  verticals:groupRows(rows,'vertical'),profileAligned,
  scopeNote:profileAligned?null:'Planning reference only. The workbook excludes SP and covers C2C and B2C together.',
  basis,responseBasis,source:sources.main};
}
const segments=groupRows(data,'focusStore');
const categories=groupRows(data,'category');
function medalGroups(){
 return ['FC','NON FC'].map(focus=>{
  const byName=new Map();
  for(const category of groupRows(selected({focus}),'category')){
   if(!byName.has(category.categoryName))byName.set(category.categoryName,[]);
   byName.get(category.categoryName).push(category);
  }
  const groups=[...byName].map(([label,pricingCategories])=>{
   const gmv=pricingCategories.reduce((total,category)=>total+category.gmv,0);
   const buckets=exposureBands.map(()=>0);
   for(const category of pricingCategories){
    const index=exposureBandIndex(category.oldFee,category.proposedFee);
    if(index!==null)buckets[index]+=category.gmv;
   }
   const bands=exposureBands.map(({label,level},i)=>({
    label,level,gmv:buckets[i],share:ratio(buckets[i],headline.q1Gmv)
   }));
   return {label,gmv,share:ratio(gmv,headline.q1Gmv),bands,pricingCategories};
  });
  return {focus:display('focus',focus),groups:groups.sort((a,b)=>b.gmv-a.gmv)};
 });
}
const slideRows=workbook.slideRows.map(row=>{
 const visible=categories.find(x=>x.mainRow===row.mainRow);
 return {...row,source:sources.slides,q1Gmv:visible?.gmv??null,q1GmvShare:visible?.q1GmvShare??null,
  pricingNames:visible?.pricingNames??[],pricingNamesText:visible?.pricingNamesText??'',
  crosswalkNote:visible?.key===row.label?null:'Linked by the main-tab formula row. Slide display GMV and label may use summary assumptions.'};
});
function shock(facet,settings={},group){
 facet=({price:'asp',bucket:'asp',itemCondition:'condition',priceBand:'asp',fcStore:'focusStore'})[facet]||facet;
 const rows=selected(settings);
 if(group===undefined||group===null)return {key:'all',label:'Sizing basket',...summarize(rows),
  profileAligned:profileMatch(settings),basis,responseBasis,source:sources.main};
 const raw=typeof group==='object'?(group.key??group.label):group,norm=normalize(facet,raw);
 const row=groupRows(rows,facet).find(r=>r.key===norm||r.label===raw);
 return row?{...row,profileAligned:profileMatch(settings),source:sources.main}:null;
}
const api={headline,snapshot:headline,segments,categories,slideRows,exposureMatrix,medalGroups,scenario:workbook.scenario,scenarioBasis,
 sources,assumptionFields,forScope,shock,basis,responseBasis,formulaRefs:workbook.formulaRefs,modelMeta};
if(typeof module==='object'&&module.exports)module.exports=api;else root.USV3Sizing=api;
})(typeof window==='object'?window:globalThis);
