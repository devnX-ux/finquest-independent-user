/* ═══════════════════════════════════════════
   FINQUEST — DATA PROCESSING ENGINE
   Prepares analytics for the story canvas.
   Dashboard rendering removed — visuals live
   entirely in story.js.
   ═══════════════════════════════════════════ */

const CAT_COLORS = {
  PEER_TRANSFERS: '#e8694a',
  FOOD_DELIVERY:  '#f0603a',
  GROCERIES:      '#4a9eff',
  TRANSPORT:      '#e67e22',
  SUBSCRIPTIONS:  '#3498db',
  ENTERTAINMENT:  '#c39bd3',
  SHOPPING:       '#9b59b6',
  UTILITIES:      '#1abc9c',
  RENT:           '#e74c3c',
  HEALTHCARE:     '#95a5a6',
  FAST_FOOD:      '#e8694a',
  COFFEE_SHOPS:   '#d4890a',
  OTHER:          '#607d8b',
};

function processRawData(raw) {
  const txns   = raw.transactions || [];
  const debits = txns.filter(t => !t.isCredit);
  const totalIncome = txns.filter(t => t.isCredit).reduce((s, t) => s + t.amount, 0);
  const totalSpent  = debits.reduce((s, t) => s + t.amount, 0);

  // Group by category
  const catMap = {};
  debits.forEach(t => {
    const c = t.category || 'OTHER';
    catMap[c] = (catMap[c] || 0) + t.amount;
  });
  const categories = Object.entries(catMap)
    .map(([name, amount]) => ({
      name:   name.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase()),
      rawName: name,
      amount: Math.round(amount),
      color:  CAT_COLORS[name] || CAT_COLORS.OTHER,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Cash flow by month
  const flowMap = {};
  txns.forEach(t => {
    const m = (t.date || '').split(/[-/ ]/)[0] || 'Unknown';
    if (!flowMap[m]) flowMap[m] = { income: 0, expense: 0 };
    if (t.isCredit) flowMap[m].income  += t.amount;
    else            flowMap[m].expense += t.amount;
  });
  const cashFlow = Object.entries(flowMap).map(([month, d]) => ({
    month,
    income:  Math.round(d.income),
    expense: Math.round(d.expense),
  }));

  // Discretionary leakage
  const leakageCats = ['FOOD_DELIVERY','SUBSCRIPTIONS','ENTERTAINMENT','SHOPPING','FAST_FOOD','COFFEE_SHOPS','CONVENIENCE'];
  const leakTxns = debits.filter(t => leakageCats.includes(t.category));
  const months   = cashFlow.length || 1;
  const redirectablePerMonth = Math.round(leakTxns.reduce((s, t) => s + t.amount, 0) / months);

  // Top leakage items (for bubble field fallback)
  const leakage = leakTxns
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10)
    .map(t => ({ label: t.description, amount: Math.round(t.amount), category: t.category }));

  const topCat = categories[0]?.name || 'Unknown';
  const saved  = totalIncome - totalSpent;

  return {
    period: `${raw.periodStart || ''} – ${raw.periodEnd || ''}`.trim().replace(/^–|–$/, '').trim(),
    totalIncome:          Math.round(totalIncome),
    totalSpent:           Math.round(totalSpent),
    saved:                Math.round(saved),
    dailyAvg:             Math.round(totalSpent / (months * 30)),
    categories,
    cashFlow,
    leakage,
    redirectablePerMonth,
  };
}

/* ── Public API ── */
window.prepAnalysisData = function(rawResponse) {
  const d = processRawData(rawResponse);
  window.DATA = d;
  console.log('📊 Analytics ready:', d.totalSpent, 'spent,', d.redirectablePerMonth, 'monthly leakage');
  return d;
};

/* No-op — dashboard removed, story canvas handles visuals */
window.runAnalysis = function() {};
