const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const code=app.slice(app.indexOf('let hdmLoadingFocus='),app.indexOf("$('hdm-load').onclick="));
for(const fails of [false,true])test(`HDM modal blocks through a pending request and releases on ${fails?'failure':'success'}`,async()=>{
 const classes=new Set(),mainAttrs=new Map();let focused=0,release;
 const trigger={disabled:false,isConnected:true,focus(){focused++;}},previouslyDisabled={disabled:true};
 const overlay={open:false,showModal(){this.open=true;},close(){this.open=false;},focus(){}};
 const nodes={'hdm-load':trigger,'hdm-loading-overlay':overlay,error:{textContent:''},charts:{},'enable-control':{},start:{},end:{}};
 const controls=[trigger,previouslyDisabled],source={classList:{add(){},remove(){}}};
 const context={state:{busy:false},snapshot:null,hostedConfigError:null,hostedAPI:{get:()=>new Promise((resolve,reject)=>{release=()=>fails?reject(Error('Query failed')):resolve({site:'US',sales:[],listings:[],revenue:[],warnings:[]});})},
  $:id=>nodes[id],document:{activeElement:trigger,body:{classList:{add:v=>classes.add(v),remove:v=>classes.delete(v)}},querySelector:sel=>sel==='main'?{setAttribute:(k,v)=>mainAttrs.set(k,v),removeAttribute:k=>mainAttrs.delete(k)}:source,querySelectorAll:()=>controls},
  T:{normalize:rows=>rows},render(){},allRows:()=>[],filterStatus(){},window:{dispatchEvent(){}},Event:class{}};
 vm.createContext(context);vm.runInContext(code,context);
 const pending=context.loadHDM(false,{site:'US',dimensions:'site_name'});
 assert.equal(overlay.open,true);assert.equal(trigger.disabled,true);assert.equal(mainAttrs.get('aria-busy'),'true');assert.equal(classes.has('hdm-is-loading'),true);
 let prevented=false;overlay.oncancel({preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(overlay.open,true);
 let keyPrevented=false;overlay.onkeydown({key:'Escape',preventDefault(){keyPrevented=true;},stopPropagation(){}});assert.equal(keyPrevented,true);
 overlay.open=false;overlay.onclose();assert.equal(overlay.open,true);
 release();await pending;
 assert.equal(overlay.open,false);assert.equal(trigger.disabled,false);assert.equal(previouslyDisabled.disabled,true);assert.equal(context.state.busy,false);assert.equal(classes.size,0);assert.equal(mainAttrs.size,0);assert.equal(focused,1);
 if(fails)assert.match(nodes.error.textContent,/Query failed/);
});
