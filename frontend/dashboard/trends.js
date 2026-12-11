// Trends tab: offenses over time, with a line per city and picked crime, in panels per city, per crime or on one plot.
// A rolling average is drawn over the daily counts, which the Counts button dims, hides or emphasizes.
// Below it, Explore seasonal trends (trends-years.js) draws a line per year from January to December,
// with controls of its own.

import { addDays } from '../shared/data.js';
import {
  AXIS_TITLE_SIZE, CHART_FONT_SIZE, HEADING_HEIGHT, LABEL_GAP, baseLayout, drawChart, formatDate, formatMonth, headingAbove, itemLineColor, joinNames, legendAbove,
  themeColors,
} from '../shared/display.js';
import { describeCrimes, filters, selectionItems } from './filters.js';
import { settingsSummary } from '../shared/controls.js';
import { createPills } from './pills.js';
import { dailyValues, trailingAverage } from './series.js';
import { MAX_SPLIT, yearsAxisTitle, yearsCard, yearsChart, yearsNotes } from './trends-years.js';

/** Past this many selection items, the chart falls back to one summed line per city. */
export const MAX_ITEMS = 6;
// Line dash per selection item on the combined plot, in item order.
const DASHES = ['solid', 'dot', 'dash', 'longdash', 'dashdot', 'longdashdot'];
const LINE_WIDTH = 2;
const SUM_WIDTH = 3.5;
const MARKER_SIZE = 8;
const SUM_MARKER_SIZE = 14;
// Days either side of a lone plotted period, so the axis shows calendar dates around it.
const SINGLE_PERIOD_PAD_DAYS = { day: 1, week: 4, month: 16 };
// The space between stacked panels, in px: a heading LABEL_GAP above its panel, and room above the
// heading to keep it apart from the panel before.
const PANEL_GAP_PX = 2 * LABEL_GAP + HEADING_HEIGHT + 10;
// The height of one row of legend entries.
const LEGEND_ROW_HEIGHT = 24;
// The share of the plot's height the range slider under the x axis takes.
const SLIDER_THICKNESS = 0.08;
const TITLE_LINE_CHARS = 34;
// Stacked panels share one y-axis title, set down the left of the whole stack: about this many px
// per character of the title font, and px per line of it.
const TITLE_CHAR_PX = 8.5;
const TITLE_LINE_PX = 20;
// Room for the tick labels beside each panel and the gap past them, left of the shared title.
const TICK_LABEL_SPACE = 50;
// Names the shared title among the chart's annotations.
export const SHARED_Y_TITLE = 'shared y title';
// Each January 1 is a stronger line through every panel; quarters get a faint dotted one between.
const YEAR_LINE = { width: 1.5, opacity: 0.45 };
const NARROW = window.matchMedia('(max-width: 800px)');

/** The averaging windows, in days, each Rolling average pill draws. */
const ROLLING_WINDOWS = { 0: [], 7: [7], 28: [28], both: [7, 28] };
/** The Counts button's states, in the order a click moves through them. */
export const COUNTS_MODES = ['dimmed', 'hidden', 'emphasized'];
const COUNTS_LABELS = { dimmed: 'Counts: Dimmed', hidden: 'Counts: Hidden', emphasized: 'Counts: Emphasized' };
export const FADED_OPACITY = 0.35;
/**
 * How each part of a line is drawn: its width as a share of the line's own width (2 px for a
 * crime, 3.5 px for a summed line) and whether it is faded. A part left out is not drawn. 'plain'
 * is the chart with no average. The 28-day line is always the wider average, so the two stay
 * apart by width alone: color and dash already name the city and crime.
 */
const SERIES_STYLES = {
  plain: { counts: { scale: 1, faded: false } },
  dimmed: { counts: { scale: 0.5, faded: true }, 7: { scale: 1, faded: false }, 28: { scale: 1.5, faded: false } },
  hidden: { 7: { scale: 1, faded: false }, 28: { scale: 1.5, faded: false } },
  emphasized: { counts: { scale: 1, faded: false }, 7: { scale: 0.5, faded: true }, 28: { scale: 0.75, faded: true } },
};

const elements = Object.fromEntries([
  'trendPlotType', 'trendGranularity', 'trendRolling', 'trendCounts', 'trendIndexed', 'trendChart', 'trendNote', 'trendSettings',
  'seasonChart', 'seasonNote', 'seasonSettings', 'trendYearCrimes', 'trendYearCrimesField', 'trendYearScale', 'trendYearRolling',
].map((id) => [id, document.getElementById(id)]));

let plotTypePills = null;
let granularityPills = null;
let rollingPills = null;
// The seasonal chart's own controls.
let yearCrimesPills = null;
let yearScalePills = null;
let yearRollingPills = null;
let settings = null;
let seasonSettings = null;
// Kept while the button is hidden, so it comes back as it was left.
let countsMode = 'dimmed';


function readOptions() {
  const granularity = granularityPills.value;
  const windows = granularity === 'day' ? ROLLING_WINDOWS[rollingPills.value] : [];
  return {
    plotType: plotTypePills.value,
    granularity,
    windows,
    counts: windows.length ? countsMode : 'plain',
    indexed: elements.trendIndexed.getAttribute('aria-pressed') === 'true',
  };
}

/** The parts drawn for each line, widest first: the averages, longest first, then the daily counts. */
function drawnKinds(options) {
  const styles = SERIES_STYLES[options.counts];
  return [...[...options.windows].sort((a, b) => b - a), 'counts'].filter((kind) => styles[kind]);
}

/** The longest average shown, or null with no average. */
function longestWindow(options) {
  return options.windows.length ? Math.max(...options.windows) : null;
}

/** First day of the week (Monday) or month containing the date. */
function periodStart(date, granularity) {
  if (granularity === 'month') return `${date.slice(0, 7)}-01`;
  const daysSinceMonday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(date, -daysSinceMonday);
}

function periodLength(start, granularity) {
  if (granularity === 'week') return 7;
  const [year, month] = start.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Weekly or monthly sums, keeping only periods whose every day is in the points. */
function completePeriods(points, granularity) {
  const sums = new Map();
  const dayCounts = new Map();
  for (const point of points) {
    const start = periodStart(point.date, granularity);
    sums.set(start, (sums.get(start) ?? 0) + point.value);
    dayCounts.set(start, (dayCounts.get(start) ?? 0) + 1);
  }
  const complete = [...sums].filter(([start]) => dayCounts.get(start) === periodLength(start, granularity));
  return complete.map(([date, value]) => ({ date, value }));
}

/** Values scaled so `base` is 100; all null when there is no base or it is 0. */
function indexTo(points, base) {
  return points.map((point) => ({
    date: point.date,
    value: base && point.value !== null ? (point.value / base) * 100 : null,
  }));
}

/**
 * The plotted parts of one city and set of categories: a Map from 'counts' or an average's window
 * to its points, each smoothed over all the city's data and then cut to the date range. Returns
 * { series, zeroBaseline }. Indexed parts all share one base, the first value of the longest
 * average shown (or of the counts with no average), so the counts and averages stay on one scale;
 * zeroBaseline is true when that value is 0, which leaves every point null.
 */
function lineSeries(data, city, categories, options) {
  const daily = dailyValues(data, city, categories);
  const series = new Map();
  for (const kind of drawnKinds(options)) {
    let points = kind === 'counts' ? daily : trailingAverage(daily, kind);
    points = points.filter((point) => point.date >= filters.start && point.date <= filters.end);
    if (options.granularity !== 'day') points = completePeriods(points, options.granularity);
    series.set(kind, points);
  }
  if (!options.indexed) return { series, zeroBaseline: false };
  const base = series.get(longestWindow(options) ?? 'counts').find((point) => point.value !== null)?.value;
  for (const [kind, points] of series) series.set(kind, indexTo(points, base));
  return { series, zeroBaseline: base === 0 };
}

/**
 * How to arrange the lines, from the selection items and the controls. Past MAX_ITEMS items only
 * one summed line per city is drawn, on one plot.
 */
function plan(items, options) {
  const overLimit = items.length > MAX_ITEMS;
  return {
    overLimit,
    plotType: overLimit ? 'combined' : options.plotType,
    // Each city has one line, so end labels and a legend can name lines by city alone.
    cityOnly: overLimit || items.length === 1,
  };
}

/**
 * One entry per line: { label, endLabel, item, series, zeroBaseline, color, dash, width, panel }. The
 * label names the city and the item, or Total for a summed line; the end label names the city
 * alone, and item the crime. A crime line's color is its item's in Per city and its city's otherwise, and on the
 * combined plot its dash is the item's. A summed line is solid, thicker and in its city's color.
 */
function trendLines(data, items, options, layout, theme) {
  const lines = [];
  filters.cities.forEach((code, cityIndex) => {
    const cityName = data.cities[code].name;
    if (layout.overLimit) {
      lines.push({
        label: `${cityName} · Total`,
        endLabel: cityName,
        item: 'Total',
        ...lineSeries(data, code, new Set(filters.categories), options),
        color: theme.cities[code],
        dash: 'solid',
        width: SUM_WIDTH,
        panel: 0,
      });
      return;
    }
    items.forEach((item, itemIndex) => {
      let panel = 0;
      if (layout.plotType === 'city') panel = cityIndex;
      if (layout.plotType === 'crime') panel = itemIndex;
      lines.push({
        label: `${cityName} · ${item.name}`,
        endLabel: cityName,
        item: item.name,
        ...lineSeries(data, code, new Set(item.categories), options),
        color: layout.plotType === 'city' ? itemLineColor(data, item) : theme.cities[code],
        dash: layout.plotType === 'combined' ? DASHES[itemIndex] : 'solid',
        width: LINE_WIDTH,
        panel,
      });
    });
  });
  return lines;
}

/** Panel titles: one per city, one per item, or a single untitled plot. */
function panelTitles(data, items, layout) {
  if (layout.plotType === 'city') return filters.cities.map((code) => data.cities[code].name);
  if (layout.plotType === 'crime') return items.map((item) => item.name);
  return [''];
}

/** Words joined into lines of at most maxChars, so a long axis title fits beside the plot. */
function wrapWords(text, maxChars) {
  const lines = [];
  for (const word of text.split(' ')) {
    const current = lines.at(-1);
    if (current && current.length + word.length + 1 <= maxChars) lines[lines.length - 1] = `${current} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** '7-day average' or '7- and 28-day averages'. */
function averagesName(windows) {
  return windows.length === 1 ? `${windows[0]}-day average` : `${windows[0]}- and ${windows[1]}-day averages`;
}

/**
 * The y-axis title as lines of at most maxChars: what is measured, per what period, and for rates
 * the population used.
 */
function yAxisTitleLines(options, maxChars) {
  const unit = filters.measure === 'rate' ? 'Offenses per 100,000 residents' : 'Offenses';
  let period = `per ${options.granularity}`;
  if (options.windows.length) {
    const averages = averagesName(options.windows);
    period = options.counts === 'hidden' ? `per day, ${averages}` : `per day, with ${averages}`;
  }
  const parts = [`${unit} ${period}`];
  const longest = longestWindow(options);
  if (options.indexed) parts.unshift(`Index, first ${longest ? `${longest}-day average` : options.granularity} shown = 100:`);
  if (filters.measure === 'rate') parts.push('(Census population of each year; 2026 uses 2025)');
  return wrapWords(parts.join(' '), maxChars);
}

/**
 * A line through every panel at each January 1 after the first plotted date, so a year's start and
 * end stand out from the other grid lines. Drawn over the lines, faintly, so dense daily counts
 * can't hide it.
 */
export function yearLines(traces, panelCount, color) {
  const dates = traces.flatMap((trace) => trace.x.filter((_, i) => trace.y[i] !== null)).sort();
  if (!dates.length) return [];
  const shapes = [];
  for (let year = Number(dates[0].slice(0, 4)) + 1; year <= Number(dates.at(-1).slice(0, 4)); year += 1) {
    for (let panel = 0; panel < panelCount; panel += 1) {
      shapes.push({
        type: 'line', layer: 'above', xref: 'x', yref: panel ? `y${panel + 1} domain` : 'y domain',
        x0: `${year}-01-01`, x1: `${year}-01-01`, y0: 0, y1: 1,
        line: { color, width: YEAR_LINE.width }, opacity: YEAR_LINE.opacity,
      });
    }
  }
  return shapes;
}

/** Decimal places shown for a count or an average. */
function valueDigits(kind, options) {
  if (options.indexed) return 0;
  if (filters.measure === 'rate') return 2;
  return kind === 'counts' ? 0 : 1;
}

function formatValue(value, digits) {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/**
 * A line's value in the hover card for the point at index i, with its averages beside the count:
 * '14 (7-day 11.3 · 28-day 10.9)', or the averages alone with counts hidden. Null with nothing to show.
 */
function hoverValue(line, i, options) {
  const averages = options.windows
    .map((window) => [window, line.series.get(window)[i].value])
    .filter(([, value]) => value !== null)
    .map(([window, value]) => `${window}-day ${formatValue(value, valueDigits(window, options))}`);
  if (!line.series.has('counts')) return averages.length ? averages.join(' · ') : null;
  const count = line.series.get('counts')[i].value;
  if (count === null && !options.windows.length) return null;
  const countText = count === null ? '–' : formatValue(count, valueDigits('counts', options));
  return averages.length ? `${countText} (${averages.join(' · ')})` : countText;
}

/**
 * The hover card for the period at `date`: one row per line, each in its line's color. With several
 * cities and several lines each, the rows sit under a heading per city; with one city, it heads the card.
 * carriers: [{ line, dates }], the lines in drawing order with their dates.
 */
export function periodCard(carriers, date, options) {
  const rows = carriers.map(({ line, dates }) => {
    const i = dates.indexOf(date);
    const value = i < 0 ? null : hoverValue(line, i, options);
    return value === null ? null : { city: line.endLabel, item: line.item, label: line.label, value, color: line.color };
  }).filter(Boolean);
  if (!rows.length) return null;
  const cities = [...new Set(carriers.map(({ line }) => line.endLabel))];
  const card = { title: periodLabel(date, options.granularity) };
  const perCity = carriers.length > cities.length;
  if (cities.length === 1) {
    card.subtitle = cities[0];
    card.sections = [{ rows: rows.map(({ item, value, color }) => ({ label: item, value, color })) }];
  } else if (perCity) {
    card.sections = cities.map((city) => ({
      heading: city,
      rows: rows.filter((row) => row.city === city).map(({ item, value, color }) => ({ label: item, value, color })),
    }));
  } else {
    card.sections = [{ rows: rows.map(({ label, value, color }) => ({ label, value, color })) }];
  }
  return card;
}

/**
 * Plotly mode for one part of a line. Months always get markers. Days and weeks are plain lines,
 * except a part with a single value: Plotly draws nothing for a lone point in 'lines' mode.
 */
function lineMode(points, options) {
  if (options.granularity === 'month') return 'lines+markers';
  const values = points.filter((point) => point.value !== null);
  return values.length === 1 ? 'lines+markers' : 'lines';
}

/**
 * The Plotly traces, one per drawn part of each line. Faded parts come first, so Plotly draws
 * them beneath every full-strength line; within a line the wider parts go first. One part of each
 * line carries its hover and legend entry, the counts when drawn and otherwise the shortest
 * average (marked `carries`), and the others are skipped by hover, so the card keeps one row per line.
 */
function chartTraces(lines, options) {
  const styles = SERIES_STYLES[options.counts];
  const kinds = drawnKinds(options);
  const carrierKind = styles.counts ? 'counts' : Math.min(...options.windows);
  const layered = [];
  for (const line of lines) {
    for (const kind of kinds) {
      const points = line.series.get(kind);
      const style = styles[kind];
      const carrier = kind === carrierKind;
      const trace = {
        x: points.map((point) => point.date),
        y: points.map((point) => point.value),
        type: 'scatter',
        mode: lineMode(points, options),
        name: carrier ? line.label : `${line.label} · ${kind === 'counts' ? 'daily count' : `${kind}-day average`}`,
        legendgroup: line.label,
        line: { color: line.color, width: line.width * style.scale, dash: line.dash },
        // A total's marker is larger, so it rings a crime marker that lands on the same point.
        marker: { color: line.color, size: line.width === SUM_WIDTH ? SUM_MARKER_SIZE : MARKER_SIZE },
        yaxis: line.panel > 0 ? `y${line.panel + 1}` : 'y',
      };
      if (style.faded) trace.opacity = FADED_OPACITY;
      if (!carrier) {
        trace.hoverinfo = 'skip';
        trace.showlegend = false;
      }
      layered.push({ faded: style.faded, trace, carries: carrier ? line : null });
    }
  }
  const ordered = [...layered.filter((entry) => entry.faded), ...layered.filter((entry) => !entry.faded)];
  const traces = ordered.map((entry) => entry.trace);
  // The lines whose traces hover, in line order, for the hover card.
  traces.carriers = layered.filter((entry) => entry.carries).map((entry) => ({ line: entry.carries, dates: entry.trace.x }));
  return traces;
}

/**
 * City names at the end of each line, nudged apart so they don't overlap. Each sits at the end of
 * the line's most prominent part: the counts when emphasized or alone, otherwise the longest average.
 */
function endLabels(lines, traces, options, plotHeight) {
  const values = traces.flatMap((trace) => trace.y).filter((value) => value !== null);
  const top = Math.max(...values);
  const bottom = options.indexed ? Math.min(...values) : 0;
  const pixelsPerUnit = plotHeight / ((top - bottom) || 1);
  const labelKind = options.counts === 'emphasized' ? 'counts' : (longestWindow(options) ?? 'counts');
  const ends = lines
    .map((line) => ({ label: line.endLabel, end: line.series.get(labelKind).findLast((point) => point.value !== null) }))
    .filter((line) => line.end)
    .sort((a, b) => b.end.value - a.end.value);

  let previousPixel = -Infinity;
  return ends.map(({ label, end }) => {
    const pixel = (top - end.value) * pixelsPerUnit;
    const placed = Math.max(pixel, previousPixel + CHART_FONT_SIZE + 4);
    previousPixel = placed;
    return {
      x: end.date, y: end.value, xref: 'x', yref: 'y', text: label, showarrow: false,
      xanchor: 'left', xshift: 6, yshift: pixel - placed, font: { color: themeColors().text },
    };
  });
}

/** First to last plotted date, padded by half a month when monthly markers sit on the ends. */
function dateRange(traces, options) {
  const dates = traces.flatMap((trace) => trace.x).sort();
  const padDays = options.granularity === 'month' ? 15 : 0;
  return [addDays(dates[0], -padDays), addDays(dates.at(-1), padDays)];
}

/** Why a line can't be indexed: what its base is, and that it is zero. */
function zeroBaseReason(options, plural) {
  const longest = longestWindow(options);
  if (longest) return `${plural ? 'every line\'s' : 'its'} first ${longest}-day average is 0`;
  return `${plural ? 'every line has' : 'it has'} no offenses in its first ${options.granularity}`;
}

/**
 * Why a chart with no values to plot is empty. Indexing blanks a line whose base is 0, even when
 * the range has data after it; other lines are empty because their city has no complete periods
 * in the range. The two causes can mix, for example when one city's data ends early.
 */
function emptyChartMessage(lines, options) {
  const period = options.granularity === 'day' ? 'days' : `complete ${options.granularity}s`;
  const zeroBaseline = lines.some((line) => line.zeroBaseline);
  const emptyCities = [...new Set(lines.filter((line) => !line.zeroBaseline).map((line) => line.endLabel))];
  if (!zeroBaseline) return `No ${period} in this date range. Widen the range or pick a shorter period.`;
  if (!emptyCities.length) {
    return `Can't index to 100: ${zeroBaseReason(options, true)}. Turn off indexing or move the start date.`;
  }
  const verb = emptyCities.length === 1 ? 'has' : 'have';
  const longest = longestWindow(options);
  const othersReason = longest
    ? `the other lines' first ${longest}-day averages are 0`
    : `the other lines have no offenses in their first ${options.granularity}`;
  return `Nothing to draw. ${joinNames(emptyCities)} ${verb} no ${period} in this date range,<br>`
    + `and ${othersReason}, so they can't be indexed to 100.`;
}

/** What the averages and the counts' styling mean, for the note under the chart. */
function averageNotes(options) {
  const { windows, counts } = options;
  const sentences = [windows.length === 1
    ? `The ${windows[0]}-day average for each day is the mean of that day and the ${windows[0] - 1} days before it.`
    : `Each average for a day is the mean of that day and the ${windows.map((window) => window - 1).join(' or ')} days before it; the ${Math.max(...windows)}-day line is the thicker one.`];
  if (counts === 'dimmed') sentences.push('The faint thin lines are the daily counts.');
  if (counts === 'hidden') sentences.push('Daily counts are hidden.');
  if (counts === 'emphasized') {
    sentences.push(`The daily counts are drawn full strength; the faint ${windows.length === 1 ? 'line is the average' : 'lines are the averages'}.`);
  }
  sentences.push(counts === 'hidden' ? 'Hover a day to read its averages.' : 'Hover a day to read its count and averages together.');
  return sentences;
}

function notes(data, lines, options, layout) {
  const sentences = [`Crimes shown: ${describeCrimes(data)}.`];
  if (layout.overLimit) {
    sentences.push(`Showing one summed line per city: pick ${MAX_ITEMS} or fewer crimes to see each separately. A whole crime group counts as one.`);
  }
  if (!layout.cityOnly) sentences.push('Hover the chart to see which city and crime each line is.');
  if (options.granularity === 'week') sentences.push('Weeks start on Monday.');
  if (options.granularity !== 'day') {
    sentences.push(`${options.granularity === 'week' ? 'Weeks' : 'Months'} not fully inside the date range or a city's data are left out.`);
  }
  if (options.windows.length) sentences.push(...averageNotes(options));
  if (options.indexed) {
    const longest = longestWindow(options);
    if (longest) {
      const counts = options.counts === 'hidden' ? '' : ', and its daily counts share that scale';
      sentences.push(`Each line is scaled so its first ${longest}-day average shown is 100, to compare change rather than size${counts}.`);
    } else {
      sentences.push(`Each line is scaled so its first ${options.granularity} shown is 100, to compare change rather than size.`);
    }
    const flat = lines.filter((line) => line.zeroBaseline);
    for (const line of flat) sentences.push(`${line.label} can't be indexed: ${zeroBaseReason(options, false)}.`);
  }
  if (filters.measure === 'rate') sentences.push('Rates use each city\'s Census population for the year; 2026 uses the 2025 estimate.');
  for (const code of filters.cities) {
    const last = data.cities[code].last_date;
    if (last < filters.end) sentences.push(`${data.cities[code].name} data ends ${formatDate(last)}.`);
  }
  sentences.push('Drag the bar under the chart to zoom into a period.');
  return sentences.join(' ');
}

/** The calendar name of the period starting on `date`: 'Jan 8, 2025', 'Week of Jan 6, 2025' or 'Jan 2025'. */
function periodLabel(date, granularity) {
  if (granularity === 'month') return formatMonth(date.slice(0, 7));
  return granularity === 'week' ? `Week of ${formatDate(date)}` : formatDate(date);
}

/** The Counts button shows its state in its label, and reads as pressed away from the default. */
function paintCountsButton(visible) {
  const button = elements.trendCounts;
  button.hidden = !visible;
  button.textContent = COUNTS_LABELS[countsMode];
  button.setAttribute('aria-pressed', String(countsMode !== 'dimmed'));
}

/**
 * Lays titled panels down the plot, each with a y axis of its own, over one x axis drawn under the
 * bottom panel, and sets the y title they share down the left of the stack.
 */
function stackPanels(plotLayout, titles, { plotHeight, axisStyle, yTitle, margin, theme }) {
  plotLayout.xaxis.anchor = `y${titles.length}`;
  const gap = PANEL_GAP_PX / plotHeight;
  const panelHeight = (1 - gap * (titles.length - 1)) / titles.length;
  titles.forEach((title, i) => {
    const top = 1 - i * (panelHeight + gap);
    plotLayout[i === 0 ? 'yaxis' : `yaxis${i + 1}`] = {
      ...axisStyle,
      domain: [Math.max(0, top - panelHeight), top],
    };
    plotLayout.annotations.push(headingAbove(title, top, theme.text));
  });
  plotLayout.annotations.push({
    name: SHARED_Y_TITLE, text: yTitle, textangle: -90, showarrow: false,
    xref: 'paper', yref: 'paper', x: 0, y: 0.5, xanchor: 'left', yanchor: 'middle', xshift: -margin.l,
    font: { size: AXIS_TITLE_SIZE, color: theme.text },
  });
}

/** The seasonal chart's settings. Separate panels are drawn only for 2 to MAX_SPLIT crimes. */
function readYearOptions(items) {
  return {
    window: Number(yearRollingPills.value),
    percent: yearScalePills.value === 'percent',
    split: yearCrimesPills.value === 'split' && items.length > 1 && items.length <= MAX_SPLIT,
  };
}

/** The Crimes control shows with two or more crimes picked, with what can be drawn pressed. */
function paintSeasonControls(items) {
  elements.trendYearCrimesField.hidden = items.length < 2;
  // Past MAX_SPLIT crimes only "Added together" can be drawn, and shows as pressed; the choice is kept.
  const canSplit = items.length <= MAX_SPLIT;
  for (const pill of elements.trendYearCrimes.children) {
    pill.disabled = pill.dataset.value === 'split' && !canSplit;
    pill.setAttribute('aria-pressed', String(pill.dataset.value === (canSplit ? yearCrimesPills.value : 'sum')));
  }
}

/** Draws the seasonal chart from the shared filters and its own controls. */
function renderSeasons(data) {
  const items = selectionItems(data);
  paintSeasonControls(items);
  const options = readYearOptions(items);
  const theme = themeColors();
  const chart = yearsChart(data, items, options, theme);
  const titles = chart.panels.map((panel) => panel.heading);
  const hasData = chart.panels.some((panel) => panel.lines.length);
  const singlePanel = titles.length === 1;
  const height = singlePanel ? 480 : 120 + 220 * titles.length;
  const headingSpace = LABEL_GAP + HEADING_HEIGHT;
  const margin = { t: headingSpace + LABEL_GAP + LEGEND_ROW_HEIGHT + 8, r: 16, b: 40 };
  const plotHeight = height - margin.t - margin.b;
  const titleLines = wrapWords(yearsAxisTitle(options), singlePanel ? TITLE_LINE_CHARS : Math.floor((plotHeight * 0.9) / TITLE_CHAR_PX));
  const yTitle = titleLines.join('<br>');
  margin.l = singlePanel ? 56 + 16 * titleLines.length : TICK_LABEL_SPACE + LABEL_GAP + TITLE_LINE_PX * titleLines.length;
  // Each y axis fits its lines rather than starting at 0, which would flatten the seasons out of sight.
  const axisStyle = {
    gridcolor: theme.grid, zeroline: false, tickformat: ',', rangemode: 'normal',
    ...(options.percent ? { ticksuffix: '%' } : {}),
  };
  const plotLayout = {
    ...baseLayout(),
    height,
    margin,
    hovermode: 'x unified',
    showlegend: hasData,
    legend: legendAbove(plotHeight, {}, HEADING_HEIGHT + LABEL_GAP),
    // Keeps the years hidden from the key hidden when the filters change.
    uirevision: 'years',
    xaxis: {
      type: 'date', range: ['2000-01-01', '2000-12-31'], dtick: 'M1', tickformat: '%b', gridcolor: theme.grid,
      showspikes: true, spikemode: 'across', spikesnap: 'hovered data', spikethickness: 1, spikedash: 'solid', spikecolor: theme.grid,
      ticklabelstandoff: 6,
    },
    annotations: [],
    // In percentages, a dashed line at 100% marks each year's average day.
    shapes: options.percent ? titles.map((_, i) => ({
      type: 'line', layer: 'below', xref: 'paper', x0: 0, x1: 1, yref: i ? `y${i + 1}` : 'y', y0: 100, y1: 100,
      line: { color: theme.reference, width: 1.5, dash: 'dash' },
    })) : [],
  };
  if (singlePanel) {
    plotLayout.yaxis = { ...axisStyle, title: { text: yTitle } };
    plotLayout.annotations.push(headingAbove(titles[0], 1, theme.text));
  } else {
    stackPanels(plotLayout, titles, { plotHeight, axisStyle, yTitle, margin, theme });
  }
  if (!hasData) {
    plotLayout.annotations = [{
      text: `No ${options.window}-day averages in this date range. Widen the range.`,
      xref: 'paper', yref: 'paper', x: 0.5, y: 0.5, showarrow: false, font: { color: theme.text, size: 14 },
    }];
  }
  const describe = ([point]) => {
    const trace = point ? chart.traces[point.curveNumber] : null;
    const date = trace?.x[point.pointIndex ?? point.pointNumber];
    return date && trace.meta ? yearsCard(chart.panels[trace.meta.panel], date, options) : null;
  };
  drawChart(elements.seasonChart, chart.traces, plotLayout, {}, describe);
  elements.seasonNote.textContent = yearsNotes(data, items, options, chart);
  seasonSettings?.update();
}

/** Draws both of the tab's charts from the shared filters. */
export function renderTrends(data) {
  renderOverTime(data);
  renderSeasons(data);
}

/** Draws the chart of offenses over time from the shared filters and its own controls. */
function renderOverTime(data) {
  const options = readOptions();
  const items = selectionItems(data);
  const layout = plan(items, options);
  rollingPills.setDisabled(options.granularity !== 'day');
  plotTypePills.setDisabled(layout.overLimit);
  paintCountsButton(options.windows.length > 0);

  const theme = themeColors();
  const lines = trendLines(data, items, options, layout, theme);
  const traces = chartTraces(lines, options);
  const panels = panelTitles(data, items, layout);
  const hasData = traces.some((trace) => trace.y.some((value) => value !== null));
  const singlePanel = panels.length === 1;
  const showEndLabels = singlePanel && layout.cityOnly && !NARROW.matches && hasData;

  const height = singlePanel ? 480 : 120 + 190 * panels.length;
  // The hover card names every line, so the legend is only needed where end labels can't be shown.
  const showLegend = layout.cityOnly && singlePanel && !showEndLabels;
  // Every panel of several has a heading; a lone city or crime panel keeps one, the combined plot none.
  const hasHeading = !singlePanel || Boolean(panels[0]);
  // Above the plot: a heading LABEL_GAP off it, then a legend LABEL_GAP above that.
  const headingSpace = hasHeading ? LABEL_GAP + HEADING_HEIGHT : 0;
  const legendSpace = showLegend ? LABEL_GAP + LEGEND_ROW_HEIGHT : 0;
  const margin = { t: Math.max(24, headingSpace + legendSpace + 8), r: showEndLabels ? 110 : 16, b: 40 };
  // The plot's height in px, less the range slider under it.
  const plotHeight = (height - margin.t - margin.b) * (1 - SLIDER_THICKNESS);
  // A lone plot's title sits beside it. Stacked panels share one, set down the whole stack's height:
  // a title per panel would be taller than its panel and run into the ones beside it.
  const titleLines = yAxisTitleLines(options, singlePanel ? TITLE_LINE_CHARS : Math.floor((plotHeight * 0.9) / TITLE_CHAR_PX));
  const yTitle = titleLines.join('<br>');
  // Each title line needs about 16 px beside the tick labels; the shared title's lines are set in the margin.
  margin.l = singlePanel ? 56 + 16 * titleLines.length : TICK_LABEL_SPACE + LABEL_GAP + TITLE_LINE_PX * titleLines.length;
  const axisStyle = { gridcolor: theme.grid, zeroline: false, tickformat: ',', rangemode: options.indexed ? 'normal' : 'tozero' };
  const plotLayout = {
    ...baseLayout(),
    height,
    margin,
    // Hovering anywhere over a period picks every line at it; the hover card lists them all.
    hovermode: 'x unified',
    showlegend: showLegend,
    legend: legendAbove(plotHeight, {}, hasHeading ? HEADING_HEIGHT + LABEL_GAP : 0),
    xaxis: {
      type: 'date',
      gridcolor: theme.grid,
      // A guide line through the hovered period, which Plotly draws only with its own hover box.
      showspikes: true,
      spikemode: 'across',
      spikesnap: 'hovered data',
      spikethickness: 1,
      spikedash: 'solid',
      spikecolor: theme.grid,
      ticklabelstandoff: 6,
      // Faint dotted lines at each quarter, to read the seasons against the year lines.
      minor: { dtick: 'M3', tick0: '2020-01-01', showgrid: true, gridcolor: theme.grid, griddash: 'dot', ticklen: 0 },
      rangeslider: { visible: hasData, thickness: 0.08, bgcolor: 'rgba(0,0,0,0)', bordercolor: theme.grid },
    },
    annotations: [],
    shapes: yearLines(traces, panels.length, theme.text),
  };
  if (showEndLabels) {
    // End labels would otherwise stretch the autorange past the last date.
    const range = dateRange(traces, options);
    plotLayout.xaxis.range = range;
    plotLayout.xaxis.rangeslider.range = range;
  }
  // With one plotted period Plotly would pad the lone date by a millisecond and label clock times,
  // so the axis spans a few days around it and its only tick names the period.
  const plottedDates = new Set(traces.flatMap((trace) => trace.x.filter((_, i) => trace.y[i] !== null)));
  if (plottedDates.size === 1) {
    const [date] = plottedDates;
    const range = [addDays(date, -SINGLE_PERIOD_PAD_DAYS[options.granularity]), addDays(date, SINGLE_PERIOD_PAD_DAYS[options.granularity])];
    Object.assign(plotLayout.xaxis, { range, tickvals: [date], ticktext: [periodLabel(date, options.granularity)] });
    plotLayout.xaxis.rangeslider.range = range;
  }

  if (singlePanel) {
    // A lone city or crime panel keeps its heading; the combined plot has none.
    plotLayout.yaxis = { ...axisStyle, title: { text: yTitle } };
    if (panels[0]) plotLayout.annotations.push(headingAbove(panels[0], 1, theme.text));
    if (showEndLabels) plotLayout.annotations.push(...endLabels(lines, traces, options, (height - margin.t - margin.b) * 0.8));
  } else {
    stackPanels(plotLayout, panels, { plotHeight, axisStyle, yTitle, margin, theme });
  }

  if (!hasData) {
    plotLayout.annotations = [{
      text: emptyChartMessage(lines, options),
      xref: 'paper', yref: 'paper', x: 0.5, y: 0.5, showarrow: false, font: { color: theme.text, size: 14 },
    }];
  }

  const describe = ([point]) => {
    const date = point ? traces[point.curveNumber]?.x[point.pointIndex ?? point.pointNumber] : null;
    return date ? periodCard(traces.carriers, date, options) : null;
  };
  drawChart(elements.trendChart, traces, plotLayout, {}, describe);
  elements.trendNote.textContent = notes(data, lines, options, layout);
  settings?.update();
}

/** Re-renders a chart when one of its own controls changes. */
export function setUpTrends(data) {
  const redraw = () => renderOverTime(data);
  const redrawSeasons = () => renderSeasons(data);
  plotTypePills = createPills(elements.trendPlotType, [
    { value: 'city', label: 'Per city' },
    { value: 'crime', label: 'Per crime' },
    { value: 'combined', label: 'Combined' },
  ], 'city', redraw);
  yearCrimesPills = createPills(elements.trendYearCrimes, [
    { value: 'sum', label: 'Added together' },
    { value: 'split', label: 'Separate panels' },
  ], 'sum', redrawSeasons);
  yearScalePills = createPills(elements.trendYearScale, [
    { value: 'count', label: 'Offenses' },
    { value: 'percent', label: '% of year\'s average' },
  ], 'count', redrawSeasons);
  yearRollingPills = createPills(elements.trendYearRolling, [
    { value: '7', label: '7-day' },
    { value: '28', label: '28-day' },
  ], '28', redrawSeasons);
  granularityPills = createPills(elements.trendGranularity, [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
  ], 'day', redraw);
  rollingPills = createPills(elements.trendRolling, [
    { value: '0', label: 'None' },
    { value: '7', label: '7-day' },
    { value: '28', label: '28-day' },
    { value: 'both', label: 'Both' },
  ], '0', redraw);
  elements.trendCounts.addEventListener('click', () => {
    countsMode = COUNTS_MODES[(COUNTS_MODES.indexOf(countsMode) + 1) % COUNTS_MODES.length];
    redraw();
  });
  elements.trendIndexed.addEventListener('click', () => {
    const on = elements.trendIndexed.getAttribute('aria-pressed') === 'true';
    elements.trendIndexed.setAttribute('aria-pressed', String(!on));
    redraw();
  });
  // Each chart's own settings: a count of those changed, and one button that puts them all back. The
  // filters above, and the charts' zoom, are not part of them.
  settings = settingsSummary('Trends', changedTrendSettings, () => {
    plotTypePills.select('city');
    granularityPills.select('day');
    rollingPills.select('0');
    countsMode = 'dimmed';
    elements.trendIndexed.setAttribute('aria-pressed', 'false');
    redraw();
  });
  elements.trendSettings.replaceChildren(settings.element);
  seasonSettings = settingsSummary('Seasonal trends', changedSeasonSettings, () => {
    yearCrimesPills.select('sum');
    yearScalePills.select('count');
    yearRollingPills.select('28');
    redrawSeasons();
  });
  elements.seasonSettings.replaceChildren(seasonSettings.element);
}

/**
 * How many of the first chart's five settings differ from their defaults: Plot type, Period, Rolling
 * average, Counts and Index. Counts is counted only while its button shows, with a rolling average on.
 */
export function changedTrendSettings() {
  const options = readOptions();
  return [
    plotTypePills.value !== 'city',
    granularityPills.value !== 'day',
    rollingPills.value !== '0',
    options.windows.length > 0 && countsMode !== 'dimmed',
    options.indexed,
  ].filter(Boolean).length;
}

/** How many of the seasonal chart's settings differ from their defaults: Crimes, Y axis and Rolling average. */
export function changedSeasonSettings() {
  return [
    yearCrimesPills.value !== 'sum',
    yearScalePills.value !== 'count',
    yearRollingPills.value !== '28',
  ].filter(Boolean).length;
}
