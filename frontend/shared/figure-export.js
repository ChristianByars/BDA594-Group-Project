// Download buttons that save a figure, as shown on screen, as a 300 dpi PNG 6.5 inches wide.
// Plotly charts are redrawn at that width; page elements such as maps, the timeline and tables keep
// their layout and are drawn at whatever resolution makes them that wide. html-to-image embeds the
// page's web fonts, which it can read because the pages load their remote stylesheets with crossorigin.
//
// Every figure's heading row is the same shell: the heading, then a group of tools at the right end
// (figureHead). The download button is one tool; a tab adds its own, such as Reset zoom, beside it.

import { announce } from './feedback.js';

const DPI = 300;
const WIDTH_INCHES = 6.5;
const WIDTH_PX = Math.round(DPI * WIDTH_INCHES);
// A CSS pixel is 1/96 inch: a chart laid out CHART_WIDTH wide and drawn at SCALE fills WIDTH_PX.
const CSS_PX_PER_INCH = 96;
/** The width in CSS px a chart is laid out at to be saved; drawn at print resolution it fills the image. */
export const CHART_WIDTH = WIDTH_INCHES * CSS_PX_PER_INCH;
const SCALE = DPI / CSS_PX_PER_INCH;
const GAP_CSS_PX = 16;
// How long "Saved" stays beside the button.
const STATUS_MS = 4000;
// How long \
const HTML_TO_IMAGE = 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/+esm';
const ICON = '<svg class="figure-download-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let crc = n;
  for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * The PNG bytes with a pHYs chunk after the header, telling programs such as Word how many pixels
 * make an inch. The canvas writes no pHYs chunk of its own.
 */
export function withDpi(png, dpi = DPI) {
  const pixelsPerMeter = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([...'pHYs'].map((letter) => letter.charCodeAt(0)), 4);
  view.setUint32(8, pixelsPerMeter);
  view.setUint32(12, pixelsPerMeter);
  chunk[16] = 1; // the unit is the meter
  view.setUint32(17, crc32(chunk.subarray(4, 17)));

  // The 8-byte signature and the 25-byte IHDR chunk come first in every PNG.
  const headerEnd = 33;
  const result = new Uint8Array(png.length + chunk.length);
  result.set(png.subarray(0, headerEnd));
  result.set(chunk, headerEnd);
  result.set(png.subarray(headerEnd), headerEnd + chunk.length);
  return result;
}

/** A file name such as compare-offenses-by-category-2026-12-03.png. */
export function fileName(section, name, date = new Date()) {
  const slug = `${section} ${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug}-${date.toLocaleDateString('en-CA')}.png`;
}

function isPlotlyChart(element) {
  return element.classList.contains('js-plotly-plot');
}

// Rounds all four corners of every bar; Plotly itself rounds only the far end. The stacked Crime mix
// bars are thicker and take a larger radius. The same radii are in dashboard.css for the page, which a
// saved image does not see.
const barCornersCss = (chart) => `.barlayer .point > path { clip-path: inset(0 round ${chart.classList.contains('is-stacked') ? 12 : 5}px) fill-box; }`;

/**
 * An <svg> `width` × `height` CSS px drawn on a canvas at print resolution, with the web fonts of the
 * page element `fontSource` embedded, since an SVG drawn as an image cannot load fonts of its own.
 * `css` adds style rules; `background` fills the canvas behind the SVG.
 */
export async function svgCanvas(svg, width, height, { fontSource, css = '', background = null }) {
  const htmlToImage = await import(HTML_TO_IMAGE);
  svg.setAttribute('width', String(width * SCALE));
  svg.setAttribute('height', String(height * SCALE));
  const fonts = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  fonts.textContent = `${await htmlToImage.getFontEmbedCSS(fontSource)}
${css}`;
  svg.prepend(fonts);

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(image, 0, 0);
  return canvas;
}

/** The chart redrawn CHART_WIDTH wide from Plotly's SVG, at print resolution. */
async function plotlyCanvas(chart) {
  const height = chart._fullLayout.height;
  const url = await Plotly.toImage(chart, { format: 'svg', width: CHART_WIDTH, height });
  // Plotly leaves the quotes of a font name such as "Source Sans 3" unescaped inside style attributes.
  const markup = decodeURIComponent(url.slice(url.indexOf(',') + 1)).replace(/font-family: "([^"]+)"/g, "font-family: '$1'");
  const svg = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
  return svgCanvas(svg, CHART_WIDTH, height, { fontSource: chart, css: barCornersCss(chart) });
}

/** The figures drawn one under another on the card's background, `WIDTH_PX` wide. */
async function figureCanvas(figures, background) {
  const pages = figures.filter((figure) => !isPlotlyChart(figure));
  const pixelRatio = WIDTH_PX / Math.max(...pages.map((figure) => figure.offsetWidth), 1);
  const htmlToImage = await import(HTML_TO_IMAGE);
  const filter = (node) => !(node instanceof Element && node.matches('.figure-download, .figure-status'));

  const parts = [];
  for (const figure of figures) {
    parts.push(isPlotlyChart(figure)
      ? await plotlyCanvas(figure)
      // The figure's own margins would shift it inside an image of its size, clipping its bottom.
      : await htmlToImage.toCanvas(figure, { pixelRatio, filter, backgroundColor: background, style: { margin: '0' } }));
  }

  const gap = Math.round(GAP_CSS_PX * SCALE);
  const result = document.createElement('canvas');
  result.width = WIDTH_PX;
  result.height = parts.reduce((total, part) => total + part.height, 0) + gap * (parts.length - 1);
  const context = result.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, result.width, result.height);
  let top = 0;
  for (const part of parts) {
    context.drawImage(part, 0, top);
    top += part.height + gap;
    release(part);
  }
  return result;
}

// The caption's type, in points on the 6.5-inch page, and its spacing in inches.
const CAPTION = { titlePt: 11, textPt: 8.5, leading: 1.35, padIn: 0.14, gapIn: 0.06, swatchIn: 0.11 };
const pt = (points) => (points / 72) * DPI;
const inch = (inches) => inches * DPI;

// Set by a page that wants its saved figures captioned; see setFigureCaption.
let captionFor = null;

/**
 * Has every figure saved from this page carry a caption above it, so the image still says what it
 * shows once it is out of the page. `provider({ button, name })` returns null for no caption, or
 * { title, lines, legend }: `lines` are sentences set under the title, and `legend` is
 * { title, items: [{ color, label }] } for a figure whose color key sits outside it, such as a map.
 * The caption is drawn on the image only; nothing on the page changes.
 */
export function setFigureCaption(provider) {
  captionFor = provider;
}

/** `text` broken into lines no wider than `width`, measured in the context's current font. */
function wrapText(context, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The figure with its caption above it, on a new canvas of the same width. The caption is laid out
 * twice with the same steps: once to find its height, once to draw it.
 */
export function withCaption(figure, { title, lines = [], legend = null }, { background, color, muted, fontFamily }) {
  const pad = inch(CAPTION.padIn);
  const gap = inch(CAPTION.gapIn);
  const width = figure.width - 2 * pad;
  const titleFont = `600 ${pt(CAPTION.titlePt)}px ${fontFamily}`;
  const textFont = `400 ${pt(CAPTION.textPt)}px ${fontFamily}`;
  const titleStep = pt(CAPTION.titlePt) * CAPTION.leading;
  const textStep = pt(CAPTION.textPt) * CAPTION.leading;
  const swatch = inch(CAPTION.swatchIn);

  const layOut = (context, draw) => {
    let y = pad;
    context.textBaseline = 'top';
    context.font = titleFont;
    context.fillStyle = color;
    for (const line of wrapText(context, title, width)) {
      if (draw) context.fillText(line, pad, y);
      y += titleStep;
    }
    context.font = textFont;
    for (const text of lines) {
      y += gap;
      context.fillStyle = muted;
      for (const line of wrapText(context, text, width)) {
        if (draw) context.fillText(line, pad, y);
        y += textStep;
      }
    }
    if (legend?.items.length) {
      y += gap * 2;
      let x = pad;
      const place = (itemWidth) => {
        if (x > pad && x + itemWidth > pad + width) {
          x = pad;
          y += textStep + gap;
        }
      };
      if (legend.title) {
        context.font = `600 ${pt(CAPTION.textPt)}px ${fontFamily}`;
        context.fillStyle = color;
        if (draw) context.fillText(legend.title, x, y);
        x += context.measureText(legend.title).width + swatch * 1.5;
        context.font = textFont;
      }
      for (const item of legend.items) {
        const itemWidth = swatch * 1.4 + context.measureText(item.label).width + swatch * 1.5;
        place(itemWidth);
        if (draw) {
          context.fillStyle = item.color;
          context.fillRect(x, y + (textStep - swatch) / 2 - pt(CAPTION.textPt) * 0.12, swatch, swatch);
          context.fillStyle = muted;
          context.fillText(item.label, x + swatch * 1.4, y);
        }
        x += itemWidth;
      }
      y += textStep;
    }
    return Math.ceil(y + pad * 0.6);
  };

  const result = document.createElement('canvas');
  result.width = figure.width;
  const height = layOut(result.getContext('2d'), false);
  result.height = height + figure.height;
  const context = result.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, result.width, result.height);
  layOut(context, true);
  context.drawImage(figure, 0, height);
  return result;
}

/** The page's own text colors and font, for a caption drawn on the image. */
function captionStyle(background) {
  const body = getComputedStyle(document.body);
  const muted = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim();
  return { background, color: body.color, muted: muted || body.color, fontFamily: body.fontFamily };
}

/** Frees a canvas's pixels now: Safari otherwise keeps them until garbage collection, and caps the total. */
function release(canvas) {
  canvas.width = 0;
  canvas.height = 0;
}

async function save(canvas, name) {
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
  const png = withDpi(new Uint8Array(await blob.arrayBuffer()));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
  link.download = name;
  link.click();
  // Revoked later, since some browsers start the download after click() returns.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/**
 * An icon button that saves `figures` as one PNG: elements, stacked top to bottom, or a function that
 * draws the figure itself and resolves to a canvas the given number of pixels wide. `nameOf` gives
 * the figure's name for the button's label and the file.
 */
export function downloadButton(nameOf, figures) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'figure-download';
  button.dataset.tip = `Download PNG (${DPI} dpi)`;
  button.innerHTML = ICON;
  button.setAttribute('aria-label', `Download ${nameOf()} as PNG`);
  // A short line beside the button: what the save is doing, then how it ended. It is not part of the image.
  const status = document.createElement('span');
  status.className = 'figure-status';
  status.hidden = true;
  let clearStatus = null;
  const say = (text, { failed = false, lasts = 0 } = {}) => {
    clearTimeout(clearStatus);
    status.textContent = text;
    status.hidden = !text;
    status.classList.toggle('figure-status-error', failed);
    if (lasts) clearStatus = setTimeout(() => say(''), lasts);
  };
  // The button is disabled while it works, so a second click cannot start a second save of the figure.
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    if (!status.isConnected) button.before(status);
    say('Saving…');
    try {
      const background = getComputedStyle(button.closest('.section-card') ?? document.body).backgroundColor;
      const section = button.closest('[role="tabpanel"]')?.getAttribute('aria-label')
        ?? document.querySelector('main').className.match(/([\w-]+)-page\b/)[1];
      let canvas = typeof figures === 'function' ? await figures(WIDTH_PX) : await figureCanvas(figures, background);
      const caption = captionFor?.({ button, name: nameOf() });
      if (caption) {
        // The caption's type must be loaded before it is measured and drawn.
        await document.fonts?.ready;
        const figure = canvas;
        canvas = withCaption(figure, caption, captionStyle(background));
        release(figure);
      }
      const name = fileName(section, nameOf());
      await save(canvas, name);
      release(canvas);
      say('Saved', { lasts: STATUS_MS });
      announce(`Saved ${name}`);
    } catch (error) {
      console.error(error);
      // Stays until the next try. The first save loads a helper from the internet, the usual cause.
      say('Could not save. Check your connection and try again.', { failed: true });
      announce(`Could not save ${nameOf()} as an image. Check your connection and try again.`);
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
  return button;
}

/**
 * A figure's heading row: the heading, then its tools grouped at the right end. Wraps the heading where
 * it stands, leaving the heading's own spacing as it was, and returns the tools group so a tab can add
 * a control of its own beside the download button.
 */
export function figureHead(heading, ...tools) {
  const row = document.createElement('div');
  row.className = 'figure-head';
  const group = document.createElement('div');
  group.className = 'figure-tools';
  group.append(...tools);
  heading.replaceWith(row);
  row.append(heading, group);
  return group;
}

/** Puts `button` at the right end of the heading's line: a figure head with one tool. */
export function besideHeading(heading, button) {
  figureHead(heading, button);
}

/**
 * Adds a download button for every element with a data-figure attribute, which lists the ids of the
 * elements to save. A heading gets the button at the end of its line, named by its text; any other
 * element holds the button itself, named by its data-figure-name.
 */
export function addFigureDownloads() {
  for (const marker of document.querySelectorAll('[data-figure]')) {
    const figures = marker.dataset.figure.split(' ').map((id) => document.getElementById(id));
    const isHeading = /^H[1-6]$/.test(marker.tagName);
    const button = downloadButton(() => (isHeading ? marker.textContent : marker.dataset.figureName), figures);
    if (isHeading) besideHeading(marker, button);
    else marker.append(button);
  }
}
