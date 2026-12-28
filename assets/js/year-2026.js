(()=>{
const bank=[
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
 ,[
  "Cinema",
  "Who won the leading actor Oscar for Sinners?",
  "Michael B. Jordan|Timothée Chalamet|Leonardo DiCaprio|Ethan Hawke",
  "Jordan took the leading actor award at the 98th Academy Awards.",
  "https://www.oscars.org/oscars/ceremonies/2026"
 ],
 [
  "Cinema",
  "For which film did Jessie Buckley win the leading actress Oscar?",
  "Hamnet|Weapons|Bugonia|Sentimental Value",
  "Buckley won for Hamnet. Amy Madigan won in the supporting category for Weapons.",
  "https://www.oscars.org/oscars/ceremonies/2026"
 ],
 [
  "Animation",
  "Which film won the 2026 animated feature Oscar?",
  "KPop Demon Hunters|Elio|Zootopia 2|Arco",
  "Maggie Kang, Chris Appelhans and Michelle L. M. Wong received the award.",
  "https://www.oscars.org/oscars/ceremonies/2026"
 ],
 [
  "World cinema",
  "Which country won the international feature Oscar with Sentimental Value?",
  "Norway|Sweden|Denmark|Finland",
  "Sentimental Value represented Norway at the 98th Oscars.",
  "https://www.oscars.org/oscars/ceremonies/2026"
 ],
 [
  "Music",
  "Who won Album of the Year at the 68th Grammys?",
  "Bad Bunny|Kendrick Lamar|Lady Gaga|Sabrina Carpenter",
  "The winning album was DeBÍ TiRAR MáS FOToS.",
  "https://www.grammy.com/artists/bad-bunny/243129/"
 ],
 [
  "Tennis",
  "Who won the Australian Open men’s singles title in 2026?",
  "Carlos Alcaraz|Jannik Sinner|Novak Djokovic|Alexander Zverev",
  "Alcaraz appears in the tournament’s gallery of champions across 19 events.",
  "https://ausopen.com/articles/news/gallery-celebrating-champions-australian-open-2026"
 ],
 [
  "Oceans",
  "The BBNJ agreement took effect in January. What does it protect?",
  "Marine life beyond national waters|Mountain glaciers|Coastal buildings|Freshwater lakes",
  "The treaty covers marine biodiversity in areas beyond national jurisdiction.",
  "https://www.un.org/bbnjagreement/en"
 ],
 [
  "Space",
  "Which rocket launched the Artemis II crew?",
  "Space Launch System|Falcon Heavy|Ariane 6|Atlas V",
  "NASA’s SLS lifted off from Kennedy Space Center in Florida.",
  "https://www.nasa.gov/mission/artemis-ii/"
 ],
 [
  "Space",
  "On which date did Artemis II lift off in Florida?",
  "1 April|1 January|4 July|31 October",
  "NASA recorded the crewed lunar flyby’s launch on 1 April 2026.",
  "https://www.nasa.gov/mission/artemis-ii/"
 ],
 [
  "Athletics",
  "Which country hosted the 2026 World Athletics Indoor Championships in Toruń?",
  "Poland|Czechia|Hungary|Austria",
  "The arena in Toruń hosted the championships from 20 to 22 March.",
  "https://worldathletics.org/competition/calendar-results/results/7199326?eventId=10229571"
 ],
 [
  "Cricket",
  "Who won the 2026 men’s T20 World Cup?",
  "India|New Zealand|Australia|England",
  "India beat New Zealand in the final in Ahmedabad.",
  "https://www.icc-cricket.com/tournaments/mens-t20-world-cup-2026/news/live-india-new-zealand-chase-world-cup-glory"
 ],
 [
  "Books",
  "Which Moroccan city did UNESCO name World Book Capital for 2026?",
  "Rabat|Casablanca|Marrakesh|Fez",
  "The title went to Morocco’s capital, Rabat.",
  "https://www.unesco.org/en/articles/unesco-names-rabat-world-book-capital-2026?hub=70337"
 ],
 [
  "Science",
  "What is the Smile space mission studying?",
  "Earth’s response to the solar wind|Saturn’s rings|The atmosphere of Mars|Asteroids near Jupiter",
  "Smile observes how charged particles streaming from the Sun interact with Earth.",
  "https://www.esa.int/missions/about-us/directorates/science/smile"
 ],
 [
  "Science",
  "Europe teamed up with which country on the Smile mission launched in May?",
  "China|Japan|India|Brazil",
  "The joint European and Chinese mission reached its science orbit in June.",
  "https://www.esa.int/missions/about-us/directorates/science/smile"
 ],
 [
  "Environment",
  "Which country hosted World Environment Day 2026?",
  "Azerbaijan|Georgia|Armenia|Kazakhstan",
  "The UN’s 2026 campaign in Azerbaijan focused on climate action.",
  "https://www.un.org/en/observances/environment-day"
 ],
 [
  "American football",
  "Who defeated the New England Patriots in Super Bowl LX?",
  "Seattle Seahawks|Philadelphia Eagles|Los Angeles Rams|San Francisco 49ers",
  "Seattle won 29–13 at Levi’s Stadium.",
  "https://www.nfl.com/news/seahawks-rb-kenneth-walker-iii-named-super-bowl-lx-mvp"
 ],
 [
  "American football",
  "Which running back was named Super Bowl LX MVP?",
  "Kenneth Walker III|Saquon Barkley|Derrick Henry|Christian McCaffrey",
  "Walker ran for 135 yards in the championship game.",
  "https://www.nfl.com/news/seahawks-rb-kenneth-walker-iii-named-super-bowl-lx-mvp"
 ],
 [
  "Jazz",
  "Which US city did UNESCO select to host International Jazz Day 2026?",
  "Chicago|New Orleans|New York|Memphis",
  "Chicago took over the host role after Abu Dhabi’s 2025 celebration.",
  "https://www.unesco.org/en/articles/chicago-designated-host-city-international-jazz-day-2026?hub=365"
 ],
 [
  "Running",
  "Where did Sabastian Sawe break two hours in an official marathon race?",
  "London|Berlin|Chicago|Tokyo",
  "Sawe finished in 1:59:30, thirty seconds inside the two-hour mark.",
  "https://www.worldathletics.org/en/competitions/world-athletics-label-road-races/news/sawe-two-hour-assefa-world-record-london-marathon?hashed_user=23463b99b62a72f26ed677cc556c44e8"
 ],
 [
  "History",
  "What anniversary did the US Mint mark with its 2026 circulating coins?",
  "250 years|200 years|100 years|300 years",
  "The special coins commemorated the span from 1776 to 2026.",
  "https://www.usmint.gov/news/press-releases/united-states-mint-begins-shipping-semiquincentennial-circulating-coins"
 ],
 [
  "Literature",
  "Which book won the 2026 International Booker Prize?",
  "Taiwan Travelogue|Orbital|Heart Lamp|Kairos",
  "Yáng Shuāng-zǐ wrote the book and Lin King translated it.",
  "https://thebookerprizes.com/media-centre/press-releases/taiwan-travelogue-by-yang-shuang-zi-translated-by-lin-king-wins-the"
 ],
 [
  "Technology",
  "Which chip powered Apple’s new MacBook Neo at launch?",
  "A18 Pro|M1 Ultra|M3 Max|A15 Bionic",
  "Apple introduced the laptop in March with the A18 Pro chip.",
  "https://www.apple.com/newsroom/2026/03/say-hello-to-macbook-neo/"
 ],
 [
  "Spaceflight",
  "How many boosters did the most powerful Ariane 6 variant use on its February debut?",
  "Four|Two|Six|Eight",
  "The rocket carried 32 Amazon Leo satellites into orbit.",
  "https://www.esa.int/ESA_Multimedia/Images/2026/02/First_Ariane_6_with_four_boosters_launched"
 ],
 [
  "Spaceflight",
  "Where did the first four-booster Ariane 6 launch from?",
  "French Guiana|Florida|New Zealand|Kazakhstan",
  "Europe’s Spaceport is in French Guiana, on the Atlantic coast of South America.",
  "https://www.esa.int/ESA_Multimedia/Images/2026/02/First_Ariane_6_with_four_boosters_launched"
 ],
 [
  "Swimming",
  "Which city did World Aquatics name as host of its 2026 short-course world championships?",
  "Beijing|Shanghai|Hangzhou|Budapest",
  "The 25-metre event returned to China after earlier editions in Shanghai and Hangzhou.",
  "https://www.worldaquatics.com/news/4368754/world-aquatics-confirms-dates-for-the-world-aquatics-swimming-championships-25m-beijing-2026"
 ],
 [
  "Winter sport",
  "Which arena hosted the opening of the 2026 Winter Paralympics?",
  "Arena di Verona|The Colosseum|San Siro|Pala Alpitour",
  "The opening ceremony took place in Verona on 6 March.",
  "https://www.paralympic.org/milano-cortina-2026"
 ],
 [
  "World affairs",
  "Which African country co-hosted the 2026 UN Water Conference with the UAE?",
  "Senegal|Egypt|Kenya|Ghana",
  "The UN named Senegal and the United Arab Emirates as co-hosts in Abu Dhabi.",
  "https://sdgs.un.org/conferences/water2026/about"
 ],
 [
  "Youth sport",
  "Which city hosted the 2026 Youth Olympic Games?",
  "Dakar|Buenos Aires|Singapore|Nanjing",
  "The archery programme in Dakar included individual recurve events for young athletes.",
  "https://www.worldarchery.sport/news/202682/final-line-ups-confirmed-dakar-2026-youth-olympic-games"
 ],
 [
  "Motorsport",
  "Which American team made its Formula 1 race debut in Australia in 2026?",
  "Cadillac|Haas|Andretti|Ford",
  "Cadillac was the first all-new team to join the grid since Haas in 2016.",
  "https://www.formula1.com/en/latest/article/we-made-history-how-cadillacs-debut-f1-weekend-panned-out-in-australia.Bc08d7K1wVAAkMAeIhLvN"
 ],
 [
  "Baseball",
  "Which country won the 2026 World Baseball Classic?",
  "Venezuela|Japan|United States|Dominican Republic",
  "A ninth-inning double by Suárez put Venezuela ahead in a 3–2 victory.",
  "https://www.mlb.com/news/venezuela-wins-world-baseball-classic-2026?partnerId=it-20261126-21214351-mlb-1-A"
 ],
 [
  "Commonwealth Games",
  "Which Scottish city hosted the 2026 Commonwealth Games?",
  "Glasgow|Edinburgh|Aberdeen|Dundee",
  "The Games ran from 23 July to 2 August with ten sports on the programme.",
  "https://www.commonwealthsport.com/commonwealth-games/glasgow-2026?campaign=msn"
 ],
 [
  "Football",
  "Which club retained the men’s Champions League trophy in 2026?",
  "Paris Saint-Germain|Real Madrid|Liverpool|Bayern Munich",
  "The French club won the final on penalties.",
  "https://www.uefa.com/uefachampionsleague/news/029c-1e9a2f63fe2d-ebf9ad643892-1000--2025-26-champions-league-all-the-results/"
 ],
 [
  "Oceans",
  "What was the one-word theme of World Oceans Day 2026?",
  "Reimagine|Restore|Reconnect|Rebuild",
  "The UN invited people to rethink how they see and care for the ocean.",
  "https://www.un.org/en/observances/oceans-day"
 ],
 [
  "Film festivals",
  "Which film took the Palme d’Or at Cannes in May?",
  "Fjord|Minotaure|Anora|It Was Just an Accident",
  "Cristian Mungiu directed Fjord. Minotaure received the Grand Prix.",
  "https://www.festival-cannes.com/en/press/press-releases/the-79th-festival-de-cannes-winners-list/"
 ],
 [
  "Astronomy",
  "What turned the Moon red on 3 March 2026?",
  "A total lunar eclipse|A solar flare|A transit of Mercury|A meteor shower",
  "Earth passed between the Sun and the Moon, casting its shadow on the lunar surface.",
  "https://science.nasa.gov/solar-system/moon/march-2026-total-lunar-eclipse-your-questions-answered/"
 ],
 [
  "Society",
  "Which country topped the 2026 World Happiness Report?",
  "Finland|Denmark|Iceland|Switzerland",
  "Finland led the rankings for the ninth consecutive year.",
  "https://www.worldhappiness.report/news/world-happiness-report-2026-complex-global-picture-of-social-media-and-happiness/"
 ]
];
const storageKey='brainilab.year2026.deck.v1';
// One draw from each group per round keeps related clues apart.
const groups=[
  [0,6,11,43],[3,12,13,14],[4,9,19,20],[7,24,34,46],
  [2,21,36,37],[17,22,27,41],[28,30,39,40],[5,15,23,45],
  [8,18,26,38],[10,31,44,47],[16,29,32,33],[1,25,35,42]
];
function shuffle(list){
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
let used=[];
try{
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(Array.isArray(saved)&&saved.length===groups.length&&saved.every((row,i)=>
    Array.isArray(row)&&row.length===saved[0].length&&new Set(row).size===row.length&&
    row.every(id=>groups[i].includes(id))))used=saved;
}catch{ /* Storage is optional. */ }
function draw(){
  used=groups.map((group,i)=>{
    const past=used[i]||[];
    const reset=past.length===group.length;
    const skip=reset?past.slice(-1):past;
    const id=shuffle(group.filter(x=>!skip.includes(x)))[0];
    return reset?[id]:[...past,id];
  });
  try{localStorage.setItem(storageKey,JSON.stringify(used))}catch{ /* Keep the in-memory cycle. */ }
  return shuffle(used.map(row=>bank[row[row.length-1]]));
}
let questions=draw();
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
  if(++n>questions.length){n=score=0;misses=[];questions=draw()}
  show();
  title.focus();
};
show();
})();
