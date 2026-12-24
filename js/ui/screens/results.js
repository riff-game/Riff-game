import { appendMusicCredits } from '../musicCredits.js';
// Výsledková obrazovka po dohrání skladby
import { state } from '../../core/state.js';
import { go, hasSongSelection } from '../navigation.js';
import { halt, play } from '../../game/session.js';
import { show } from '../menu.js';

export function finish() {
  halt();

  const total = state.notes.length;
  const hits = state.hits;
  const rate = total ? hits / total * 100 : 0;

  const grade = rate >= 95 ? 'S'
    : rate >= 90 ? 'A'
    : rate >= 80 ? 'B'
    : rate >= 65 ? 'C' : 'D';

  const descriptions = {
    S: 'Excellent',
    A: 'Great performance',
    B: 'Well played',
    C: 'Keep improving',
    D: 'Keep practicing'
  };

  show('Score ' + state.score, [
    [`Hit ${hits} of ${total}, best combo ${state.best}.`],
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

  summary.append(
    element('span', 'result-caption', 'TOTAL SCORE'),
    element('strong', 'result-score',
      String(state.score).padStart(6, '0'))
  );

  const stats = element('div', 'result-stats');

  for (const [label, value] of [
    ['Hit rate', `${rate.toFixed(1)}%`],
    ['Best combo', `${state.best}×`],
    ['Notes hit', `${hits} / ${total}`],
    ['Notes not hit', String(Math.max(0, total - hits))]
  ]) {
    const stat = element('div', 'result-stat');
    stat.append(
      element('small', '', label),
      element('strong', '', value)
    );
    stats.append(stat);
  }

  summary.append(stats);
  panel.append(rank, summary);
  content.prepend(panel);
  appendMusicCredits(content, state.credits);
}
