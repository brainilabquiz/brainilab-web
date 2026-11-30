/* GA4: basic consent mode. No Google request before an explicit statistics choice. */
window.BrainiSiteAnalytics=(()=>{
  if(window.BrainiSiteAnalytics)return window.BrainiSiteAnalytics;
  const id='G-97WN37VLHV',key='brainilab_statistics_consent_v1',maxAge=180*86400000;
  const accountKey='sb-wvgcdlxebbybthyuajgb-auth-token';
  // A saved signed-in account waits for fresh privacy metadata before any tag.
  // Read only its user state here; never send session data or account identifiers.
  function savedAccountState(){
    try{const user=JSON.parse(localStorage.getItem(accountKey)||'null')?.user;return user&&!user.is_anonymous?'pending':'included';}
    catch{return 'pending';}
  }
  let accountState=savedAccountState();
  window['ga-disable-'+id]=true;
  let choice=read(),loaded=false,viewed=false,articleRead=false,activeSeconds=0;
  const completed=new Set();
  // Game-owned round objects deduplicate starts without retaining player identifiers.
  const started=new WeakSet();
  const finishedPractice=new WeakSet(),entryKey='brainilab_growth_entry_v1';
  const measuredPracticeGames=new Set(['europeflags','sports']);
  let entry=null;
  function entryContext(){
    const now=Date.now();let old=entry;try{old=JSON.parse(localStorage.getItem(entryKey))||entry;}catch{}
    const channels=['organic_search','paid','social','referral','direct','unknown'];
    if(old&&channels.includes(old.channel)&&typeof old.path==='string'&&old.path.length<180&&/^\/(?:[a-z0-9-]+\/)*$/.test(old.path)&&now>=old.startedAt&&now>=old.lastAt&&now-old.lastAt<1800000){const firstGameStarted=old.firstGameStarted===true||entry?.startedAt===old.startedAt&&entry?.path===old.path&&entry?.firstGameStarted===true;entry={channel:old.channel,path:old.path,startedAt:old.startedAt,lastAt:now,firstGameStarted};}
    else{
      let host='';try{host=new URL(document.referrer).hostname;}catch{}
      const query=new URLSearchParams(location.search);
      const searchHosts=/^(?:(?:www|search)\.)?(?:google\.(?:com|es|co\.uk|fr|de|it|ca|com\.au)|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org|search\.brave\.com)$/;
      const campaignMedium=campaign().campaign_medium;
      const channel=['gclid','dclid','msclkid'].some(k=>query.has(k))?'paid':campaignMedium|| (searchHosts.test(host)?'organic_search':host&&!['brainilabgames.com','www.brainilabgames.com'].includes(host)?'referral':host?'unknown':'direct');
      const landing=/^\/(?:[a-z0-9-]+\/)*$/.test(path())&&path().length<180?path():'/';
      entry={channel,path:landing,startedAt:now,lastAt:now,firstGameStarted:false};
    }
    try{localStorage.setItem(entryKey,JSON.stringify(entry));}catch{}
    return entry;
  }
  function practiceComplete(gameId,round){
    if(!measuredPracticeGames.has(gameId)||!allowed()||!round||typeof round!=='object'||!started.has(round)||finishedPractice.has(round))return;
    finishedPractice.add(round);send('practice_complete',{game_id:gameId});
  }
  const measuredGames=new Set(['brainmix','worldflags','worldcapitals','generalknowledge','science','history','sports','mathrush','numberroute','connections','brainiword','sequence','survival','oddoneout','higherlower','orderup','topicrush']);
  function firstGameStart(gameId,mode){
    const context=entryContext();if(context.firstGameStarted)return;
    context.firstGameStarted=true;entry=context;
    try{localStorage.setItem(entryKey,JSON.stringify(entry));}catch{}
    send('first_game_start',{game_id:gameId,mode,seconds_to_play:Math.min(1800,Math.max(0,Math.floor((Date.now()-context.startedAt)/1000)))});
  }
  function gameStart(gameId,round,mode='anytime'){
    if(measuredPracticeGames.has(gameId)&&mode==='practice'){
      if(!allowed()||!round||typeof round!=='object'||started.has(round))return;
      started.add(round);send('practice_start',{game_id:gameId});return;
    }
    if(!allowed()||!measuredGames.has(gameId)||!round||typeof round!=='object'||started.has(round)||!['daily','anytime'].includes(mode))return;
    started.add(round);send('game_start',{game_id:gameId,mode});firstGameStart(gameId,mode);
  }
  function read(){try{const c=JSON.parse(localStorage.getItem(key));return c&&typeof c.allowed==='boolean'&&c.at<=Date.now()&&Date.now()-c.at<maxAge?c.allowed:null;}catch{return null;}}
  function safe(){return ['brainilabgames.com','www.brainilabgames.com'].includes(location.hostname)&&!/^\/(admin|auth|profile)(\/|$)/.test(location.pathname)&&![...new URLSearchParams(location.search+'&'+location.hash.slice(1)).keys()].some(k=>/^(code|access_token|refresh_token|token_hash|error_description|email|password)$/.test(k));}
  function allowed(){return choice===true&&accountState==='included'&&safe();}
  const path=()=>location.pathname.replace(/index\.html$/,'');
  // Only our public, predefined campaign labels. Never forward arbitrary query values.
  function campaign(){
    const q=new URLSearchParams(location.search);
    const names=['utm_source','utm_medium','utm_campaign','utm_content'];
    if(names.some(name=>q.getAll(name).length>1))return {};
    const source=q.get('utm_source');
    const medium=q.get('utm_medium');
    const name=q.get('utm_campaign');
    const content=q.get('utm_content');
    if(name==='learn_discovery'&&medium==='social'&&['youtube','instagram','tiktok'].includes(source)){
      const data={campaign_source:source,campaign_medium:medium,campaign_name:name};
      if(['bio','flags_video','moon_short','general_quiz','geography_short'].includes(content))data.campaign_content=content;
      return data;
    }
    if(name!=='general_knowledge_trial_20261111'||path()!=='/general-knowledge/general-knowledge-quiz/')return {};
    const video=medium==='social'&&source==='youtube'&&['look_familiar','50_questions','55_questions'].includes(content);
    const directory=medium==='referral'&&['dledex.com','wordleverse.net','daily-doku.com'].includes(source)&&content==='listing';
    if(!video&&!directory)return {};
    return {campaign_source:source,campaign_medium:medium,campaign_name:name,campaign_content:content};
  }
  function tag(){window.dataLayer.push(arguments);}
  function send(name,params={}){if(!allowed()||!loaded)return;const context=entryContext();tag('event',name,{send_to:id,page_location:location.origin+path(),page_title:document.title,page_referrer:referrer(),growth_entry_channel:context.channel,growth_entry_path:context.path,...params});}
  function referrer(){try{return document.referrer?new URL(document.referrer).origin:'';}catch{return '';}}
  let ahrefsFrame=null,ahrefsViewed=false;
  function startAhrefs(){
    if(ahrefsViewed||ahrefsFrame||!allowed()||window.top!==window.self)return;
    const template=document.getElementById('ahrefs-pageview');
    const tag=template?.content?.querySelector('script[data-key]');
    if(!tag)return;
    if(!document.body){document.addEventListener('DOMContentLoaded',startAhrefs,{once:true});return;}
    // The vendor observes links and forms in its document. Give it only a public page view.
    const frame=document.createElement('iframe');
    if(!('srcdoc' in frame))return;
    const head=document.createElement('head'),title=document.createElement('title'),tracker=tag.cloneNode(false);
    title.textContent=location.search||location.hash?'BrainiLab':document.title;
    tracker.setAttribute('data-page-location',location.origin+path());
    const arrival=referrer();
    if(/^https?:\/\//.test(arrival)&&arrival!==location.origin)tracker.setAttribute('data-prop-referrer_origin',arrival);
    head.append(title,tracker);
    frame.hidden=true;
    frame.title='Usage statistics';
    frame.setAttribute('sandbox','allow-scripts');
    frame.referrerPolicy='no-referrer';
    frame.srcdoc='<!doctype html><html>'+head.outerHTML+'<body></body></html>';
    frame.addEventListener('load',()=>{if(ahrefsFrame===frame)ahrefsViewed=true;},{once:true});
    ahrefsFrame=frame;
    document.body.appendChild(frame);
  }
  function activate(){
    if(!allowed())return;
    startAhrefs();
    window['ga-disable-'+id]=false;
    if(!loaded){
      window.dataLayer=window.dataLayer||[];window.gtag=tag;
      tag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
      tag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
      tag('js',new Date());tag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:location.origin+path(),page_referrer:referrer(),cookie_expires:180*86400,...campaign()});
      const script=document.createElement('script');script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+id;script.dataset.brainilabAnalytics='1';document.head.appendChild(script);loaded=true;
    }else tag('consent','update',{analytics_storage:'granted'});
    if(!viewed){send('page_view');if(path()==='/games/number-route/'&&new URLSearchParams(location.search).get('from')==='number-break')send('resource_arrival',{resource_id:'five_number_puzzles'});if(path()==='/daily-quiz/'&&new URLSearchParams(location.search).getAll('friend').length===1&&new URLSearchParams(location.search).get('friend')===new Date().toISOString().slice(0,10))send('friend_challenge_open');viewed=true;if(/^\/learn\/[^/]+\/$/.test(path()))send('article_view',{article_slug:path().split('/')[2]});}
  }
  function revoke(clearContext=true){
    if(ahrefsFrame){ahrefsFrame.remove();ahrefsFrame=null;}
    if(clearContext){entry=null;try{localStorage.removeItem(entryKey);localStorage.removeItem('brainilab_registration_arrival_v1');}catch{}}
    window['ga-disable-'+id]=true;
    if(loaded){window.dataLayer=window.dataLayer.filter(item=>item[0]!=='event');tag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});}
    if(clearContext)for(const cookie of document.cookie.split(';')){const name=cookie.split('=')[0].trim();if(!/^_ga(?:_|$)|^_gid$|^_gat/.test(name))continue;for(const domain of ['',location.hostname,'.brainilabgames.com'])document.cookie=name+'=; Max-Age=0; Path=/; SameSite=Lax'+(domain?'; Domain='+domain:'');}
  }
  function setAccountState(state){
    accountState=['included','excluded'].includes(state)?state:'pending';
    if(accountState==='included')activate();else revoke(accountState==='excluded');
    window.dispatchEvent(new Event('brainilab:analytics-account'));
  }
  function setConsent(allowedChoice){
    choice=allowedChoice===true;
    try{localStorage.setItem(key,JSON.stringify({allowed:choice,at:Date.now()}));}catch{}
    if(choice)activate();
    else{
      revoke();
      // Capture the owner when the choice is made, even before the cloud client is available.
      if(window.BrainiGrowthWithdrawals&&['brainilabgames.com','www.brainilabgames.com'].includes(location.hostname)){
        try{
          const user=JSON.parse(localStorage.getItem(accountKey)||'null')?.user;
          if(user?.id&&!user.is_anonymous)window.BrainiGrowthWithdrawals.pending(user.id,true).then(()=>window.BrainiGrowthConversions?.flush()).catch(()=>{});
        }catch{}
      }
    }
    window.dispatchEvent(new Event('brainilab:statistics-consent'));
  }
  document.addEventListener('click',event=>{
    if(!allowed())return;const a=event.target.closest?.('a[href]');if(!a)return;
    let url;try{url=new URL(a.href);}catch{return;}
    const social={'www.youtube.com':'youtube','youtube.com':'youtube','www.instagram.com':'instagram','instagram.com':'instagram','www.tiktok.com':'tiktok','tiktok.com':'tiktok'}[url.hostname];
    const videoPlace=a.matches('[data-related-video="article"]')?'article':a.matches('[data-related-video="post_game"]')?'post_game':a.closest('[data-latest-video],.home-social-links')?'home':null;
    if(social)send('social_click',{platform:social,placement:videoPlace||'footer'});
    const videoId=url.searchParams.get('v');
    if(social==='youtube'&&url.pathname==='/watch'&&videoPlace&&/^[\w-]{11}$/.test(videoId||''))send('video_click',{video_id:videoId,placement:videoPlace});
    if(url.origin===location.origin&&url.pathname==='/assets/resources/five-number-puzzles.pdf')send('resource_download',{resource_id:'five_number_puzzles'});
    if(url.origin===location.origin&&/^\/learn\/[a-z0-9-]+\/$/.test(path())&&a.closest('[data-article-game],.article-game-link,.article-practice,.sidebar-game,.article-body')&&/^\/(?:games\/(?:math-rush|connections|sequence|odd-one-out|number-route|brainiword)\/|geography\/world-(?:flags|capitals)-quiz\/|(?:science|history|sports)\/[a-z-]+-quiz\/|general-knowledge\/general-knowledge-quiz\/|reasoning\/|daily-quiz\/|games\/)$/.test(url.pathname))send('article_game_click',{article_slug:path().split('/')[2],game_path:url.pathname});
    if(url.origin===location.origin&&a.closest('[data-game-guides]')&&/^\/learn\/[a-z0-9-]+\/$/.test(url.pathname))send('game_guide_click',{article_slug:url.pathname.split('/')[2],game_path:path()});
    if(url.origin===location.origin&&/^\/learn\/[a-z0-9-]+\/$/.test(path())&&/^\/learn\/paths\/[a-z0-9-]+\/$/.test(url.pathname)&&a.closest('.article-body,.article-next'))send('article_course_click',{article_slug:path().split('/')[2],course_path:url.pathname});
    if(url.origin===location.origin&&a.closest('.topic-discovery')&&['/general-knowledge/','/history/','/sports/'].includes(path())){
      if(a.matches('.topic-level'))send('topic_game_click',{topic_path:path(),difficulty:['easy','medium','hard'].includes(url.searchParams.get('difficulty'))?url.searchParams.get('difficulty'):'unknown'});
      if(a.closest('.topic-reading')&&/^\/learn\/[a-z0-9-]+\/$/.test(url.pathname))send('topic_article_click',{topic_path:path(),article_slug:url.pathname.split('/')[2]});
    }
    if(url.origin===location.origin&&a.closest('.post-game')&&['next','guide','read','progress','browse','feedback'].includes(a.dataset.postAction))send('post_game_action',{action:a.dataset.postAction});
    if(url.origin===location.origin&&url.pathname.startsWith('/suggestions'))send('feedback_open',{source:a.closest('.post-game')?'post-game':path().startsWith('/learn/')?'learn':'site'});
  });
  window.addEventListener('brainilab:datachange',event=>{if(!allowed()||event.detail?.type!=='game_result')return;const {gameId,result}=event.detail;if(!result||result.practice||result.tryFirst||result.dailyReplayBlocked||!result.clientResultId||completed.has(result.clientResultId)||!/^[a-z0-9]{1,30}$/.test(gameId||''))return;completed.add(result.clientResultId);send('game_complete',{game_id:gameId,mode:result.dailyNumber!=null?'daily':'anytime'});});
  window.addEventListener('brainilab:friendchallenge',event=>{if(['copy','share'].includes(event.detail?.method))send('friend_challenge_share',{method:event.detail.method});});
  window.addEventListener('brainilab:discovery',event=>{if(['all','games','quizzes','words','numbers'].includes(event.detail?.type)){const params={game_type:event.detail.type};if(['all','words','numbers','knowledge','general','geography','science','history','sports'].includes(event.detail?.topic))params.game_topic=event.detail.topic;send('game_filter',params);}});
  window.addEventListener('brainilab:feedbacksent',event=>{if(['site','post-game'].includes(event.detail?.source))send('feedback_submit',{source:event.detail.source});});
  window.addEventListener('storage',event=>{
    if(event.key===accountKey||event.key===null){accountState=savedAccountState();if(accountState!=='included')revoke(false);window.dispatchEvent(new Event('brainilab:analytics-account'));}
    if(event.key!==key&&event.key!==accountKey&&event.key!==null)return;
    choice=read();if(choice)activate();else revoke();
  });
  // Reading signal = at least 30 seconds visible AND halfway through the article.
  const timer=setInterval(()=>{if(articleRead||!safe()){clearInterval(timer);return;}const article=document.querySelector('.article-body');if(!article){clearInterval(timer);return;}if(allowed()&&!document.hidden)activeSeconds++;if(activeSeconds>=30&&article.getBoundingClientRect().top+article.offsetHeight/2<=innerHeight){articleRead=true;send('article_read',{article_slug:path().split('/')[2]});clearInterval(timer);}},1000);
  if(choice===true)activate();else revoke();
  function accountPrompt(action,placement,gameId){
    if(!['render','dismiss','click','open'].includes(action)||!['game_result','practice_result'].includes(placement)||!['brainmix','brainiword','orderup','topicrush','generalknowledge','connections','survival','oddoneout','higherlower','mathrush','numberroute','sequence','worldflags','europeflags','worldcapitals','science','history','sports'].includes(gameId))return;
    send('account_prompt_'+action,{placement,game_id:gameId});
  }
  function learningAccountPrompt(action,placement){
    if(!['click','open'].includes(action))return;
    const article=/^\/learn\/([a-z0-9-]+)\/$/.exec(path());
    if(placement==='learn_library'&&path()==='/learn/')send('account_prompt_'+action,{placement});
    else if(placement==='academy_result'&&article)send('account_prompt_'+action,{placement,article_slug:article[1]});
  }
  return {setConsent,setAccountState,accountStatus:()=>accountState,consentChoice:()=>choice,gameStart,practiceComplete,accountPrompt,learningAccountPrompt,registrationContext:()=>{if(!allowed())return null;const {channel,path,startedAt,lastAt}=entryContext();return {channel,path,startedAt,lastAt};},registrationRequest:method=>{if(method==='email')send('registration_request',{method});},needsConsent:()=>choice===null,isAllowed:()=>choice===true&&accountState==='included'};
})();
