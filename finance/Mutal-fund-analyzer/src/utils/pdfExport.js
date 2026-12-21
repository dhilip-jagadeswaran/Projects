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
    // Capture the element at 2x for crisp text
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#0a0a10',
      logging: false,
      windowWidth: element.scrollWidth,
      // Fix: Tailwind v4 uses oklab() colors that html2canvas can't parse.
      // Solution: inline all computed rgb styles, then nuke stylesheets.
      onclone: (_doc, clonedEl) => {
        const COLOR_PROPS = [
          'color', 'background-color', 'border-color',
          'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
          'outline-color', 'text-decoration-color',
        ];
        const LAYOUT_PROPS = [
          'font-size', 'font-weight', 'font-family', 'line-height', 'letter-spacing',
          'padding', 'margin', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
          'display', 'flex-direction', 'align-items', 'justify-content', 'gap',
          'border-width', 'border-style', 'border-radius',
          'opacity', 'overflow', 'text-align', 'white-space',
          'position', 'top', 'right', 'bottom', 'left',
          'box-shadow', 'background',
        ];
        const ALL_PROPS = [...COLOR_PROPS, ...LAYOUT_PROPS];

        // Walk all elements and bake computed styles inline
        const all = clonedEl.querySelectorAll('*');
        const walkList = [clonedEl, ...all];
        walkList.forEach(el => {
          try {
            const cs = getComputedStyle(el);
            ALL_PROPS.forEach(prop => {
              try {
                const val = cs.getPropertyValue(prop);
                if (val) el.style.setProperty(prop, val, 'important');
              } catch (_) { /* skip unsupported */ }
            });
            // Kill transforms from framer-motion
            el.style.setProperty('transform', 'none', 'important');
          } catch (_) { /* skip */ }
        });

        // Remove all stylesheets so html2canvas never sees oklab()
        const doc = clonedEl.ownerDocument;
        doc.querySelectorAll('style, link[rel="stylesheet"]').forEach(s => s.remove());
      },
    });

    const imgData = canvas.toDataURL('image/png');
    const imgWidth = canvas.width;
    const imgHeight = canvas.height;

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
    const totalPages = Math.ceil(scaledHeight / contentMaxHeight);

    const pdf = new jsPDF('p', 'mm', 'a4');

    for (let page = 0; page < totalPages; page++) {
      if (page > 0) pdf.addPage();

      // ─── Header ───
      pdf.setFillColor(10, 10, 16); // Dark background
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

      // ─── Content (sliced image) ───
      const sourceY = page * contentMaxHeight * (imgWidth / contentWidth);
      const sourceHeight = Math.min(contentMaxHeight * (imgWidth / contentWidth), imgHeight - sourceY);
      const destHeight = sourceHeight * (contentWidth / imgWidth);

      // Create a sliced canvas for this page
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = imgWidth;
      sliceCanvas.height = sourceHeight;
      const ctx = sliceCanvas.getContext('2d');
      if (!ctx) throw new Error('Unable to create PDF canvas context');
      ctx.drawImage(canvas, 0, sourceY, imgWidth, sourceHeight, 0, 0, imgWidth, sourceHeight);

      const sliceData = sliceCanvas.toDataURL('image/png');
      pdf.addImage(sliceData, 'PNG', margin, margin + headerHeight, contentWidth, destHeight);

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

    pdf.save(filename);
  } finally {
    element.classList.remove('pdf-export-mode');
  }
}
