import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PLAY_TIME_MIN_ROUNDS,PLAY_TIME_MIN_PLAYERS,HOME_WORLD_GAMES,playTimeText,playTimeFor,decorateGameTimes} from '../lib/game-play-times.js';

// Typical play time on game cards (10 Dec 2026): only from completed BrainiLab games, never estimated.
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const DATA_FILE='assets/data/brainilab-game-play-times-2026-12-10.json';
const [library,home,builder,homeCss,libraryCss,dataText]=await Promise.all(['games/index.html','index.html','tools/build.mjs','assets/css/home.css','assets/css/games-library.css',DATA_FILE].map(read));

// Wording.
assert.equal(playTimeText(30),'Under 1 min');
assert.equal(playTimeText(44),'Under 1 min');
assert.equal(playTimeText(45),'About 1 min');
assert.equal(playTimeText(89),'About 1 min');
assert.equal(playTimeText(90),'About 2 min');
assert.equal(playTimeText(161),'About 3 min');
for(const bad of [0,-5,Number.NaN,null,undefined,'x'])assert.equal(playTimeText(bad),null);

// A game needs enough rounds and players; otherwise it shows nothing.
assert.equal(PLAY_TIME_MIN_ROUNDS,20);assert.equal(PLAY_TIME_MIN_PLAYERS,10);
const fixture={games:{connections:{rounds:40,players:12,medianSeconds:250},mathrush:{rounds:60,players:30,medianSeconds:64},
  brainmix:{rounds:19,players:15,medianSeconds:120},orderup:{rounds:50,players:9,medianSeconds:120}}};
assert.equal(playTimeFor(fixture,'connections'),'About 4 min');
assert.equal(playTimeFor(fixture,'mathrush'),'About 1 min');
assert.equal(playTimeFor(fixture,'brainmix'),null,'Too few rounds');
assert.equal(playTimeFor(fixture,'orderup'),null,'Too few players');
assert.equal(playTimeFor(fixture,'sequence'),null,'No data');
assert.equal(playTimeFor(null,'connections'),null);

// Games library: the line goes under the title and description of the right card.
const lib=decorateGameTimes(library,fixture);
const card=id=>lib.split('<article class="anytime-game-card').find(c=>c.includes(`data-anytime-game="${id}"`)).split('</article>')[0];
assert.match(card('connections'),/<\/p><\/div><\/div><small class="game-time"><svg class="game-time-icon"[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg><span class="game-time-sr">Typical game: <\/span>About 4 min<\/small>\s*<div class="anytime-difficulty-label">20 rounds/);
assert.match(card('mathrush'),/<small class="game-time">[\s\S]*About 1 min<\/small>/);
for(const id of ['brainmix','orderup','sequence','brainiword'])assert.ok(!card(id).includes('game-time'),id+' keeps its card unchanged');
assert.equal(lib.split('class="game-time"').length-1,2);
assert.equal(decorateGameTimes(lib,fixture),lib,'Running twice changes nothing');
assert.equal(decorateGameTimes(library,{games:{}}),library,'No data, no change');

// Home "Pick your world": between the description and "Play now".
const homeOut=decorateGameTimes(home,fixture);
assert.match(homeOut,/<a class="home-game-card" data-world="connections"[^>]*>[\s\S]*?<\/p><small class="game-time">[\s\S]*?About 4 min<\/small><span>Play now ↗<\/span><\/a>/);
assert.match(homeOut,/<a class="home-game-card" data-world="math-rush"[^>]*>[\s\S]*?<\/p><small class="game-time">[\s\S]*?About 1 min<\/small><span>Play now/);
assert.equal(homeOut.split('class="game-time"').length-1,2);
const worlds=[...home.matchAll(/<a class="home-game-card" data-world="([a-z-]+)"/g)].map(m=>m[1]);
assert.ok(worlds.length>=8&&worlds.every(w=>HOME_WORLD_GAMES[w]),'Every home world maps to a game id');

// The build applies it to the home and the games library, from the dated data file.
assert.match(builder,/^import \{decorateGameTimes\} from '\.\.\/lib\/game-play-times\.js';\r?$/m);
assert.ok(builder.includes(`const gamePlayTimes=JSON.parse(await readFile('${DATA_FILE}','utf8'));`));
assert.match(builder,/if\(file==='index\.html'\|\|file==='games\/index\.html'\)html=decorateGameTimes\(html,gamePlayTimes\);/);

// The data file: aggregates only, with its method and period.
const data=JSON.parse(dataText);
assert.equal(data.owner,'BrainiLab');
assert.match(data.method,/median/i);
assert.match(data.period?.startDateInclusive||'',/^\d{4}-\d{2}-\d{2}$/);
assert.match(data.period?.endDateInclusive||'',/^\d{4}-\d{2}-\d{2}$/);
assert.ok(Object.keys(data.games).length>0);
for(const [id,game] of Object.entries(data.games)){
  assert.deepEqual(Object.keys(game).sort(),['medianSeconds','players','rounds'],id+': only aggregates');
  for(const value of Object.values(game))assert.ok(Number.isInteger(value)&&value>0,id);
  // Small groups never reach the public file, not only the page.
  assert.ok(game.rounds>=PLAY_TIME_MIN_ROUNDS&&game.players>=PLAY_TIME_MIN_PLAYERS,id+': below the publishing threshold');
}
// A game whose Daily is shorter than the game its card opens cannot use a median of both modes.
const {readdir}=await import('node:fs/promises');
for(const file of await readdir(new URL('../assets/js/',import.meta.url))){
  if(!file.endsWith('.js'))continue;
  const code=await read('assets/js/'+file);
  const daily=code.match(/DAILY_ROUNDS=(\d+)/),anytime=code.match(/ANYTIME_ROUNDS=(\d+)/);
  if(daily&&anytime&&daily[1]!==anytime[1]){
    const id=file.replace(/\.js$/,'').replace(/-/g,'');
    assert.ok(!data.games[id],id+': its Daily has '+daily[1]+' rounds and Anytime '+anytime[1]+', so a pooled median would mislead');
    assert.match(data.excluded,new RegExp(id==='numberroute'?'Number Route':id,'i'));
  }
}
const shown=Object.keys(data.games).filter(id=>playTimeFor(data,id));
console.log('Real play times shown for: '+shown.map(id=>id+' '+playTimeFor(data,id)).join(', '));

// Styles: readable, with the screen-reader prefix hidden visually.
assert.match(homeCss,/\.game-time-sr\{position:absolute;width:1px;height:1px;/);
assert.match(homeCss,/\.home-game-card \.game-time\{/);
assert.match(libraryCss,/\.games-library-page \.game-time\{display:inline-flex;/);
assert.match(libraryCss,/\.games-library-page \.game-time-sr\{position:absolute;/);

console.log('Game play times: real data only, thresholds, placement on both card types and build wiring OK');
