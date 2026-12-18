const budget = document.getElementById('budget');
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });

function compareArms() {
  const time = budget.valueAsNumber;
  const risingPulls = Math.min(time, 20000);
  // Sum min(n / 20000, 1) from n = 1 through the chosen horizon.
  const a = 0.4 * time;
  const b = risingPulls * (risingPulls + 1) / 40000 + (time - risingPulls);
  document.getElementById('rounds').textContent = format.format(time);
  for (const [arm, total] of [['a', a], ['b', b]]) {
    document.getElementById('total-' + arm).textContent = format.format(total);
    document.getElementById('bar-' + arm).style.width = (100 * total / Math.max(a, b)) + '%';
  }
  document.getElementById('winner').textContent =
    'Arm ' + (a > b ? 'A' : 'B') + ' earns ' + format.format(Math.abs(a - b)) + ' more in total.';
}

compareArms();
budget.addEventListener('input', compareArms);
document.getElementById('demo').hidden = false;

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
