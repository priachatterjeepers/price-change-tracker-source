(() => {
 'use strict';

 const step=(target,title,copy)=>({target,title,copy});
 const phases=[
  ['Opportunity','Start with what was sized and where GMV is exposed.'],
  ['Execution','Check the applied fee and look for early seller changes.'],
  ['Monthly performance','Follow changes in supply through to GMV and seller spend.'],
  ['Elasticity','Review what can be carried into the next sizing.']
 ].map(([title,copy],index)=>step(`[aria-labelledby="v3-phase-${index}"]`,title,`${copy} Select a question in this phase to investigate.`));
 const supply=(table)=>[
  step('.v3-supply-toolbar, .v3-toolbar','Set the comparison','Choose the periods and seller cuts. The same selection applies across the analysis tabs.'),
  step('.v3-weekly-strip','Read the weekly context','Trace the same YoY series across the announcement and launch markers.'),
  step('.v3-supply-tabs','Move through the cuts','Start in Market, then explore verticals and the available price bands. Seller deciles opens the dedicated seller view.'),
  step('.v3-supply-tab-panel','Read the heatmap',table)
 ];
 const seller=(total,price)=>[
  step('.v3-toolbar','Choose periods','The periods apply to both seller rankings. Where available, choose the seller cohort for the weekly trends.'),
  step('.v3-participation-board .v3-table-panel:first-child','Rank by fee exposure',total),
  step('.v3-participation-board .v3-table-panel:nth-child(3)','Rank by seller size','Use the Q1 or pre-period GMV-share ranking to compare smaller and larger sellers.'),
  step('.v3-participation-board .v3-table-panel:nth-child(2)','Read across asking-price bands',price)
 ];
 const tours={
  'v3-welcome':[
   step('.v3-cover-kpis','Read the sizing bridge','The bridge starts with the fee lift and then applies seller response and the ads offset to reach net iRev.'),
   step('.v3-cover-exposure','See who is exposed','The bars and table show Q1 GMV share in each relative take-rate change band.'),
   step('.v3-cover-foot','Check sizing scope','Check the basis, inclusions and exclusions before comparing with observed numbers.'),
   step('.v3-cover-action','See the category breakdown','Use the glowing arrow to go to the category medals.')],
  'v3-medals':[
   step('.v3-medal-legend','Read the GMV bands','Each color corresponds to one relative take-rate change band.'),
   step('.v3-medal-row','Compare categories','Each medal shows a category’s share of Q1 GMV. Hover or focus a medal for pricing categories ordered by GMV.'),
   step('.v3-cover-action','Choose what to investigate','Use the arrow to open the investigation timeline.')],
  'v3-map':phases,'v3-choose':phases,
  'v3-plan':[
   step('.v3-sheet','Compare sizing by seller group','Read the proposed fee change alongside modeled GMV breakage and revenue.'),
   step('.v3-actions','Open the rate card','Use the category view to see the proposed schedule behind the totals.')],
  'v3-categories':[
   step('.v3-focus-toggle','Choose a category group','Toggle between Focus and Non-Focus to see the full group.'),
   step('.v3-rate-card-grid','Compare the Store schedules','Store and Non-Store sit side by side. Each table pairs the old schedule with the proposed schedule.')],
  'v3-minerva':[
   step('.v3-minerva-spot','Check a Minerva sample','Upload or paste a fee export. The comparison uses matched lines and the same line-item value for each take rate.'),
   step('.v3-transaction-validation summary','Open the transaction check','Expand the section to compare replayed and observed take rates across pricing category, Store, condition and ASP.')],
  'v3-supply':supply('Each cell shows the change in YoY growth between the chosen periods. Select a populated value for the weekly series.'),
  'v3-listing':supply('Compare new, live and ended listings. Select a populated cell to see the period inputs and weekly evidence.'),
  'v3-pass-through':supply('Each cell shows new-listing count YoY in an asking-price band. Look for a shift toward higher bands.'),
  'v3-monitor':supply('Follow Live and New listings through Sold items, ASP and GMV in the same cut and periods.'),
  'v3-participation':seller('See listing activity across ten seller groups ranked by modeled FVF change.','Compare new listing YoY across five asking-price bands.'),
  'v3-seller-mix':seller('Check whether listing activity changed in the most exposed deciles.','Compare each band’s share of new listings across the selected periods. Changes are in percentage points.'),
  'v3-commercial':[
   step('.v3-decision-section:nth-of-type(1)','Start with the sizing benchmarks','The workbook gives modeled annualized GMV breakage, net iRev and take-rate lift.'),
   step('.v3-decision-section:nth-of-type(2)','Read the pre-launch baseline','Compare the same complete months against last year. Post-launch observations appear as complete evidence arrives.')],
  'v3-spend':[
   step('.v3-spend-table thead','Compare the three periods','Read Q1 sizing, Pre and Post across the columns. The headers show how many complete months are included.'),
   step('.v3-spend-table tbody','Inspect a metric trend','Hover or select a value for this year and prior-year trends. PL penetration divides PL revenue by the same sellers’ GMV.')],
  'v3-control':[
   step('.v3-toolbar','Choose a comparator','Select C2C or Special Pricing to check whether the same movement appears in the comparator.'),
   step('.v3-sheet, .v3-table-panel','Compare like periods','Read aligned movement before attributing the change to the fee.')],
  'v3-factors':[
   step('.v3-toolbar','Set the period and breakdown','Choose the period pair and the factor cut. Select a month to check stability.'),
   step('.v3-water-row:first-child','Read the GMV walk','Follow the starting YoY, the largest contributing factors and the ending YoY.'),
   step('.v3-water-row:last-child','Read the take-rate walk','Use the same flow for take rate, shown in basis points.')],
  'v3-lab':[
   step('.v3-decision-table','Read the estimate and its basis','Compare the realized fee shock, GMV response and elasticity estimates across months.'),
   step('.v3-actions','Check what can be reused','Open credibility for comparator and inference checks or inspect variation across cohorts.')],
  'v3-credibility':[
   step('.v3-decision-table','Check comparator eligibility','Review coverage, pre-trends, fee exposure and spillovers before interpreting an adjusted result.'),
   step('.v3-mechanism-equation','Read the counterfactual','The baseline combines prior-year post GMV, the impacted pre-trend and comparator acceleration.')],
  'v3-heterogeneity':[
   step('.v3-decision-grid','Compare elasticity by price band','The Focus and Non-Focus matrices compare pricing categories across fixed baseline bands.')],
  'v3-outcome-detail':supply('Read the monthly and weekly outcomes alongside supply to locate where movement first appears.'),
  'v3-elasticity-detail':[
   step('.v3-toolbar','Choose the diagnostic cut','Choose a business cut, comparator and period pair.'),
   step('.v3-lab-table, .v3-sheet','Inspect a cohort','Select a populated cohort value to see the calculations and coverage behind the estimate.'),
   step('.v3-review-control','Record the comparator review','Confirm the comparator checks before interpreting adjusted elasticity.')]
 };
 const legacy=[
  step('#page-header','Start with the question','The hypothesis describes the change to look for in this view.'),
  step('.ev-head, #evidence','Inspect the evidence','Use the controls to change the business cut or period and inspect the data shown.'),
  step('#readout .read-next, .page-nav','Continue the investigation','Follow the next step to check the signal or open the broader investigation menu.')
 ];
 const trigger=document.getElementById('guided-tour-toggle');
 const dialog=document.createElement('dialog');
 dialog.id='guided-tour';
 dialog.className='tracker-tour';
 dialog.setAttribute('aria-labelledby','tour-heading');
 dialog.setAttribute('aria-describedby','tour-copy');
 dialog.innerHTML=`<div class="tour-spotlight" aria-hidden="true"></div>
 <section class="tour-card"><header><span class="tour-progress" aria-live="polite"></span><button type="button" class="ghost" data-tour="close" aria-label="Close guide">×</button></header>
 <h2 id="tour-heading" tabindex="-1"></h2><p id="tour-copy"></p>
 <footer><button type="button" class="ghost" data-tour="back">Back</button><button type="button" class="accent" data-tour="next">Next</button></footer>
 <label class="tour-preference"><input type="checkbox" checked> Auto-open guides this session</label></section>`;
 document.body.append(dialog);
 const spotlight=dialog.querySelector('.tour-spotlight'),card=dialog.querySelector('.tour-card');
 const heading=dialog.querySelector('#tour-heading'),copy=dialog.querySelector('#tour-copy');
 const progress=dialog.querySelector('.tour-progress'),back=dialog.querySelector('[data-tour="back"]');
 const next=dialog.querySelector('[data-tour="next"]');
 const preference=dialog.querySelector('.tour-preference input'),storageKey='fvf-auto-guide';
 try{preference.checked=sessionStorage.getItem(storageKey)!=='off';}catch{}
 preference.addEventListener('change',()=>{
  try{sessionStorage.setItem(storageKey,preference.checked?'on':'off');}catch{}
  if(!preference.checked)dialog.close();
 });
 let page='',index=0,active=[],frame,openFrame;

 function targetFor({target}){
  for(const selector of target.split(',')){
   const visible=[...document.querySelectorAll(selector.trim())].find(node=>node.getClientRects().length);
   if(visible)return visible;
  }
 }
 function position(){
  if(!dialog.open)return;
  const target=targetFor(active[index]);
  const bounds=target?.getBoundingClientRect(), margin=10, gap=14;
  const width=dialog.clientWidth,height=dialog.clientHeight;
  const clamp=(value,min,max)=>Math.max(min,Math.min(value,Math.max(min,max)));
  const stage=target?.closest('.v3-stage')?.getBoundingClientRect();
  const left=clamp((bounds?.left??width/2)-5,margin,width-margin);
  const right=clamp((bounds?.right??width/2)+5,left,width-margin);
  const top=clamp(Math.max((bounds?.top??height/2)-5,stage?.top??0),margin,height-margin);
  const bottom=clamp(Math.min((bounds?.bottom??height/2)+5,stage?.bottom??height),top,height-margin);
  Object.assign(spotlight.style,{left:`${left}px`,top:`${top}px`,width:`${right-left}px`,height:`${bottom-top}px`});
  const {offsetWidth:w,offsetHeight:h}=card;
  const side=width-right>=w+gap+margin?right+gap:left>=w+gap+margin?left-w-gap:null;
  const y=bottom+h+gap<=height-margin?bottom+gap:top>=h+gap+margin?top-h-gap:height-h-margin;
  card.style.left=`${clamp(side??left,margin,width-w-margin)}px`;
  card.style.top=`${clamp(side===null?y:top,margin,height-h-margin)}px`;
 }
 function schedule(){
  if(!dialog.open)return;
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(position);
 }
 function show(){
  const current=active[index];
  const target=targetFor(current);
  const bounds=target?.getBoundingClientRect();
  if(bounds&&(bounds.top<18||bounds.bottom>innerHeight-18))target.scrollIntoView({block:'nearest',inline:'nearest'});
  heading.textContent=current.title;
  copy.textContent=current.copy;
  progress.textContent=`${index+1} of ${active.length}`;
  back.disabled=index===0;
  next.textContent=index===active.length-1?'Done':'Next';
  heading.focus({preventScroll:true});
  position();
 }
 function advance(delta){
  if(index+delta>=active.length){dialog.close();return;}
  if(index+delta>=0){index+=delta;show();}
 }
 function open(){
  if(dialog.open)return;
  active=(tours[page]||legacy).filter(targetFor).slice(0,4);
  if(!active.length)active=[step('#evidence','Read the evidence','This panel shows the available analysis for the selected investigation.')];
  index=0;
  dialog.showModal();
  show();
 }
 trigger.addEventListener('click',open);
 dialog.addEventListener('click',event=>{
  switch(event.target.closest('[data-tour]')?.dataset.tour){
   case 'close':dialog.close();break;
   case 'back':advance(-1);break;
   case 'next':advance(1);break;
  }
 });
 dialog.addEventListener('keydown',event=>{
  if(!['ArrowRight','ArrowLeft'].includes(event.key))return;
  event.preventDefault();
  event.stopPropagation();
  advance(event.key==='ArrowRight'?1:-1);
 });
 dialog.addEventListener('close',()=>cancelAnimationFrame(frame));
 window.addEventListener('resize',schedule);
 document.addEventListener('scroll',schedule,true);
 window.USGuidedTour={sync(id){
  if(id===page){schedule();return;}
  if(dialog.open)dialog.close();
  page=id;
  cancelAnimationFrame(openFrame);
  if(preference.checked)openFrame=requestAnimationFrame(()=>{if(preference.checked)open();});
 }};
})();
