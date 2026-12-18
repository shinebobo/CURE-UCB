const budget = document.getElementById('budget');
const step = document.getElementById('step');
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const demo = document.getElementById('demo');
const chart = document.getElementById('trajectories');
const presets = demo.querySelectorAll('[data-time]');
const policies = [
  { name: 'SW-UCB', key: 'swucb', series: 'sw' },
  { name: 'R-ed-UCB', key: 'red', series: 'red' },
  { name: 'CURE-UCB', key: 'cure', series: 'cure' }
];

// Integer units of 1/20000 keep the reward totals exact.
const rewardA = 8000;
function totalB(n) {
  const rising = Math.min(n, 20000);
  return rising * (rising + 1) / 2 + (n - rising) * 20000;
}

function readRun(lengths, horizon) {
  const countA = new Uint32Array(horizon + 1);
  const regret = new Float64Array(horizon + 1);
  let t = 0;
  let earned = 0;
  let high = 0;
  // Compare each prefix of the same T-round run to the best fixed arm for that prefix.
  lengths.forEach((length, block) => {
    const isA = block % 2;
    for (let i = 0; i < length; i++) {
      t++;
      countA[t] = countA[t - 1] + isA;
      earned += isA ? rewardA : Math.min(t - countA[t], 20000);
      const oracle = Math.max(rewardA * t, totalB(t));
      regret[t] = (oracle - earned) / 20000;
      high = Math.max(high, regret[t]);
    }
  });
  if (t !== horizon) throw new Error('Incomplete arm history');
  return { countA, regret, high };
}

function linearScale(runs) {
  const high = Math.max(...runs.map(run => run.high));
  const target = high / 4;
  const unit = 10 ** Math.floor(Math.log10(target));
  const gap = [1, 2, 2.5, 5, 10].find(n => n * unit >= target) * unit;
  const max = Math.ceil(high / gap) * gap;
  return { max, gap, y: value => 100 * (max - value) / max };
}

function tick(value) {
  const label = document.createElement('span');
  label.textContent = Math.abs(value) >= 1000 ? (value / 1000) + 'K' : String(value);
  return label;
}

// Keep the SVG small while bounding the vertical error to 0.03% of plot height.
// The cursor always reads the exact per-round array.
function curvePath(regret, scale) {
  const points = ['M0 100'];
  function segment(start, end) {
    const slope = (regret[end] - regret[start]) / (end - start);
    for (let t = start + 1; t < end; t++) {
      const estimate = regret[start] + slope * (t - start);
      if (Math.abs(estimate - regret[t]) > scale.max * 0.0003) {
        const mid = Math.floor((start + end) / 2);
        segment(start, mid);
        segment(mid, end);
        return;
      }
    }
    points.push(end + ' ' + scale.y(regret[end]).toFixed(5));
  }
  segment(0, regret.length - 1);
  return points.join(' L');
}

function stepTick(t) {
  const label = tick(t);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label.textContent;
  button.setAttribute('aria-label', 'Go to round ' + format.format(t));
  button.addEventListener('click', () => {
    step.value = t;
    showStep();
  });
  label.replaceChildren(button);
  return label;
}

function drawPlot({ horizon, runs, scale }) {
  const svg = demo.querySelector('.plot svg');
  svg.setAttribute('viewBox', `0 0 ${horizon} 100`);
  const ticks = [];
  const grid = [];
  for (let v = scale.max; v >= 0; v -= scale.gap) {
    ticks.push(tick(v));
    grid.push(`M0 ${scale.y(v)}H${horizon}`);
  }
  demo.querySelector('.y-axis').replaceChildren(...ticks);
  svg.querySelector('.grid-lines').setAttribute('d', grid.join(' '));
  svg.querySelector('.zero-line').setAttribute('d', `M0 ${scale.y(0)}H${horizon}`);
  const divisions = horizon >= 15000 && horizon % 5000 === 0 ? horizon / 5000 : 4;
  demo.querySelector('.ticks').replaceChildren(...Array.from(
    { length: divisions + 1 }, (_, i) => stepTick(i * horizon / divisions)
  ));
  for (const { series, regret } of runs) {
    svg.querySelector('.' + series).setAttribute('d', curvePath(regret, scale));
  }
}

function drawBand(canvas, countA) {
  const ctx = canvas.getContext('2d');
  const horizon = countA.length - 1;
  for (let x = 0; x < canvas.width; x++) {
    const center = Math.round((x + 0.5) * horizon / canvas.width);
    const start = Math.max(0, center - 150);
    const end = Math.min(horizon, center + 150);
    const a = (countA[end] - countA[start]) / (end - start);
    ctx.fillStyle = `rgb(${230 - 167 * a}, ${85 - 85 * a}, ${13 + 112 * a})`;
    ctx.fillRect(x, 0, 1, 1);
  }
}

function showCounts(row, a, t) {
  for (const [arm, count] of [['A', a], ['B', t - a]]) {
    const cell = row.querySelector('.arm-' + arm.toLowerCase());
    cell.textContent = format.format(count);
    cell.setAttribute('aria-label', 'Arm ' + arm + ' pulls: ' + cell.textContent);
  }
}

let selected;
function showStep() {
  const { horizon, runs, scale } = selected;
  const t = step.valueAsNumber;
  demo.style.setProperty('--end', (100 * t / horizon) + '%');
  document.getElementById('round').textContent = format.format(t);
  for (const { series, row, regret, countA } of runs) {
    demo.querySelector(`.regrets .${series} output`).textContent = format.format(regret[t]);
    demo.querySelector('.dot.' + series).style.top = scale.y(regret[t]) + '%';
    showCounts(row, countA[t], t);
  }
  const best = rewardA * t >= totalB(t) ? 'A' : 'B';
  const tied = rewardA * t === totalB(t);
  const optimal = chart.querySelector('.optimal');
  optimal.dataset.arm = tied ? 'tie' : best;
  showCounts(optimal, best === 'A' ? t : 0, t);
  const a = runs.find(run => run.key === 'cure').countA[t];
  const bestPulls = best === 'A' ? a : t - a;
  const summary = document.getElementById('trajectory-summary');
  if (!t) {
    summary.textContent = 'No arms have been pulled yet.';
  } else if (tied) {
    summary.textContent = 'A and B tie at 15,999 rounds. Either fixed arm is optimal.';
  } else {
    summary.textContent = `Arm ${best} is optimal through round ${format.format(t)}. CURE-UCB chose it in ${(100 * bestPulls / t).toFixed(1)}% of those rounds.`;
  }
}

function selectHorizon() {
  const horizon = budget.valueAsNumber;
  const best = rewardA * horizon > totalB(horizon) ? 'A' : 'B';
  const runs = policies.map(policy => {
    const row = chart.querySelector(`[data-policy="${policy.name}"]`);
    const run = readRun(trajectories[horizon][policy.key], horizon);
    drawBand(row.querySelector('canvas'), run.countA);
    return { ...policy, ...run, row };
  });
  selected = { horizon, best, runs, scale: linearScale(runs) };
  for (const button of presets) {
    button.setAttribute('aria-pressed', Number(button.dataset.time) === horizon);
  }
  demo.dataset.best = best;
  document.getElementById('rounds').textContent = format.format(horizon);
  document.getElementById('winner').textContent = `Arm ${best} is optimal over ${format.format(horizon)} rounds.`;
  step.max = horizon;
  step.value = horizon;
  drawPlot(selected);
  showStep();
}

if (typeof trajectories !== 'undefined') {
  selectHorizon();
  budget.addEventListener('input', selectHorizon);
  step.addEventListener('input', showStep);
  for (const button of presets) {
    button.addEventListener('click', () => {
      budget.value = button.dataset.time;
      selectHorizon();
    });
  }
  chart.hidden = false;
  demo.hidden = false;
}

const copy = document.getElementById('copy');
const citation = document.getElementById('citation');
const statusText = document.getElementById('copy-status');
let resetTimer;
copy.hidden = false;
copy.addEventListener('click', async () => {
  clearTimeout(resetTimer);
  try {
    await navigator.clipboard.writeText(citation.textContent);
    copy.textContent = 'Copied!';
    statusText.textContent = 'Citation copied to clipboard.';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(citation);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    statusText.textContent = 'Citation selected. Use your device’s Copy command.';
  }
  resetTimer = setTimeout(() => {
    copy.textContent = 'Copy BibTeX';
    statusText.textContent = '';
  }, 3500);
});
