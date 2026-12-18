const budget = document.getElementById('budget');
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const demo = document.getElementById('demo');
const chart = document.getElementById('trajectories');
const presets = demo.querySelectorAll('[data-time]');
const rows = chart.querySelectorAll('[data-policy]');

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

function showTrajectories(time, best) {
  for (const row of rows) {
    const adaptive = row.dataset.policy === 'CURE-UCB';
    const run = trajectories[adaptive ? time : row.dataset.policy];
    if (adaptive || chart.hidden) drawBand(row.querySelector('canvas'), run.share);
    showCounts(row, run.a[time / 1000 - 1], time);
  }
  showCounts(chart.querySelector('.optimal'), best === 'A' ? time : 0, time);
  const a = trajectories[time].a[time / 1000 - 1];
  const percent = (100 * (best === 'A' ? a : time - a) / time).toFixed(1);
  document.getElementById('trajectory-summary').textContent =
    `CURE-UCB selects the optimal arm in ${percent}% of rounds.`;
  chart.hidden = false;
}

function compareArms() {
  const time = budget.valueAsNumber;
  const risingPulls = Math.min(time, 20000);
  // Sum min(n / 20000, 1) from n = 1 through the chosen horizon.
  const a = 0.4 * time;
  const b = risingPulls * (risingPulls + 1) / 40000 + (time - risingPulls);
  const best = a > b ? 'A' : 'B';
  demo.dataset.best = best;
  demo.style.setProperty('--end', (100 * time / budget.max) + '%');
  for (const button of presets) {
    button.setAttribute('aria-pressed', Number(button.dataset.time) === time);
  }
  document.getElementById('rounds').textContent = format.format(time);
  for (const [arm, total] of [['a', a], ['b', b]]) {
    document.getElementById('total-' + arm).textContent = format.format(total);
    document.getElementById('dot-' + arm).style.bottom = (100 * total / 20000) + '%';
  }
  document.getElementById('winner').textContent =
    'Arm ' + best + ' is optimal and earns ' + format.format(Math.abs(a - b)) + ' more in total.';
  if (typeof trajectories !== 'undefined') showTrajectories(time, best);
}

compareArms();
budget.addEventListener('input', compareArms);
for (const button of presets) {
  button.addEventListener('click', () => {
    budget.value = button.dataset.time;
    compareArms();
  });
}
demo.hidden = false;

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
