/* ===== supabase-daily.js ===== */

/*
  BrainiLab Daily Challenge — resilient loader
  --------------------------------------------
  Reliability rules:
  - never leave the Daily box blank
  - use today's cached cloud payload immediately when available
  - cap the Supabase request with a timeout
  - fall back to bundled local quiz content
  - validate that a playable Daily has exactly 10 valid questions
  - cache only question/options payload; no correct-answer data
*/
window.BrainiDaily = (function(){
  let cachedToday=null;
  let lastError=null;
  let inFlight=null;
  let fallbackLoading=null;

  const CACHE_PREFIX="brainilab_daily_payload_v1_";
  const REQUEST_TIMEOUT_MS=4500;

  const scriptBase=(function(){
    const src=document.currentScript?.src;
    return src ? new URL("./",src) : null;
  })();

  function todayKey(){
    return new Date().toISOString().slice(0,10);
  }

  function configured(){
    return !!window.BrainiBackendAuth?.isConfigured?.();
  }

  function client(){
    const sb=window.BrainiBackendAuth?.getClient?.() || null;return window.BrainiReplay?.client(sb)||sb;
  }

  function validQuestions(questions){
    return Array.isArray(questions)
      && questions.length===10
      && questions.every(q=>
        q &&
        typeof q.q==="string" &&
        q.q.trim().length>0 &&
        Array.isArray(q.a) &&
        q.a.length===4 &&
        q.a.every(a=>typeof a==="string" && a.trim().length>0)
      );
  }

  function validDaily(daily){
    return !!daily && validQuestions(daily.questions);
  }

  function mapCloudDaily(data){
    const questions=(data?.questions||[]).map(item=>{
      const options=item.options||[];
      return {
        q:item.prompt,
        a:options.map(o=>o.text),
        optionIds:options.map(o=>o.id),
        questionVersionId:item.question_version_id,
        packPosition:item.position,
        difficulty:item.difficulty||null,
        topic:item.topic||null,
        cloudContent:true
      };
    });

    return {
      source:"supabase",
      dailyChallengeId:data.daily_challenge_id,
      challengeDate:data.challenge_date,
      dailyNumber:data.daily_number,
      generationVersion:data.generation_version,
      totalQuestions:data.total_questions,
      questions
    };
  }

  function cacheKey(date=todayKey()){
    return CACHE_PREFIX+date;
  }

  function readCachedDaily(date=todayKey()){
    try{
      const raw=localStorage.getItem(cacheKey(date));
      if(!raw) return null;

      const parsed=JSON.parse(raw);
      if(
        parsed?.challengeDate===date
        && parsed?.source==="supabase"
        && validDaily(parsed)
      ){
        return parsed;
      }
    }catch(err){}

    return null;
  }

  function writeCachedDaily(daily){
    if(!validDaily(daily) || daily.source!=="supabase") return;

    try{
      localStorage.setItem(cacheKey(daily.challengeDate||todayKey()),JSON.stringify(daily));

      // Keep a compact rolling cache. Archive mode may revisit older Dailies.
      const keys=Object.keys(localStorage)
        .filter(k=>k.startsWith(CACHE_PREFIX))
        .sort()
        .reverse();
      keys.slice(31).forEach(k=>localStorage.removeItem(k));
    }catch(err){}
  }

  function withTimeout(promise,ms=REQUEST_TIMEOUT_MS){
    return Promise.race([
      promise,
      new Promise((_,reject)=>{
        setTimeout(
          ()=>reject(new Error("Daily request timed out")),
          ms
        );
      })
    ]);
  }

  async function ensureFallbackPacks(){
    if(window.BrainiQuizPacks) return window.BrainiQuizPacks;
    if(fallbackLoading) return fallbackLoading;

    fallbackLoading=(async()=>{
      if(window.BrainiPerf?.loadFeature){
        await BrainiPerf.loadFeature("quiz-packs.js");
      }else{
        await new Promise((resolve,reject)=>{
          const s=document.createElement("script");
          s.src=scriptBase
            ? new URL("quiz-packs.js",scriptBase).href
            : "/assets/js/quiz-packs.js";
          s.onload=resolve;
          s.onerror=()=>{s.remove();reject(new Error("Could not load Daily fallback content."));};
          document.head.appendChild(s);
        });
      }
      if(typeof window.BrainiQuizPacks?.get!=="function"){
        throw new Error("Daily fallback content loaded incorrectly.");
      }
      return window.BrainiQuizPacks;
    })().catch(error=>{fallbackLoading=null;throw error;});
    return fallbackLoading;
  }

  function hash(text){
    let h=2166136261;
    for(let i=0;i<String(text).length;i++){
      h^=String(text).charCodeAt(i);
      h=Math.imul(h,16777619);
    }
    return h>>>0;
  }

  function seededShuffle(items,seed){
    const out=items.slice();
    let state=hash(seed)||1;
    for(let i=out.length-1;i>0;i--){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const j=state%(i+1);
      [out[i],out[j]]=[out[j],out[i]];
    }
    return out;
  }

  async function localFallback(date=todayKey()){
    const fallback=await ensureFallbackPacks();

    const pick=(game,difficulty,count,label)=>
      seededShuffle(fallback.get(game,difficulty,"1"),`${date}:${label}`).slice(0,count);

    const pools=[
      ...pick("generalknowledge","easy",2,"gk-easy"),
      ...pick("science","easy",2,"science"),
      ...pick("history","medium",2,"history"),
      ...pick("sports","medium",1,"sports"),
      ...pick("worldcapitals","medium",1,"capitals"),
      ...pick("worldflags","medium",1,"flags"),
      ...pick("generalknowledge","hard",1,"gk-hard")
    ];

    const daily={
      source:"local",
      dailyChallengeId:null,
      challengeDate:date,
      dailyNumber:BrainiData.dailyNumberForDate?.(date)||1,
      generationVersion:0,
      totalQuestions:10,
      questions:seededShuffle(pools,`${date}:daily-order`).slice(0,10)
    };

    if(!validDaily(daily)){
      throw new Error("Local Daily fallback is incomplete.");
    }

    return daily;
  }

  async function fetchCloudToday(){
    if(!configured()) return null;

    const sb=client();
    if(!sb) return null;

    const request=sb.rpc("get_brainilab_daily_challenge");
    const {data,error}=await withTimeout(request);

    if(error) throw error;
    if(!data) throw new Error("No Daily Challenge was returned.");

    const mapped=mapCloudDaily(data);
    if(!validDaily(mapped)){
      throw new Error("Supabase returned an incomplete Daily Challenge.");
    }

    return mapped;
  }

  async function fetchCloudDate(date){
    if(!configured()) return null;

    const sb=client();
    if(!sb) return null;

    const request=sb.rpc("get_brainilab_daily_challenge_archive",{
      p_challenge_date:date
    });
    const {data,error}=await withTimeout(request);

    if(error) throw error;
    if(!data) return null;

    const mapped=mapCloudDaily(data);
    if(!validDaily(mapped)){
      throw new Error("Supabase returned an incomplete archived Daily Challenge.");
    }

    return mapped;
  }

  async function loadDate(date,options={}){
    const base=()=>loadDateBase(date,options);return window.BrainiReplay?BrainiReplay.run("brainmix",base):base();
  }
  async function loadDateBase(date,options={}){
    const archiveDate=BrainiData.pastDailyDate?.(date);
    if(!archiveDate){
      throw new Error("Past Daily date is invalid or is not before today.");
    }

    const force=!!options.force;
    if(!force){
      const cached=readCachedDaily(archiveDate);
      if(cached) return cached;
    }

    lastError=null;
    try{
      const cloud=await fetchCloudDate(archiveDate);
      if(cloud){
        writeCachedDaily(cloud);
        return cloud;
      }
    }catch(err){
      lastError=err;
      console.warn(
        "BrainiLab archived Daily unavailable in cloud; using deterministic local fallback:",
        err.message||err
      );
    }

    return localFallback(archiveDate);
  }

  async function loadToday(options={}){
    const base=()=>loadTodayBase(options);return window.BrainiReplay?BrainiReplay.run("brainmix",base):base();
  }
  async function loadTodayBase(options={}){
    const force=!!options.force;

    if(!force && cachedToday?.source==="supabase" && cachedToday.challengeDate===todayKey() && validDaily(cachedToday)){
      return cachedToday;
    }

    if(!force && inFlight){
      return inFlight;
    }

    inFlight=(async()=>{
      lastError=null;

      try{
        const cloud=await fetchCloudToday();

        if(cloud){
          cachedToday=cloud;
          writeCachedDaily(cloud);
          await BrainiData.api.syncDailyChallengeMeta(cloud);
          return cloud;
        }
      }catch(err){
        lastError=err;
        console.warn(
          "BrainiLab Daily cloud challenge unavailable; using resilient fallback:",
          err.message||err
        );
      }

      const stored=readCachedDaily(todayKey());
      if(stored){cachedToday=stored;return stored;}
      try{
        const fallback=await localFallback(todayKey());
        cachedToday=fallback;
        return fallback;
      }catch(fallbackError){
        console.error("BrainiLab Daily local fallback failed:",fallbackError);

        // Last resort: a cached real Daily is better than a collapsed/empty box.
        const stored=readCachedDaily(todayKey());
        if(stored && validDaily(stored)){
          cachedToday=stored;
          return stored;
        }

        throw fallbackError;
      }
    })();

    try{
      return await inFlight;
    }finally{
      inFlight=null;
    }
  }

  async function retryToday(){
    cachedToday=null;
    return loadToday({force:true});
  }

  function verificationPayload(answerDetails=[]){
    return answerDetails.map(item=>({
      question_version_id:item.questionVersionId,
      selected_option_id:item.selectedOptionId||null,
      response_time_ms:Number.isFinite(Number(item.responseTimeMs))
        ? Math.max(0,Math.round(Number(item.responseTimeMs)))
        : null
    }));
  }

  async function verifyDailyResult(result,daily,answerDetails=[]){
    if(!configured()) return {verified:false,reason:"not_configured"};
    if(!result?.clientResultId || !daily?.dailyChallengeId){
      return {verified:false,reason:"missing_ids"};
    }

    const session=await BrainiBackendAuth.getSession();
    if(!session?.user) return {verified:false,reason:"not_authenticated"};
    if(result.cloudSyncStatus!=="synced"){
      return {verified:false,reason:"result_not_synced"};
    }
    if(!Array.isArray(answerDetails) || answerDetails.length!==10){
      return {verified:false,reason:"incomplete_answers"};
    }

    const sb=client();
    const args={p_client_result_id:result.clientResultId,p_daily_challenge_id:daily.dailyChallengeId,p_answers:verificationPayload(answerDetails)};
    const {data,error}=await (window.BrainiCloudGames?.resultRpc
      ? BrainiCloudGames.resultRpc("verify_brainilab_daily_result",args,session.user.id)
      : sb.rpc("verify_brainilab_daily_result",args));

    if(error) throw error;

    // Step 11: record question-level analytics only after the canonical
    // correctness verification has succeeded. This analytics write is
    // deliberately non-blocking for the player's result.
    try{
      await sb.rpc("record_brainilab_verified_question_answers",{
        p_client_result_id:result.clientResultId,
        p_context_type:"daily",
        p_context_id:daily.dailyChallengeId,
        p_answers:verificationPayload(answerDetails)
      });
    }catch(analyticsError){
      console.warn(
        "BrainiLab question analytics:",
        analyticsError?.message||analyticsError
      );
    }

    await BrainiData.api.markResultDailyVerified(result.clientResultId,data||{});

    window.dispatchEvent(new CustomEvent("brainilab:cloudgame",{
      detail:{
        type:"daily_answers_verified",
        clientResultId:result.clientResultId,
        verification:data
      }
    }));

    return {verified:true,...(data||{})};
  }

  async function syncPendingVerifications(){
    if(!configured()) return {verified:0,failed:0};

    const session=await BrainiBackendAuth.getSession();
    if(!session?.user) return {verified:0,failed:0};

    const pending=await BrainiData.api.getPendingDailyVerifications();
    let verified=0;
    let failed=0;

    for(const result of pending){
      try{
        const daily={
          dailyChallengeId:result.dailyChallengeId,
          dailyNumber:result.dailyNumber
        };
        const response=await verifyDailyResult(
          result,
          daily,
          result.answerDetails
        );
        if(response.verified) verified++;
      }catch(err){
        failed++;
        lastError=err;
        console.warn("BrainiLab pending Daily verification:",err.message||err);
      }
    }

    return {verified,failed};
  }

  function getCached(){
    return cachedToday;
  }

  function getLastError(){
    return lastError;
  }

  return {
    configured,
    loadToday,
    loadDate,
    retryToday,
    verifyDailyResult,
    syncPendingVerifications,
    getCached,
    getLastError,
    validDaily
  };
})();

/* ===== daily-hub.js ===== */

/*
  BrainiLab Daily Hub
  -------------------
  Shared, date-aware Daily state for Home + Daily Quiz.

  If today's Brain Mix has already been completed, the quiz is not mounted
  again. The same box becomes a completed-state hub with links to the
  remaining Daily Games.
*/
window.BrainiDailyHub=(function(){
  async function bounded(work){
    let timer;
    try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Daily connection timed out')),8000);})]);}
    finally{clearTimeout(timer);}
  }
  const GAME_META={
    brainmix:{
      id:"brainmix",
      name:"Brain Mix",
      icon:"brainmix",
      href:"games/brain-mix/index.html"
    },
    brainiword:{
      id:"brainiword",
      name:"BrainiWord",
      icon:"brainiword",
      href:"games/brainiword/index.html"
    },
    orderup:{
      id:"orderup",
      name:"Order Up",
      icon:"orderup",
      href:"games/order-up/index.html"
    },
    topicrush:{
      id:"topicrush",
      name:"Topic Rush",
      icon:"topicrush",
      href:"games/topic-rush/index.html"
    },
    connections:{
      id:"connections",name:"Connections",icon:"connections",href:"games/connections/index.html"
    },
    oddoneout:{
      id:"oddoneout",name:"Odd One Out",icon:"odd-one-out",href:"games/odd-one-out/index.html"
    },
    higherlower:{
      id:"higherlower",name:"Higher or Lower",icon:"higher-lower",href:"games/higher-lower/index.html"
    },
    mathrush:{id:"mathrush",name:"Math Rush",icon:"math-rush",href:"games/math-rush/index.html"},
    numberroute:{id:"numberroute",name:"Number Route",icon:"number-route",href:"games/number-route/index.html"},
    sequence:{id:"sequence",name:"Sequence",icon:"sequence",href:"games/sequence/index.html"}
  };

  function dailyIds(dailyNumber=currentDailyNumber()){
    return BrainiData.dailyGameIdsForNumber?.(dailyNumber)||BrainiData.DAILY_GAME_IDS||["brainmix","orderup","topicrush","brainiword"];
  }

  function currentDailyNumber(){
    return Number(BrainiData.daily()?.number||0);
  }

  function localResult(gameId,dailyNumber=currentDailyNumber()){
    return BrainiData.recentResults(gameId)
      .find(r=>Number(r.dailyNumber)===Number(dailyNumber))||null;
  }

  function cloudResultToLocal(row){
    if(!row) return null;
    const gr=Array.isArray(row.game_results)
      ? row.game_results[0]
      : row.game_results;

    if(!gr) return null;

    const payload=gr.result_payload||{};
    return Object.assign({},payload,{
      id:gr.id,
      answersVerified:gr.answers_verified===true,
      gameId:row.game_id,
      playedAt:row.completed_at,
      dailyNumber:row.daily_number,
      score:gr.score,
      correct:gr.correct_answers,
      total:gr.total_questions,
      accuracy:gr.accuracy,
      percentile:gr.client_percentile,
      timeSec:gr.duration_ms!=null
        ? Math.round(Number(gr.duration_ms)/1000)
        : payload.timeSec
    });
  }

  async function cloudTodayRows(dailyNumber){
    if(
      !window.BrainiCloudGames ||
      !window.BrainiBackendAuth?.isConfigured?.()
    ){
      return [];
    }

    try{
      const session=await bounded(BrainiBackendAuth.getSession());
      if(!session?.user) return [];

      const rows=await bounded(BrainiCloudGames.getMyRecentResults(80));
      const ids=dailyIds(dailyNumber);
      return (rows||[]).filter(row=>
        ids.includes(row.game_id) &&
        Number(row.daily_number)===Number(dailyNumber)
      );
    }catch(err){
      console.warn("BrainiLab Daily Hub cloud status:",err.message||err);
      return [];
    }
  }

  async function resolve(dailyNumber=currentDailyNumber(),options={}){
    const daily=BrainiData.daily();
    const games={};
    const date=BrainiData.dateForDailyNumber(dailyNumber);
    if(window.BrainiDailyRules?.active(date)){
      const client=window.BrainiBackendAuth?.getClient?.();
      if(client||options.publicLineup){
        const {data,error}=client
          ?await bounded(client.rpc('get_brainilab_daily_lineup',{p_challenge_date:date}))
          :{data:await bounded(options.publicLineup(date))};
        if(error||data?.rules_version!=='daily-choice-v1'||JSON.stringify(data.games)!==JSON.stringify(dailyIds(dailyNumber)))throw new Error('Daily rules could not be checked');
        if(client){
          daily.bonusChoice=data.bonus_choice||null;
          BrainiData.setDailyBonusChoice(daily.bonusChoice);
        }
      }
    }

    function build(cloudRows=[]){
      const ids=dailyIds(dailyNumber);
      ids.forEach(gameId=>{
        let result=localResult(gameId,dailyNumber);

        if(cloudRows.length){
          const cloudRow=cloudRows.find(row=>row.game_id===gameId);
          const remote=cloudResultToLocal(cloudRow);
          if(!result||remote?.answersVerified)result=remote||result;
        }

        const completedFromState=
          Number(daily.number)===Number(dailyNumber) &&
          Array.isArray(daily.completedGames) &&
          daily.completedGames.includes(gameId);

        const breakdown=daily.dailyBreakdown?.[gameId]||{
          points:0,
          max:2500,
          label:"Not played yet"
        };

        const modern=window.BrainiDailyRules?.active(BrainiData.dateForDailyNumber(dailyNumber));
        const verified=result?.answersVerified||result?.answerVerificationStatus==='verified'||result?.dailyGameVerificationStatus==='verified'||result?.dailyAnswerVerificationStatus==='verified';
        const completed=(completedFromState&&!result)||!!result&&!result.practice&&(!modern||verified);
        games[gameId]={
          id:gameId,
          completed,
          result,
          points:completed?Number(breakdown.points||BrainiData.dailyPointsForResult?.(gameId,result||{})||0):0,
          max:window.BrainiDailyRules?.max(gameId,BrainiData.dateForDailyNumber(dailyNumber))??Number(breakdown.max||2500),
          label:breakdown.label||""
        };
      });
    }

    // Fast path for normal same-browser navigation: do not delay the UI
    // with another network request when local/cloud-synced state already
    // knows that Brain Mix was completed.
    build();

    if(options.forceCloud || !games[dailyIds(dailyNumber)[0]]?.completed){
      const cloudRows=await cloudTodayRows(dailyNumber);
      if(cloudRows.length){
        Object.keys(games).forEach(k=>delete games[k]);
        build(cloudRows);
      }
    }

    return {
      dailyNumber:Number(dailyNumber),
      model:window.BrainiDailyRules?.model(BrainiData.dateForDailyNumber(dailyNumber)),
      bonusChoice:daily.bonusChoice||null,
      brainScore:window.BrainiDailyRules?.active(BrainiData.dateForDailyNumber(dailyNumber))?Object.values(games).reduce((sum,g)=>sum+(g.completed?g.points:0),0):Number(daily.brainScore||0),
      completedCount:Object.values(games).filter(g=>g.completed).length,
      dailyIds:dailyIds(dailyNumber),
      games
    };
  }

  function path(prefix,href){
    return (prefix||"")+href;
  }

  function miniCardsMarkup(status,prefix="",exclude="brainmix"){
    return (status.dailyIds||dailyIds(status.dailyNumber))
      .filter(id=>id!==exclude)
      .map(id=>{
        const meta=GAME_META[id];
        const game=status.games[id];
        const completed=!!game?.completed;

        const body=`
            <div class="daily-next-icon">${window.BrainiIcons?.game?BrainiIcons.game(meta.icon,"mini","braini-game-mini"):meta.icon}</div>
            <div class="daily-next-copy">
              <strong>${meta.name}</strong>
              <span>${completed?`Completed · ${(game.points||0).toLocaleString()} / 2,500`:"Play today’s challenge →"}</span>
            </div>
            <div class="daily-next-status">${completed?"✓":"→"}</div>`;
        if(completed) return `<div class="daily-next-card is-complete" aria-label="${meta.name} completed today">${body}</div>`;
        return `<a class="daily-next-card" href="${path(prefix,meta.href)}${["connections","oddoneout","higherlower","mathrush","numberroute","sequence"].includes(id)?`?daily=${encodeURIComponent(BrainiData.dateForDailyNumber?.(status.dailyNumber)||BrainiData.todayKey())}`:""}">${body}</a>`;
      }).join("");
  }

  function completedMarkup(status,options={}){
    const prefix=options.prefix||"";
    const result=options.result||status.games.brainmix?.result||null;


    const hasQuizNumbers=
      result &&
      Number.isFinite(Number(result.correct)) &&
      Number.isFinite(Number(result.total));

    const headline=hasQuizNumbers
      ? `${Number(result.correct)} / ${Number(result.total)}`
      : "Daily complete";

    const accuracy=result?.accuracy!=null
      ? ` · ${Math.round(Number(result.accuracy))}% accuracy`
      : "";

    const points=result?.score!=null
      ? `${Number(result.score).toLocaleString()} quiz points${accuracy}`
      : "Your result is saved for today.";

    return `
      <div class="daily-completed-state simple-daily-result">
        <div class="daily-completed-kicker simple-result-kicker-row">
          <span>Daily #${status.dailyNumber}</span>
          <strong>Completed ✓</strong>
        </div>

        <h1>${headline}</h1>
        <p class="daily-completed-lead">${points}</p>

        <div class="simple-result-actions">
          <a class="simple-result-play" href="${path(
            prefix,
            status.completedCount===4
              ? "games/index.html"
              : "daily-quiz/index.html"
          )}">
            ${status.completedCount===4
              ? "Play an anytime quiz"
              : "Continue Daily"
            }
          </a>
          ${result
            ? '<button class="simple-result-share" type="button" data-daily-share-result>Share result</button>'
            : ''
          }
          <a class="simple-result-progress" href="${path(prefix,"profile/index.html?section=progress")}">
            See my progress
          </a>
        </div>
        <div data-daily-result-journey></div>
      </div>`;
  }

  function bindCompleted(container,status,options={}){
    if(!container) return;
    const result=options.result||status.games.brainmix?.result||null;
    const share=container.querySelector("[data-daily-share-result]");

    if(share && result && window.BrainiShare){
      share.addEventListener("click",()=>{
        BrainiShare.open("brainmix",result);
      });
    }
  }

  async function renderBrainMixCompleted(container,options={}){
    const status=options.status||await resolve(options.dailyNumber);
    const result=options.result||status.games.brainmix?.result||null;

    if(result&&window.BrainiPostGame){BrainiPostGame.mount(container,{result,gameId:'brainmix',name:'Brain Mix',status,focus:options.focus!==false});return status;}
    container.innerHTML=completedMarkup(status,{
      prefix:options.prefix||"",
      result
    });

    bindCompleted(container,status,{result});

    if(window.BrainiDailyJourney){
      await BrainiDailyJourney.render(
        container.querySelector("[data-daily-result-journey]"),
        {
          status,
          currentGame:"brainmix"
        }
      );
    }

    return status;
  }

  return {
    GAME_META,
    DAILY_IDS:dailyIds(currentDailyNumber()),
    dailyIds,
    resolve,
    localResult,
    completedMarkup,
    bindCompleted,
    renderBrainMixCompleted,
    miniCardsMarkup
  };
})();

/* ===== daily-countdown.js ===== */

/*
  BrainiLab Daily Countdown — V38
  Next Daily rolls over at 00:00 UTC.
*/
window.BrainiDailyCountdown=(function(){
  const timers=new WeakMap();

  function remaining(){
    const now=new Date();
    const next=new Date(now);
    next.setUTCHours(24,0,0,0);

    const ms=Math.max(0,next-now);
    const total=Math.floor(ms/1000);

    return {
      hours:Math.floor(total/3600),
      minutes:Math.floor((total%3600)/60),
      seconds:total%60
    };
  }

  function pad(value){
    return String(value).padStart(2,"0");
  }

  function text(){
    const r=remaining();
    return `${pad(r.hours)}:${pad(r.minutes)}:${pad(r.seconds)}`;
  }

  function mount(element){
    if(!element) return;

    const previous=timers.get(element);
    if(previous) clearInterval(previous);

    // A duration, so no time zone label. The timer stops once a re-render removes the element.
    let id=null;
    const update=()=>{
      if(id!==null&&!element.isConnected){clearInterval(id);timers.delete(element);return;}
      element.innerHTML=`
        <span>Next Daily in</span>
        <strong>${text()}</strong>
      `;
    };

    update();

    id=setInterval(update,1000);
    timers.set(element,id);
  }

  return {mount,text};
})();

/* ===== daily-games.js ===== */

/*
  BrainiLab Daily Games — Step 7
  --------------------------------
  Backend adapters for active Daily games. Retired Flag Dash / Map Hunt loaders were removed from the client; legacy server verification remains isolated for old synced results.
  All games share the same UTC Daily number as Brain Mix.
*/
window.BrainiDailyGames=(function(){
  const REQUEST_TIMEOUT_MS=4500;
  const WORDS=["OCEAN", "BRAIN", "PLANT", "LIGHT", "WORLD", "MOUSE", "STONE", "RIVER", "CLOUD", "TRAIN", "EARTH", "HOUSE", "MUSIC", "FRUIT", "GREEN", "WATER", "SMILE", "NIGHT", "SPACE", "BEACH", "CHAIR", "SHEEP", "PLANE", "SOUND", "PAPER", "CLOCK", "GRASS", "BREAD", "TIGER", "SUGAR", "APPLE", "BRICK", "CROWN", "DREAM", "FLAME", "GIANT", "HONEY", "JUICE", "KNIFE", "LEMON", "METAL", "NURSE", "OPERA", "PEARL", "QUEEN", "ROBOT", "SHARK", "TABLE", "UNITY", "VOICE", "WHALE", "YOUTH", "ZEBRA", "ANGEL", "BLAST", "CANDY", "DRIVE", "EAGLE", "FROST", "GHOST", "HEART", "IVORY", "JELLY", "KAYAK", "LASER", "MAGIC", "NOVEL", "OLIVE", "PIZZA", "QUEST", "RADIO", "SOLAR", "TRUCK", "URBAN", "VIDEO", "WHEAT", "ALBUM", "BERRY", "CORAL", "DANCE"];
  const TOPIC_RUSH_TOPICS=[{"key":"african-countries","title":"Countries in Africa","prompt":"Name countries in Africa.","target":15,"answers":[{"answer":"Algeria","aliases":[]},{"answer":"Angola","aliases":[]},{"answer":"Benin","aliases":[]},{"answer":"Botswana","aliases":[]},{"answer":"Burkina Faso","aliases":[]},{"answer":"Burundi","aliases":[]},{"answer":"Cabo Verde","aliases":["Cape Verde"]},{"answer":"Cameroon","aliases":[]},{"answer":"Central African Republic","aliases":[]},{"answer":"Chad","aliases":[]},{"answer":"Comoros","aliases":[]},{"answer":"Democratic Republic of the Congo","aliases":["DR Congo","DRC","Congo Kinshasa","Congo-Kinshasa"]},{"answer":"Republic of the Congo","aliases":["Congo Republic","Congo Brazzaville","Congo-Brazzaville"]},{"answer":"Côte d'Ivoire","aliases":["Cote d'Ivoire","Ivory Coast"]},{"answer":"Djibouti","aliases":[]},{"answer":"Egypt","aliases":[]},{"answer":"Equatorial Guinea","aliases":[]},{"answer":"Eritrea","aliases":[]},{"answer":"Eswatini","aliases":["Swaziland"]},{"answer":"Ethiopia","aliases":[]},{"answer":"Gabon","aliases":[]},{"answer":"Gambia","aliases":["The Gambia"]},{"answer":"Ghana","aliases":[]},{"answer":"Guinea","aliases":[]},{"answer":"Guinea-Bissau","aliases":[]},{"answer":"Kenya","aliases":[]},{"answer":"Lesotho","aliases":[]},{"answer":"Liberia","aliases":[]},{"answer":"Libya","aliases":[]},{"answer":"Madagascar","aliases":[]},{"answer":"Malawi","aliases":[]},{"answer":"Mali","aliases":[]},{"answer":"Mauritania","aliases":[]},{"answer":"Mauritius","aliases":[]},{"answer":"Morocco","aliases":[]},{"answer":"Mozambique","aliases":[]},{"answer":"Namibia","aliases":[]},{"answer":"Niger","aliases":[]},{"answer":"Nigeria","aliases":[]},{"answer":"Rwanda","aliases":[]},{"answer":"São Tomé and Príncipe","aliases":["Sao Tome and Principe"]},{"answer":"Senegal","aliases":[]},{"answer":"Seychelles","aliases":[]},{"answer":"Sierra Leone","aliases":[]},{"answer":"Somalia","aliases":[]},{"answer":"South Africa","aliases":[]},{"answer":"South Sudan","aliases":[]},{"answer":"Sudan","aliases":[]},{"answer":"Tanzania","aliases":[]},{"answer":"Togo","aliases":[]},{"answer":"Tunisia","aliases":[]},{"answer":"Uganda","aliases":[]},{"answer":"Zambia","aliases":[]},{"answer":"Zimbabwe","aliases":[]}]},{"key":"countries-americas","title":"Countries in the Americas","prompt":"Name sovereign countries in North, Central or South America and the Caribbean.","target":15,"answers":[{"answer":"Antigua and Barbuda","aliases":[]},{"answer":"Argentina","aliases":[]},{"answer":"Bahamas","aliases":["The Bahamas"]},{"answer":"Barbados","aliases":[]},{"answer":"Belize","aliases":[]},{"answer":"Bolivia","aliases":[]},{"answer":"Brazil","aliases":[]},{"answer":"Canada","aliases":[]},{"answer":"Chile","aliases":[]},{"answer":"Colombia","aliases":[]},{"answer":"Costa Rica","aliases":[]},{"answer":"Cuba","aliases":[]},{"answer":"Dominica","aliases":[]},{"answer":"Dominican Republic","aliases":[]},{"answer":"Ecuador","aliases":[]},{"answer":"El Salvador","aliases":[]},{"answer":"Grenada","aliases":[]},{"answer":"Guatemala","aliases":[]},{"answer":"Guyana","aliases":[]},{"answer":"Haiti","aliases":[]},{"answer":"Honduras","aliases":[]},{"answer":"Jamaica","aliases":[]},{"answer":"Mexico","aliases":[]},{"answer":"Nicaragua","aliases":[]},{"answer":"Panama","aliases":[]},{"answer":"Paraguay","aliases":[]},{"answer":"Peru","aliases":[]},{"answer":"Saint Kitts and Nevis","aliases":[]},{"answer":"Saint Lucia","aliases":[]},{"answer":"Saint Vincent and the Grenadines","aliases":[]},{"answer":"Suriname","aliases":[]},{"answer":"Trinidad and Tobago","aliases":[]},{"answer":"United States","aliases":["USA","US","United States of America"]},{"answer":"Uruguay","aliases":[]},{"answer":"Venezuela","aliases":[]}]},{"key":"eu-members","title":"European Union countries","prompt":"Name current European Union member countries.","target":15,"answers":[{"answer":"Austria","aliases":[]},{"answer":"Belgium","aliases":[]},{"answer":"Bulgaria","aliases":[]},{"answer":"Croatia","aliases":[]},{"answer":"Cyprus","aliases":[]},{"answer":"Czechia","aliases":["Czech Republic"]},{"answer":"Denmark","aliases":[]},{"answer":"Estonia","aliases":[]},{"answer":"Finland","aliases":[]},{"answer":"France","aliases":[]},{"answer":"Germany","aliases":[]},{"answer":"Greece","aliases":[]},{"answer":"Hungary","aliases":[]},{"answer":"Ireland","aliases":[]},{"answer":"Italy","aliases":[]},{"answer":"Latvia","aliases":[]},{"answer":"Lithuania","aliases":[]},{"answer":"Luxembourg","aliases":[]},{"answer":"Malta","aliases":[]},{"answer":"Netherlands","aliases":[]},{"answer":"Poland","aliases":[]},{"answer":"Portugal","aliases":[]},{"answer":"Romania","aliases":[]},{"answer":"Slovakia","aliases":[]},{"answer":"Slovenia","aliases":[]},{"answer":"Spain","aliases":[]},{"answer":"Sweden","aliases":[]}]},{"key":"spanish-official","title":"Countries where Spanish is an official language","prompt":"Name sovereign countries where Spanish is an official language.","target":12,"answers":[{"answer":"Argentina","aliases":[]},{"answer":"Bolivia","aliases":[]},{"answer":"Chile","aliases":[]},{"answer":"Colombia","aliases":[]},{"answer":"Costa Rica","aliases":[]},{"answer":"Cuba","aliases":[]},{"answer":"Dominican Republic","aliases":[]},{"answer":"Ecuador","aliases":[]},{"answer":"El Salvador","aliases":[]},{"answer":"Equatorial Guinea","aliases":[]},{"answer":"Guatemala","aliases":[]},{"answer":"Honduras","aliases":[]},{"answer":"Mexico","aliases":[]},{"answer":"Nicaragua","aliases":[]},{"answer":"Panama","aliases":[]},{"answer":"Paraguay","aliases":[]},{"answer":"Peru","aliases":[]},{"answer":"Spain","aliases":[]},{"answer":"Uruguay","aliases":[]},{"answer":"Venezuela","aliases":[]}]},{"key":"us-states","title":"U.S. states","prompt":"Name U.S. states.","target":15,"answers":[{"answer":"Alabama","aliases":[]},{"answer":"Alaska","aliases":[]},{"answer":"Arizona","aliases":[]},{"answer":"Arkansas","aliases":[]},{"answer":"California","aliases":[]},{"answer":"Colorado","aliases":[]},{"answer":"Connecticut","aliases":[]},{"answer":"Delaware","aliases":[]},{"answer":"Florida","aliases":[]},{"answer":"Georgia","aliases":[]},{"answer":"Hawaii","aliases":[]},{"answer":"Idaho","aliases":[]},{"answer":"Illinois","aliases":[]},{"answer":"Indiana","aliases":[]},{"answer":"Iowa","aliases":[]},{"answer":"Kansas","aliases":[]},{"answer":"Kentucky","aliases":[]},{"answer":"Louisiana","aliases":[]},{"answer":"Maine","aliases":[]},{"answer":"Maryland","aliases":[]},{"answer":"Massachusetts","aliases":[]},{"answer":"Michigan","aliases":[]},{"answer":"Minnesota","aliases":[]},{"answer":"Mississippi","aliases":[]},{"answer":"Missouri","aliases":[]},{"answer":"Montana","aliases":[]},{"answer":"Nebraska","aliases":[]},{"answer":"Nevada","aliases":[]},{"answer":"New Hampshire","aliases":[]},{"answer":"New Jersey","aliases":[]},{"answer":"New Mexico","aliases":[]},{"answer":"New York","aliases":[]},{"answer":"North Carolina","aliases":[]},{"answer":"North Dakota","aliases":[]},{"answer":"Ohio","aliases":[]},{"answer":"Oklahoma","aliases":[]},{"answer":"Oregon","aliases":[]},{"answer":"Pennsylvania","aliases":[]},{"answer":"Rhode Island","aliases":[]},{"answer":"South Carolina","aliases":[]},{"answer":"South Dakota","aliases":[]},{"answer":"Tennessee","aliases":[]},{"answer":"Texas","aliases":[]},{"answer":"Utah","aliases":[]},{"answer":"Vermont","aliases":[]},{"answer":"Virginia","aliases":[]},{"answer":"Washington","aliases":[]},{"answer":"West Virginia","aliases":[]},{"answer":"Wisconsin","aliases":[]},{"answer":"Wyoming","aliases":[]}]},{"key":"us-state-capitals","title":"U.S. state capitals","prompt":"Name capital cities of U.S. states.","target":15,"answers":[{"answer":"Montgomery","aliases":[]},{"answer":"Juneau","aliases":[]},{"answer":"Phoenix","aliases":[]},{"answer":"Little Rock","aliases":[]},{"answer":"Sacramento","aliases":[]},{"answer":"Denver","aliases":[]},{"answer":"Hartford","aliases":[]},{"answer":"Dover","aliases":[]},{"answer":"Tallahassee","aliases":[]},{"answer":"Atlanta","aliases":[]},{"answer":"Honolulu","aliases":[]},{"answer":"Boise","aliases":[]},{"answer":"Springfield","aliases":[]},{"answer":"Indianapolis","aliases":[]},{"answer":"Des Moines","aliases":[]},{"answer":"Topeka","aliases":[]},{"answer":"Frankfort","aliases":[]},{"answer":"Baton Rouge","aliases":[]},{"answer":"Augusta","aliases":[]},{"answer":"Annapolis","aliases":[]},{"answer":"Boston","aliases":[]},{"answer":"Lansing","aliases":[]},{"answer":"Saint Paul","aliases":[]},{"answer":"Jackson","aliases":[]},{"answer":"Jefferson City","aliases":[]},{"answer":"Helena","aliases":[]},{"answer":"Lincoln","aliases":[]},{"answer":"Carson City","aliases":[]},{"answer":"Concord","aliases":[]},{"answer":"Trenton","aliases":[]},{"answer":"Santa Fe","aliases":[]},{"answer":"Albany","aliases":[]},{"answer":"Raleigh","aliases":[]},{"answer":"Bismarck","aliases":[]},{"answer":"Columbus","aliases":[]},{"answer":"Oklahoma City","aliases":[]},{"answer":"Salem","aliases":[]},{"answer":"Harrisburg","aliases":[]},{"answer":"Providence","aliases":[]},{"answer":"Columbia","aliases":[]},{"answer":"Pierre","aliases":[]},{"answer":"Nashville","aliases":[]},{"answer":"Austin","aliases":[]},{"answer":"Salt Lake City","aliases":[]},{"answer":"Montpelier","aliases":[]},{"answer":"Richmond","aliases":[]},{"answer":"Olympia","aliases":[]},{"answer":"Charleston","aliases":[]},{"answer":"Madison","aliases":[]},{"answer":"Cheyenne","aliases":[]}]},{"key":"african-capitals","title":"African capital cities","prompt":"Name national capital cities in Africa.","target":15,"answers":[{"answer":"Algiers","aliases":[]},{"answer":"Luanda","aliases":[]},{"answer":"Porto-Novo","aliases":[]},{"answer":"Gaborone","aliases":[]},{"answer":"Ouagadougou","aliases":[]},{"answer":"Gitega","aliases":[]},{"answer":"Praia","aliases":[]},{"answer":"Yaoundé","aliases":[]},{"answer":"Bangui","aliases":[]},{"answer":"N'Djamena","aliases":[]},{"answer":"Moroni","aliases":[]},{"answer":"Kinshasa","aliases":[]},{"answer":"Brazzaville","aliases":[]},{"answer":"Yamoussoukro","aliases":[]},{"answer":"Djibouti","aliases":[]},{"answer":"Cairo","aliases":[]},{"answer":"Malabo","aliases":[]},{"answer":"Asmara","aliases":[]},{"answer":"Mbabane","aliases":[]},{"answer":"Lobamba","aliases":[]},{"answer":"Addis Ababa","aliases":[]},{"answer":"Libreville","aliases":[]},{"answer":"Banjul","aliases":[]},{"answer":"Accra","aliases":[]},{"answer":"Conakry","aliases":[]},{"answer":"Bissau","aliases":[]},{"answer":"Nairobi","aliases":[]},{"answer":"Maseru","aliases":[]},{"answer":"Monrovia","aliases":[]},{"answer":"Tripoli","aliases":[]},{"answer":"Antananarivo","aliases":[]},{"answer":"Lilongwe","aliases":[]},{"answer":"Bamako","aliases":[]},{"answer":"Nouakchott","aliases":[]},{"answer":"Port Louis","aliases":[]},{"answer":"Rabat","aliases":[]},{"answer":"Maputo","aliases":[]},{"answer":"Windhoek","aliases":[]},{"answer":"Niamey","aliases":[]},{"answer":"Abuja","aliases":[]},{"answer":"Kigali","aliases":[]},{"answer":"São Tomé","aliases":[]},{"answer":"Dakar","aliases":[]},{"answer":"Victoria","aliases":[]},{"answer":"Freetown","aliases":[]},{"answer":"Mogadishu","aliases":[]},{"answer":"Pretoria","aliases":[]},{"answer":"Cape Town","aliases":[]},{"answer":"Bloemfontein","aliases":[]},{"answer":"Juba","aliases":[]},{"answer":"Khartoum","aliases":[]},{"answer":"Dodoma","aliases":[]},{"answer":"Lomé","aliases":[]},{"answer":"Tunis","aliases":[]},{"answer":"Kampala","aliases":[]},{"answer":"Lusaka","aliases":[]},{"answer":"Harare","aliases":[]}]},{"key":"eu-capitals","title":"European Union capital cities","prompt":"Name capital cities of current European Union member countries.","target":15,"answers":[{"answer":"Vienna","aliases":[]},{"answer":"Brussels","aliases":[]},{"answer":"Sofia","aliases":[]},{"answer":"Zagreb","aliases":[]},{"answer":"Nicosia","aliases":[]},{"answer":"Prague","aliases":[]},{"answer":"Copenhagen","aliases":[]},{"answer":"Tallinn","aliases":[]},{"answer":"Helsinki","aliases":[]},{"answer":"Paris","aliases":[]},{"answer":"Berlin","aliases":[]},{"answer":"Athens","aliases":[]},{"answer":"Budapest","aliases":[]},{"answer":"Dublin","aliases":[]},{"answer":"Rome","aliases":[]},{"answer":"Riga","aliases":[]},{"answer":"Vilnius","aliases":[]},{"answer":"Luxembourg","aliases":[]},{"answer":"Valletta","aliases":[]},{"answer":"Amsterdam","aliases":[]},{"answer":"Warsaw","aliases":[]},{"answer":"Lisbon","aliases":[]},{"answer":"Bucharest","aliases":[]},{"answer":"Bratislava","aliases":[]},{"answer":"Ljubljana","aliases":[]},{"answer":"Madrid","aliases":[]},{"answer":"Stockholm","aliases":[]}]},{"key":"chemical-elements","title":"Chemical elements","prompt":"Name chemical elements from the periodic table.","target":15,"answers":[{"answer":"Hydrogen","aliases":[]},{"answer":"Helium","aliases":[]},{"answer":"Lithium","aliases":[]},{"answer":"Beryllium","aliases":[]},{"answer":"Boron","aliases":[]},{"answer":"Carbon","aliases":[]},{"answer":"Nitrogen","aliases":[]},{"answer":"Oxygen","aliases":[]},{"answer":"Fluorine","aliases":[]},{"answer":"Neon","aliases":[]},{"answer":"Sodium","aliases":[]},{"answer":"Magnesium","aliases":[]},{"answer":"Aluminium","aliases":["Aluminum"]},{"answer":"Silicon","aliases":[]},{"answer":"Phosphorus","aliases":[]},{"answer":"Sulfur","aliases":["Sulphur"]},{"answer":"Chlorine","aliases":[]},{"answer":"Argon","aliases":[]},{"answer":"Potassium","aliases":[]},{"answer":"Calcium","aliases":[]},{"answer":"Scandium","aliases":[]},{"answer":"Titanium","aliases":[]},{"answer":"Vanadium","aliases":[]},{"answer":"Chromium","aliases":[]},{"answer":"Manganese","aliases":[]},{"answer":"Iron","aliases":[]},{"answer":"Cobalt","aliases":[]},{"answer":"Nickel","aliases":[]},{"answer":"Copper","aliases":[]},{"answer":"Zinc","aliases":[]},{"answer":"Gallium","aliases":[]},{"answer":"Germanium","aliases":[]},{"answer":"Arsenic","aliases":[]},{"answer":"Selenium","aliases":[]},{"answer":"Bromine","aliases":[]},{"answer":"Krypton","aliases":[]},{"answer":"Rubidium","aliases":[]},{"answer":"Strontium","aliases":[]},{"answer":"Yttrium","aliases":[]},{"answer":"Zirconium","aliases":[]},{"answer":"Niobium","aliases":[]},{"answer":"Molybdenum","aliases":[]},{"answer":"Technetium","aliases":[]},{"answer":"Ruthenium","aliases":[]},{"answer":"Rhodium","aliases":[]},{"answer":"Palladium","aliases":[]},{"answer":"Silver","aliases":[]},{"answer":"Cadmium","aliases":[]},{"answer":"Indium","aliases":[]},{"answer":"Tin","aliases":[]},{"answer":"Antimony","aliases":[]},{"answer":"Tellurium","aliases":[]},{"answer":"Iodine","aliases":[]},{"answer":"Xenon","aliases":[]},{"answer":"Caesium","aliases":["Cesium"]},{"answer":"Barium","aliases":[]},{"answer":"Lanthanum","aliases":[]},{"answer":"Cerium","aliases":[]},{"answer":"Praseodymium","aliases":[]},{"answer":"Neodymium","aliases":[]},{"answer":"Promethium","aliases":[]},{"answer":"Samarium","aliases":[]},{"answer":"Europium","aliases":[]},{"answer":"Gadolinium","aliases":[]},{"answer":"Terbium","aliases":[]},{"answer":"Dysprosium","aliases":[]},{"answer":"Holmium","aliases":[]},{"answer":"Erbium","aliases":[]},{"answer":"Thulium","aliases":[]},{"answer":"Ytterbium","aliases":[]},{"answer":"Lutetium","aliases":[]},{"answer":"Hafnium","aliases":[]},{"answer":"Tantalum","aliases":[]},{"answer":"Tungsten","aliases":[]},{"answer":"Rhenium","aliases":[]},{"answer":"Osmium","aliases":[]},{"answer":"Iridium","aliases":[]},{"answer":"Platinum","aliases":[]},{"answer":"Gold","aliases":[]},{"answer":"Mercury","aliases":[]},{"answer":"Thallium","aliases":[]},{"answer":"Lead","aliases":[]},{"answer":"Bismuth","aliases":[]},{"answer":"Polonium","aliases":[]},{"answer":"Astatine","aliases":[]},{"answer":"Radon","aliases":[]},{"answer":"Francium","aliases":[]},{"answer":"Radium","aliases":[]},{"answer":"Actinium","aliases":[]},{"answer":"Thorium","aliases":[]},{"answer":"Protactinium","aliases":[]},{"answer":"Uranium","aliases":[]},{"answer":"Neptunium","aliases":[]},{"answer":"Plutonium","aliases":[]},{"answer":"Americium","aliases":[]},{"answer":"Curium","aliases":[]},{"answer":"Berkelium","aliases":[]},{"answer":"Californium","aliases":[]},{"answer":"Einsteinium","aliases":[]},{"answer":"Fermium","aliases":[]},{"answer":"Mendelevium","aliases":[]},{"answer":"Nobelium","aliases":[]},{"answer":"Lawrencium","aliases":[]},{"answer":"Rutherfordium","aliases":[]},{"answer":"Dubnium","aliases":[]},{"answer":"Seaborgium","aliases":[]},{"answer":"Bohrium","aliases":[]},{"answer":"Hassium","aliases":[]},{"answer":"Meitnerium","aliases":[]},{"answer":"Darmstadtium","aliases":[]},{"answer":"Roentgenium","aliases":[]},{"answer":"Copernicium","aliases":[]},{"answer":"Nihonium","aliases":[]},{"answer":"Flerovium","aliases":[]},{"answer":"Moscovium","aliases":[]},{"answer":"Livermorium","aliases":[]},{"answer":"Tennessine","aliases":[]},{"answer":"Oganesson","aliases":[]}]},{"key":"greek-alphabet","title":"Greek alphabet letters","prompt":"Name letters of the Greek alphabet.","target":12,"answers":[{"answer":"Alpha","aliases":[]},{"answer":"Beta","aliases":[]},{"answer":"Gamma","aliases":[]},{"answer":"Delta","aliases":[]},{"answer":"Epsilon","aliases":[]},{"answer":"Zeta","aliases":[]},{"answer":"Eta","aliases":[]},{"answer":"Theta","aliases":[]},{"answer":"Iota","aliases":[]},{"answer":"Kappa","aliases":[]},{"answer":"Lambda","aliases":[]},{"answer":"Mu","aliases":[]},{"answer":"Nu","aliases":[]},{"answer":"Xi","aliases":[]},{"answer":"Omicron","aliases":[]},{"answer":"Pi","aliases":[]},{"answer":"Rho","aliases":[]},{"answer":"Sigma","aliases":[]},{"answer":"Tau","aliases":[]},{"answer":"Upsilon","aliases":[]},{"answer":"Phi","aliases":[]},{"answer":"Chi","aliases":[]},{"answer":"Psi","aliases":[]},{"answer":"Omega","aliases":[]}]},{"key":"nato-alphabet","title":"NATO phonetic alphabet","prompt":"Name code words from the NATO phonetic alphabet.","target":12,"answers":[{"answer":"Alfa","aliases":["Alpha"]},{"answer":"Bravo","aliases":[]},{"answer":"Charlie","aliases":[]},{"answer":"Delta","aliases":[]},{"answer":"Echo","aliases":[]},{"answer":"Foxtrot","aliases":[]},{"answer":"Golf","aliases":[]},{"answer":"Hotel","aliases":[]},{"answer":"India","aliases":[]},{"answer":"Juliett","aliases":["Juliet"]},{"answer":"Kilo","aliases":[]},{"answer":"Lima","aliases":[]},{"answer":"Mike","aliases":[]},{"answer":"November","aliases":[]},{"answer":"Oscar","aliases":[]},{"answer":"Papa","aliases":[]},{"answer":"Quebec","aliases":[]},{"answer":"Romeo","aliases":[]},{"answer":"Sierra","aliases":[]},{"answer":"Tango","aliases":[]},{"answer":"Uniform","aliases":[]},{"answer":"Victor","aliases":[]},{"answer":"Whiskey","aliases":[]},{"answer":"X-ray","aliases":["Xray","X Ray"]},{"answer":"Yankee","aliases":[]},{"answer":"Zulu","aliases":[]}]},{"key":"premier-league-2026-27","title":"Premier League clubs","prompt":"Name clubs playing in the 2026/27 English Premier League.","target":12,"answers":[{"answer":"AFC Bournemouth","aliases":["Bournemouth"]},{"answer":"Arsenal","aliases":[]},{"answer":"Aston Villa","aliases":[]},{"answer":"Brentford","aliases":[]},{"answer":"Brighton & Hove Albion","aliases":["Brighton","Brighton and Hove Albion"]},{"answer":"Chelsea","aliases":[]},{"answer":"Coventry City","aliases":[]},{"answer":"Crystal Palace","aliases":[]},{"answer":"Everton","aliases":[]},{"answer":"Fulham","aliases":[]},{"answer":"Hull City","aliases":[]},{"answer":"Ipswich Town","aliases":[]},{"answer":"Leeds United","aliases":[]},{"answer":"Liverpool","aliases":[]},{"answer":"Manchester City","aliases":["Man City"]},{"answer":"Manchester United","aliases":["Man United","Man Utd"]},{"answer":"Newcastle United","aliases":["Newcastle"]},{"answer":"Nottingham Forest","aliases":["Nottm Forest","Forest"]},{"answer":"Sunderland","aliases":[]},{"answer":"Tottenham Hotspur","aliases":["Tottenham","Spurs"]}]},{"key":"nba-teams","title":"NBA teams","prompt":"Name current NBA teams.","target":15,"answers":[{"answer":"Atlanta Hawks","aliases":["Hawks"]},{"answer":"Boston Celtics","aliases":["Celtics"]},{"answer":"Brooklyn Nets","aliases":["Nets"]},{"answer":"Charlotte Hornets","aliases":["Hornets"]},{"answer":"Chicago Bulls","aliases":["Bulls"]},{"answer":"Cleveland Cavaliers","aliases":["Cavaliers"]},{"answer":"Dallas Mavericks","aliases":["Mavericks"]},{"answer":"Denver Nuggets","aliases":["Nuggets"]},{"answer":"Detroit Pistons","aliases":["Pistons"]},{"answer":"Golden State Warriors","aliases":["Warriors"]},{"answer":"Houston Rockets","aliases":["Rockets"]},{"answer":"Indiana Pacers","aliases":["Pacers"]},{"answer":"LA Clippers","aliases":["Los Angeles Clippers","Clippers"]},{"answer":"Los Angeles Lakers","aliases":["Lakers"]},{"answer":"Memphis Grizzlies","aliases":["Grizzlies"]},{"answer":"Miami Heat","aliases":["Heat"]},{"answer":"Milwaukee Bucks","aliases":["Bucks"]},{"answer":"Minnesota Timberwolves","aliases":["Timberwolves"]},{"answer":"New Orleans Pelicans","aliases":["Pelicans"]},{"answer":"New York Knicks","aliases":["Knicks"]},{"answer":"Oklahoma City Thunder","aliases":["Thunder"]},{"answer":"Orlando Magic","aliases":["Magic"]},{"answer":"Philadelphia 76ers","aliases":["76ers","Sixers"]},{"answer":"Phoenix Suns","aliases":["Suns"]},{"answer":"Portland Trail Blazers","aliases":["Blazers"]},{"answer":"Sacramento Kings","aliases":["Kings"]},{"answer":"San Antonio Spurs","aliases":["Spurs"]},{"answer":"Toronto Raptors","aliases":["Raptors"]},{"answer":"Utah Jazz","aliases":["Jazz"]},{"answer":"Washington Wizards","aliases":["Wizards"]}]},{"key":"nfl-teams","title":"NFL teams","prompt":"Name current NFL teams.","target":15,"answers":[{"answer":"Arizona Cardinals","aliases":["Cardinals"]},{"answer":"Atlanta Falcons","aliases":["Falcons"]},{"answer":"Baltimore Ravens","aliases":["Ravens"]},{"answer":"Buffalo Bills","aliases":["Bills"]},{"answer":"Carolina Panthers","aliases":["Panthers"]},{"answer":"Chicago Bears","aliases":["Bears"]},{"answer":"Cincinnati Bengals","aliases":["Bengals"]},{"answer":"Cleveland Browns","aliases":["Browns"]},{"answer":"Dallas Cowboys","aliases":["Cowboys"]},{"answer":"Denver Broncos","aliases":["Broncos"]},{"answer":"Detroit Lions","aliases":["Lions"]},{"answer":"Green Bay Packers","aliases":["Packers"]},{"answer":"Houston Texans","aliases":["Texans"]},{"answer":"Indianapolis Colts","aliases":["Colts"]},{"answer":"Jacksonville Jaguars","aliases":["Jaguars"]},{"answer":"Kansas City Chiefs","aliases":["Chiefs","KC Chiefs"]},{"answer":"Las Vegas Raiders","aliases":["Raiders"]},{"answer":"Los Angeles Chargers","aliases":["Chargers"]},{"answer":"Los Angeles Rams","aliases":["Rams"]},{"answer":"Miami Dolphins","aliases":["Dolphins"]},{"answer":"Minnesota Vikings","aliases":["Vikings"]},{"answer":"New England Patriots","aliases":["Patriots"]},{"answer":"New Orleans Saints","aliases":["Saints"]},{"answer":"New York Giants","aliases":["Giants"]},{"answer":"New York Jets","aliases":["Jets"]},{"answer":"Philadelphia Eagles","aliases":["Eagles"]},{"answer":"Pittsburgh Steelers","aliases":["Steelers"]},{"answer":"San Francisco 49ers","aliases":["49ers","49ers","Niners"]},{"answer":"Seattle Seahawks","aliases":["Seahawks"]},{"answer":"Tampa Bay Buccaneers","aliases":["Buccaneers","Bucs"]},{"answer":"Tennessee Titans","aliases":["Titans"]},{"answer":"Washington Commanders","aliases":["Commanders"]}]},{"key":"mlb-teams","title":"MLB teams","prompt":"Name current Major League Baseball teams.","target":15,"answers":[{"answer":"Arizona Diamondbacks","aliases":["Diamondbacks"]},{"answer":"Atlanta Braves","aliases":["Braves"]},{"answer":"Baltimore Orioles","aliases":["Orioles"]},{"answer":"Boston Red Sox","aliases":["Red Sox"]},{"answer":"Chicago Cubs","aliases":["Cubs"]},{"answer":"Chicago White Sox","aliases":["White Sox"]},{"answer":"Cincinnati Reds","aliases":["Reds"]},{"answer":"Cleveland Guardians","aliases":["Guardians"]},{"answer":"Colorado Rockies","aliases":["Rockies"]},{"answer":"Detroit Tigers","aliases":["Tigers"]},{"answer":"Houston Astros","aliases":["Astros"]},{"answer":"Kansas City Royals","aliases":["Royals"]},{"answer":"Los Angeles Angels","aliases":["Angels"]},{"answer":"Los Angeles Dodgers","aliases":["Dodgers"]},{"answer":"Miami Marlins","aliases":["Marlins"]},{"answer":"Milwaukee Brewers","aliases":["Brewers"]},{"answer":"Minnesota Twins","aliases":["Twins"]},{"answer":"New York Mets","aliases":["Mets"]},{"answer":"New York Yankees","aliases":["Yankees"]},{"answer":"Athletics","aliases":["Athletics","A's","As","Oakland Athletics"]},{"answer":"Philadelphia Phillies","aliases":["Phillies"]},{"answer":"Pittsburgh Pirates","aliases":["Pirates"]},{"answer":"San Diego Padres","aliases":["Padres"]},{"answer":"San Francisco Giants","aliases":["Giants"]},{"answer":"Seattle Mariners","aliases":["Mariners"]},{"answer":"St. Louis Cardinals","aliases":["Cardinals","St Louis Cardinals"]},{"answer":"Tampa Bay Rays","aliases":["Rays"]},{"answer":"Texas Rangers","aliases":["Rangers"]},{"answer":"Toronto Blue Jays","aliases":["Jays","Blue Jays"]},{"answer":"Washington Nationals","aliases":["Nationals"]}]},{"key":"common-colors","title":"Common colors","prompt":"Name common color names.","target":15,"answers":[{"answer":"Red","aliases":[]},{"answer":"Orange","aliases":[]},{"answer":"Yellow","aliases":[]},{"answer":"Green","aliases":[]},{"answer":"Blue","aliases":[]},{"answer":"Purple","aliases":["Violet"]},{"answer":"Pink","aliases":[]},{"answer":"Brown","aliases":[]},{"answer":"Black","aliases":[]},{"answer":"White","aliases":[]},{"answer":"Grey","aliases":["Gray"]},{"answer":"Beige","aliases":[]},{"answer":"Turquoise","aliases":[]},{"answer":"Teal","aliases":[]},{"answer":"Cyan","aliases":[]},{"answer":"Magenta","aliases":[]},{"answer":"Maroon","aliases":[]},{"answer":"Navy","aliases":["Navy Blue"]},{"answer":"Olive","aliases":[]},{"answer":"Lime","aliases":["Lime Green"]},{"answer":"Gold","aliases":[]},{"answer":"Silver","aliases":[]},{"answer":"Coral","aliases":[]},{"answer":"Indigo","aliases":[]},{"answer":"Lavender","aliases":[]},{"answer":"Peach","aliases":[]},{"answer":"Cream","aliases":[]},{"answer":"Khaki","aliases":[]}]},{"key":"musical-instruments","title":"Musical instruments","prompt":"Name common musical instruments.","target":15,"answers":[{"answer":"Piano","aliases":[]},{"answer":"Guitar","aliases":[]},{"answer":"Violin","aliases":[]},{"answer":"Viola","aliases":[]},{"answer":"Cello","aliases":[]},{"answer":"Double bass","aliases":["Upright Bass"]},{"answer":"Harp","aliases":[]},{"answer":"Flute","aliases":[]},{"answer":"Piccolo","aliases":[]},{"answer":"Clarinet","aliases":[]},{"answer":"Oboe","aliases":[]},{"answer":"Bassoon","aliases":[]},{"answer":"Saxophone","aliases":["Sax"]},{"answer":"Trumpet","aliases":[]},{"answer":"Trombone","aliases":[]},{"answer":"French horn","aliases":["Horn"]},{"answer":"Tuba","aliases":[]},{"answer":"Drums","aliases":["Drum Kit","Drum Set"]},{"answer":"Xylophone","aliases":[]},{"answer":"Marimba","aliases":[]},{"answer":"Accordion","aliases":[]},{"answer":"Harmonica","aliases":[]},{"answer":"Banjo","aliases":[]},{"answer":"Ukulele","aliases":["Uke"]},{"answer":"Mandolin","aliases":[]},{"answer":"Organ","aliases":[]},{"answer":"Synthesizer","aliases":["Synth"]},{"answer":"Recorder","aliases":[]},{"answer":"Bagpipes","aliases":["Bagpipe"]},{"answer":"Tambourine","aliases":[]},{"answer":"Triangle","aliases":[]},{"answer":"Cymbals","aliases":["Cymbal"]},{"answer":"Bongos","aliases":["Bongo Drums"]},{"answer":"Congas","aliases":["Conga Drums"]},{"answer":"Lute","aliases":[]},{"answer":"Sitar","aliases":[]}]},{"key":"common-fruits","title":"Common fruits","prompt":"Name common fruits.","target":15,"answers":[{"answer":"Apple","aliases":[]},{"answer":"Banana","aliases":[]},{"answer":"Orange","aliases":[]},{"answer":"Pear","aliases":[]},{"answer":"Peach","aliases":[]},{"answer":"Plum","aliases":[]},{"answer":"Cherry","aliases":[]},{"answer":"Strawberry","aliases":[]},{"answer":"Raspberry","aliases":[]},{"answer":"Blueberry","aliases":[]},{"answer":"Blackberry","aliases":[]},{"answer":"Grape","aliases":["Grapes"]},{"answer":"Watermelon","aliases":[]},{"answer":"Melon","aliases":[]},{"answer":"Pineapple","aliases":[]},{"answer":"Mango","aliases":[]},{"answer":"Papaya","aliases":[]},{"answer":"Kiwi","aliases":["Kiwifruit"]},{"answer":"Lemon","aliases":[]},{"answer":"Lime","aliases":[]},{"answer":"Grapefruit","aliases":[]},{"answer":"Apricot","aliases":[]},{"answer":"Fig","aliases":[]},{"answer":"Pomegranate","aliases":[]},{"answer":"Coconut","aliases":[]},{"answer":"Avocado","aliases":[]},{"answer":"Guava","aliases":[]},{"answer":"Passion fruit","aliases":["Passionfruit"]},{"answer":"Dragon fruit","aliases":["Dragonfruit","Pitaya"]},{"answer":"Lychee","aliases":["Litchi"]},{"answer":"Nectarine","aliases":[]},{"answer":"Persimmon","aliases":[]}]},{"key":"european-countries","title":"Countries in Europe","prompt":"Name sovereign countries in Europe.","target":15,"answers":[{"answer":"Albania","aliases":[]},{"answer":"Andorra","aliases":[]},{"answer":"Austria","aliases":[]},{"answer":"Belarus","aliases":[]},{"answer":"Belgium","aliases":[]},{"answer":"Bosnia and Herzegovina","aliases":["Bosnia"]},{"answer":"Bulgaria","aliases":[]},{"answer":"Croatia","aliases":[]},{"answer":"Cyprus","aliases":[]},{"answer":"Czechia","aliases":["Czech Republic"]},{"answer":"Denmark","aliases":[]},{"answer":"Estonia","aliases":[]},{"answer":"Finland","aliases":[]},{"answer":"France","aliases":[]},{"answer":"Germany","aliases":[]},{"answer":"Greece","aliases":[]},{"answer":"Hungary","aliases":[]},{"answer":"Iceland","aliases":[]},{"answer":"Ireland","aliases":[]},{"answer":"Italy","aliases":[]},{"answer":"Latvia","aliases":[]},{"answer":"Liechtenstein","aliases":[]},{"answer":"Lithuania","aliases":[]},{"answer":"Luxembourg","aliases":[]},{"answer":"Malta","aliases":[]},{"answer":"Moldova","aliases":[]},{"answer":"Monaco","aliases":[]},{"answer":"Montenegro","aliases":[]},{"answer":"Netherlands","aliases":["The Netherlands","Holland"]},{"answer":"North Macedonia","aliases":["Macedonia"]},{"answer":"Norway","aliases":[]},{"answer":"Poland","aliases":[]},{"answer":"Portugal","aliases":[]},{"answer":"Romania","aliases":[]},{"answer":"San Marino","aliases":[]},{"answer":"Serbia","aliases":[]},{"answer":"Slovakia","aliases":[]},{"answer":"Slovenia","aliases":[]},{"answer":"Spain","aliases":[]},{"answer":"Sweden","aliases":[]},{"answer":"Switzerland","aliases":[]},{"answer":"Ukraine","aliases":[]},{"answer":"United Kingdom","aliases":["UK","Great Britain"]},{"answer":"Vatican City","aliases":["Vatican"]}]},{"key":"world-currencies","title":"World currencies","prompt":"Name currencies used by countries around the world.","target":15,"answers":[{"answer":"Euro","aliases":["EUR"]},{"answer":"US dollar","aliases":["Dollar","USD","United States Dollar"]},{"answer":"Pound sterling","aliases":["British Pound","GBP","Sterling"]},{"answer":"Japanese yen","aliases":["Yen","JPY"]},{"answer":"Chinese yuan","aliases":["Yuan","Renminbi","CNY"]},{"answer":"Swiss franc","aliases":["Franc","CHF"]},{"answer":"Canadian dollar","aliases":["CAD"]},{"answer":"Australian dollar","aliases":["AUD"]},{"answer":"New Zealand dollar","aliases":["NZD"]},{"answer":"Indian rupee","aliases":["Rupee","INR"]},{"answer":"South Korean won","aliases":["Won","KRW"]},{"answer":"Mexican peso","aliases":["Peso","MXN"]},{"answer":"Brazilian real","aliases":["Real","BRL"]},{"answer":"Argentine peso","aliases":["ARS"]},{"answer":"Chilean peso","aliases":["CLP"]},{"answer":"Colombian peso","aliases":["COP"]},{"answer":"South African rand","aliases":["Rand","ZAR"]},{"answer":"Turkish lira","aliases":["Lira","TRY"]},{"answer":"Swedish krona","aliases":["Krona","SEK"]},{"answer":"Norwegian krone","aliases":["Krone","NOK"]},{"answer":"Danish krone","aliases":["DKK"]},{"answer":"Polish zloty","aliases":["Zloty","PLN"]},{"answer":"Czech koruna","aliases":["Koruna","CZK"]},{"answer":"Hungarian forint","aliases":["Forint","HUF"]},{"answer":"Romanian leu","aliases":["Leu","RON"]},{"answer":"Israeli new shekel","aliases":["Shekel","ILS"]},{"answer":"Saudi riyal","aliases":["Riyal","SAR"]},{"answer":"UAE dirham","aliases":["Dirham","AED"]},{"answer":"Thai baht","aliases":["Baht","THB"]},{"answer":"Indonesian rupiah","aliases":["Rupiah","IDR"]},{"answer":"Malaysian ringgit","aliases":["Ringgit","MYR"]},{"answer":"Singapore dollar","aliases":["SGD"]},{"answer":"Philippine peso","aliases":["PHP"]},{"answer":"Egyptian pound","aliases":["EGP"]}]}];

  const ORDER_UP_ROUNDS=[{"key":"history-milestones","title":"History timeline","prompt":"Put these events in chronological order.","direction":"Earliest → Latest","items":["Magna Carta is sealed","Columbus reaches the Americas","Martin Luther publishes the 95 Theses","US Declaration of Independence","French Revolution begins","On the Origin of Species is published","World War I begins","World War II begins","Apollo 11 Moon landing","Berlin Wall falls"]},{"key":"mountains-height","title":"Highest mountains","prompt":"Order these mountains by height above sea level.","direction":"Highest → Lowest","items":["Mount Everest","K2","Kangchenjunga","Lhotse","Makalu","Cho Oyu","Dhaulagiri I","Manaslu","Nanga Parbat","Annapurna I"]},{"key":"movies-release","title":"Movie timeline","prompt":"Order these films by their original release.","direction":"Oldest → Newest","items":["Snow White and the Seven Dwarfs","Citizen Kane","The Godfather","Jaws","Star Wars","E.T. the Extra-Terrestrial","Jurassic Park","Titanic","The Dark Knight","Parasite"]},{"key":"programming-languages","title":"Programming languages","prompt":"Order these languages by when they first appeared.","direction":"Oldest → Newest","items":["Fortran","Lisp","COBOL","BASIC","C","C++","Python","Java","C#","Swift"]},{"key":"space-milestones","title":"Space milestones","prompt":"Put these space milestones in chronological order.","direction":"Earliest → Latest","items":["Sputnik 1","Yuri Gagarin orbits Earth","Valentina Tereshkova flies to space","Apollo 8 orbits the Moon","Apollo 11 Moon landing","Salyut 1 launches","Voyager 1 launches","Hubble Space Telescope launches","First ISS module launches","James Webb Space Telescope launches"]},{"key":"internet-launches","title":"Internet brands","prompt":"Order these services by launch year.","direction":"Oldest → Newest","items":["Amazon","eBay","Google","Wikipedia","LinkedIn","Facebook","YouTube","Twitter / X","WhatsApp","Instagram"]},{"key":"books-publication","title":"Classic books","prompt":"Order these books by first publication.","direction":"Oldest → Newest","items":["Don Quixote","Robinson Crusoe","Pride and Prejudice","Frankenstein","Moby-Dick","Alice's Adventures in Wonderland","Dracula","Nineteen Eighty-Four","The Fellowship of the Ring","Harry Potter and the Philosopher's Stone"]},{"key":"skyscrapers-completion","title":"Skyscraper timeline","prompt":"Order these skyscrapers by completion.","direction":"Oldest → Newest","items":["Flatiron Building","Woolworth Building","Chrysler Building","Empire State Building","Original World Trade Center","Sears / Willis Tower","Petronas Towers","Taipei 101","Burj Khalifa","Shanghai Tower"]}];

  function configured(){
    return !!window.BrainiBackendAuth?.isConfigured?.();
  }

  function client(){
    const sb=window.BrainiBackendAuth?.getClient?.()||null;return window.BrainiReplay?.client(sb)||sb;
  }

  function utcDate(){
    return new Date().toISOString().slice(0,10);
  }

  function resolveDate(options={}){
    const raw=String(options?.date||"").slice(0,10);
    if(!raw) return utcDate();
    if(raw===utcDate()) return raw;
    const past=BrainiData.pastDailyDate?.(raw);
    if(past) return past;
    throw new Error("Invalid Daily archive date.");
  }

  function numberForDate(date){
    return BrainiData.dailyNumberForDate?.(date) || BrainiData.daily().number;
  }

  function hash(text){
    let h=2166136261;
    for(let i=0;i<text.length;i++){
      h^=text.charCodeAt(i);
      h=Math.imul(h,16777619);
    }
    return h>>>0;
  }

  function shuffled(items,seed){
    const a=items.slice();
    let state=hash(seed)||1;
    for(let i=a.length-1;i>0;i--){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const j=state%(i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }


  async function withTimeout(promise){
    return Promise.race([
      promise,
      new Promise((_,reject)=>setTimeout(()=>reject(new Error("Daily game request timed out")),REQUEST_TIMEOUT_MS))
    ]);
  }


  function scoreOrder(round,orderedItemIds){
    const canonical=new Map(
      (round.canonicalItems||round.items||[]).map(
        (item,index)=>[item.itemId,index+1]
      )
    );

    const submitted=orderedItemIds
      .map(id=>canonical.has(id)?id:null)
      .filter(Boolean);

    if(submitted.length!==10 || new Set(submitted).size!==10){
      throw new Error("Order Up requires all 10 items.");
    }

    let exact=0;
    let pairs=0;

    submitted.forEach((id,index)=>{
      if(canonical.get(id)===index+1) exact++;
    });

    for(let i=0;i<submitted.length;i++){
      for(let j=i+1;j<submitted.length;j++){
        if(canonical.get(submitted[i])<canonical.get(submitted[j])){
          pairs++;
        }
      }
    }

    return {
      exactPositions:exact,
      correctPairs:pairs,
      totalPairs:45,
      score:Math.round(pairs/45*1250),
      accuracy:Math.round(pairs/45*100)
    };
  }

  function fallbackOrderUp(date=utcDate()){
    const selected=shuffled(
      ORDER_UP_ROUNDS,
      date+":orderup-rounds"
    ).slice(0,2);

    return {
      source:"local",
      dailyChallengeId:null,
      dailyNumber:numberForDate(date),
      challengeDate:date,
      totalRounds:2,
      itemsPerRound:10,
      rounds:selected.map((round,roundIndex)=>{
        const canonicalItems=round.items.map((label,index)=>({
          itemId:`local-orderup-${round.key}-${index+1}`,
          label
        }));

        return {
          roundId:`local-${round.key}`,
          position:roundIndex+1,
          title:round.title,
          prompt:round.prompt,
          directionLabel:round.direction,
          canonicalItems,
          items:shuffled(
            canonicalItems,
            `${date}:${round.key}:shuffle`
          )
        };
      })
    };
  }

  async function loadOrderUp(options={}){
    const base=()=>loadOrderUpBase(options);return window.BrainiReplay?BrainiReplay.run("orderup",base):base();
  }
  async function loadOrderUpBase(options={}){
    const date=resolveDate(options);
    const archive=date<utcDate();
    if(configured()){
      try{
        const {data,error}=await withTimeout(
          archive
            ? client().rpc("get_brainilab_daily_order_up_archive",{p_challenge_date:date})
            : client().rpc("get_brainilab_daily_order_up")
        );
        if(error) throw error;

        if(data?.rounds?.length===2){
          return {
            source:"supabase",
            dailyChallengeId:data.daily_challenge_id,
            dailyNumber:data.daily_number,
            challengeDate:data.challenge_date,
            totalRounds:2,
            itemsPerRound:10,
            rounds:data.rounds.map(round=>({
              roundId:round.round_id,
              position:Number(round.position),
              title:round.title,
              prompt:round.prompt,
              directionLabel:round.direction_label,
              items:(round.items||[]).map(item=>({
                itemId:item.item_id,
                label:item.label
              }))
            }))
          };
        }
      }catch(err){
        console.warn(
          "Order Up cloud Daily unavailable:",
          err.message||err
        );
      }
    }

    return fallbackOrderUp(date);
  }

  async function checkOrderUpRound(content,round,orderedItemIds){
    if(content.source==="supabase" && configured()){
      const {data,error}=await client().rpc(
        "check_brainilab_order_up_round",
        {
          p_daily_challenge_id:content.dailyChallengeId,
          p_round_id:round.roundId,
          p_item_ids:orderedItemIds
        }
      );

      if(error) throw error;

      return {
        score:Number(data.score||0),
        exactPositions:Number(data.exact_positions||0),
        correctPairs:Number(data.correct_pairs||0),
        totalPairs:Number(data.total_pairs||45),
        accuracy:Number(data.accuracy||0),
        correctOrder:data.correct_order||[]
      };
    }

    const local=scoreOrder(round,orderedItemIds);
    return {
      ...local,
      correctOrder:(round.canonicalItems||[]).map(item=>({
        item_id:item.itemId,
        label:item.label
      }))
    };
  }

  function fallbackBrainiWord(date=utcDate()){
    const word=shuffled(WORDS,date+":word")[0];
    return {
      source:"local",
      dailyChallengeId:null,
      dailyNumber:numberForDate(date),
      challengeDate:date,
      letters:5,
      attempts:5,
      fallbackAnswer:word
    };
  }


  function normalizeTopicRush(value){
    return String(value||"")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g,"")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g,"");
  }

  function fallbackTopicRush(date=utcDate()){
    const topic=shuffled(TOPIC_RUSH_TOPICS,date+":topicrush")[0];
    return {
      source:"local",
      dailyChallengeId:null,
      dailyNumber:numberForDate(date),
      challengeDate:date,
      topicId:"local-"+topic.key,
      title:topic.title,
      prompt:topic.prompt,
      targetCount:topic.target,
      durationSeconds:60,
      localAnswers:topic.answers
    };
  }

  async function loadTopicRush(options={}){
    const base=()=>loadTopicRushBase(options);return window.BrainiReplay?BrainiReplay.run("topicrush",base):base();
  }
  async function loadTopicRushBase(options={}){
    const date=resolveDate(options);
    const archive=date<utcDate();
    if(configured()){
      try{
        const {data,error}=await withTimeout(
          archive
            ? client().rpc("get_brainilab_daily_topic_rush_archive",{p_challenge_date:date})
            : client().rpc("get_brainilab_daily_topic_rush")
        );
        if(error) throw error;
        if(data?.daily_challenge_id && data?.title){
          return {
            source:"supabase",
            dailyChallengeId:data.daily_challenge_id,
            dailyNumber:data.daily_number,
            challengeDate:data.challenge_date,
            topicId:data.topic_id,
            title:data.title,
            prompt:data.prompt,
            targetCount:Number(data.target_count||15),
            durationSeconds:Number(data.duration_seconds||60)
          };
        }
      }catch(err){
        console.warn("Topic Rush cloud Daily unavailable:",err.message||err);
      }
    }
    return fallbackTopicRush(date);
  }

  async function checkTopicRushAnswer(content,guess){
    if(content.source==="supabase" && configured()){
      const {data,error}=await client().rpc(
        "check_brainilab_topic_rush_answer",
        {
          p_daily_challenge_id:content.dailyChallengeId,
          p_guess:String(guess||"")
        }
      );
      if(error) throw error;
      return {
        valid:!!data.valid,
        reason:data.reason||null,
        answerId:data.answer_id||null,
        canonicalAnswer:data.canonical_answer||null
      };
    }

    const norm=normalizeTopicRush(guess);
    const row=(content.localAnswers||[]).find(item=>{
      if(normalizeTopicRush(item.answer)===norm) return true;
      return (item.aliases||[]).some(a=>normalizeTopicRush(a)===norm);
    });

    return row
      ? {
          valid:true,
          answerId:"local-"+normalizeTopicRush(row.answer),
          canonicalAnswer:row.answer
        }
      : {
          valid:false,
          reason:"not_in_list",
          answerId:null,
          canonicalAnswer:null
        };
  }

  async function loadBrainiWord(options={}){
    const base=()=>loadBrainiWordBase(options);return window.BrainiReplay?BrainiReplay.run("brainiword",base):base();
  }
  async function loadBrainiWordBase(options={}){
    const date=resolveDate(options);
    const archive=date<utcDate();
    if(configured()){
      try{
        const {data,error}=await withTimeout(
          archive
            ? client().rpc("get_brainilab_daily_brainiword_archive",{p_challenge_date:date})
            : client().rpc("get_brainilab_daily_brainiword")
        );
        if(error) throw error;
        if(data?.daily_challenge_id){
          return {
            source:"supabase",
            dailyChallengeId:data.daily_challenge_id,
            dailyNumber:data.daily_number,
            challengeDate:data.challenge_date,
            letters:5,
            attempts:5,
            contentRef:data.content_ref||null
          };
        }
      }catch(err){
        console.warn("BrainiWord cloud Daily unavailable:",err.message||err);
      }
    }
    return fallbackBrainiWord(date);
  }

  function evaluateLocalWord(answer,guess){
    const target=answer.split("");
    const chars=guess.split("");
    const states=Array(5).fill("absent");
    const remaining={};

    for(let i=0;i<5;i++){
      if(chars[i]===target[i]) states[i]="correct";
      else remaining[target[i]]=(remaining[target[i]]||0)+1;
    }
    for(let i=0;i<5;i++){
      if(states[i]==="correct") continue;
      if((remaining[chars[i]]||0)>0){
        states[i]="present";
        remaining[chars[i]]--;
      }
    }
    return states;
  }

  async function checkBrainiWordGuess(content,guess,attempt){
    guess=String(guess||"").toUpperCase();

    if(content.source==="supabase" && configured()){
      const {data,error}=await client().rpc("check_brainilab_brainiword_guess",{
        p_daily_challenge_id:content.dailyChallengeId,
        p_guess:guess,
        p_attempt:attempt
      });
      if(error) throw error;
      return {
        validWord:data?.valid_word===true,
        message:data.message||null,
        states:data.states||[],
        won:!!data.won,
        finished:!!data.finished,
        answer:data.answer||null
      };
    }

    // Never silently count arbitrary five-letter strings in fallback/archive mode.
    if(!configured())throw new Error('Reconnect to check the English word list.');
    const {data:valid,error}=await client().rpc('is_brainilab_english_guess',{p_guess:guess});
    if(error)throw error;
    if(valid!==true)return {validWord:false,message:'Not in the English word list. Your attempt has not been used.',states:[],won:false,finished:false,answer:null};
    const states=evaluateLocalWord(content.fallbackAnswer,guess);
    const won=states.every(s=>s==="correct");
    const finished=won||attempt>=5;
    return {
      validWord:true,
      message:null,
      states,
      won,
      finished,
      answer:finished?content.fallbackAnswer:null
    };
  }

  async function verifyResult(result,gameContent){
    if(!result?.clientResultId || !gameContent?.dailyChallengeId) return {verified:false,reason:"missing_ids"};
    if(!configured()) return {verified:false,reason:"not_configured"};

    const session=await BrainiBackendAuth.getSession();
    if(!session?.user) return {verified:false,reason:"not_authenticated"};
    if(result.cloudSyncStatus!=="synced") return {verified:false,reason:"result_not_synced"};

    let rpc,args;
    if(result.gameId==="orderup"){
      rpc="verify_brainilab_order_up_result";
      args={
        p_client_result_id:result.clientResultId,
        p_daily_challenge_id:gameContent.dailyChallengeId,
        p_rounds:result.orderUpRounds||[]
      };
    }else if(result.gameId==="flagdash"){
      // Legacy verification remains for pre-Order-Up Daily results.
      rpc="verify_brainilab_flagdash_result";
      args={
        p_client_result_id:result.clientResultId,
        p_daily_challenge_id:gameContent.dailyChallengeId,
        p_answers:result.flagAnswers||[]
      };
    }else if(result.gameId==="maphunt"){
      rpc="verify_brainilab_maphunt_result";
      args={
        p_client_result_id:result.clientResultId,
        p_daily_challenge_id:gameContent.dailyChallengeId,
        p_answers:result.mapAnswers||[]
      };
    }else if(result.gameId==="topicrush"){
      rpc="verify_brainilab_topic_rush_result";
      args={
        p_client_result_id:result.clientResultId,
        p_daily_challenge_id:gameContent.dailyChallengeId,
        p_answers:result.topicRushAnswers||[]
      };
    }else if(result.gameId==="brainiword"){
      rpc="verify_brainilab_brainiword_result";
      args={
        p_client_result_id:result.clientResultId,
        p_daily_challenge_id:gameContent.dailyChallengeId,
        p_guesses:result.brainiwordGuesses||[]
      };
    }else{
      return {verified:false,reason:"unsupported_game"};
    }

    const {data,error}=await (window.BrainiCloudGames?.resultRpc
      ? BrainiCloudGames.resultRpc(rpc,args,session.user.id)
      : client().rpc(rpc,args));
    if(error) throw error;

    await BrainiData.api.markDailyGameVerified(result.clientResultId,data||{});
    return {verified:true,...(data||{})};
  }

  async function syncPendingVerifications(){
    if(!configured()) return {verified:0,failed:0};
    const session=await BrainiBackendAuth.getSession();
    if(!session?.user) return {verified:0,failed:0};

    const pending=await BrainiData.api.getPendingDailyGameVerifications();
    let verified=0,failed=0;

    for(const result of pending){
      try{
        const content={
          dailyChallengeId:result.dailyChallengeId
        };
        const response=await verifyResult(result,content);
        if(response.verified) verified++;
      }catch(err){
        failed++;
        console.warn("Pending Daily Game verification:",err.message||err);
      }
    }

    return {verified,failed};
  }

  return {
    loadOrderUp,
    checkOrderUpRound,
    loadTopicRush,
    checkTopicRushAnswer,
    loadBrainiWord,
    checkBrainiWordGuess,
    verifyResult,
    syncPendingVerifications
  };
})();

/* ===== daily-journey.js ===== */

/*
  BrainiLab Daily Journey — V41.8.0
  One reusable visual for today's four Daily Games.
*/
window.BrainiDailyJourney=(function(){
  const SCRIPT_URL=(()=>{
    const current=document.currentScript?.src;
    if(current) return current;

    const found=[...document.scripts]
      .map(s=>s.src)
      .find(src=>src && src.includes("/assets/js/daily-journey.js"));

    return found||location.href;
  })();

  const SITE_ROOT=new URL("../../",SCRIPT_URL);

  function siteUrl(path=""){
    const raw=String(path).replace(/^\/+/, "");
    const url=new URL(raw,SITE_ROOT);

    // Static local browsing has no web server to resolve directory routes
    // to index.html. Chrome otherwise shows a directory listing.
    if(
      url.protocol==="file:" &&
      url.pathname.endsWith("/")
    ){
      url.pathname+="index.html";
    }

    return url.href;
  }

  const META={
    brainmix:{name:"Brain Mix",icon:"brainmix",href:"games/brain-mix/"},
    orderup:{name:"Order Up",icon:"orderup",href:"games/order-up/"},
    topicrush:{name:"Topic Rush",icon:"topicrush",href:"games/topic-rush/"},
    connections:{name:"Connections",icon:"connections",href:"games/connections/",dailyQuery:true},
    oddoneout:{name:"Odd One Out",icon:"odd-one-out",href:"games/odd-one-out/",dailyQuery:true},
    higherlower:{name:"Higher or Lower",icon:"higher-lower",href:"games/higher-lower/",dailyQuery:true},
    mathrush:{name:"Math Rush",icon:"math-rush",href:"games/math-rush/",dailyQuery:true},
    numberroute:{name:"Number Route",icon:"number-route",href:"games/number-route/",dailyQuery:true},
    sequence:{name:"Sequence",icon:"sequence",href:"games/sequence/",dailyQuery:true},
    brainiword:{name:"BrainiWord",icon:"brainiword",href:"games/brainiword/"}
  };
  const ORDER=["brainmix","orderup","topicrush","connections","oddoneout","higherlower","mathrush","numberroute","sequence","brainiword"];

  function orderFor(status){
    return status?.dailyIds||BrainiData.dailyGameIdsForNumber?.(status?.dailyNumber)||["brainmix","orderup","topicrush","brainiword"];
  }

  function practiceDateFor(gameId,currentDate){
    const base=new Date(`${currentDate}T12:00:00Z`),d=new Date(base);
    for(let i=1;i<=90;i++){
      d.setUTCDate(d.getUTCDate()-1);
      const key=d.toISOString().slice(0,10);
      if((BrainiData.dailyGameIdsForDate?.(key)||[]).includes(gameId)) return key;
    }
    base.setUTCDate(base.getUTCDate()-1);
    return base.toISOString().slice(0,10);
  }

  function formatPoints(n){
    return Number(n||0).toLocaleString('en-GB');
  }

  async function markup(options={}){
    const status=options.status||await BrainiDailyHub.resolve(
      options.dailyNumber,
      {forceCloud:!!options.forceCloud}
    );
    const current=options.currentGame||"";
    if(status.model?.version==='daily-choice-v1')return choiceMarkup(status);

    return `
      <section class="daily-journey ${status.completedCount===4?"is-full":""}">
        <div class="daily-journey-head">
          <div>
            <span class="daily-journey-eyebrow">Today's Daily · #${status.dailyNumber}</span>
            <h3>${status.completedCount===4?"Full Daily complete ✓":"Finish today's 4 challenges"}</h3>
          </div>
          <div class="daily-journey-score">
            <strong>${formatPoints(status.brainScore)}</strong>
            <span>/ 10,000</span>
          </div>
        </div>

        <div class="daily-journey-progress">
          <span style="width:${Math.min(100,status.completedCount/4*100)}%"></span>
        </div>

        <div class="daily-journey-grid">
          ${orderFor(status).map(id=>{
            const meta=META[id];
            const game=status.games[id]||{};
            const complete=!!game.completed;
            const dailyDate=BrainiData.dateForDailyNumber?.(status.dailyNumber)||BrainiData.todayKey();
            const playHref=meta.dailyQuery
              ? `${siteUrl(meta.href)}?daily=${encodeURIComponent(dailyDate)}`
              : siteUrl(meta.href);
            const practiceDate=practiceDateFor(id,dailyDate);
            const tryHref=`${siteUrl(meta.href)}?archive=${encodeURIComponent(practiceDate)}&try=1&today=${encodeURIComponent(dailyDate)}`;
            return `
              <article class="daily-journey-card-v2 ${complete?"is-complete":"is-pending"} ${id===current?"is-current":""}">
                <div class="daily-journey-card-main">
                  <span class="daily-journey-icon">${BrainiIcons.game(meta.icon,"mini","braini-game-mini")}</span>
                  <span class="daily-journey-copy">
                    <strong>${meta.name}</strong>
                    <small>${complete
                      ? `${formatPoints(game.points)} / 2,500 points`
                      : "Up to 2,500 Daily points"
                    }</small>
                  </span>
                  <span class="daily-journey-state">${complete?BrainiIcons.product("check-completed","braini-inline-icon"):BrainiIcons.product("continue","braini-inline-icon")}</span>
                </div>
                ${complete
                  ? `<div class="daily-journey-completed-lock">Completed today · result locked ✓</div>`
                  : `<div class="daily-journey-actions">
                      <a class="daily-journey-try" href="${tryHref}">Try first</a>
                      <a class="daily-journey-play" href="${playHref}">Play Daily</a>
                    </div>`
                }
              </article>`;
          }).join("")}
        </div>

        <div class="daily-journey-foot">
          ${status.completedCount===4
            ? `<strong>+250 XP Full Daily bonus earned</strong><span>Come back tomorrow for a new four-game set.</span>`
            : `<strong>${4-status.completedCount} ${4-status.completedCount===1?"challenge":"challenges"} left</strong><span>Complete all four for +250 bonus XP.</span>`
          }
        </div>
      </section>`;
  }

  async function render(container,options={}){
    if(!container) return null;
    const status=options.status||await BrainiDailyHub.resolve(
      options.dailyNumber,
      {forceCloud:!!options.forceCloud}
    );
    container.innerHTML=await markup({...options,status});
    window.BrainiFriendChallenge?.mount(container,status);
    return status;
  }

  function gameHref(id,day){return siteUrl(META[id].href)+(META[id].dailyQuery?'?daily='+day:'');}
  function choiceMarkup(status){
    const model=status.model,day=BrainiData.dateForDailyNumber(status.dailyNumber),primary=status.games[model.primary]||{},bonus=status.bonusChoice;
    const done=primary.completed&&bonus&&status.games[bonus]?.completed;
    function card(id,isPrimary){
      const meta=META[id],game=status.games[id]||{},max=BrainiDailyRules.max(id,day);
      const unavailable=!isPrimary&&(!primary.completed||bonus&&bonus!==id);
      const href=gameHref(id,day);
      const message=game.completed?`${formatPoints(game.points)} / ${formatPoints(max)} points`:unavailable?(bonus?'You chose the other extra':'Finish the main Daily first'):`Up to ${formatPoints(max)} points`;
      return `<article class="daily-choice-card ${isPrimary?'is-primary':''} ${game.completed?'is-complete':''} ${unavailable?'is-unavailable':''}"><span class="daily-choice-art">${BrainiIcons.world?.(id,'braini-game-mini is-world-art')||BrainiIcons.game(meta.icon,'mini','braini-game-mini')}</span><div><span class="daily-choice-role">${isPrimary?"Today’s Daily":bonus===id?'Your extra':'Optional extra'}</span><h3>${meta.name}</h3><p>${message}</p></div>${game.completed?'<strong class="daily-choice-done">Completed ✓</strong>':unavailable?'':`<a class="btn" href="${href}">${isPrimary?'Play today’s Daily':bonus===id?'Continue extra':'Choose '+meta.name}</a>`}</article>`;
    }
    return `<section class="daily-choice" aria-label="Today’s Daily games"><div class="daily-choice-heading"><span>Daily #${status.dailyNumber}</span><span>${formatPoints(status.brainScore)} / ${formatPoints(model.maxScore)} points</span></div>${card(model.primary,true)}<div id="daily-extras" class="daily-choice-extra-heading"><h3>${done?'All done for today':bonus?'Your extra':'Fancy one more?'}</h3><p>${done?'You’ve played your Daily and your extra.':bonus?'Up to 1,000 more points. Your streak is already safe.':'Choose one extra. Up to 1,000 points. Your streak only needs the main Daily.'}</p></div><div class="daily-choice-extras">${model.choices.map(id=>card(id,false)).join('')}</div><p class="daily-choice-note">${done?'A fresh challenge arrives tomorrow.':'Your extra is fixed when you open it. A new choice is available tomorrow.'}</p></section>`;
  }
  return {META,ORDER,markup,render,gameHref,choiceMarkup};
})();

/* ===== daily-overview.js ===== */

/* Daily discovery. Rules and saved results remain in the shared Daily contract. */
window.BrainiDailyOverview=(function(){
  let revision=0,fragmentHandled=false,renderedMarkup=null,renderedOwner=null;
  const initialMarkup=document.querySelector('[data-daily-overview]')?.innerHTML||'';
  function ownerKey(){
    const auth=BrainiData.authState?.()||{};
    return JSON.stringify([auth.status,auth.user?.id||auth.guestUserId||auth.anonymousPlayerId||'browser',BrainiData.todayKey()]);
  }
  function revealExtra(){
    if(location.hash!=='#daily-extras'){fragmentHandled=false;return;}
    const target=document.getElementById('daily-extras');
    if(fragmentHandled||!target)return;
    const preview=target.querySelector('.daily-locked-extras');
    if(preview)preview.open=true;
    fragmentHandled=true;target.tabIndex=-1;
    target.focus({preventScroll:true});target.scrollIntoView?.({block:'start',behavior:'instant'});
  }
  const descriptions={brainmix:'Ten questions. A little bit of everything.',orderup:'Put the clues in order, one list at a time.',topicrush:'One topic. How many answers can you find?',connections:'Look for the link hiding between the clues.',oddoneout:'Four possibilities. Which one does not belong?',higherlower:'Compare two facts. Trust your instincts, then find out.',mathrush:'Quick sums, small numbers, one minute on the clock.',numberroute:'Four numbers. Find a way to reach the target.',sequence:'Spot the pattern and find the missing number.',brainiword:'Five letters. Five tries. One word to discover.'};
  const points=n=>Math.max(0,Number(n)||0).toLocaleString('en-GB');
  // Nov 2026: "Your day so far" shows the day's points as a ring, like the home Daily card.
  // The number stays as text inside it; the ring itself is decorative.
  function scoreRing(score,max){
    const total=Math.max(0,Number(max)||0),value=Math.max(0,Number(score)||0),pct=total?Math.min(100,Math.round(value/total*100)):0;
    const fill=pct?'<circle class="daily-ring-fill" cx="55" cy="55" r="48" pathLength="100" stroke-dasharray="100" stroke-dashoffset="'+(100-pct)+'"/>':'';
    return '<div class="daily-score-ring" data-ring-percent="'+pct+'"><svg viewBox="0 0 110 110" aria-hidden="true" focusable="false"><circle class="daily-ring-track" cx="55" cy="55" r="48"/>'+fill+'</svg><p class="daily-score-value"><strong>'+points(value)+'</strong><span> of '+points(total)+'</span></p></div>';
  }
  function decorateJourney(container,status){
    const choice=status.model?.version==='daily-choice-v1';
    const ids=choice?[status.model.primary,...status.model.choices]:(status.dailyIds||BrainiData.dailyGameIdsForNumber?.(status.dailyNumber)||['brainmix','orderup','topicrush','brainiword']);
    const cards=[...container.querySelectorAll(choice?'.daily-choice-card':'.daily-journey-card-v2')];
    cards.forEach((card,i)=>{
      const id=ids[i],meta=BrainiDailyJourney.META[id];if(!meta)return;
      card.dataset.dailyGame=id;
      const copy=choice?card.querySelector('.daily-choice-role').parentElement:card.querySelector('.daily-journey-copy');
      if(!choice){const old=copy.querySelector('strong'),heading=document.createElement('h3');heading.textContent=old.textContent;old.replaceWith(heading);}
      const description=document.createElement('p');description.className='daily-game-description';description.textContent=descriptions[id]||'A fresh challenge to explore today.';
      copy.querySelector('h3').after(description);
      card.querySelectorAll('a').forEach(a=>a.setAttribute('aria-label',a.textContent.trim()+' · '+meta.name));
    });
    const oldHeading=container.querySelector('.daily-journey-head h3');
    if(oldHeading){const h2=document.createElement('h2');h2.textContent=status.completedCount===4?'All four, nicely done.':'Pick a challenge';oldHeading.replaceWith(h2);}
    const extraHeading=container.querySelector('.daily-choice-extra-heading h3');
    if(extraHeading){const h2=document.createElement('h2');h2.textContent=extraHeading.textContent;extraHeading.replaceWith(h2);}
    if(choice){const heading=document.createElement('h2');heading.className='daily-main-heading';heading.textContent='Your main challenge';container.querySelector('.daily-choice-heading').after(heading);}
    // Keep both choices available until one is picked. Afterwards, the unused
    // option remains inspectable without competing with the selected game.
    if(choice&&!status.games[status.model.primary]?.completed&&!status.bonusChoice&&
       status.model.choices.every(id=>!status.games[id]?.completed)){
      const heading=container.querySelector('.daily-choice-extra-heading');
      const extras=container.querySelector('.daily-choice-extras');
      const preview=document.createElement('details');
      const summary=document.createElement('summary');
      const names=Array.from(extras.querySelectorAll('h3'),title=>title.textContent);
      summary.textContent='Preview '+names.join(' and ');
      preview.className='daily-locked-extras';
      heading.classList.add('has-locked-extras');
      heading.querySelector('h2').textContent='Optional extra';
      heading.querySelector('p').textContent='Finish the main Daily to choose one extra for up to 1,000 points.';
      for(const card of extras.querySelectorAll('.daily-choice-card')){
        card.querySelector('.daily-choice-role').remove();
        card.querySelector('p:not(.daily-game-description)').remove();
      }
      preview.append(summary,extras,container.querySelector('.daily-choice-note'));
      heading.append(preview);
    }else if(choice&&status.model.choices.includes(status.bonusChoice)){
      const extras=container.querySelector('.daily-choice-extras');
      const all=[...extras.querySelectorAll('.daily-choice-card')];
      const selected=all.find(card=>card.dataset.dailyGame===status.bonusChoice);
      const other=all.find(card=>card!==selected);
      if(selected&&other){
        const details=document.createElement('details'),summary=document.createElement('summary');
        details.className='daily-other-extra';summary.textContent='Other option: '+BrainiDailyJourney.META[other.dataset.dailyGame].name;
        details.append(summary,other);extras.replaceChildren(selected,details);extras.classList.add('has-choice');
      }
    }
  }
  function rules(choice){return choice?'<p>The main Daily keeps your streak going and earns up to <strong>2,500 points</strong>.</p><p>Want another round? Choose one extra for up to <strong>1,000 more points</strong>. Opening it locks your choice for today.</p>':'<p>Today has four challenges, worth up to <strong>2,500 points each</strong>. Your Daily Brain Score adds them together, up to 10,000.</p><p>Finish all four for the <strong>250 XP Full Daily bonus</strong>. Your first three verified games of each kind per UTC day earn game XP.</p>';}
  function guide(choice){
    const el=document.querySelector('[data-daily-guide]');if(!el)return;
    if(el.dataset.dailyGuideVersion===String(choice)&&el.querySelector('.daily-faqs'))return;
    el.dataset.dailyGuideVersion=String(choice);
    el.innerHTML='<h2>A quick guide to the Daily</h2><div class="daily-faqs"><details><summary>What counts towards my Daily score?</summary>'+rules(choice)+'<p>XP builds your level. Points decide your ranking.</p></details><details><summary>Can I practise first?</summary><p>Yes. Use Try first when it is offered, or explore the games library. Rounds marked as practice do not change your Daily score, streak, XP or rankings.</p><p><a href="/learn/daily-or-anytime/">Daily and Anytime, explained →</a></p></details><details><summary>When does a new Daily arrive?</summary><p>Every day at 00:00 UTC. Everyone gets the same daily selection. Finished results stay locked for that day.</p></details></div>';
  }
  async function render(){
    const root=document.querySelector('[data-daily-overview]');if(!root)return;
    const request=++revision,owner=ownerKey();
    const retryFocused=root.querySelector('[data-daily-retry]')===document.activeElement;
    if(renderedOwner!==null&&renderedOwner!==owner){root.innerHTML=initialMarkup;renderedMarkup=null;fragmentHandled=false;}
    else if(!renderedMarkup&&root.querySelector('.daily-load-error'))root.innerHTML=initialMarkup;
    renderedOwner=owner;root.setAttribute('aria-busy','true');
    try{
      const status=await BrainiDailyHub.resolve(undefined,{forceCloud:true});if(request!==revision||owner!==ownerKey())return;
      const choice=status.model?.version==='daily-choice-v1',primaryDone=choice&&!!status.games[status.model.primary]?.completed,done=choice?primaryDone:status.completedCount===4;
      const day=BrainiData.dateForDailyNumber?.(status.dailyNumber)||BrainiData.todayKey();
      const date=new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'long',timeZone:'UTC'});
      const progress=choice?(primaryDone?'Daily complete':'Ready when you are'):(Number(status.completedCount)||0)+' of 4 complete';
      const title=done?'That’s today’s Daily done.':'Your daily brain break.';
      const intro=done?'Your score is saved. Fancy another round?':choice?'One fresh challenge for your streak. An optional extra when you fancy more.':'Four fresh puzzles. Pick one, get curious, and see what you discover.';
      const journey=await BrainiDailyJourney.markup({status});if(request!==revision||owner!==ownerKey())return;
      const markup='<header class="daily-discovery-header"><div><p class="daily-date">Daily #'+Number(status.dailyNumber)+' <span>·</span> <time datetime="'+day+'">'+date+'</time></p><h1>'+title+'</h1><p class="daily-intro">'+intro+'</p>'+(done?'<div class="next-daily-countdown" data-next-daily-countdown></div>':'')+'</div><a class="daily-progress-link" href="/profile/?section=progress">My progress →</a></header><div class="daily-dashboard"><div class="daily-play-panel" id="todays-games"><div data-daily-journey-hub>'+journey+'</div></div><aside class="daily-side" aria-label="Your Daily progress"><section class="daily-score-summary"><h2>Your day so far</h2>'+scoreRing(status.brainScore,choice?status.model?.maxScore:10000)+'<p class="daily-score-label">Daily ranking points</p><p class="daily-completion '+(done?'is-complete':'')+'">'+(done?'✓ ':'')+progress+'</p><a href="/rankings/">View rankings →</a></section><div data-braini-continuity>'+(window.BrainiContinuity?.markup?.()||'')+'</div><details class="daily-points-guide"><summary>How points work</summary>'+rules(choice)+'<p>New challenges arrive at 00:00 UTC.</p></details></aside></div>';
      root.querySelector('[data-daily-refresh-error]')?.remove();
      if(renderedMarkup!==markup||!root.querySelector('.daily-dashboard')){
        const previousPreview=root.querySelector('.daily-locked-extras');
        const summaryFocused=previousPreview?.querySelector('summary')===document.activeElement;
        const headingFocused=root.querySelector('#daily-extras')===document.activeElement;
        root.innerHTML=markup;decorateJourney(root,status);
        root.querySelectorAll('[data-next-daily-countdown]').forEach(el=>window.BrainiDailyCountdown?.mount(el));
        const preview=root.querySelector('.daily-locked-extras');
        if(previousPreview&&preview)preview.open=previousPreview.open;
        if(summaryFocused||headingFocused){
          const nextFocus=(summaryFocused&&preview?.querySelector('summary'))||root.querySelector('#daily-extras');
          if(nextFocus){
            if(nextFocus.id==='daily-extras')nextFocus.tabIndex=-1;
            nextFocus.focus({preventScroll:true});
          }
        }
        window.BrainiFriendChallenge?.mount(root.querySelector('[data-daily-journey-hub]'),status);
        renderedMarkup=markup;
      }
      guide(choice);revealExtra();
    }catch(err){
      if(request!==revision||owner!==ownerKey())return;console.error('Daily overview:',err);
      if(renderedMarkup&&root.querySelector('.daily-dashboard')){
        if(!root.querySelector('[data-daily-refresh-error]')){
          const notice=document.createElement('div');notice.className='daily-refresh-error';notice.dataset.dailyRefreshError='';notice.setAttribute('role','status');
          notice.innerHTML='<p>Could not refresh today’s Daily. Showing your last loaded result.</p><button type="button" data-daily-retry>Try again</button>';
          notice.querySelector('button').addEventListener('click',render);root.prepend(notice);
        }
        return;
      }
      renderedMarkup=null;
      root.innerHTML=initialMarkup;
      const errorPanel=document.createElement('section');errorPanel.className='daily-load-error';errorPanel.setAttribute('role','status');
      errorPanel.innerHTML='<h2>Today’s Daily could not load.</h2><p>Check your connection and try again.</p><button type="button" data-daily-retry>Try again</button><a href="/games/">Explore games →</a>';
      const loading=root.querySelector('.daily-loading');if(loading)loading.replaceWith(errorPanel);else root.append(errorPanel);
      root.querySelector('[data-daily-retry]').addEventListener('click',render);
    }finally{if(request===revision){
      root.removeAttribute('aria-busy');
      if(retryFocused&&location.hash!=='#daily-extras'){
        const target=root.querySelector('[data-daily-retry]')||root.querySelector('h1');
        if(target){if(target.tagName==='H1')target.tabIndex=-1;target.focus({preventScroll:true});}
      }
    }}
  }
  document.addEventListener('DOMContentLoaded',render);
  window.addEventListener('hashchange',()=>{fragmentHandled=false;revealExtra();});
  for(const event of ['brainilab:datachange','brainilab:progressionchange','brainilab:daychange','brainilab:authchange'])window.addEventListener(event,render);
  return {render};
})();

/* ===== daily-past.js ===== */

/* Past Dailies (10 Dec 2026). The most visited daily-puzzle sites let visitors step back to the days they missed
   ("‹ Prev" on Daily Orbs). Here: the last seven main Dailies from the shared rotation, each playable as practice
   through the archive mode every Daily game already supports. Practice never adds points or changes the streak.
   Every past Daily (13 Dec 2026), after the archive of Waffle: one button opens all main Dailies since the rotation
   began, newest first and grouped by month. The same archive links, so practice only; #all-dailies opens it. */
window.BrainiDailyPast=(function(){
  const DAYS=7,MAX_ARCHIVE=800,HASH='#all-dailies';
  function shift(day,offset){
    const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-offset);return d.toISOString().slice(0,10);
  }
  function label(day){
    return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  }
  function shortLabel(day){
    return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',timeZone:'UTC'});
  }
  function monthLabel(key){
    return new Date(key+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  }
  function longDate(day){
    return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  }
  function played(gameId,day){
    const number=window.BrainiData?.dailyNumberForDate?.(day);
    return (window.BrainiData?.recentResults?.(gameId)||[]).some(r=>
      String(r?.challengeDate||'').slice(0,10)===day||(!r?.practice&&number&&Number(r?.dailyNumber)===number));
  }
  function esc(text){return String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);}
  function entry(day){
    const id=window.BrainiDailyRules?.lineup?.(day)?.[0],meta=window.BrainiDailyJourney?.META?.[id];
    if(!meta)return null;
    return {day,id,meta,number:window.BrainiData?.dailyNumberForDate?.(day)||null,done:played(id,day)};
  }
  function days(today){
    const out=[];
    for(let i=1;i<=DAYS;i++){const item=entry(shift(today,i));if(item)out.push(item);}
    return out;
  }
  // Yesterday back to the first day of the shared rotation, never today and never a day before it.
  function archiveDays(today){
    const start=String(window.BrainiDailyRules?.config?.startsOn||''),out=[];
    if(!/^\d{4}-\d{2}-\d{2}$/.test(start))return out;
    for(let i=1;i<=MAX_ARCHIVE;i++){
      const day=shift(today,i);if(day<start)break;
      const item=entry(day);if(item)out.push(item);
    }
    return out;
  }
  function href(item){return '/'+item.meta.href+'?archive='+encodeURIComponent(item.day);}
  function ariaLabel(item){return (item.done?'Played':'Play')+' the Daily of '+label(item.day)+': '+item.meta.name+', practice';}
  function icon(item){return window.BrainiIcons?.game?BrainiIcons.game(item.meta.icon,'mini','braini-game-mini'):'';}
  function card(item){
    return '<li><a class="daily-past-card'+(item.done?' is-played':'')+'" href="'+esc(href(item))+'" aria-label="'+esc(ariaLabel(item))+'">'+
      '<span class="daily-past-when"><time datetime="'+item.day+'">'+esc(label(item.day))+'</time>'+(item.number?'<small>Daily #'+Number(item.number)+'</small>':'')+'</span>'+
      '<span class="daily-past-game">'+icon(item)+'<strong>'+esc(item.meta.name)+'</strong></span>'+
      '<span class="daily-past-state">'+(item.done?'Played ✓':'Play →')+'</span></a></li>';
  }
  function row(item){
    return '<li><a class="daily-archive-row'+(item.done?' is-played':'')+'" href="'+esc(href(item))+'" aria-label="'+esc(ariaLabel(item))+'" data-focus-key="day-'+item.day+'">'+
      '<span class="daily-archive-when"><time datetime="'+item.day+'">'+esc(shortLabel(item.day))+'</time>'+(item.number?'<small>#'+Number(item.number)+'</small>':'')+'</span>'+
      '<span class="daily-archive-game">'+icon(item)+'<strong>'+esc(item.meta.name)+'</strong></span>'+
      '<span class="daily-archive-state" aria-hidden="true">'+(item.done?'✓':'Play')+'</span></a></li>';
  }
  let expanded=false,initial=true,seeded=false,rendered='';
  const open=new Set();
  function months(items){
    const groups=[];
    for(const item of items){
      const key=item.day.slice(0,7),last=groups[groups.length-1];
      if(last&&last.key===key)last.items.push(item);else groups.push({key,items:[item]});
    }
    return groups;
  }
  function archiveMarkup(items){
    const groups=months(items);
    if(!seeded&&groups[0]){seeded=true;open.add(groups[0].key);} // the newest month starts open, once
    const start=String(window.BrainiDailyRules?.config?.startsOn||'');
    return '<p class="daily-archive-intro">Every Daily since '+esc(longDate(start))+', newest first. Each one plays as practice.</p>'+
      groups.map(g=>{
        const count=g.items.length,done=g.items.filter(i=>i.done).length;
        return '<details class="daily-archive-month" data-month="'+g.key+'"'+(open.has(g.key)?' open':'')+'>'+
          '<summary data-focus-key="month-'+g.key+'"><span class="daily-archive-month-name">'+esc(monthLabel(g.key))+'</span>'+
          '<small>'+count+' Dail'+(count===1?'y':'ies')+(done?' · '+done+' played':'')+'</small></summary>'+
          '<ol class="daily-archive-list">'+g.items.map(row).join('')+'</ol></details>';
      }).join('');
  }
  function focusKey(root){
    const el=document.activeElement;
    return el&&root.contains?.(el)?el.getAttribute?.('data-focus-key'):null;
  }
  function render(){
    const root=document.querySelector('[data-daily-past]');
    if(!root||!window.BrainiData?.todayKey)return;
    const today=BrainiData.todayKey(),items=days(today);
    if(!items.length){root.hidden=true;return;}
    const all=archiveDays(today);
    if(initial){initial=false;if(window.location?.hash===HASH&&all.length)expanded=true;}
    const more=all.length>items.length;
    if(!more)expanded=false;
    const markup='<div class="daily-past-head"><h2 id="daily-past-title">Missed a day?</h2>'+
      '<p>Play any of the last seven Dailies as practice. No points, and your streak stays as it is.</p></div>'+
      '<ol class="daily-past-list">'+items.map(card).join('')+'</ol>'+
      (more?'<div class="daily-past-more"><button type="button" class="daily-past-toggle" data-archive-toggle data-focus-key="toggle" aria-expanded="'+expanded+'" aria-controls="all-dailies">'+
        (expanded?'Hide past Dailies':'See all '+all.length+' past Dailies')+'</button></div>'+
        '<div class="daily-archive" id="all-dailies"'+(expanded?'':' hidden')+'>'+(expanded?archiveMarkup(all):'')+'</div>':'');
    if(markup!==rendered){
      const key=focusKey(root);
      root.innerHTML=markup;rendered=markup;
      if(key)root.querySelector?.('[data-focus-key="'+key+'"]')?.focus?.();
    }
    root.hidden=false;
  }
  function toggleArchive(force){
    expanded=typeof force==='boolean'?force:!expanded;
    render();
    try{
      const url=window.location?(location.pathname+location.search+(expanded?HASH:'')):null;
      if(url&&window.history?.replaceState)history.replaceState(history.state,'',url);
    }catch(e){}
    return expanded;
  }
  function onClick(event){
    const button=event.target?.closest?.('[data-archive-toggle]');
    if(!button)return;
    event.preventDefault?.();
    toggleArchive();
  }
  function onToggle(event){
    const details=event.target;
    if(!details?.matches?.('.daily-archive-month'))return;
    const key=details.getAttribute('data-month');
    if(details.open)open.add(key);else open.delete(key); // the next render writes the same open state back
  }
  document.addEventListener('DOMContentLoaded',()=>{
    render();
    if(expanded)document.getElementById?.('all-dailies')?.scrollIntoView?.({block:'start'});
  });
  document.addEventListener('click',onClick);
  document.addEventListener('toggle',onToggle,true);
  for(const event of ['brainilab:datachange','brainilab:daychange','brainilab:authchange'])window.addEventListener(event,render);
  return {render,days,archiveDays,toggleArchive,onToggle};
})();

/* ===== daily-calendar.js ===== */

/* Month calendar (10 Dec 2026), after the monthly calendar on Sudoku.com: the days of the month on which you finished
   the main Daily. The days come from the server (get_my_daily_calendar, the same rule as the streak card). Signed-out
   visitors and any error keep the calendar hidden: an empty calendar must never claim that someone did not play. */
window.BrainiDailyCalendar=(function(){
  const FIRST_DAY='2026-08-29'; // public Daily #1
  const MONTHS_BACK=12,TIMEOUT_MS=10000;
  const WEEKDAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const cache=new Map();
  let month=null,owner=null,rendered='',job=0,bound=null,focusNav='';
  const esc=text=>String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  const today=()=>window.BrainiData?.todayKey?.()||new Date().toISOString().slice(0,10);
  function shiftMonth(value,delta){
    const [y,m]=value.split('-').map(Number);return new Date(Date.UTC(y,m-1+delta,1)).toISOString().slice(0,7);
  }
  function earliest(current){
    const limit=shiftMonth(current,-MONTHS_BACK),first=FIRST_DAY.slice(0,7);return limit>first?limit:first;
  }
  function monthName(value){
    return new Date(value+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  }
  function dayName(date){
    return new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  }
  function cells(value,now,done){
    const [y,m]=value.split('-').map(Number),count=new Date(Date.UTC(y,m,0)).getUTCDate();
    const lead=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,out=Array.from({length:lead},()=>null);
    for(let d=1;d<=count;d++){
      const date=value+'-'+String(d).padStart(2,'0');
      out.push({date,day:d,state:date<FIRST_DAY?'before':date>now?'future':done.has(date)?'done':date===now?'today':'missed'});
    }
    return out;
  }
  const SPOKEN={done:'Daily completed',missed:'no Daily',today:'today, not completed yet',future:'still to come',before:'before the first Daily'};
  function cell(c){
    if(!c)return '<li class="is-blank" aria-hidden="true"></li>';
    return '<li class="is-'+c.state+'"><time datetime="'+c.date+'" aria-hidden="true">'+c.day+'</time>'+
      (c.state==='done'?'<span class="daily-calendar-tick" aria-hidden="true">✓</span>':'')+
      '<span class="daily-calendar-sr">'+esc(dayName(c.date)+': '+SPOKEN[c.state])+'</span></li>';
  }
  function markup(value,now,data){
    const list=cells(value,now,data.days),current=now.slice(0,7),first=earliest(current);
    const open=list.filter(c=>c&&(c.state==='done'||c.state==='missed'||c.state==='today'));
    const done=open.filter(c=>c.state==='done').length,total=open.length;
    const note=total?(done&&done===total?'Every Daily so far. ':'')+done+' of '+total+' '+(total===1?'day':'days')+(value===current?' so far':''):'No Dailies yet this month';
    const prev=value>first?shiftMonth(value,-1):'',next=value<current?shiftMonth(value,1):'';
    const nav=(dir,target,symbol)=>'<button type="button" class="daily-calendar-step" data-calendar-step="'+dir+'"'+
      (target?' data-calendar-month="'+target+'" aria-label="'+(dir==='prev'?'Previous':'Next')+' month, '+esc(monthName(target))+'"':' disabled aria-label="'+(dir==='prev'?'No earlier months':'No later months')+'"')+'>'+symbol+'</button>';
    return '<div class="daily-calendar-head"><div><h2 id="daily-calendar-title">Your Daily calendar</h2>'+
      '<p class="daily-calendar-note">'+esc(note)+'</p></div>'+
      '<div class="daily-calendar-nav">'+nav('prev',prev,'‹')+'<strong id="daily-calendar-month" aria-live="polite">'+esc(monthName(value))+'</strong>'+nav('next',next,'›')+'</div></div>'+
      '<div class="daily-calendar-body"><div class="daily-calendar-weekdays" aria-hidden="true">'+WEEKDAYS.map(d=>'<span>'+d+'</span>').join('')+'</div>'+
      '<ol class="daily-calendar-grid" aria-labelledby="daily-calendar-title daily-calendar-month">'+list.map(cell).join('')+'</ol></div>'+
      '<p class="daily-calendar-key"><span class="daily-calendar-swatch is-done" aria-hidden="true">✓</span>Main Daily completed (UTC days)</p>';
  }
  async function load(value,{force=false}={}){
    const auth=window.BrainiBackendAuth;
    if(!auth?.isConfigured?.())return null;
    const session=await auth.getSession?.(),user=session?.user?.id;
    if(!user)return null;
    if(user!==owner){cache.clear();owner=user;}
    if(!force&&cache.has(value))return cache.get(value);
    const sb=auth.getClient?.();if(!sb)return null;
    let timer;
    const {data,error}=await Promise.race([
      sb.rpc('get_my_daily_calendar',{p_month:value+'-01'}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Calendar timed out')),TIMEOUT_MS);})
    ]).finally(()=>clearTimeout(timer));
    if(error)throw error;
    if(!data||data.month!==value||!Array.isArray(data.days))throw new Error('Unexpected calendar');
    const result={days:new Set(data.days.map(d=>String(d).slice(0,10)).filter(d=>d.slice(0,7)===value))};
    cache.set(value,result);
    return result;
  }
  function bind(root){
    if(bound===root)return;bound=root;
    root.addEventListener('click',event=>{
      const button=event.target.closest?.('[data-calendar-month]');
      if(!button||button.disabled)return;
      focusNav=button.dataset.calendarStep||'';month=button.dataset.calendarMonth;render();
    });
  }
  async function render({force=false}={}){
    const root=document.querySelector('[data-daily-calendar]');
    if(!root)return;
    bind(root);
    const now=today(),current=now.slice(0,7);
    if(!month||month>current||month<earliest(current))month=current;
    const value=month,mine=++job;
    let data=null;
    try{data=await load(value,{force});}catch(error){data=null;}
    if(mine!==job)return;
    if(!data&&value!==current){month=current;focusNav='';return render();}
    if(!data){root.hidden=true;root.innerHTML='';rendered='';return;}
    const html=markup(value,now,data);
    if(html!==rendered){root.innerHTML=html;rendered=html;}
    root.hidden=false;
    if(focusNav){
      const again=root.querySelector('[data-calendar-step="'+focusNav+'"]');
      (again&&!again.disabled?again:root.querySelector('.daily-calendar-step:not([disabled])'))?.focus();
      focusNav='';
    }
  }
  if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',()=>render());
  if(typeof window.addEventListener==='function'){
    window.addEventListener('brainilab:authchange',()=>{cache.clear();owner=null;month=null;render();});
    window.addEventListener('brainilab:daychange',()=>render());
    // The server summary changed (a Daily was verified): read the current month again.
    window.addEventListener('brainilab:progressionchange',()=>{if(month===today().slice(0,7))render({force:true});});
  }
  return {render,cells,markup,earliest};
})();

/* ===== anytime-browser.js ===== */

/*
  BrainiLab Play Anytime Browser — V32
  Shared replayable quiz browser used below Home and Daily Quiz.
*/
window.BrainiAnytimeBrowser=(function(){
  const SCRIPT_URL=(()=>{
    const current=document.currentScript?.src;
    if(current) return current;

    const found=[...document.scripts]
      .map(s=>s.src)
      .find(src=>src && src.includes("/assets/js/anytime-browser.js"));

    return found||location.href;
  })();

  const SITE_ROOT=new URL("../../",SCRIPT_URL);

  function siteUrl(path=""){
    const raw=String(path).replace(/^\/+/, "");
    const url=new URL(raw,SITE_ROOT);

    // Static local browsing has no web server to resolve directory routes
    // to index.html. Chrome otherwise shows a directory listing.
    if(
      url.protocol==="file:" &&
      url.pathname.endsWith("/")
    ){
      url.pathname+="index.html";
    }

    return url.href;
  }

  const GAMES=[
    {id:"generalknowledge",name:"General Knowledge",icon:"mixed-general-knowledge",accent:"accent-yellow",copy:"A mixed quiz across everyday knowledge.",base:"/general-knowledge/general-knowledge-quiz/"},
    {id:"connections",name:"Connections",gameIcon:"connections",accent:"",copy:"Find the common link across 4–8 clues over a 20-round challenge.",base:"/games/connections/",single:true,difficultyLabel:"20 rounds · one answer each",action:"Play Connections"},
    {id:"survival",name:"Survival",gameIcon:"survival",accent:"accent-red",copy:"Three lives. Questions get harder until you run out of lives or clear the challenge.",base:"/games/survival/",single:true,difficultyLabel:"3 lives · adaptive difficulty",action:"Play Survival"},
    {id:"oddoneout",name:"Odd One Out",gameIcon:"odd-one-out",accent:"accent-green",copy:"Spot the one item that does not belong across ten quick rounds.",base:"/games/odd-one-out/",single:true,difficultyLabel:"10 rounds · one outsider",action:"Play Odd One Out"},
    {id:"higherlower",name:"Higher or Lower",gameIcon:"higher-lower",accent:"accent-orange",copy:"Compare real facts and decide which side is older, bigger, faster, higher and more.",base:"/games/higher-lower/",single:true,difficultyLabel:"10 comparisons · build a combo",action:"Play Higher or Lower"},
    {id:"mathrush",name:"Math Rush",gameIcon:"math-rush",accent:"accent-yellow",copy:"One minute of simple mental maths. Answer fast, build a combo, or skip.",base:"/games/math-rush/",single:true,difficultyLabel:"60 seconds · generated endlessly",action:"Play Math Rush"},
    {id:"numberroute",name:"Number Route",gameIcon:"number-route",accent:"accent-orange",copy:"Use four numbers in order and choose operators to hit the target.",base:"/games/number-route/",single:true,difficultyLabel:"10 Easy routes · left to right",action:"Play Number Route"},
    {id:"sequence",name:"Sequence",gameIcon:"sequence",accent:"accent-green",copy:"Spot the number pattern and choose what comes next.",base:"/games/sequence/",single:true,difficultyLabel:"10 pattern rounds",action:"Play Sequence"},
    {id:"worldflags",name:"World Flags",icon:"world-flags",accent:"accent-orange",copy:"Recognise countries from their national flags.",base:"/geography/world-flags-quiz/"},
    {id:"worldcapitals",name:"World Capitals",icon:"world-capitals",accent:"accent-orange",copy:"Test how well you know capital cities.",base:"/geography/world-capitals-quiz/"},
    {id:"science",name:"Science",icon:"science",accent:"accent-green",copy:"Biology, chemistry, physics and space.",base:"/science/science-quiz/"},
    {id:"history",name:"History",icon:"history",accent:"accent-red",copy:"People, events, civilizations and timelines.",base:"/history/history-quiz/"},
    {id:"sports",name:"Sports",icon:"sports",accent:"accent-navy",copy:"Rules, competitions and sporting knowledge.",base:"/sports/sports-quiz/"}
  ];

  function bestLabel(gameId){
    const results=BrainiData.recentResults(gameId)||[];
    const best=BrainiData.personalBest(gameId);

    if(!results.length){
      return `<span class="anytime-new">Not played yet</span>`;
    }

    let label="";
    if(best){
      if(gameId==="connections" && Number.isFinite(Number(best.score))){
        label=`Best ${Number(best.score).toLocaleString()} pts`;
      }else if(Number.isFinite(Number(best.correct)) && Number.isFinite(Number(best.total))){
        label=`Best ${Number(best.correct)}/${Number(best.total)}`;
      }else if(Number.isFinite(Number(best.score))){
        label=`Best ${Number(best.score).toLocaleString()} pts`;
      }
    }

    return `
      <span class="anytime-played">${BrainiIcons.product("check-completed","braini-inline-icon")} Played</span>
      <span>${label||`${results.length} result${results.length===1?"":"s"}`}</span>
    `;
  }

  function card(game){
    if(game.single){
      return `
        <article class="anytime-game-card ${game.accent}">
          <div class="anytime-game-head">
            <span class="anytime-category-icon">${BrainiIcons.world?.(game.id,"braini-category-icon is-world-art")||`<img class="braini-category-icon" loading="lazy" decoding="async" src="${siteUrl(`assets/icons/games/standard/${game.gameIcon}.svg`)}" alt="" aria-hidden="true">`}</span>
            <div><h3>${game.name}</h3><p>${game.copy}</p></div>
          </div>
          <div class="anytime-status">${bestLabel(game.id)}</div>
          <div class="anytime-difficulty-label">${game.difficultyLabel||"Play anytime"}</div>
          <div class="difficulty-actions single-action"><a aria-label="Play ${game.name}" href="${siteUrl(game.base)}">${game.action||`Play ${game.name}`}</a></div>
        </article>`;
    }

    const difficulty=d=>siteUrl(
      `${game.base.replace(/^\/+/, "")}?difficulty=${d}&set=1`
    );

    return `
      <article class="anytime-game-card ${game.accent}">
        <div class="anytime-game-head">
          <span class="anytime-category-icon">${BrainiIcons.world?.(game.id,"braini-category-icon is-world-art")||BrainiIcons.category(game.icon)}</span>
          <div>
            <h3>${game.name}</h3>
            <p>${game.copy}</p>
          </div>
        </div>

        <div class="anytime-status">
          ${bestLabel(game.id)}
        </div>

        <div class="anytime-difficulty-label">Choose difficulty</div>
        <div class="difficulty-actions">
          <a href="${difficulty("easy")}">Easy</a>
          <a href="${difficulty("medium")}">Medium</a>
          <a href="${difficulty("hard")}">Hard</a>
        </div>
      </article>
    `;
  }

  function renderOne(root){
    const daily=root.dataset.anytimeVariant==="daily";

    root.innerHTML=`
      <section class="anytime-browser ${daily?"is-daily-context":""}">
        <div class="anytime-browser-head">
          <div>
            ${daily
              ? `<span class="anytime-browser-kicker">PLAY ANYTIME · NOT PART OF TODAY’S DAILY</span>`
              : `<span class="anytime-browser-kicker">PLAY ANYTIME</span>`
            }

            <h2>${daily ? "A little more to explore" : "Pick another quiz"}</h2>

            <p>${daily
              ? "These quizzes are replayable and earn XP, but they do not change today’s Daily Brain Score."
              : "Choose a category and difficulty. These quizzes are replayable whenever you want."
            }</p>
          </div>

          <a class="anytime-browser-all" href="${siteUrl("games/")}">All games →</a>
        </div>

        <div class="anytime-grid">
          ${(daily?GAMES.filter(g=>['generalknowledge','worldflags','numberroute'].includes(g.id)).map(g=>({...g,action:'Play'})):GAMES).map(card).join("")}
        </div>
      </section>
    `;
  }

  function render(){
    document.querySelectorAll("[data-anytime-browser]").forEach(renderOne);
  }

  document.addEventListener("DOMContentLoaded",render);
  window.addEventListener("brainilab:datachange",render);
  window.addEventListener("brainilab:progressionchange",render);

  return {render,GAMES};
})();
