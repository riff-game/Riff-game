import { appendMusicCredits } from '../musicCredits.js';
// Výsledková obrazovka po dohrání skladby
import { plainLetters } from '../../utils/dom.js';
import { state } from '../../core/state.js';
import { go, hasSongSelection } from '../navigation.js';
import { halt, play } from '../../game/session.js';
import { gradeOf, getBest, saveBest } from '../../game/scores.js';
import { show } from '../menu.js';
import { duelResults } from './duelResults.js';
import { crowdJudges } from '../crowd.js';

export function finish() {
  halt();
  const success = player => player.notes.length ? player.hits / player.notes.length * 100 : 0;
  const local = state.duel && !state.duel.online;
  crowdJudges(Math.max(success(state), local ? success(state.duel.rival) : 0), state.notes.filter(n => n.done).length);
  if (state.duel) { duelResults(); return }

  const total = state.notes.length;
  const hits = state.hits;
  const rate = total ? hits / total * 100 : 0;

  const grade = gradeOf(rate);
  const fullCombo = total > 0 && hits === total && state.misses === 0;
  const key = state.meta?.key;
  const newBest = saveBest(key, { score: state.score, grade });
  const record = getBest(key);

  const descriptions = {
    S: 'Excellent',
    A: 'Great performance',
    B: 'Well played',
    C: 'Keep improving',
    D: 'Keep practicing'
  };

  show('Score ' + state.score, [
    ['Play again', () => play(...state.last)]
  ], () => go(hasSongSelection() ? 'resumeSongs' : 'modes'), { screen: 'results' });

  const content = document.querySelector('#menu .screen-content');
  const panel = document.createElement('div');
  panel.className = 'results-panel';
  panel.dataset.grade = grade;

  function element(tag, className, value) {
    const node = document.createElement(tag);
    node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  const rank = element('div', 'result-rank');
  rank.append(
    element('span', 'rank-letter', grade),
    element('span', 'rank-description', descriptions[grade])
  );

  const summary = element('div', 'result-summary');

  if (state.meta?.title) summary.append(plainLetters(element('strong', 'result-song', state.meta.title)));

  const badges = element('div', 'result-badges');
  if (newBest) badges.append(element('span', 'result-badge', 'New best score'));
  if (fullCombo) badges.append(element('span', 'result-badge', 'Full combo'));

  summary.append(
    element('strong', 'result-score',
      state.score.toLocaleString('en-US'))
  );
  if (badges.childElementCount) summary.append(badges);

  const stats = element('div', 'result-stats');

  for (const [label, value] of [
    ['Hit rate', `${rate.toFixed(1)}%`],
    ['Best combo', `${state.best}×`],
    ['Perfect', String(state.perfects)],
    ['Good', String(hits - state.perfects)],
    ['Notes missed', `${Math.max(0, total - hits)} / ${total}`],
    ['Your best', record ? record.score.toLocaleString('en-US') : '–']
  ]) {
    const stat = element('div', 'result-stat');
    stat.append(
      element('small', '', label),
      element('strong', '', value)
    );
    stats.append(stat);
  }

  summary.append(stats);
  panel.append(summary, rank);
  content.prepend(panel);
  appendMusicCredits(content, state.credits);
}
