# Frontend: crime dashboard

A static web page that compares crime in Los Angeles, San Diego and San Francisco and maps it next to ZIP socioeconomic data. It is plain HTML, JavaScript and CSS with no build step, no Node and no server code. Any host that serves static files can serve it.

Each page is an HTML file at the top of this folder, so its address stays the same. Its scripts and styles sit in a folder named after it, and what several pages use sits in `shared/`.

| File | What it is |
|---|---|
| `index.html`, `home/home.js`, `home/home.css`, `home/carousel.js`, `home/year-chart.js` | The home page: one headline finding each from Compare, Statistics and Map, linking to that tab, each with its figures by period as slides and a chart of each full year (see [Home page](#home-page)) |
| `dashboard.html` | Dashboard layout: banner, shared filter bar, tab bar and one panel per tab |
| `dashboard/app.js` | Dashboard entry point: loads the data, sets up the banner, wires the filter bar and tabs, and renders the active tab (or the one named in the address, such as `dashboard.html#map`) |
| `dashboard/filters.js` | The shared filter bar and the `filters` state object every tab reads; also its defaults, which filters differ from them, the resets, and `setFilters` for a link |
| `dashboard/toolbar.js` | The filter bar's open, closed and docked states: it stays at the top of the window as one line while the reader scrolls (see [Filter bar](#filter-bar)) |
| `dashboard/link.js` | Reads and writes links into the dashboard that set filters, such as `dashboard.html?cities=LA&measure=rate#trends` (see [Links into the dashboard](#links-into-the-dashboard)) |
| `dashboard/pills.js` | The pill buttons used by the filter bar and each tab's controls, single-choice or multi-select |
| `dashboard/compare.js`, `statistics.js`, `correlation.js`, `map.js`, `trends.js` | One file per tab; the home page also borrows from `statistics.js` and `filters.js` |
| `dashboard/dashboard.css` | The dashboard's own styles: tabs, filter bar, charts, maps and the Statistics tab |
| `recommendations.html`, `recommendations/recommendations.js`, `recommendations/recommendations.css` | The Recommendations page: the team's view, a scorecard of the three raw files, real rows from each, a NIBRS timeline and the recommendations (see [Recommendations page](#recommendations-page)) |
| `about.html`, `about/about.js`, `about/about.css` | The About page: its seven sections, the script that checks and renders the content, and its own styles (see [About page](#about-page)) |
| `about/about-content.js` | Everything the About page says: introduction text, statistics, narratives, methodology steps, datasets, limitations, personnel and course details |
| `shared/tokens.css` | Every color, font, text size, spacing step, corner radius and motion time, for light and dark mode (see [Styling](#styling)) |
| `shared/theme.js` | Applies the reader's saved theme in each page's `<head>`, before the first paint (see [Banner](#banner)) |
| `shared/base.css` | Styles every page shares: the page frame, cards, buttons, the banner, the footer and tables |
| `shared/content.js` | The written text of the banner, footer, home page and Recommendations page (see [Editing the text](#editing-the-text)) |
| `shared/content-format.js` | Turns `content.js` text into the page (links and bold) and checks the file, listing mistakes in the browser console |
| `shared/banner.js` | The banner every page shares: title, intro, a button to every page, the cities' emblems, the county outlines and the theme toggle (see [Banner](#banner)) |
| `shared/banner-motion.js` | The banner's parallax of the emblems and county map, and the highlight of the county under the pointer |
| `shared/footer.js` | The footer every page shares: the not-official note, the data disclaimer, a link to the sources and the copyright line (see [Footer](#footer)) |
| `shared/outlines.js` | Projects GeoJSON areas to SVG paths, turned and fitted to a box, for the banner's county outlines |
| `shared/data.js` | Loads `data/` and builds lookups: city info, category groups, ZIP socioeconomic rows, LAPD area estimates, city populations, cities that record the time of day |
| `shared/display.js` | City and crime-group colors, category shades and Trends line shades for light and dark mode, label ink, number and date formats, shared Plotly drawing |
| `shared/hover-card.js`, `shared/hover-card.css` | The hover cards: one look for every hover popup on the site, and the small tips on icon buttons (see [Hover cards](#hover-cards)) |
| `shared/figure-export.js` | The download button on every chart, map, timeline and table, which saves it as a 300 dpi PNG (see [Saving a figure](#saving-a-figure)) |
| `shared/feedback.js` | The messages a page shows about its own state: loading, nothing to show, missing or partial data, and errors with a way to try again; also the one live region that tells screen readers what just happened |
| `shared/controls.js` | Two small controls for filter areas: a badge that counts settings changed from their defaults, and a reset button |
| `shared/section-nav.js` | The contents list and section picker for a long page: marks the section being read, moves to a section, and keeps the address in step. The About page uses it |
| `data/` | Small pre-aggregated files written by `crime-pipeline export` (committed to git) |
| `images/` | The cities' emblems shown in the banner |
| `Dockerfile`, `Dockerfile.dockerignore` | nginx image that serves this folder (see [Deploying](#deploying)) |

The JavaScript files are native ES modules (`<script type="module">`), so they need no bundler. The page reads only the files in `data/`. It loads [Leaflet](https://leafletjs.com/) 1.9.4 and [Plotly](https://plotly.com/javascript/) 3.1.0 from CDNs, its fonts from Google Fonts, and Esri map tiles, so viewing it needs an internet connection. Without one, the text falls back to system fonts.

The page opens in dark mode, or in the theme the reader last chose. Titles and labels keep their written case; nothing is set in all capitals.

## Styling

Every page loads `shared/tokens.css` first, then `shared/base.css`, then its own stylesheet. `tokens.css` names every color, font and text size once, by what it is for, such as `--text-muted` for notes, `--accent` for filled buttons or `--footer-size` for the footer's text. The other stylesheets use only these names, so every style change happens in `tokens.css`.

Text sizes come in three layers. The shared scale (`--size-caption` up to `--size-h1`) is where every element starts. Below it, each element has its own token, pointing to a scale size or set in pixels: first the ones every page shares (banner, cards, notes, tables, footer), then one block per page, named after the class on that page's `<main>`: `.home-page`, `.dashboard-page`, `.recommendations-page` and `.about-page`.

| To change | Edit in `shared/tokens.css` |
|---|---|
| A color in light mode | Its token in the first `:root` block |
| The same color in dark mode | Its token in the `:root[data-theme="dark"]` block below it |
| A font | Its `--font-*` token |
| Every element that uses one scale size | That `--size-*` token |
| One element on every page, such as the footer | Its token in the `:root` block, such as `--footer-size` |
| One element on one page | Its token in that page's block, such as `--about-section-title-size` in `.about-page` |
| A shared element on one page only | Add its token to that page's block, such as `--footer-size: 12px;` in `.home-page` |
| A size on narrow screens | The media queries at the end of the file |

A page's block overrides the narrow-screen sizes as well, so a page that needs its own phone size gets its own media query. Inside a page block, set element tokens, not the scale: the shared elements have already taken their size from the scale in `:root`. The 16 px on form fields at phone width is fixed in the page stylesheets, because smaller text makes iOS zoom into the field.

Colors are written in OKLCH, `oklch(lightness% chroma hue)`, so a lighter or stronger step of the same hue is a change to one number. They come in families, each with one job:

| Family | Tokens | Used for |
|---|---|---|
| Neutral | `--page-bg`, `--surface-*`, `--text-*`, `--border*`, `--line`, `--control-edge*` | The page, cards, text and rules; `--control-edge` and `--control-edge-on` are see-through edges for secondary, pill and save-figure buttons |
| Accent and states | `--accent-*`, `--focus-ring` | Links, and the pressed, hovered and focused states of controls |
| Status | `--success`, `--warning`, `--danger`, `--error-*`, `--notice-*`, `--info-*` | Feedback: what worked, what to watch, what failed and what is under way |
| Controls | `--control-border` | The edge of a field the reader types in, at 3:1 against its surface |
| City identity | `--city-la`, `--city-sd`, `--city-sf` | Los Angeles blue, San Diego orange and San Francisco teal, on every chart |
| Crime groups | `--group-violent` to `--group-other` | Categorical series that are never a city's color |
| Map | `--map-no-data` | Gray for map areas with no data. The maps shade each city from its `--city-*` color, light (few) to dark (many) |
| Diverging | `--diverging-low`, `--diverging-high`, `--diverging-ink` | Below and above a midpoint on the Day of week grid, in teal and amber so neither side reads as good or bad |
| Chart neutrals | `--chart-*` | Chart text, gridlines and outlines |

Plotly, Leaflet and the saved images need sRGB hex, so the data colors (the last five families) are also kept as hex in `shared/display.js`, in `THEMES` and `NO_DATA_COLOR`. `COLOR_TOKENS` in that file names the token each hex value mirrors. To change a data color, change it in both files; `frontend-tests/palette.test.js` fails when they differ. To get the OKLCH form of a hex color, use `hexToOklch` in `frontend-tests/helpers/oklch.js`. Browsers from before 2023 (Chrome 111, Safari 15.4, Firefox 113) do not read `oklch()`, and the site keeps no second palette for them.

The same file holds the spacing steps (`--space-xs` to `--space-lg`), corner radii (`--radius-sm` to `--radius-pill`), line heights (`--leading-note`, `--leading-body`), motion (`--motion-hover`, `--motion-select`, `--motion-panel`, `--ease-standard`) and `--site-nav-height`, the height of the page links that stay at the top of the window. Everything else that sticks to the top, and every jump to a place on a page, starts below that height. Controls change color over the motion times when hovered or pressed; `shared/base.css` switches every transition off for readers who ask their system for reduced motion.

`frontend-tests/tokens.test.js` fails if a stylesheet other than `tokens.css` holds a raw color, a raw text size or a dark-mode color rule, uses a token that isn't defined, or if `tokens.css` defines a token nothing uses.

The fonts, one per role:

| Variable | Font | Used for |
|---|---|---|
| `--font-title` | Bebas Neue | Member initials on the About page; it has capital letters only |
| `--font-heading` | Barlow Condensed | Page title and the eyebrow above it, section titles, tabs, map panel titles, city card names |
| `--font-label` | JetBrains Mono | Chart titles, filter labels, table headers |
| `--font-body` | Source Sans 3 | Everything else, including chart text (`shared/display.js` reads this variable for Plotly) |
| `--font-data` | JetBrains Mono | Totals and statistics on the city cards, number columns in the records table |

### Chart spacing

Every chart keeps one distance, `LABEL_GAP` in `shared/display.js` (18 px), between its plot and each label that stands outside it: the legend, the axis titles, the panel headings and the color bar. Tick labels sit closer, since they belong to their axis, and an axis title stands `LABEL_GAP` beyond its tick labels. The row names of the two horizontal bar charts, the Crime mix's cities and Offenses by category's categories, keep the same distance from their bars. Chart text is 14 px (`CHART_FONT_SIZE`: tick labels, legends, headings, labels on the marks) and axis titles 16 px, on every chart. Legends go above the plot, with `legendAbove`; headings use `headingAbove`. `drawChart` sets every axis title's distance and, once the chart is drawn, measures each label and moves it to `LABEL_GAP` exactly, since Plotly places titles and legends from estimates. Stacked panels (Trends, the Day of week grid) stand a fixed number of pixels apart, so each heading sits clearly with the panel below it.

## Editing the text

Most of the site's written text lives in two files, so nobody has to dig through the HTML or the scripts to change a sentence:

| To change | Edit |
|---|---|
| The banner (eyebrow, title, intro, button labels, emblem descriptions) and the footer | `shared/content.js` → `site` |
| The home page cards' labels, questions and link text | `shared/content.js` → `home` |
| Everything on the Recommendations page: the opening, scorecard, row notes, timeline dates and events, recommendations and sources | `shared/content.js` → `recommendations` |
| Everything on the About page | `about/about-content.js` (see [Editing the content](#editing-the-content)) |
| The dashboard's notes, axis titles and hover cards, and the home page's answers | The scripts that build them (`app.js`, each tab's `.js`, `home.js`), since they are worked out from the data and the filters |

In `content.js`, write `[label](address)` for a link and `**words**` for bold; the address is an `https://` URL, another page such as `about.html#limitations`, or a spot on the same page such as `#src-1`. Everything else is inserted as text, never as HTML. The comments at the top of each section say what its fields mean.

Every page checks `content.js` when it loads and lists each problem in the browser console (open the developer tools), naming where it is, for example `content.js: recommendations.timeline.events[0].sources cites 12, but the Sources list has 11`. It catches blank text, link addresses that aren't https:// or a page of the site, ratings other than yes, partly and no, note kinds other than problem and strength, scorecard placeholders that don't exist, dates that aren't YYYY-MM-DD, and citations of sources that aren't listed. A broken link shows as plain text, and the rest of the page still renders.

## Running it locally

Browsers block `fetch` from pages opened as files, so serve the folder. The easiest way starts a server and opens the page in your default browser:

```bash
cd frontend
python3 serve.py        # macOS/Linux
python serve.py         # Windows
python3 serve.py 8080   # a different port
```

`serve.py` sends `Cache-Control: no-cache`, so a plain reload after `git pull` never mixes old and new files. Plain `python -m http.server 8000` also works, but after pulling you must hard refresh (Cmd+Shift+R on macOS, Ctrl+F5 on Windows) or the page can fail with "Error loading data: Cannot read properties of null".

## Running the tests

The tests live in `frontend-tests/`, outside this folder so they are never deployed. They load the real pages and modules into [jsdom](https://github.com/jsdom/jsdom) and run on Node's built-in test runner. The page itself needs no Node. Only the tests do.

```bash
cd frontend-tests
npm install
npm test
```

They cover the pill buttons (single-choice and multi-select), the whole filter bar (the crime selection rules and pill states, the selection text, date presets and typed dates, measure, cities and the Los Angeles note), the Trends tab's traces, axes, panel headings, hover cards and control states for each Plot type with 1 item (Burglary) and 5 items (All), the rolling averages drawn over the daily counts (the Counts button's three states, line widths and fading, one hover row per line, shared index base), and the 7-item fallback entered from each Plot type and cleared again, the label ink and category shades in both themes, the Compare tab's notes, Los Angeles marks, Crime mix segments and Day of week grid for a mixed selection, the Map's per-100,000 rate, city colors and per-crime rows (item counts, per-row breaks, shades and visibility, for all three cities and for one), and the Statistics tab (its summary maths, KPI cards, threshold query and records table). A whole-page test loads `dashboard.html` and `app.js` on the checked-in data and picks all of Violent plus Burglary. It checks these against totals worked out from the raw files:
- **Filter bar:** the pressed and half-pressed pills, the selection text and the total.
- **Trends:** a panel per city with two lines each, Violent and Burglary, each summing to that city's total for the crime, in the crime's color, and the note.
- **Compare:** the category rows and values, each city's Violent and Burglary mix shares, its seven weekday averages, the LA hour line, and every note.
- **Map:** each ZIP and LAPD area hover card count, every legend range against quantile thresholds pooled from those counts, and each area's shade against its legend class.
- **Statistics:** each city card's total and the records count. It doesn't check the box plot or the concentration curve.

Plotly and Leaflet are stubbed, so the tests don't draw charts or the map; check how they look in a browser. They were written and run on Node 26.

`palette.test.js` checks the colors themselves: every token is `oklch()` and inside the sRGB gamut, each chart and map color in `display.js` equals its token in both themes, text and focus rings reach 4.5:1 or 3:1 on the surfaces they sit on, each city color reaches 3:1 on the chart surface, the sequential ramp keeps one hue and darkens at every step, and the three city colors stay apart under simulated red-green color-vision deficiency. Tritanopia, which is rare, brings the blue and the teal close in dark mode; the test holds that where it is, and the charts name each city in a legend, label or hover card.

`tokens.test.js` checks the stylesheets against `shared/tokens.css`: every page loads it first, no other stylesheet holds a raw color, a raw text size or a dark-mode color rule, each page has a token block named after its `<main>` class that sets only its own or shared tokens, dark mode redefines only tokens that light mode has, and every token used is defined and every token defined is used.

`home.test.js` covers the home page: which crimes and dates the findings use, the findings and the area and poverty-quarter calculations on small made-up data, and the page on the checked-in data (its cards, links, scope note, theme toggle and the download button on each card's Each year slide, and its charts drawn again for a saved image). `banner.test.js` covers the shared banner on all three pages: the buttons each page shows, the same title and emblems everywhere, the county outlines, the theme toggle, and the saved theme (stored on a switch, applied by `theme.js`, nothing else stored). `outlines.test.js` covers turning and fitting an outline, and outlines with nothing to draw. `footer.test.js` checks that every page ends with the same footer. `content.test.js` checks that `content.js` has no problems as checked in, how links and bold render, and that each kind of editing mistake is reported with where it is. `recommendations.test.js` covers the Recommendations page: the signed opening, the scorecard against `data/source_samples.json`, the raw rows shown exactly as exported with their numbered notes, the timeline lanes and that every citation points to a listed source. `figure-export.test.js` checks the 300 dpi tag a saved PNG carries, its file name, and that every chart, the records table, the timeline and the Recommendations tables have a download button; `page.test.js` and `recommendations.test.js` check the buttons' labels, including one per Correlation chart and map panel. `tab-links.test.js` checks the tab order (Compare, Statistics, Correlation, Map, Trends), that the dashboard opens on Compare, and that `dashboard.html#map` and `dashboard.html#correlation` open on those tabs.

`correlation.test.js` covers the Correlation tab's maths and points on small made-up data: the ZIP and LAPD-area points for the picked categories and whole months, the population floor and missing values, Spearman's ρ (ties, 2 and 3 points, flat series) and the trend line. `correlation-tab.test.js` loads `dashboard.html` and `app.js` on the checked-in data and drives the tab with real pill clicks: one chart per toggled city with a real ρ, SD and SF offenses that are not zero, and a redraw (or none, for Measure) when the crimes, dates, factor, scale, cities or theme change. It also drives the Reset zoom button through a Plotly stub that keeps the layout and changes its ranges in place, as Plotly does: shown after a zoom of either axis or either end of the y range, hidden after a reset, a double-click or a redraw, kept when only the x axis is reset (on the linear scale), a double-click that goes back to the right range after a redraw or a scale change, back after a chart is emptied and drawn again, and Plotly's own zoom tip off on these charts and still on for the others. The tab's trend line, log axis, colors and layout still need a browser check.

`components.test.js` covers the shared pieces on their own: the state messages and their roles, the live region, the modified badge and reset button, the figure heading row, what a save says while it runs and after it works or fails, and the section navigation on a page that is not the About page. `dashboard-states.test.js` runs the dashboard through loading, a data file that fails to load, a retry that works, and a tab that fails to draw while the filters and the other tabs keep working.

`filter-toolbar.test.js` covers the filter bar as a toolbar: its states as the page scrolls and as the reader opens and closes it, the folded categories, the count of changed filters, each reset and what it leaves alone, the short LA note, and that nothing about the analysis is stored. `link.test.js` covers reading and writing links into the dashboard, including every kind of wrong value. `dashboard-link.test.js` opens the dashboard from such a link and checks the filters, the tab and the message. The docked bar's layout and the sticky layers still need a browser check.

`about.test.js` covers the About page: its sections and navigation, the content validator, the introduction and statistics (including that the offense counts match `data/compatibility_report.md`), the methodology diagram, the dataset cards, the personnel grid (names and initials read from `about-content.js`), where the ` -AI` markers may appear, and the stylesheet's narrow-screen and dark-mode rules. Scroll tracking and layout still need a browser check.

## What the page shows

### Filter bar

The bar at the top applies to every tab. A change redraws the tab you're on, and other tabs redraw when you open them.

- **Cities:** toggle Los Angeles, San Diego and San Francisco. All three start on, and at least one stays on. Each city keeps one color on every chart: LA blue, SD orange, SF aqua.
- **Measure:** offense count, or offenses per 100,000 residents. Rates divide each day's offenses by the city's Census population for that year (`data/city_population.json`). There is no 2026 estimate yet, so 2026 uses 2025.
- **Dates:** a preset pill (all data, last 12 months, last 90 days, each calendar year) or explicit **From** and **To** dates. Editing a date clears the preset pill, unless the dates match one.
- **Crime group and Category:** pick any mix of crimes, such as all of Violent plus Burglary. Every tab adds the picked categories together. The crime groups are always shown. The 16 category pills are folded away under the **Category** button, which says how many are picked ("All 16 selected", "7 of 16 selected"); it unfolds them in display order, with a gap between crime groups. Folding and unfolding changes nothing that is picked.
  - Everything starts picked, with the All pill pressed. From there, clicking a group or category pill narrows to only that group or category.
  - After that, a category pill turns that category on or off. A group pill turns all of its categories on, or all off when they are already on. All picks everything again.
  - A group pill is pressed when all of its categories are picked, and half-pressed (a blue outline with a tinted fill and blue text, unlike a pressed pill's solid fill and white text) when only some are. All is pressed only when every category is picked.
  - At least one category stays picked, like the city toggles.
- A yellow note appears when LA is selected with any Society or Other category picked, and names the affected groups. LA's records before its 2024 NIBRS switch leave out most offenses without a victim, so those numbers undercount.

The first line of the filter card shows the selection and its total offenses, and each Trends and Compare chart note opens by naming the selection the same way ("Crimes shown: …"). When no selected city records the time of day, the empty Hour of day chart's note opens "Crimes selected: …" instead. Whole groups are named first, then categories picked from other groups ("Violent + Burglary"). Past three items the categories collapse to a count ("Violent + 4 categories"), and everything picked reads "All crime groups".

**Changed filters and resets.** The bar's first line shows the selection and the offense total. Beside it, a blue count says how many of the four settings differ from their defaults. A setting counts once, however many clicks changed it:

| Setting | Counts as changed when |
|---|---|
| Cities | Any city is switched off |
| Measure | It is per 100,000 residents |
| Dates | The range is anything but all the data, from a preset or the two date fields |
| Crimes | Anything short of every crime is picked, by group or by category |

A small **Reset** button appears beside each changed setting and puts only that setting back. **Reset filters** puts all four back. Neither changes anything outside the filter bar: the open tab, each tab's own controls, a chart's zoom, and whether the bar is open all stay as they are.

**Staying in reach.** At the top of the page the bar is open in its place. Once the reader scrolls past it, it docks under the page links as one line: the selection and total, the count of changed filters, the LA note in short form ("LA's Society and Other numbers undercount.") and a **Show filters** button. The tabs stay just below it. Scrolling back up returns the bar to its place, open. `dashboard/toolbar.js` holds this logic:

- **Automatic mode** is how every visit starts: open in its place, closed while docked.
- **Show filters / Hide filters** opens or closes the bar wherever the page is and switches to **manual mode**, where scrolling no longer opens or closes it. Opened while docked, the bar lies over the page and scrolls inside itself if it is taller than the window; Escape closes it.
- **Follow scrolling**, shown only in manual mode, returns to automatic mode.
- The bar does not dock while the keyboard is on one of its controls, so the control in use is not taken away.
- The bar keeps the height of its place while docked, so the page does not jump.

None of this is stored. A reload, or a new visit, starts with the default filters, the Compare tab and the bar open in automatic mode. Only the theme is remembered (see [Banner](#banner)).

#### Links into the dashboard

A link can open the dashboard on a tab, with filters set:

```
dashboard.html?cities=LA,SD&crimes=Violent,Burglary&from=2025-01-01&to=2025-12-31&measure=rate#trends
```

| Part | Values |
|---|---|
| `cities` | City codes (`LA`, `SD`, `SF`), separated by commas |
| `crimes` | Crime groups or categories by name, separated by commas, or `all` |
| `from`, `to` | Dates as `YYYY-MM-DD`; either may be left out |
| `measure` | `count` or `rate` |
| `#tab` | `compare`, `statistics`, `correlation`, `map` or `trends` |

`dashboard/link.js` checks every value against the data. What a link leaves out stays at its default, never at what an earlier visit had. A value the data does not have is ignored, and dates that reach past the data are cut to it. A message above the tabs says which filters the link set and what it could not use. The page does not rewrite its address, so a link opens the same view each time. `dashboardLink` in the same file writes such a link.

### Compare tab

Four panels that show how the selected cities differ. Hover any bar, slice or point for its value.

Offenses by category and Crime mix each have their own controls under their heading. Day of week and Hour of day keep their own forms. The settings last until the page reloads; links do not carry them.

- **Show** (Bars, Pies): one at a time. **Pies** are one pie per city, titled by the city, side by side, wrapping onto another row where a pie would be narrower than 170 px. For Offenses by category a city's pie is its offenses split by category; for Crime mix, its selected offenses split by picked crime, the same segments as its bar. A pie shows the city's mix, not how many offenses it has. Slices keep the display order and the colors of the bars, start at 12 o'clock and run clockwise; LA's undercounted slices are dimmed. Labels show shares of 5% or more, each in white or near-black, whichever stands out more on its slice. The key sits above the pies with room for all its lines, and cannot hide a slice, since that would change every share.
- **Bars** (Horizontal, Vertical) and **Sort** (Display order, Least first, Greatest first), shown while the figure shows bars. In display order the figures are as described below, standing either way. Sorted, each city gets its own panel under its name, top to bottom, because each city ranks the crimes differently: every panel names its own bars, and all panels share one value scale. Sorted bars take the crime's color (a category's shade, or the segment's color), so a crime keeps its color from panel to panel; LA's undercounted crimes stay dimmed. Sorted Crime mix panels show each segment's share as its own bar rather than a stacked bar. Ties keep the display order.

- **Offenses by category:** one bar per city for each picked category, in the shared display order (Violent, Property, Vehicle, Society, Other). It follows every filter: cities, crimes, dates and measure. In count mode a bar is the total for the date range; in rate mode it is offenses per 100,000 residents over the range. Read it for the size of each kind of crime, city against city.
- **Crime mix:** one 100% bar per city, split into the picked crimes: a whole group is one segment, in its group color, and a category picked on its own is another, in a shade of its group's color. A single whole group splits into its categories instead. A single category fills the bar, and the note asks for more crimes. Read it for what share of each city's selected crime falls in each segment. Shares are the same for counts and rates. Labels are bold white on every segment. LA's undercounted segments are drawn dimmed (the segment's color faded halfway into the background). The note names only the undercounted groups LA has a segment for. Segments under 5% carry no label; hover shows them. The legend is a key only; use the crime pills to change the segments. When no selected city has any of the picked crimes in the range, the chart says there are no bars instead.
- **Day of week:** a **Show** switch picks Bars or Grid.
  - **Bars** (the start): one bar per city for each weekday. Each bar is the average for that weekday over the date range, so a range with more Mondays than Sundays still compares fairly. It follows every filter.
  - **Grid:** one grid per city, with the picked crimes as rows and Monday to Sunday as columns. Each cell is that crime's average on the weekday as a percentage of its average day, on a two-sided color scale centered on 100 (teal below, amber above), with the cell values in one ink that reaches at least 4.5:1 on every color along the scale in both themes, so 120 is a fifth busier than usual. The scale reaches at least 20 points either side of 100, so small differences stay pale and an all-typical grid stays neutral. It widens to the largest difference from 100 but never goes below 0, and 100 keeps the neutral color however lopsided the range. Hover gives the average per day, in offenses or in offenses per 100,000 residents to match the Measure, and the index. An average above zero that is too small to show reads "<0.01" (or "<0.1" for counts), so it isn't mistaken for none. An empty cell says why: the weekday never falls in the date range, it does but outside the city's data, or the crime has no offenses in the range, so its average day is 0 and there is no index. The grid needs six or fewer items; past that Bars is pressed, Grid is disabled and bars are shown. A Grid choice returns once the selection fits again.
- **Hour of day:** one line per city across the 24 hours, as an average per day. Only LA and SF are shown: San Diego's data has no time of day, and the panel says so when SD is selected. The hourly file isn't split by date or category, so this panel covers every date from the shared start date, and every crime group with a picked category counts in full. When only some of a group's categories are picked, the note names that group, because its other categories add to the line too. It follows the cities, the crime groups and the measure. Rates divide by one population per city: the estimate for the year of the city's last exported date, or the newest estimate when the series doesn't reach that year yet (so data into 2026 uses 2025). LA's peaks at midnight and noon likely include reports with an unknown time.

LA's Society and Other numbers are flagged wherever they appear. Its dimmed category bars and mix segments, and its dimmed day-of-week bars and hour line whenever any Society or Other category is picked, mark numbers that undercount, because LA's records before its 2024 NIBRS switch leave out most offenses without a victim.

### Statistics tab

Summary statistics for the selected cities' daily offense totals. It follows every filter. In rate mode each day is offenses per 100,000 residents.

- **City cards:** one per city with the total, daily mean and median, standard deviation and coefficient of variation, the quartiles, the peak day and the Gini coefficient. Every day inside the city's data counts, including days with no offenses, which the export leaves out. Days after a city's last date are not counted, and a city with no data in the range says so.
- **Daily offense distribution:** a box plot per city of those daily totals. Points beyond the whiskers are outliers. **How to read the box plot**, under the chart, explains the median line, the box as the middle half of the days, the whiskers and outlier dots, and how to compare cities (rate mode for cities of different sizes).
- **Cumulative concentration (Lorenz curve):** days ranked from quietest to busiest against their running share of offenses. The further a curve bows below the dashed line, the more a few days hold the offenses. The legend gives each city's Gini coefficient (0 is every day equal). **How to read the Lorenz curve and Gini**, under the chart, says what it measures (how evenly a city's offenses spread across its days, not inequality between people or places), how to read a point on the curve, what a Gini value means (0.10: two days picked at random differ by about 20% of an average day), and what raises it.
- **Their size and look.** The two charts share a height, set from the width so the Lorenz plot is square: both axes run 0 to 100%, so the dashed line of equal days runs at 45 degrees and the gap to each curve reads true. Side by side they share their margins, so the plots line up; stacked on a narrow screen, the box plot drops the room kept for the Lorenz key and axis title. The height stays between `--dashboard-stats-chart-min-height` and `--dashboard-stats-chart-max-height`; within those, the Lorenz plot stays square and narrows instead. A resize that changes the width draws them again. The box points, box lines and curve widths are `--dashboard-stats-*` tokens in `tokens.css`, and the dashed line takes `--chart-reference`, all read by `statistics.js` when it draws.
- **Threshold query:** the card's title is a question, "How many days since 2020 did each city record at least 400 offenses?", whose number a slider sets: 100 to 1,000 offenses a day in steps of 10, starting at 400, or 1 to 70 per 100,000 residents in rate mode, starting at 20. A change of measure starts the slider over. The span of days follows the date filter ("since Mar 5, 2021", or "between … and …" when the range stops before the data does). Each city gets a row: how many days met or exceeded the number ("192 of 2,524 days"), a bar and percentage of that share, and the share of the city's offenses those days hold, counted in offenses in rate mode too. The box plot marks the number with a dashed line, left off when it is above every day. **Show only these days in the records** narrows the records table, and its CSV, to those city-days and follows the slider. Moving the slider off its start counts as a Statistics setting; Reset puts it back. The question's size and the slider's bar and tall knob are `--dashboard-threshold-*` tokens in `tokens.css`; the bar fills in `--accent` up to the knob. While the knob is dragged, a bubble above it shows the number.
- **Filtered offense records:** one row per date, city and category. Sort by clicking a column heading, search by date, city, group or category, and page through 25 rows at a time. **Download CSV** saves every row that matches the filters and the search, in the current sort order.

### Correlation tab

One scatterplot per selected city: offenses per 100,000 residents on the y-axis and one socioeconomic factor on the x-axis. A pill switches the factor between poverty rate, median household income and median home price (the Census median home value). Each chart has a dashed least-squares trend line, and its heading shows the Spearman rank correlation (ρ) and the number of points. A Linear/Log pill sets the vertical scale. Linear is the default, and its axis runs from a little below zero to a little above the highest point, so markers near either edge aren't cut off. Log spreads out the low rates when a few downtown ZIPs have rates many times the rest. Places with no offenses can't be drawn on a log axis, but they still count in ρ (which is the same on either scale), and on the log scale the trend line is fitted to the log of the rate so it stays straight. The tab follows the filter bar's cities, crimes and dates. The y-axis is always a rate, so while this tab is open the Measure filter shows "Per 100,000 residents", cannot be changed, and a line under the filters says why. The reader's own Measure choice is kept and comes back on every other tab; the lock is not counted as a changed filter (`lockMeasure` in `dashboard/filters.js`).

SD and SF plot one point per ZIP code inside the city's map area. LA plots one point per LAPD area, using the census estimates in `lapd_area_socioeconomic.json`. Places with under 1,000 residents, or without a value for the chosen factor, are left off, and each chart's note says how many. Each chart has its own vertical scale. As on the map, offenses are counted in whole months. The picked categories decide the count for all three cities, so picking a single category plots only that category for SD and SF as well as LA. ρ compares ranks across places, so it shows whether a factor and the rate rise or fall together, not that one causes the other.

Drag a box on a chart to zoom in. While a chart is zoomed, a Reset zoom button shows beside its heading and puts back that chart only; a double-click on the plot still does too. After every change the button reads the chart's layout and compares it with how the chart was drawn, so double-clicking only the x-axis labels, which resets x while y stays zoomed, keeps the button. Any redraw (the cities, crimes or dates, the factor, the scale or the theme, but not the Measure filter, which this tab ignores) drops the zoom and hides the button. Each redraw purges the chart first, because Plotly keeps a chart's double-click target from its first draw, even through `Plotly.react`, and a double-click after a redraw would otherwise go back to the old range (or put a linear range on a log axis). Plotly's own "Double-click to zoom back out" tip is off on these charts (`showTips: false`, passed through the optional `config` argument of `drawChart`) because the button replaces it; the other tabs keep it. The button keeps its room while hidden so the chart never moves, which means the three headings can take two lines at laptop widths; a wrapped heading breaks between ρ and the point count.

Click a point to mark that place. A ring is drawn around it, a line above the charts names it, and the same place is outlined on the Map tab; see [Marking a place](#marking-a-place).

### Map tab

One panel per toggled city, side by side in the order Los Angeles, San Diego, San Francisco (stacked at 900px wide or less). There is no City or Map shows control on this tab: the filter bar's **Cities** toggles pick the panels and its **Measure** shades every panel, the same setting Trends and Compare use. Each city is shaded in its own color, the one it has on every chart (also the dot beside its name), light for few and dark for many. In this combined row, one scale (quantile classes pooled across every visible panel) and one legend, with a swatch per city before each range, sit above the panels, so the same depth of shade means the same count or rate in every panel of the row. With "Offense count" selected and two or more panels showing, a note points out that counts aren't comparable across panels (an LAPD area is a much bigger unit than a ZIP). The map uses the shared date filter, rounded out to whole months, because the map files are monthly.

- **San Diego and San Francisco:** a ZIP map, shaded by category like every other tab. Hover a ZIP to see its offenses and its population, median household income, median home value and poverty rate.
- **Los Angeles:** LAPD publishes locations by area only, so the map shades LAPD's 21 areas, by category. Hover an area to see its bureau, offenses, rate and census values. The census values are labelled "Estimated from ZIPs". The export estimates them by overlaying the ZIP polygons on each area: a ZIP counts in proportion to the share of its area inside the LAPD area, as if its residents were spread evenly. Downtown's Central area has few residents, so its rate is far above the others.
- **San Francisco districts:** dashed outlines show the current SFPD districts.
- Each panel keeps its own zoom and pan. A filter change only re-shades a panel; it refits to the city's box only the first time a panel appears or when the number of visible panels changes.
- **Per-city scale:** a toggle that starts off. When on, each city's panel is shaded on quantile classes of its own areas' values, with its own legend between the panel's note and its map, and the shared legend above is cleared; per-crime rows drop their row legend the same way. A shade then shows where an area ranks within its own city, so it is for reading each city on its own, not for comparing cities, and the note says so whenever two or more cities show (in place of the count-mode caveat). A saved map carries its own city's legend. The maps stay aligned: each panel spans five shared grid rows (title, note, legend, map, area reader), and an empty legend leaves its row empty.
- **Per-crime rows:** with two or three crimes picked, each gets a row of its own below the combined row, with no control to turn them on: a whole group is one row and a category picked on its own is another. With one crime a row would only repeat the combined one, and above three there is no room, so All (five groups) shows none. Each row is titled for its crime and shows the toggled cities in the same order and colors as the combined row, with its own legend and quantile classes pooled across that row's panels, so a shade means the same value across a row but not across rows or with the combined row. In count mode the combined row's caveat still applies: an LAPD area is a much larger unit than a ZIP. Tooltips in a row show that crime's count, or its rate in rate mode. A row hidden by a selection change is kept, not destroyed, so its panels keep their zoom; panels refit as in the combined row.

### Trends tab

Offenses over time, with a line for each selected city and each picked crime. The picked crimes are counted as items: a whole crime group is one item, and a category picked from a partly picked group is another, so All is five items.

- **Plot type:** how the lines are arranged. Every panel has its own y-axis scale, so a rare crime isn't flattened beside a common one.
  - **Per city** (the start): one panel per city, one line per item, in its group's hue. A group item is drawn in its group color and a category item in a shade of it. Where a group color is too pale to see as a line, such as Violent and Property in the light theme, its lines are darkened just enough to reach 3:1 against the plot, and every shade keeps at least that.
  - **Per crime:** one panel per item, one line per city in the city colors.
  - **Combined:** one plot. The color is the city and the dash pattern is the item, in item order (solid, dotted, dashed, long dash, dash-dot, long dash-dot).
- With more than six items the chart shows one summed line per city, thicker and in the city color, and the Plot type pills are disabled, still showing the chosen type; the note asks for six or fewer crimes. A whole group counts as one. The chosen type returns once the selection fits again.
- Hover lists every line under the cursor with its city and crime, or "Total" for a summed line, so it works as the legend. The card is headed by the period; with several crimes per city, its rows sit under a heading per city. With a rolling average on, each line keeps one row, with its averages beside the count: "Violent 14 (7-day 11.3 · 28-day 10.9)". City labels at the line ends appear only when the city alone identifies a line: one item, or the summed lines. With an average on, each label sits at the end of the line's longest average, or of its counts when they are emphasized. A single city or crime panel keeps its heading.
- **Period:** day, week (Monday to Sunday) or month. Weeks and months that aren't fully inside the date range or a city's data are left out, so a partial last month doesn't look like a drop. Monthly points always have markers; a daily or weekly line with a single point, such as a one-week range, gets a marker so it stays visible. A summed line's marker is larger. When the chart has only one period, the date axis spans a few days around it and its one tick names the period, such as "Week of Jan 6, 2025".
- **Rolling average:** None, 7-day, 28-day or Both, for the Day period. Each average point is the mean of that day and the days before it, drawn over the daily counts in the same color and dash. The average looks back before the start date when the data allows. A window with no offenses is exactly 0, so indexing reports it rather than scaling by a rounding remainder. With Both on, the 28-day line is the wider of the two: color and dash already name the city and crime, so the averages are told apart by width.
- **Counts:** a button that appears only while an average is on, and cycles through three states. Its label names the current state, and it reads as pressed away from the default. It keeps its state while hidden, for example on the Week period.
  - **Counts: Dimmed** (the start): the daily counts are faint (35% opacity) and half the line's width, beneath full-strength averages.
  - **Counts: Hidden:** only the averages are drawn.
  - **Counts: Emphasized:** the counts are full strength, and the averages faint and thin.
  - Faint lines are drawn beneath every full-strength line. A crime line is 2 px wide and a summed line 3.5 px; their parts scale from that width: counts ½ when dimmed, the 7-day average ×1 and the 28-day ×1.5 (½ and ¾ when faint).
- **Index to 100 at the start:** scales each line so its first period shown is 100. Use it to compare change rather than size. With an average on, a crime's counts and averages share one base, the first value of its longest average shown, so they stay on one scale. A line whose base is 0 can't be indexed, and the note names it. When nothing is left to draw, the chart says why: every line starts at zero, or some cities have no days in the range and the other lines start at zero.
- Period, Rolling average and Index apply to every line. Drag the handles of the bar under the chart to zoom into a stretch of time.

#### Explore seasonal trends

A section of its own under the chart of offenses over time: a line per year on a January to December axis, to compare seasons across years (`dashboard/trends-years.js`). It follows the same city, crime, date and measure filters, and has its own controls, settings reset and download button.

- One panel per city. The year lines are shades of the city color, older years fading toward the background and the newest thickest, with one gray key above whose entries hide a year in every panel.
- **Crimes** (with 2 or more items): Added together, the start, or Separate panels, a panel per city and crime, offered for up to 3 items.
- **Y axis:** Offenses, or % of year's average: each year against its own average day among the days shown, with a dashed line at 100%. The y axes fit their lines instead of starting at 0.
- **Rolling average:** 28-day (the start) or 7-day. Daily counts are not drawn.
- The last 30 days of a city's data are dotted, since late reports may be missing from them, and are left out of that year's average.
- Hovering a day lists every year's value on it for that panel.

### Each tab's own settings

Trends, Correlation and Statistics have settings of their own besides the filters. Beside them a blue count shows how many differ from their defaults, with a button that puts that tab's settings back and touches nothing else: "Reset Trends settings" (Plot type, Period, Rolling average, Counts, Index), "Reset Correlation settings" (factor, scale) and "Reset Statistics settings" (threshold, table search, table sort). Resetting the filters never changes these, and resetting these never changes the filters. Compare and Map each have one switch and no reset. `settingsSummary` in `shared/controls.js` builds the count and button.

Statistics, Correlation and Trends each carry a closed "How to read…" block that explains the measures on that tab in plain words and links to the methodology on the About page. They are `<details class="explain">` in `dashboard.html`.

Compare ends with a line that opens Trends, for the same selection through time.

### Marking a place

Click a point on a Correlation chart or an area on a map to mark that place: a ZIP code in San Diego or San Francisco, an LAPD area in Los Angeles. Both tabs then show it. Correlation rings its point, the Map draws it with a heavy outline, and each tab has a line naming it with a button that opens the other tab (Show on map also brings the area into view) and a Clear selection button. Clicking the marked place again clears it.

Marking is emphasis only. No filter changes and no number, shade, trend line or ρ is worked out again; the tests check this. One place is marked at a time, and a ZIP is never matched to an LAPD area. The line says so when the place's city is switched off or the place is not plotted on Correlation (under 1,000 residents or no value for the factor). The mark lasts until it is cleared or the page is reloaded and is never stored. `dashboard/selection.js` holds it.

### Keyboard, touch and screen readers

- **Tabs:** Left and Right move between the five tabs and wrap at the ends; Home and End go to the first and last. Only the open tab is in the Tab order, so Tab goes from the tabs into the open panel.
- **Records table:** each column heading holds a button, so Tab reaches it and Enter or Space sorts. The heading's `aria-sort` says which column is sorted and which way.
- **Maps:** under each map is a picker listing that panel's areas by name ("Read a ZIP code's values", or "Read an area's values" for Los Angeles). Picking one shows the same values a hover shows, as text, and marks the area exactly as a click does; the blank choice clears it. This is the way to read a map without a pointer, and with a screen reader, which announces the values.
- **Boxes that scroll sideways** (the records table here, and the scorecard, raw rows, timeline and events table on the Recommendations page) can be focused and scrolled with the arrow keys, and each has a name.
- **Focus** shows as the same ring on every button, pill, field and picker. A date field is focused part by part, so its ring follows focus anywhere inside it.
- **Motion:** with the system's reduce-motion setting on, no transition or animation runs and no scroll is smoothed (`shared/base.css`).
- **Short windows**, such as a phone on its side (560px tall or less): the docked filter line stays, and the page links and the tabs scroll away, so the sticky layers leave most of the window to the charts.
- **Color vision:** the three city colors stay apart for red-green deficiencies (`palette.test.js`). For tritanopia, the Los Angeles blue and the San Francisco teal are close; every chart also names its cities in a legend, label or hover card, so color is never the only cue.

The team checked these with a headless browser and automated scans (axe-core, WCAG 2.2 A and AA rules), not with a person using a screen reader. Treat the page as checked against those rules, not as certified.

### Things to know on every tab

- Counts cover comparable offenses only: crimes (not non-crime reports), no likely duplicates, from the shared start date (`2020-01-01`). See the [data contract](../backend/DATA_CONTRACT.md#default-filters-for-honest-comparisons).
- Map rates use each ZIP's most recent `Total_Population` in the socioeconomic data, or each LAPD area's estimated population (`data/lapd_area_socioeconomic.json`). ZIPs with no residents (for example, campuses and PO-box ZIPs) are shown in gray.
- The map only draws ZIPs whose polygon overlaps the city's box. The export tags each polygon with that city (`CITY_BOUNDS` in `backend/pipeline/crime_pipeline/export.py`). Some San Diego reports carry addresses far outside the city, and drawing them would skew the colors. Those offenses still count in the header total and the trend.
- Each city's data ends on a different day, and the last few days fill in late. The Trends and category notes name the end date for any city that stops before the selected range does.
- LA's records before its 2024 NIBRS switch leave out most offenses without a victim. Read the data contract's known limitations before comparing cities.
- While the data loads, a message above the tabs says so and each chart's place is held. If a data file fails to load, the message names the file and offers a Try again button. If one tab fails to draw, that tab says so and offers the same button; the filters keep their selection and the other tabs still work. On Compare and Statistics, one figure that fails to draw gets a message of its own and the tab's other figures still draw (`drawParts`). If the charting or map library itself did not load, the tab says that and offers to reload the page. The messages come from `shared/feedback.js`.

### Hover cards

Every hover popup on the site is a hover card (`shared/hover-card.js`, styled in `shared/hover-card.css`): a rounded card with a header strip in the color of what is under the pointer (the city, crime group or segment, or who a timeline event concerns), white text on it, then the headline number with its unit and the rows behind it. Trends heads its card with the period instead, in the accent color, and gives each line a dot in its color.

- **Charts** pass `drawChart` (`shared/display.js`) a `describe(points)` function that turns Plotly's hover points into a card model; `cardsFor(cards)` makes one from cards worked out ahead. Plotly's own hover box is turned off for those traces.
- **Maps** show the card in the page, not inside the map, so it is never cut off at the map's edge. A tap shows it too, and the picker under each map shows the same card as one line of text.
- The card sits beside the pointer and flips to the other side near a window edge. Scrolling, Escape or a press elsewhere hides it.
- **Tips:** a button with a `data-tip` attribute (the theme toggle, the download buttons, Follow scrolling, the Counts button and the filter count badge) shows that text in a small card after the pointer rests on it, or at once when the keyboard reaches it. They replace the browser's own `title` tips, which showed late, could not be styled and never appeared for the keyboard.

### Saving a figure

Every chart, map panel and table on the dashboard, the scorecard, timeline and events table on the Recommendations page, and the Each year chart slide of every home page card has a round download button at the right end of its heading. It saves the figure as a PNG 6.5 inches wide at 300 dpi (1950 pixels), the width of a letter page with 1-inch margins. The file is tagged as 300 dpi, so Word, Google Docs and PowerPoint place it at that size. It is named after the tab or page, the figure and the date, such as `compare-offenses-by-category-2026-12-03.png`.

A figure saved from the dashboard starts with a caption, so the image still makes sense away from the page: the figure's name (a Correlation chart's includes its ρ and n), the cities, crimes and dates it was drawn from, the months a map or Correlation chart covers, the note under the figure without its "Hover…", "Drag…" or "Click…" sentences, the LA undercount warning whenever the page is showing it, and a map's color key with its units. The words are read from the page when the figure is saved (`dashboard/caption.js`), and `withCaption` in `shared/figure-export.js` draws them above the picture in the current theme. The picture below the caption is drawn exactly as before; the image is the same width and only taller. A chart saved from the home page is drawn again 6.5 inches wide straight onto the image (`stackedCharts` in `home/year-chart.js`, then `svgCanvas` in `shared/figure-export.js`), the way Plotly charts are, so its text keeps its size and Safari does not crop it. Its caption is the card's question, the slide's note and the key to the cities' colors; the Map card's rows each sit under their city and area. Figures on the Recommendations page have no caption.

Below the caption the image shows the figure as it is on screen, in the current theme, without its heading:

- **Plotly charts** are redrawn 6.5 inches wide from Plotly's SVG, at 3.125 times their size, with the page's fonts embedded. Lines and text are drawn at that resolution, not stretched, and labels can wrap differently than on a wide screen.
- **The timeline and tables** keep their on-screen layout and are drawn at whatever resolution makes them 6.5 inches wide, with [html-to-image](https://github.com/bubkoo/html-to-image). Their text therefore prints smaller when the window is wide.
- **Maps** also keep their on-screen layout. `dashboard/map.js` draws them itself: base tiles from up to two zoom levels deeper, so streets stay sharp, then the shaded areas and the tile credit. The zoom buttons and the row's color legend are left out. html-to-image would put every tile inside one SVG image, which crashes Safari.

html-to-image loads from jsDelivr the first time a figure is saved. It reads the page's fonts, which is why `dashboard.html` and `recommendations.html` load their Google Fonts and Leaflet stylesheets with `crossorigin`.

A short line beside the button says "Saving…" while the image is made, then "Saved" for four seconds. If the save fails, it says so and stays until the next try, and the error goes to the browser console. Screen readers hear the same result. The line is not part of the image. `figureHead` in `shared/figure-export.js` builds the heading row, and returns the tools group so a figure can put a control of its own beside the download button, as the Correlation charts do with Reset zoom.

## Banner

Every page opens with the same banner, drawn by `banner.js` from `content.js` (`site`) into the page's empty `<header id="siteBanner" data-page="…">`: the title, a short intro, a button to every page, the cities' emblems and the theme toggle. Every page shows the same four buttons in the same places: Home, Dashboard, Lessons & Recommendations and About us. The buttons to other pages are filled; the one for the page that is open is outlined, as if pressed, and marked as the current page for screen readers. Every page opens in dark mode until the reader switches the theme. The banner then saves the choice in the browser (`localStorage`, key `bda594-theme`), and `shared/theme.js`, a small script in each page's `<head>`, applies it before the page first paints, so the theme carries from page to page and to the next visit. The theme is the only thing the site stores: filters, tabs and zoom start over on every load. Where storage is blocked, as it can be in an embedded page, the theme lasts for that page only. After each switch the banner tells the page, which redraws what the theme colors (charts, map tiles, city lines).

The right side shows the three cities' emblems from `images/`, in the title's order: the Los Angeles city seal and the San Diego and San Francisco police patches. Each file is 240 px tall and the page shows them at one shared height. On narrow screens they wrap below the buttons.

Behind the text, faint outlines of California's 58 counties sit in the banner's left half. The state is turned 55° counterclockwise, so the coast runs along the bottom edge with the ocean below, from the north coast on the left to San Diego on the right. The map is fitted, bottom-aligned, inside the box that `.county-outlines` sets in `shared/base.css`: its `width` sets how much of the banner the map may span, and its `height` is the zoom. At a height of 100% the whole state shows; above that the map grows and the inland counties are cropped at the top (it is 150% now). The outlines come from `data/county_outlines.geojson`, a 50 KB file of simplified shapes, and are decoration only, hidden from screen readers. Nothing on the page waits for them, and if the file fails to load the banner shows no outlines.

The emblems and the county map follow the mouse (`shared/banner-motion.js`), each separately. The map drifts against the pointer and tilts the side under it toward the reader (a parallax, so the map reads as behind), so the county under the pointer looms larger as it lights up. It moves in full while the pointer is over the map, measured from the middle of the part the reader sees, and fades out over 160 px past its edge (`MAP_REACH`). It turns about that visible part's middle, and tilts less up and down (`--tilt-y`) than sideways (`--tilt`), since on a short map a steep vertical tilt squashes more than it enlarges. The county under the pointer stands out: its outline turns bolder, brighter and thicker. The county is found by the browser's own hit test, so the tilt counts exactly as drawn, and it is checked each frame until the map settles, so the highlight stays right under a still pointer. Each emblem moves only while the pointer is on it or within 48 px of it (`EMBLEM_REACH`), fading out past its edge: it shifts toward the pointer and swivels in 3D to face it, and a glint of light, clipped to the emblem's own shape, slides across it toward the pointer, brightening as the pointer comes near (`--shine`). All three move alike, and each is most sensitive near its centre, where a small move of the pointer turns it most, levelling off toward its edges. As the pointer nears an emblem, the map gives way by the same measure, settling back to rest by the time the pointer is on the emblem, and the county highlight goes out there, so only the emblem moves. Everything is worked out in the same animation frame and takes one shared time (`--motion-banner`), so it stays in step. Following the pointer eases out (`--ease-out`: quick to start, slow to settle); going back to rest, when the pointer leaves the banner or an emblem's reach, eases in (`--ease-in`: slow to start, quick to land); how far the map and the emblems shift and swivel is set beside them in `base.css`. Only a mouse or other hovering pointer drives it, never touch. With reduced motion asked for, the layers stay still and only the county highlight shows.

The banner looks like a hole cut in the ice of the page: an icy rim with a lit lip below, a floor lit in its middle, and walls that shade the edges, over the county map but under the text, emblems and theme button. The pointer is the reader's eye: as it moves right, the right-hand rim hides more of the floor and the left wall comes into view, and the other way round. The walls move with the rest of the banner's motion and in the same time. Their colors, the counties' lines (`--county-line`) and the county under the pointer (`--county-hover`) are the `--ice-*` and `--county-*` tokens in `tokens.css`, one set for each theme. The page buttons are frosted ice: a see-through surface that blurs the map behind them, with an icy rim. A hover lights the ice in a circle around the pointer (`--glint-x`, `--glint-y`); a pressed button sinks in, and the open page's button stays sunk in, with a mark under its label. The site's name above the title is drawn in an icy gradient (`--ice-title-from` to `--ice-title-to`), with plain text instead under forced colors.

### Page links while scrolling

Once the banner has scrolled out of view, `banner.js` shows the same four page links as one slim row fixed to the top of the window, with the open page underlined. The row is hidden again when the banner returns, so the two are never on screen together, and while hidden it is out of the tab order. A window under 560 px tall, such as a phone on its side, does not show it. On the dashboard the docked filter bar and the tabs sit below it; on the About page the contents list and the section picker do.

## Footer

Every page ends with the same footer, filled in by `footer.js` from `content.js` (`site.footer`) into the page's empty `<footer id="siteFooter">`. It says the site is a student project for BDA/GEOG 594, not affiliated with or endorsed by the three cities or their police departments and not an official San Diego State University publication, and that the emblems only identify each city. It says the crime data comes as each city reported it, may differ from official statistics and has no guarantee of accuracy, and links to About › Data sources for the full list of sources. It ends with "© 2026 Bad Data Analytics". Change the wording in `content.js`; every page picks it up.

## Home page

`index.html` is the site's front door. It shows one finding each from three tabs, and one from the census data, worked out by `home.js` from the same `data/` files when the page loads, so they stay current after a data refresh:

| Card | Finding | Links to |
|---|---|---|
| Compare | Offenses per 100,000 residents in each city, highest first | Compare, per 100,000 residents |
| Statistics | Each city's median offenses a day, week, month and year, with its busiest of each | Statistics |
| Map + Census | Offenses per 100,000 residents in each city's highest-poverty quarter of areas against its lowest, pooled over each quarter's residents. Areas under 1,000 residents are left out | Correlation |
| Map + Census | Each city's busiest area (LAPD area for Los Angeles, ZIP code elsewhere), its share of the city's offenses, and how it compares with its city: population density, poverty rate, median household income, offenses per 100,000 residents, and the crime group whose share differs most | Map |

The page reads top to bottom as: what the findings cover (the scope sentence and three figures worked out from the data: offenses counted, cities, days covered), the four findings, the census note, and three closing links (the dashboard, the recommendations, the methodology).

The first three findings are short (one figure a city), so they share a row of three equal cards; the busiest-area finding has six lines a city and spans the width below them. Every card's answer sentence is the same size. The row changes with the window:

| Window | The three short findings |
|---|---|
| Wider than 1000 px | Three cards side by side |
| 601 to 1000 px | One card a row, the three cities side by side in each slide |
| 600 px and narrower | One card a row, one city under another |

### Periods and the charts of each year

Each card's figures are slides (`home/carousel.js`): **A day**, **A week**, **A month**, **A year** and **Each year**. Every card opens on A year. The slides sit in one row that scrolls sideways, the current slide in the middle with a strip of each neighbor showing at the edges, which fade while more slides lie beyond them. Each carousel moves on to the next slide every 6 seconds, and back to the first after the last. Each side of the card is an unseen button too, the card's full height, from its edge in to the end of the faded strip where a neighboring slide shows: a click there moves one slide that way, and while the pointer is on it a chevron shows in the strip, centered on the slides. The card's links, the Open link among them, sit above these buttons and keep their own clicks. The buttons stay out of the tab order, since the keyboard has the dots and their arrow keys, and each is gone where no slide lies that way. When the reader moves it (a swipe or sideways scroll, a dot under it, a side strip, or the left and right arrow keys on the dots), it waits until they have left it alone for 10 seconds before moving on by itself again; each move starts that wait over (`ADVANCE_MS` and `RESUME_MS` in `carousel.js`). It holds while a finger is on it, keyboard focus is inside a slide, it is off screen or the tab is hidden. Focus on a dot and the pointer resting on it do not hold it, so a clicked dot can't stop it for good. With reduced motion asked for, it never moves by itself. It is announced as a carousel of named slides, and tabbing into a slide brings it to the middle. The slide headings and the carousel's screen-reader words are in `content.js` (`home.carousel`).

The period figures come from the same dates as before, worked out two ways:

| Figure | A day, week, month or year |
|---|---|
| Rates and counts (Compare, the poverty quarters, the busiest area's offenses and rate) | The total over the dates, divided by the days it covers and multiplied by 1, 7, 30.44 (a 12th of 365.25) or 365.25: the average day, week, month or year. The daily data covers the shared dates; the monthly area data covers every day of the months they touch, so its totals are divided by those days. A ratio between two figures is the same in every period |
| Medians and busiest periods (Statistics) | Worked out from the whole periods inside the dates: weeks from Monday, calendar months and calendar years. A period cut by either end is left out. A median week is not seven median days, so nothing is scaled. The year slide says how many full years its median comes from |

When a city's busiest day is January 1, the day slide says that January 1 runs high every year and that reports with no known date may be filed under it.

The **Each year** slide is a line chart of each full calendar year in the dates (2020 to 2025; the partial 2026 is left out): each city's rate (Compare), its median day within the year (Statistics), its highest- over lowest-poverty ratio (poverty), and the busiest area's rate against its whole city's (busiest area, one chart a city, the city dashed). `home/year-chart.js` draws them as plain SVG in the city colors, with each line's last value at its end after a dot in its color. Each chart is drawn at its box's real width in pixels and redrawn when that width changes (`chartHost`), so its text keeps its size at every window width; when the years don't all fit under the axis, every other one is written, the last always. On the Map card each city's chart gets a row of its own beside the area's name, and on a phone sits under it. Its text, a line per city, is the chart's screen-reader title. The area figures use one census year's populations for every year.

Each card's link opens its dashboard tab set to the crimes and dates the findings use (`findingLinks` in `home.js`, written with `dashboardLink`), so the reader can check a finding against the charts; the dashboard says above its tabs what the link set. The offenses counted on this page equal the dashboard's header total after following a link.

Every finding uses Violent, Property and Vehicle crimes over the dates all three cities cover. Society and Other crimes are left out because Los Angeles undercounts them. The headlines of the census cards are worked out too, so they change if the data stops agreeing with them.

The census comparisons read `data/area_profiles.json`. A city's figures combine its own areas: ZIP codes with its postal name (San Diego also counts La Jolla and San Ysidro, its neighborhoods with their own post offices) and Los Angeles's 21 LAPD areas. The neighboring towns on San Diego's map, such as Chula Vista, are left out, since San Diego police don't patrol them. ZIP codes show an area name beside them, such as "ZIP 92101 · Downtown": a neighborhood inside the city, or the town's name elsewhere on the map. A city's median income is the mean of its areas' medians, weighted by residents. Offenses per resident run high in downtowns, where many people work or visit but few live. The page says the figures describe and don't show causes.

The page loads only the seven data files it needs, plus the banner's outlines, and no charting or map libraries: its charts are SVG drawn by `home/year-chart.js`. Its styles are `shared/base.css`, which every page shares, and `home/home.css`.

## Recommendations page

`recommendations.html` is the team's opinion page, signed by Bad Data Analytics. All of its text lives in `content.js` (`recommendations`); `recommendations.js` lays it out and adds the numbers and rows from `data/source_samples.json`, which `crime-pipeline export` copies from the raw exports:

- **Our view:** why Los Angeles's file was the hardest to use and San Francisco's the easiest, and the main recommendation: adopt NIBRS codes, and publish them the way San Francisco publishes its data. It links to About › Limitations and ethics for the documented limitations.
- **Scorecard:** seven questions about each city's file, from NIBRS codes to date formats, marked yes, mostly or no. The percentages (time of day, coordinates, packed cells) count every row of the raw export; LA's come from its NIBRS file. The ratings and their wording are in `content.js` (`recommendations.scorecard`).
- **Real rows:** one Los Angeles case (two offense rows, from its NIBRS file), one San Diego row and one San Francisco row, shown exactly as published in a table styled like the Statistics records table. Highlighted cells carry a number matching a note below the table: red for something the pipeline had to work around, green for something worth copying. The notes are in `content.js` (`recommendations.rawRows`). Each table fits its card and scrolls sideways, keeping its first column in view, with a fade on the right edge while more columns are hidden; on phones the text is smaller.
- **Timeline:** one line from 2016, when the FBI set its NIBRS deadline, to today with a badge per event above or below it: a short title and date, colored by who it concerns (each city, the FBI or the dashboard). Hovering over, tapping or clicking a badge opens the full sentence and its numbered sources; Escape or a click elsewhere closes it. Under the line, a stripe per city is dashed while it used its own format and solid once it used NIBRS, with the FBI's January 1, 2021 deadline and the dashboard's comparison window from January 1, 2020. Badges are placed so they alternate sides and never overlap, and the chart keeps its width on phones, scrolling sideways. A table under it lists every event with its date, who it concerns and its sources.
- **Recommendations:** seven numbered recommendations, each tied to a finding above. An item may carry an `evidence` sentence in `content.js` linking to the dashboard view that shows the problem, such as the Compare tab's Hour of day chart with no San Diego line; leave it out where the dashboard has no such view.

The page has the same section navigation as the About page, from `shared/section-nav.js` and `shared/section-nav.css`: a table of contents on the left that marks the section being read, and at 900px wide or less a "Jump to section" picker that sticks under the page links. Its entries are the sections' own headings, so they follow `content.js`. Every section has an address, such as `recommendations.html#timeline`.

At 640px wide or less the scorecard stacks, each question a block with one line per city and the city's name before its answer, and the events table under the timeline becomes a vertical timeline: one block per event down a line, with its date, who, full sentence and sources. The chart above it still scrolls sideways. A link in `content.js` may now carry a dashboard link's filters, such as `dashboard.html?crimes=Society&measure=rate#compare`.

## About page

`about.html` is a static page, linked from the banner on the other pages, that presents the project as a research showcase. Below the banner, the table of contents sits on the left and the sections on the right. It has seven sections: introduction (opening with the project's title, subtitle, description and course line, then four statistics), motivation and objectives, methodology (an interactive diagram of the pipeline and dashboard), data sources (one disclosure card per dataset), limitations and ethics, personnel, and academic affiliation. A sticky table of contents follows the reader on wide screens; narrow screens get a section picker. In the methodology diagram, each source's links share one line down the open space below it and branch into their steps, links that skip a pipeline step loop beside the column, every line ends in an arrowhead, and a legend explains the step colors. On narrow screens, where the steps stack, lines run down the right side instead. Body text and lists span the content column, lining up with the dataset cards and limitations, which sit two per row wherever the section is wide enough. The page itself stops widening at 1,500 px. It shares `shared/base.css`, the fonts and the banner with the dashboard, adds `about/about.css`, and loads no charting or map libraries.

In the methodology diagram, choosing a step fills one details panel below the diagram. Choosing it with the keyboard (Enter or Space) moves focus to the panel, and the panel's "Back to …" button returns focus to the step. Tapping or clicking a step scrolls the panel into view when it is off screen, as it is for early steps on a phone.

With a step chosen, the diagram shows what depends on it: that step, every step downstream of it and the connectors between them stay at full strength, and the other steps fade. The details panel says the same in words and has a Clear selection button; choosing the step again also clears it. The steps and links are in `about-content.js` and follow the pipeline's code: `export.py` reads the raw exports (for `source_samples.json`) and the lookups (city populations, ZIP names) as well as the database, and the Correlation tab is a step fed by the export.

A limitation may list `views`: links to the dashboard views it bears on, shown under "Where it shows in the dashboard". Each must be a `dashboard.html` address.

On a dataset card, the three city datasets show "Raw rows", the row count of the raw export from `data/source_samples.json` (set `rawRowsOf` to the city code), beside "Records", the comparable offenses. For a source the project did not build, a missing size, update frequency or license reads "Not recorded".

The page reads three data files: `data/metadata.json` for the coverage dates in the statistics, `data/source_samples.json` for the raw row counts, and the banner's `data/county_outlines.geojson`. If `metadata.json` is missing or unusable, the Coverage figure stays and reads "Not available". If the outlines are missing, the banner shows none. Either way the browser console gets a warning and the rest of the page still renders.

### Editing the content

Everything the page says lives in `about-content.js`, a plain JavaScript module exporting one object. `about.js` only lays it out, so change the text there, not in `about.html`:

| Field | What it holds |
|---|---|
| `project` | The browser tab title (`pageTitle`), the Introduction's opening title, subtitle and description, and the group name |
| `COMPARABLE_OFFENSES`, `stats` | The per-city comparable offense counts and their sum, the four statistic labels (`figures`) and the note on how the counts were processed. Update the counts after each `crime-pipeline export` from the "out of N" totals in `data/compatibility_report.md`; a test fails when they differ |
| `narratives` | Introduction, motivation, objectives, research questions, methodology overview and acknowledgments, as lists of paragraphs or items |
| `methodology` | The diagram's `steps` (id, kind, title, short, description, technologies, inputs, outputs, limitations) and the `links` between them. Rows follow the links: a step sits below its deepest input |
| `datasets` | One card each, grouped as `original`, `reference` or `project`. Only the fields present are shown |
| `limitations` | Five categories, each with drafted prose and the documented items behind it, with the file that records each |
| `personnel` | One card per member: name, program, primary role, secondary responsibilities (shown as pills), biography, contributions, photo and links. `sharedResponsibilities` lists what the whole team shares |
| `affiliation` | Institution, course, semester, instructor, project type, and the optional course website, report and video links |

Optional fields may be omitted or set to `null`; blank optional text counts as omitted. Every link must be an absolute `https://` address. On load, `about.js` checks the content and reports problems to the browser console:

- **An invalid single value is omitted.** This covers optional text that is not text, a dataset `records` count that is not a whole number of zero or more, a limitation `icon` that is not one of `quality`, `reporting`, `statistics`, `spatial` or `ethics`, and a dataset `url` or `profileImage` that is not `https://`. Only that value is dropped. Its card or limitation stays, with every valid field; a member without a valid photo shows the initials badge.
- **A malformed item in a list is filtered out.** A blank text item, a social link whose address is not `https://`, or a documented item without its source is dropped, and the rest of the list stays. A list field that is not a list at all shows as empty.
- **A missing required field removes a list entry.** A dataset, step, member or limitation without its required fields is left out whole, as are entries with a duplicate id, methodology links to unknown steps, and any methodology link that would lead back to its own source through the links before it (a loop would leave the diagram's rows without an order). A limitation also goes when none of its prose or documented items survive. The single `project`, `stats` and `affiliation` objects are never removed: a missing required field there, such as the instructor, is left blank and their other fields still show.

In every case the rest of the page renders.

### The ` -AI` marker

Prose that was drafted by an AI assistant ends with a literal ` -AI`, and the page shows it exactly as written. That marks every draft the team still needs to review. To approve a passage, edit it as needed and delete the suffix; nothing else on the page changes. Factual reference text (dataset fields, methodology step details, documented limitation items, course details) carries no suffix. A test checks that the marker only ever ends a drafted string and never appears on factual text, so removing markers needs no test changes.

### What the team still needs to supply

- **Draft text:** every string ending ` -AI` is a draft to review, edit, and then strip of the suffix.
- **Personnel:** real names, programs, final primary roles, biographies, contributions, photos (`profileImage`, an `https://` address) and links (`socialLinks`), with each member's approval for any contact details. The cards currently show Member 1 to Member 4 with role-based drafts.
- **ZIP neighborhood names:** check `backend/pipeline/crime_pipeline/lookups/zip_names.csv`, drafted by an AI assistant. The site shows each name beside its ZIP code, on the home page and in the Map tab's hover boxes. Rerun `crime-pipeline export` after editing it.
- **ZIP polygons:** confirm the source of `ca_zip_codes.geojson`. It is marked as likely the CA Zip Code Boundaries dataset, unverified, from matching field names.
- **ZIP socioeconomic data:** confirm the source, tables and vintage of `ca_socioeconomic_2018_present.csv`. It is marked as likely American Community Survey 5-year estimates by ZCTA, unverified.
- **Hero statistics:** after the next `crime-pipeline export`, update `COMPARABLE_OFFENSES` and `stats.total` from the new compatibility report.
- **Optional links:** the course website, project report and project video addresses in `affiliation`.

## Sources

What the page and its `data/` files come from. Publishers, links and dates are in the root README's [data sources and citations](../README.md#data-sources-and-citations).

| Source | What the frontend uses it for |
|---|---|
| LAPD Crime Data from 2020 to Present and LAPD NIBRS Offenses Dataset (data.lacity.org) | Los Angeles offense counts in every chart and the LA map, joined at LAPD's 2024 move to NIBRS |
| SDPD Police NIBRS crime offenses (data.sandiego.gov) | San Diego offense counts in every chart and the SD ZIP map |
| SFPD Incident Reports: 2018 to Present (DataSF) | San Francisco offense counts in every chart and the SF ZIP map |
| SFPD district boundaries, current (DataSF `d4vc-q76h`) | Dashed district outlines on the SF map (`data/sfpd_districts.geojson`) |
| Census TIGERweb 2020 ZIP Code Tabulation Areas | SF ZIP shapes missing from the statewide ZIP file, in `data/zip_codes.geojson` |
| Census Bureau Vintage 2025 city population estimates (`sub-est2025_6.csv`) | Per-100,000 rates on the Trends and Compare tabs (`data/city_population.json`) |
| LAPD Crime Data from 2020 to Present (data.lacity.org) | LAPD area center points in `data/lapd_areas.json`; the page doesn't read this file |
| City of Los Angeles LAPD map service, reporting districts | LAPD area shapes on the LA map (`data/lapd_divisions.geojson`) |
| Census TIGERweb generalized counties, 1:5,000,000 | The county outlines behind the home page banner (`data/county_outlines.geojson`) |
| `ca_zip_codes.geojson` (likely the CA Zip Code Boundaries dataset on data.ca.gov; unverified) | ZIP shapes on the SD and SF maps, and the overlay behind the LA area estimates |
| `ca_socioeconomic_2018_present.csv` (likely Census American Community Survey 5-year estimates by ZCTA; unverified) | ZIP hover cards and rates on the SD and SF maps, and the LA area estimates |
| Leaflet 1.9.4 (unpkg CDN) | The Map tab |
| Plotly.js 3.1.0 (Plotly CDN) | Trends and Compare charts |
| html-to-image 1.11.11 (jsDelivr CDN) | Saving the timeline and tables as images, and the fonts in saved charts |
| Google Fonts: Bebas Neue, Barlow Condensed, JetBrains Mono, Source Sans 3 | Page and chart fonts |
| Esri World Light Gray and World Dark Gray Canvas basemaps | Base map tiles for light and dark mode |

## Refreshing the data

The files in `data/` come from the backend database. After the database is rebuilt, regenerate and commit them from `backend/`:

```bash
crime-pipeline export     # or `crime-pipeline all` to rebuild everything first
git add ../frontend/data
```

`export` also writes `data/compatibility_report.md`. It shows how well each city's ZIPs and police divisions join to the socioeconomic data and map shapes. Every file in `data/` and its fields are described in [backend/DATA_CONTRACT.md](../backend/DATA_CONTRACT.md#web-export-frontenddata).

## Deploying

The UI modernization was checked against a copy of this folder served under `/BDA594-Group-Project/`, as GitHub Pages serves it; `docs/UI_MODERNIZATION_REPORT.md` has the results and the full acceptance matrix. Keep every address in the pages relative (no leading `/`) and match file names letter for letter, because GitHub Pages is case-sensitive.

The site is this folder as-is: commit the page and `data/`, and any static host can serve it.

### GitHub Pages

`.github/workflows/pages.yml` publishes `frontend/` whenever a push to `main` changes something in `frontend/` (or the workflow itself). You can also run it by hand from the repo's **Actions** tab (**Deploy dashboard to GitHub Pages → Run workflow**).

One-time setup, by a repo admin:

1. Open the repo on GitHub → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` (or run the workflow). When it finishes, the site is at the URL shown on the Pages settings page and in the workflow run. The live site is <https://bdanalytic.github.io/BDA594-Group-Project/>, published from the `bdanalytic` copy of the repo.

### Embedding in Google Sites

1. In the Google Sites editor, choose **Insert → Embed**.
2. On the **Embed code** tab, paste the following, using your Pages URL:

   ```html
   <iframe src="https://bdanalytic.github.io/BDA594-Group-Project/"
           width="100%" height="1400" style="border: 0;" title="Crime dashboard"></iframe>
   ```

3. Click **Next → Insert**. If the page is cut off, drag the embed box's handles until the map and chart both fit.

Below 800 px wide each filter's label sits above its pills, the tabs stretch to the full width, and the Trends chart drops its line-end labels in favor of the legend, so the page also works in a narrow embed. Below 1100 px the Compare tab's day-of-week and hour-of-day panels stack instead of sitting side by side. The Compare tab is taller than the embed, so the embed scrolls.

### Docker

The image serves the folder with nginx on port 80. Build it from the repo root (Docker must be installed and running):

```bash
docker build -f frontend/Dockerfile -t crime-dashboard .
docker run --rm -p 8080:80 crime-dashboard     # then open http://localhost:8080
```

`Dockerfile.dockerignore` limits the build context to `frontend/`, so the multi-GB `backend/data/` folder isn't sent to Docker.
