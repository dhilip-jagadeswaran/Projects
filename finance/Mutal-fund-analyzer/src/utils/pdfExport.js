/**
 * Native Vector Tabulated PDF Export utility for FundLens
 * Generates a crisp, selectable-text, properly tabulated A4 PDF factsheet using jsPDF (no screenshots).
 */

function toPdfAscii(str) {
  return String(str ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatMetricCell(row, value) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) {
    return 'N/A';
  }
  const num = Number(value);
  if (row.formatFn) return toPdfAscii(row.formatFn(num));
  const prefix = toPdfAscii(row.prefix || '');
  const unit = toPdfAscii(row.unit || '');
  const NO_PLUS_KEYS = new Set(['volatility', 'volatility3Y', 'maxDrawdown', 'currentDrawdown', 'positiveMonthsPct', 'expenseRatio']);
  const sign = !prefix && row.unit === '%' && !row.noHighlight && !NO_PLUS_KEYS.has(row.key) && num > 0 ? '+' : '';
  return `${prefix}${sign}${num.toFixed(2)}${unit}`;
}

/**
 * Export a structured, tabulated Fund Comparison PDF report.
 * @param {Object} payload
 * @param {Array} payload.funds
 * @param {Array} payload.metricRows
 * @param {Object} [payload.attractivenessScores]
 * @param {string} [payload.title]
 * @param {string} [payload.subtitle]
 * @param {string} [payload.filename]
 */
export async function exportToPDF({
  funds = [],
  metricRows = [],
  attractivenessScores = {},
  title = 'Fund Comparison Report',
  subtitle = '',
  filename = 'fundlens-report.pdf',
} = {}) {
  if (!Array.isArray(funds) || funds.length === 0) {
    throw new Error('No funds selected for PDF export');
  }

  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });

  const pageW = 210;
  const pageH = 297;
  const margin = 12;
  const contentW = pageW - margin * 2;
  const footerH = 12;
  const maxY = pageH - margin - footerH;

  let y = margin;

  const drawPageHeader = (isContinuation = false) => {
    doc.setFillColor(15, 23, 42); // Slate-900 header bar
    doc.rect(0, 0, pageW, isContinuation ? 16 : 26, 'F');
    doc.setFillColor(245, 158, 11); // Amber accent strip
    doc.rect(0, isContinuation ? 16 : 26, pageW, 1.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isContinuation ? 11 : 15);
    doc.setTextColor(245, 158, 11);
    doc.text('FundLens', margin, isContinuation ? 10.5 : 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isContinuation ? 8.5 : 10);
    doc.setTextColor(241, 245, 249);
    doc.text(toPdfAscii(title), isContinuation ? margin + 24 : margin, isContinuation ? 10.5 : 18);

    const dateText = `Generated: ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(dateText, pageW - margin, isContinuation ? 10.5 : 11, { align: 'right' });

    if (!isContinuation && subtitle) {
      const subLines = doc.splitTextToSize(toPdfAscii(subtitle), contentW * 0.6);
      doc.setFontSize(7.5);
      doc.text(subLines.slice(0, 2), pageW - margin, 17.5, { align: 'right' });
    }

    y = isContinuation ? 22 : 33;
  };

  const ensureSpace = (neededH, onPageBreak) => {
    if (y + neededH > maxY) {
      doc.addPage();
      drawPageHeader(true);
      if (onPageBreak) onPageBreak();
    }
  };

  drawPageHeader(false);

  // ─── 1. Fund Overview Table ────────────────────────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Selected Funds Overview', margin, y);
  y += 4;

  const overviewCols = [
    { label: 'Code', w: 18, align: 'left' },
    { label: 'Scheme Name', w: 66, align: 'left' },
    { label: 'Fund House', w: 38, align: 'left' },
    { label: 'Category', w: 38, align: 'left' },
    { label: 'NAV / Score', w: 26, align: 'right' },
  ];

  const drawOverviewHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y + 7, margin + contentW, y + 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    let x = margin;
    overviewCols.forEach(c => {
      const tx = c.align === 'right' ? x + c.w - 2 : x + 2;
      doc.text(c.label, tx, y + 4.8, { align: c.align });
      x += c.w;
    });
    y += 7;
  };

  drawOverviewHeader();

  funds.forEach((f, idx) => {
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    const nameLines = doc.splitTextToSize(toPdfAscii(f.meta?.scheme_name || `Scheme ${f.code}`), overviewCols[1].w - 5);
    doc.setFont('helvetica', 'normal');
    const houseLines = doc.splitTextToSize(toPdfAscii(f.meta?.fund_house || 'N/A'), overviewCols[2].w - 5);
    const catLines = doc.splitTextToSize(toPdfAscii(f.meta?.scheme_category || 'N/A'), overviewCols[3].w - 5);
    const lineCount = Math.max(nameLines.length, houseLines.length, catLines.length, 1);
    const rowH = Math.max(7.5, lineCount * 3.8 + 3);

    ensureSpace(rowH, drawOverviewHeader);

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentW, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowH, margin + contentW, y + rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);

    let x = margin;
    doc.text(String(f.code), x + 2, y + 4.8);
    x += overviewCols[0].w;

    doc.setFont('helvetica', 'bold');
    doc.text(nameLines, x + 2, y + 4.5);
    x += overviewCols[1].w;

    doc.setFont('helvetica', 'normal');
    doc.text(houseLines, x + 2, y + 4.5);
    x += overviewCols[2].w;

    doc.text(catLines, x + 2, y + 4.5);
    x += overviewCols[3].w;

    const navVal = f.metrics?.latestNAV != null ? `Rs.${Number(f.metrics.latestNAV).toFixed(2)}` : 'N/A';
    const scoreVal = attractivenessScores?.[f.code] != null ? `${attractivenessScores[f.code]}/5` : '-';
    doc.text(`${navVal} (${scoreVal})`, x + overviewCols[4].w - 2, y + 4.8, { align: 'right' });

    y += rowH;
  });

  y += 8;

  // ─── 2. Metrics Comparison Table ───────────────────────────────────────────
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Quantitative Metrics Comparison', margin, y);
  y += 4;

  const metricColW = 54;
  const fundColW = (contentW - metricColW) / funds.length;

  const fundShortNames = funds.map(f => {
    const clean = toPdfAscii(f.meta?.scheme_name || `Fund ${f.code}`);
    return doc.splitTextToSize(clean, fundColW - 4).slice(0, 2);
  });
  const headerH = Math.max(9, ...fundShortNames.map(lines => lines.length * 3.6 + 3.5));

  const drawMetricsHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentW, headerH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(248, 250, 252);
    doc.text('Metric', margin + 2.5, y + 5.2);

    funds.forEach((_f, fi) => {
      const colRight = margin + metricColW + (fi + 1) * fundColW - 2.5;
      doc.text(fundShortNames[fi], colRight, y + 4.5, { align: 'right' });
    });
    y += headerH;
  };

  drawMetricsHeader();

  // Optional FundLens Score row at top of metrics table
  if (funds.length >= 2 && Object.keys(attractivenessScores || {}).length > 0) {
    const bestScore = Math.max(...funds.map(f => attractivenessScores[f.code] ?? -Infinity));
    doc.setFillColor(254, 243, 199); // subtle amber tint
    doc.rect(margin, y, contentW, 7.2, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 7.2, margin + contentW, y + 7.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(146, 64, 14);
    doc.text('FundLens Attractiveness (out of 5)', margin + 2.5, y + 4.9);

    funds.forEach((f, fi) => {
      const s = attractivenessScores[f.code];
      const isBest = s != null && s === bestScore;
      doc.setFont('helvetica', isBest ? 'bold' : 'normal');
      doc.setTextColor(isBest ? 5 : 30, isBest ? 150 : 41, isBest ? 105 : 59);
      doc.text(s != null ? `${s} / 5` : 'N/A', margin + metricColW + (fi + 1) * fundColW - 2.5, y + 4.9, { align: 'right' });
    });
    y += 7.2;
  }

  let dataRowIdx = 0;
  for (const row of metricRows) {
    if (row.section) {
      ensureSpace(14, drawMetricsHeader);
      doc.setFillColor(226, 232, 240);
      doc.rect(margin, y, contentW, 6.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);
      doc.text(toPdfAscii(row.section), margin + 2.5, y + 4.5);
      y += 6.5;
      dataRowIdx = 0;
      continue;
    }

    const rowH = 6.6;
    ensureSpace(rowH, drawMetricsHeader);

    if (dataRowIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentW, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowH, margin + contentW, y + rowH);

    // Determine best value across funds
    const vals = funds.map(f => {
      const v = f.metrics?.[row.key];
      return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
    });
    const validVals = vals.filter(v => v !== null);
    let bestVal = null;
    if (!row.noHighlight && validVals.length >= 2) {
      bestVal = row.lowerBetter ? Math.min(...validVals) : Math.max(...validVals);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(51, 65, 85);
    doc.text(toPdfAscii(row.label), margin + 2.5, y + 4.5);

    funds.forEach((f, fi) => {
      const val = vals[fi];
      const text = formatMetricCell(row, val);
      const isBest = bestVal !== null && val === bestVal;
      doc.setFont('helvetica', isBest ? 'bold' : 'normal');
      if (isBest) {
        doc.setTextColor(5, 150, 105); // Emerald-600
      } else {
        doc.setTextColor(30, 41, 59);
      }
      doc.text(text, margin + metricColW + (fi + 1) * fundColW - 2.5, y + 4.5, { align: 'right' });
    });

    y += rowH;
    dataRowIdx++;
  }

  // ─── 3. Top Holdings Summary (if available) ────────────────────────────────
  const fundsWithHoldings = funds.filter(f => Array.isArray(f.growwInfo?.holdings) && f.growwInfo.holdings.length > 0);
  if (fundsWithHoldings.length > 0) {
    y += 8;
    ensureSpace(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('3. Top Portfolio Holdings (Top 5 per Fund)', margin, y);
    y += 5;

    for (const f of fundsWithHoldings) {
      const top5 = f.growwInfo.holdings.slice(0, 5);
      const blockH = 7 + top5.length * 5.2 + 3;
      ensureSpace(blockH);

      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, contentW, 6.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(toPdfAscii(f.meta?.scheme_name || `Scheme ${f.code}`), margin + 2.5, y + 4.5);
      y += 6.5;

      top5.forEach((h, hi) => {
        if (hi % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(margin, y, contentW, 5.2, 'F');
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(51, 65, 85);
        doc.text(toPdfAscii(h.name || 'N/A'), margin + 3, y + 3.7);
        doc.text(toPdfAscii(h.sector || '-'), margin + 105, y + 3.7);
        const pct = Number.isFinite(Number(h.pct)) ? `${Number(h.pct).toFixed(2)}%` : 'N/A';
        doc.text(pct, margin + contentW - 3, y + 3.7, { align: 'right' });
        y += 5.2;
      });
      y += 3;
    }
  }

  // ─── Stamp Footers on All Pages ────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = pageH - 8;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, footerY - 4, pageW - margin, footerY - 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'FundLens - Educational mutual fund analysis. Not SEBI-registered investment advice. Past performance does not guarantee future returns.',
      margin,
      footerY
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, footerY, { align: 'right' });
  }

  const safeFilename = String(filename || 'fundlens-report.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  doc.save(safeFilename);
}
