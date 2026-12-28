(()=>{
const questions=[
 [
  "Football",
  "Who won the 2026 men’s World Cup?",
  "Spain|Argentina|France|Brazil",
  "Spain beat Argentina 1–0 in the final for their second title.",
  "https://inside.fifa.com/organisation/news/spain-crowned-world-cup-2026-champions-new-york-new-jersey"
 ],
 [
  "Money",
  "Which country started using the euro on 1 January 2026?",
  "Bulgaria|Romania|Poland|Hungary",
  "Bulgaria became the 21st EU country to use the euro.",
  "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.pr260101~c830245e42.en.html"
 ],
 [
  "Winter Games",
  "Which sport made its Olympic debut at Milano Cortina?",
  "Ski mountaineering|Snowboarding|Biathlon|Curling",
  "In ski mountaineering, athletes climb under their own power before racing downhill.",
  "https://support.olympics.com/hc/en-gb/articles/43002641636755-What-new-sports-will-be-at-the-Olympic-Winter-Games-Milano-Cortina-2026"
 ],
 [
  "Cinema",
  "Which film won Best Picture at the 98th Oscars?",
  "One Battle after Another|Bugonia|Sinners|Hamnet",
  "Paul Thomas Anderson was one of the three producers who took home the Best Picture award.",
  "https://www.oscars.org/oscars/ceremonies/2026"
 ],
 [
  "Space",
  "Which spacecraft carried the Artemis II crew around the Moon?",
  "Orion|Dragon|Starliner|Soyuz",
  "Orion brought four astronauts back to Earth, splashing down in the Pacific near San Diego.",
  "https://www.nasa.gov/news-release/NASA-welcomes-record-setting-artemis-ii-moonfarers-back-to-earth/"
 ],
 [
  "Culture",
  "Oulu and Trenčín shared a European title in 2026. Which one?",
  "Capitals of Culture|Green Capitals|Capitals of Sport|Youth Capitals",
  "The two cities, in Finland and Slovakia, hosted a year of cultural events.",
  "https://culture.ec.europa.eu/policies/culture-in-cities-and-regions/designated-capitals-of-culture/oulu-and-trencin"
 ],
 [
  "Kick-off",
  "Where did the first match of the 2026 men’s World Cup take place?",
  "Mexico City|Toronto|Los Angeles|Miami",
  "The stadium in Mexico City opened a men’s World Cup for a record third time.",
  "https://www.fifa.com/en/tournaments/mens/worldcup/canadamexicousa2026/articles/estadio-azteca-mexico-city-host-opening-match-world-cup-2026"
 ],
 [
  "Skywatch",
  "What briefly darkened the daytime sky over parts of Spain on 12 August?",
  "A total solar eclipse|A lunar eclipse|A transit of Venus|An annular solar eclipse",
  "The Moon covered the whole solar disc along a narrow path. In an annular eclipse a bright ring remains.",
  "https://www.esa.int/articles/about-us/directorates/science/a-look-back-at-the-2026-total-solar-eclipse"
 ],
 [
  "Climate",
  "Which city hosted the COP31 climate conference in November?",
  "Antalya|Belém|Baku|Dubai",
  "The talks took place on Türkiye’s Mediterranean coast.",
  "https://unfccc.int/cop31"
 ],
 [
  "Space",
  "Which country did Jeremy Hansen represent on the Artemis II flight?",
  "Canada|Australia|United Kingdom|New Zealand",
  "Hansen flew as a Canadian Space Agency mission specialist alongside three NASA astronauts.",
  "https://www.nasa.gov/news-release/NASA-welcomes-record-setting-artemis-ii-moonfarers-back-to-earth/"
 ],
 [
  "Nature",
  "The UN named 2026 the International Year of Rangelands and…",
  "Pastoralists|Pollinators|Foresters|Fisheries",
  "Pastoralists raise livestock on grazing lands. The designation put the people and the landscape together.",
  "https://www.un.org/en/observances/international-years"
 ],
 [
  "Final countdown",
  "How many teams competed in the expanded men’s World Cup in 2026?",
  "48|32|40|64",
  "The first 48-team edition featured 104 matches across three host countries.",
  "https://inside.fifa.com/organisation/news/spain-crowned-world-cup-2026-champions-new-york-new-jersey"
 ]
];
const el=id=>document.getElementById(id);
let n=0,score=0,misses=[];
const next=el('year-next'),title=el('year-question'),answers=el('year-options'),note=el('year-note');
function show(){
  next.hidden=true;
  answers.replaceChildren();
  note.replaceChildren();
  el('year-meter').value=n;
  el('year-score').textContent=score+' correct';
  if(n===questions.length){
    el('year-step').textContent='Happy 2027!';
    title.textContent='You scored '+score+' out of 12!';
    note.textContent=score===12?'A perfect year. All twelve chimes!':'A quick recap of the ones you missed';
    for(const [topic,prompt,choices,,url] of misses){
      const p=document.createElement('p'),a=document.createElement('a');
      a.href=url;
      a.textContent=choices.split('|')[0];
      p.append(prompt+' ',a);
      note.append(p);
    }
    next.textContent='Play again';
    next.hidden=false;
    return;
  }
  const [topic,prompt,choices,why,url]=questions[n];
  el('year-step').textContent=(n+1)+' / 12 · '+topic;
  title.textContent=prompt;
  const options=choices.split('|'),correct=options[0];
  for(let i=options.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [options[i],options[j]]=[options[j],options[i]];
  }
  for(const choice of options){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=choice;
    answers.append(button);
    button.onclick=()=>{
      if(button.disabled)return;
      const ok=choice===correct;
      if(ok)score++;else misses.push(questions[n]);
      for(const b of answers.children){
        b.disabled=true;
        if(b.textContent===correct)b.dataset.state='correct';
        else if(b===button)b.dataset.state='miss';
      }
      el('year-meter').value=n+1;
      el('year-score').textContent=score+' correct';
      const link=document.createElement('a');
      link.href=url;
      link.textContent='Source · '+new URL(url).hostname.replace(/^www\./,'');
      link.target='_blank';
      link.rel='noopener noreferrer';
      note.append((ok?'Correct! ':'Answer: '+correct+'. ')+why+' ',link);
      next.textContent=n===11?'See my score':'Next question →';
      next.hidden=false;
      next.focus({preventScroll:true});
      if(next.getBoundingClientRect().bottom>innerHeight)next.scrollIntoView({block:'nearest'});
    };
  }
}
next.onclick=()=>{
  if(++n>questions.length){n=score=0;misses=[]}
  show();
  title.focus();
};
show();
})();
