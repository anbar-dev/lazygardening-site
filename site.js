'use strict';
(() => {
 const $=id=>document.getElementById(id),cfg=window.LGL_CONFIG||{};
 const params=new URLSearchParams(location.search);
 const safe=v=>/^[a-zA-Z0-9_-]{1,80}$/.test(v||'')?v:null;
 const source=safe(params.get('src'))||'direct_or_unknown';
 const local=location.protocol==='file:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname);
 let publicHost=false;try{const u=new URL(cfg.siteUrl);publicHost=u.origin===location.origin&&location.pathname.startsWith(u.pathname.replace(/\/?$/,'/'));}catch(_){}
 const useGTM=/^GTM-[A-Z0-9]+$/.test(cfg.tagManagerId||'');
 const test=local||params.get('test')==='1'||params.get('debug')==='1'||!cfg.analyticsEnabled||!publicHost||(!useGTM&&!/^G-[A-Z0-9]+$/.test(cfg.measurementId||''));
 const events=[];
 let consent='unset',loaded=false;
 const choiceKey='lgl-analytics-consent-v1';
 const consentBox=$('consent'),settings=$('privacy-settings');
 function storedChoice(){try{const s=JSON.parse(localStorage.getItem(choiceKey)||'null');if(s&&['granted','denied'].includes(s.value)&&Date.now()-s.at<180*86400000&&s.at<=Date.now())return s.value;}catch(_){}return 'unset';}
 const cleanPage=()=>{const u=new URL(location.href);u.search='';u.hash='';for(const key of ['src','utm_source','utm_medium','utm_campaign','utm_content']){const v=safe(params.get(key));if(v)u.searchParams.set(key,v);}return u.href;};
 const cleanReferrer=()=>{try{const u=new URL(document.referrer);return u.origin+u.pathname;}catch(_){return '';}};
 function startAnalytics(){
  if(test||loaded||consent!=='granted')return;
  loaded=true;window.dataLayer=window.dataLayer||[];
  window.gtag=function(){window.dataLayer.push(arguments);};
  window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  const fields={allow_google_signals:false,allow_ad_personalization_signals:false,page_location:cleanPage(),page_referrer:cleanReferrer()};
  if(useGTM){
   window.gtag('set',fields);
   window.gtag('js',new Date());
  }else{
   window.gtag('js',new Date());
   window.gtag('config',cfg.measurementId,{send_page_view:true,...fields});
  }
  const script=document.createElement('script');script.async=true;script.src='https://www.googletagmanager.com/'+(useGTM?'gtm.js?id='+encodeURIComponent(cfg.tagManagerId):'gtag/js?id='+encodeURIComponent(cfg.measurementId));document.head.append(script);
 }
 function event(name,data={}){
  const item={event:name,page_id:document.body.dataset.page,entry_source:source,test,...data};
  if(test){events.push(item);if(events.length>200)events.shift();if($('debug-events'))$('debug-events').textContent=JSON.stringify(events,null,2);}
  if(!test&&consent==='granted'&&loaded)window.gtag('event',name,{...data,page_id:item.page_id,entry_source:source,transport_type:'beacon'});
 }
 function choose(value){
  consent=value;try{localStorage.setItem(choiceKey,JSON.stringify({value,at:Date.now()}));}catch(_){}
  if(consentBox)consentBox.hidden=true;
  if(!test){
   if(cfg.measurementId)window['ga-disable-'+cfg.measurementId]=value!=='granted';
   if(value==='granted'){if(loaded)window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});else startAnalytics();}
   else if(loaded){
    if(useGTM)location.reload();
    else window.gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
   }
  }
  if($('consent-status'))$('consent-status').textContent=value==='granted'?'Optional analytics accepted.':'Optional analytics refused. Future collection is stopped.';
 }
 if(!test){consent=storedChoice();if(settings)settings.hidden=false;if(consent==='granted')startAnalytics();else if(consent==='unset'&&consentBox)consentBox.hidden=false;}
 if($('consent-yes'))$('consent-yes').addEventListener('click',()=>choose('granted'));
 if($('consent-no'))$('consent-no').addEventListener('click',()=>choose('denied'));
 if(settings)settings.addEventListener('click',()=>{if(consentBox){consentBox.hidden=false;$('consent-no').focus();}});
 if(params.get('debug')==='1'){
  const box=document.createElement('details');box.className='debug';const summary=document.createElement('summary');summary.textContent='Local test events — no data sent';const pre=document.createElement('pre');pre.id='debug-events';box.append(summary,pre);document.body.append(box);
 }
 if(test)event('page_view');
 for(const a of document.querySelectorAll('a[href]')){
  const u=new URL(a.href,location.href);
  if(u.origin===location.origin&&u.protocol===location.protocol&&u.pathname.endsWith('.html')){
   for(const key of ['src','utm_source','utm_medium','utm_campaign','utm_content']){const v=safe(params.get(key));if(v)u.searchParams.set(key,v);}
   for(const key of ['test','debug'])if(params.get(key)==='1')u.searchParams.set(key,'1');
   a.href=u.href;
  }
  if(a.dataset.outbound)a.addEventListener('click',()=>event('amazon_click',{solution_id:a.dataset.outbound,link_domain:new URL(a.href).hostname}));
  if(a.dataset.discover)a.addEventListener('click',()=>event('solution_select',{solution_id:a.dataset.discover}));
 }
 document.querySelectorAll('details[data-solution]').forEach(d=>d.addEventListener('toggle',()=>{if(d.open)event('solution_open',{solution_id:d.dataset.solution});}));
 const filters=$('filters');
 if(filters){
  filters.hidden=false;const cards=[...document.querySelectorAll('.tool')];
  const apply=(value,record=true)=>{
   const valid=['all','weed','water','move','comfort'].includes(value)?value:'all';
   filters.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===valid)));
   cards.forEach(c=>c.hidden=valid!=='all'&&c.dataset.category!==valid);
   const count=cards.filter(c=>!c.hidden).length;$('filter-count').textContent=`${count} ${count===1?'solution':'solutions'}`;
   if(record)event('filter_use',{category:valid});
  };
  filters.addEventListener('click',e=>{const b=e.target.closest('button[data-filter]');if(b)apply(b.dataset.filter);});
  const revealHash=()=>{const id=location.hash.slice(1);const target=cards.find(c=>c.id===id);if(target){apply('all',false);target.scrollIntoView({block:'start'});}};
  revealHash();window.addEventListener('hashchange',revealHash);
 }
 const end=document.querySelector('[data-guide-end]');
 if(end&&typeof IntersectionObserver!=='undefined'){
  let recorded=false;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!recorded){recorded=true;event('guide_end',{guide_id:end.dataset.guideEnd});observer.disconnect();}},{threshold:0.2});observer.observe(end);
 }
})();
