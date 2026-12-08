const {test}=require('node:test');const assert=require('node:assert/strict');const T=require('../metrics.js');
const opts={start:'2026-01-05',end:'2026-01-06',grain:'weekly',filters:{},control:{}};
const rev=(date,g,c,extra={})=>({cal_dt:date,fvf_g:g===null?null:g+1000,fvf_c:c,fvf_var_g:g,fvf_var_c:c,fvf_per_order_g:2,fvf_per_order_c:1,pl_g:3,pl_c:1,insertion_g:5,insertion_c:2,feature_g:7,feature_c:3,null_converted_amount_rows:0,...extra});
const sales=(date,gmv,extra={})=>({cal_dt:date,gmv,si:1,...extra});
test('UK supports the same four fee views with independent UK sums and calendar LY',()=>{
 assert.equal(T.sites.UK.revenue,true);
 const r=[],s=[];
 for(const [year,multiplier] of [['2025',1],['2026',2]])for(const [day,gmv,g,c] of [['05',100,20,2],['06',900,90,9]]){
  const date=year+'-01-'+day,dims={site_name:'UK'};
  r.push(rev(date,g*multiplier,c*multiplier,dims));s.push(sales(date,gmv,dims));
 }
 r.push(rev('2026-01-05',99999,0,{site_name:'US'}));
 const o={...opts,filters:{site_name:['UK']}};
 const gross=T.feeSeries(r,s,'gross_tr','variable',o)[0],net=T.feeSeries(r,s,'net_tr','variable',o)[0];
 assert.equal(gross.cy,22);assert.equal(gross.ly,11);assert.equal(gross.yoy,100);
 assert.equal(net.cy,19.8);assert.equal(T.feeSeries(r,s,'net_fee','variable',o)[0].cy,198);
 assert.equal(T.feeSeries(r,s,'gross_fee','variable',o)[0].cy,220);
});
function rate(r,s,key='net_tr',o=opts,type='variable'){return T.feeSeries(r,s,key,type,o)[0];}
test('weekly FVF is ratio of separate sums, not mean daily rates or a row join',()=>{
 const r=[rev('2026-01-05',20,2),rev('2026-01-05',30,3),rev('2026-01-06',200,20)];
 const s=[sales('2026-01-05',40),sales('2026-01-05',60),sales('2026-01-06',900)];
 assert.equal(rate(r,s).cy,22.5);assert.equal(rate(r,s,'gross_tr').cy,25);
 assert.equal(rate(r,s,'net_fee').cy,225);assert.equal(rate(r,s,'gross_fee').cy,250);
 assert.equal(rate(r,s,'net_fee',opts,'variable').cy,225);
 assert.throws(()=>rate(r,s,'net_fee',opts,'per_order'),/Unknown fee type/);
});
test('structural NULL needs clean counter; invalid amounts, missing dates and zero GMV give gaps',()=>{
 const o={...opts,end:opts.start,grain:'daily'},s=[sales(opts.start,100)];
 assert.equal(rate([rev(opts.start,10,null)],s,'net_tr',o).cy,10);
 assert.equal(rate([rev(opts.start,10,null,{null_converted_amount_rows:undefined})],s,'net_tr',o).cy,null);
 assert.equal(rate([rev(opts.start,10,1,{null_converted_amount_rows:1})],s,'gross_tr',o).cy,null);
 assert.equal(rate([rev(opts.start,10,1)],s).cy,null);
 assert.equal(rate([],s,'net_tr',o).cy,null);
 assert.equal(rate([rev(opts.start,10,1)],[sales(opts.start,0)],'net_tr',o).cy,null);
 assert.equal(rate([rev(opts.start,10,1)],[sales(opts.start,100,{gmv_suppressed_transaction_count:1})],'net_tr',o).cy,null);
 assert.equal(rate([rev(opts.start,10,1)],[],'net_fee',o).cy,9);
 assert.equal(rate([rev(opts.start,-10,-2)],s,'net_tr',o).cy,-8);
});
test('cohort AND/OR is applied to each fact; YoY percent differs from percentage points',()=>{
 const o={...opts,end:opts.start,grain:'daily',filters:{site_name:['US']},control:{category_group:['A','B'],sp_flag:['1']}};
 const r=[],s=[];
 for(const [year,gross] of [['2025',10],['2026',12]])for(const [category_group,sp_flag] of [['A','1'],['B','0'],['C','1']]){
  const cal_dt=year+'-01-05',dims={category_group,sp_flag,site_name:'US'};r.push(rev(cal_dt,gross,0,dims));s.push(sales(cal_dt,100,dims));
 }
 const result=rate(r,s,'net_tr',o);assert.equal(result.cy,12);assert.equal(result.control,12);assert.equal(result.ly,10);
 assert.ok(Math.abs(result.yoy-20)<1e-9);assert.equal(result.yoy_pp,2);assert.equal(result.control_yoy_pp,2);
 const before=JSON.stringify(r);rate(r,s,'net_tr',{...o,event:'2026-01-05'});assert.equal(JSON.stringify(r),before);
});
test('revenue CSV aliases USD buckets, never equates local currency with sales buckets',()=>{
 const r=rev('2026-01-05',10,null,{asp_buckets:'local',asp_buckets_usd:'USD'});
 assert.equal(T.normalize([r],'revenue')[0].asp_buckets,'USD');
 delete r.asp_buckets_usd;assert.equal('asp_buckets' in T.normalize([r],'revenue')[0],false);
 assert.throws(()=>T.normalize([{cal_dt:r.cal_dt,fvf_g:1}],'revenue'),/Missing/);
 assert.throws(()=>T.normalize([{...r,fvf_var_g:'bad'}],'revenue'),/Invalid numeric/);
});

test('only variable FVF is available; other fees cannot affect rates',()=>{
 assert.deepEqual(Object.keys(T.feeTypes),['variable']);
 assert.deepEqual(T.feeFields,['fvf_var_g','fvf_var_c']);
 const o={...opts,end:opts.start,grain:'daily'},s=[sales(opts.start,10.32)];
 const r=rev(opts.start,.52,0,{fvf_g:.92,fvf_per_order_g:.4,pl_g:100});
 assert.ok(Math.abs(rate([r],s,'gross_tr',o).cy-5.038759689922481)<1e-9);
 for(const type of ['overall','per_order','pl','insertion','feature'])assert.throws(()=>rate([r],s,'gross_tr',o,type),/Unknown fee type/);
 const missing={...r};delete missing.fvf_var_g;
 assert.throws(()=>T.normalize([missing],'revenue'),/Missing fvf_var_g/);
});
