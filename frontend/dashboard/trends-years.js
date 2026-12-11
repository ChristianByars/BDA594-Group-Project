// The Trends tab's "Explore seasonal trends" chart: a panel per city, or per city and crime, with one line per
// year on a January to December axis, so the seasons of different years can be read against each other.

import { addDays } from '../shared/data.js';
import { formatDate, joinNames, yearShade } from '../shared/display.js';
import { describeCrimes, filters } from './filters.js';
import { dailyValues, trailingAverage } from './series.js';

/** With more crimes than this picked, they are only added together: each would take a panel per city. */
export const MAX_SPLIT = 3;
/** The last days of a city's data, drawn dotted: late reports may still be missing from them. */
export const RECENT_DAYS = 30;
// Every year is drawn on this one, a leap year, so that February 29 has a place.
const AXIS_YEAR = '2000';
const LINE_WIDTH = 1.6;
const NEWEST_WIDTH = 3;

/** The day a date falls on along the shared January to December axis. */
const axisDate = (date) => `${AXIS_YEAR}${date.slice(4)}`;

/** Every year any city has data for, oldest first, so a year keeps its shade whatever is filtered. */
function allYears(data) {
  const cities = Object.values(data.cities);
  const first = Math.min(...cities.map((city) => Number(city.first_date.slice(0, 4))));
  const last = Math.max(...cities.map((city) => Number(city.last_date.slice(0, 4))));
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/** How far along the years `year` is, 0 for the oldest to 1 for the newest. */
function agePosition(years, year) {
  return years.length > 1 ? years.indexOf(year) / (years.length - 1) : 1;
}

/**
 * The panels as { title, heading, city, categories }: one per city, or with `split`, per city and crime.
 * The heading drawn above a panel always names its crimes; the title names them only when split.
 */
function yearPanels(data, items, split) {
  return filters.cities.flatMap((city) => {
    const name = data.cities[city].name;
    if (!split) {
      return [{ title: name, heading: `${name} · ${describeCrimes(data)}`, city, categories: new Set(filters.categories) }];
    }
    return items.map((item) => {
      const title = `${name} · ${item.name}`;
      return { title, heading: title, city, categories: new Set(item.categories) };
    });
  });
}

/**
 * A panel's lines, oldest year first, as { year, points: [{ date, value, recent }] }, for the years
 * with a value inside the date filter. Averages use the days before the filter's start where the
 * data has them. With `percent`, each value is a percentage of its year's average day among the
 * days shown, leaving out the recent ones so that late reports don't lower it.
 */
function panelLines(data, panel, { window, percent }) {
  const daily = dailyValues(data, panel.city, panel.categories);
  const average = trailingAverage(daily, window);
  const recentAfter = addDays(data.cities[panel.city].last_date, -RECENT_DAYS);
  const years = new Map();
  daily.forEach((day, i) => {
    if (day.date < filters.start || day.date > filters.end) return;
    const year = Number(day.date.slice(0, 4));
    if (!years.has(year)) years.set(year, { year, days: [], points: [] });
    const entry = years.get(year);
    const recent = day.date > recentAfter;
    entry.days.push({ value: day.value, recent });
    if (average[i].value !== null) entry.points.push({ date: day.date, value: average[i].value, recent });
  });
  return [...years.values()].filter((entry) => entry.points.length).map(({ year, days, points }) => {
    if (!percent) return { year, points };
    const settled = days.filter((day) => !day.recent);
    const basis = settled.length ? settled : days;
    const mean = basis.reduce((total, day) => total + day.value, 0) / basis.length;
    return { year, points: points.map((point) => ({ ...point, value: mean ? (point.value / mean) * 100 : null })) };
  });
}

/**
 * The view's panels and Plotly traces. options: { window, percent, split }. Returns
 * { panels, traces, newest, hasRecent }: panels as { title, heading, city, lines }, and newest the latest year drawn.
 * Each line is a solid trace, plus a dotted one over its recent days. The key has one gray entry per
 * year, light to dark like every city's shades, and a click on it hides that year in every panel.
 */
export function yearsChart(data, items, options, theme) {
  const years = allYears(data);
  const panels = yearPanels(data, items, options.split)
    .map((panel) => ({ ...panel, lines: panelLines(data, panel, options) }));
  const drawnYears = [...new Set(panels.flatMap((panel) => panel.lines.map((line) => line.year)))].sort();
  const newest = drawnYears.at(-1) ?? null;
  const width = (year) => (year === newest ? NEWEST_WIDTH : LINE_WIDTH);

  const traces = drawnYears.map((year) => ({
    x: [null], y: [null], type: 'scatter', mode: 'lines', name: String(year), legendgroup: String(year),
    hoverinfo: 'skip',
    line: { color: yearShade(theme.outline, agePosition(years, year), theme), width: width(year) },
  }));
  let hasRecent = false;
  panels.forEach((panel, p) => {
    for (const line of panel.lines) {
      const color = yearShade(theme.cities[panel.city], agePosition(years, line.year), theme);
      line.color = color;
      const trace = (points, dash) => ({
        x: points.map((point) => axisDate(point.date)),
        y: points.map((point) => point.value),
        type: 'scatter', mode: 'lines', name: `${panel.title} · ${line.year}`, legendgroup: String(line.year), showlegend: false,
        line: { color, width: width(line.year), dash },
        yaxis: p > 0 ? `y${p + 1}` : 'y',
        meta: { panel: p },
      });
      const firstRecent = line.points.findIndex((point) => point.recent);
      const settled = firstRecent < 0 ? line.points : line.points.slice(0, firstRecent);
      if (settled.length) traces.push(trace(settled, 'solid'));
      if (firstRecent >= 0) {
        hasRecent = true;
        // It starts on the last settled point, so the dotted end joins the line.
        traces.push(trace(line.points.slice(Math.max(0, firstRecent - 1)), 'dot'));
      }
    }
  });
  return { panels, traces, newest, hasRecent };
}

function formatValue(value, { percent }) {
  if (percent) return `${Math.round(value)}%`;
  const digits = filters.measure === 'rate' ? 2 : 1;
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** The hover card for one day in one panel: each year's value on it, newest first. */
export function yearsCard(panel, date, options) {
  const day = date.slice(4);
  const rows = [...panel.lines].reverse().map((line) => {
    const point = line.points.find((candidate) => candidate.date.slice(4) === day);
    if (!point || point.value === null) return null;
    return {
      label: point.recent ? `${line.year} (may rise)` : String(line.year),
      value: formatValue(point.value, options),
      color: line.color,
    };
  }).filter(Boolean);
  if (!rows.length) return null;
  return { title: formatDate(`${AXIS_YEAR}${day}`).replace(`, ${AXIS_YEAR}`, ''), subtitle: panel.title, sections: [{ rows }] };
}

/** What the y axis measures. */
export function yearsAxisTitle({ window, percent }) {
  if (percent) return `${window}-day average, as % of the year's average day`;
  const unit = filters.measure === 'rate' ? 'Offenses per 100,000 residents' : 'Offenses';
  return `${unit} per day, ${window}-day average`;
}

/** The note under the chart. */
export function yearsNotes(data, items, options, { newest, hasRecent }) {
  const sentences = [`Crimes shown: ${describeCrimes(data)}${items.length > 1 && !options.split ? ', added together' : ''}.`];
  if (items.length > MAX_SPLIT) {
    sentences.push(`Pick ${MAX_SPLIT} or fewer crimes to see them in separate panels. A whole crime group counts as one.`);
  }
  sentences.push(`One line per year: lighter lines are earlier years, and the thickest is ${newest ?? 'the latest'}.`);
  sentences.push(`Each point is the average of that day and the ${options.window - 1} days before it.`);
  sentences.push('The y axes do not start at 0, so the rises and falls through the year can be seen.');
  if (options.percent) {
    sentences.push('Each year is measured against its own average day, so 110% means 10% above what was usual that year. This sets aside how years differ overall and shows when in the year crime runs high or low.');
  }
  if (hasRecent) {
    sentences.push(`The dotted end is the last ${RECENT_DAYS} days of data, which may still be missing late reports.`);
  }
  if (filters.measure === 'rate') sentences.push('Rates use each city\'s Census population for the year; 2026 uses the 2025 estimate.');
  const ended = filters.cities.filter((code) => data.cities[code].last_date < filters.end);
  if (ended.length) sentences.push(`${joinNames(ended.map((code) => `${data.cities[code].name} data ends ${formatDate(data.cities[code].last_date)}`))}.`);
  sentences.push('Click a year in the key to hide or show it. Hover a day to compare the years on it.');
  return sentences.join(' ');
}
