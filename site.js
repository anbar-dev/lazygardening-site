'use strict';
(() => {
 const $=id=>document.getElementById(id),cfg=window.LGL_CONFIG||{};
 const testingMeasurement=cfg.measurementMode==='testing';
 const params=new URLSearchParams(location.search);
 const safe=v=>/^[a-zA-Z0-9_-]{1,80}$/.test(v||'')?v:null;
 const source=safe(params.get('src'))||'direct_or_unknown';
 const local=location.protocol==='file:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname);
 let publicHost=false;try{const u=new URL(cfg.siteUrl);publicHost=u.origin===location.origin&&location.pathname.startsWith(u.pathname.replace(/\/?$/,'/'));}catch(_){}
 // Owner exclusion is local to this browser and applies before either tag starts.
 const ownerKey='lgl-owner-exclusion-v1';
 let owner=false;
 try{
  if(params.get('owner')==='1')localStorage.setItem(ownerKey,'1');
  if(params.get('owner')==='0')localStorage.removeItem(ownerKey);
  owner=localStorage.getItem(ownerKey)==='1';
 }catch(_){}
 if(params.get('owner')==='1')owner=true;
 const useGTM=/^GTM-[A-Z0-9]+$/.test(cfg.tagManagerId||'');
 const test=owner||local||params.get('test')==='1'||params.get('debug')==='1'||!cfg.analyticsEnabled||!publicHost||(!useGTM&&!/^G-[A-Z0-9]+$/.test(cfg.measurementId||''));
 // Site measurement starts before the banner choice; refusal stops browser linking.
 let collector=null;
 try{
  const u=new URL(cfg.collectorUrl||'');
  if(!owner&&publicHost&&!local&&params.get('test')!=='1'&&params.get('debug')!=='1'&&u.protocol==='https:')collector=u.href;
 }catch(_){}
 const browserKey='lgl-browser-v1',visitKey='lgl-visit-v1';
 const uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||'');
 function clearIdentity(){try{localStorage.removeItem(browserKey);localStorage.removeItem(visitKey);}catch(_){} }
 function identity(){
  if(!collector||test||consent==='denied')return {};
  try{
   const now=Date.now();
   let browser=JSON.parse(localStorage.getItem(browserKey)||'null');
   if(!browser||!uuid(browser.id)||!Number.isFinite(browser.at)||now-browser.at>=90*86400000||browser.at>now){browser={id:window.crypto.randomUUID(),at:now};localStorage.setItem(browserKey,JSON.stringify(browser));localStorage.removeItem(visitKey);}
   let visit=JSON.parse(localStorage.getItem(visitKey)||'null');
   if(!visit||!uuid(visit.id)||!Number.isFinite(visit.at)||now-visit.at>=30*60000||visit.at>now)visit={id:window.crypto.randomUUID(),at:now};
   visit.at=now;localStorage.setItem(visitKey,JSON.stringify(visit));
   return {linking_enabled:true,analytics_consent:consent==='granted',browser_id:browser.id,visit_id:visit.id};
  }catch(_){return {};}
 }
 const device=()=>window.matchMedia&&window.matchMedia('(max-width: 700px)').matches?'mobile':'desktop';
 function collect(name,data={}){
  if(!collector)return;
  const payload={event:name,page:document.body.dataset.page,device:device(),entry_source:source,...data,automation:window.navigator?.webdriver===true,...identity()};
  try{fetch(collector,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(payload),credentials:'omit',referrerPolicy:'no-referrer',keepalive:true}).catch(()=>{});}catch(_){}
 }
 // Describe the current page arrival without storing a visitor or session ID.
 const sources=new Set(['reddit','google','bing','duckduckgo','yahoo','facebook','instagram','pinterest','youtube','quora','newsletter']);
 const media=new Set(['organic','social','referral','email','cpc','paid_social','other']);
 function arrival(){
  const info={navigation_type:'unknown',entry_channel:'unknown'};
  const campaignSource=(params.get('utm_source')||'').toLowerCase();
  const medium=(params.get('utm_medium')||'').toLowerCase();
  const campaign=params.get('utm_campaign')||'';
  if(sources.has(campaignSource))info.campaign_source=campaignSource;
  if(media.has(medium))info.campaign_medium=medium;
  if(safe(campaign)&&Array.isArray(cfg.measurementCampaigns)&&cfg.measurementCampaigns.includes(campaign))info.campaign=campaign;
  let ref;try{ref=new URL(document.referrer);}catch(_){}
  if(ref&&['http:','https:'].includes(ref.protocol)){
   if(ref.origin===location.origin){
    info.navigation_type='internal';info.entry_channel='internal';
    try{
     const base=new URL(cfg.siteUrl).pathname.replace(/\/?$/,'/');
     const relative=ref.pathname.startsWith(base)?ref.pathname.slice(base.length):null;
     const id=relative===''?'index':relative?.replace(/\.html$/,'');
     if(id&&Array.isArray(cfg.pageIds)&&cfg.pageIds.includes(id))info.previous_page=id;
    }catch(_){}
   }else{
    info.navigation_type='external';
    const host=ref.hostname.toLowerCase().replace(/^www\./,'');
    if(/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(host)&&host.length<=253)info.referrer_domain=host;
    const known=host==='redd.it'||host==='reddit.com'||host.endsWith('.reddit.com')?'reddit':
     /(^|\.)google\.[a-z.]+$/.test(host)?'google':
     /(^|\.)bing\.com$/.test(host)?'bing':
     /(^|\.)duckduckgo\.com$/.test(host)?'duckduckgo':
     /(^|\.)yahoo\.[a-z.]+$/.test(host)?'yahoo':
     /(^|\.)pinterest\.[a-z.]+$/.test(host)?'pinterest':
     /(^|\.)facebook\.com$/.test(host)?'facebook':
     /(^|\.)instagram\.com$/.test(host)?'instagram':
     /(^|\.)youtube\.com$/.test(host)?'youtube':null;
    info.entry_channel=['google','bing','duckduckgo','yahoo'].includes(known)?'search':
     known?'social':'referral';
    if(known)info.referrer_source=known;
   }
  }
  if(info.navigation_type!=='internal'&&info.campaign_medium){
   const channels={organic:'search',social:'social',referral:'referral',email:'email',cpc:'paid',paid_social:'paid'};
   if(channels[info.campaign_medium])info.entry_channel=channels[info.campaign_medium];
  }
  return info;
 }
 const events=[];
 let consent='unset',loaded=false;
 const choiceKey='lgl-analytics-consent-v2';
 const consentBox=$('consent'),settings=$('privacy-settings');
 function storedChoice(){try{let s=JSON.parse(localStorage.getItem(choiceKey)||'null');if(!s){const old=JSON.parse(localStorage.getItem('lgl-analytics-consent-v1')||'null');if(old?.value==='denied')s=old;}if(s&&['granted','denied'].includes(s.value)&&Date.now()-s.at<180*86400000&&s.at<=Date.now())return s.value;}catch(_){}return 'unset';}
 const cleanPage=()=>{const u=new URL(location.href);u.search='';u.hash='';for(const key of ['src','utm_source','utm_medium','utm_campaign','utm_content']){const v=safe(params.get(key));if(v)u.searchParams.set(key,v);}return u.href;};
 const cleanReferrer=()=>{try{const u=new URL(document.referrer);return u.origin+u.pathname;}catch(_){return '';}};
 function startAnalytics(){
  if(test||loaded||consent==='denied'||(!testingMeasurement&&consent!=='granted'))return;
  loaded=true;window.dataLayer=window.dataLayer||[];
  window.gtag=function(){window.dataLayer.push(arguments);};
  window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  if(consent==='granted')window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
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
  collect(name,data);
  const item={event:name,page_id:document.body.dataset.page,entry_source:source,test,...data};
  if(test){events.push(item);if(events.length>200)events.shift();if($('debug-events'))$('debug-events').textContent=JSON.stringify(events,null,2);}
  if(!test&&loaded&&(testingMeasurement||consent==='granted'))window.gtag('event',name,{...data,page_id:item.page_id,entry_source:source,transport_type:'beacon'});
 }
 function choose(value){
  const previous=consent;consent=value;if(value!=='granted')clearIdentity();try{localStorage.setItem(choiceKey,JSON.stringify({value,at:Date.now()}));}catch(_){}
  if(consentBox)consentBox.hidden=true;
  if(!test){
   if(cfg.measurementId)window['ga-disable-'+cfg.measurementId]=value!=='granted';
   if(value==='granted'){if(loaded)window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});else startAnalytics();}
   else if(loaded){
    if(useGTM)location.reload();
    else window.gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
   }
  }
  if(value==='granted'&&previous!=='granted')collect('visit_start',arrival());
  if($('consent-status'))$('consent-status').textContent=value==='granted'?'Optional analytics accepted.':'Optional analytics refused. Future collection is stopped.';
 }
 window.addEventListener('storage',e=>{
  if(e.key!==choiceKey&&e.key!==null)return;
  const next=storedChoice();if(next===consent)return;
  consent=next;if(next==='denied')clearIdentity();
  if(loaded)location.reload();
  else if(next==='granted'){startAnalytics();collect('visit_start',arrival());}
 });
 if(owner)clearIdentity();
 if(!test){consent=storedChoice();if(consent==='denied')clearIdentity();if(settings)settings.hidden=testingMeasurement;if(consent==='granted'||testingMeasurement)startAnalytics();else if(consent==='unset'&&consentBox)consentBox.hidden=false;}
 if($('consent-yes'))$('consent-yes').addEventListener('click',()=>choose('granted'));
 if($('consent-no'))$('consent-no').addEventListener('click',()=>choose('denied'));
 if(settings)settings.addEventListener('click',()=>{if(consentBox){consentBox.hidden=false;$('consent-no').focus();}});
 if(params.get('debug')==='1'){
  const box=document.createElement('details');box.className='debug';const summary=document.createElement('summary');summary.textContent='Local test events — no data sent';const pre=document.createElement('pre');pre.id='debug-events';box.append(summary,pre);document.body.append(box);
 }
 if(test)event('page_view',arrival());
 else collect('page_view',arrival());
 function placement(el){
  const area=el.closest&&el.closest('[data-solution], .discovery-item, .lead-story, .related, footer, header, main');
  if(!area)return 'unknown';
  if(area.dataset&&safe(area.dataset.solution))return 'solution_'+safe(area.dataset.solution);
  if(area.classList){for(const c of ['discovery-item','lead-story','related'])if(area.classList.contains(c))return c;}
  return ['FOOTER','HEADER','MAIN'].includes(area.tagName)?area.tagName.toLowerCase():'content';
 }
 // Record actionable controls without collecting visible text or arbitrary URLs.
 function recordClick(e){
  const target=e.target&&e.target.closest&&e.target.closest('a[href], button, summary');
  if(!target||target.closest('#consent, #privacy-settings'))return;
  const data={placement:placement(target),interaction_trusted:e.isTrusted===true};
  if(target.matches('a[href]')){
   let u;try{u=new URL(target.href,location.href);}catch(_){return;}
   if(!['https:','http:'].includes(u.protocol))return;
   data.kind=u.origin===location.origin?'internal':'external';
   if(data.kind==='internal'){
    data.destination=safe(u.pathname.split('/').pop()?.replace(/\.html$/,''))||'home';
    if(safe(u.hash.slice(1)))data.anchor=safe(u.hash.slice(1));
   }else{
    data.link_domain=u.hostname;
    if(safe(target.dataset.outbound))data.solution_id=safe(target.dataset.outbound);
   }
  }else{
   data.kind=target.tagName==='SUMMARY'?'summary':'button';
   data.control=safe(target.dataset.filter)||safe(target.id)||'other';
  }
  event('ui_click',data);
 }
 document.addEventListener('click',recordClick);
 document.addEventListener('auxclick',e=>{if(e.button===1)recordClick(e);});
 for(const a of document.querySelectorAll('a[href]')){
  const u=new URL(a.href,location.href);
  if(u.origin===location.origin&&u.protocol===location.protocol&&u.pathname.endsWith('.html')){
   for(const key of ['src','utm_source','utm_medium','utm_campaign','utm_content']){const v=safe(params.get(key));if(v)u.searchParams.set(key,v);}
   for(const key of ['test','debug'])if(params.get(key)==='1')u.searchParams.set(key,'1');
   a.href=u.href;
  }
  if(a.dataset.outbound){
   const report=e=>event('amazon_click',{interaction_trusted:e.isTrusted===true,solution_id:a.dataset.outbound,link_domain:new URL(a.href).hostname,placement:placement(a)});
   a.addEventListener('click',report);a.addEventListener('auxclick',e=>{if(e.button===1)report();});
  }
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
 if(typeof IntersectionObserver!=='undefined'){
  const seen=new WeakSet();
  const views=new IntersectionObserver(entries=>{
   for(const e of entries)if(e.isIntersecting&&e.intersectionRatio>=0.5&&!seen.has(e.target)){
    seen.add(e.target);event('amazon_link_view',{solution_id:e.target.dataset.outbound,placement:placement(e.target)});views.unobserve(e.target);
   }
  },{threshold:0.5});
  document.querySelectorAll('a[data-outbound]').forEach(a=>views.observe(a));
 }
 const end=document.querySelector('[data-guide-end]');
 if(end&&typeof IntersectionObserver!=='undefined'){
  let recorded=false;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!recorded){recorded=true;event('guide_end',{guide_id:end.dataset.guideEnd});observer.disconnect();}},{threshold:0.2});observer.observe(end);
 }
})();
