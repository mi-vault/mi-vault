import fs from 'fs';

// Extracts the balanced @keyframes rule body for the given animation name
function extractKeyframes(css, name) {
  const marker = `@keyframes ${name}{`;
  const start = css.indexOf(marker);
  if (start < 0) return '';
  let index = start + marker.length;
  let depth = 1;
  while (index < css.length && depth > 0) {
    if (css[index] === '{') depth++;
    else if (css[index] === '}') depth--;
    index++;
  }
  return css.slice(start + marker.length, index - 1);
}

// Parses movement steps from the snake head keyframes and emits Santa hat direction frames
function buildHatKeyframes(headKeyframes) {
  const stepPattern = /([\d.,%]+)\{transform:translate\(([-\d.]+)px,([-\d.]+)px\)\}/g;
  const points = [];
  let match;
  while ((match = stepPattern.exec(headKeyframes)) !== null) {
    const x = parseFloat(match[2]);
    const y = parseFloat(match[3]);
    for (const rawPct of match[1].split(',')) {
      points.push({ pct: parseFloat(rawPct), pctText: rawPct.trim(), x, y });
    }
  }
  points.sort((a, b) => a.pct - b.pct);

  let facing = 1;
  const frames = [];
  for (let i = 0; i < points.length; i++) {
    const cur = points[i];
    const next = points[(i + 1) % points.length];
    const dx = next.x - cur.x;
    const dy = next.y - cur.y;
    let rotation = 8;
    if (dx > 0) {
      facing = 1;
      rotation = -22;
    } else if (dx < 0) {
      facing = -1;
      rotation = -22;
    } else if (dy < 0) {
      rotation = -18;
    }
    frames.push(`${cur.pctText}{transform:scale(${facing},1) rotate(${rotation}deg)}`);
  }
  return frames.join('');
}

// Groups eaten contribution timestamps by intensity level (c1..c4) into a gap-free sorted progress bar
function buildSortedProgressBar(svg, durationMs) {
  const cellPattern = /@keyframes c[a-z0-9]+\{([\d.]+)%\{fill:var\(--(c[1-4])\)\}/g;
  const events = [];
  let match;
  while ((match = cellPattern.exec(svg)) !== null) {
    events.push({ pct: parseFloat(match[1]), level: match[2] });
  }
  if (events.length === 0) return { css: '', rects: '' };

  events.sort((a, b) => a.pct - b.pct);
  const totalEaten = events.length;
  const totalBarWidth = 848.0;
  const levels = ['c1', 'c2', 'c3', 'c4'].filter((lvl) => events.some((e) => e.level === lvl));

  const counts = { c1: 0, c2: 0, c3: 0, c4: 0 };
  const timeline = [{ pct: 0, counts: { ...counts } }];
  for (const evt of events) {
    counts[evt.level]++;
    const last = timeline[timeline.length - 1];
    if (Math.abs(evt.pct - last.pct) < 0.005) {
      last.counts = { ...counts };
    } else {
      timeline.push({ pct: evt.pct, counts: { ...counts } });
    }
  }

  const styles = [
    `.u{transform-origin:0 0;transform:scale(0,1);animation:none step-end ${durationMs}ms infinite}`,
  ];
  const rects = [];

  levels.forEach((level, idx) => {
    const barClass = `bar${idx}`;
    const priorLevels = levels.slice(0, idx);
    const frames = [];

    for (const point of timeline) {
      const offsetCount = priorLevels.reduce((sum, l) => sum + point.counts[l], 0);
      const barCount = point.counts[level];
      const xPx = (offsetCount / totalEaten) * totalBarWidth;
      const scaleX = barCount / totalEaten;
      frames.push(
        `${point.pct.toFixed(2)}%{transform:translate(${xPx.toFixed(2)}px,0) scale(${scaleX.toFixed(4)},1)}`,
      );
    }

    styles.push(`@keyframes ${barClass}{${frames.join('')}}`);
    styles.push(`.u.${barClass}{fill:var(--${level});animation-name:${barClass};transform-origin:0 0}`);
    rects.push(`<rect class="u ${barClass}" height="12" width="${totalBarWidth.toFixed(1)}" x="0" y="144"/>`);
  });

  return { css: styles.join(''), rects: rects.join('') };
}

// Applies the #eae4e4 backdrop, sorted progress bar, and animated Santa hat to the snake SVG
function customizeSantaSnake(inputPath, outputPath) {
  let svg = fs.readFileSync(inputPath, 'utf8');
  const durMatch = svg.match(/\.(?:s|c)\{[^}]*animation:[^;}]*?(\d+)ms/);
  const durationMs = durMatch ? durMatch[1] : '16000';

  const headKeyframes = extractKeyframes(svg, 's0');
  const hatFrames = headKeyframes ? buildHatKeyframes(headKeyframes) : '0%{transform:rotate(-15deg)}';
  const hatCss = `.hat{transform-origin:8px 1px;animation:hatdir ${durationMs}ms step-end infinite}@keyframes hatdir{${hatFrames}}`;

  const sortedBar = buildSortedProgressBar(svg, durationMs);
  if (sortedBar.css && sortedBar.rects) {
    svg = svg.replace(/\.u\{[^}]*\}[\s\S]*?(?=\.s\{)/, sortedBar.css);
    svg = svg.replace(/(<rect class="u u\d+"[^>]*\/>)+/, sortedBar.rects);
  }

  const headMatch = svg.match(/<rect class="s s0"([^>]*)\/>/);
  if (!headMatch) {
    throw new Error('Missing snake head element (.s.s0)');
  }
  const attrs = headMatch[1];
  const x = (attrs.match(/x="([^"]+)"/) || [, '0.8'])[1];
  const y = (attrs.match(/y="([^"]+)"/) || [, '0.8'])[1];
  const w = (attrs.match(/width="([^"]+)"/) || [, '14.4'])[1];
  const h = (attrs.match(/height="([^"]+)"/) || [, '14.4'])[1];
  const rx = (attrs.match(/rx="([^"]+)"/) || [, '4.5'])[1];
  const ry = (attrs.match(/ry="([^"]+)"/) || [, '4.5'])[1];

  const santaHead =
    `<g class="s s0">` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ry="${ry}" fill="var(--cs)"/>` +
    `<g class="hat">` +
    `<path d="M 1,1.5 Q 7.5,-11 16.5,-2.5 L 14,1.5 Z" fill="#e61919" stroke="#800303" stroke-width="0.7"/>` +
    `<rect x="0" y="-0.5" width="16" height="3.6" rx="1.8" fill="#ffffff" stroke="#800303" stroke-width="0.6"/>` +
    `<circle cx="17" cy="-2.5" r="2.6" fill="#ffffff" stroke="#800303" stroke-width="0.6"/>` +
    `</g></g>`;

  const cardBg = `<rect x="-16" y="-38" width="880" height="198" rx="8" fill="#eae4e4"/>`;
  svg = svg
    .replace(/viewBox="[^"]+"/, 'viewBox="-16 -38 880 198"')
    .replace(/height="\d+"/, 'height="198"')
    .replace('</style>', `${hatCss}</style>${cardBg}`)
    .replace(headMatch[0], santaHead);

  fs.writeFileSync(outputPath, svg, 'utf8');
}

customizeSantaSnake(
  process.argv[2] || 'dist/santa-snake.svg',
  process.argv[3] || process.argv[2] || 'dist/santa-snake.svg',
);
