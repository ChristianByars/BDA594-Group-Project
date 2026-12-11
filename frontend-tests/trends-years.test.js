import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import { clickPill, loadPage } from './helpers/page.js';
import { FRONTEND } from './helpers/paths.js';

const CATEGORIES = JSON.parse(readFileSync(join(FRONTEND, 'data', 'crime_categories.json'), 'utf8'));
// Three years of data; the last one stops at the end of September.
const FIRST = '2023-01-01';
const LAST = '2025-09-30';
const CITIES = {
  LA: { city: 'LA', name: 'Los Angeles', first_date: FIRST, last_date: LAST },
  SD: { city: 'SD', name: 'San Diego', first_date: FIRST, last_date: LAST },
};
// Each category's daily count is its display order, times the year's level, times the city's.
const YEAR_LEVEL = { 2023: 3, 2024: 2, 2025: 1 };
const CITY_FACTOR = { LA: 1, SD: 2 };
const orderOf = (name) => CATEGORIES.filter((entry) => entry.group === name || entry.category === name)
  .reduce((total, entry) => total + entry.order, 0);

const { window, document } = loadPage();
document.documentElement.dataset.theme = 'light';
window.matchMedia = () => ({ matches: false });
let drawn = null;
let overTime = null;
globalThis.Plotly = {
  react(element, traces, layout) {
    if (element.id === 'seasonChart') drawn = { traces, layout, element };
    else overTime = { traces, layout };
  },
};

const { addDays, datesBetween } = await import(pathToFileURL(join(FRONTEND, 'shared/data.js')).href);
const data = {
  cities: CITIES,
  categories: CATEGORIES,
  groupOf: Object.fromEntries(CATEGORIES.map((entry) => [entry.category, entry.group])),
  dailyCounts: Object.keys(CITIES).flatMap((city) => datesBetween(FIRST, LAST).flatMap((date) => CATEGORIES.map(({ category, order }) => (
    { city, date, category, count: order * YEAR_LEVEL[date.slice(0, 4)] * CITY_FACTOR[city] })))),
  metadata: { cities: Object.values(CITIES) },
  populations: Object.fromEntries(Object.keys(CITIES).map((city) => [city, { 2023: 100000, 2024: 100000, 2025: 100000 }])),
};

const { filters, setUpFilterBar } = await import(pathToFileURL(join(FRONTEND, 'dashboard/filters.js')).href);
const { SHARED_Y_TITLE, changedSeasonSettings, changedTrendSettings, renderTrends, setUpTrends } = await import(pathToFileURL(join(FRONTEND, 'dashboard/trends.js')).href);
const { RECENT_DAYS } = await import(pathToFileURL(join(FRONTEND, 'dashboard/trends-years.js')).href);
const { yearShade, THEMES } = await import(pathToFileURL(join(FRONTEND, 'shared/display.js')).href);
setUpTrends(data);
setUpFilterBar(data, () => renderTrends(data));

const byId = (id) => document.getElementById(id);
const note = () => byId('seasonNote').textContent;
const pressed = (id) => [...byId(id).children].filter((pill) => pill.getAttribute('aria-pressed') === 'true').map((pill) => pill.textContent);
const headings = () => drawn.layout.annotations.filter((label) => label.name !== SHARED_Y_TITLE).map((label) => label.text);
/** The drawn lines, without the key's entries. */
const lines = () => drawn.traces.filter((trace) => trace.meta);
const lineNamed = (name, dash = 'solid') => lines().find((trace) => trace.name === name && trace.line.dash === dash);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

/** All crimes, added together, offenses, 28-day. */
function setUp() {
  clickPill(document, 'groupPills', 'All');
  clickPill(document, 'trendYearScale', 'Offenses');
  clickPill(document, 'trendYearRolling', '28-day');
  renderTrends(data);
}

/** The daily total of every picked crime in a city in a year. */
const allCrimes = (city, year) => data.dailyCounts
  .filter((row) => row.city === city && row.date === `${year}-06-01` && filters.categories.includes(row.category)).reduce((total, row) => total + row.count, 0);

describe('Explore seasonal trends', () => {
  it('draws a panel per city with a line per year on one January to December axis', () => {
    setUp();
    assert.deepEqual(headings(), ['<b>Los Angeles · All crime groups</b>', '<b>San Diego · All crime groups</b>']);
    assert.deepEqual(drawn.layout.xaxis.range, ['2000-01-01', '2000-12-31']);
    // The y axes fit their lines, and the note says they don't start at 0.
    assert.deepEqual([drawn.layout.yaxis.rangemode, drawn.layout.yaxis2.rangemode], ['normal', 'normal']);
    assert.match(note(), /The y axes do not start at 0/);
    for (const [panel, city] of [['y', 'Los Angeles'], ['y2', 'San Diego']]) {
      const names = lines().filter((trace) => trace.yaxis === panel && trace.line.dash === 'solid').map((trace) => trace.name);
      assert.deepEqual(names, [2023, 2024, 2025].map((year) => `${city} · ${year}`));
    }
    assert.ok(lines().every((trace) => trace.x.every((x) => x.startsWith('2000-'))));
    // June 1 sits at the same place for every year, and its 28-day average is that year's level.
    for (const year of [2023, 2024, 2025]) {
      const trace = lineNamed(`San Diego · ${year}`);
      near(trace.y[trace.x.indexOf('2000-06-01')], allCrimes('SD', year));
    }
  });

  it('keeps February 29 and starts the first year once a full window is available', () => {
    setUp();
    assert.ok(lineNamed('Los Angeles · 2024').x.includes('2000-02-29'));
    assert.ok(!lineNamed('Los Angeles · 2025').x.includes('2000-02-29'));
    assert.equal(lineNamed('Los Angeles · 2023').x[0], '2000-01-28');
    // The average of a later year's first days reaches back into the year before.
    assert.equal(lineNamed('Los Angeles · 2024').x[0], '2000-01-01');
  });

  it('shades each city\'s years from light to dark, with the newest thickest, under a gray key', () => {
    setUp();
    for (const [city, code] of [['Los Angeles', 'LA'], ['San Diego', 'SD']]) {
      const traces = [2023, 2024, 2025].map((year) => lineNamed(`${city} · ${year}`));
      assert.deepEqual(traces.map((trace) => trace.line.color), [0, 0.5, 1].map((at) => yearShade(THEMES.light.cities[code], at, THEMES.light)));
      assert.ok(traces[2].line.width > traces[1].line.width && traces[1].line.width === traces[0].line.width);
      assert.ok(traces.every((trace) => trace.showlegend === false));
    }
    const key = drawn.traces.filter((trace) => !trace.meta);
    assert.deepEqual(key.map((trace) => [trace.name, trace.legendgroup]), [['2023', '2023'], ['2024', '2024'], ['2025', '2025']]);
    // Each year's key entry and lines share a group, so a click hides it everywhere.
    assert.ok(lines().every((trace) => trace.name.endsWith(trace.legendgroup)));
    assert.equal(drawn.layout.showlegend, true);
  });

  it('dots the last days of the data, joined to the line before them', () => {
    setUp();
    const solid = lineNamed('Los Angeles · 2025');
    const dotted = lineNamed('Los Angeles · 2025', 'dot');
    assert.equal(dotted.x.length, RECENT_DAYS + 1);
    assert.equal(dotted.x[0], solid.x.at(-1));
    assert.equal(dotted.x.at(-1), `2000${LAST.slice(4)}`);
    assert.equal(solid.x.at(-1), `2000${addDays(LAST, -RECENT_DAYS).slice(4)}`);
    assert.equal(lineNamed('Los Angeles · 2024', 'dot'), undefined);
    assert.match(note(), /The dotted end is the last 30 days of data, which may still be missing late reports\./);
  });

  it('can show each year as a percentage of its own average day, with a line at 100%', () => {
    setUp();
    clickPill(document, 'trendYearScale', '% of year\'s average');
    // 2024 and 2025 are flat within the year apart from the average reaching into the year before.
    for (const year of [2023, 2024, 2025]) {
      const trace = lineNamed(`San Diego · ${year}`);
      near(trace.y[trace.x.indexOf('2000-06-01')], 100);
    }
    assert.equal(drawn.layout.yaxis.ticksuffix, '%');
    assert.deepEqual(drawn.layout.shapes.map((shape) => [shape.yref, shape.y0]), [['y', 100], ['y2', 100]]);
    assert.match(note(), /Each year is measured against its own average day/);
  });

  it('offers the 7-day average', () => {
    setUp();
    clickPill(document, 'trendYearRolling', '7-day');
    assert.equal(lineNamed('Los Angeles · 2023').x[0], '2000-01-07');
    assert.match(note(), /Each point is the average of that day and the 6 days before it\./);
  });

  it('follows the date filter, drawing only the days and years inside it', () => {
    setUp();
    for (const [id, value] of [['startDate', '2024-03-01'], ['endDate', '2024-04-30']]) {
      const input = byId(id);
      input.value = value;
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
    }
    assert.deepEqual([...new Set(lines().map((trace) => trace.legendgroup))], ['2024']);
    const trace = lineNamed('Los Angeles · 2024');
    assert.deepEqual([trace.x[0], trace.x.at(-1)], ['2000-03-01', '2000-04-30']);
    for (const [id, value] of [['startDate', FIRST], ['endDate', LAST]]) {
      const input = byId(id);
      input.value = value;
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
    }
  });

  it('reads a hovered day as each year\'s value, newest first, for that panel', () => {
    setUp();
    const trace = lineNamed('San Diego · 2024');
    const card = drawn.element.hoverCardDescribe([{ curveNumber: drawn.traces.indexOf(trace), pointIndex: trace.x.indexOf('2000-06-01') }]);
    assert.deepEqual([card.title, card.subtitle], ['Jun 1', 'San Diego']);
    assert.deepEqual(card.sections[0].rows.map((row) => row.label), ['2025', '2024', '2023']);
    assert.equal(card.sections[0].rows[1].value, allCrimes('SD', 2024).toLocaleString('en-US', { minimumFractionDigits: 1 }));
  });

  it('adds several crimes together, or with up to three, gives each a panel per city', () => {
    setUp();
    clickPill(document, 'groupPills', 'Violent');
    // One crime: there is nothing to add or separate.
    assert.equal(byId('trendYearCrimesField').hidden, true);
    clickPill(document, 'categoryPills', 'Burglary');
    assert.equal(byId('trendYearCrimesField').hidden, false);
    assert.deepEqual(pressed('trendYearCrimes'), ['Added together']);
    let trace = lineNamed('Los Angeles · 2024');
    near(trace.y[trace.x.indexOf('2000-06-01')], (orderOf('Violent') + orderOf('Burglary')) * YEAR_LEVEL[2024]);
    assert.match(note(), /^Crimes shown: .*, added together\./);
    assert.deepEqual(headings(), ['<b>Los Angeles · Violent + Burglary</b>', '<b>San Diego · Violent + Burglary</b>']);

    clickPill(document, 'trendYearCrimes', 'Separate panels');
    assert.deepEqual(headings(), ['Los Angeles · Violent', 'Los Angeles · Burglary', 'San Diego · Violent', 'San Diego · Burglary']
      .map((title) => `<b>${title}</b>`));
    trace = lineNamed('Los Angeles · Burglary · 2024');
    near(trace.y[trace.x.indexOf('2000-06-01')], orderOf('Burglary') * YEAR_LEVEL[2024]);
  });

  it('adds more than three crimes together, keeping the choice for when there are fewer', () => {
    setUp();
    clickPill(document, 'groupPills', 'Violent');
    clickPill(document, 'categoryPills', 'Burglary');
    clickPill(document, 'trendYearCrimes', 'Separate panels');
    clickPill(document, 'groupPills', 'All');
    assert.deepEqual(headings(), ['<b>Los Angeles · All crime groups</b>', '<b>San Diego · All crime groups</b>']);
    assert.deepEqual(pressed('trendYearCrimes'), ['Added together']);
    assert.equal([...byId('trendYearCrimes').children][1].disabled, true);
    assert.match(note(), /Pick 3 or fewer crimes to see them in separate panels\./);
    clickPill(document, 'groupPills', 'Violent');
    clickPill(document, 'categoryPills', 'Burglary');
    assert.deepEqual(pressed('trendYearCrimes'), ['Separate panels']);
    clickPill(document, 'trendYearCrimes', 'Added together');
  });

  it('is a section of its own under the chart of offenses over time, which keeps its three plot types', () => {
    setUp();
    const section = document.querySelector('#trendsPanel .trend-seasons');
    assert.equal(section.querySelector('h2').textContent.trim(), 'Explore seasonal trends');
    for (const id of ['seasonChart', 'seasonNote', 'seasonSettings', 'trendYearScale', 'trendYearRolling', 'trendYearCrimes']) {
      assert.ok(section.contains(byId(id)), id);
    }
    assert.deepEqual([...byId('trendPlotType').children].map((pill) => pill.textContent), ['Per city', 'Per crime', 'Combined']);
    // Both charts are drawn at once, each with its own note.
    assert.ok(overTime.traces.length);
    assert.match(byId('trendNote').textContent, /Drag the bar under the chart/);
  });

  it('is redrawn by its own controls alone, and the chart above by its own', () => {
    setUp();
    const above = overTime;
    clickPill(document, 'trendYearRolling', '7-day');
    assert.equal(overTime, above);
    const seasons = drawn;
    clickPill(document, 'trendPlotType', 'Combined');
    assert.equal(drawn, seasons);
    assert.notEqual(overTime, above);
    clickPill(document, 'trendPlotType', 'Per city');
  });

  it('counts its settings apart from the chart above, and Reset puts back only its own', () => {
    setUp();
    assert.deepEqual([changedSeasonSettings(), changedTrendSettings()], [0, 0]);
    clickPill(document, 'trendPlotType', 'Combined');
    clickPill(document, 'trendYearScale', '% of year\'s average');
    clickPill(document, 'trendYearRolling', '7-day');
    assert.deepEqual([changedSeasonSettings(), changedTrendSettings()], [2, 1]);
    [...byId('seasonSettings').querySelectorAll('button')].find((button) => /Reset/.test(button.textContent)).click();
    assert.deepEqual([changedSeasonSettings(), changedTrendSettings()], [0, 1]);
    assert.deepEqual([pressed('trendYearScale'), pressed('trendYearRolling'), pressed('trendPlotType')], [['Offenses'], ['28-day'], ['Combined']]);
    clickPill(document, 'trendPlotType', 'Per city');
  });
});
