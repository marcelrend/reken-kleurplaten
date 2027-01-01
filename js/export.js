// Download colored plate as PNG (with inlined SVG styles!) and print clean worksheet/artwork

const INLINE_SVG_STYLES = `
  .region-shape {
    stroke: #2B2D42;
    stroke-width: 3.4;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .label-pill {
    fill: rgba(255, 255, 255, 0.94);
    stroke: #2B2D42;
    stroke-width: 2;
  }
  .label-text {
    font-family: Fredoka, Nunito, system-ui, -apple-system, sans-serif;
    font-weight: 700;
    fill: #2B2D42;
    text-anchor: middle;
    dominant-baseline: central;
  }
  .label-dot {
    fill: #2B2D42;
  }
  .label-group.solved {
    opacity: 0;
  }
`;

export function downloadPlatePng(svgEl, plate, levelTitle = '', { cleanArtwork = false } = {}) {
  if (!svgEl || !plate) return;

  const clone = svgEl.cloneNode(true);
  clone.removeAttribute('id');
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '600');
  clone.setAttribute('height', '480');
  clone.setAttribute('viewBox', plate.viewBox || '0 0 600 480');

  // Remove interactive FX/wobble/highlight artifacts and duplicate ids
  const fx = clone.querySelector('#fx-layer');
  if (fx) fx.remove();
  clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  clone.querySelectorAll('.hint-pulse, .wrong-pulse, .wobble, .filled-pop').forEach((el) => {
    el.classList.remove('hint-pulse', 'wrong-pulse', 'wobble', 'filled-pop');
  });

  // Inline SVG styles because <img> rendering does not load external stylesheets
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = INLINE_SVG_STYLES;
  clone.insertBefore(styleEl, clone.firstChild);

  if (cleanArtwork) {
    clone.querySelectorAll('.label-group').forEach((el) => el.remove());
  } else {
    // Drop solved labels and any wrong-answer '?' badges for clean export
    clone.querySelectorAll('.label-group.solved').forEach((el) => el.remove());
    clone.querySelectorAll('.label-pill.wrong-bg').forEach((el) => {
      el.classList.remove('wrong-bg');
    });
    clone.querySelectorAll('.label-question').forEach((el) => {
      if (el.parentElement) el.parentElement.remove();
    });
  }

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const img = new Image();
  img.onload = () => {
    const outW = 1200;
    const outH = 1040;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, outW, outH);

    // Draw SVG centered at 2x resolution
    ctx.drawImage(img, 0, 0, outW, 960);

    // Gentle footer banner
    ctx.fillStyle = '#F3EFE4';
    ctx.fillRect(0, 960, outW, 80);
    ctx.fillStyle = '#2B2D42';
    ctx.font = 'bold 34px Fredoka, Nunito, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${plate.emoji} ${plate.title}`, 36, 1000);

    if (levelTitle) {
      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 26px Nunito, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`Reken Kleurplaten · ${levelTitle}`, outW - 36, 1000);
    }

    URL.revokeObjectURL(url);

    const filename = `reken-kleurplaat-${plate.id}.png`;
    if (canvas.toBlob) {
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(pngUrl), 5000);
      }, 'image/png');
    } else {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

export function printPlate(mode = 'artwork') {
  const cls = mode === 'worksheet' ? 'print-worksheet' : 'print-artwork';
  document.body.classList.remove('print-worksheet', 'print-artwork');
  document.body.classList.add(cls);

  // Strip live pulse/hint classes before printing
  document.querySelectorAll('#plate-svg .hint-pulse, #plate-svg .wrong-pulse').forEach((el) => {
    el.classList.remove('hint-pulse', 'wrong-pulse');
  });

  const cleanup = () => {
    document.body.classList.remove('print-worksheet', 'print-artwork');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);

  window.requestAnimationFrame(() => {
    window.print();
  });
}
