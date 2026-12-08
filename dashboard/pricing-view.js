/* Weekly modeled FVF: sum stored dollars before dividing by common priced GMV. */
(function(){
'use strict';
const labels=['Pricing ID','Pricing category','FC status','Store status','Condition','Value bucket'];
const buckets=['Unknown','≤ $10','$10–150','$150–1,000','$1,000–2,500','$2,500–5,000','$5,000–7,500','$7,500–10,000','$10,000–<15,000','≥ $15,000'];
const zero=()=>[0,0,0,0,0,0,0],add=(a,row)=>{for(let i=0;i<7;i++)a[i]+=row[i+6];return a;},ratio=(n,d)=>d>0?n/d:null;
function rates(a){return {old:ratio(a[4],a[3]),proposed:ratio(a[5],a[3]),coverage:ratio(a[3],a[2]),lift:a[3]>0?(a[5]-a[4])/a[3]*10000:null};}
function marker(a){return a[3]<=0?'Unpriced':a[6]<=0?'Changed':Math.abs(a[2]-a[6])<.05?'No change':Math.abs(a[3]-a[6])<.05?'No change on priced GMV':'Mixed schedules';}
function select(data,settings={}){
 const weeks=data.weeks.filter(w=>(!settings.from||w[0]>=settings.from)&&(!settings.through||w[0]<=settings.through)),total=zero(),series=[],rows=[];
 for(const [week,start,end,source] of weeks){const sum=zero();let count=0;
  for(const row of source){if(!(settings.filters||[]).every(([axis,code])=>row[axis]===code))continue;add(sum,row);rows.push(row);count++;}
  for(let i=0;i<7;i++)total[i]+=sum[i];series.push({week,start,end,sum,count,...rates(sum)});
 }return {total,series,rows,...rates(total)};
}
function label(data,axis,code){const v=data.dimensions[axis][code];
 if(axis===2)return {'1':'FC','0':'Non-FC','-1':'Unmapped'}[v]||'Unknown';
 if(axis===3)return {'1':'Store','0':'Non-store'}[v]||'Unknown';
 if(axis===4)return {'1':'New','2':'Non-new','3':'Others'}[v]||'Unknown';
 if(axis===5)return buckets[Number(v)]||'Unknown';return v==null?'Unmapped':String(v);
}
function tree(data,rows,order,search=''){
 const root={path:[],sum:zero(),children:new Map()};
 for(const row of rows){if(search&&![0,1].some(a=>label(data,a,row[a]).toLowerCase().includes(search.toLowerCase())))continue;
  add(root.sum,row);let node=root;for(const axis of order){const code=row[axis];if(!node.children.has(code))node.children.set(code,{path:[...node.path,[axis,code]],sum:zero(),children:new Map()});node=node.children.get(code);add(node.sum,row);}
 }return root;
}
function demo(site='US'){
 const dimensions=[['10001','10002'],['Sample category A','Sample category B'],['1','0'],['1','0'],['1','2'],['2','3']];
 const weeks=Array.from({length:12},(_,w)=>{const start=new Date(Date.UTC(2026,7,2+w*7)),end=new Date(+start+6*86400000),rows=[];
  for(let cat=0;cat<2;cat++)for(let store=0;store<2;store++)for(let condition=0;condition<2;condition++){
   const gmv=Math.round((120000+cat*45000+store*13000)*(1+.12*Math.sin(w*1.3+cat))),priced=cat===1&&w===4?gmv*.95:gmv,old=priced*(.11+store*.014+.004*Math.sin(w)),future=old+(cat===0?priced*.004:0);
   rows.push([cat,cat,cat,store,condition,cat,Math.round(gmv/70),Math.round(gmv/70),gmv,priced,old,future,cat===1?priced:0]);
  }return [start.toISOString().slice(0,10),start.toISOString().slice(0,10),end.toISOString().slice(0,10),rows];
 });return {site,dimensions,weeks,source:{status:'DEMO',build:'Synthetic weekly sample',builtThrough:'Demo',rowCount:96,start:weeks[0][1],end:weeks.at(-1)[2],missingWeeks:[],warning:'Synthetic sample data. No business records.'}};
}
const model={select,rates,marker,tree,label,demo};
if(typeof module!=='undefined'&&module.exports){module.exports=model;return;}
const panel=document.createElement('section');panel.id='pricing-view';panel.hidden=true;panel.className='wm-view';
panel.innerHTML=`<div class="section-heading"><div><div class="eyebrow">WEEKLY VARIABLE FVF</div><h2>TR Monitor</h2><p class="hint">Old and proposed schedules on the same sales population.</p></div><button id="wm-refresh" class="primary">Load weekly model</button></div>
 <div id="wm-status" role="status" class="wm-status"></div><div id="wm-content" hidden>
 <section class="panel wm-controls" aria-label="Weekly model filters"><div class="wm-filter-row"><label>From week<select id="wm-from"></select></label><label>Through week<select id="wm-through"></select></label>${[[3,'Store status'],[4,'Condition'],[2,'FC status'],[5,'Value bucket']].map(([axis,name])=>`<label>${name}<select id="wm-filter-${axis}"></select></label>`).join('')}<button id="wm-reset" class="quiet">Reset filters</button></div>
 <div class="wm-context"><span id="wm-source" class="hint"></span><span id="wm-population" class="count-badge"></span></div>
 <details class="methodology"><summary>Model basis &amp; data status</summary><p id="wm-method">Variable fees only. The build reconstructs item price, shipping, tax and other amounts in plan USD, then prices weekly groups using old and proposed schedules. Take rates are summed modeled fee dollars divided by common priced GMV. Fixed per-order fees and actual accounting revenue are excluded.</p><p id="wm-scope">Reporting weeks should run Sunday–Saturday, including the first partial week. Filters select stored reporting groups; they do not reprice transactions. Pricing IDs are workbook mapping IDs, not leaf IDs. B2C/C2C and managed-seller splits are not present in this build. “No change” means identical variable schedules, not unchanged overall fees.</p><p id="wm-provenance"></p><p>The fixed Q1 workbook benchmark and reconciliation panel are not produced by this build and are not mixed into these results.</p></details></section>
 <div id="wm-kpis" class="wm-kpis"></div>
 <section class="panel wm-chart-panel"><div class="section-heading"><div><h3 id="wm-chart-title">Weekly take rates · All selected groups</h3><p class="hint" id="wm-chart-caption"></p></div><div class="wm-legend"><span>━ Old</span><span>┄ Proposed</span><button id="wm-chart-reset" class="quiet">All selected groups</button></div></div><div id="wm-chart" class="wm-chart"></div><div id="wm-hover" role="status" class="wm-hover">Hover or focus a week for exact values.</div><details class="methodology"><summary>Weekly numbers</summary><div id="wm-weekly" class="wm-scroll"></div></details></section>
 <section class="panel wm-breakdown"><div class="section-heading"><div><h3>Pricing breakdown</h3><p class="hint">Expand a group or choose its weekly chart. All amounts in plan USD.</p></div><button id="wm-export">↓ Export rows</button></div><div class="wm-table-tools"><label>Find category or pricing ID<input id="wm-search" type="search" placeholder="Search pricing groups"></label><details class="wm-hierarchy"><summary>Customize breakdown</summary><div id="wm-levels"></div></details><span id="wm-result-count" class="hint"></span></div><div id="wm-table" class="wm-scroll"></div></section></div>`;
document.querySelector('main').append(panel);
const el=id=>document.getElementById('wm-'+id),safe=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>v==null?'—':new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(v),pct=v=>v==null?'—':(v*100).toFixed(3)+'%',money=v=>v==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(v),compact=v=>v==null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(v),bps=v=>v==null?'—':(v>0?'+':'')+v.toFixed(2)+' bps';
let data=null,active=false,busy=false,generation=0,chartPath=[],view=null,visibleRows=[],order=[1,0,3,5,2,4],expanded=new Set(['[]']),context=state.site+'|'+state.demo;
const tab=document.createElement('button');tab.id='view-pricing';tab.textContent='TR Monitor';tab.setAttribute('aria-pressed','false');document.querySelector('.view-tabs').append(tab);
for(const id of ['view-trends','view-impact']){const button=document.getElementById(id),original=button.onclick;button.onclick=e=>{active=false;panel.hidden=true;tab.classList.remove('active');tab.setAttribute('aria-pressed','false');original?.(e);};}
tab.onclick=()=>{active=true;panel.hidden=false;for(const id of ['trends','impact']){document.getElementById(id+'-view').hidden=true;const b=document.getElementById('view-'+id);b.classList.remove('active');b.setAttribute('aria-pressed','false');}tab.classList.add('active');tab.setAttribute('aria-pressed','true');if(!data&&!busy)load();};
function status(message,error=false){el('status').textContent=message;el('status').classList.toggle('wm-error',error);}
function levels(){el('levels').innerHTML=order.map((axis,i)=>`<label>Level ${i+1}<select data-wm-level="${i}">${labels.map((name,a)=>`<option value="${a}" ${a===axis?'selected':''}>${name}</option>`).join('')}</select></label>`).join('');}
function controls(){
 el('population').textContent=data.site+(data.site==='UK'?' · B2C':'')+' · Non-SP · Non-Live';
 el('method').textContent='Variable fees only. The build pools item price, shipping, tax and other amounts into weekly schedule groups. '+(data.site==='UK'?'The fee basis is converted from plan USD to GBP for UK thresholds, then fees return to plan USD. Persisted rules apply R2 either to the excess or the full amount above threshold; proposed fees include the percentage platform fee. ':'')+'Take rates are summed old/proposed modeled fee dollars divided by common priced GMV, where both schedules are computable. Fixed per-order fees and actual accounting revenue are excluded.';
 const sunday=data.weeks.every(w=>new Date(w[0]+'T00:00:00Z').getUTCDay()===0);
 el('scope').textContent=(sunday?'Weeks run Sunday–Saturday, including partial boundary weeks.':'This saved model still uses Monday–Sunday totals. A Sunday–Saturday HDM rebuild and snapshot refresh are required; the stored totals have not been shifted.')+' Filters select stored reporting groups; they do not reprice transactions. Pricing IDs are mapping IDs, not leaf IDs. '+(data.site==='UK'?'This UK build includes B2C sellers only, classified on sale date; C2C is excluded. ':'B2C/C2C splits are not present in this build. ')+'Managed-seller splits are unavailable. “No change” means identical variable schedules, not unchanged overall fees.';
 for(const id of ['from','through'])el(id).innerHTML=data.weeks.map(w=>`<option value="${safe(w[0])}">${safe(w[1])} – ${safe(w[2])}</option>`).join('');
 const last=new Date(data.source.end+'T00:00:00Z'),monthEnd=new Date(Date.UTC(last.getUTCFullYear(),last.getUTCMonth()+1,0));
 if(last<monthEnd)last.setUTCDate(0);const first=new Date(Date.UTC(last.getUTCFullYear(),last.getUTCMonth(),1)).toISOString().slice(0,10),end=last.toISOString().slice(0,10),month=data.weeks.filter(w=>w[1]>=first&&w[2]<=end),chosen=month.length?month:data.weeks;
 el('from').value=chosen[0][0];el('through').value=chosen.at(-1)[0];
 for(const axis of [3,4,2,5])el('filter-'+axis).innerHTML='<option value="">All</option>'+data.dimensions[axis].map((v,i)=>`<option value="${i}">${safe(label(data,axis,i))}</option>`).join('');
 el('search').value='';chartPath=[];expanded=new Set(['[]']);levels();
 el('source').textContent=(data.source.status==='DEMO'?'Synthetic demo':'Candidate build')+' · '+data.source.start+' – '+data.source.end+' · '+num(data.source.rowCount)+' reporting rows';
 el('provenance').textContent=(data.source.table?data.source.table+' · ':'')+data.source.build+' · Built '+data.source.builtThrough+'. '+(data.source.windowBasis||'')+'. '+(data.source.nullCounts?num(data.source.nullCounts.old_variable_fvf_usd)+' reporting rows have no modeled old fee; priced coverage shows the eligible GMV base.':'');
 if(data.source.diagnostics)el('provenance').textContent+=' Full build: '+num(data.source.diagnostics.unpriced_fee_grain_count)+' unpriced fee groups; '+num(data.source.diagnostics.conflicting_card_grain_count)+' conflicting rate-card groups. These are schedule groups, not transactions. Unpriced amounts are excluded from both TR denominators.';
}
function settings(){return {from:el('from').value,through:el('through').value,filters:[3,4,2,5].filter(a=>el('filter-'+a).value!=='').map(a=>[a,Number(el('filter-'+a).value)])};}
function table(){
 const root=tree(data,view.rows,order,el('search').value.trim()),out=[];visibleRows=[];
 function visit(node){const path=node.path,key=JSON.stringify(path),depth=path.length,r=rates(node.sum),name=depth?label(data,...path.at(-1)):el('search').value?'Matching groups':'All selected groups',mark=marker(node.sum);visibleRows.push({name,depth,sum:node.sum});
  out.push(`<tr class="${depth?'':'wm-total'}"><th style="--wm-depth:${Math.max(0,depth-1)}">${node.children.size?`<button class="wm-node" data-wm-expand="${safe(key)}" aria-expanded="${expanded.has(key)}"><span aria-hidden="true">${expanded.has(key)?'▾':'▸'}</span> ${safe(name)}</button>`:`<span class="wm-leaf">${safe(name)}</span>`}${mark==='Changed'?'':`<span class="wm-marker ${mark==='No change'?'wm-unchanged':''}">${safe(mark)}</span>`}</th><td>${money(node.sum[2])}</td><td>${num(node.sum[0])}</td><td>${money(node.sum[3]>0?node.sum[4]:null)}</td><td class="wm-rate">${pct(r.old)}</td><td>${money(node.sum[3]>0?node.sum[5]:null)}</td><td class="wm-rate wm-new">${pct(r.proposed)}</td><td>${bps(r.lift)}</td><td>${pct(r.coverage)}</td><td>${depth||!el('search').value?`<button class="quiet" data-wm-chart="${safe(key)}" aria-label="Chart ${safe(name)}">Chart ↗</button>`:''}</td></tr>`);
  if(expanded.has(key))for(const child of [...node.children.values()].sort((a,b)=>b.sum[2]-a.sum[2]))visit(child);
 }visit(root);el('result-count').textContent=(out.length-1)+' visible groups';
 el('table').innerHTML=root.children.size?`<table><thead><tr>${['Pricing group','Modeled GMV','Sold items','Old FVF','Old TR','Proposed FVF','Proposed TR','Change','Priced coverage','Weekly'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${out.join('')}</tbody></table>`:'<div class="empty"><h3>No matching groups</h3><p>Adjust the search or filters to see pricing groups.</p></div>';
}
function chart(){
 const s=settings();s.filters=[...s.filters,...chartPath];const selected=select(data,s),series=selected.series;
 el('chart-title').textContent=chartPath.length?chartPath.map(p=>label(data,...p)).join(' / '):'Weekly take rates · All selected groups';
 el('chart-caption').textContent=series.filter(w=>w.count).length+' of '+series.length+' weeks with rows · Variable fees / common priced GMV';el('hover').textContent='Hover or focus a week for exact values.';
 const values=series.flatMap(w=>[w.old,w.proposed]).filter(v=>v!==null),width=1100,height=265,left=66,right=32,top=20,bottom=36;
 if(!values.length)el('chart').innerHTML='<div class="empty"><h3>No priced data for this selection</h3><p>Missing or unpriced weeks are not shown as zero.</p></div>';
 else{
  const min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.18,.00025),lo=Math.max(0,min-pad),hi=max+pad,x=i=>left+i*(width-left-right)/Math.max(1,series.length-1),y=v=>top+(hi-v)/(hi-lo)*(height-top-bottom),sample=Math.max(1,Math.ceil(series.length/8));
  const grid=Array.from({length:5},(_,i)=>{const v=lo+(hi-lo)*i/4;return `<line x1="${left}" x2="${width-right}" y1="${y(v)}" y2="${y(v)}" class="wm-grid"/><text x="${left-10}" y="${y(v)+4}" text-anchor="end">${(v*100).toFixed(2)}%</text>`;}).join('');
  const lines=['old','proposed'].map(key=>{let prior=false;const path=series.map((w,i)=>{if(w[key]===null){prior=false;return '';}const p=(prior?'L':'M')+x(i)+','+y(w[key]);prior=true;return p;}).join(' ');return `<path d="${path}" class="wm-line wm-${key}"/>`+series.map((w,i)=>w[key]===null?'':`<circle cx="${x(i)}" cy="${y(w[key])}" r="3" class="wm-point wm-${key}"/>`).join('');}).join('');
  const marks=series.map((w,i)=>`${i%sample===0||i===series.length-1?`<text x="${x(i)}" y="${height-9}" text-anchor="middle">${w.start.slice(5)}</text>`:''}<rect data-wm-week="${i}" tabindex="0" role="button" aria-label="${safe(w.start+' through '+w.end+'; old '+pct(w.old)+'; proposed '+pct(w.proposed))}" x="${Math.max(left-10,x(i)-(width-left-right)/Math.max(1,series.length-1)/2)}" y="${top}" width="${Math.min(width-left-right,(width-left-right)/Math.max(1,series.length-1))}" height="${height-top-bottom}" class="wm-hit"/>`).join('');
  el('chart').innerHTML=`<svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Weekly modeled take rates">${grid}${lines}${marks}</svg>`;
  el('chart').querySelectorAll('[data-wm-week]').forEach(node=>{const show=()=>{const w=series[+node.dataset.wmWeek];el('hover').textContent=`${w.start} – ${w.end} · Old ${pct(w.old)} · Proposed ${pct(w.proposed)} · Change ${bps(w.lift)} · Modeled GMV ${money(w.count?w.sum[2]:null)} · Priced coverage ${pct(w.coverage)}`;};node.onpointerenter=show;node.onfocus=show;node.onclick=show;node.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();el('chart').querySelector(`[data-wm-week="${+node.dataset.wmWeek+(e.key==='ArrowRight'?1:-1)}"]`)?.focus();}};});
 }
 el('weekly').innerHTML=`<table><thead><tr>${['Sales week','Modeled GMV','SI','Old FVF','Old TR','Proposed FVF','Proposed TR','Priced coverage'].map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${series.map(w=>`<tr><th>${safe(w.start+' – '+w.end)}</th><td>${money(w.count?w.sum[2]:null)}</td><td>${num(w.count?w.sum[0]:null)}</td><td>${money(w.old===null?null:w.sum[4])}</td><td>${pct(w.old)}</td><td>${money(w.proposed===null?null:w.sum[5])}</td><td>${pct(w.proposed)}</td><td>${pct(w.coverage)}</td></tr>`).join('')}</tbody></table>`;
}
function render(){if(!data)return;view=select(data,settings());const a=view.total,cards=[['Modeled GMV',compact(a[2]),num(a[0])+' sold items'],['Old modeled TR',pct(view.old),compact(a[3]>0?a[4]:null)+' variable FVF'],['Proposed modeled TR',pct(view.proposed),compact(a[3]>0?a[5]:null)+' variable FVF'],['Proposed change',bps(view.lift),pct(view.coverage)+' of modeled GMV priced']];
 el('kpis').innerHTML=cards.map(([name,value,note],i)=>`<div class="wm-kpi ${i===3?'wm-accent':''}"><span>${name}</span><strong>${value}</strong><small>${note}</small></div>`).join('');table();chart();
}
function calendarNote(){
 let note=document.getElementById('wm-calendar-note');
 if(!note){note=document.createElement('p');note.id='wm-calendar-note';note.className='hint';el('source').parentElement.after(note);}
 const legacy=data.weeks.some(w=>new Date(w[0]+'T00:00:00Z').getUTCDay()!==0);
 note.hidden=!legacy;
 note.textContent='Sunday–Saturday weeks pending: this saved TR model still contains Monday–Sunday totals and requires an HDM rebuild.';
}
async function load(){
 if(busy)return;if(state.busy&&!state.demo){status('A metrics request is running. Choose Load weekly model when it finishes.');return;}
 const requestedSite=state.site,ticket=++generation;busy=true;el('refresh').disabled=true;panel.setAttribute('aria-busy','true');status('Loading weekly modeled fees… The first load can take a few minutes; filters and drilldowns are instant afterward.');
 try{const next=state.demo?demo(requestedSite):await window.requestPricingModel(requestedSite);if(ticket!==generation)return;
  if(next.site!==requestedSite||!Array.isArray(next.weeks)||!next.weeks.length||!Array.isArray(next.dimensions)||next.dimensions.length!==6)throw Error('The weekly model returned an invalid dataset.');
  data=next;controls();el('content').hidden=false;render();calendarNote();status(next.source.warning+(next.source.missingWeeks?.length?' '+next.source.missingWeeks.length+' weeks have no reporting rows.':''));el('refresh').textContent='Refresh model';
 }catch(e){if(ticket===generation)status((e.message||'Unable to load weekly model.')+(data?' Previously loaded values remain displayed.':''),true);}
 finally{busy=false;el('refresh').disabled=false;panel.removeAttribute('aria-busy');if(ticket!==generation&&active)load();}
}
el('refresh').onclick=load;
for(const id of ['from','through','filter-2','filter-3','filter-4','filter-5'])el(id).onchange=()=>{if(el('from').value>el('through').value)el(id==='from'?'through':'from').value=el(id).value;chartPath=[];expanded=new Set(['[]']);render();};
el('reset').onclick=()=>{controls();render();};el('search').oninput=table;
el('levels').onchange=e=>{const pos=Number(e.target.dataset.wmLevel),axis=Number(e.target.value),other=order.indexOf(axis);[order[pos],order[other]]=[order[other],order[pos]];expanded=new Set(['[]']);levels();table();el('levels').querySelector(`[data-wm-level="${pos}"]`).focus();};
el('table').onclick=e=>{const expand=e.target.closest('[data-wm-expand]'),plot=e.target.closest('[data-wm-chart]');if(expand){const key=expand.dataset.wmExpand;expanded.has(key)?expanded.delete(key):expanded.add(key);table();[...el('table').querySelectorAll('[data-wm-expand]')].find(n=>n.dataset.wmExpand===key)?.focus();}if(plot){chartPath=JSON.parse(plot.dataset.wmChart);chart();el('chart-title').scrollIntoView({block:'center',behavior:'smooth'});}};
el('chart-reset').onclick=()=>{chartPath=[];chart();};
el('export').onclick=()=>{const csv=[['Group','Level','Modeled GMV','SI','Old FVF','Old TR','Proposed FVF','Proposed TR','Priced GMV'],...visibleRows.map(r=>{const v=rates(r.sum);return [r.name,r.depth,r.sum[2],r.sum[0],r.sum[4],v.old,r.sum[5],v.proposed,r.sum[3]];})].map(row=>row.map(v=>'"'+String(typeof v==='string'&&/^[=+@-]/.test(v)?"'"+v:v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=data.site+'-weekly-modeled-FVF.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
window.addEventListener('tracker-data',()=>{const next=state.site+'|'+state.demo;if(context!==next){context=next;generation++;data=null;el('content').hidden=true;status('Load the '+state.site+' weekly model for this data source.');el('refresh').disabled=false;if(active&&!busy)queueMicrotask(load);}});
window.addEventListener('tracker-idle',()=>{if(active&&!data&&!busy)load();});
status('Load the selected marketplace’s weekly model to compare old and proposed variable take rates.');
})();
