/* BrainiLab Number Route — V41.8.0 · 3-round speed-scored Daily, 10-round Anytime */
window.BrainiNumberRoute=(function(){
  const ANYTIME_ROUNDS=10,DAILY_ROUNDS=3,OPERATIONS=[["+", "Add"], ["−", "Subtract"], ["×", "Multiply by"], ["÷", "Divide by"]];
  const PARAMS=new URLSearchParams(location.search),dailyDate=PARAMS.get("daily")||PARAMS.get("archive")||null,archiveMode=!!PARAMS.get("archive"),dailyMode=!!dailyDate,scoringDaily=dailyMode&&!archiveMode;
  const ROUNDS=dailyMode?DAILY_ROUNDS:ANYTIME_ROUNDS;
  function client(){const sb=window.BrainiBackendAuth?.getClient?.()||null;return window.BrainiReplay?.client(sb)||sb}function configured(){return !!window.BrainiBackendAuth?.isConfigured?.()}function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}
  function localHistory(){try{return BrainiData.anytimeHistory?.("numberroute")||{}}catch{return{}}}function excludes(){return Object.entries(localHistory()).filter(([,v])=>Number(v?.timesPlayed||0)>0).map(([id])=>id).filter(id=>/^[0-9a-f-]{36}$/i.test(id)).slice(0,500)}
  function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}function seedHash(v){let h=2166136261;for(const c of String(v)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
  function apply(v,op,n){if(op==="+")return v+n;if(op==="−")return v-n;if(op==="×")return v*n;if(op==="÷")return n!==0&&Number.isInteger(v/n)?v/n:null;return null}
  function dailySpeedPoints(elapsedMs,roundIndex,attemptCount=1){const cap=roundIndex===0?834:833,seconds=Math.max(0,Number(elapsedMs||0)/1000),penalty=Math.floor(Math.max(0,seconds-5))*10;return Math.max(200,cap-penalty-Math.max(0,attemptCount-1)*100)}
  function roundPoints(elapsedMs,attemptCount,roundIndex){return dailyMode?dailySpeedPoints(elapsedMs,roundIndex,attemptCount):(attemptCount===1?250:attemptCount===2?180:attemptCount===3?120:80)}
  function localDaily(){const key=String(dailyDate||"");return (BrainiNumberRoutePuzzles?.all?.()||[]).slice().sort((a,b)=>(seedHash(`${key}:${a.id}`)-seedHash(`${key}:${b.id}`))||String(a.id).localeCompare(String(b.id))).slice(0,ROUNDS).map(x=>({...x,cloud:false}))}
  async function load(){return window.BrainiReplay?BrainiReplay.run("numberroute",loadBase):loadBase();}
  async function loadBase(){if(configured()){try{const {data,error}=dailyMode?await client().rpc("get_brainilab_daily_number_route",{p_challenge_date:dailyDate}):await client().rpc("get_brainilab_number_route_game",{p_exclude_puzzle_ids:excludes()});if(error)throw error;const rows=(data?.puzzles||[]).map(x=>({id:x.puzzle_id,numbers:(x.numbers||[]).map(Number),target:Number(x.target),category:x.category||"math",cloud:true}));if(rows.length===ROUNDS)return {source:"supabase",rounds:rows}}catch(e){console.warn("Number Route cloud fallback:",e.message||e)}}if(dailyMode)return {source:"local",rounds:localDaily()};const hist=localHistory();const all=shuffle(BrainiNumberRoutePuzzles?.all?.()||[]).sort((a,b)=>(hist[a.id]?.timesPlayed||0)-(hist[b.id]?.timesPlayed||0));return {source:"local",rounds:all.slice(0,ROUNDS).map(x=>({...x,cloud:false}))}}
  async function check(r,ops){if(!r.cloud){let v=r.numbers[0];for(let i=0;i<3;i++){v=apply(v,ops[i],r.numbers[i+1]);if(v===null)break}return {correct:v===r.target,solution:r.solution||null}}const {data,error}=await client().rpc("check_brainilab_number_route_answer",{p_puzzle_id:r.id,p_operators:ops});if(error)throw error;return {correct:!!data.correct,solution:data.solution||null}}
  async function reveal(r){if(!r.cloud)return r.solution||[];try{const {data,error}=await client().rpc("reveal_brainilab_number_route_solution",{p_puzzle_id:r.id});if(error)throw error;return data?.solution||[]}catch{return[]}}
  async function syncHistory(ids){try{BrainiData.recordAnytimeHistory?.("numberroute",ids)}catch{}if(!configured())return;const s=await BrainiBackendAuth?.getSession?.();if(!s?.user)return;const cloud=ids.filter(x=>/^[0-9a-f-]{36}$/i.test(x));if(cloud.length)try{await client().rpc("record_brainilab_number_route_history",{p_puzzle_ids:cloud})}catch(e){console.warn(e)}}
  async function verify(result,details){if(!configured()||result?.cloudSyncStatus!=="synced")return;const s=await BrainiBackendAuth?.getSession?.();if(!s?.user)return;const rows=details.filter(x=>/^[0-9a-f-]{36}$/i.test(x.puzzleId)).map(x=>({puzzle_id:x.puzzleId,operators:x.operators,attempts:x.attempts,skipped:!!x.skipped,response_time_ms:x.responseTimeMs}));if(rows.length!==ROUNDS)return;try{const {data,error}=await (window.BrainiCloudGames?.resultRpc?((name,args)=>BrainiCloudGames.resultRpc(name,args,s.user.id)):((name,args)=>client().rpc(name,args)))("verify_brainilab_number_route_result",{p_client_result_id:result.clientResultId,p_rounds:rows});if(error)throw error;await BrainiData.api.markResultAnswerVerified?.(result.clientResultId,data||{})}catch(e){console.warn("Number Route verify:",e.message||e)}}
  async function mount(root){
    const analyticsRound={};if(scoringDaily && await window.BrainiDailyCompletionGuard?.check?.())return;const roundStat=root.querySelector("[data-number-route-rounds]"),scoringNote=root.querySelector("[data-number-route-scoring]");if(roundStat)roundStat.textContent=String(ROUNDS);if(scoringNote)scoringNote.textContent=dailyMode?"3 routes · faster solves, fewer mistakes, more points":"10 routes · fewer attempts earn more points";const intro=root.querySelector("[data-intro]"),loading=root.querySelector("[data-loading]"),stage=root.querySelector("[data-stage]"),resultEl=root.querySelector("[data-result]"),start=root.querySelector("[data-start]"),meta=root.querySelector("[data-meta]"),scoreEl=root.querySelector("[data-score]"),progress=root.querySelector("[data-progress]"),target=root.querySelector("[data-target]"),board=root.querySelector("[data-board]"),currentEl=root.querySelector("[data-current]"),pathEl=root.querySelector("[data-path]"),opsEl=root.querySelector("[data-ops]"),reset=root.querySelector("[data-reset]"),skip=root.querySelector("[data-skip]"),feedback=root.querySelector("[data-feedback]"),next=root.querySelector("[data-next]");let rounds=[],idx=0,score=0,solved=0,routeOps=[],current=0,attempts=1,details=[],started=0,roundStarted=0,source="local",locked=false,finished=false,healthTracker=null;
    // Keep the same controls as operands change so keyboard focus survives each step.
    const opButtons = OPERATIONS.map(([op, label]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "number-route-op";
      button.textContent = op;
      button.onclick = () => {
        if (locked || button.disabled) return;
        const operand = rounds[idx].numbers[routeOps.length + 1];
        chooseOp(op, apply(current, op, operand));
      };
      return {button, op, label};
    });
    opsEl.replaceChildren(...opButtons.map(({button}) => button));
    function render(){const fromNext=document.activeElement===next;const r=rounds[idx];routeOps=[];current=r.numbers[0];attempts=1;roundStarted=performance.now();locked=false;meta.textContent=`${dailyMode?(archiveMode?"Past Daily · Practice":"Daily")+" · ":""}Route ${idx+1} of ${ROUNDS}`;scoreEl.textContent=`${score.toLocaleString()} / 2,500`;progress.style.width=`${idx/ROUNDS*100}%`;target.textContent=r.target;feedback.textContent="";next.hidden=true;skip.hidden=false;reset.hidden=false;renderBoard();renderOps();if(fromNext)opButtons[0].button.focus({preventScroll:true})}
    function renderBoard(){const r=rounds[idx];board.innerHTML=r.numbers.map((n,i)=>`<span class="number-route-number ${i<=routeOps.length?"used":""}">${n}</span>${i<3?`<span class="number-route-slot">${routeOps[i]||"?"}</span>`:""}`).join("");currentEl.textContent=current;pathEl.textContent=routeOps.length?routeOps.reduce((text,op,i)=>`${i?"("+text+")":text} ${op} ${r.numbers[i+1]}`,String(r.numbers[0])):`Start at ${r.numbers[0]}`}
    function renderOps() {
      const operand = rounds[idx].numbers[routeOps.length + 1];
      const focused = document.activeElement;
      opsEl.hidden = false;
      for (const {button, op, label} of opButtons) {
        button.setAttribute("aria-label", label + " " + operand);
        button.removeAttribute("aria-disabled");
        button.disabled = apply(current, op, operand) === null;
      }
      if (opsEl.contains(focused) && focused.disabled) {
        opButtons[0].button.focus({preventScroll:true});
      }
    }
    async function chooseOp(op,v){if(locked)return;routeOps.push(op);current=v;renderBoard();if(routeOps.length<3){renderOps();return}locked=true;
      // A remote check may take a moment. Keep the active button focusable until the reply.
      for (const {button} of opButtons) button.setAttribute("aria-disabled", "true");
      feedback.textContent="Checking route…";const r=rounds[idx];let x;try{x=await check(r,routeOps)}catch(e){locked=false;feedback.textContent="Could not check that route. Choose the last operation to try again.";routeOps.pop();current=r.numbers[0];routeOps.forEach((op,i)=>{current=apply(current,op,r.numbers[i+1])});renderBoard();renderOps();return}if(x.correct){solved++;const elapsed=Math.round(performance.now()-roundStarted),pts=roundPoints(elapsed,attempts,idx);score+=pts;details.push({puzzleId:r.id,operators:routeOps.slice(),attempts,skipped:false,correct:true,score:pts,responseTimeMs:elapsed});feedback.innerHTML=`<strong>✓ Target reached · +${pts} pts</strong><span>${esc(pathEl.textContent)} = ${r.target}${dailyMode?` · ${(elapsed/1000).toFixed(1)}s`:""}</span>`;finishRound()}else{attempts++;feedback.innerHTML=`<strong style="color:#ff9b96">Not the target yet</strong><span>Reset and try a different route. Attempt ${attempts}.</span>`;locked=false;resetRoute(false)}}
    function resetRoute(clearFeedback=true){const r=rounds[idx];routeOps=[];current=r.numbers[0];if(clearFeedback)feedback.textContent="";renderBoard();renderOps()}
    function finishRound(){const focused=document.activeElement;const fromBoard=opsEl.contains(focused)||focused===skip||focused===reset;locked=true;opsEl.hidden=true;progress.style.width=`${(idx+1)/ROUNDS*100}%`;scoreEl.textContent=`${score.toLocaleString()} / 2,500`;skip.hidden=true;reset.hidden=true;next.textContent=idx===ROUNDS-1?"See result":"Next route";next.hidden=false;if(fromBoard)next.focus({preventScroll:true});healthTracker?.checkpoint(idx+1)}
    reset.onclick=()=>{if(!locked)resetRoute()};skip.onclick=async()=>{if(locked)return;locked=true;const r=rounds[idx],solution=await reveal(r);details.push({puzzleId:r.id,operators:[],attempts,skipped:true,correct:false,score:0,responseTimeMs:Math.round(performance.now()-roundStarted)});feedback.innerHTML=`<strong style="color:#ffd813">Skipped</strong><span>${solution.length?`Unique route: ${r.numbers[0]} ${solution.map((op,i)=>`${op} ${r.numbers[i+1]}`).join(" ")} = ${r.target}`:"Try it again later from Games."}</span>`;finishRound()};next.onclick=()=>{if(finished||next.hidden)return;idx===ROUNDS-1?finish():(idx++,render())};
    async function finish(){
      if(finished)return;finished=true;next.disabled=true;
      healthTracker?.complete(details.map((x,i)=>({contentId:x.puzzleId,position:i+1,attempts:x.attempts,isCorrect:x.correct,skipped:x.skipped,score:x.score,responseTimeMs:x.responseTimeMs})));
      const timeSec=Math.max(1,Math.round((performance.now()-started)/1000)),accuracy=Math.round(solved/ROUNDS*100);
      const payload={roundDetails:details,score,correct:solved,total:ROUNDS,accuracy,timeSec,contentSource:source,dailyNumber:scoringDaily?(BrainiData.dailyNumberForDate?.(dailyDate)||null):null,archiveDailyNumber:archiveMode?(BrainiData.dailyNumberForDate?.(dailyDate)||null):null,practice:archiveMode,challengeDate:dailyDate||null};
      const practice=archiveMode||PARAMS.get('try')==='1';
      stage.hidden=true;resultEl.hidden=false;
      const save=BrainiPuzzleResults.show(resultEl,{
        gameId:'numberroute',name:'Number Route',result:{...payload,practice},
        summary:solved===ROUNDS?'Every target reached. Nicely done.':'Your routes are complete. Ready for another set?',
        metrics:[{label:'Targets reached',value:accuracy+'%'},{label:'Skipped',value:details.filter(x=>x.skipped).length},{label:'First try',value:details.filter(x=>x.correct&&x.attempts===1).length}],
        next:{href:scoringDaily?'/daily-quiz/':archiveMode?'/games/':'/games/number-route/'+(practice?'?try=1':''),label:scoringDaily?'See today’s Daily':archiveMode?'Choose another game':'Play another set'},
        guide:{href:'/learn/how-to-play-number-route/',title:'Find a route, one operation at a time'}
      });
      const confirmed=await save(payload);
      if(confirmed)await verify(confirmed,details);
      if(!dailyMode)void syncHistory(details.map(x=>x.puzzleId)).catch(()=>{});
    }
    start.onclick=async()=>{if(start.disabled)return;start.disabled=true;root.querySelector("[data-load-error]").hidden=true;intro.hidden=true;loading.hidden=false;const x=await load();rounds=x.rounds;source=x.source;loading.hidden=true;if(rounds.length!==ROUNDS){intro.hidden=false;start.disabled=false;root.querySelector("[data-load-error]").hidden=false;return}healthTracker=window.BrainiContentHealth?BrainiContentHealth.create({gameId:"numberroute",contentType:"numberroute",contentIds:rounds.map(r=>r.id),dailyNumber:scoringDaily?(BrainiData.dailyNumberForDate?.(dailyDate)||null):null}):null;stage.hidden=false;started=performance.now();if(!archiveMode&&PARAMS.get("try")!=="1")window.BrainiSiteAnalytics?.gameStart("numberroute",analyticsRound,scoringDaily?"daily":"anytime");render()}
  }
  return {mount,apply};
})();
