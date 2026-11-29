import {paintCompletion,completionXP} from './academy-completion.js';
import {gradeQuiz,pathProgress} from '../lib/learning-model.js';

function initArticleShare() {
 const control = document.querySelector('[data-article-share]');
 if (!control) return;
 const title = document.querySelector('.article-header h1')?.textContent.trim();
 const canonical = document.querySelector('link[rel="canonical"]')?.href;
 if (!title || !canonical) return;
 let articleUrl;
 try {
  articleUrl = new URL(canonical);
 } catch {
  return;
 }
 const {origin, pathname} = articleUrl;
 if (origin !== 'https://brainilabgames.com' || !/^\/learn\/[a-z0-9-]+\/$/.test(pathname)) return;

 const url = origin + pathname;
 const button = control.querySelector('button');
 const status = control.querySelector('[role="status"]');
 const manual = control.querySelector('label');
 const input = manual.querySelector('input');
 const nativeShare = typeof navigator.share === 'function';
 if (!nativeShare) button.textContent = 'Copy article link';

 let pending = false;
 button.addEventListener('click', async () => {
  if (pending) return;
  pending = true;
  status.textContent = '';
  manual.hidden = true;
  try {
   if (nativeShare) {
    try {
     await navigator.share({title, url});
     return;
    } catch (error) {
     if (error?.name === 'AbortError') return;
    }
   }
   try {
    await navigator.clipboard.writeText(url);
    status.textContent = 'Link copied.';
   } catch {
    input.value = url;
    manual.hidden = false;
    input.focus();
    input.select();
    status.textContent = 'Copy the selected link.';
   }
  } finally {
   pending = false;
  }
 });
 control.hidden = false;
}

initArticleShare();
const resetters=new Map();
// Each account gets its own local cache. Anonymous reading never signs a user in.
let records={},account='guest',sb=null,epoch=0,pending=null,identified=false;
const key=()=>`brainilab_learning_v1:${account}`;
const blocks=[...document.querySelectorAll('[data-quiz-slug]')];
const versions=new Map([...document.querySelectorAll('[data-path-progress]')].flatMap(el=>JSON.parse(el.dataset.lessons).map(l=>[l.slug,l.version])));
for(const el of blocks)versions.set(el.dataset.quizSlug,JSON.parse(el.querySelector('[data-quiz-data]').textContent).version);
function load(){try{const v=JSON.parse(localStorage.getItem(key())||'{}');records=v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{records={};}}
function save(){try{localStorage.setItem(key(),JSON.stringify(records));return true;}catch{return false;}}
function paint(){
 let visibleCourses=0;
 document.querySelectorAll('[data-resume-course]').forEach(el=>{const p=pathProgress(JSON.parse(el.querySelector('[data-path-progress]').dataset.lessons),records);el.hidden=p.completed===0;if(!el.hidden)visibleCourses++;});
 const empty=document.querySelector('[data-resume-empty]');if(empty)empty.hidden=visibleCourses>0;
 document.querySelectorAll('[data-path-progress]').forEach(el=>{const p=pathProgress(JSON.parse(el.dataset.lessons),records);el.classList.toggle('has-progress',p.completed>0);el.querySelector('[data-progress-label]').textContent=`${p.completed} of ${p.total} lessons completed · ${p.percent}%`;el.querySelector('progress').value=p.percent;});
 document.querySelectorAll('[data-lesson]').forEach(el=>{const done=records[el.dataset.lesson]?.version===el.dataset.version,n=el.querySelector('[data-lesson-number]');n.textContent=done?'✓':n.dataset.lessonNumber;n.setAttribute('aria-label',done?'Completed':'Lesson '+n.dataset.lessonNumber);el.classList.toggle('is-complete',done);el.querySelector('[data-lesson-status]').textContent=done?'Completed · revisit anytime':'Ready when you are';});
 document.querySelectorAll('[data-continue]').forEach(el=>{const lessons=JSON.parse(el.dataset.lessons),next=lessons.find(l=>records[l.slug]?.version!==l.version);el.href=next?'/learn/'+next.slug+'/':'/learn/'+lessons[0].slug+'/';el.textContent=next?(lessons[0]===next?'Start learning →':'Continue learning →'):'Revisit the lessons →';});
}
const dismissedInvites=new WeakSet();
function paintAccountInvites(){
 document.querySelectorAll('[data-learning-account-invite]').forEach(el=>{
  el.hidden=!identified||account!=='guest'||dismissedInvites.has(el);
  if(el.hidden||el.querySelector('[data-learning-join]'))return;
  el.innerHTML='<div><h2>Keep learning on any device</h2><p>A free account keeps your game scores and Academy progress together.</p></div><div class="learning-account-actions"><button class="btn" type="button" data-learning-join>Create free account →</button><button class="btn-light" type="button" data-learning-dismiss>Not now</button></div><p class="learning-account-error" data-learning-account-error role="status" hidden></p>';
  el.querySelector('[data-learning-dismiss]').onclick=()=>{dismissedInvites.add(el);el.hidden=true;(document.querySelector('#learn-search')||el.closest('[data-completion-panel]')?.querySelector('[data-review-round]'))?.focus();};
  el.querySelector('[data-learning-join]').onclick=async event=>{
   const button=event.currentTarget,error=el.querySelector('[data-learning-account-error]');button.disabled=true;error.hidden=true;
   try{window.BrainiSiteAnalytics?.learningAccountPrompt?.('click',el.dataset.learningAccountInvite);}catch{}
   try{
    if(!window.BrainiAuth?.open)await window.BrainiPerf?.ensureCloud?.();
    if(!window.BrainiAuth?.open)throw Error('Account service unavailable');
    window.BrainiAuth.open({source:el.dataset.learningAccountInvite,mode:'signup'});
    try{window.BrainiSiteAnalytics?.learningAccountPrompt?.('open',el.dataset.learningAccountInvite);}catch{}
   }catch{error.textContent='We couldn’t open sign-up. Please try again. You can keep reading.';error.hidden=false;}
   finally{button.disabled=false;}
  };
 });
}
function note(text){document.querySelectorAll('[data-progress-storage]').forEach(el=>el.textContent=text);}
async function identify(session){
 const next=session?.user&&!session.user.is_anonymous?session.user.id:'guest';if(identified&&next===account)return;identified=true;
 const token=++epoch;account=next;pending=null;load();paint();paintAccountInvites();
 blocks.forEach(el=>resetters.get(el)?.());
 if(account==='guest'){note('Your progress is saved on this device. Finish a quick quiz to tick off a chapter.');return;}
 try{
  const result=await sb.from('learn_progress').select('article_slug,quiz_version,score,total').eq('user_id',account);
  if(result.error)throw result.error;if(token!==epoch)return;
  for(const r of result.data){const expected=versions.get(r.article_slug),local=records[r.article_slug];if(expected&&r.quiz_version!==expected)continue;records[r.article_slug]={version:r.quiz_version,score:local?.version===r.quiz_version?Math.max(local.score||0,r.score):r.score,total:r.total};}save();paint();note('Your progress follows your account. Finish a quick quiz to tick off a chapter.');
 }catch{if(token===epoch)note('Account progress could not be loaded. Local progress is still available; reload to try again.');}
}
async function sync(el,quiz,answers,token){
 const round=el.dataset.round;let error,data;try{({error,data}=await sb.rpc('complete_learn_lesson',{p_slug:el.dataset.quizSlug,p_version:quiz.version,p_answers:answers}));}catch(e){error=e;}
 if(token!==epoch||round!==el.dataset.round)return;
 if(error){completionXP(el,'Saved on this browser only. Retry to save your progress and check XP with your account.','error');pending={el,quiz,answers,token};el.querySelector('[data-sync-retry]').hidden=false;}
 else{pending=null;el.querySelector('[data-sync-retry]').hidden=true;completionXP(el,data?.xp_awarded>0?`+${data.xp_awarded} XP added to your account`:data?.xp_awarded===0?'Progress saved. You already earned this lesson’s XP.':'Progress saved to your account.',data?.xp_awarded>0?'awarded':'saved');
  if(Number.isSafeInteger(data?.xp_awarded)&&data.xp_awarded>0)window.dispatchEvent(new CustomEvent('brainilab:lessonreward',{detail:{userId:account,slug:el.dataset.quizSlug,version:quiz.version,xpAwarded:data.xp_awarded}}));
  void window.BrainiProgression?.sync?.({fresh:true});}
}
for(const el of blocks){
 const quiz=JSON.parse(el.querySelector('[data-quiz-data]').textContent),form=el.querySelector('form'),result=el.querySelector('[data-quiz-result]');
 const fields=[...form.querySelectorAll('fieldset')],submit=form.querySelector('[type=submit]'),next=form.querySelector('[data-quiz-next]'),retry=form.querySelector('[data-quiz-retry]');
 let index=0,answers=[],checked=false,finished=false;
 form.hidden=false;
 function show(){
  fields.forEach((field,i)=>{field.hidden=i!==index;field.querySelectorAll('input').forEach(input=>input.disabled=i!==index||checked||finished);});
  form.querySelector('[data-question-counter]').textContent=finished?'Round complete':`Question ${index+1} of ${quiz.questions.length}`;
  form.querySelector('[data-round-progress]').value=answers.length;
  submit.hidden=checked||finished;submit.disabled=false;next.hidden=!checked||finished;next.textContent=index===fields.length-1?'Finish lesson ✓':'Next question →';retry.hidden=!finished;
 }
 function reset(){
  index=0;answers=[];checked=false;finished=false;pending=null;el.dataset.round=String(Number(el.dataset.round||0)+1);el.querySelector('[data-completion-panel]').hidden=true;completionXP(el,'');el.querySelector('[data-review-round]').setAttribute('aria-expanded','false');el.querySelector('[data-review-round]').textContent='Review your answers';form.reset();form.querySelectorAll('button').forEach(b=>b.disabled=false);
  form.querySelectorAll('.answer').forEach(label=>label.classList.remove('correct','wrong'));
  el.querySelectorAll('[data-explanation]').forEach(e=>e.hidden=true);el.querySelector('[data-sync-retry]').hidden=true;result.textContent='';show();
 }
 resetters.set(el,reset);reset();
 form.addEventListener('submit',async event=>{
  event.preventDefault();const started=epoch;await sessionReady;if(started!==epoch||checked||finished)return;
  const selected=fields[index].querySelector('input:checked');if(!selected){form.reportValidity();return;}
  const answer=Number(selected.value),q=quiz.questions[index];answers.push(answer);checked=true;
  fields[index].querySelectorAll('label').forEach((label,j)=>{label.classList.toggle('correct',j===q.answer);label.classList.toggle('wrong',j===answer&&answer!==q.answer);});
  const explanation=el.querySelector(`[data-explanation="${index}"]`);explanation.hidden=false;explanation.textContent=`${answer===q.answer?'Correct!':'The answer is '+ 'ABCD'[q.answer]+'.'} ${q.explanation}`;show();next.focus();
 });
 next.onclick=async()=>{
  if(!checked||finished)return;
  if(index<fields.length-1){index++;checked=false;show();fields[index].querySelector('legend').focus();return;}
  finished=true;const token=epoch,score=gradeQuiz(quiz,answers);records[el.dataset.quizSlug]={version:quiz.version,...score};const persisted=save();paint();show();
  fields.forEach(field=>field.hidden=true);
  result.textContent=`${score.score} of ${score.total} correct. Lesson completed ✓. You can practise again whenever you like.${persisted?'':' Browser storage is unavailable; progress lasts only for this page visit.'}`;paintCompletion(el,records);completionXP(el,account==='guest'?'Progress saved on this device. Sign in and complete the round to earn 40 account XP.':'Saving to your account…',account==='guest'?'guest':'pending');result.focus();
  if(account!=='guest'&&sb)await sync(el,quiz,answers,token);
 };
 el.querySelector('[data-review-round]').onclick=()=>{const button=el.querySelector('[data-review-round]'),open=button.getAttribute('aria-expanded')!=='true';button.setAttribute('aria-expanded',String(open));button.textContent=open?'Hide answers':'Review your answers';fields.forEach(field=>field.hidden=!open);if(open)fields[0].querySelector('legend').focus();};
 retry.onclick=()=>{reset();fields[0].querySelector('legend').focus();};
 el.querySelector('[data-sync-retry]').onclick=async()=>{if(!pending||pending.el!==el)return;const button=el.querySelector('[data-sync-retry]');button.disabled=true;try{await sync(el,pending.quiz,pending.answers,pending.token);}finally{button.disabled=false;}};
}
load();paint();
window.addEventListener('storage',e=>{if(e.key===key()){load();paint();}});
window.addEventListener('brainilab:backend-auth',e=>{sb=window.BrainiBackendAuth?.getClient();void identify(e.detail.session);});
// Resolve the existing session without creating anonymous auth users.
async function initSession(){
 const started=epoch;
 try{if(window.BrainiPerf?.ensureCloud)await window.BrainiPerf.ensureCloud();if(started!==epoch)return;sb=window.BrainiBackendAuth?.getClient();if(!sb){identified=true;paintAccountInvites();return;}const {data}=await sb.auth.getSession();if(started!==epoch)return;await identify(data?.session);}catch{if(started!==epoch)return;identified=true;paintAccountInvites();note('Progress is saved on this browser. Sign-in is unavailable right now.');}
}
const sessionReady=initSession();

// Compact chapter navigation keeps the article readable on small screens.
const chapterMedia=window.matchMedia?.("(max-width: 1000px)");
if(chapterMedia){const adapt=()=>document.querySelectorAll("[data-chapter-menu]").forEach(el=>el.open=!chapterMedia.matches);adapt();chapterMedia.addEventListener("change",adapt);}
