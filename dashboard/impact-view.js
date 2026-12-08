'use strict';
// Top-level navigation only; the impact view now contains the marketplace deck.
(()=>{
 function selectView(impact){
  $('trends-view').hidden=impact;$('impact-view').hidden=!impact;
  for(const [id,on] of [['view-impact',impact],['view-trends',!impact]]){
   $(id).classList.toggle('active',on);$(id).setAttribute('aria-pressed',String(on));
  }
 }
 function updatePlaceholder(){const label=$('impact-status');if(label)label.textContent=`Update the ${state.site} deck`;}
 $('view-impact').onclick=()=>{selectView(true);updatePlaceholder();};
 $('view-trends').onclick=()=>selectView(false);
 window.addEventListener('tracker-data',updatePlaceholder);updatePlaceholder();
})();
