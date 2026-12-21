const FLAGS = { AUD:'🇦🇺', NZD:'🇳🇿', USD:'🇺🇸', EUR:'🇪🇺', GBP:'🇬🇧', CHF:'🇨🇭', JPY:'🇯🇵', HKD:'🇭🇰', CAD:'🇨🇦', XAU:'🥇', XAG:'🥈', BTC:'₿', ETH:'Ξ', SOL:'◎', AAPL:'🍎', TSLA:'⚡', NVDA:'🖥️' };

function flagFor(c) {
  for (const k in FLAGS) if (c.includes(k)) return FLAGS[k];
  return '📊';
}

async function loadMarket(cat) {
  const map = {
    crypto: '/api/market/crypto',
    forex: '/api/market/forex',
    metal: '/api/market/metal',
    stock: '/api/market/stock',
    index: '/api/market/index',
    oil: '/api/market/stock'
  };
  try {
    const r = await api(map[cat] || map.forex);
    if (!Array.isArray(r) || r.length === 0) {
      console.warn('Empty market data for', cat);
      return getFallbackData(cat);
    }
    return r.map(x => ({
      c: x.symbol || x.c,
      f: flagFor(x.symbol || x.c),
      p: x.price,
      d: x.price > 100 ? 2 : 5,
      chg: x.change,
      vol: x.volume || 0,
      turn: (x.volume || 0) * x.price || 0,
      base: x.price,
      prev: x.price * (1 - x.change / 100)
    }));
  } catch (e) {
    console.error('Market API failed:', cat, e);
    return getFallbackData(cat);
  }
}

// Fallback data when APIs fail
function getFallbackData(cat) {
  const fallbacks = {
    crypto: [
      { c:'BTCUSDT', f:'₿', p:97450, d:2, chg:1.2, vol:12500, turn:1218125000, base:97450, prev:96293 },
      { c:'ETHUSDT', f:'Ξ', p:3410, d:2, chg:0.8, vol:45000, turn:153450000, base:3410, prev:3383 },
      { c:'SOLUSDT', f:'◎', p:212.4, d:2, chg:-0.5, vol:89000, turn:18903600, base:212.4, prev:213.46 },
      { c:'BNBUSDT', f:'🟡', p:685.2, d:2, chg:0.3, vol:12000, turn:8222400, base:685.2, prev:683.14 },
      { c:'XRPUSDT', f:'✕', p:2.41, d:4, chg:2.1, vol:320000, turn:771200, base:2.41, prev:2.36 },
      { c:'DOGEUSDT', f:'🐕', p:0.328, d:4, chg:-1.2, vol:1200000, turn:393600, base:0.328, prev:0.332 },
      { c:'ADAUSDT', f:'🔵', p:0.985, d:4, chg:0.6, vol:280000, turn:275800, base:0.985, prev:0.979 },
    ],
    forex: [
      { c:'EURUSD', f:'🇪🇺', p:1.0412, d:5, chg:0.12, vol:8500, turn:8850200, base:1.0412, prev:1.0399 },
      { c:'GBPUSD', f:'🇬🇧', p:1.2634, d:5, chg:-0.08, vol:7200, turn:9096480, base:1.2634, prev:1.2644 },
      { c:'AUDUSD', f:'🇦🇺', p:0.6472, d:5, chg:0.31, vol:5400, turn:3494880, base:0.6472, prev:0.6452 },
      { c:'NZDUSD', f:'🇳🇿', p:0.5358, d:5, chg:0.14, vol:3200, turn:1714560, base:0.5358, prev:0.5350 },
      { c:'USDCAD', f:'🇨🇦', p:1.4401, d:5, chg:-0.19, vol:6100, turn:8784610, base:1.4401, prev:1.4428 },
      { c:'USDCHF', f:'🇨🇭', p:0.9012, d:5, chg:0.05, vol:4800, turn:4325760, base:0.9012, prev:0.9007 },
      { c:'USDJPY', f:'🇯🇵', p:157.23, d:3, chg:0.22, vol:9200, turn:1446516000, base:157.23, prev:156.88 },
      { c:'USDHKD', f:'🇭🇰', p:7.8336, d:4, chg:-0.02, vol:2100, turn:16450560, base:7.8336, prev:7.8352 },
    ],
    metal: [
      { c:'XAUUSD', f:'🥇', p:3659.20, d:2, chg:0.06, vol:223540, turn:817987768, base:3659.20, prev:3657.00 },
      { c:'XAGUSD', f:'🥈', p:41.23, d:2, chg:0.12, vol:98400, turn:4057032, base:41.23, prev:41.18 },
    ],
    stock: [
      { c:'AAPL', f:'🍎', p:245.12, d:2, chg:0.34, vol:54000000, turn:13236480000, base:245.12, prev:244.29 },
      { c:'TSLA', f:'⚡', p:340.80, d:2, chg:-0.52, vol:82000000, turn:27945600000, base:340.80, prev:342.58 },
      { c:'NVDA', f:'🖥️', p:138.50, d:2, chg:1.20, vol:120000000, turn:16620000000, base:138.50, prev:136.86 },
    ],
    index: [
      { c:'US500', f:'📊', p:6052.3, d:1, chg:0.18, vol:0, turn:0, base:6052.3, prev:6041.41 },
      { c:'NAS100', f:'📈', p:21540, d:1, chg:0.42, vol:0, turn:0, base:21540, prev:21450.0 },
      { c:'GER40', f:'🇩🇪', p:19250, d:1, chg:-0.11, vol:0, turn:0, base:19250, prev:19271.2 },
    ],
  };
  return fallbacks[cat] || fallbacks.forex;
}

let chart, series;
function buildChart(container, symbol, price) {
  if (chart) { chart.remove(); chart = null; }
  chart = LightweightCharts.createChart(container, {
    height: 560,
    layout: { textColor: '#666' },
    grid: { vertLines: { color: '#f5f5f5' }, horzLines: { color: '#f5f5f5' } },
    timeScale: { timeVisible: true },
    rightPriceScale: { borderVisible: false }
  });
  series = chart.addCandlestickSeries({
    upColor: '#22c55e', downColor: '#ef4444',
    borderVisible: false, wickUpColor: '#22c55e', wickDownColor: '#ef4444'
  });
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