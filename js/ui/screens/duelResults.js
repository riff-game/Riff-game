// Výsledek duelu: oba hráči vedle sebe
import { playerName, typedName } from '../../core/names.js';
import { plainLetters } from '../../utils/dom.js';
import { state } from '../../core/state.js';
import { reportFinish, room, roomEvents } from '../../game/online.js';
import { gradeOf, saveBest } from '../../game/scores.js';
import { play } from '../../game/session.js';
import { go } from '../navigation.js';
import { show } from '../menu.js';

const number = n => n.toLocaleString('en-US');

export function duelResults() {
  const { online, rival } = state.duel;
  if (!online) rival.finished = true;
  else {
    saveBest(state.meta.key, { score: state.score, grade: gradeOf(rate(state)) });
    reportFinish();
    roomEvents.change = () => draw(online, rival);
  }
  draw(online, rival);
}

const rate = player => state.notes.length ? player.hits / state.notes.length * 100 : 0;

function verdict(online, rival) {
  if (online && !rival.finished) return `${room.rivalName || 'Your rival'} ${room.rival ? 'is still playing' : 'left'}`;
  const lead = state.score - rival.score;
  if (!lead) return 'It is a draw!';
  if (online) return lead > 0 ? 'You win!' : `${room.rivalName || 'Your rival'} wins!`;
  return `${playerName(lead > 0 ? 0 : 1)} wins!`;
}

function column(name, player, winner) {
  const box = document.createElement('section');
  box.className = winner ? 'duel-result winner' : 'duel-result';
  const add = (tag, className, text) => {
    const node = document.createElement(tag);
    node.className = className; node.textContent = text; box.append(node);
    return node;
  };
  plainLetters(add('h2', '', name));
  add('strong', 'duel-score', number(player.score));
  if (player.finished !== false) add('span', 'duel-grade', gradeOf(rate(player)));
  for (const [label, value] of [['Hit rate', `${rate(player).toFixed(1)}%`], ['Best combo', `${player.best}×`], ['Perfect', player.perfects]]) {
    const stat = add('div', 'result-stat', '');
    const small = document.createElement('small'), strong = document.createElement('strong');
    small.textContent = label; strong.textContent = value; stat.append(small, strong);
  }
  return box;
}

function draw(online, rival) {
  const title = verdict(online, rival), done = !online || rival.finished;
  const back = () => go(online ? 'room' : 'localDuel');
  show(title, [online ? ['Back to the room', back] : ['Play again', () => play(...state.last)]], back, { screen: 'duel-results' });

  const panel = document.createElement('div');
  panel.className = 'results-panel duel-results';
  const song = document.createElement('strong');
  song.className = 'result-song'; song.textContent = state.meta.title;
  panel.append(song,
    column(online ? typedName(0) || 'You' : playerName(0), state, done && state.score > rival.score),
    column(online ? room.rivalName || 'Rival' : playerName(1), rival, done && rival.score > state.score));
  document.querySelector('#menu .screen-content').prepend(panel);
}
