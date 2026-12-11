import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import { importFrontend, loadPage } from './helpers/page.js';
import { FRONTEND } from './helpers/paths.js';

const { window, document } = loadPage('index.html');
// Reduced motion: the carousels never move by themselves, so no timer keeps the tests running.
// home-carousel.test.js tests their moving with mock timers.
window.matchMedia = (query) => ({ matches: query.includes('reduced-motion'), addEventListener() {} });
const requested = [];
globalThis.fetch = async (url) => {
  requested.push(url);
  const text = readFileSync(join(FRONTEND, url), 'utf8');
  return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
};
const home = await importFrontend('home/home.js');
const { content } = await importFrontend('shared/content.js');
// The same module home.js imports, so it knows the page's chart boxes.
const { stackedCharts } = await import(pathToFileURL(join(FRONTEND, 'home/year-chart.js')).href);

// Two cities whose dates overlap on January 2 to 4, 2025.
const CITIES = [
  { city: 'LA', name: 'Los Angeles', first_date: '2025-01-01', last_date: '2025-01-04' },
  { city: 'SD', name: 'San Diego', first_date: '2025-01-02', last_date: '2025-01-05' },
];
const RANGE = { start: '2025-01-02', end: '2025-01-04' };
const PICKED = new Set(['Robbery', 'Burglary']);

describe('the home page findings', () => {
  it('keeps the categories every city records fully, without Society, Other or Non-Crime', () => {
    const categories = [
      { category: 'Robbery', group: 'Violent' },
      { category: 'Burglary', group: 'Property' },
      { category: 'Drugs', group: 'Society' },
      { category: 'All Other', group: 'Other' },
      { category: 'Non-Criminal', group: 'Non-Crime' },
    ];
    const { names, groups } = home.comparableCategories(categories);
    assert.deepEqual([...names], ['Robbery', 'Burglary']);
    assert.deepEqual(groups, ['Violent', 'Property']);
  });

  it('uses the dates every city covers', () => {
    assert.deepEqual(home.sharedRange(CITIES), RANGE);
  });

  it('ranks the cities by offenses per 100,000 residents over the shared dates', () => {
    const data = {
      cities: CITIES,
      populations: { LA: { 2025: 1000 }, SD: { 2025: 100 } },
      dailyCounts: [
        { city: 'LA', date: '2025-01-01', category: 'Robbery', count: 100 },
        { city: 'LA', date: '2025-01-02', category: 'Robbery', count: 2 },
        { city: 'LA', date: '2025-01-03', category: 'Burglary', count: 3 },
        { city: 'LA', date: '2025-01-03', category: 'Drugs', count: 50 },
        { city: 'SD', date: '2025-01-04', category: 'Robbery', count: 1 },
        { city: 'SD', date: '2025-01-05', category: 'Robbery', count: 9 },
      ],
    };
    assert.deepEqual(home.cityRates(data, RANGE, PICKED), [
      { city: 'SD', name: 'San Diego', rate: 1000 },
      { city: 'LA', name: 'Los Angeles', rate: 500 },
    ]);
  });

  it('counts days without offenses as 0 for the median and finds each city\'s busiest day', () => {
    const data = {
      cities: CITIES,
      dailyCounts: [
        { city: 'LA', date: '2025-01-02', category: 'Robbery', count: 2 },
        { city: 'LA', date: '2025-01-03', category: 'Burglary', count: 3 },
        { city: 'SD', date: '2025-01-04', category: 'Robbery', count: 1 },
        { city: 'SD', date: '2025-01-05', category: 'Robbery', count: 9 },
      ],
    };
    const days = home.typicalDays(data, RANGE, PICKED);
    assert.deepEqual(days.map((entry) => [entry.city, entry.name, entry.periods.day]), [
      ['LA', 'Los Angeles', { median: 2, peak: 3, peakStart: '2025-01-03', count: 3 }],
      ['SD', 'San Diego', { median: 0, peak: 1, peakStart: '2025-01-04', count: 3 }],
    ]);
    // Three days from a Thursday hold no whole week, month or year, and no full year to chart.
    assert.deepEqual(days.map((entry) => [entry.periods.week, entry.periods.month, entry.periods.year, entry.yearMedians]), [
      [null, null, null, []], [null, null, null, []],
    ]);
  });

  it('takes the median and busiest of whole periods only, not the median day scaled up', () => {
    // From Wednesday Jan 1, 2025: a cut week, then two whole weeks (Monday Jan 6 and Jan 13), then a cut one.
    const counts = [50, 50, 50, 50, 50, 1, 1, 1, 1, 1, 1, 1, 9, 9, 9, 9, 9, 9, 9, 2];
    const days = counts.map((count, index) => [`2025-01-${String(index + 1).padStart(2, '0')}`, count]);
    assert.deepEqual(home.periodSummary(days, 'week'), { median: 35, peak: 63, peakStart: '2025-01-13', count: 2 });
    // The median day is 9, so seven median days would be 63: not the median week of the whole weeks.
    assert.equal(home.periodSummary(days, 'day').median, 9);
    assert.equal(home.periodSummary(days, 'month'), null, 'January is cut short');
    // A tie goes to the earliest period.
    assert.equal(home.periodSummary([['2025-01-01', 4], ['2025-01-02', 4]], 'day').peakStart, '2025-01-01');
  });

  it('turns a total over a span into the average day, week, month or year', () => {
    assert.equal(home.perPeriod(730.5, 730.5, 'day'), 1);
    assert.equal(home.perPeriod(730.5, 730.5, 'week'), 7);
    assert.equal(home.perPeriod(730.5, 730.5, 'month'), 365.25 / 12);
    assert.equal(home.perPeriod(730.5, 730.5, 'year'), 365.25);
    // The ratio between two cities is the same in every period.
    for (const period of home.PERIODS) assert.equal(home.perPeriod(300, 10, period) / home.perPeriod(100, 10, period), 3);
  });

  it('finds the full calendar years in a range, and the whole months the area counts cover', () => {
    assert.deepEqual(home.fullYears({ start: '2020-01-01', end: '2026-11-28' }), [2020, 2021, 2022, 2023, 2024, 2025]);
    assert.deepEqual(home.fullYears({ start: '2020-01-02', end: '2021-12-31' }), [2021]);
    assert.deepEqual(home.fullYears(RANGE), []);
    // January 2 to 4 counts all of January; Jan 2020 to Nov 28, 2026 runs to Nov 30.
    assert.equal(home.monthSpanDays(RANGE), 31);
    assert.equal(home.monthSpanDays({ start: '2020-01-01', end: '2026-11-28' }), 2526);
  });

  it('writes a figure to a sensible precision for its size', () => {
    assert.deepEqual([3.333, 22.31, 156.2, 8148.4].map(home.periodNumber), ['3.33', '22.3', '156', '8,148']);
  });

  it('counts offenses per LAPD area for Los Angeles and per ZIP elsewhere, by crime group', () => {
    const data = {
      cities: CITIES,
      groupOf: { Robbery: 'Violent', Burglary: 'Property', Drugs: 'Society' },
      divisionMonthly: [
        { city: 'LA', month: '2025-01', division: 'Central', category: 'Robbery', count: 5 },
        { city: 'LA', month: '2025-01', division: 'Central', category: 'Drugs', count: 100 },
        { city: 'LA', month: '2025-01', division: 'Hollywood', category: 'Burglary', count: 3 },
        { city: 'LA', month: '2025-02', division: 'Hollywood', category: 'Robbery', count: 50 },
        // San Francisco has a Central district too; it is not LA's Central area.
        { city: 'SF', month: '2025-01', division: 'Central', category: 'Robbery', count: 70 },
      ],
      zipMonthly: [
        { city: 'LA', month: '2025-01', zip: null, category: 'Robbery', count: 500 },
        { city: 'SD', month: '2025-01', zip: '92101', category: 'Robbery', count: 4 },
        { city: 'SD', month: '2025-01', zip: null, category: 'Robbery', count: 10 },
        { city: 'SD', month: '2025-01', zip: '92102', category: 'Burglary', count: 6 },
      ],
    };
    const offenses = home.areaOffenses(data, RANGE, PICKED);
    assert.deepEqual([...offenses.LA], [['Central', { total: 5, groups: { Violent: 5 } }], ['Hollywood', { total: 3, groups: { Property: 3 } }]]);
    assert.deepEqual([...offenses.SD], [['92101', { total: 4, groups: { Violent: 4 } }], ['92102', { total: 6, groups: { Property: 6 } }]]);
    assert.deepEqual(home.busiestAreas(data, offenses), [
      { city: 'LA', name: 'Los Angeles', area: 'Central', label: 'Central area', count: 5, share: 5 / 8, groups: { Violent: 5 } },
      { city: 'SD', name: 'San Diego', area: '92102', label: 'ZIP 92102', count: 6, share: 6 / 10, groups: { Property: 6 } },
    ]);
    const labels = home.busiestAreas(data, offenses, { SD: { 92102: 'Golden Hill / Sherman Heights' } }).map((entry) => entry.label);
    assert.deepEqual(labels, ['Central area', 'ZIP 92102 · Golden Hill / Sherman Heights']);
  });

  it('combines areas: summed counts and size, poverty from areas with counts, income weighted by residents', () => {
    const rows = [
      { area: 'A', population: 1000, below_poverty: 100, median_household_income: 50000, square_miles: 2 },
      { area: 'B', population: 3000, below_poverty: null, median_household_income: 90000, square_miles: 1 },
      { area: 'C', population: 0, below_poverty: 0, median_household_income: null, square_miles: 5 },
    ];
    const offenses = new Map([
      ['A', { total: 10, groups: { Violent: 10 } }],
      ['B', { total: 30, groups: { Violent: 10, Property: 20 } }],
      ['C', { total: 5, groups: { Violent: 5 } }],
    ]);
    assert.deepEqual(home.combineAreas(rows, offenses), {
      population: 4000,
      density: 4000 / 3,   // C has no residents, so its size doesn't count
      povertyRate: 10,     // only A has a poverty count
      income: 80000,       // (50,000 × 1,000 + 90,000 × 3,000) / 4,000
      rate: 1000,          // 40 offenses per 4,000 residents
      groups: { Violent: 20, Property: 20 },
      offenses: 40,
    });
  });

  it('compares offense rates in the highest- and lowest-poverty quarters, leaving out small or unmeasured areas', () => {
    const area = (name, povertyRate, population, total) => ({
      row: { area: name, population, below_poverty: null, median_household_income: null, square_miles: 1, poverty_rate: povertyRate },
      offenses: [name, { total, groups: { Violent: total } }],
    });
    const areas = [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((rate) => area(`P${rate}`, rate, 1000, [1, 1, 2, 2, 3, 3, 4, 6][rate - 1])),
      area('Tiny', 50, 500, 100),
      area('Unmeasured', null, 5000, 100),
    ];
    const offenses = new Map(areas.map((entry) => entry.offenses));
    const rows = areas.map((entry) => entry.row);
    assert.deepEqual(home.povertyQuarters(rows, offenses), { low: 100, high: 500, lowBelow: 2, highAbove: 7, ratio: 5 });
    assert.equal(home.povertyQuarters(rows.slice(0, 3), offenses), null);
  });
});

describe('the home page on the checked-in data', () => {
  before(() => home.ready);
  const text = (id) => document.getElementById(id).textContent;
  const cityNames = (id) => [...document.querySelectorAll(`#${id} .finding-city-name`)].map((name) => name.textContent);

  it('loads without errors and skips the map shapes and the files only the dashboard needs', () => {
    assert.match(text('status'), /^Data exported \d{4}-\d{2}-\d{2} from crime\.db built \d{4}-\d{2}-\d{2}\.$/);
    const skipped = requested.filter((url) => url !== 'data/county_outlines.geojson');
    assert.ok(skipped.every((url) => !/geojson|hourly|socioeconomic/.test(url)), requested.join(', '));
  });

  const TITLES = ['A day', 'A week', 'A month', 'A year', 'Each year'];
  /** The card's slides, in order. */
  const slides = (id) => [...document.querySelectorAll(`#${id} .period-slide`)];
  /** Text from one slide: its city names, values or detail lines. */
  const inSlide = (id, index, selector) => [...slides(id)[index].querySelectorAll(selector)].map((node) => node.textContent);
  const number = (text) => Number(text.replace(/[^\d.]/g, ''));

  it('gives every card a slide for each period and a chart of each full year, opening on the year', () => {
    for (const id of ['compareCities', 'statisticsCities', 'povertyCities', 'mapCities']) {
      assert.deepEqual(slides(id).map((slide) => slide.querySelector('h3').textContent), TITLES, id);
      const dots = [...document.querySelectorAll(`#${id} .period-dot`)];
      assert.equal(dots.length, 5);
      assert.equal(dots.findIndex((dot) => dot.getAttribute('aria-current') === 'true'), 3, `${id} opens on A year`);
      assert.equal(document.getElementById(id).getAttribute('aria-roledescription'), 'carousel');
      // The chart slide draws 2020 to 2025: the full years, without the partial 2026.
      const chart = slides(id)[4].querySelector('svg.year-chart');
      assert.ok(chart, id);
      // Every year is in the text a screen reader hears; the axis writes as many as fit, the last always.
      const spoken = chart.querySelector('title').textContent;
      for (const year of ['2020', '2021', '2022', '2023', '2024', '2025']) assert.match(spoken, new RegExp(`${year} [\\d,.]+`), `${id} ${year}`);
      assert.doesNotMatch(spoken, /2026/);
      const written = [...chart.querySelectorAll('text.year-chart-axis')].map((node) => node.textContent).filter((text) => /^20\d\d$/.test(text));
      assert.equal(written.at(-1), '2025');
    }
  });

  it('lets each card\'s chart of each full year be saved, named by the card\'s question', () => {
    const cards = { compareCities: 'compare', statisticsCities: 'statistics', povertyCities: 'poverty', mapCities: 'map' };
    for (const [id, card] of Object.entries(cards)) {
      const buttons = slides(id).map((slide) => slide.querySelector('.figure-download'));
      assert.deepEqual(buttons.map(Boolean), [false, false, false, false, true], id);
      assert.equal(buttons[4].getAttribute('aria-label'), `Download ${content.home.cards[card].title} as PNG`);
      assert.equal(slides(id)[4].querySelector('.figure-head h3').textContent, 'Each year');
    }
  });

  it('draws a saved Map chart again at the given width, a row per city under its title, inside a margin', () => {
    const hosts = [...slides('mapCities')[4].querySelectorAll('.year-chart-host')];
    const rows = hosts.map((host, index) => ({ host, title: [{ text: `Row ${index}`, color: '#000000' }] }));
    const svg = stackedCharts(rows, 624, 'serif');
    const charts = [...svg.querySelectorAll(':scope > svg.year-chart')];
    assert.equal(charts.length, 3);
    assert.ok(charts.every((chart) => chart.getAttribute('width') === '600' && chart.getAttribute('x') === '12'));
    assert.deepEqual([...svg.querySelectorAll(':scope > text')].map((title) => title.textContent), ['Row 0', 'Row 1', 'Row 2']);
    const bottom = Number(charts[2].getAttribute('y')) + Number(charts[2].getAttribute('height'));
    assert.equal(Number(svg.getAttribute('height')), bottom + 12);
    // A line keeps its own color; the page chart's line width is written onto it.
    const line = charts[0].querySelector('.year-chart-line');
    const live = window.getComputedStyle(hosts[0].querySelector('.year-chart-line'));
    assert.equal(line.style.getPropertyValue('stroke'), '');
    assert.equal(line.style.getPropertyValue('stroke-width'), live.getPropertyValue('stroke-width'));
  });

  it('fills each card with an answer and a line per city, rates highest first', () => {
    for (const id of ['compareAnswer', 'statisticsAnswer', 'mapAnswer', 'povertyAnswer']) assert.ok(text(id).length > 20, id);
    const names = inSlide('compareCities', 3, '.finding-city-name');
    assert.equal(names.length, 3);
    const rates = inSlide('compareCities', 3, '.finding-city-value').map(number);
    assert.deepEqual(rates, [...rates].sort((a, b) => b - a));
    assert.match(text('compareAnswer'), new RegExp(`^${names[0]} has the highest rate`));
    for (const id of ['statisticsCities', 'mapCities', 'povertyCities']) {
      assert.deepEqual(inSlide(id, 3, '.finding-city-name'), ['Los Angeles', 'San Diego', 'San Francisco'], id);
    }
    assert.match(inSlide('mapCities', 3, '.finding-city-value').join(' '), /area.*ZIP \d{5} · \w.*ZIP \d{5} · \w/);
  });

  it('gives the same rates in every period, scaled by its length, so the ratios hold', () => {
    const perDay = inSlide('compareCities', 0, '.finding-city-value').map(number);
    const perYear = inSlide('compareCities', 3, '.finding-city-value').map(number);
    perYear.forEach((rate, index) => assert.ok(Math.abs(rate / 365.25 - perDay[index]) < 0.06, `${rate} a year is ${perDay[index]} a day`));
    assert.deepEqual(inSlide('compareCities', 1, '.finding-city-detail'), Array(3).fill('Offenses per 100,000 residents in an average week'));
    const ratios = (index) => inSlide('povertyCities', index, '.finding-city-value');
    assert.deepEqual(ratios(0), ratios(3), 'the poverty gap is the same a day as a year');
    for (const line of inSlide('povertyCities', 2, '.finding-city-detail').filter((detail) => detail.includes('offenses'))) {
      assert.match(line, /^[\d,.]+ vs [\d,.]+ offenses per 100,000 residents in an average month$/);
    }
  });

  it('gives each city\'s median and busiest whole period, and flags a January 1 busiest day', () => {
    const shapes = { 0: /^Busiest: \w{3} \d{1,2}, \d{4}, with [\d,]+$/, 1: /^Busiest: week of \w{3} \d{1,2}, \d{4}, with [\d,]+$/, 2: /^Busiest: \w{3} \d{4}, with [\d,]+$/, 3: /^Busiest: 20\d\d, with [\d,]+$/ };
    for (const [index, shape] of Object.entries(shapes)) {
      for (const line of inSlide('statisticsCities', index, '.finding-city-detail')) assert.match(line, shape);
      for (const value of inSlide('statisticsCities', index, '.finding-city-value')) assert.match(value, new RegExp(`^[\\d,]+ a ${['day', 'week', 'month', 'year'][index]}$`));
    }
    assert.match(inSlide('statisticsCities', 3, '.period-note').join(), /^Median of the 6 full years, 2020 to 2025\.$/);
    const busiestDays = inSlide('statisticsCities', 0, '.finding-city-detail');
    const note = inSlide('statisticsCities', 0, '.period-note');
    assert.equal(note.length, busiestDays.some((line) => line.startsWith('Busiest: Jan 1,')) ? 1 : 0);
    assert.match(text('statisticsAnswer'), /^Los Angeles has the most offenses in a typical day, week, month and year: [\d,]+ on a median day\.$/);
  });

  it('compares each busiest area with its city: density, poverty, income, offenses per resident and crime mix', () => {
    const items = slides('mapCities')[3].querySelectorAll('.finding-city');
    assert.equal(items.length, 3);
    for (const item of items) {
      assert.match(item.style.getPropertyValue('--city'), /^#[0-9a-f]{6}$/, 'each line keeps its city color');
      const lines = [...item.querySelectorAll('.finding-city-detail')].map((line) => line.textContent);
      assert.equal(lines.length, 6, lines.join(' | '));
      assert.match(lines[0], /^[\d,.]+ offenses in an average year, \d+\.\d% of the city's total$/);
      assert.match(lines[1], /^Population density (\d+% (higher|lower) than|about the same as) the city$/);
      assert.match(lines[2], /^Poverty \d+\.\d% \(city \d+\.\d%\)$/);
      assert.match(lines[3], /^Median household income \$[\d,.]+k \(city \$[\d,.]+k\)$/);
      assert.match(lines[4], /^[\d,.]+ offenses per 100,000 residents a year \(city [\d,.]+\)$/);
      assert.match(lines[5], /^(Violent|Property|Vehicle) crime \d+% of offenses \(city \d+%\)$/);
    }
    // The chart slide draws each busiest area against its whole city.
    for (const chart of slides('mapCities')[4].querySelectorAll('svg.year-chart')) {
      assert.equal(chart.querySelectorAll('polyline').length, 2);
      assert.equal(chart.querySelectorAll('polyline[stroke-dasharray]').length, 1, 'the city line is dashed');
    }
    assert.match(text('mapAnswer'), /denser|more poverty/);
    assert.match(text('censusScope'), /^Census figures are \d{4} estimates by ZIP code/);
    assert.match(text('censusScope'), /don't show that density or poverty causes crime\.$/);
  });

  it('states which crimes and dates the findings cover', () => {
    assert.match(text('findingsScope'), /^Violent, Property and Vehicle crimes from Jan 1, 2020 to \w{3} \d{1,2}, \d{4}, the dates all three cities cover\./);
    assert.match(text('findingsScope'), /A figure for a day, week, month or year is the average over these dates; the charts show each full year, 2020 to 2025\.$/);
  });

  it('links each card to its dashboard tab', () => {
    const links = [...document.querySelectorAll('.finding-link')].map((link) => link.getAttribute('href'));
    const shared = 'crimes=Violent%2CProperty%2CVehicle&from=2020-01-01&to=2026-11-28';
    assert.deepEqual(links, [
      `dashboard.html?${shared}&measure=rate#compare`,
      `dashboard.html?${shared}#statistics`,
      `dashboard.html?${shared}#correlation`,
      `dashboard.html?${shared}#map`,
    ], 'each link carries the crimes and dates the findings were worked out from');
  });

  it('opens in dark mode, names the switch in the toggle\'s tooltip, and recolors the city lines in light mode', () => {
    const lineColor = () => document.querySelector('#compareCities .finding-city').style.getPropertyValue('--city');
    const darkColor = lineColor();
    const toggle = document.getElementById('themeToggle');
    assert.equal(document.documentElement.dataset.theme, 'dark');
    assert.equal(toggle.dataset.tip, 'Switch to light mode');
    toggle.click();
    assert.equal(document.documentElement.dataset.theme, 'light');
    assert.equal(text('themeToggleText'), 'Dark mode');
    assert.equal(toggle.dataset.tip, 'Switch to dark mode');
    assert.notEqual(lineColor(), darkColor);
  });

  it('says what the findings cover before the findings, with the offenses, cities and days counted', async () => {
    const scope = document.querySelector('.home-scope');
    assert.ok(scope.compareDocumentPosition(document.querySelector('.home-findings')) & 4, 'the scope comes first');
    assert.equal(scope.querySelector('h2').textContent, 'What these findings cover');
    const figures = Object.fromEntries([...document.querySelectorAll('#homeScale div')].map((group) => [group.querySelector('dt').textContent, group.querySelector('dd').textContent]));
    assert.deepEqual(Object.keys(figures), ['offenses counted', 'cities', 'days covered']);
    assert.equal(figures.cities, '3');
    // Worked out again here, from the files: the shared dates and the three comparable groups.
    const read = (name) => JSON.parse(readFileSync(join(FRONTEND, 'data', name), 'utf8'));
    const metadata = read('metadata.json');
    const start = metadata.cities.map((city) => city.first_date).sort().at(-1);
    const end = metadata.cities.map((city) => city.last_date).sort()[0];
    const kept = new Set(read('crime_categories.json').filter((entry) => ['Violent', 'Property', 'Vehicle'].includes(entry.group)).map((entry) => entry.category));
    const daily = read('daily_counts.json');
    const rows = Array.isArray(daily) ? daily : daily.rows.map((row) => Object.fromEntries(daily.columns.map((column, index) => [column, row[index]])));
    const total = rows.filter((row) => row.date >= start && row.date <= end && kept.has(row.category)).reduce((sum, row) => sum + row.count, 0);
    assert.equal(figures['offenses counted'], total.toLocaleString('en-US'));
    const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
    assert.equal(figures['days covered'], days.toLocaleString('en-US'));
  });

  it('puts the three short findings in one row of equal cards, and the Map finding below them', () => {
    const cards = [...document.querySelectorAll('.home-findings [data-card]')];
    assert.deepEqual(cards.map((card) => card.dataset.card), ['compare', 'statistics', 'poverty', 'map']);
    const row = [...document.querySelectorAll('#homeLeadTrack > [data-card]')].map((card) => card.dataset.card);
    assert.deepEqual(row, ['compare', 'statistics', 'poverty']);
    assert.ok(document.querySelector('[data-card="map"]').classList.contains('finding-card-wide'));
    assert.equal(document.querySelectorAll('.finding-card-featured').length, 0, 'no card is set apart from the others');
  });

  it('ends with links to the dashboard, the recommendations and the methodology', () => {
    const links = [...document.querySelectorAll('#homeNextLinks a')].map((link) => link.getAttribute('href'));
    assert.deepEqual(links, ['dashboard.html', 'recommendations.html', 'about.html#methodology']);
    for (const item of document.querySelectorAll('#homeNextLinks li')) assert.ok(item.querySelector('span').textContent.trim());
    assert.equal(document.getElementById('homeNext').getAttribute('aria-labelledby'), 'homeNextTitle');
  });
});
