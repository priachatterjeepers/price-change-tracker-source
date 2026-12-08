'use strict';
// Deck navigation follows the selected marketplace, independently of HDM requests.
(()=>{
 const deck=window.IMPACT_DECK,root=document.getElementById('impact-view');
 if(!deck?.slides?.length||!root)return;
 const make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;};
 const button=(label,className='')=>{const node=make('button',className,label);node.type='button';return node;};
 root.replaceChildren();
 const reader=make('section','impact-reader');reader.id='impact-presentation';reader.setAttribute('aria-label','Impact analysis slides');
 const pending=make('section','panel empty');pending.id='impact-deck-pending';pending.setAttribute('role','status');
 const pendingTitle=make('h2');pending.append(make('div','eyebrow','IMPACT ANALYSIS'),pendingTitle,make('p','','The deck has not been added yet.'));
 const heading=make('div','section-heading deck-heading'),headingText=make('div');
 headingText.append(make('div','eyebrow','IMPACT ANALYSIS · US'),make('h2','','February 2027 fee changes'),make('p','hint','Tracking and elasticity readout'));
 const source=make('a','deck-source','Open source deck ↗');source.href=deck.url;source.target='_blank';source.rel='noopener noreferrer';heading.append(headingText,source);
 const layout=make('div','deck-layout'),nav=make('nav','deck-nav panel');nav.setAttribute('aria-label','Quick slide navigation');
 nav.append(make('div','eyebrow','QUICK NAVIGATION'));
 const menu=make('div','deck-nav-list');nav.append(menu);
 const player=make('section','deck-player panel');player.tabIndex=0;player.setAttribute('aria-label','Slide viewer. Use left and right arrow keys to navigate.');
 const toolbar=make('div','deck-toolbar'),current=make('div','deck-current'),section=make('span','eyebrow'),title=make('h3');current.append(section,title);
 const expand=button('Full screen','quiet');toolbar.append(current,expand);
 const stage=make('div','deck-stage'),img=make('img'),error=make('div','deck-load-error');
 img.width=1600;img.height=900;img.decoding='async';img.draggable=false;error.hidden=true;error.setAttribute('role','status');stage.append(img,error);
 const footer=make('div','deck-footer'),previous=button('← Previous'),next=button('Next →','primary'),counter=make('span','deck-counter');counter.setAttribute('role','status');counter.setAttribute('aria-live','polite');
 const actions=make('div','deck-actions');actions.append(previous,next);footer.append(counter,actions);
 player.append(toolbar,stage,footer);layout.append(nav,player);
 const note=make('p','hint deck-snapshot-note','US deck · Snapshot from 7 Dec 2026 · Slides retain their source content; metric filters do not change the slides.');
 const transcript=make('details','deck-transcript');transcript.append(make('summary','','Slide text'));const text=make('p');transcript.append(text);
 reader.append(heading,layout,note,transcript);root.append(reader,pending);
 let index=0,active=false;const groups=new Map(),items=[];
 deck.slides.forEach((slide,i)=>{
  if(!groups.has(slide.section)){const group=make('details','deck-nav-group');const summary=make('summary','',slide.section);group.append(summary);menu.append(group);groups.set(slide.section,group);}
  const item=button('','deck-slide-link'),number=make('span','deck-slide-number',String(i+1).padStart(2,'0'));item.append(number,make('span','',slide.title));item.setAttribute('aria-label',`Slide ${i+1}: ${slide.title}`);item.onclick=()=>show(i);groups.get(slide.section).append(item);items.push(item);
 });
 function show(value){
  if(state.site!==deck.site)return;
  index=Math.max(0,Math.min(deck.slides.length-1,value));const slide=deck.slides[index];
  title.textContent=slide.title;section.textContent=slide.section;counter.textContent=`Slide ${index+1} of ${deck.slides.length}`;
  previous.disabled=index===0;next.disabled=index===deck.slides.length-1;img.alt=`Slide ${index+1}: ${slide.title}. Full content is available in Slide text below.`;
  img.hidden=false;error.hidden=true;img.src=slide.image;text.textContent=slide.text;
  for(const [name,group] of groups)group.open=name===slide.section;
  items.forEach((item,i)=>{if(i===index)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');});
  // Scroll only the navigation list; never move the dashboard page on slide changes.
  const item=items[index],listRect=menu.getBoundingClientRect(),itemRect=item.getBoundingClientRect();
  if(itemRect.bottom>listRect.bottom)menu.scrollTop+=itemRect.bottom-listRect.bottom+8;
  else if(itemRect.top<listRect.top)menu.scrollTop-=listRect.top-itemRect.top+8;
 }
 function syncSite(){
  const available=state.site===deck.site;
  reader.hidden=!available;pending.hidden=available;pendingTitle.textContent=`Update the ${state.site} deck`;
  if(!available){
   active=false;img.removeAttribute('src');player.classList.remove('deck-expanded');
   if(document.fullscreenElement===player)document.exitFullscreen().catch(()=>{});
  }else if(!root.hidden&&!active){active=true;show(index);}
 }
 previous.onclick=()=>show(index-1);next.onclick=()=>show(index+1);
 reader.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.target.closest('input,select,textarea,summary'))return;
  const target={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:deck.slides.length-1}[event.key];
  if(target!==undefined){event.preventDefault();show(target);}
 });
 img.onerror=()=>{img.hidden=true;error.hidden=false;error.textContent='This slide could not be loaded. Use Open source deck above, or select another slide.';};
 const expanded=()=>document.fullscreenElement===player||player.classList.contains('deck-expanded');
 const closeExpanded=()=>{player.classList.remove('deck-expanded');expand.textContent='Full screen';expand.focus();};
 expand.onclick=async()=>{
  if(player.classList.contains('deck-expanded')){closeExpanded();return;}
  try{if(document.fullscreenElement===player)await document.exitFullscreen();else await player.requestFullscreen();}
  catch{player.classList.add('deck-expanded');expand.textContent='Exit full screen';}
 };
 player.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&player.classList.contains('deck-expanded')){event.preventDefault();closeExpanded();}
  if(event.key==='Tab'&&expanded()){
   const focusable=[...player.querySelectorAll('button:not(:disabled)')],first=focusable[0],last=focusable.at(-1);
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
 });
 document.addEventListener('fullscreenchange',()=>{expand.textContent=document.fullscreenElement===player?'Exit full screen':'Full screen';});
 // Wrap the existing handler after pricing-view.js; retain its top-level tab behavior.
 const impactButton=document.getElementById('view-impact'),original=impactButton.onclick;
 impactButton.onclick=event=>{original?.call(impactButton,event);syncSite();};
 window.addEventListener('tracker-data',syncSite);
 syncSite();
})();
