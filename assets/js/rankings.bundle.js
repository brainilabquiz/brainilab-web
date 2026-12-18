/* ===== supabase-friends.js ===== */

/*
  BrainiLab Friends — Step 8 backend adapter
  ------------------------------------------
  Real Supabase friendships, requests, friend invites and Friends Ranking.
*/
window.BrainiFriends=(function(){
  let cached=null;
  let lastError=null;
  let pendingScope=null;
  let cachedScope=null;
  let errorScope=null;

  function configured(){
    return !!window.BrainiBackendAuth?.isConfigured?.();
  }

  function client(){
    return window.BrainiBackendAuth?.getClient?.()||null;
  }

  async function session(){
    if(!configured()) return null;
    return BrainiBackendAuth.getSession();
  }

  async function ready(){
    const current=await session();
    return !!current?.user;
  }

  function normalizeSnapshot(data){
    const friends=(data?.friends||[]).map(f=>({
      id:f.user_id,
      userId:f.user_id,
      identityName:f.name||"Braini Player",
      name:BrainiPeople.resolve({name:f.name}).displayName,
      country:f.country||"",
      avatar:f.avatar||((f.name||"B")[0]||"B").toUpperCase(),
      avatarUrl:f.avatar_url||null,
      ...(window.BrainiAvatarDesign?.fromPublicStyle?.(f.avatar_style)||{}),
      currentStreak:Number(f.current_streak||0),
      bestStreak:Number(f.best_streak||0),
      xp:Number(f.xp||0),
      level:Number(f.level||1),
      dailyScore:Number(f.daily_score||0),
      dailyGamesCompleted:Number(f.daily_games_completed||0),
      fullDaily:!!f.full_daily,
      weeklyScore:Number(f.weekly_score||0),
      monthlyScore:Number(f.monthly_score||0),
      friendsSince:f.friends_since||null,
      status:"accepted",
      cloud:true
    }));

    const mapRequest=(r,direction)=>({
      id:r.id,
      userId:r.user_id,
      identityName:r.name||"Braini Player",
      name:BrainiPeople.resolve({name:r.name}).displayName,
      country:r.country||"",
      avatar:r.avatar||((r.name||"B")[0]||"B").toUpperCase(),
      avatarUrl:r.avatar_url||null,
      ...(window.BrainiAvatarDesign?.fromPublicStyle?.(r.avatar_style)||{}),
      direction,
      createdAt:r.created_at||null,
      cloud:true
    });

    return {
      friendCode:data?.friend_code||null,
      friends,
      incoming:(data?.incoming||[]).map(r=>mapRequest(r,"incoming")),
      outgoing:(data?.outgoing||[]).map(r=>mapRequest(r,"outgoing")),
      friendCount:Number(data?.friend_count??friends.length),
      incomingCount:Number(data?.incoming_count??0),
      outgoingCount:Number(data?.outgoing_count??0),
      generatedAt:data?.generated_at||new Date().toISOString()
    };
  }

  async function refresh(){
    const owner=await session();
    const scope=window.BrainiBackendAuth?.currentScope?.();
    if(!owner?.user || owner.user.id!==scope?.userId) return null;
    if(pendingScope===scope) return getCached();
    pendingScope=scope;
    lastError=null;
    errorScope=scope;

    try{
      const {data,error}=await client().rpc("get_my_brainilab_friends");
      if(!BrainiBackendAuth.isCurrentPlayer(scope)) return null;
      if(error) throw error;

      cachedScope=scope;
      cached=normalizeSnapshot(data||{});
      await BrainiData.api.syncCloudFriends(cached);

      if(!BrainiBackendAuth.isCurrentPlayer(scope)) return null;
      window.dispatchEvent(new CustomEvent("brainilab:friendschange",{
        detail:{snapshot:cached}
      }));

      return cached;
    }catch(err){
      if(!BrainiBackendAuth.isCurrentPlayer(scope)) return null;
      lastError=err;
      console.warn("BrainiLab friends sync:",err.message||err);
      return null;
    }finally{
      if(pendingScope===scope) pendingScope=null;
    }
  }

  async function sendRequest(friendCode){
    if(!(await ready())) throw new Error("Sign in to add friends.");

    const {data,error}=await client().rpc("send_brainilab_friend_request",{
      p_friend_code:String(friendCode||"").trim().toUpperCase()
    });

    if(error) throw error;
    await refresh();
    return data||{};
  }

  async function acceptRequest(requestId){
    if(!(await ready())) throw new Error("Sign in to manage friends.");

    const {data,error}=await client().rpc("accept_brainilab_friend_request",{
      p_request_id:requestId
    });

    if(error) throw error;
    await refresh();
    return data||{};
  }

  async function declineRequest(requestId){
    if(!(await ready())) throw new Error("Sign in to manage friends.");

    const {error}=await client().rpc("decline_brainilab_friend_request",{
      p_request_id:requestId
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function cancelRequest(requestId){
    if(!(await ready())) throw new Error("Sign in to manage friends.");

    const {error}=await client().rpc("cancel_brainilab_friend_request",{
      p_request_id:requestId
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function remove(friendUserId){
    if(!(await ready())) throw new Error("Sign in to manage friends.");

    const {error}=await client().rpc("remove_brainilab_friend",{
      p_friend_user_id:friendUserId
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function acceptInvite(friendCode){
    if(!(await ready())) throw new Error("Sign in to accept this invite.");

    const {data,error}=await client().rpc("accept_brainilab_friend_invite",{
      p_friend_code:String(friendCode||"").trim().toUpperCase()
    });

    if(error) throw error;
    await refresh();
    return data||{};
  }

  async function ranking(filters={}){
    if(!(await ready())) return null;

    const {data,error}=await client().rpc("get_my_brainilab_friends_ranking",{
      p_period:filters.period||"daily",
      p_game_id:filters.gameId||"all",
      p_metric:filters.metric||"score"
    });

    if(error) throw error;

    return {
      rows:(data?.rows||[]).map(r=>({
        rank:Number(r.rank||0),
        id:r.user_id,
        userId:r.user_id,
        identityName:r.name||"Braini Player",
      name:BrainiPeople.resolve({name:r.name}).displayName,
        country:r.country||"",
        avatar:r.avatar||((r.name||"B")[0]||"B").toUpperCase(),
        avatarUrl:r.avatar_url||null,
        ...(window.BrainiAvatarDesign?.fromPublicStyle?.(r.avatar_style)||{}),
        score:Number(r.score||0),
        streak:Number(r.streak||0),
        level:Number(r.level||1),
        displayValue:r.display_value||null,
        isMe:!!r.is_me
      })),
      user:data?.user ? {
        rank:Number(data.user.rank||0),
        id:data.user.user_id,
        userId:data.user.user_id,
        identityName:data.user.name||"You",
        name:BrainiPeople.resolve({name:data.user.name}).displayName,
        country:data.user.country||"",
        avatar:data.user.avatar||"B",
        avatarUrl:data.user.avatar_url||null,
        ...(window.BrainiAvatarDesign?.fromPublicStyle?.(data.user.avatar_style)||{}),
        score:Number(data.user.score||0),
        streak:Number(data.user.streak||0),
        level:Number(data.user.level||1),
        displayValue:data.user.display_value||null,
        isMe:true
      } : null,
      metricLabel:data?.metric_label||"Score",
      totalPlayers:Number(data?.total_players||0),
      cloud:true
    };
  }

  function getCached(){
    return cached && window.BrainiBackendAuth?.isCurrentPlayer?.(cachedScope) ? JSON.parse(JSON.stringify(cached)) : null;
  }

  function getLastError(){
    return window.BrainiBackendAuth?.isCurrentPlayer?.(errorScope) ? lastError : null;
  }

  return {
    configured,
    ready,
    refresh,
    sendRequest,
    acceptRequest,
    declineRequest,
    cancelRequest,
    remove,
    acceptInvite,
    ranking,
    getCached,
    getLastError
  };
})();

/* ===== supabase-groups.js ===== */

/*
  BrainiLab Groups — Step 9 backend adapter
  -----------------------------------------
  Real Supabase groups, membership, invites and Group Rankings.
*/
window.BrainiGroups=(function(){
  let cached=null;
  let lastError=null;
  let pendingScope=null;
  let cachedScope=null;
  let errorScope=null;

  function configured(){
    return !!window.BrainiBackendAuth?.isConfigured?.();
  }

  function client(){
    return window.BrainiBackendAuth?.getClient?.()||null;
  }

  async function session(){
    if(!configured()) return null;
    return BrainiBackendAuth.getSession();
  }

  async function ready(){
    const current=await session();
    return !!current?.user;
  }

  function normalizeGroup(g){
    const members=(g.members||[]).map(m=>({
      id:m.user_id,
      userId:m.user_id,
      identityName:m.name||"Braini Player",
      name:BrainiPeople.resolve({name:m.name}).displayName,
      avatar:m.avatar||((m.name||"B")[0]||"B").toUpperCase(),
      avatarUrl:m.avatar_url||null,
      ...(window.BrainiAvatarDesign?.fromPublicStyle?.(m.avatar_style)||{}),
      country:m.country||"",
      role:m.role||"member",
      currentStreak:Number(m.current_streak||0),
      xp:Number(m.xp||0),
      level:Number(m.level||1),
      dailyScore:Number(m.daily_score||0),
      joinedAt:m.joined_at||null
    }));

    const pendingInvites=(g.pending_invites||[]).map(i=>({
      id:i.id,
      userId:i.user_id,
      identityName:i.name||"Braini Player",
      name:BrainiPeople.resolve({name:i.name}).displayName,
      avatar:i.avatar||((i.name||"B")[0]||"B").toUpperCase(),
      country:i.country||"",
      createdAt:i.created_at||null
    }));

    return {
      id:g.id,
      name:g.name||"Unnamed group",
      country:g.country||"",
      ownerId:g.owner_id,
      myRole:g.my_role||"member",
      crest:{
        icon:g.crest?.icon||"⚡",
        color:g.crest?.color||"#FFD813"
      },
      inviteCode:g.invite_code||null,
      memberCount:Number(g.member_count??members.length),
      eligible:!!g.eligible,
      currentStreak:Number(g.current_streak||0),
      dailyScore:Number(g.daily_score||0),
      dailyActiveMembers:Number(g.daily_active_members||0),
      weeklyScore:Number(g.weekly_score||0),
      monthlyScore:Number(g.monthly_score||0),
      members,
      pendingInvites,
      createdAt:g.created_at||null,
      cloud:true
    };
  }

  function normalizeSnapshot(data){
    return {
      groups:(data?.groups||[]).map(normalizeGroup),
      receivedInvites:(data?.received_invites||[]).map(i=>({
        id:i.id,
        groupId:i.group_id,
        groupName:i.group_name||"BrainiLab group",
        country:i.country||"",
        crest:{
          icon:i.crest?.icon||"⚡",
          color:i.crest?.color||"#FFD813"
        },
        inviterId:i.inviter_id,
        inviterName:i.inviter_name||"Braini Player",
        memberCount:Number(i.member_count||0),
        createdAt:i.created_at||null
      })),
      groupCount:Number(data?.group_count||0),
      generatedAt:data?.generated_at||new Date().toISOString()
    };
  }

  async function refresh(){
    const owner=await session();
    const scope=window.BrainiBackendAuth?.currentScope?.();
    if(!owner?.user || owner.user.id!==scope?.userId) return null;
    if(pendingScope===scope) return getCached();
    pendingScope=scope;
    lastError=null;
    errorScope=scope;

    try{
      const {data,error}=await client().rpc("get_my_brainilab_groups");
      if(!BrainiBackendAuth.isCurrentPlayer(scope)) return null;
      if(error) throw error;

      cachedScope=scope;
      cached=normalizeSnapshot(data||{});
      await BrainiData.api.syncCloudGroups(cached);

      if(!BrainiBackendAuth.isCurrentPlayer(scope)) return null;
      window.dispatchEvent(new CustomEvent("brainilab:groupschange",{
        detail:{snapshot:cached}
      }));

      return cached;
    }catch(err){
      if(!BrainiBackendAuth.isCurrentPlayer(scope)) return null;
      lastError=err;
      console.warn("BrainiLab groups sync:",err.message||err);
      return null;
    }finally{
      if(pendingScope===scope) pendingScope=null;
    }
  }

  async function create(payload={}){
    if(!(await ready())) throw new Error("Sign in to create a group.");

    const {data,error}=await client().rpc("create_brainilab_group",{
      p_name:String(payload.name||"").trim(),
      p_country_code:String(payload.country||"").trim().toUpperCase(),
      p_crest_icon:payload.icon||"⚡",
      p_crest_color:payload.color||"#FFD813",
      p_friend_ids:Array.isArray(payload.friendIds)?payload.friendIds:[]
    });

    if(error) throw error;
    await refresh();
    return data||{};
  }

  async function update(groupId,payload={}){
    if(!(await ready())) throw new Error("Sign in to edit a group.");

    const {error}=await client().rpc("update_brainilab_group",{
      p_group_id:groupId,
      p_name:String(payload.name||"").trim(),
      p_country_code:String(payload.country||"").trim().toUpperCase(),
      p_crest_icon:payload.icon||"⚡",
      p_crest_color:payload.color||"#FFD813"
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function inviteFriend(groupId,friendUserId){
    if(!(await ready())) throw new Error("Sign in to invite group members.");

    const {data,error}=await client().rpc("invite_brainilab_friend_to_group",{
      p_group_id:groupId,
      p_friend_user_id:friendUserId
    });

    if(error) throw error;
    await refresh();
    return data||{};
  }

  async function acceptInvite(inviteId){
    if(!(await ready())) throw new Error("Sign in to join this group.");

    const {data,error}=await client().rpc("accept_brainilab_group_invite",{
      p_invite_id:inviteId
    });

    if(error) throw error;
    await refresh();
    return data||{};
  }

  async function declineInvite(inviteId){
    if(!(await ready())) throw new Error("Sign in to manage group invites.");

    const {error}=await client().rpc("decline_brainilab_group_invite",{
      p_invite_id:inviteId
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function cancelInvite(inviteId){
    if(!(await ready())) throw new Error("Sign in to manage group invites.");

    const {error}=await client().rpc("cancel_brainilab_group_invite",{
      p_invite_id:inviteId
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function acceptLink(inviteCode){
    if(!(await ready())) throw new Error("Sign in to join this group.");

    const {data,error}=await client().rpc("accept_brainilab_group_link",{
      p_invite_code:String(inviteCode||"").trim().toUpperCase()
    });

    if(error) throw error;
    await refresh();
    return data||{};
  }

  async function removeMember(groupId,userId){
    if(!(await ready())) throw new Error("Sign in to manage group members.");

    const {error}=await client().rpc("remove_brainilab_group_member",{
      p_group_id:groupId,
      p_member_user_id:userId
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function leave(groupId){
    if(!(await ready())) throw new Error("Sign in to leave this group.");

    const {error}=await client().rpc("leave_brainilab_group",{
      p_group_id:groupId
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function removeGroup(groupId){
    if(!(await ready())) throw new Error("Sign in to delete this group.");

    const {error}=await client().rpc("delete_brainilab_group",{
      p_group_id:groupId
    });

    if(error) throw error;
    await refresh();
    return true;
  }

  async function ranking(filters={}){
    if(!(await ready())) return null;

    const snapshot=getCached()||await refresh();
    const firstGroup=(
      snapshot?.groups?.find(g=>g.eligible)
      || snapshot?.groups?.[0]
      || null
    );

    const country=filters.region==="country"
      ? (
          firstGroup?.country
          || BrainiData.player()?.countryCode
          || ""
        )
      : null;

    const {data,error}=await client().rpc("get_brainilab_group_rankings",{
      p_region:filters.region||"global",
      p_country_code:country,
      p_period:filters.period||"daily",
      p_game_id:filters.gameId||"all",
      p_metric:filters.metric||"score",
      p_limit:100
    });

    if(error) throw error;

    const mapRow=r=>({
      rank:Number(r.rank||0),
      id:r.group_id,
      groupId:r.group_id,
      name:r.name||"Group",
      country:r.country||"",
      crest:{
        icon:r.crest?.icon||"⚡",
        color:r.crest?.color||"#FFD813"
      },
      members:Number(r.members||0),
      score:Number(r.score||0),
      streak:Number(r.streak||0),
      displayValue:r.display_value||null,
      isMe:!!r.is_me
    });

    return {
      rows:(data?.rows||[]).map(mapRow),
      user:data?.user ? mapRow(data.user) : null,
      myGroups:(data?.my_groups||[]).map(g=>({
        id:g.group_id,
        groupId:g.group_id,
        name:g.name||"Group",
        country:g.country||"",
        crest:{
          icon:g.crest?.icon||"⚡",
          color:g.crest?.color||"#FFD813"
        },
        members:Number(g.members||0),
        eligible:!!g.eligible
      })),
      totalPlayers:Number(data?.total_players||0),
      metricLabel:data?.metric_label||"Group Score",
      countryRequired:!!data?.country_required,
      country:data?.country||null,
      cloud:true
    };
  }

  function getCached(){
    return cached && window.BrainiBackendAuth?.isCurrentPlayer?.(cachedScope) ? JSON.parse(JSON.stringify(cached)) : null;
  }

  function getLastError(){
    return window.BrainiBackendAuth?.isCurrentPlayer?.(errorScope) ? lastError : null;
  }

  return {
    configured,
    ready,
    refresh,
    create,
    update,
    inviteFriend,
    acceptInvite,
    declineInvite,
    cancelInvite,
    acceptLink,
    removeMember,
    leave,
    removeGroup,
    ranking,
    getCached,
    getLastError
  };
})();

/* ===== supabase-rankings.js ===== */

/*
  BrainiLab Final Rankings — Step 10
  ---------------------------------
  Real Individual rankings for registered and anonymous players.
*/
window.BrainiRankingsCloud=(function(){
  let lastError=null;

  function configured(){
    return !!window.BrainiBackendAuth?.isConfigured?.();
  }

  function client(){
    return window.BrainiBackendAuth?.getClient?.()||null;
  }

  function normalizeRow(r){
    return {
      rank:Number(r.rank||0),
      identityName:r.name||"Braini Player",
      name:BrainiPeople.resolve({name:r.name}).displayName,
      country:r.country||"",
      avatar:r.avatar||((r.name||"B")[0]||"B").toUpperCase(),
      avatarUrl:r.avatar_url||null,
      ...(window.BrainiAvatarDesign?.fromPublicStyle?.(r.avatar_style)||{}),
      score:Number(r.score||0),
      streak:Number(r.streak||0),
      level:Number(r.level||1),
      displayValue:r.display_value||null,
      isMe:!!r.is_me,
      cloud:true
    };
  }

  async function individual(filters={}){
    if(!configured()) return null;
    await BrainiBackendAuth.init();
    await BrainiBackendAuth.getSession();

    const auth=BrainiData.authState();
    const country=(
      auth.status==="authenticated"
      ? BrainiData.player()?.countryCode||null
      : null
    );

    const {data,error}=await client().rpc(
      "get_brainilab_individual_rankings",
      {
        p_region:filters.region||"global",
        p_country_code:filters.region==="country" ? country : null,
        p_period:filters.period||"daily",
        p_game_id:filters.gameId||"all",
        p_metric:filters.metric||"score",
        p_limit:100
      }
    );

    if(error){
      lastError=error;
      throw error;
    }

    lastError=null;

    return {
      rows:(data?.rows||[]).map(normalizeRow),
      user:data?.user ? normalizeRow(data.user) : null,

      totalPlayers:Number(data?.total_players||0),
      metricLabel:data?.metric_label||"Score",

      leaderboardEnabled:!!data?.leaderboard_enabled,
      leaderboardDisplayName:data?.leaderboard_display_name||null,
      userEligible:!!data?.user_eligible,

      countryRequired:!!data?.country_required,
      myCountry:data?.my_country||null,
      country:data?.country||null,

      cloud:true
    };
  }

  function getLastError(){
    return lastError;
  }

  return {
    configured,
    individual,
    getLastError
  };
})();

/* ===== rankings.js ===== */

window.BrainiRankings=(function(){
  const state={
    mode:"individual",
    region:"global",
    period:"monthly",
    gameId:"all",
    metric:"score",
    expanded:false
  };

  const $=s=>document.querySelector(s);
  const escapeText=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let renderToken=0,renderedKey=null,lastMarkup=null;
  function viewKey(){
    const auth=authState(),person=BrainiData.player();
    return JSON.stringify([auth.status,auth.user?.id||auth.guestUserId||auth.anonymousPlayerId||'browser',
      auth.leaderboard?.enabled??null,person?.countryCode||null,
      state.mode,state.region,state.period,state.gameId,state.metric,state.expanded]);
  }

  function authState(){
    return BrainiData.authState();
  }

  function cloudConfigured(){
    return !!window.BrainiBackendAuth?.isConfigured?.();
  }

  // Most rows have no country. Show it only where there is one, instead of a globe on nearly every row.
  function countryPlace(code){
    return /^[A-Za-z]{2}$/.test(code||"") ? `${countryFlag(code)} ${escapeText(code)}` : "";
  }
  const detailLine=parts=>parts.filter(Boolean).join(" · ");

  function countryFlag(code){
    if(!/^[A-Za-z]{2}$/.test(code||"")) return "🌐";
    return String.fromCodePoint(
      ...code.toUpperCase().split("").map(
        c=>127397+c.charCodeAt()
      )
    );
  }

  function crestHtml(c){
    return BrainiIcons.groupCrest(
      c||{icon:"⚡",color:"#FFD813"},
      "ranking-crest"
    );
  }

  function scoreText(row){
    if(row?.displayValue) return escapeText(row.displayValue);

    return state.metric==="streak"
      ? `${row?.streak||0} days`
      : Number(row?.score||0).toLocaleString();
  }

  function currentPeriodLabel(){
    if(state.metric==="streak") return "Current";

    return {daily:"Today",weekly:"This week",monthly:"This month",alltime:"All-time"}[state.period];
  }

  function syncControls(){
    document.querySelectorAll("[data-ranking-mode]").forEach(b=>{
      b.classList.toggle("active",b.dataset.rankingMode===state.mode);
      b.setAttribute("aria-pressed",String(b.dataset.rankingMode===state.mode));
    });

    const region=$("#rankingRegion");
    const period=$("#rankingPeriod");
    const game=$("#rankingGame");
    const metric=$("#rankingMetric");

    if(region){
      region.disabled=state.mode==="friends";

      if(state.mode==="friends"){
        state.region="global";
        region.value="global";
      }else{
        region.value=state.region;
      }
    }

    if(period){
      period.disabled=state.metric==="streak";
      period.value=state.period;
    }

    if(game){
      game.disabled=state.metric==="streak";
      game.value=state.gameId;
    }

    if(metric) metric.value=state.metric;
  }

  function updateUrl(){
    const url=new URL(location.href);

    if(state.mode==="individual"){
      url.searchParams.delete("mode");
    }else{
      url.searchParams.set("mode",state.mode);
    }

    if(state.region==="global"){
      url.searchParams.delete("region");
    }else{
      url.searchParams.set("region",state.region);
    }

    if(state.period==="monthly"){
      url.searchParams.delete("period");
    }else{
      url.searchParams.set("period",state.period);
    }

    if(state.gameId==="all"){
      url.searchParams.delete("game");
    }else{
      url.searchParams.set("game",state.gameId);
    }

    if(state.metric==="score"){
      url.searchParams.delete("metric");
    }else{
      url.searchParams.set("metric",state.metric);
    }

    history.replaceState(
      {},
      document.title,
      url.pathname+url.search+url.hash
    );
  }

  function safeAvatarUrl(value){
    try{
      if(!value) return "";
      const url=new URL(value,location.origin);
      if(!["https:","http:"].includes(url.protocol)) return "";
      return url.href
        .replaceAll("&","&amp;")
        .replaceAll('\"',"&quot;")
        .replaceAll("<","&lt;")
        .replaceAll(">","&gt;");
    }catch(err){
      return "";
    }
  }

  function playerAvatar(row,small=false){
    const photo=safeAvatarUrl(row?.avatarUrl);

    if(window.BrainiProgressUI){
      const rank=BrainiProgressUI.avatarClass(Number(row?.level||1));
      return `<span class="rank-avatar ${rank} ${small?"small":""}" ${BrainiProgressUI.avatarFrameAttribute(row)} title="${BrainiProgressUI.tier(Number(row?.level||1)).name} · Level ${Number(row?.level||1)}">
        ${BrainiProgressUI.avatarImageMarkup(row,{compact:true})}
      </span>`;
    }

    return `<span class="ranking-avatar ${small?"small":""}">${photo?`<img src="${photo}" alt="">`:`<img src="${BrainiPeople.resolve(row).avatar}" alt="">`}</span>`;
  }

  function tableRow(row,onPodium=false){
    const identity=state.mode==="group"
      ? `${crestHtml(row.crest)}
         <div>
           <strong>${escapeText(row.name)}${row.isMe?'<em class="ranking-you">You</em>':''}</strong>
           <small>
             ${detailLine([countryPlace(row.country),`${row.members||0}/5 members`])}
           </small>
         </div>`
      : `${playerAvatar(row,true)}
         <div class="ranking-player-copy">
           <strong class="ranking-player-name">${escapeText(row.name)}${row.isMe?'<em class="ranking-you">You</em>':''}</strong>
           <div class="ranking-player-details">
             ${BrainiProgressUI.profileTitleMarkup(row)}
             ${BrainiProgressUI.profileAchievementsMarkup(row)}
             <small>
             ${detailLine([countryPlace(row.country),row.level?`${BrainiProgressUI?.tier?.(row.level)?.name||"Level"} Lv ${row.level}`:""])}
             </small>
           </div>
         </div>`;

    const rank=Number(row.rank);
    return `<div role="row" class="ranking-row ${
      row.isMe?"is-me":""
    } ${rank>=1&&rank<=10?"place-"+rank:""}${onPodium?" in-podium":""}">
      <span class="ranking-position" role="cell" aria-label="Rank ${rank}"><span>${rank<=3?`<svg class="ranking-medal" viewBox="0 0 48 56" aria-hidden="true"><path class="medal-ribbon" d="m11 31-2 23 15-8 15 8-2-23"/><circle cx="24" cy="23" r="20"/><circle class="medal-inner" cx="24" cy="23" r="15"/></svg>`:""}<b>${rank}</b></span></span>
      <div class="ranking-identity" role="cell">${identity}</div>
      <span class="ranking-row-score" role="cell">${scoreText(row)}</span>
    </div>`;
  }

  // The first three rows stand on a podium. It repeats what the table says, so assistive technology reads the
  // table (where these rows stay, only visually hidden) and skips this drawing.
  function podiumMarkup(rows){
    const teams=state.mode==="group";
    return `<ol class="ranking-podium" aria-hidden="true">${rows.slice(0,3).map((row,i)=>{
      const rank=Number(row.rank)||i+1,place=rank>=1&&rank<=3?rank:i+1;
      const art=teams?crestHtml(row.crest):playerAvatar(row);
      const detail=teams?`${Number(row.members)||0}/5 members`:row.level?`${escapeText(window.BrainiProgressUI?.tier?.(row.level)?.name||"Level")} Lv ${Number(row.level)}`:"";
      return `<li class="podium-step place-${place}${row.isMe?" is-me":""}">
        <span class="podium-art">${art}</span>
        <strong class="podium-name">${escapeText(row.name)}${row.isMe?'<em class="ranking-you">You</em>':""}</strong>
        ${detail?`<small class="podium-detail">${detail}</small>`:""}
        <span class="podium-score">${scoreText(row)}</span>
        <span class="podium-plinth"><b>${rank}</b></span>
      </li>`;}).join("")}</ol>`;
  }

  function personalRankMarkup(user,data){
    const me=user||data?.user;
    const title=state.mode==="group"?"Your team":"Your position";
    if(state.mode==="individual" && !data?.leaderboardEnabled) return "";
    const ahead=(data?.rows||[]).filter(r=>Number(r.score)>Number(me?.score||0)).at(-1);
    const gap=me&&ahead?Number(ahead.score)-Number(me.score):0;
    return `<section class="ranking-personal" aria-label="${title}">
      <div><span>${title}</span><strong>${me?'#'+Number(me.rank):'Not ranked yet'}</strong></div>
      <div class="ranking-personal-score"><b>${me?scoreText(me):'—'}</b><span>${escapeText(data?.metricLabel||'Points')}</span></div>
      <p>${me?(Number(me.rank)===1?'You’re at the top of this board.':gap?`${gap.toLocaleString()} ${state.metric==='streak'?'days':'points'} to match the next score.`:'Your position includes everyone in this selection.'):'No score in this selection yet.'}</p>
      <a class="ranking-personal-link" href="${state.mode==='group'?'/groups/':state.metric==='streak'||state.gameId==='all'||['brainmix','orderup','topicrush','brainiword'].includes(state.gameId)?'/daily-quiz/':'/games/'}">${state.mode==='group'?'View your team':state.metric==='streak'||state.gameId==='all'||['brainmix','orderup','topicrush','brainiword'].includes(state.gameId)?'Play the Daily':'Find a game'} <span aria-hidden="true">→</span></a>
    </section>`;
  }

  function progressionMarkup(){
    if(state.mode==='group')return '';
    const p=window.BrainiData?.player?.();
    if(!p || !window.BrainiProgressUI)return '';
    const progress=BrainiProgressUI.xpProgress(p.level,p.xp);
    return `<a class="ranking-level" href="/profile/?section=progress" aria-label="Your level and XP progress">
      ${playerAvatar({...p,name:p.displayName,level:progress.level})}
      <div><strong>Level ${progress.level} <span>· ${escapeText(BrainiProgressUI.tier(progress.level).name)}</span></strong>
      <div class="ranking-xp-track" role="progressbar" aria-label="Progress to the next level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress.percent)}"><i style="width:${progress.percent}%"></i></div>
      <small>${escapeText(progress.label)}</small></div><b>${Number(progress.currentXp).toLocaleString()} XP <span>→</span></b>
    </a>`;
  }

  function rulesMarkup(){
    const explanation=state.metric==='streak'
      ? 'Longer active streaks rank higher. Complete the main Daily to keep yours going.'
      : state.mode==='group'
        ? 'Your team’s three highest scores count each day. Teams with the same score share a place.'
        : state.period==='alltime'
          ? 'Scores add up across days. Players with the same score share a position.'
          : 'Your score decides your place. Players with the same score share a position.';
    return `<details class="ranking-rules"><summary>How rankings work</summary><p>${explanation}</p><p>XP builds your level and is separate from this ranking.</p></details>`;
  }

  function gateMarkup(){
    const auth=authState();

    if(
      state.mode==="friends" &&
      auth.status!=="authenticated"
    ){
      return `<div class="ranking-gate">
        <div>
          <strong>Friends rankings need a BrainiLab account</strong>
          <span>
            Save your progress, connect with friends and compare
            scores and streaks.
          </span>
        </div>
        <button class="btn-secondary" data-rank-auth>
          Sign in
        </button>
      </div>`;
    }

    if(
      state.mode==="group" &&
      auth.status!=="authenticated"
    ){
      return `<div class="ranking-gate">
        <div>
          <strong>Create or join a group to compete together</strong>
          <span>
            Groups can have up to 5 players and rank globally
            or by country.
          </span>
        </div>
        <button class="btn-secondary" data-rank-auth>
          Sign in
        </button>
      </div>`;
    }

    return "";
  }

  function individualPrivacyMarkup(data){
    if(state.mode!=="individual" || !cloudConfigured())return '';
    const guest=authState().status!=="authenticated";
    const enabled=data?.leaderboardEnabled;
    return `<details class="ranking-privacy"><summary>${guest?'Playing as a guest':enabled?'Public as '+escapeText(BrainiPeople.resolve({name:data.leaderboardDisplayName}).displayName):'Your ranking is private'} <span>Manage</span></summary>
      <div><p>${guest?'Your guest name appears on the board. Sign in to keep your progress across devices.':enabled?'Only your public profile appears here. Your email stays private.':'Your progress is saved. Choose a public name to appear on the board.'}</p>
      <button class="ranking-privacy-action" ${guest?'data-ranking-signin':enabled?'data-ranking-hide':'data-ranking-join'}>${guest?'Save my progress':enabled?'Hide ranking profile':'Show my ranking'}</button></div></details>`;
  }

  function countryRequiredMarkup(){
    if(state.mode==="individual"){
      const signedIn=authState().status==="authenticated";

      return `<div class="ranking-friends-empty">
        <div class="ranking-friends-empty-icon">🌍</div>
        <h2>
          ${signedIn?"Add your country":"Sign in for My country rankings"}
        </h2>
        <p>
          ${signedIn
            ? "Country rankings use the country saved in My BrainiLab. Add a two-letter country to your profile first."
            : "Global rankings are public. My country rankings need a signed-in BrainiLab profile with a country."
          }
        </p>

        ${signedIn
          ? `<a class="btn-secondary" href="../profile/index.html">
               Update profile
             </a>`
          : `<button class="btn-secondary" data-rank-auth>
               Sign in
             </button>`
        }
      </div>`;
    }

    return `<div class="ranking-friends-empty">
      <div class="ranking-friends-empty-icon">🌍</div>
      <h2>Choose a country for your group</h2>
      <p>
        Country Group Rankings require a group country.
        Open your group settings and select one.
      </p>
      <a class="btn-secondary" href="../groups/index.html">
        Edit group
      </a>
    </div>`;
  }

  function rankingEmptyMarkup(data){
    if(state.mode==='friends')return `<div class="ranking-friends-empty"><h2>A little friendly competition</h2><p>Connect with friends to compare your scores here.</p><a class="btn-secondary" href="/profile/#friends">Find your friends</a></div>`;
    const daily=state.gameId==='all'||state.metric==='streak'||['brainmix','orderup','topicrush','brainiword'].includes(state.gameId);
    return `<div class="ranking-friends-empty ranking-no-scores"><span class="ranking-empty-mark" aria-hidden="true"><img class="ranking-empty-icon" src="/assets/icons/product/ranking-trophy.svg" width="44" height="44" alt=""/></span><h2>A fresh board. Your move.</h2><p>No scores in this selection yet.</p><a class="btn" href="${daily?'/daily-quiz/':'/games/'}">${daily?'Play the Daily':'Find a game'} →</a>${state.period==='daily'&&state.metric==='score'?'<button type="button" class="ranking-month-link" data-ranking-month>See this month’s scores</button>':''}</div>`;
  }

  function loadingMarkup(){
    return `<div class="ranking-skeleton" role="status"><span class="ranking-loading-label">Loading rankings…</span><div aria-hidden="true">${Array.from({length:4},()=>'<div class="ranking-skeleton-row"><i></i><b></b><span></span></div>').join('')}</div></div>`;
  }

  function progressPanelMarkup(data){
    if(state.mode==='group')return '';
    return `<div class="ranking-progress"><h2>Your progress</h2>${progressionMarkup()}<details class="ranking-streak-details"><summary>Your Daily streak <span aria-hidden="true">+</span></summary><div data-braini-continuity="compact">${window.BrainiContinuity?.markup?.({compact:true})||''}</div></details>${individualPrivacyMarkup(data)}</div>`;
  }

  function boardMarkup(data,rows){
    const total=Number(data.totalPlayers||rows.length),teams=state.mode==='group';
    const title=state.metric==='streak'?'Current streaks':state.gameId==='all'?'Daily Brain Score':$('#rankingGame')?.selectedOptions?.[0]?.textContent||'Leaderboard';
    const visible=rows.slice(0,state.expanded?100:10);
    const personal=personalRankMarkup(data.user,data);
    const podium=rows.length>=3;
    return `<div class="ranking-layout"><div class="ranking-main"><section class="ranking-board${podium?" has-podium":""}" aria-label="Leaderboard">
      <header class="ranking-board-heading"><div><p class="ranking-board-period">${currentPeriodLabel()}${state.mode==='friends'?' · Friends':state.region==='country'?' · My country':' · Global'}</p><h2 id="rankingBoardTitle">${escapeText(title)}</h2></div><span class="ranking-player-count">${total.toLocaleString()} ${teams?(total===1?'team':'teams'):(total===1?'player':'players')}</span></header>
      ${podium?podiumMarkup(rows):""}${rows.length?`<div class="ranking-list" role="table" aria-labelledby="rankingBoardTitle"><div role="row" class="ranking-list-head"><span role="columnheader">Rank</span><span role="columnheader">${teams?'Team':'Player'}</span><span role="columnheader">${escapeText(data.metricLabel||'Points')}</span></div>${visible.map((row,i)=>tableRow(row,podium&&i<3)).join('')}</div>`:rankingEmptyMarkup(data)}
      ${rows.length>10?`<div class="ranking-more-wrap"><button class="ranking-more" data-rank-more aria-expanded="${state.expanded}">${state.expanded?'Show top 10':teams?'Show up to 100 teams':'Show up to 100 players'}</button></div>`:''}
      </section>${rulesMarkup()}</div><aside class="ranking-sidebar" aria-label="Your ranking and progress">${personal}${progressPanelMarkup(data)}</aside></div>`;
  }

  function errorMarkup(error){
    return `<div class="ranking-friends-empty ranking-error-state">
      <div class="ranking-friends-empty-icon">↻</div>
      <h2>Rankings could not load</h2>
      <p>
        ${String(error?.message||"The ranking service is temporarily unavailable.")
          .replace(/</g,"&lt;")
          .replace(/>/g,"&gt;")}
      </p>
      <button class="btn-secondary" data-ranking-retry>
        Retry
      </button>
    </div>`;
  }

  async function loadData(){
    const realCloud=cloudConfigured();

    if(
      state.mode==="individual" &&
      realCloud &&
      window.BrainiRankingsCloud
    ){
      return BrainiRankingsCloud.individual(state);
    }

    if(
      state.mode==="friends" &&
      realCloud &&
      window.BrainiFriends &&
      authState().user?.source==="supabase"
    ){
      return BrainiFriends.ranking(state);
    }

    if(
      state.mode==="group" &&
      realCloud &&
      window.BrainiGroups &&
      authState().user?.source==="supabase"
    ){
      return BrainiGroups.ranking(state);
    }

    throw new Error(
      "The ranking service is temporarily unavailable. Please try again."
    );
  }

  async function joinPublicRanking(){
    if(authState().status!=="authenticated"){
      BrainiAuth.open({source:"individual_rankings_join"});
      return;
    }

    const suggestion=BrainiData.player().displayName||"";
    const name=prompt(
      "Choose the public name shown on BrainiLab rankings:",
      suggestion
    );

    if(name===null) return;

    try{
      if(
        window.BrainiProfiles &&
        cloudConfigured() &&
        authState().user?.source==="supabase"
      ){
        await BrainiProfiles.setRankingVisibility(true,name);
      }else{
        await BrainiData.api.joinLeaderboard(name);
      }

      if(window.BrainiProfiles?.sync){
        await BrainiProfiles.sync();
      }

      if(typeof showToast==="function"){
        showToast("You joined the rankings");
      }

      render();
    }catch(err){
      if(typeof showToast==="function"){
        showToast(err.message||"Could not join rankings");
      }
    }
  }

  async function hidePublicRanking(){
    if(!confirm(
      "Hide your public ranking profile? Your game progress will not be deleted."
    )){
      return;
    }

    try{
      if(
        window.BrainiProfiles &&
        cloudConfigured() &&
        authState().user?.source==="supabase"
      ){
        await BrainiProfiles.setRankingVisibility(false,null);
      }else{
        await BrainiData.api.leaveLeaderboard();
      }

      if(window.BrainiProfiles?.sync){
        await BrainiProfiles.sync();
      }

      if(typeof showToast==="function"){
        showToast("Ranking profile hidden");
      }

      render();
    }catch(err){
      if(typeof showToast==="function"){
        showToast(err.message||"Could not update ranking privacy");
      }
    }
  }

  function bindDynamicActions(root){
    root.querySelector("[data-rank-auth]")?.addEventListener(
      "click",
      ()=>BrainiAuth.open({source:"rankings_"+state.mode})
    );

    root.querySelector("[data-ranking-signin]")?.addEventListener(
      "click",
      ()=>BrainiAuth.open({source:"individual_rankings"})
    );

    root.querySelector("[data-ranking-join]")?.addEventListener(
      "click",
      joinPublicRanking
    );

    root.querySelector("[data-ranking-hide]")?.addEventListener(
      "click",
      hidePublicRanking
    );

    root.querySelector("[data-ranking-retry]")?.addEventListener(
      "click",
      render
    );

    root.querySelector("[data-ranking-month]")?.addEventListener("click",()=>{state.period="monthly";updateUrl();render();});

    root.querySelector("[data-rank-more]")?.addEventListener(
      "click",
      ()=>{
        state.expanded=!state.expanded;
        render();
      }
    );
  }

  async function render(){
    syncControls();

    const root=$("#rankingsRoot");
    if(!root) return;

    const token=++renderToken,key=viewKey();
    const sameView=key===renderedKey&&lastMarkup!==null;
    const commit=markup=>{
      root.removeAttribute('aria-busy');
      root.querySelector('[data-ranking-refresh-error]')?.remove();
      // Preserve portraits, open details and keyboard focus for identical data.
      if(key!==renderedKey||markup!==lastMarkup){root.innerHTML=markup;bindDynamicActions(root);}
      renderedKey=key;lastMarkup=markup;
    };
    const gate=gateMarkup();

    if(gate){
      commit(gate);
      return;
    }

    // A background sync is not a fresh navigation. Keep the confirmed view.
    if(!sameView){root.innerHTML=loadingMarkup();renderedKey=null;lastMarkup=null;}
    root.setAttribute('aria-busy','true');

    let data;

    try{
      data=await loadData();
    }catch(err){
      if(token!==renderToken||key!==viewKey()) return;
      console.error("BrainiLab Rankings:",err);

      root.removeAttribute('aria-busy');
      if(sameView){
        let note=root.querySelector('[data-ranking-refresh-error]');
        if(!note){note=document.createElement('p');note.className='ranking-refresh-note';note.dataset.rankingRefreshError='';note.setAttribute('role','status');note.innerHTML='Couldn’t refresh rankings. Showing the last loaded results. <button type="button" data-ranking-refresh-retry>Try again</button>';root.append(note);}
        note.querySelector('button').onclick=()=>render();
      }else{root.innerHTML=errorMarkup(err);bindDynamicActions(root);}

      return;
    }

    if(token!==renderToken||key!==viewKey()) return;

    root.removeAttribute('aria-busy');
    data=data||{};
    const rows=data.rows||[];

    if(data.countryRequired){
      commit(`
        ${individualPrivacyMarkup(data)}
        ${countryRequiredMarkup()}
      `);
      return;
    }

    if(state.mode==="friends" && Number(data.totalPlayers||0)<=1){
      commit(rankingEmptyMarkup(data));
      return;
    }

    if(state.mode==="group"){
      const myGroups=data.myGroups||[];

      if(myGroups.length===0){
        commit(`
          <div class="ranking-friends-empty">
            <div class="ranking-friends-empty-icon">🛡️</div>
            <h2>Create or join a group first</h2>
            <p>
              Group Rankings are for teams of 3–5 players.
              Create a group, invite friends and compete globally
              or by country.
            </p>
            <a class="btn-secondary" href="../groups/index.html">
              Create a group
            </a>
          </div>`);
        return;
      }

      if(!myGroups.some(g=>g.eligible)){
        const closest=myGroups
          .slice()
          .sort((a,b)=>b.members-a.members)[0];

        const remaining=Math.max(
          0,
          3-(closest?.members||0)
        );

        commit(`
          <div class="ranking-friends-empty group-ranking-waiting">
            <div class="ranking-friends-empty-icon">
              ${crestHtml(closest?.crest)}
            </div>
            <h2>Complete your team</h2>
            <p>
              <strong>${escapeText(closest?.name||"Your group")}</strong>
              has ${closest?.members||0}/3 members required for
              Group Rankings. Invite ${remaining} more
              ${remaining===1?"player":"players"}.
            </p>
            <a class="btn-secondary" href="../groups/index.html">
              Manage group
            </a>
          </div>`);
        return;
      }
    }

    commit(boardMarkup(data,rows));
  }

  function applyUrlState(){
    const params=new URLSearchParams(location.search);

    const mode=params.get("mode");
    if(["individual","friends","group"].includes(mode)){
      state.mode=mode;
    }

    const region=params.get("region");
    if(["global","country"].includes(region)){
      state.region=region;
    }

    const period=params.get("period");
    if(["daily","weekly","monthly","alltime"].includes(period)){
      state.period=period;
    }

    const metric=params.get("metric");
    if(["score","streak"].includes(metric)){
      state.metric=metric;
    }

    const game=params.get("game");
    const gameSelect=$("#rankingGame");

    if(
      game &&
      gameSelect &&
      [...gameSelect.options].some(o=>o.value===game)
    ){
      state.gameId=game;
    }
  }

  function bind(){
    applyUrlState();
    syncControls();

    document.querySelectorAll("[data-ranking-mode]").forEach(b=>{
      b.onclick=()=>{
        state.mode=b.dataset.rankingMode;
        state.expanded=false;

        if(state.mode==="friends"){
          state.region="global";
        }

        updateUrl();
        render();
      };
    });

    [
      ["#rankingRegion","region"],
      ["#rankingPeriod","period"],
      ["#rankingMetric","metric"],
      ["#rankingGame","gameId"]
    ].forEach(([selector,key])=>{
      const el=$(selector);
      if(!el) return;

      el.onchange=()=>{
        state[key]=el.value;
        state.expanded=false;
        updateUrl();
        render();
      };
    });

    window.addEventListener(
      "brainilab:datachange",
      e=>{
        if(
          [
            "leaderboard",
            "profile",
            "game_result",
            "cloud_result_synced",
            "groups_cloud",
            "friends_cloud"
          ].includes(e.detail?.type)
        ){
          render();
        }
      }
    );

    window.addEventListener("brainilab:authchange",render);
    window.addEventListener("brainilab:profilechange",render);
    window.addEventListener("brainilab:progressionchange",render);
    window.addEventListener("brainilab:friendschange",render);
    window.addEventListener("brainilab:groupschange",render);

    render();
  }

  document.addEventListener("DOMContentLoaded",bind);

  return {
    render,
    state
  };
})();
