'use strict';
const snapshot=globalThis.SNAPSHOT_MANIFEST||null;
const T=Tracker,$=id=>document.getElementById(id),state={site:'US',sales:[],listings:[],revenue:[],warnings:[],demo:false,live:false,filters:{},rules:[],display:[],scales:{},catalog:{},liveDimensions:[],queryKey:null,busy:false};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n===null||!Number.isFinite(n)?'—':Intl.NumberFormat('en-US',{maximumFractionDigits:2,notation:Math.abs(n)>=10000?'compact':'standard'}).format(n);
const allRows=()=>[...state.sales,...state.listings,...state.revenue];
function available(){if(state.live)return Object.keys(state.catalog);const rows=allRows();return Object.keys(T.dimensions).filter(k=>rows.length&&rows.every(r=>k in r));}
function values(k){if(state.live)return state.catalog[k]||[];return [...new Set(allRows().map(r=>r[k]))].sort();}
function options(vals,selected=[]){return vals.map(v=>`<option value="${esc(v)}" ${selected.includes(v)?'selected':''}>${esc(v)}</option>`).join('');}
function selections(el){return [...el.selectedOptions].map(x=>x.value);}
let draftFilters={},appliedRules=[];
function picker(key,label,selected=[],kind='filter'){
 return `<details class="multi-picker" data-kind="${kind}" data-key="${esc(key)}"><summary><span class="picker-label">${esc(label)}</span><span class="picker-value">${selected.length?esc(selected.length===1?selected[0]:selected.length+' selected'):'All values'}</span></summary><div class="picker-menu"><input class="picker-search" type="search" placeholder="Search values…" aria-label="Search ${esc(label)}"><div class="picker-tools"><button type="button" data-pick="all">Select all</button><button type="button" data-pick="clear">Clear</button></div><div class="picker-options">${values(key).map(v=>`<label><input type="checkbox" value="${esc(v)}" ${selected.includes(v)?'checked':''}><span>${esc(v)}</span></label>`).join('')}</div><p class="picker-empty" hidden>No matching values</p></div></details>`;
}
function bindPickers(root,onChange){
 root.querySelectorAll('.multi-picker').forEach(menu=>{
  const checks=()=>[...menu.querySelectorAll('.picker-options input')];
  const update=()=>{const selected=checks().filter(e=>e.checked).map(e=>e.value);menu.querySelector('.picker-value').textContent=selected.length?(selected.length===1?selected[0]:selected.length+' selected'):'All values';onChange(menu,selected);};
  menu.querySelector('.picker-search').oninput=e=>{const q=e.target.value.trim().toLowerCase();let shown=0;menu.querySelectorAll('.picker-options label').forEach(label=>{label.hidden=!label.textContent.toLowerCase().includes(q);if(!label.hidden)shown++;});menu.querySelector('.picker-empty').hidden=shown>0;};
  checks().forEach(e=>e.onchange=update);
  menu.querySelectorAll('[data-pick]').forEach(button=>button.onclick=()=>{checks().forEach(e=>{if(button.dataset.pick==='clear'||!e.closest('label').hidden)e.checked=button.dataset.pick==='all';});update();});
  menu.addEventListener('toggle',()=>{if(menu.open){document.querySelectorAll('.multi-picker[open]').forEach(other=>{if(other!==menu)other.open=false;});menu.querySelector('.picker-search').focus();}});
 });
}
function filterStatus(){const dirty=JSON.stringify(draftFilters)!==JSON.stringify(state.filters);$('apply-filters').disabled=!dirty;$('filter-status').textContent=dirty?'Unapplied changes':'';}
function renderFilters(){draftFilters=structuredClone(state.filters);$('filters').innerHTML=available().map(k=>picker(k,T.dimensions[k],draftFilters[k]||[])).join('')||'<p class="hint">Load data to choose filter values.</p>';bindPickers($('filters'),(menu,selected)=>{if(selected.length)draftFilters[menu.dataset.key]=selected;else delete draftFilters[menu.dataset.key];filterStatus();});filterStatus();}
function setMonthRange(){const range=window.getSnapshotMonth?.(state.site)||T.lastCompleteMonth();$('start').value=range.start;$('end').value=range.end;}
function init(resetRange=true){$('enable-control').checked=false;state.filters={};state.rules=[];appliedRules=[];if(resetRange)setMonthRange();renderFilters();renderRules();render();}
$('last-month').onclick=()=>{setMonthRange();render();};
function renderRules(){const dims=available();$('control-builder').hidden=!$('enable-control').checked;$('rules').innerHTML=state.rules.map((r,i)=>`<div class="rule"><span class="rule-number">${i+1}</span><label class="rule-dimension">Dimension<select data-rule="${i}" aria-label="Control dimension ${i+1}">${dims.map(k=>`<option value="${k}" ${r.key===k?'selected':''}>${esc(T.dimensions[k])}</option>`).join('')}</select></label>${picker(r.key,'Control values',r.values,'rule-'+i)}<button class="quiet" data-remove="${i}" aria-label="Remove control rule ${i+1}">Remove</button></div>`).join('')||'<p class="hint">Add a dimension and select the values that define your control.</p>';
 $('rules').querySelectorAll('[data-rule]').forEach(e=>e.onchange=()=>{state.rules[+e.dataset.rule]={key:e.value,values:[]};renderRules();});bindPickers($('rules'),(menu,selected)=>{state.rules[+menu.dataset.kind.slice(5)].values=selected;});$('rules').querySelectorAll('[data-remove]').forEach(e=>e.onclick=()=>{state.rules.splice(+e.dataset.remove,1);renderRules();});}
$('add-rule').onclick=()=>{const key=available().find(k=>!state.rules.some(r=>r.key===k));if(key){state.rules.push({key,values:[]});renderRules();}};
$('apply-control').onclick=()=>{if(!state.rules.length||state.rules.some(r=>!r.values.length)||new Set(state.rules.map(r=>r.key)).size!==state.rules.length){$('error').textContent='Select values for each control rule and use each dimension once.';return;}appliedRules=structuredClone(state.rules);document.querySelectorAll('.multi-picker').forEach(e=>e.open=false);render();};
$('apply-filters').onclick=()=>{state.filters=structuredClone(draftFilters);filterStatus();document.querySelectorAll('.multi-picker').forEach(e=>e.open=false);render();};
document.addEventListener('click',e=>{document.querySelectorAll('.multi-picker[open]').forEach(menu=>{if(!menu.contains(e.target))menu.open=false;});});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.multi-picker[open]').forEach(menu=>{menu.open=false;menu.querySelector('summary').focus();});});
function generateDemo(resetRange=true){state.sales=[];state.listings=[];state.revenue=[];state.warnings=[];state.demo=true;state.live=false;const range=T.lastCompleteMonth(),year=Number(range.end.slice(0,4)),demoEnd=T.date(range.end);for(let t=Date.UTC(year-1,0,1);t<=demoEnd;t+=86400000){const d=T.iso(t);for(let g=0;g<3;g++){const base={cal_dt:d,site_name:state.site,item_site_id:state.site==='UK'?'3':'0',category_group:['Electronics','Fashion','Home & Garden'][g],bsns_vrtcl_name:['Electronics','Lifestyle','Home'][g],lstg_cndtn:g===0?'New':'Non New',rev_rollup:state.site,sp_flag:String(g%2),active_cbt_flag:'0',managed_seller_flag:String(g%2),top_seller_flag:'(Unknown)',price_change_yn:'(Unknown)',store_type:g?'Store':'No Store',b2c_c2c:g?'B2C':'C2C',asp_buckets:'05. [50,100)'};const wave=1+.16*Math.sin(t/86400000*2*Math.PI/7),si=Math.round((state.site==='UK'?.45:1)*(15000+g*4000)*wave*(d>=`${year}-01-01`?.95:1)*(d>=`${year}-10-01`?(g%2?1.01:.97):1));state.sales.push({...base,gmv:si*(70+g*10),si,missing_gmv_count:0,gmv_suppressed_transaction_count:0});const gross=si*(70+g*10)*(.105+g*.002+(d>=`${year}-10-01`?.003:0)),credit=gross*(.06+.02*Math.sin(t/86400000));if(T.sites[state.site].revenue)state.revenue.push({...base,fvf_var_g:gross*.90,fvf_var_c:credit*.85,null_converted_amount_rows:0});state.listings.push({...base,item_count:Math.round((state.site==='UK'?.4:1)*(180000+g*8000+wave*3000)),new_item_count:Math.round(2000*wave),ended_item_count:Math.round(1700*wave),item_price_sum:15000000+g*1000000,priced_item_count:175000+g*8000});}}init(resetRange);}
$('demo').onclick=()=>generateDemo();
function updateSiteUI(){
 $('site-label').textContent=state.site;
 $('trend-title').textContent=`Metrics trends · ${state.site} · ${$('grain').value==='weekly'?'Weekly':'Daily'}`;
 const fees=T.sites[state.site].revenue;
 $('metric-view').querySelector('option[value="fees"]').disabled=!fees;
 if(!fees&&$('metric-view').value==='fees')$('metric-view').value='all';
 $('site-capability-note').textContent=state.site==='UK'?'UK fees and GMV are in plan USD. Revenue uses monthly SP membership; GMV uses the metrics build’s SP snapshot and different Live rules. Take rates are period ratios, not matched-population rates. Revenue value buckets also differ from sales ASP buckets; bucket selections can leave TR unavailable.':'';
}
$('site').onchange=()=>{
 if(state.busy)return;
 const demo=state.demo;state.site=$('site').value;
 state.sales=[];state.listings=[];state.revenue=[];state.catalog={};state.warnings=[];state.filters={};state.rules=[];state.queryKey=null;state.live=false;state.scales={};appliedRules=[];
 $('enable-control').checked=false;$('event').value='';
 window.updateSnapshotSite?.();updateSiteUI();renderFilters();renderRules();render();
 if(demo)generateDemo(false);else if(window.loadSiteData)window.loadSiteData();
};
$('reset').onclick=()=>{state.sales=[];state.listings=[];state.revenue=[];state.warnings=[];state.demo=false;state.live=false;$('event').value='';init();};
$('clear-filters').onclick=()=>{state.filters={};renderFilters();render();};$('clear-event').onclick=()=>{$('event').value='';render();};
$('enable-control').onchange=()=>{renderRules();if(!$('enable-control').checked){appliedRules=[];render();}else if(!state.rules.length)$('add-rule').click();};
$('fee-type').innerHTML=Object.entries(T.feeTypes).map(([key,fee])=>`<option value="${key}">${esc(fee.label)}</option>`).join('');
for(const id of ['grain','start','end','event','fee-type','metric-view'])$(id).onchange=render;
$('metric-select').innerHTML=Object.entries(T.metrics).filter(([k])=>k!=='listing_price').map(([k,m])=>`<label><input type="checkbox" value="${k}" checked>${esc(m.label)}</label>`).join('');$('metric-select').onchange=render;
const hoverCharts=new Map();
const plot={width:1200,height:330,left:88,right:1170,top:28,bottom:205,yoyTop:240,yoyBottom:296};
function chart(data,event,control,mode,unit,metric){
 const raw=data,keys=['cy','ly',...(control?['control','controlLy']:[])];
 if(mode==='indexed')data=T.indexed(data,keys).data;
 hoverCharts.set(metric,{raw,plotted:data,control,mode,unit,grain:$('grain').value});
 const n=data.length,{width:W,height:H,left:L,right:R,top,bottom,yoyTop,yoyBottom}=plot;
 const x=i=>L+(R-L)*(n===1?.5:i/(n-1));
 const axis=T.chartAxis(data.flatMap(r=>keys.map(k=>r[k])),mode==='zero');
 const y=v=>bottom-(v-axis.lo)/(axis.hi-axis.lo)*(bottom-top);
 const yoyAxis=T.chartAxis(data.flatMap(r=>[r.yoy,...(control?[r.controlYoy]:[])]),true,3);
 const yy=v=>yoyBottom-(v-yoyAxis.lo)/(yoyAxis.hi-yoyAxis.lo)*(yoyBottom-yoyTop),y0=yy(0);
 const axisUnit=mode==='indexed'?'':unit==='%'?'%':'';
 let s=`<svg viewBox="0 0 ${W} ${H}" data-metric="${metric}" tabindex="0" role="img" aria-label="${esc(T.metrics[metric].label)} trends. Hover or use left and right arrow keys for values. Escape closes the tooltip.">`;
 s+=`<text class="axis-unit" x="${L-12}" y="13" text-anchor="end">${mode==='indexed'?'Index':unit||'Count'}</text>`;
 for(const v of axis.ticks)s+=`<line x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}" stroke="#e5ecee"/><text x="${L-12}" y="${y(v)+4}" text-anchor="end">${T.axisLabel(v,axis.step,axisUnit)}</text>`;
 s+=`<text class="axis-unit" x="${L-12}" y="225" text-anchor="end">YoY</text>`;
 for(const v of yoyAxis.ticks)s+=`<line x1="${L}" x2="${R}" y1="${yy(v)}" y2="${yy(v)}" stroke="${v===0?'#a6b7c4':'#eef2f5'}"/><text x="${L-12}" y="${yy(v)+4}" text-anchor="end">${T.axisLabel(v,yoyAxis.step,'%')}</text>`;
 const dateFormat=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
 const tickCount=Math.min(n,7),tickIndexes=[...new Set(Array.from({length:tickCount},(_,i)=>tickCount===1?0:Math.round(i*(n-1)/(tickCount-1))))];
 for(const i of tickIndexes)s+=`<line x1="${x(i)}" x2="${x(i)}" y1="${top}" y2="${yoyBottom}" stroke="#edf1f5" stroke-dasharray="2 4"/><text x="${x(i)}" y="318" text-anchor="${i===0?'start':i===n-1?'end':'middle'}">${dateFormat.format(new Date(T.date(data[i].period)))}${$('grain').value==='weekly'?'–'+dateFormat.format(new Date(T.date(data[i].period)+6*86400000)):''}</text>`;
 const lines=[['cy','#3676ac',''],['ly','#ed9236','5 4'],...(control?[['control','#2b998b',''],['controlLy','#8d73ba','5 4']]:[])];
 for(const [key,color,dash] of lines){let path='',pen=false;data.forEach((r,i)=>{if(r[key]===null){pen=false;return;}path+=(pen?'L':'M')+x(i)+','+y(r[key])+' ';pen=true;});s+=`<path d="${path}" fill="none" stroke="${color}" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash}"/>`;if(n<=45)data.forEach((r,i)=>{if(r[key]!==null)s+=`<circle cx="${x(i)}" cy="${y(r[key])}" r="${n<10?3:2}" fill="${color}"/>`;});}
 const barWidth=Math.max(1,Math.min(26,(R-L)/Math.max(1,n-1)*.72));
 data.forEach((r,i)=>{if(r.yoy!==null){const barX=Math.max(L,Math.min(R-barWidth,x(i)-barWidth/2));s+=`<rect x="${barX}" y="${Math.min(y0,yy(r.yoy))}" width="${barWidth}" height="${Math.abs(yy(r.yoy)-y0)}" rx="1" fill="${r.yoy<0?'#b85a43':'#8dabb4'}"/>`;}});
 if(control){let path='',pen=false;data.forEach((r,i)=>{if(r.controlYoy===null){pen=false;return;}path+=(pen?'L':'M')+x(i)+','+yy(r.controlYoy)+' ';pen=true;});s+=`<path d="${path}" fill="none" stroke="#2b998b" stroke-width="2"/>`;}
 if(event&&n){const ix=data.findIndex(r=>event>=r.period&&T.date(event)<T.date(r.period)+($('grain').value==='weekly'?7:1)*86400000);if(ix>=0)s+=`<line x1="${x(ix)}" x2="${x(ix)}" y1="18" y2="${yoyBottom}" stroke="#9b5593" stroke-dasharray="5 4"/><text x="${Math.min(x(ix)+6,1020)}" y="13">Event ${event}</text>`;}
 return s+`<line class="hover-guide" y1="18" y2="${yoyBottom}" visibility="hidden" /></svg>`;
}
function render(){state.display=[];$('error').textContent='';const rows=allRows();$('source-label').textContent=state.live?(snapshot?'STATIC SNAPSHOT · '+(snapshot.sites?.[state.site]?.source||snapshot.source):'HDM · '+(state.site==='UK'?'P_UK_PriceChange_T':'P_US_UK_PriceChange_T')):state.demo?'DEMO · Synthetic data':rows.length?'Loaded data':'HDM · '+(state.site==='UK'?'P_UK_PriceChange_T':'P_US_UK_PriceChange_T');document.querySelector('.source').classList.toggle('demo',state.demo);$('source-note').textContent=state.demo?'Synthetic sample data for exploring the dashboard.':state.live?(snapshot?'Captured '+new Date(snapshot.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST · Available '+snapshotSite()?.start+' to '+snapshotSite()?.end:'Connected through Kyuubi · Apply filters to refresh your metrics.'):'Choose your date range, then load metrics from HDM.';

 if(snapshot){
  const meta=snapshotSite();$('source-label').textContent='STATIC SNAPSHOT · '+state.site;
  $('source-note').textContent=meta?'Captured '+new Date(snapshot.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST · US 2026 data'+(snapshot.chunks.some(c=>c.date.startsWith('2025-'))?' with 2025 comparisons':'')+' · '+meta.start+' to '+meta.end:state.site+' data is not included in this snapshot. Select US to explore the available data.';
 }
 window.updateHostedSource?.();
 hideChartTooltip();updateSiteUI();window.dispatchEvent(new Event('tracker-data'));$('fee-parking').appendChild($('fee-section'));$('source-warning').textContent=state.warnings.join(' ');$('filter-count').textContent=`${Object.values(state.filters).filter(v=>v.length).length} active`;
 $('active-filters').innerHTML=Object.entries(state.filters).filter(([,v])=>v.length).map(([k,v])=>`<span class="filter-chip">${esc(T.dimensions[k])}<strong>${esc(v.join(', '))}</strong></span>`).join('');$('control-builder').hidden=!$('enable-control').checked;$('download').disabled=!rows.length;
 $('metric-select').querySelectorAll('label').forEach(label=>{const metric=T.metrics[label.querySelector('input').value];label.hidden=(!T.sites[state.site].revenue&&Boolean(metric.fee))||$('metric-view').value!=='all'&&Boolean(metric.fee)!==($('metric-view').value==='fees');});
 if(snapshot&&!snapshotSite()){$('charts').innerHTML='<div class="empty"><h2>'+esc(state.site)+' data is not included</h2><p>This snapshot contains US data only. Select US to view metrics.</p></div>';$('coverage').textContent='';return;}
 if(!rows.length&&!state.live){$('charts').innerHTML='<div class="empty">Choose dates and click '+(snapshot?'Load snapshot':'Load from HDM')+' to view your metrics.</div>';$('coverage').textContent='';return;}
 if(!$('start').value||!$('end').value||$('start').value>$('end').value){$('error').textContent='Choose a valid date range.';$('charts').innerHTML='';return;}
 if(T.date($('end').value)-T.date($('start').value)>3660*86400000){$('error').textContent='Choose a range of ten years or less.';$('charts').innerHTML='';return;}
 let control=$('enable-control').checked?Object.fromEntries(appliedRules.map(r=>[r.key,r.values])):{};
 $('cohort-note').textContent=Object.keys(control).length?'Control: '+appliedRules.map(r=>T.dimensions[r.key]+' ∈ '+r.values.join(', ')).join(' AND '):'';
 if(state.live){const request=liveRequest(control);if(JSON.stringify(request)!==state.queryKey){if(!state.busy)loadHDM(false,request);return;}}
 const opts={start:$('start').value,end:$('end').value,event:$('event').value,grain:$('grain').value,filters:state.live?{}:state.filters,control:state.live&&Object.keys(control).length?{__cohort:['control']}:control};const ctrl=Object.keys(control).length>0;
 $('trend-title').textContent=`Metrics trends · ${state.site} · ${opts.grain==='daily'?'Daily':'Weekly'}`;
 $('coverage').textContent=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(T.date(opts.start)))+' – '+new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(T.date(opts.end)))+' · LY aligned to the same calendar dates';
 $('charts').innerHTML=[...$('metric-select').querySelectorAll('input:checked')].filter(el=>(T.sites[state.site].revenue||!T.metrics[el.value].fee)&&($('metric-view').value==='all'||Boolean(T.metrics[el.value].fee)===($('metric-view').value==='fees'))).map(el=>{const k=el.value,baseMetric=T.metrics[k],feeType=$('fee-type').value,m={...baseMetric,label:baseMetric.label+(baseMetric.fee?' Trends '+(opts.grain==='weekly'?'Weekly':'Daily')+' · '+T.feeTypes[feeType].label:'')};if(!state[m.branch].length)return `<section class="chart-card" ${m.fee?'data-fee-chart="true"':''}><div class="chart-title"><h2>${m.label}</h2></div><p class="chart-caption">${esc(m.fee&&state.warnings.some(w=>w.startsWith('Revenue views unavailable:'))?state.warnings.filter(w=>w.startsWith('Revenue views unavailable:')).join(' '):state.live?'No matching '+m.branch+' data returned for these dates and filters.':'No '+m.branch+' data is available in this view.')}</p></section>`;const data=(m.fee?T.feeSeries(state.revenue,state.sales,k,feeType,opts):T.series(state[m.branch],k,opts)).map(r=>opts.grain==='weekly'?{...r,period_end:T.iso(T.date(r.period)+6*86400000)}:r);const mode=state.scales[k]||'auto';state.display.push(...data.map(r=>({site:state.site,metric:k,fee_type:m.fee?feeType:null,unit:m.unit||'count',...r})));const cols=['period',...(opts.grain==='weekly'?['period_end']:[]),'days','phase','cy','ly','yoy',...(ctrl?['control','controlLy','controlYoy']:[]),...(m.unit==='%'?['yoy_pp',...(ctrl?['control_yoy_pp']:[])]:[])];return `<section class="chart-card" ${m.fee?'data-fee-chart="true"':''}><div class="chart-title"><h2>${m.label}${mode==='indexed'?' · Index (100 = baseline)':''}${m.unit&&mode!=='indexed'?' · '+m.unit:''}</h2><div class="legend"><span style="--c:#3676ac">${ctrl?'Comparison':'Selected'} CY</span><span style="--c:#ed9236">LY</span>${ctrl?'<span style="--c:#2b998b">Control CY</span><span style="--c:#8d73ba">Control LY</span>':''}</div></div><div class="axis-controls"><label>Line-chart axis<select data-scale="${k}" aria-label="${esc(m.label)} chart axis">${[['auto','Fit visible values'],['indexed','Indexed · baseline = 100'],['zero','Include zero']].map(([v,label])=>`<option value="${v}" ${mode===v?'selected':''}>${label}</option>`).join('')}</select></label><span class="hint">${mode==='indexed'?'Available lines are rebased to 100 on the first shared date with positive values ('+(T.indexed(data,['cy','ly',...(ctrl?['control','controlLy']:[])]).baseline||'none available')+'). Shows relative movement; raw values remain in the table.':mode==='auto'?'Axis fits the visible lines with padding; it may not start at zero.':'Axis includes zero.'} YoY bars retain a zero baseline.</span></div><div class="plot-scroll">${chart(data,opts.event,ctrl,mode,m.unit,k)}</div><p class="chart-caption">${!data.some(r=>r.ly!==null)?'No prior-year values for this selection; LY and YoY are unavailable. Available CY values are still shown. ':''}${!data.some(r=>r.cy!==null)?'No CY values for the selected dates and filters. ':''}${data.some(r=>r.partial)?'Boundary weeks include only selected days. ':''}${data.some(r=>r.cy===null||r.ly===null)?'Gaps indicate missing coverage or unknown values. ':''}${opts.grain==='weekly'&&opts.event?'The event marker identifies its week; a week spanning the event is labelled Mixed. ':''}YoY bars: selected/comparison group.${m.unit==='%'?' YoY is relative percent change; exact tables also show percentage-point change.':''}${ctrl?' Green YoY line: control.':''}</p><details><summary>View exact values and event periods</summary><div class="chart-scroll"><table><thead><tr>${cols.map(c=>'<th>'+esc(c)+'</th>').join('')}</tr></thead><tbody>${data.map(r=>'<tr>'+cols.map(c=>'<td>'+esc(typeof r[c]==='number'?String(r[c]):r[c]??'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div></details></section>`;}).join('');const firstFee=$('charts').querySelector('[data-fee-chart]');if(firstFee)firstFee.before($('fee-section'));}
$('download').onclick=()=>{if(!state.display.length)return;const cols=[...new Set(state.display.flatMap(r=>Object.keys(r)))];const csv=[cols.join(','),...state.display.map(r=>cols.map(k=>'"'+String(r[k]??'').replace(/"/g,'""')+'"').join(','))].join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download=(state.demo?'DEMO-':'')+state.site+'-price-change-metrics.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};

// One tooltip covers the full plot, including gaps and YoY bars.
const chartTooltip=document.createElement('div');
chartTooltip.id='chart-tooltip';chartTooltip.className='chart-tooltip';chartTooltip.role='tooltip';chartTooltip.hidden=true;document.body.appendChild(chartTooltip);
let activeChart=null,activeIndex=0;
function hideChartTooltip(){chartTooltip.hidden=true;if(activeChart){activeChart.querySelector('.hover-guide')?.setAttribute('visibility','hidden');activeChart.removeAttribute('aria-describedby');}activeChart=null;}
function tooltipValue(value,unit){if(value===null||!Number.isFinite(value))return 'No data';const options=unit==='USD'?{style:'currency',currency:'USD',maximumFractionDigits:2}:{maximumFractionDigits:unit==='%'?4:2};return Intl.NumberFormat('en-US',options).format(value)+(unit==='%'?'%':'');}
function showChartTooltip(svg,index,clientX,clientY){
 const series=hoverCharts.get(svg.dataset.metric);if(!series?.raw.length)return;
 if(activeChart!==svg)hideChartTooltip();activeChart=svg;activeIndex=Math.max(0,Math.min(series.raw.length-1,index));
 const r=series.raw[activeIndex],p=series.plotted[activeIndex],label=T.metrics[svg.dataset.metric].label;
 const period=series.grain==='weekly'?r.period+' – '+T.iso(T.date(r.period)+6*86400000)+' · Sunday–Saturday · '+r.days+' selected days':r.period;
 const rows=[[series.control?'Comparison CY':'CY','cy'],[series.control?'Comparison LY':'LY','ly'],['YoY (relative)','yoy']];
 if('yoy_pp' in r)rows.push(['YoY change (pp)','yoy_pp']);
 if(series.control){rows.push(['Control CY','control'],['Control LY','controlLy'],['Control YoY (relative)','controlYoy']);if('control_yoy_pp' in r)rows.push(['Control change (pp)','control_yoy_pp']);}
 chartTooltip.innerHTML='<strong>'+esc(period)+'</strong><div class="tooltip-metric">'+esc(label)+(T.metrics[svg.dataset.metric].fee?' · '+esc(T.feeTypes[$('fee-type').value].label):'')+'</div><dl>'+rows.map(([name,key])=>{
  const yoy=key==='yoy'||key==='controlYoy',pp=key.endsWith('_pp');let value=tooltipValue(r[key],pp?'':yoy?'%':series.unit);
  if(pp&&r[key]!==null)value+=' pp';
  if(series.mode==='indexed'&&!yoy&&!pp)value+=' · index '+tooltipValue(p[key],'');
  return '<dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd>';
 }).join('')+'</dl>'+(r.phase==='Not set'?'':'<div class="tooltip-phase">'+esc(r.phase)+' change</div>');
 chartTooltip.hidden=false;svg.setAttribute('aria-describedby',chartTooltip.id);
 const x=plot.left+(plot.right-plot.left)*(series.raw.length===1?.5:activeIndex/(series.raw.length-1)),guide=svg.querySelector('.hover-guide');guide.setAttribute('x1',x);guide.setAttribute('x2',x);guide.setAttribute('visibility','visible');
 const bounds=svg.getBoundingClientRect(),w=chartTooltip.offsetWidth,h=chartTooltip.offsetHeight;
 const px=clientX??bounds.left+x/plot.width*bounds.width,py=clientY??bounds.top+25;
 const left=px+w+18>innerWidth?px-w-16:px+16;
 chartTooltip.style.left=Math.max(8,Math.min(left,innerWidth-w-8))+'px';chartTooltip.style.top=Math.max(8,Math.min(py+16,innerHeight-h-8))+'px';
}
$('charts').addEventListener('pointermove',e=>{const svg=e.target.closest('svg[data-metric]');if(!svg){hideChartTooltip();return;}const rect=svg.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width*plot.width,y=(e.clientY-rect.top)/rect.height*plot.height;if(x<plot.left||x>plot.right||y<18||y>plot.yoyBottom){hideChartTooltip();return;}const n=hoverCharts.get(svg.dataset.metric).raw.length;showChartTooltip(svg,Math.round((x-plot.left)/(plot.right-plot.left)*(n-1)),e.clientX,e.clientY);});
$('charts').addEventListener('pointerleave',hideChartTooltip);
$('charts').addEventListener('focusout',hideChartTooltip);
$('charts').addEventListener('keydown',e=>{const svg=e.target.closest('svg[data-metric]');if(!svg)return;if(e.key==='Escape'){hideChartTooltip();return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=hoverCharts.get(svg.dataset.metric).raw.length;const i=activeChart===svg?activeIndex:0;showChartTooltip(svg,e.key==='Home'?0:e.key==='End'?n-1:Math.max(0,i+(e.key==='ArrowRight'?1:-1)));});
window.addEventListener('scroll',hideChartTooltip,{passive:true});window.addEventListener('resize',hideChartTooltip);

// Live data is aggregated
let hostedAPI=null,hostedAuth=null,hostedConfigError=null;
if(globalThis.TRACKER_CONFIG){
 try{if(!globalThis.TrackerRemoteAPI||!globalThis.TrackerAuth)throw Error('Hosted API authentication client is missing. Rebuild this dashboard.');hostedAuth=TrackerAuth.create(globalThis.TRACKER_CONFIG.auth);hostedAPI=TrackerRemoteAPI.createClient(globalThis.TRACKER_CONFIG.apiBaseUrl,undefined,()=>hostedAuth.accessToken());}
 catch(error){hostedConfigError=error;}
}
window.updateHostedSource=()=>{
 if(!hostedAPI||state.demo||snapshot)return;
 $('source-label').textContent='HOSTED HDM · '+state.site;
 let signedIn=false;try{hostedAuth.accessToken();signedIn=true;}catch{}
 $('source-note').textContent='Live queries through '+hostedAPI.origin+(state.live&&state.loadedAt?' · Last loaded '+state.loadedAt:signedIn?' · Signed in · Ready to query':' · Sign in to load your metrics.');
};
if(hostedAPI){
 $('demo').hidden=true;
 const signIn=document.createElement('button');signIn.className='quiet';signIn.textContent='Sign in';signIn.id='api-signin';signIn.onclick=async()=>{
  if(state.busy)return;
  signIn.disabled=true;$('error').textContent='';
  try{
   await hostedAuth.signIn();signIn.textContent='Sign in again';window.updateHostedSource();
   if(!$('impact-view').hidden){return;}
   else if(state.live){const control=$('enable-control').checked?Object.fromEntries(appliedRules.map(r=>[r.key,r.values])):{};await loadHDM(false,liveRequest(control));}
   else{await loadHDM(true,{site:state.site,start:$('start').value,end:$('end').value,dimensions:[...$('hdm-dimensions').querySelectorAll('input:checked')].map(x=>x.value).join(','),filters:'{}',control:'{}'});}
  }catch(error){$('error').textContent=error.message;}finally{signIn.disabled=false;}
 };document.querySelector('.source-actions').prepend(signIn);
 window.updateHostedSource();
}
window.impactSnapshotUnavailable=Boolean(snapshot)&&snapshot.version!==2;
window.requestImpactData=async settings=>{
 if(hostedConfigError)throw hostedConfigError;
 if(snapshot)return window.snapshotQuery({site:settings.site,analysis:settings});
 if(hostedAPI)return hostedAPI.get('/api/impact',{site:settings.site,settings:JSON.stringify(settings)});
 const params=new URLSearchParams({site:settings.site,settings:JSON.stringify(settings)});
 const response=await fetch('/api/impact?'+params);
 const data=await response.json();if(!response.ok)throw Error(data.error||'Impact data could not be loaded.');return data;
};
// Live data is aggregated by day/cohort in Kyuubi; dimension combinations never
// need to be transferred to the browser. Local CSV/demo retains local filtering.
function liveRequest(control={}){return {site:state.site,start:$('start').value,end:$('end').value,dimensions:state.liveDimensions.join(','),filters:JSON.stringify(state.filters),control:JSON.stringify(control)};}
let hdmLoadingFocus=null;
function setHDMLoading(loading){
 const overlay=$('hdm-loading-overlay');
 if(loading){
  hdmLoadingFocus=document.activeElement;
  // Native modal dialogs make all other content inert, including links and tabs.
  overlay.oncancel=event=>event.preventDefault();
  overlay.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();}};
  overlay.onclose=()=>{if(state.busy&&!overlay.open){overlay.showModal();overlay.focus();}};
  document.body.classList.add('hdm-is-loading');
  document.querySelector('main').setAttribute('aria-busy','true');
  overlay.showModal();overlay.focus();
 }else{
  overlay.onclose=null;
  overlay.close();document.body.classList.remove('hdm-is-loading');
  document.querySelector('main').removeAttribute('aria-busy');
  if(hdmLoadingFocus?.isConnected&&!hdmLoadingFocus.disabled)hdmLoadingFocus.focus({preventScroll:true});
  hdmLoadingFocus=null;
 }
}
async function loadHDM(reset,request){
 if(state.busy)return;
 if(snapshot&&!snapshotSite(request.site)){render();return;}
 state.busy=true;const button=$('hdm-load');
 const controls=[...document.querySelectorAll('input,select,button')].filter(e=>!e.disabled);
 try{
  setHDMLoading(true);
  controls.forEach(e=>e.disabled=true);button.textContent=snapshot?'Reading snapshot…':'Loading metrics…';document.querySelector('.source').classList.add('loading');$('error').textContent='';
  let data;
  if(hostedConfigError)throw hostedConfigError;
  if(snapshot){data=await window.snapshotQuery(request);}
  else if(hostedAPI){data=await hostedAPI.get('/api/metrics',request);}
  else{
   const response=await fetch('/api/metrics?'+new URLSearchParams(request));
   if(!(response.headers.get('content-type')||'').includes('application/json'))throw Error('Start dashboard/run-local.sh to enable the HDM connection.');
   data=await response.json();if(!response.ok)throw Error(data.error);
  }
  if(data.site&&data.site!==request.site)throw Error('The response site does not match the selected marketplace. Reload to retry.');
  const sales=T.normalize(data.sales,'sales'),listings=T.normalize(data.listings,'listings'),revenue=T.normalize(data.revenue||[],'revenue');
  state.sales=sales;state.listings=listings;state.revenue=revenue;state.warnings=data.warnings||[];state.demo=false;state.live=true;state.queryKey=JSON.stringify(request);state.loadedAt=data.loaded_at||null;
  state.liveDimensions=request.dimensions.split(',');
  if(reset){state.catalog=data.catalog;state.filters={};state.rules=[];appliedRules=[];$('enable-control').checked=false;
   // init also sets the range; restore the exact requested window before rendering.
   const initEnd=request.end,initStart=request.start;
   renderFilters();renderRules();
   $('start').value=initStart;$('end').value=initEnd;
  }
  render();
  if(!sales.length&&!listings.length&&!revenue.length)$('error').textContent=(snapshot?'The snapshot':'HDM')+' returned no matching rows. Previously loaded filter choices remain available.';
 }catch(err){$('error').textContent=err.message+' Previously displayed data has not been refreshed.';if(!allRows().length)$('charts').innerHTML='<div class="empty"><h2>Metrics could not be loaded</h2><p>Check the message above, then reload the metrics to retry.</p></div>';}
 finally{try{document.querySelector('.source').classList.remove('loading');state.busy=false;controls.forEach(e=>e.disabled=false);filterStatus();button.disabled=Boolean(snapshot&&!snapshotSite());button.textContent=snapshot?'Load snapshot':'Load from HDM';}finally{setHDMLoading(false);}window.dispatchEvent(new Event('tracker-idle'));}
}
$('hdm-load').onclick=()=>loadHDM(true,{site:state.site,start:$('start').value,end:$('end').value,dimensions:[...$('hdm-dimensions').querySelectorAll('input:checked')].map(x=>x.value).join(','),filters:'{}',control:'{}'});
window.loadSiteData=()=>$('hdm-load').click();
$('hdm-dimensions').innerHTML=Object.entries(T.dimensions).map(([k,v])=>`<label><input type="checkbox" value="${k}" ${(snapshot||['site_name','category_group','lstg_cndtn','sp_flag'].includes(k))?'checked':''}>${esc(v)}</label>`).join('');
function dimensionCount(){$('dimension-count').textContent=$('hdm-dimensions').querySelectorAll('input:checked').length+' selected';}
$('hdm-dimensions').onchange=dimensionCount;dimensionCount();
setMonthRange();

$('charts').addEventListener('change',e=>{if(e.target.dataset.scale){state.scales[e.target.dataset.scale]=e.target.value;render();}});

function snapshotSite(site=state.site){return snapshot?.version===2?(snapshot.sites?.[site]||null):snapshot;}
window.getSnapshotMonth=site=>{
 if(!snapshot)return T.lastCompleteMonth();
 const meta=snapshotSite(site),range=T.lastCompleteMonth();
 if(!meta)return range;
 if(range.end<=meta.end&&range.start>=meta.start)return range;
 // Prefer the latest complete month fully present in an older snapshot.
 const endDate=new Date(T.date(meta.end)),next=T.iso(Date.UTC(endDate.getUTCFullYear(),endDate.getUTCMonth()+1,1)-86400000);
 const end=meta.end===next?meta.end:T.iso(Date.UTC(endDate.getUTCFullYear(),endDate.getUTCMonth(),1)-86400000);
 const start=end.slice(0,7)+'-01';
 return start>=meta.start?{start,end}:{start:meta.start,end:meta.end};
};
window.updateSnapshotSite=()=>{
 if(!snapshot)return;
 const meta=snapshotSite();
 $('hdm-load').disabled=!meta;
 if(!meta){for(const id of ['start','end']){$(id).removeAttribute('min');$(id).removeAttribute('max');}return;}
 for(const id of ['start','end']){$(id).min=meta.start;$(id).max=meta.end;}
 if($('start').value<meta.start||$('end').value>meta.end)setMonthRange();
};
if(snapshot){
 window.snapshotCreatedAt=snapshot.created_at;
 const sites=snapshot.version===2?Object.keys(snapshot.sites):['US'];
 // Keep every marketplace visible; missing snapshots have an explicit empty state.
 $('site').querySelectorAll('option').forEach(option=>option.disabled=false);
 state.site=sites.includes('US')?'US':sites[0];$('site').value=state.site;
 $('site').disabled=false;setMonthRange();window.updateSnapshotSite();
 $('hdm-load').textContent='Load snapshot';
 $('source-label').textContent='STATIC SNAPSHOT · '+snapshotSite().source;
 $('source-note').textContent='As of '+snapshot.created_at+' · '+snapshotSite().start+' through '+snapshotSite().end+' · all 15 dimensions. No HDM connection is required.';
 $('demo').hidden=true;
}

window.requestPricingData=async settings=>{if(hostedConfigError)throw hostedConfigError;if(snapshot)throw Error('Rate comparison requires a live connection.');if(hostedAPI)return hostedAPI.get('/api/pricing',{settings:JSON.stringify(settings)});const r=await fetch('/api/pricing?'+new URLSearchParams({settings:JSON.stringify(settings)}));const data=await r.json();if(!r.ok)throw Error(data.error);return data;};
window.requestPricingModel=async(site)=>{if(hostedConfigError)throw hostedConfigError;if(snapshot){if(window.snapshotPricingModel)return window.snapshotPricingModel(site);throw Error('The weekly model is not included in this snapshot.');}if(hostedAPI)return hostedAPI.get('/api/pricing-model',{site});const response=await fetch('/api/pricing-model?'+new URLSearchParams({site}),{cache:'no-store'});const data=await response.json();if(!response.ok)throw Error(data.error||'The weekly model could not be loaded.');return data;};

// Open with real data for the completed month; demo pages have their own initializer.
if(hostedAPI){
 $('charts').innerHTML='<div class="empty"><span class="empty-icon" aria-hidden="true">↗</span><h2>Sign in to view live metrics</h2><p>Your last completed month is ready. Use Sign in above to load your permitted HDM data.</p></div>';
}else{
 $('charts').innerHTML='<div class="empty loading-placeholder"><span class="empty-icon" aria-hidden="true">↗</span><h2>Loading last month’s metrics</h2><p>Your charts will appear when the '+(snapshot?'snapshot calculation':'HDM query')+' completes.</p></div>';$('hdm-load').click();
}

