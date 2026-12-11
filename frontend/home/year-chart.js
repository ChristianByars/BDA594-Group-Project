// Home page: a small line chart of one value a year, drawn as plain SVG so the page loads no
// charting library. Each line is a city (or an area and its city), in its city color, with its last
// value at its right end; the years run along the bottom and three light grid lines give the scale.
// A chart is drawn at its real size in pixels (chartHost redraws it when its box changes width), so
// its text is the size home.css gives it at every window width.

const SVG = 'http://www.w3.org/2000/svg';
// The text sizes home.css sets (--home-chart-axis-size, --home-chart-label-size), for room and spacing.
const AXIS_PX = 13;
const LABEL_PX = 15;
// A mono digit is about this much of its font size wide.
const DIGIT_WIDTH = 0.62;
// The width a chart is drawn at before its box has been measured, as in tests.
export const DEFAULT_WIDTH = 280;

function node(name, attributes = {}, text = null) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  if (text !== null) element.textContent = text;
  return element;
}

/**
 * A round top for the scale, at or above `value`: 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 times a power of
 * ten, each of which halves to a round grid line too. The steps are close, so the lines fill the chart.
 */
export function niceMax(value) {
  if (!(value > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((step) => step * power).find((top) => top >= value - 1e-9);
}

/** A grid label: 12k for 12,000, 2.5 for 2.5. */
function shortNumber(value) {
  if (value >= 1000) return `${Number((value / 1000).toFixed(1))}k`;
  return String(Number(value.toFixed(2)));
}

/**
 * End labels moved apart: each wants the height of its line's last point, and none sits closer than
 * `gap` to the one above it. `wanted` holds heights in pixels, top down; returns them moved.
 */
export function spreadLabels(wanted, gap = LABEL_PX + 2) {
  const order = wanted.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  let previous = -Infinity;
  for (const entry of order) {
    entry.y = Math.max(entry.y, previous + gap);
    previous = entry.y;
  }
  return order.sort((a, b) => a.index - b.index).map((entry) => entry.y);
}

/**
 * Every how many years to write a year under the axis: 1 when they all fit `spacing` px apart, else
 * 2 or more, so no two labels touch.
 */
export function yearStep(spacing) {
  const labelWidth = 4 * DIGIT_WIDTH * AXIS_PX + 6;
  return Math.max(1, Math.ceil(labelWidth / spacing));
}

/**
 * The chart, as an <svg> `width` × `height` px. `years` are the x values; each of `lines` is
 * { name, color, values, dashed }, with one value a year. `format` writes the end labels; `summary`
 * starts the text a screen reader hears, which then lists every line's values.
 */
export function yearChart({ years, lines, format, summary, width = DEFAULT_WIDTH, height = 160 }) {
  const top = niceMax(Math.max(...lines.flatMap((line) => line.values)));
  const ends = lines.map((line) => format(line.values.at(-1)));
  const pad = {
    top: 10,
    bottom: AXIS_PX + 12,
    left: Math.max(...[0, top / 2, top].map((value) => shortNumber(value).length)) * DIGIT_WIDTH * AXIS_PX + 10,
    // Room for the widest end label after its dot.
    right: Math.max(...ends.map((text) => text.length)) * DIGIT_WIDTH * LABEL_PX + 22,
  };
  const spacing = (width - pad.left - pad.right) / Math.max(years.length - 1, 1);
  const x = (index) => pad.left + index * spacing;
  const y = (value) => pad.top + (1 - value / top) * (height - pad.top - pad.bottom);

  const svg = node('svg', { viewBox: `0 0 ${width} ${height}`, width, height, class: 'year-chart', role: 'img' });
  const spoken = lines.map((line) => `${line.name}: ${years.map((year, index) => `${year} ${format(line.values[index])}`).join(', ')}`);
  svg.append(node('title', {}, `${summary} ${spoken.join('; ')}.`));

  for (const value of [0, top / 2, top]) {
    svg.append(node('line', { class: 'year-chart-grid', x1: pad.left, x2: width - pad.right, y1: y(value), y2: y(value) }));
    svg.append(node('text', { class: 'year-chart-axis', x: pad.left - 6, y: y(value), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, shortNumber(value)));
  }
  // The last year is always written; the others every `step` years back from it.
  const step = yearStep(spacing);
  years.forEach((year, index) => {
    if ((years.length - 1 - index) % step !== 0) return;
    svg.append(node('text', { class: 'year-chart-axis', x: x(index), y: height - 4, 'text-anchor': 'middle' }, String(year)));
  });

  for (const line of lines) {
    const points = line.values.map((value, index) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`);
    svg.append(node('polyline', {
      class: 'year-chart-line', points: points.join(' '), stroke: line.color, ...(line.dashed ? { 'stroke-dasharray': '5 4' } : {}),
    }));
    if (!line.dashed) {
      for (const [index, value] of line.values.entries()) svg.append(node('circle', { cx: x(index), cy: y(value), r: 3, fill: line.color }));
    }
  }

  // Each end label is in the text color, for contrast, after a dot in its line's color: hollow for a
  // dashed line, which has no dots of its own.
  const labelHeights = spreadLabels(lines.map((line) => y(line.values.at(-1))));
  lines.forEach((line, index) => {
    const dot = line.dashed ? { fill: 'none', stroke: line.color, 'stroke-width': 1.5 } : { fill: line.color };
    svg.append(node('circle', { cx: width - pad.right + 9, cy: labelHeights[index], r: 3.5, ...dot }));
    svg.append(node('text', {
      class: 'year-chart-end', x: width - pad.right + 17, y: labelHeights[index], 'dominant-baseline': 'middle',
    }, ends[index]));
  });
  return svg;
}

// The observers watching charts on the page, so a redraw can let go of the old ones.
const observers = new Set();
// Each chart box's draw(width), so a saved image can draw its chart again at another width.
const drawings = new WeakMap();

/** Stops watching every chart drawn so far: their boxes are about to be replaced. */
export function releaseCharts() {
  for (const observer of observers) observer.disconnect();
  observers.clear();
}

/**
 * A box holding a chart, drawn by `draw(width)` at the box's width and again whenever that width
 * changes, so the chart is always drawn at its real size.
 */
export function chartHost(draw) {
  const host = document.createElement('div');
  host.className = 'year-chart-host';
  drawings.set(host, draw);
  let drawnWidth = DEFAULT_WIDTH;
  host.append(draw(drawnWidth));
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      if (width > 0 && width !== drawnWidth) {
        drawnWidth = width;
        host.replaceChildren(draw(width));
      }
    });
    observer.observe(host);
    observers.add(observer);
  }
  return host;
}

// The properties the page's stylesheet gives a chart's elements (home.css).
const PAGE_STYLES = ['fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'font-family', 'font-size', 'font-weight'];
// A saved image's row title, in px, the space between one row's chart and the next row, and its
// margin left, right and below, which keeps the charts off the image's edges.
const ROW_TITLE_PX = 16;
const ROW_GAP = 16;
const MARGIN = 12;

/**
 * Writes the look the stylesheet gives `live`'s chart onto the same-class elements of `svg`, which,
 * drawn as an image, cannot see the stylesheet. A property an element sets itself, such as a line's
 * color, is kept.
 */
function withPageStyles(svg, live) {
  for (const element of svg.querySelectorAll('[class]')) {
    const model = live.querySelector(`.${element.getAttribute('class').split(' ')[0]}`);
    if (!model) continue;
    const style = window.getComputedStyle(model);
    for (const property of PAGE_STYLES) {
      if (!element.hasAttribute(property)) element.style.setProperty(property, style.getPropertyValue(property));
    }
  }
}

/**
 * The charts of `rows` drawn again to fill an <svg> `width` px wide, inside MARGIN, one under another,
 * for a saved image.
 * Each row is { host, title }: a chart box from chartHost, on the page, and null or the parts of a line
 * set above its chart, as [{ text, color }]. `font` is the title's font family.
 */
export function stackedCharts(rows, width, font) {
  const svg = node('svg', { width });
  let top = 0;
  rows.forEach(({ host, title }, index) => {
    if (index > 0) top += ROW_GAP;
    if (title) {
      const line = node('text', {
        x: MARGIN, y: top, 'dominant-baseline': 'hanging', 'font-family': font, 'font-size': ROW_TITLE_PX, 'font-weight': 600,
      });
      for (const part of title) line.append(node('tspan', { fill: part.color }, part.text));
      svg.append(line);
      top += ROW_TITLE_PX * 1.5;
    }
    const chart = drawings.get(host)(width - 2 * MARGIN);
    withPageStyles(chart, host);
    chart.setAttribute('x', String(MARGIN));
    chart.setAttribute('y', String(top));
    svg.append(chart);
    top += Number(chart.getAttribute('height'));
  });
  const height = top + MARGIN;
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return svg;
}
