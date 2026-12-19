import {JSDOM} from 'jsdom';
import {healthOrigin} from '../lib/site-health.js';
import {boundedText} from '../lib/public-json.js';

// This is the preview contract for the retired product and its surviving entry points.
export async function checkRetirement(origin,{fetcher=fetch}={}) {
 const base=healthOrigin(origin), problems=[];
 const retired=['/learn/','/learn/feed.xml','/learn/paths/','/learn/digital-skills/','/learn/daily-or-anytime/'];
 const live=['/','/games/','/games/brainiword/','/games/cryptic/','/daily-quiz/','/profile/','/sitemap.xml'];
 for (const path of [...retired,...live]) {
  const response=await fetcher(base+path,{redirect:'manual',signal:AbortSignal.timeout(12000)});
  const expected=retired.includes(path)?410:200;
  if(response.status!==expected){problems.push({path,field:'status',state:String(response.status)});continue;}
  if(expected===410)continue;
  const text=await boundedText(response,2*1024*1024);
  let valid;
  if(path==='/sitemap.xml'){
   valid=text.includes('/games/')&&!/<loc>[^<]*\/learn\//.test(text);
  }else{
   const dom=new JSDOM(text,{url:base+path});
   try{
    const doc=dom.window.document;
    valid=!!doc.querySelector('main')&&![...doc.querySelectorAll('a[href],link[href]')].some(link=>{
     const url=new URL(link.href,base);
     return [base,'https://brainilabgames.com'].includes(url.origin)&&/^\/learn(?:\/|$)/.test(url.pathname);
    });
   }finally{dom.window.close();}
  }
  if(!valid)problems.push({path,field:'content',state:'unexpected'});
 }
 return {ok:problems.length===0,checked:retired.length+live.length,articles:0,courses:0,problems};
}
