const budget = document.getElementById('budget');
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const demo = document.getElementById('demo');
const chart = document.getElementById('trajectories');
const presets = demo.querySelectorAll('[data-time]');
const logScale = document.getElementById('log-scale');
const policies = [
  { name: 'SW-UCB', key: 'sw' },
  { name: 'R-ed-UCB', key: 'red' },
  { name: 'CURE-UCB', key: 'cure' }
];

// Use integer units of 1/20000 until the final subtraction.
function totalB(pulls) {
  // Sum min(n / 20000, 1) for the first "pulls" selections of B.
  const rising = Math.min(pulls, 20000);
  return rising * (rising + 1) / 2 + (pulls - rising) * 20000;
}

function evaluateHorizon(time) {
  const a = 8000 * time;
  const b = totalB(time);
  const oracle = Math.max(a, b);
  const runs = {};
  for (const { name, key } of policies) {
    const history = trajectories[key === 'cure' ? time : name];
    // The band is smoothed for display. Regret uses the exact counts.
    const count = history.a[time / 1000 - 1];
    const earned = 8000 * count + totalB(time - count);
    runs[key] = { count, share: history.share, regret: (oracle - earned) / 20000 };
  }
  return { time, best: a > b ? 'A' : 'B', runs };
}

const horizons = new Map();
function heightPercent(regret) {
  // All observed regrets fit both the linear [0, 9000] and log [10, 10000] axes.
  return logScale.checked ? 100 * (Math.log10(regret) - 1) / 3 : 100 * regret / 9000;
}

function drawRegret() {
  const ticks = logScale.checked ? ['10K', '1K', '100', '10'] : ['9K', '6K', '3K', '0'];
  demo.querySelector('.y-axis').replaceChildren(...ticks.map(label => {
    const tick = document.createElement('span');
    tick.textContent = label;
    return tick;
  }));
  for (const { key } of policies) {
    const points = Array.from(horizons.values(), ({ time, runs }) =>
      `${time} ${100 - heightPercent(runs[key].regret)}`);
    demo.querySelector('path.' + key).setAttribute('d', 'M' + points.join(' L'));
  }
  updateDemo();
}

function drawBand(canvas, share) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, 1);
  // Blend the orange and purple endpoints of Figure 1(c) at each sample.
  share.forEach((percent, x) => {
    const a = percent / 100;
    ctx.fillStyle = `rgb(${230 - 167 * a}, ${85 - 85 * a}, ${13 + 112 * a})`;
    ctx.fillRect(x, 0, 1, 1);
  });
}

function showCounts(row, a, time) {
  for (const [arm, count] of [['A', a], ['B', time - a]]) {
    const cell = row.querySelector('.arm-' + arm.toLowerCase());
    cell.textContent = format.format(count);
    cell.setAttribute('aria-label', 'Arm ' + arm + ' pulls: ' + cell.textContent);
  }
}

function updateDemo() {
  const { time, best, runs } = horizons.get(budget.valueAsNumber);
  demo.dataset.best = best;
  demo.style.setProperty('--end', (100 * time / budget.max) + '%');
  for (const button of presets) {
    button.setAttribute('aria-pressed', Number(button.dataset.time) === time);
  }
  document.getElementById('rounds').textContent = format.format(time);
  document.getElementById('winner').textContent = `Arm ${best} is optimal for this horizon.`;
  for (const { name, key } of policies) {
    const row = chart.querySelector(`[data-policy="${name}"]`);
    const { count, share, regret } = runs[key];
    demo.querySelector(`.regrets .${key} output`).textContent = format.format(regret);
    demo.querySelector('.dot.' + key).style.bottom = heightPercent(regret) + '%';
    if (key === 'cure' || chart.hidden) drawBand(row.querySelector('canvas'), share);
    showCounts(row, count, time);
  }
  showCounts(chart.querySelector('.optimal'), best === 'A' ? time : 0, time);
  const bestPulls = best === 'A' ? runs.cure.count : time - runs.cure.count;
  document.getElementById('trajectory-summary').textContent =
    `CURE-UCB selects the optimal arm in ${(100 * bestPulls / time).toFixed(1)}% of rounds.`;
  chart.hidden = false;
}

if (typeof trajectories !== 'undefined') {
  for (let t = Number(budget.min); t <= budget.max; t += Number(budget.step)) {
    horizons.set(t, evaluateHorizon(t));
  }
  drawRegret();
  logScale.addEventListener('change', drawRegret);
  budget.addEventListener('input', updateDemo);
  for (const button of presets) {
    button.addEventListener('click', () => {
      budget.value = button.dataset.time;
      updateDemo();
    });
  }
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
