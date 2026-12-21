const FLAGS = { AUD:'🇦🇺', NZD:'🇳🇿', USD:'🇺🇸', EUR:'🇪🇺', GBP:'🇬🇧', CHF:'🇨🇭', JPY:'🇯🇵', HKD:'🇭🇰', CAD:'🇨🇦', XAU:'🥇', XAG:'🥈', BTC:'₿', ETH:'Ξ', SOL:'◎', AAPL:'🍎', TSLA:'⚡', NVDA:'🖥️' };
function flagFor(c) { for (const k in FLAGS) if (c.includes(k)) return FLAGS[k]; return '📊'; }
async function loadMarket(cat) {
  const map = { crypto:'/api/market/crypto', forex:'/api/market/forex', metal:'/api/market/metal', stock:'/api/market/stock', index:'/api/market/index', oil:'/api/market/stock' };
  const r = await api(map[cat] || map.forex);
  return r.map(x => ({ c: x.symbol || x.c, f: flagFor(x.symbol||x.c), p: x.price, d: x.price>100?2:5, chg: x.change, vol: x.volume||0, turn: x.volume*x.price||0, base:x.price, prev:x.price*(1-x.change/100) }));
}
let chart, series;
function buildChart(container, symbol, price) {
  if (chart) { chart.remove(); chart = null; }
  chart = LightweightCharts.createChart(container, { height: 560, layout: { textColor: '#666' }, grid: { vertLines: { color: '#f5f5f5' }, horzLines: { color: '#f5f5f5' } }, timeScale: { timeVisible: true }, rightPriceScale: { borderVisible: false } });
  series = chart.addCandlestickSeries({ upColor: '#22c55e', downColor: '#ef4444', borderVisible: false, wickUpColor: '#22c55e', wickDownColor: '#ef4444' });
  const candles = [];
  let t0 = Math.floor(Date.now() / 1000 / 60) * 60 - 200 * 60, px = price;
  for (let i = 0; i < 200; i++) {
    const o = px, c = o * (1 + (Math.random() - 0.5) * 0.0024);
    const h = Math.max(o, c) * (1 + Math.random() * 0.0006);
    const l = Math.min(o, c) * (1 - Math.random() * 0.0006);
    candles.push({ time: t0 + i * 60, open: o, high: h, low: l, close: c });
    px = c;
  }
  series.setData(candles);
  chart.timeScale().fitContent();
  return candles;
}
