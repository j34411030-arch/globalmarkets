const FLAGS = {
  AUD:'🇦🇺', NZD:'🇳🇿', USD:'🇺🇸', EUR:'🇪🇺', GBP:'🇬🇧',
  CHF:'🇨🇭', JPY:'🇯🇵', HKD:'🇭🇰', CAD:'🇨🇦',
  XAU:'🥇', XAG:'🥈', BTC:'₿', ETH:'Ξ', SOL:'◎',
  AAPL:'🍎', TSLA:'⚡', NVDA:'🖥️', WTI:'🛢️', BRENT:'🛢️'
};

function flagFor(c) {
  for (const k in FLAGS) if (c.includes(k)) return FLAGS[k];
  return '📊';
}

const FALLBACK_DATA = {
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
    { c:'AUDJPY', f:'🇦🇺', p:104.78, d:3, chg:0.55, vol:5400, turn:565812, base:104.78, prev:104.20 },
    { c:'NZDJPY', f:'🇳🇿', p:86.686, d:3, chg:0.46, vol:3200, turn:277395, base:86.686, prev:86.289 },
    { c:'AUDCHF', f:'🇦🇺', p:0.56186, d:5, chg:0.39, vol:2100, turn:1179906, base:0.56186, prev:0.55967 },
    { c:'EURUSD', f:'🇪🇺', p:1.0701, d:5, chg:0.347, vol:8500, turn:9095850, base:1.0701, prev:1.0664 },
    { c:'AUDUSD', f:'🇦🇺', p:0.6481, d:5, chg:0.325, vol:5400, turn:3499740, base:0.6481, prev:0.6460 },
    { c:'GBPUSD', f:'🇬🇧', p:1.2634, d:5, chg:-0.08, vol:7200, turn:9096480, base:1.2634, prev:1.2644 },
    { c:'NZDUSD', f:'🇳🇿', p:0.53616, d:5, chg:0.311, vol:3200, turn:1715712, base:0.53616, prev:0.53450 },
    { c:'EURNZD', f:'🇪🇺', p:1.99544, d:5, chg:0.18, vol:2800, turn:5587232, base:1.99544, prev:1.99185 },
    { c:'USDHKD', f:'🇭🇰', p:7.83143, d:5, chg:-0.04, vol:2100, turn:16446003, base:7.83143, prev:7.83456 },
    { c:'USDCAD', f:'🇨🇦', p:1.4401, d:5, chg:-0.19, vol:6100, turn:8784610, base:1.4401, prev:1.4428 },
    { c:'USDCHF', f:'🇨🇭', p:0.86697, d:5, chg:-0.164, vol:4800, turn:4161456, base:0.86697, prev:0.86839 },
    { c:'CADCHF', f:'🇨🇦', p:0.60138, d:5, chg:-0.14, vol:1800, turn:1082484, base:0.60138, prev:0.60222 },
    { c:'GBPAUD', f:'🇬🇧', p:1.97242, d:5, chg:-0.2, vol:2400, turn:4733808, base:1.97242, prev:1.97636 },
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
  oil: [
    { c:'WTI', f:'🛢️', p:71.42, d:2, chg:0.85, vol:450000, turn:32139000, base:71.42, prev:70.82 },
    { c:'BRENT', f:'🛢️', p:74.10, d:2, chg:-0.32, vol:380000, turn:28158000, base:74.10, prev:74.34 },
    { c:'NATGAS', f:'🔥', p:2.85, d:3, chg:1.42, vol:520000, turn:1482000, base:2.85, prev:2.81 },
  ],
  index: [
    { c:'US500', f:'📊', p:6052.3, d:1, chg:0.18, vol:0, turn:0, base:6052.3, prev:6041.41 },
    { c:'NAS100', f:'📈', p:21540, d:1, chg:0.42, vol:0, turn:0, base:21540, prev:21450.0 },
    { c:'GER40', f:'🇩🇪', p:19250, d:1, chg:-0.11, vol:0, turn:0, base:19250, prev:19271.2 },
  ],
};

async function loadMarket(cat) {
 async function loadMarket(cat) {
  const map = {
    crypto:'/api/market/crypto',
    forex:'/api/market/forex',
    metal:'/api/market/metal',
    stock:'/api/market/stock',
    index:'/api/market/index',
    oil:'/api/market/oil'
  };
  
  try {
    const r = await api(map[cat] || map.forex);
    if (!Array.isArray(r) || r.length === 0) {
      console.warn('Empty data for', cat);
      return FALLBACK_DATA[cat] || FALLBACK_DATA.forex;
    }
    return r.map(x => ({
      c: x.symbol || x.c,
      f: flagFor(x.symbol || x.c),
      p: x.price,
      d: x.price > 100 ? 2 : (x.price > 10 ? 3 : 5),
      chg: x.change,
      vol: x.volume || 0,
      turn: (x.volume || 0) * x.price || 0,
      base: x.price,
      prev: x.price * (1 - x.change / 100)
    }));
  } catch (e) {
    console.error('API failed for', cat, e);
    return FALLBACK_DATA[cat] || FALLBACK_DATA.forex;
  }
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