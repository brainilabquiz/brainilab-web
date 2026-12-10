/* Quick question (10 Dec 2026). The most visited daily-puzzle home pages start with a one-tap question and an instant
   fact (playdaily.org's "True or False?"). Here: one comparison from BrainiLab's own Higher or Lower fact bank, the same
   for everyone each UTC day and worded exactly like the game. Answering adds no points; it only remembers today's answer. */
window.BrainiQuickQuestion=(function(){
  const KEY='brainilab-quick-question';
  const GAME='/games/higher-lower/';
  // Same wording as the Higher or Lower game (assets/js/higher-lower.js TYPES); tools/test-home-quick-question.mjs keeps them equal.
  const TYPES={
    higher_lower:{first:'Higher',second:'Lower',greater:'first',question:r=>`Is ${r.right} higher or lower than ${r.left}?`},
    older_younger:{first:'Older',second:'Younger',greater:'second',question:r=>`Is ${r.right} older or younger than ${r.left}?`},
    taller_shorter:{first:'Taller',second:'Shorter',greater:'first',question:r=>`Is ${r.right} taller or shorter than ${r.left}?`},
    richer_poorer:{first:'Richer',second:'Poorer',greater:'first',question:r=>`Is ${r.right} richer or poorer than ${r.left}?`},
    bigger_smaller:{first:'Bigger',second:'Smaller',greater:'first',question:r=>`Is ${r.right} bigger or smaller than ${r.left}?`},
    faster_slower:{first:'Faster',second:'Slower',greater:'first',question:r=>`Is ${r.right} faster or slower than ${r.left}?`},
    hotter_colder:{first:'Hotter',second:'Colder',greater:'first',question:r=>`Is ${r.right} hotter or colder than ${r.left}?`},
    heavier_lighter:{first:'Heavier',second:'Lighter',greater:'first',question:r=>`Is ${r.right} heavier or lighter than ${r.left}?`},
    longer_shorter:{first:'Longer',second:'Shorter',greater:'first',question:r=>`Is ${r.right} longer or shorter than ${r.left}?`},
    farther_closer:{first:'Farther',second:'Closer',greater:'first',question:r=>`Is ${r.right} farther or closer than ${r.left}?`},
    earlier_later:{first:'Earlier',second:'Later',greater:'second',question:r=>`Did ${r.right} happen earlier or later than ${r.left}?`},
    more_less:{first:'More',second:'Less',greater:'first',question:r=>`Does ${r.right} have more or less ${String(r.metric||'of this').toLowerCase()} than ${r.left}?`}
  };
  const typeOf=r=>TYPES[r.comparisonType]||TYPES.higher_lower;
  function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'})[c]);}
  function today(){return new Date().toISOString().slice(0,10);}
  function pairs(){return (window.BrainiHigherLowerPairs?.all?.()||[]).filter(r=>r&&r.id&&Number.isFinite(Number(r.leftValue))&&Number.isFinite(Number(r.rightValue))&&Number(r.leftValue)!==Number(r.rightValue));}
  // One fact per UTC day, walking the whole bank before any repeats.
  function pick(day){
    const list=pairs();if(!list.length)return null;
    const n=Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
    return Number.isFinite(n)?list[((n%list.length)+list.length)%list.length]:null;
  }
  function answer(r){const cfg=typeOf(r),greater=Number(r.rightValue)>Number(r.leftValue);return greater?cfg.greater:(cfg.greater==='first'?'second':'first');}
  function value(v,unit){
    const n=Number(v);
    if(unit==='year')return String(n);
    const text=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2}).format(n);
    return unit?`${text} ${unit}`:text;
  }
  function saved(day,id){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');return s&&s.day===day&&s.id===id&&(s.choice==='first'||s.choice==='second')?s.choice:null;}catch{return null;}}
  function save(day,id,choice){try{localStorage.setItem(KEY,JSON.stringify({day,id,choice}));}catch{}}
  function cap(text){text=String(text);return text.charAt(0).toUpperCase()+text.slice(1);}

  function render(root,r,choice){
    const cfg=typeOf(r),right=answer(r),done=choice==='first'||choice==='second';
    const button=side=>{
      const state=!done?'':side===right?' is-right':side===choice?' is-wrong':'';
      return `<button type="button" class="home-quick-choice${state}" data-quick-choice="${side}"${done?' disabled':''}${done&&side===choice?' aria-pressed="true"':''}>${esc(cfg[side])}</button>`;
    };
    const result=!done?'':
      `<p class="home-quick-verdict"><strong>${choice===right?'Right!':'Not quite.'}</strong> The answer is ${esc(cfg[right].toLowerCase())}.</p>`+
      (r.explanation?`<p class="home-quick-fact">${esc(r.explanation)}</p>`:'')+
      `<p class="home-quick-values">${esc(cap(r.left))}: ${esc(value(r.leftValue,r.unit))} · ${esc(cap(r.right))}: ${esc(value(r.rightValue,r.unit))}</p>`+
      `<p class="home-quick-next"><a href="${GAME}">Play 10 more in Higher or Lower <span aria-hidden="true">→</span></a><span>New question tomorrow</span></p>`;
    root.querySelector('[data-home-quick-body]').innerHTML=
      `<p class="home-quick-q" id="home-quick-q">${esc(cfg.question(r))}</p>`+
      `<div class="home-quick-answers" role="group" aria-labelledby="home-quick-q">${button('first')}${button('second')}</div>`+
      `<div class="home-quick-result" role="status" aria-live="polite">${result}</div>`;
    root.classList.toggle('is-answered',done);
    const metric=root.querySelector('[data-home-quick-metric]');
    if(metric){metric.textContent=r.metric?cap(r.metric):'';metric.hidden=!r.metric;}
  }

  function mount(){
    const root=document.querySelector('[data-home-quick]');
    if(!root||root.dataset.quickReady)return;
    const day=today(),r=pick(day);
    if(!r)return;
    root.dataset.quickReady='1';
    render(root,r,saved(day,r.id));
    root.addEventListener('click',event=>{
      const btn=event.target.closest?.('[data-quick-choice]');
      if(!btn||btn.disabled||root.classList.contains('is-answered'))return;
      const choice=btn.dataset.quickChoice;
      save(day,r.id,choice);
      render(root,r,choice);
      const verdict=root.querySelector('.home-quick-verdict');
      if(verdict){verdict.tabIndex=-1;verdict.focus({preventScroll:true});}
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
  return {mount,pick,answer,TYPES};
})();
