/**
 * PDF Export utility for FundLens
 * Captures a DOM element as a high-quality PDF with branded header/footer.
 */

/**
 * Export a DOM element as a branded PDF.
 * @param {HTMLElement} element — The DOM element to capture
 * @param {Object} options
 * @param {string} options.title — PDF title (e.g., "Fund Comparison Report")
 * @param {string} [options.subtitle] — Optional subtitle (e.g., fund names)
 * @param {string} [options.filename] — Output filename
 * @returns {Promise<void>}
 */
export async function exportToPDF(element, { title = 'FundLens Report', subtitle = '', filename = 'fundlens-report.pdf' } = {}) {
  if (!element) throw new Error('No element provided for PDF export');

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  // Temporarily add a class for print-friendly styling
  element.classList.add('pdf-export-mode');

  try {
    // Capture the element at 1.5x for crisp text without huge file sizes
    const canvas = await html2canvas(element, {
      scale: 1.5,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#0a0a10',
      logging: false,
      windowWidth: element.scrollWidth,
      // Fix: Tailwind v4 uses oklab()/oklch()/color-mix() colors that html2canvas can't parse.
      // Solution: convert any modern CSS color expression to rgba() via Canvas 2D, inline computed styles, and strip stylesheets.
      onclone: (_doc, clonedEl) => {
        const probeCanvas = document.createElement('canvas');
        probeCanvas.width = 1;
        probeCanvas.height = 1;
        const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
        const colorCache = new Map();

        const toRgba = (colorExpr) => {
          if (!colorExpr) return colorExpr;
          if (colorCache.has(colorExpr)) return colorCache.get(colorExpr);
          let resolved = 'rgba(0, 0, 0, 0)';
          if (probeCtx) {
            try {
              probeCtx.clearRect(0, 0, 1, 1);
              probeCtx.fillStyle = 'rgba(0, 0, 0, 0)';
              probeCtx.fillStyle = colorExpr;
              probeCtx.fillRect(0, 0, 1, 1);
              const [r, g, b, a] = probeCtx.getImageData(0, 0, 1, 1).data;
              resolved = a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
            } catch { /* fallback to transparent */ }
          }
          colorCache.set(colorExpr, resolved);
          return resolved;
        };

        const UNSUPPORTED_START = /(?:oklab|oklch|lab|lch|color-mix|color)\(/gi;
        const sanitizeColorValue = (val) => {
          if (!val || typeof val !== 'string') return val;
          if (!/(oklab|oklch|lab|lch|color-mix|color\()/i.test(val)) return val;
          let out = '';
          let i = 0;
          UNSUPPORTED_START.lastIndex = 0;
          while (i < val.length) {
            UNSUPPORTED_START.lastIndex = i;
            const m = UNSUPPORTED_START.exec(val);
            if (!m) {
              out += val.slice(i);
              break;
            }
            out += val.slice(i, m.index);
            let depth = 1;
            let j = m.index + m[0].length;
            while (j < val.length && depth > 0) {
              if (val[j] === '(') depth++;
              else if (val[j] === ')') depth--;
              j++;
            }
            const expr = val.slice(m.index, j);
            out += depth === 0 ? toRgba(expr) : expr;
            i = j;
          }
          return out;
        };

        const COLOR_PROPS = [
          'color', 'background-color', 'border-color',
          'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
          'outline-color', 'text-decoration-color', 'fill', 'stroke',
        ];
        const LAYOUT_PROPS = [
          'font-size', 'font-weight', 'font-family', 'line-height', 'letter-spacing',
          'padding', 'margin', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
          'display', 'flex-direction', 'align-items', 'justify-content', 'gap',
          'border-width', 'border-style', 'border-radius',
          'opacity', 'overflow', 'text-align', 'white-space',
          'position', 'top', 'right', 'bottom', 'left',
          'box-shadow', 'background', 'background-image',
        ];
        const ALL_PROPS = [...COLOR_PROPS, ...LAYOUT_PROPS];

        // Walk all elements and bake sanitized computed styles inline
        const all = clonedEl.querySelectorAll('*');
        const walkList = [clonedEl, ...all];
        walkList.forEach(el => {
          try {
            const cs = getComputedStyle(el);
            ALL_PROPS.forEach(prop => {
              try {
                const rawVal = cs.getPropertyValue(prop);
                if (!rawVal) return;
                const safeVal = sanitizeColorValue(rawVal);
                el.style.setProperty(prop, safeVal, 'important');
              } catch { /* skip unsupported */ }
            });
            // Sanitize inline SVG attributes too
            ['fill', 'stroke', 'stop-color'].forEach(attr => {
              const attrVal = el.getAttribute?.(attr);
              if (attrVal) {
                const safeAttr = sanitizeColorValue(attrVal);
                if (safeAttr !== attrVal) el.setAttribute(attr, safeAttr);
              }
            });
            // Kill transforms and backdrop-filter which render poorly in html2canvas
            el.style.setProperty('transform', 'none', 'important');
            el.style.setProperty('backdrop-filter', 'none', 'important');
            el.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
          } catch { /* skip */ }
        });

        // Remove all stylesheets so html2canvas never parses oklab() rules
        const doc = clonedEl.ownerDocument;
        doc.querySelectorAll('style, link[rel="stylesheet"]').forEach(s => s.remove());
        if (doc.body) {
          doc.body.style.backgroundColor = '#0a0a10';
          doc.body.style.color = '#e8e8f0';
        }
      },
    });

    const imgWidth = canvas.width;
    const imgHeight = canvas.height;
    if (!imgWidth || !imgHeight) {
      throw new Error('Report area has zero dimensions.');
    }

    // A4 dimensions in mm
    const a4Width = 210;
    const a4Height = 297;
    const margin = 12;
    const headerHeight = 22;
    const footerHeight = 12;
    const contentWidth = a4Width - margin * 2;
    const contentMaxHeight = a4Height - margin * 2 - headerHeight - footerHeight;

    // Scale image to fit page width
    const scaledHeight = (imgHeight / imgWidth) * contentWidth;
    const totalPages = Math.max(1, Math.ceil(scaledHeight / contentMaxHeight));

    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });

    for (let page = 0; page < totalPages; page++) {
      const sourceY = Math.round(page * contentMaxHeight * (imgWidth / contentWidth));
      const sourceHeight = Math.round(Math.min(contentMaxHeight * (imgWidth / contentWidth), imgHeight - sourceY));
      if (sourceHeight < 4) continue;

      if (page > 0) pdf.addPage();

      // Seamless dark page background (eliminates white A4 borders around dark cards)
      pdf.setFillColor(10, 10, 16);
      pdf.rect(0, 0, a4Width, a4Height, 'F');

      // ─── Header ───
      pdf.setFillColor(10, 10, 16);
      pdf.rect(0, 0, a4Width, headerHeight + margin, 'F');

      // Brand name
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14);
      pdf.setTextColor(245, 158, 11); // Accent amber
      pdf.text('FundLens', margin, margin + 8);

      // Title
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(180, 180, 200);
      pdf.text(title, margin, margin + 15);

      // Subtitle (right-aligned)
      if (subtitle && page === 0) {
        pdf.setFontSize(7);
        pdf.setTextColor(130, 130, 150);
        const subtitleLines = pdf.splitTextToSize(subtitle, contentWidth * 0.6);
        pdf.text(subtitleLines, a4Width - margin, margin + 8, { align: 'right' });
      }

      // Date (right-aligned)
      pdf.setFontSize(7);
      pdf.setTextColor(130, 130, 150);
      pdf.text(
        `Generated: ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
        a4Width - margin,
        margin + 15,
        { align: 'right' }
      );

      // ─── Content (sliced image as compressed JPEG) ───
      const destHeight = sourceHeight * (contentWidth / imgWidth);

      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = imgWidth;
      sliceCanvas.height = sourceHeight;
      const ctx = sliceCanvas.getContext('2d');
      if (!ctx) throw new Error('Unable to create PDF canvas context');
      ctx.fillStyle = '#0a0a10';
      ctx.fillRect(0, 0, imgWidth, sourceHeight);
      ctx.drawImage(canvas, 0, sourceY, imgWidth, sourceHeight, 0, 0, imgWidth, sourceHeight);

      const sliceData = sliceCanvas.toDataURL('image/jpeg', 0.86);
      pdf.addImage(sliceData, 'JPEG', margin, margin + headerHeight, contentWidth, destHeight, undefined, 'FAST');

      // ─── Footer ───
      const footerY = a4Height - margin - footerHeight;
      pdf.setFillColor(10, 10, 16);
      pdf.rect(0, footerY, a4Width, footerHeight + margin, 'F');

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6);
      pdf.setTextColor(100, 100, 120);
      pdf.text(
        'FundLens — Data-driven mutual fund analysis • Not investment advice • Past performance ≠ future returns',
        margin,
        footerY + 6
      );
      pdf.text(`Page ${page + 1} of ${totalPages}`, a4Width - margin, footerY + 6, { align: 'right' });
    }

    const safeFilename = String(filename || 'fundlens-report.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    pdf.save(safeFilename);
  } finally {
    element.classList.remove('pdf-export-mode');
  }
}
