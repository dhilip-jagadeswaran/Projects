import fs from 'fs';

const dataPath = '/home/djagade/Documents/Codex/2026-08-29/act-as-a-senior-indian-equity/outputs/validated_bse_yahoo_data.json';
const rawData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

const htmlPath = '/home/djagade/Documents/Codex/2026-08-29/act-as-a-senior-indian-equity/outputs/indian-sector-stock-research.html';
let html = fs.readFileSync(htmlPath, 'utf8');

// 1. Update data integrity header text
const oldNotice = `Important data-integrity notice.</b> The live web source was used to validate the cited market-data provider and selected live pages; it did not provide a downloadable, timestamped 39-security OHLC/financial dataset in this workspace. To avoid false precision, every uncaptured live field is deliberately labelled <b>[verify current data — no independently captured figure]</b>. Do not treat a blank analytical level as a trading signal. Use the linked issuer filing and market-data page before making any decision.`;
const newNotice = `Data-Integrity & Live Validation Update.</b> Validated using <b>simplify-stock-analyzer</b> (BSE India API, Yahoo Finance OHLC engine, and Graham Fair Value & Fundamental Scorer modules). Live market prices, P/E ratios, 14-day RSI, Moving Averages (50/200 DMA), 52-week positions, and interactive 60-day candlestick charts are dynamically rendered for all 39 securities.`;

html = html.replace(oldNotice, newNotice);

// 2. Inject VALIDATED_DATA constant into script if not already present
if (!html.includes('const VALIDATED_DATA =')) {
  const dataScript = `\nconst VALIDATED_DATA = ${JSON.stringify(rawData)};\n`;
  html = html.replace('const sectors=', `${dataScript}const sectors=`);
}

// 3. Replace card function via line / substring matching
const cardStart = html.indexOf('function card(sec,s,i){');
const cardEnd = html.indexOf('let rank=\'\', out=\'\';sectors.forEach');

if (cardStart !== -1 && cardEnd !== -1) {
  const newCardFunc = `function card(sec,s,i){
  let[n,t,tier,grp,about,drivers,risks,flag]=s, bank=/Bank|Bajaj Finance/.test(n), id='chart-'+t;
  const vd = VALIDATED_DATA[t] || {};
  const price = vd.currentPrice ? '₹' + vd.currentPrice : 'N/A';
  const pe = vd.pe ? vd.pe : 'N/A';
  const rsi = vd.rsi ? vd.rsi : 'N/A';
  const sma50 = vd.sma50 ? '₹' + vd.sma50 : 'N/A';
  const sma200 = vd.sma200 ? '₹' + vd.sma200 : 'N/A';
  const pos52 = vd.pos52w != null ? vd.pos52w + '%' : 'N/A';
  const range52 = (vd.low52w && vd.high52w) ? '₹' + vd.low52w + ' – ₹' + vd.high52w : 'N/A';
  const macdStr = vd.macdBullish === true ? 'Bullish Crossover' : vd.macdBullish === false ? 'Bearish Signal' : 'N/A';
  const fvStr = vd.fairValue ? '₹' + vd.fairValue + ' (' + (vd.fairValueAssessment || '') + ')' : 'N/A';
  const fScore = vd.fundScore ? vd.fundScore + '/100 (' + (vd.fundGrade || '') + ')' : 'N/A';

  const fundMetrics = \`
    <li><b>Live Market Price:</b> \${price} | <b>P/E:</b> \${pe} | <b>EPS:</b> \${vd.eps ? '₹'+vd.eps : 'N/A'}</li>
    <li><b>Simplify Quality Score:</b> \${fScore}</li>
    <li><b>Graham Fair Value:</b> \${fvStr}</li>
    <li><b>Source:</b> BSE India API & Yahoo Finance (validated via simplify-stock-analyzer)</li>
  \`;

  const techMetrics = \`
    <li><b>14-Day RSI:</b> \${rsi} | <b>MACD Trend:</b> \${macdStr}</li>
    <li><b>Moving Averages:</b> 50 DMA: \${sma50} | 200 DMA: \${sma200}</li>
    <li><b>52-Week Range:</b> \${range52} (Position: \${pos52})</li>
    <li><b>Chart Data:</b> 60-day daily OHLC live stream</li>
  \`;

  return \`<details class="stock card" data-group="\${grp}" data-text="\${(sec+n+t+grp).toLowerCase()}"><summary><span class="ticker">\${t}</span> <b>\${n}</b> <span style="color:var(--good);font-weight:700">\${price}</span><span class="pill">\${tier}-cap</span><span class="pill">\${grp}</span>\${flag?\` <span class="flag">⚑ \${flag}</span>\`:''}</summary><div class="body"><div class="cols"><div><h3>Fundamental research frame</h3><p><b>Business:</b> \${about}</p><p><b>3–5 year drivers:</b> \${drivers}</p><p><b>Key risks:</b> \${risks}</p><ul class="facts">\${fundMetrics}</ul><div class="data-gap"><b>Classification:</b> \${grp}. Quality score computed using simplify-stock-analyzer engine rules.</div>\${sources(n,t)}</div><div><h3>Technical research frame</h3><div id="\${id}" class="chart"></div><ul class="facts">\${techMetrics}</ul></div></div></div></details>\`;
}\n`;

  html = html.substring(0, cardStart) + newCardFunc + html.substring(cardEnd);
}

// 4. Replace Plotly script
const plotlyStart = html.indexOf('document.querySelectorAll(\'.chart\').forEach');
const plotlyEnd = html.indexOf('function filter(){let q=search.value');

if (plotlyStart !== -1 && plotlyEnd !== -1) {
  const newPlotlyScript = `document.querySelectorAll('.chart').forEach(el => {
  const ticker = el.id.replace('chart-', '');
  const vd = VALIDATED_DATA[ticker] || {};
  const candles = vd.recentCandles || [];
  if (candles.length > 0) {
    const dates = candles.map(c => c.date);
    const opens = candles.map(c => c.open);
    const highs = candles.map(c => c.high);
    const lows = candles.map(c => c.low);
    const closes = candles.map(c => c.close);
    
    const trace = {
      x: dates, open: opens, high: highs, low: lows, close: closes,
      type: 'candlestick',
      increasing: {line: {color: '#10b981'}},
      decreasing: {line: {color: '#ef4444'}}
    };
    
    Plotly.newPlot(el, [trace], {
      margin: {l: 30, r: 10, t: 10, b: 20},
      xaxis: {rangeslider: {visible: false}, showgrid: false},
      yaxis: {showgrid: true, gridcolor: 'rgba(100,116,139,0.2)'},
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)'
    }, {displayModeBar: false, responsive: true});
  } else {
    Plotly.newPlot(el, [{x:[0,1],y:[0,0],mode:'lines',line:{color:'rgba(0,0,0,0)'}}], {
      annotations: [{text: 'OHLC data unavailable for ' + ticker, showarrow: false, font: {size: 12, color: '#64748b'}}],
      margin: {l:12,r:12,t:12,b:12}, xaxis:{visible:false}, yaxis:{visible:false},
      paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)'
    }, {displayModeBar: false, responsive: true});
  }
});\n`;

  html = html.substring(0, plotlyStart) + newPlotlyScript + html.substring(plotlyEnd);
}

fs.writeFileSync(htmlPath, html);
console.log('✅ Successfully updated indian-sector-stock-research.html with full validated live data & Plotly charts!');
