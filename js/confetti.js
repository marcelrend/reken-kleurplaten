// Cheerful canvas confetti celebration + lightweight SVG micro-sparkles

const COLORS = ['#FB7185', '#FACC15', '#4ADE80', '#38BDF8', '#A78BFA', '#FB923C', '#2DD4BF'];

export function launchConfetti(durationMs = 3400) {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return () => {};
  }
  let canvas = document.getElementById('confetti-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
  }

  const ctx = canvas.getContext('2d');
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();

  const pieces = Array.from({ length: 120 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.45,
    w: 7 + Math.random() * 8,
    h: 5 + Math.random() * 6,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    vx: (Math.random() - 0.5) * 4.5,
    vy: 2.6 + Math.random() * 3.8,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.22,
    shape: Math.random() > 0.35 ? 'rect' : 'circle',
  }));

  const start = performance.now();
  let rafId = 0;

  function frame(now) {
    const elapsed = now - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const fadeStart = durationMs * 0.72;
    const alpha = elapsed > fadeStart ? Math.max(0, 1 - (elapsed - fadeStart) / (durationMs - fadeStart)) : 1;

    pieces.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.rot += p.vrot;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.w * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    });

    if (elapsed < durationMs) {
      rafId = window.requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  rafId = window.requestAnimationFrame(frame);
  return () => {
    window.cancelAnimationFrame(rafId);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}

export function spawnSvgSparkles(svgEl, cx, cy, color = '#FACC15') {
  if (!svgEl) return;
  const ns = 'http://www.w3.org/2000/svg';
  const layer = svgEl.querySelector('#fx-layer') || svgEl;
  const g = document.createElementNS(ns, 'g');
  g.setAttribute('pointer-events', 'none');
  g.classList.add('sparkle-burst');

  const count = 8;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
    const dist = 24 + Math.random() * 18;
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', cx.toFixed(1));
    dot.setAttribute('cy', cy.toFixed(1));
    dot.setAttribute('r', (i % 2 === 0 ? 5.2 : 3.6).toFixed(1));
    dot.setAttribute('fill', i % 2 === 0 ? '#FACC15' : color);
    dot.setAttribute('stroke', '#FFFFFF');
    dot.setAttribute('stroke-width', '1.4');
    dot.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
    dot.style.setProperty('--dy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
    dot.classList.add('sparkle-dot');
    g.appendChild(dot);
  }

  layer.appendChild(g);
  window.setTimeout(() => {
    g.remove();
  }, 620);
}
