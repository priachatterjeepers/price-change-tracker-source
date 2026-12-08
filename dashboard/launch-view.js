/* Illustrative launch-validation layout. No uploaded or snapshot records are used. */
(()=>{
 'use strict';
 const panel=document.createElement('section');
 panel.id='launch-view';panel.className='launch-view';panel.hidden=true;
 const groups=[['FC rate card', [['PC1',12.10,12.65,12.67],['PC2',11.50,11.85,11.84]]],
  ['Non-FC rate card', [['PC1',12.35,12.72,12.71],['PC2',13.10,13.25,13.28]]]];
 const table=([title,rows])=>`<section class="panel launch-card"><h3>${title}</h3><div class="launch-table-scroll"><table><thead><tr><th scope="col">Pricing category</th><th scope="col">Old blended TR<small>Sizing</small></th><th scope="col">New blended TR<small>Sizing</small></th><th scope="col">Observed blended TR<small>Minerva</small></th><th scope="col">Difference</th></tr></thead><tbody>${rows.map(([category,oldRate,newRate,observed])=>{const delta=Math.round((observed-newRate)*100);return `<tr><th scope="row">${category}</th><td>${oldRate.toFixed(2)}%</td><td>${newRate.toFixed(2)}%</td><td>${observed.toFixed(2)}%</td><td class="launch-difference">${delta>0?'+':delta<0?'−':''}${Math.abs(delta)} ${Math.abs(delta)===1?'bp':'bps'}</td></tr>`;}).join('')}</tbody></table></div></section>`;
 panel.innerHTML=`<div class="section-heading"><div><div class="eyebrow">LAUNCH VALIDATION</div><h2>Launch validation</h2><p class="hint">Compare observed Minerva take rates with the sized rates by pricing category.</p></div><span class="count-badge">Sample view</span></div>
 <section class="launch-upload" aria-label="Sample Minerva upload area"><div class="launch-upload-icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M16 22V4m-7 7 7-7 7 7M6 20v8h20v-8"/></svg></div><div class="launch-upload-copy"><h3>Upload Minerva transaction table</h3><p class="hint">Use a Minerva export from the launch period to compare observed and sized take rates.</p><p class="launch-sample-note" id="launch-upload-note">Sample layout only · File upload is not enabled.</p></div><button class="primary" disabled aria-describedby="launch-upload-note">Choose file</button></section>
 <div class="launch-context"><span class="count-badge">Illustrative data</span><p class="hint">Difference = observed TR minus new sized TR, in basis points.</p></div>
 ${groups.map(table).join('')}
 <p class="hint launch-footnote">PC1 and PC2 are example categories. These values are illustrative and do not use the selected marketplace’s snapshot or filters.</p>`;
 document.querySelector('main').append(panel);
 const tab=document.createElement('button');tab.id='view-launch';tab.textContent='Launch validation';tab.setAttribute('aria-pressed','false');
 document.querySelector('.view-tabs').append(tab);
 for(const id of ['view-trends','view-impact','view-pricing']){
  const button=document.getElementById(id),original=button.onclick;
  button.onclick=event=>{panel.hidden=true;tab.classList.remove('active');tab.setAttribute('aria-pressed','false');original?.call(button,event);};
 }
 tab.onclick=()=>{
  // Run the established navigation cleanup, including modeled-view activity state.
  document.getElementById('view-trends').onclick();
  document.getElementById('trends-view').hidden=true;
  const trends=document.getElementById('view-trends');trends.classList.remove('active');trends.setAttribute('aria-pressed','false');
  panel.hidden=false;tab.classList.add('active');tab.setAttribute('aria-pressed','true');
 };
})();
