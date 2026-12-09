/* Fictional fixtures for the shareable static tracker. This file has no live sources. */
(() => {
 'use strict';
 const asOf='2029-12-08';
 const add=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
 const categoryNames=['Collectible Cards','Athletic Shoes','Headphones','Home Supplies','Hand Tools','Books'];
 const verticals=['Collectibles','Fashion','Electronics','Home & Garden','Business & Industrial','Media'];
 const asp=['01. <10','02. [10,20)','03. [20,30)','04. [30,50)','05. [50,100)','06. [100,200)',
  '07. [200,250)','08. [250,300)','09. [300,400)','10. [400,500)','11. [500,750)','12. [750,1000)','13. [1000,2000)','14. 2K+'];
 const modelAxes=[['FC','NON FC'],['No Store','Store'],categoryNames,verticals,['New'],['1','2','3']];
 const bands=['new_under_50','new_50_100','new_100_500','new_500_1000','new_1000_plus'];
 const rate=(i,store)=>.075+.009*i-.004*store;
 const proposed=(i,store)=>rate(i,store)*[1.01,1.08,1.16,1.03,1.53,1.13][i];
 const packed=categoryNames.flatMap((_,i)=>[0,1].flatMap(store=>[0,1,2].map(price=>{
  const gmv=(62-i*5+store*8-price*12)*1000000;
  const old=gmv*rate(i,store),updated=gmv*proposed(i,store),lift=updated-old;
  return [i<3?0:1,store,i,i,0,price,gmv*10000,gmv*10000,old*10000,updated*10000,
   -.012*gmv*10000,lift*10000,.7*lift*10000,gmv/(40+price*20),[i]];
 })));
 const totals=Array.from({length:8},(_,i)=>packed.reduce((sum,row)=>sum+row[i+6]/(i===7?1:10000),0));
 const [q1Gmv,,oldFee,newFee,breakage,before,after]=totals;
 const annual={annualGmvBreakage:breakage*4,annualBeforeResponse:before*4,annualAfterResponse:after*4,
  annualAdsImpact:-2200000,annualNetIRev:after*4-2200000};
 const priceLabel=(rate)=>`${(rate*100).toFixed(2)}%`;
 const workbook={sources:{},captured:asOf,maincat:categoryNames.map((label,i)=>({label,vertical:verticals[i],row:i})),
  slideRows:categoryNames.map((label,i)=>({mainRow:i,row:i,label,storeOld:priceLabel(rate(i,1)),storeProposed:priceLabel(proposed(i,1)),
   noStoreOld:priceLabel(rate(i,0)),noStoreProposed:priceLabel(proposed(i,0))})),
  q1Gmv,oldFee,currentTR:oldFee/q1Gmv,proposedTR:newFee/q1Gmv,formulaRefs:{},
  scenario:{all:annual},assumptions:{annualization:4},
  pivotChecks:{annualGmvBreakage:annual.annualGmvBreakage,annualBeforeResponse:before*4,annualAfterResponse:after*4}};

 const monthEnd=month=>add(add(month.slice(0,7)+'-28',4).slice(0,7)+'-01',-1);
 const monthly=[['sizing','2029-01-01'],['sizing','2029-02-01'],['sizing','2029-03-01'],
  ['pre','2029-10-01'],['pre','2029-11-01']];
 const weeks=Array.from({length:48},(_,i)=>[i<12?'sizing':i<39?'trend':'pre',add('2029-01-04',7*i)]);
 const groupsByFacet={summary:['FC|Store','FC|No Store','Non-FC|Store','Non-FC|No Store'],market:[],
  focus:['FC','Non-FC'],store:['Store','No Store'],vertical:verticals,asp,condition:['New','Non New'],
  category:categoryNames,categoryAsp:categoryNames.map((name,i)=>`${name}|${asp[i]}`)};
 function facet(facet,profile='core',keys=['total',...(groupsByFacet[facet]||[])],scope={}){
  const make=(periods,weekly)=>periods.flatMap(([window,period],n)=>keys.flatMap((group,i)=>['TY','LY'].map(side=>{
   const last_date=weekly?add(period,6):monthEnd(period),expected_days=weekly?7:Number(last_date.slice(-2));
   const profileShare=profile==='core'?1:profile==='SP only'?0.2:0.5;
   const focusShare=scope.focus?.includes('Non')?0.52:scope.focus?0.64:1;
   const scale=profileShare*focusShare*(scope.store?0.71:1);
   const base=scale*(i===0?1:1/(i+2))*(weekly?2000000:8500000);
   const trend=side==='LY'?1:1+Math.sin((n+i*.8)*.65)*.034+(window==='pre'?.025:.06);
   const listing=base/21*trend,gmv=base*trend;
   return {window,period,side,profile,group,first_date:period,last_date,expected_days,
    comparison_ready:{listings:true,sales:true,revenue:true},fee_days_paired:true,listing_day_count:expected_days,
    gmv,si:gmv/(48+i*4),gross_fee:gmv*(.105+(side==='LY'?.002:0)),
    item_count:listing*expected_days,item_price_sum:listing*expected_days*(37+i*5)*trend,
    new_listings:listing*.22,ended_listings:listing*.2,
    ...Object.fromEntries(bands.map((band,j)=>[band,listing*.22*[.16,.24,.32,.18,.1][j]*(side==='TY'&&window==='pre'?(1+(j-2)*.02):1)]))};
  })));
  return {profile,groups:keys.map(key=>({key,label:key})),rows:make(monthly,false),weeks:make(weeks,true),coverage:{}};
 }
 const profiles=Object.fromEntries(['core','SP only','C2C only'].map(profile=>[profile,
  Object.fromEntries(Object.keys(groupsByFacet).map(name=>[name,facet(name,profile)]))]));
 const deciles=(prefix)=>Array.from({length:10},(_,i)=>({key:prefix+(i+1),label:'D'+(i+1),seller_count:100,
  relative_shock:.005+i*.015,gmv_share:.01+i*.02,periods:{}}));
 const groups=deciles('D'),gmv_groups=deciles('G');
 const priceProfiles=Object.fromEntries(Object.keys(profiles).map(profile=>[profile,Object.fromEntries(['market','vertical'].map(name=>{
  const keys=['All','FC','Non-FC'].flatMap(focus=>['All','Store','No Store'].flatMap(store=>
   ['total',...groupsByFacet[name]].map(group=>`${focus}|${store}|${group}`)));
  return [name,facet(name,profile,keys)];
 }))]));
 const spend=[2028,2029].flatMap((year,y)=>Array.from({length:11},(_,i)=>{
  const month=`${year}-${String(i+1).padStart(2,'0')}-01`;
  return ['B2C','C2C','SP'].map((cohort,j)=>{
   const gmv=(260+5*i+10*y)/(j+1)*1e6,pl_revenue=gmv*(.016+j*.002+i*.0002+y*.0005);
   return {month,cohort,gmv,pl_revenue,pl_penetration:pl_revenue/gmv,store_spend:(890000+13000*i+23000*y)/(j+1)};
  });
 }).flat());
 const minerva=D=>{
  const raw=D.minervaImport('',()=>[100,135,170].map((amount,i)=>({item_id:String(i+1),sale_date:'2029-12-04',
   line_item:String(amount),fee_amt:String(amount*rate(i,0)),qty:'1',store_flag:'0',item_condition:'New',leaf_categ_id:String(i+1)}))).raw;
  return {rawImport:raw,rawBasis:'fee_amt',rawRateRows:raw.rows.map(({key},i)=>({key,condition:'New',rule:{
   pricing_category_ag:categoryNames[i],cumulative_yn:'Y',old_r1:rate(i,0),old_t1:1000,new_r1:proposed(i,0),new_t1:1000}}))};
 };
 function get(path,params){
  const pre_month_end='2029-11-30',weekly_through='2029-12-05';
  switch(path){
   case '/api/us-v3-listing-snapshot':case '/api/us-v3-monthly-snapshot':return {version:1,profiles,pre_month_end,weekly_through};
   case '/api/us-v3-price-band-snapshot':return {version:1,profiles:priceProfiles};
   case '/api/us-v3-spend-snapshot':return {version:1,rows:spend};
   case '/api/us-v3-seller-snapshot':return {version:1,groups,pre_month_end,listings:{
    ...facet('seller','core',[...groups,...gmv_groups].map(group=>group.key)),gmv_groups,weekly_through}};
   case '/api/us-v3-tr-validation':return {start:'2029-11-29',end:weekly_through,posted_through:asOf,coverage:.993,
    rows:categoryNames.map((category,i)=>({category,store:'Store',condition:'New',asp:asp[i],
     old:rate(i,1),proposed:proposed(i,1),observed:rate(i,1)+.0002,matched_lines:120+i*13,coverage:.993}))};
   case '/api/us-v3-exposure':return {rows:[]};
   case '/api/us-v3-evidence':{
    const read=name=>facet(name,params.profile,undefined,params);
    return params.facets?{facets:Object.fromEntries(params.facets.split(',').map(name=>[name,read(name)]))}:read(params.facet);
   }
   default:throw Error('This view uses the bundled illustrative data.');
  }
 }
 window.USStaticExample={asOf,get,minerva,sizing:{workbook,modelAxes,pricingNames:categoryNames,packed,modelMeta:{totals}}};
})();
