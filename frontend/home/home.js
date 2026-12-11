// Home page: one headline finding each from the Compare, Statistics and Map tabs, plus how offense rates
// differ with poverty, worked out from the dashboard's data over the dates all three cities cover. Each
// card shows its figures a day, a week, a month and a year, and a chart of each full year, as slides.

import { setUpBanner } from '../shared/banner.js';
import { content } from '../shared/content.js';
import { reportContentProblems } from '../shared/content-format.js';
import { setUpFooter } from '../shared/footer.js';
import { PER_RESIDENTS, addDays, datesBetween, fetchData, populationFor, populationsByCity } from '../shared/data.js';
import { formatDate, formatMonth, formatNumber, joinNames, themeColors } from '../shared/display.js';
import { UNRELIABLE_LA_GROUPS } from '../dashboard/filters.js';
import { dashboardLink } from '../dashboard/link.js';
import { describe, fillZeroDays } from '../dashboard/statistics.js';
import { CHART_WIDTH, besideHeading, downloadButton, setFigureCaption, svgCanvas } from '../shared/figure-export.js';
import { setUpCarousel } from './carousel.js';
import { chartHost, releaseCharts, stackedCharts, yearChart } from './year-chart.js';

const elements = Object.fromEntries([
  'status', 'findingsScope', 'homeScale', 'scopeTitle', 'homeNextTitle', 'homeNextLinks',
  'compareAnswer', 'compareCities', 'statisticsAnswer', 'statisticsCities', 'mapAnswer', 'mapCities',
  'povertyAnswer', 'povertyCities', 'censusScope',
].map((id) => [id, document.getElementById(id)]));

// Areas with fewer residents are left out of the poverty quarters: their census estimates are unsteady.
const MIN_QUARTER_RESIDENTS = 1000;

/** The periods each card shows, in slide order, and their average length in days. */
export const PERIODS = ['day', 'week', 'month', 'year'];
export const PERIOD_DAYS = { day: 1, week: 7, month: 365.25 / 12, year: 365.25 };
// Every card opens on its year slide: crime rates are most often given a year.
const START_SLIDE = PERIODS.indexOf('year');

/**
 * The categories every city records fully: all but Non-Crime and the groups Los Angeles undercounts.
 * Returns the category names and the groups they belong to, in display order.
 */
export function comparableCategories(categories) {
  const excluded = new Set(['Non-Crime', ...UNRELIABLE_LA_GROUPS]);
  const kept = categories.filter((entry) => !excluded.has(entry.group));
  return { names: new Set(kept.map((entry) => entry.category)), groups: [...new Set(kept.map((entry) => entry.group))] };
}

/** The dates every city covers: the latest first date to the earliest last date. */
export function sharedRange(cities) {
  const start = cities.map((city) => city.first_date).sort().at(-1);
  const end = cities.map((city) => city.last_date).sort()[0];
  return { start, end };
}

function inRange(date, range) {
  return date >= range.start && date <= range.end;
}

/** The calendar years wholly inside the range, oldest first. */
export function fullYears(range) {
  const years = [];
  for (let year = Number(range.start.slice(0, 4)); year <= Number(range.end.slice(0, 4)); year += 1) {
    if (`${year}-01-01` >= range.start && `${year}-12-31` <= range.end) years.push(year);
  }
  return years;
}

const yearRange = (year) => ({ start: `${year}-01-01`, end: `${year}-12-31` });

/**
 * Days the monthly area counts cover: every day of the months the range touches, since they count
 * whole months (areaOffenses).
 */
export function monthSpanDays(range) {
  const [year, month] = range.end.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return datesBetween(`${range.start.slice(0, 7)}-01`, lastDay).length;
}

/** A total over `spanDays` days, as the average for one period: per day, week, month (a 12th of a year) or year. */
export function perPeriod(total, spanDays, period) {
  return (total / spanDays) * PERIOD_DAYS[period];
}

/** Offenses per 100,000 residents over the range, per city, highest first: [{ city, name, rate }]. */
export function cityRates(data, range, picked) {
  const rates = Object.fromEntries(data.cities.map((city) => [city.city, 0]));
  for (const row of data.dailyCounts) {
    if (!(row.city in rates) || !inRange(row.date, range) || !picked.has(row.category)) continue;
    rates[row.city] += (row.count * PER_RESIDENTS) / populationFor(data, row.city, Number(row.date.slice(0, 4)));
  }
  const results = data.cities.map((city) => ({ city: city.city, name: city.name, rate: rates[city.city] }));
  return results.sort((a, b) => b.rate - a.rate);
}

/** Days in the period starting `start`: 7 for a week, the month's or year's own length otherwise. */
function periodLength(start, period) {
  if (period === 'day') return 1;
  if (period === 'week') return 7;
  const [year, month] = start.split('-').map(Number);
  if (period === 'month') return new Date(Date.UTC(year, month, 0)).getUTCDate();
  return datesBetween(`${year}-01-01`, `${year}-12-31`).length;
}

/** The first day of the day, week (Monday), month or year holding the date. */
function periodStart(date, period) {
  if (period === 'day') return date;
  if (period === 'week') return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
  return period === 'month' ? `${date.slice(0, 7)}-01` : `${date.slice(0, 4)}-01-01`;
}

/**
 * The median and busiest of the whole periods in `days` ([date, count] pairs, oldest first, with no
 * gaps): { median, peak, peakStart, count }, or null with no whole period. Weeks start on Monday; a
 * week, month or year cut by either end of the days is left out. The earliest period wins a tie.
 */
export function periodSummary(days, period) {
  const totals = new Map();
  const lengths = new Map();
  for (const [date, count] of days) {
    const start = periodStart(date, period);
    totals.set(start, (totals.get(start) ?? 0) + count);
    lengths.set(start, (lengths.get(start) ?? 0) + 1);
  }
  const whole = [...totals].filter(([start]) => lengths.get(start) === periodLength(start, period));
  if (!whole.length) return null;
  const [peakStart, peak] = whole.reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  return { median: describe(whole.map(([, total]) => total)).median, peak, peakStart, count: whole.length };
}

/**
 * Each city's offenses over the range, days without any counted as 0, in the cities' order:
 * [{ city, name, periods, yearMedians }]. `periods` holds periodSummary for each of PERIODS;
 * `yearMedians` the median day within each full year, in fullYears order.
 */
export function typicalDays(data, range, picked) {
  return data.cities.map((city) => {
    const totals = new Map();
    for (const row of data.dailyCounts) {
      if (row.city !== city.city || !inRange(row.date, range) || !picked.has(row.category)) continue;
      totals.set(row.date, (totals.get(row.date) ?? 0) + row.count);
    }
    fillZeroDays(totals, range.start, range.end);
    const days = [...totals].sort(([a], [b]) => a.localeCompare(b));
    const periods = Object.fromEntries(PERIODS.map((period) => [period, periodSummary(days, period)]));
    const yearMedians = fullYears(range).map((year) => describe(days.filter(([date]) => date.startsWith(`${year}-`)).map(([, count]) => count)).median);
    return { city: city.city, name: city.name, periods, yearMedians };
  });
}

/**
 * Offenses per area over the months the range touches, as the Map tab shades them: LAPD areas for
 * Los Angeles, ZIP codes elsewhere. { city code: Map(area -> { total, groups: { group: count } }) };
 * offenses without an area are left out.
 */
export function areaOffenses(data, range, picked) {
  const months = { start: range.start.slice(0, 7), end: range.end.slice(0, 7) };
  const byCity = Object.fromEntries(data.cities.map((city) => [city.city, new Map()]));
  const add = (city, area, row) => {
    if (!(city in byCity) || area === null || row.month < months.start || row.month > months.end || !picked.has(row.category)) return;
    const entry = byCity[city].get(area) ?? { total: 0, groups: {} };
    const group = data.groupOf[row.category];
    entry.total += row.count;
    entry.groups[group] = (entry.groups[group] ?? 0) + row.count;
    byCity[city].set(area, entry);
  };
  for (const row of data.divisionMonthly) if (row.city === 'LA') add('LA', row.division, row);
  for (const row of data.zipMonthly) if (row.city !== 'LA') add(row.city, row.zip, row);
  return byCity;
}

/**
 * Each city's area with the most offenses: [{ city, name, area, label, count, share, groups }], where
 * share is the area's fraction of the city's offenses with a known area. A ZIP's label adds its area
 * name from `areaNames` ({ city code: { ZIP: name } }) when it has one: "ZIP 92101 · Downtown".
 */
export function busiestAreas(data, offenses, areaNames = {}) {
  return data.cities.map((city) => {
    const areas = [...offenses[city.city]];
    const total = areas.reduce((sum, [, entry]) => sum + entry.total, 0);
    const [area, entry] = areas.reduce((best, current) => (current[1].total > best[1].total ? current : best));
    const areaName = areaNames[city.city]?.[area];
    const label = city.city === 'LA' ? `${area} area` : `ZIP ${area}${areaName ? ` · ${areaName}` : ''}`;
    return { city: city.city, name: city.name, area, label, count: entry.total, share: entry.total / total, groups: entry.groups };
  });
}

/**
 * Census figures and offenses for one area or a whole city, from area_profiles.json rows and their
 * offenses. Counts and square miles add up; the poverty rate uses rows with both counts; the median
 * income is the mean of the rows' medians, weighted by population; `rate` is offenses per 100,000
 * residents over the offenses' whole span. Null where no row has the value.
 */
export function combineAreas(rows, offenses) {
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const populated = rows.filter((row) => row.population > 0);
  const population = sum(populated.map((row) => row.population));
  const withPoverty = populated.filter((row) => row.below_poverty !== null);
  const withIncome = populated.filter((row) => row.median_household_income !== null);
  const groups = {};
  for (const row of populated) {
    for (const [group, count] of Object.entries(offenses.get(row.area)?.groups ?? {})) groups[group] = (groups[group] ?? 0) + count;
  }
  const offenseTotal = sum(Object.values(groups));
  return {
    population,
    density: population / sum(populated.map((row) => row.square_miles)),
    povertyRate: withPoverty.length ? (100 * sum(withPoverty.map((row) => row.below_poverty))) / sum(withPoverty.map((row) => row.population)) : null,
    income: withIncome.length ? sum(withIncome.map((row) => row.median_household_income * row.population)) / sum(withIncome.map((row) => row.population)) : null,
    rate: population ? (offenseTotal * PER_RESIDENTS) / population : null,
    groups,
    offenses: offenseTotal,
  };
}

/**
 * The city's areas split by poverty rate: offenses per 100,000 residents in the highest-poverty quarter
 * and the lowest, pooled over each quarter's residents. Areas under MIN_QUARTER_RESIDENTS or without a
 * poverty rate are left out. { low, high, lowBelow, highAbove, ratio }, or null with fewer than 4 areas.
 */
export function povertyQuarters(rows, offenses) {
  const areas = rows
    .filter((row) => row.population >= MIN_QUARTER_RESIDENTS && row.poverty_rate !== null)
    .sort((a, b) => a.poverty_rate - b.poverty_rate);
  if (areas.length < 4) return null;
  const size = Math.floor(areas.length / 4);
  const lowest = areas.slice(0, size);
  const highest = areas.slice(-size);
  const low = combineAreas(lowest, offenses).rate;
  const high = combineAreas(highest, offenses).rate;
  return { low, high, lowBelow: lowest.at(-1).poverty_rate, highAbove: highest[0].poverty_rate, ratio: high / low };
}

/** A figure a period, to a sensible precision: 2 decimals under 10, 1 under 100, whole numbers above. */
export function periodNumber(value) {
  if (value < 10) return formatNumber(value, 2);
  return formatNumber(value, value < 100 ? 1 : 0);
}

/**
 * A line of text whose **marked** parts are figures, set apart so the numbers being compared stand out:
 * "**8,133** vs **4,134** offenses". The marks are not shown.
 */
export function withFigures(element, text) {
  text.split(/\*\*(.+?)\*\*/).forEach((part, index) => {
    if (!part) return;
    if (index % 2 === 0) {
      element.append(part);
      return;
    }
    const figure = document.createElement('strong');
    figure.className = 'finding-figure';
    figure.textContent = part;
    element.append(figure);
  });
  return element;
}

/**
 * A list item for one city: its name in the city color, a value and one or more detail lines or nodes.
 * A detail line's **marked** figures are emphasized (withFigures).
 */
function cityItem(code, name, value, details) {
  const item = document.createElement('li');
  item.className = 'finding-city';
  item.style.setProperty('--city', themeColors().cities[code]);
  const label = document.createElement('span');
  label.className = 'finding-city-name';
  label.textContent = name;
  item.append(label);
  if (value !== null) {
    const strong = document.createElement('strong');
    strong.className = 'finding-city-value';
    strong.textContent = value;
    item.append(strong);
  }
  for (const detail of [details].flat()) {
    if (typeof detail !== 'string') {
      item.append(detail);
      continue;
    }
    const line = document.createElement('span');
    line.className = 'finding-city-detail';
    item.append(withFigures(line, detail));
  }
  return item;
}

function cityList(items) {
  const list = document.createElement('ul');
  list.className = 'finding-cities';
  list.append(...items);
  return list;
}

function slideNote(text) {
  const note = document.createElement('p');
  note.className = 'period-note';
  return withFigures(note, text);
}

/** "a day", "a week": how the slides' figures name their period. */
const periodWords = (period) => `a ${period}`;
// The charts' heights in px: the three short cards' charts, and each row of the Map card's.
const LEAD_CHART_HEIGHT = 200;
const AREA_CHART_HEIGHT = 170;

// The slide each card was on, so a redraw (on a theme change) keeps it.
const carousels = {};

/**
 * Fills a card's carousel box with its slides: one for each of PERIODS, then the chart of each full
 * year. `slide(period)` returns the period slide's nodes, `yearsSlide()` the chart slide's. The chart
 * slide has a download button that saves its charts (chartSlideImage), named by the card's title.
 */
function fillCarousel(card, box, slide, yearsSlide) {
  const text = content.home.carousel;
  const title = content.home.cards?.[card]?.title ?? card;
  const track = document.createElement('div');
  track.className = 'period-track';
  const make = (label, nodes) => {
    const element = document.createElement('div');
    element.className = 'period-slide';
    const heading = document.createElement('h3');
    heading.className = 'period-label';
    heading.textContent = label;
    element.append(heading, ...nodes);
    return element;
  };
  const chartSlide = make(text.periods.years, yearsSlide());
  besideHeading(chartSlide.querySelector('h3'), downloadButton(() => title, () => chartSlideImage(chartSlide)));
  track.append(...PERIODS.map((period) => make(text.periods[period], slide(period))), chartSlide);
  const dots = document.createElement('div');
  dots.className = 'period-dots';
  box.replaceChildren(track, dots);
  carousels[card] = setUpCarousel({
    region: box, frame: box.closest('.finding-card') ?? box, track, dots, label: `${title} ${text.label}`, show: text.show, start: carousels[card]?.state().current ?? START_SLIDE,
  });
}

/**
 * A chart slide's image: its charts drawn again as wide as a saved figure, each Map row under its city
 * and area. Its key and note go in the caption above it (chartSlideCaption).
 */
function chartSlideImage(slide) {
  const rows = [...slide.querySelectorAll('.year-chart-host')].map((host) => {
    const city = host.closest('.area-charts .finding-city');
    if (!city) return { host, title: null };
    const style = window.getComputedStyle(city);
    return {
      host,
      title: [
        { text: `${city.querySelector('.finding-city-name').textContent} · `, color: style.color },
        { text: city.querySelector('.finding-city-value').textContent, color: style.getPropertyValue('--city') },
      ],
    };
  });
  const font = window.getComputedStyle(document.documentElement).getPropertyValue('--font-heading');
  const svg = stackedCharts(rows, CHART_WIDTH, font);
  const background = window.getComputedStyle(slide.closest('.section-card')).backgroundColor;
  return svgCanvas(svg, CHART_WIDTH, Number(svg.getAttribute('height')), { fontSource: slide, background });
}

/** A saved chart's caption: the card's question, the slide's note and the key to the cities' colors. */
function chartSlideCaption({ button, name }) {
  const slide = button.closest('.period-slide');
  const key = [...slide.querySelectorAll('.year-chart-key li')]
    .map((item) => ({ color: item.style.getPropertyValue('--city'), label: item.textContent }));
  return {
    title: name,
    lines: [...slide.querySelectorAll('.period-note')].map((note) => note.textContent),
    legend: key.length ? { items: key } : null,
  };
}

/** The chart of each full year: one line per city in its color, its values written by `format`. */
function citiesChart(years, cities, valuesOf, format, summary) {
  const colors = themeColors().cities;
  return chartHost((width) => yearChart({
    years, format, summary, width, height: LEAD_CHART_HEIGHT,
    lines: cities.map((entry) => ({ name: entry.name, color: colors[entry.city], values: valuesOf(entry) })),
  }));
}

/** The cities by name with a dot in each one's color: the key to a chart's lines. */
function chartKey(cities) {
  const key = document.createElement('ul');
  key.className = 'year-chart-key';
  for (const entry of cities) {
    const item = document.createElement('li');
    item.style.setProperty('--city', themeColors().cities[entry.city]);
    item.textContent = entry.name;
    key.append(item);
  }
  return key;
}

function yearsLabel(years) {
  return `${years[0]} to ${years.at(-1)}`;
}

function renderCompare({ rates, rateYears, years, spanDays }) {
  const [highest] = rates;
  const lowest = rates.at(-1);
  const ratio = (highest.rate / lowest.rate).toFixed(1);
  elements.compareAnswer.textContent = `${highest.name} has the highest rate, ${ratio} times ${lowest.name}'s.`;
  fillCarousel('compare', elements.compareCities, (period) => [cityList(rates.map((entry) => (
    cityItem(entry.city, entry.name, periodNumber(perPeriod(entry.rate, spanDays, period)), `Offenses per 100,000 residents in an average ${period}`)
  )))], () => [
    citiesChart(years, rates, (entry) => rateYears.map((year) => year[entry.city]), (value) => formatNumber(value), `Offenses per 100,000 residents in each full year, ${yearsLabel(years)}.`),
    chartKey(rates),
    slideNote(`Offenses per 100,000 residents in each full year, ${yearsLabel(years)}.`),
  ]);
}

/** How a busiest period is named: "Jan 1, 2020", "week of Jan 30, 2023", "May 2022" or "2022". */
function periodName(start, period) {
  if (period === 'day') return formatDate(start);
  if (period === 'week') return `week of ${formatDate(start)}`;
  return period === 'month' ? formatMonth(start.slice(0, 7)) : start.slice(0, 4);
}

/** The city with the highest median in every period, or null when it differs between periods. */
function busiestEveryPeriod(days) {
  const leaders = PERIODS.filter((period) => days.every((entry) => entry.periods[period]))
    .map((period) => [...days].sort((a, b) => b.periods[period].median - a.periods[period].median)[0]);
  return leaders.every((leader) => leader === leaders[0]) ? leaders[0] : null;
}

function renderStatistics({ days, years }) {
  const leader = busiestEveryPeriod(days);
  const busiestDay = leader ?? [...days].sort((a, b) => b.periods.day.median - a.periods.day.median)[0];
  elements.statisticsAnswer.textContent = leader
    ? `${leader.name} has the most offenses in a typical day, week, month and year: ${formatNumber(leader.periods.day.median)} on a median day.`
    : `${busiestDay.name} has the most on a median day: ${formatNumber(busiestDay.periods.day.median)} offenses.`;
  fillCarousel('statistics', elements.statisticsCities, (period) => {
    const nodes = [cityList(days.map((entry) => {
      const summary = entry.periods[period];
      if (!summary) return cityItem(entry.city, entry.name, '–', `No whole ${period} in these dates`);
      return cityItem(entry.city, entry.name, `${formatNumber(summary.median)} ${periodWords(period)}`,
        `Busiest: **${periodName(summary.peakStart, period)}**, with **${formatNumber(summary.peak)}**`);
    }))];
    if (period === 'day' && days.some((entry) => entry.periods.day?.peakStart.endsWith('-01-01'))) {
      nodes.push(slideNote('January 1 runs high every year: reports with no known date may be filed under it.'));
    }
    if (period === 'year' && days[0].periods.year) {
      nodes.push(slideNote(`Median of the ${days[0].periods.year.count} full years, ${yearsLabel(years)}.`));
    }
    return nodes;
  }, () => [
    citiesChart(years, days, (entry) => entry.yearMedians, (value) => formatNumber(value), `Median offenses a day in each full year, ${yearsLabel(years)}.`),
    chartKey(days),
    slideNote(`Median offenses a day within each full year, ${yearsLabel(years)}.`),
  ]);
}

const percent = (value, digits = 1) => `${value.toFixed(digits)}%`;
const dollars = (value) => `$${formatNumber(value / 1000, 1)}k`;

/** "**90%** higher than", "**12%** lower than" or "about the same as", the figure marked for withFigures. */
function relativeTo(value, reference) {
  const difference = Math.round((value / reference - 1) * 100);
  if (difference === 0) return 'about the same as';
  return `**${Math.abs(difference)}%** ${difference > 0 ? 'higher' : 'lower'} than`;
}

/** The crime group whose share of the area's offenses differs most from its share citywide. */
function standoutGroup(profile, city) {
  const shareOf = (groups, group) => (groups[group] ?? 0) / Object.values(groups).reduce((total, count) => total + count, 0);
  const gap = (group) => Math.abs(shareOf(profile.groups, group) - shareOf(city.groups, group));
  const group = Object.keys(city.groups).reduce((best, current) => (gap(current) > gap(best) ? current : best));
  return { group, area: shareOf(profile.groups, group) * 100, city: shareOf(city.groups, group) * 100 };
}

/**
 * The busiest area's lines for one period: its offenses, then how its census figures and crime mix
 * compare with the city's. Offenses and rates are averages for the period over `spanDays`.
 */
function areaDetails(entry, period, spanDays) {
  const each = (total) => periodNumber(perPeriod(total, spanDays, period));
  const lines = [`**${each(entry.count)}** offenses in an average ${period}, **${percent(entry.share * 100)}** of the city's total`];
  const { profile, citywide: city } = entry;
  if (!profile) return lines;
  lines.push(`Population density ${relativeTo(profile.density, city.density)} the city`);
  if (profile.povertyRate !== null) lines.push(`Poverty **${percent(profile.povertyRate)}** (city ${percent(city.povertyRate)})`);
  if (profile.income !== null) lines.push(`Median household income **${dollars(profile.income)}** (city ${dollars(city.income)})`);
  lines.push(`**${each(profile.rate)}** offenses per 100,000 residents ${periodWords(period)} (city ${each(city.rate)})`);
  const mix = standoutGroup(profile, city);
  lines.push(`${mix.group} crime **${percent(mix.area, 0)}** of offenses (city ${percent(mix.city, 0)})`);
  return lines;
}

function renderMap({ areas, years, areaSpanDays }) {
  const profiled = areas.filter((entry) => entry.profile);
  const denser = profiled.filter((entry) => entry.profile.density > entry.citywide.density).length;
  const poorer = profiled.filter((entry) => entry.profile.povertyRate > entry.citywide.povertyRate).length;
  elements.mapAnswer.textContent = denser === profiled.length && poorer === profiled.length
    ? 'In every city, the busiest area is denser and has more poverty than the city as a whole.'
    : `${denser} of ${profiled.length} busiest areas are denser than their city, and ${poorer} of ${profiled.length} have more poverty.`;
  const color = (entry) => themeColors().cities[entry.city];
  // The chart slide gives each city a row, its chart as wide as the slide beside the area's name.
  const areaCharts = cityList(areas.filter((entry) => entry.profile).map((entry) => cityItem(entry.city, entry.name, entry.label, [chartHost((width) => yearChart({
    years,
    width,
    height: AREA_CHART_HEIGHT,
    format: (value) => formatNumber(value),
    summary: `${entry.label} and all of ${entry.name}, offenses per 100,000 residents in each full year, ${yearsLabel(years)}.`,
    lines: [
      { name: entry.label, color: color(entry), values: entry.yearRates.area },
      { name: entry.name, color: color(entry), values: entry.yearRates.city, dashed: true },
    ],
  }))])));
  areaCharts.classList.add('area-charts');
  fillCarousel('map', elements.mapCities, (period) => [cityList(areas.map((entry) => (
    cityItem(entry.city, entry.name, entry.label, areaDetails(entry, period, areaSpanDays))
  )))], () => [
    areaCharts,
    slideNote(`Offenses per 100,000 residents in each full year, ${yearsLabel(years)}: the busiest area (solid, filled dot) and its whole city (dashed, hollow dot).`),
  ]);
}

function renderPoverty({ quarters, years, areaSpanDays, censusYear }) {
  const measured = quarters.filter((entry) => entry.quarters);
  const higher = measured.filter((entry) => entry.quarters.ratio > 1).length;
  const every = higher === measured.length ? 'In every city' : `In ${higher} of ${measured.length} cities`;
  elements.povertyAnswer.textContent = `${every}, the highest-poverty quarter of areas has more offenses per resident than the lowest-poverty quarter.`;
  const charted = measured.filter((entry) => entry.yearRatios.every((ratio) => Number.isFinite(ratio)));
  fillCarousel('poverty', elements.povertyCities, (period) => [cityList(measured.map(({ city, name, quarters: q }) => cityItem(city, name, `${q.ratio.toFixed(1)}×`, [
    `**${periodNumber(perPeriod(q.high, areaSpanDays, period))}** vs **${periodNumber(perPeriod(q.low, areaSpanDays, period))}** offenses per 100,000 residents in an average ${period}`,
    `Poverty **${percent(q.highAbove)}** and up vs **${percent(q.lowBelow)}** and below`,
  ])))], () => [
    citiesChart(years, charted, (entry) => entry.yearRatios, (value) => `${value.toFixed(1)}×`,
      `How many times the lowest-poverty quarter's offense rate the highest-poverty quarter's was, in each full year, ${yearsLabel(years)}.`),
    chartKey(charted),
    slideNote(`The highest-poverty quarter's offenses per resident over the lowest's, in each full year, ${yearsLabel(years)}. Area populations are ${censusYear} estimates.`),
  ]);
}

let findings = null;

function render() {
  if (!findings) return;
  releaseCharts();
  renderCompare(findings);
  renderStatistics(findings);
  renderMap(findings);
  renderPoverty(findings);
}

/** Offenses in the range in the picked categories, all cities together: what the findings count. */
export function offensesCounted(data, range, picked) {
  let total = 0;
  for (const row of data.dailyCounts) if (inRange(row.date, range) && picked.has(row.category)) total += row.count;
  return total;
}

/** Each card's link to the dashboard tab, set to the crimes and dates the findings use. */
export function findingLinks(range, groups) {
  const shared = { crimes: groups, from: range.start, to: range.end };
  return {
    compare: dashboardLink({ ...shared, tab: 'compare', measure: 'rate' }),
    statistics: dashboardLink({ ...shared, tab: 'statistics' }),
    map: dashboardLink({ ...shared, tab: 'map' }),
    poverty: dashboardLink({ ...shared, tab: 'correlation' }),
  };
}

/** The figures under the scope sentence: a number and its label from content.js, each a dt/dd pair. */
function renderScale(figures) {
  const labels = content.home.scope?.figures ?? {};
  elements.homeScale.replaceChildren(...Object.entries(figures).map(([key, value]) => {
    const group = document.createElement('div');
    const number = document.createElement('dd');
    number.textContent = formatNumber(value);
    const label = document.createElement('dt');
    label.textContent = labels[key] ?? key;
    group.append(label, number);
    return group;
  }));
}

/** The scope heading and the closing links, from content.js (`home.scope`, `home.next`). */
function renderPageText() {
  elements.scopeTitle.textContent = content.home.scope?.title ?? '';
  elements.homeNextTitle.textContent = content.home.next?.title ?? '';
  elements.homeNextLinks.replaceChildren(...(content.home.next?.links ?? []).map((entry) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = entry.href;
    link.textContent = entry.label;
    const text = document.createElement('span');
    text.textContent = entry.text;
    item.append(link, text);
    return item;
  }));
}

/** Each card's kicker, question and link label, from content.js (`home.cards`). */
function renderCardText() {
  for (const card of document.querySelectorAll('[data-card]')) {
    const text = content.home.cards?.[card.dataset.card] ?? {};
    card.querySelector('.finding-kicker').textContent = text.kicker ?? '';
    card.querySelector('h2').textContent = text.title ?? '';
    card.querySelector('.finding-link').textContent = text.link ?? '';
  }
}

async function init() {
  reportContentProblems();
  const outlinesDrawn = setUpBanner({ onThemeChange: render });
  setUpFooter();
  renderCardText();
  renderPageText();
  setFigureCaption(chartSlideCaption);

  try {
    const files = ['metadata.json', 'crime_categories.json', 'daily_counts.json', 'city_population.json', 'zip_monthly.json',
      'division_monthly.json', 'area_profiles.json'];
    const [metadata, categories, dailyCounts, cityPopulation, zipMonthly, divisionMonthly, profiles] = await Promise.all(files.map(fetchData));
    const data = {
      cities: metadata.cities,
      dailyCounts,
      populations: populationsByCity(cityPopulation),
      zipMonthly,
      divisionMonthly,
      groupOf: Object.fromEntries(categories.map((entry) => [entry.category, entry.group])),
    };

    const picked = comparableCategories(categories);
    const range = sharedRange(metadata.cities);
    const years = fullYears(range);
    const offenses = areaOffenses(data, range, picked.names);
    // The same counts for each full year, for the charts of each year.
    const yearOffenses = years.map((year) => areaOffenses(data, yearRange(year), picked.names));
    const profilesOf = (code) => profiles.filter((row) => row.city === code);
    const areaNames = Object.fromEntries(data.cities.map((city) => [
      city.city, Object.fromEntries(profilesOf(city.city).map((row) => [row.area, row.name])),
    ]));
    findings = {
      years,
      // Days the daily figures cover, and the whole months the area figures cover.
      spanDays: datesBetween(range.start, range.end).length,
      areaSpanDays: monthSpanDays(range),
      censusYear: Math.max(...profiles.map((row) => row.year ?? 0)),
      rates: cityRates(data, range, picked.names),
      rateYears: years.map((year) => Object.fromEntries(cityRates(data, yearRange(year), picked.names).map((entry) => [entry.city, entry.rate]))),
      days: typicalDays(data, range, picked.names),
      areas: busiestAreas(data, offenses, areaNames).map((entry) => {
        const row = profilesOf(entry.city).find((profile) => profile.area === entry.area);
        const citywide = combineAreas(profilesOf(entry.city), offenses[entry.city]);
        const yearRates = {
          area: row ? yearOffenses.map((counts) => combineAreas([row], counts[entry.city]).rate) : [],
          city: yearOffenses.map((counts) => combineAreas(profilesOf(entry.city), counts[entry.city]).rate),
        };
        return { ...entry, profile: row ? combineAreas([row], offenses[entry.city]) : null, citywide, yearRates };
      }),
      quarters: data.cities.map((city) => ({
        city: city.city,
        name: city.name,
        quarters: povertyQuarters(profilesOf(city.city), offenses[city.city]),
        yearRatios: yearOffenses.map((counts) => povertyQuarters(profilesOf(city.city), counts[city.city])?.ratio),
      })),
    };
    render();
    // Each card opens its tab on the crimes and dates worked out here, so the reader can check it.
    const links = findingLinks(range, picked.groups);
    for (const card of document.querySelectorAll('[data-card]')) card.querySelector('.finding-link').href = links[card.dataset.card];
    renderScale({
      offenses: offensesCounted(data, range, picked.names),
      cities: data.cities.length,
      days: findings.spanDays,
    });
    elements.findingsScope.textContent = `${joinNames(picked.groups)} crimes from ${formatDate(range.start)} to ${formatDate(range.end)}, `
      + `the dates all three cities cover. Society and Other crimes are left out because Los Angeles undercounts them. `
      + `A figure for a day, week, month or year is the average over these dates; the charts show each full year, ${yearsLabel(years)}.`;
    elements.censusScope.textContent = `Census figures are ${findings.censusYear} estimates by ZIP code; Los Angeles figures are the project's `
      + `estimates for its 21 LAPD areas. A city's figures combine its own areas: ZIP codes with its postal name `
      + `(for San Diego, also La Jolla and San Ysidro) and all of Los Angeles's LAPD areas. Offenses per resident run high `
      + `where many people work or visit but few live, such as downtowns. These figures describe; they don't show that `
      + `density or poverty causes crime.`;
    elements.status.textContent = `Data exported ${metadata.exported_at.slice(0, 10)} from crime.db built ${metadata.database_built_at.slice(0, 10)}.`;
  } catch (error) {
    console.error(error);
    elements.status.textContent = `Error loading data: ${error.message}`;
    elements.status.classList.add('error');
  }
  await outlinesDrawn;
}

export const ready = init();
