import { ANALYTICS_ORIGIN, ANALYTICS_PAGES, FUNNEL_EVENTS } from './analytics-policy';

// Isolate ordinary automatic measurement from the site's DOM/history/referrer.
// No tag loads until this frame receives a valid parent page-view message.
// Destroying the frame on withdrawal/private navigation ends its SDK listeners.
export function analyticsFrameScript(measurementId: string): string {
  if (!/^G-[A-Z0-9]{6,20}$/.test(measurementId)) throw new Error('Invalid measurement ID');
  return `(()=>{'use strict';
if(parent===window)return;
const ID=${JSON.stringify(measurementId)},ORIGIN=${JSON.stringify(ANALYTICS_ORIGIN)},PAGES=${JSON.stringify(ANALYTICS_PAGES)},EVENTS=${JSON.stringify(FUNNEL_EVENTS)};
window.dataLayer=[];function gtag(){window.dataLayer.push(arguments)}
const initial={page_location:ORIGIN+'/analytics/frame',page_title:'방문 분석',page_referrer:''};
gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
gtag('set',initial);gtag('js',new Date());
gtag('config',ID,Object.assign({},initial,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false}));
let last=0,started=false;
window.addEventListener('message',function(e){
 if(e.source!==parent||e.origin!==ORIGIN)return;
 const v=e.data;
 if(!v||typeof v!=='object'||!Number.isSafeInteger(v.sequence)||v.sequence<=last||v.sequence>=1e9)return;
 const keys=Object.keys(v).sort().join(',');
 let name,p;
 if(v.type==='BM_PAGE_VIEW'&&keys==='page,sequence,type'&&typeof v.page==='string'&&Object.prototype.hasOwnProperty.call(PAGES,v.page)){name='page_view';p=PAGES[v.page];}
 else if(v.type==='BM_FUNNEL_EVENT'&&keys==='event,sequence,type'&&typeof v.event==='string'&&Object.prototype.hasOwnProperty.call(EVENTS,v.event)){name=v.event;p=EVENTS[v.event];}
 else return;
 last=v.sequence;const payload={page_location:ORIGIN+p.path,page_title:p.title,page_referrer:''};
 gtag('set',payload);gtag('event',name,Object.assign({send_to:ID},payload));
 if(!started){started=true;const s=document.createElement('script');s.async=true;s.referrerPolicy='no-referrer';s.src='https://www.googletagmanager.com/gtag/js?id='+ID;document.head.appendChild(s);}
});
})();`;
}
