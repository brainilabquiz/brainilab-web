const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync('new-year-2026/index.html','utf8');
const js=fs.readFileSync('assets/js/year-2026.js','utf8');
const bank=JSON.parse(js.split('const bank=')[1].split('];')[0]+']');
assert.equal(new Set(bank.map(q=>q[1])).size,48);
for(const q of bank){
  assert.equal(new Set(q[2].split('|')).size,4);
  assert.equal(new URL(q[4]).protocol,'https:');
}
for(const storage of [true,false]){
  let last=[],seen=new Set(),session,dom;
  for(let round=0;round<12;round++){
    if(!dom||storage&&round%2===0){
      dom=new JSDOM(html,{runScripts:'outside-only',url:storage?'https://brainilabgames.com/':'about:blank'});
      if(storage)dom.window.localStorage.setItem('brainilab.year2026.deck.v1',session||'invalid');
      dom.window.eval(js);
    }else dom.window.document.querySelector('#year-next').click();
    const d=dom.window.document,now=[];
    for(let i=0;i<12;i++){
      const q=bank.find(x=>x[1]===d.querySelector('#year-question').textContent);
      assert(q&&!last.includes(q)&&!seen.has(q));
      now.push(q);seen.add(q);
      const opts=[...d.querySelectorAll('#year-options button')];
      opts.find(b=>(b.textContent===q[2].split('|')[0])===(i<round)).click();
      assert.equal(d.querySelector('#year-note a').href,q[4]);
      d.querySelector('#year-next').click();
    }
    assert.equal(d.querySelector('#year-question').textContent,'You scored '+round+' out of 12!');
    assert.equal(d.querySelectorAll('#year-note p').length,12-round);
    if(round%4===3){assert.equal(seen.size,48);seen.clear()}
    last=now;
    if(storage)session=dom.window.localStorage.getItem('brainilab.year2026.deck.v1');
  }
}
console.log('PASS 24 rounds, 288 answers, reload, unavailable storage, cycle boundaries and recap');
