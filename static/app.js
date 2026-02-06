const state = {
  season: "All",
  medal: "All",
  yearStart: null,
  yearEnd: null,
  sport: "All",
  country: "",
  compareA: "",
  compareB: "",
};

const colors = {
  GOLD: "#f1b24a",
  SILVER: "#9aa4b2",
  BRONZE: "#d07c3c",
  total: "#1f7a8c",
};

const geoAnnotations = [
  { year: 1992, label: "USSR breakup / Unified Team", color: "#7a6f9b" },
  { year: 2020, label: "ROC era", color: "#e35a3c" },
];

let records = [];
let hostMap = new Map();
let years = [];
let countries = [];
let sports = [];

const el = (id) => document.getElementById(id);

function parseCSV(text) {
  const rows = [];
  let current = "";
  let row = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(current);
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (current.length || row.length) {
        row.push(current);
        rows.push(row);
        row = [];
        current = "";
      }
      continue;
    }

    current += char;
  }

  if (current.length || row.length) {
    row.push(current);
    rows.push(row);
  }

  const headers = rows.shift();
  return rows.map((fields) => {
    const obj = {};
    headers.forEach((header, idx) => {
      obj[header] = fields[idx] ?? "";
    });
    return obj;
  });
}

function getYearFromSlug(slug) {
  const match = slug.match(/(\d{4})/);
  return match ? Number.parseInt(match[1], 10) : null;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(value);
}

function setTooltip(content, event) {
  const tooltip = el("tooltip");
  if (!tooltip) return;
  tooltip.textContent = content;
  tooltip.style.left = `${event.clientX + 12}px`;
  tooltip.style.top = `${event.clientY - 12}px`;
  tooltip.classList.add("active");
}

function hideTooltip() {
  const tooltip = el("tooltip");
  if (!tooltip) return;
  tooltip.classList.remove("active");
}

function attachTooltip(container) {
  const points = container.querySelectorAll("[data-tooltip]");
  points.forEach((node) => {
    node.addEventListener("mousemove", (event) => {
      setTooltip(node.getAttribute("data-tooltip"), event);
    });
    node.addEventListener("mouseleave", hideTooltip);
  });
}

function renderBarChart(container, data) {
  const width = container.clientWidth || 600;
  const height = 320;
  const padding = { top: 10, right: 20, bottom: 28, left: 120 };
  const maxValue = Math.max(...data.map((d) => d.value), 1);
  const barHeight = (height - padding.top - padding.bottom) / data.length;

  const bars = data
    .map((d, idx) => {
      const barWidth = ((width - padding.left - padding.right) * d.value) / maxValue;
      const y = padding.top + idx * barHeight + 4;
      const tooltip = `${d.label}: ${formatNumber(d.value)}`;
      return `
        <g>
          <rect x="${padding.left}" y="${y}" width="${barWidth}" height="${barHeight - 8}" rx="8" fill="${d.color}" data-tooltip="${tooltip}" />
          <text x="${padding.left - 10}" y="${y + (barHeight - 8) / 2 + 5}" text-anchor="end" font-size="12" fill="#394150">${d.label}</text>
          <text x="${padding.left + barWidth + 8}" y="${y + (barHeight - 8) / 2 + 5}" font-size="12" fill="#394150">${formatNumber(d.value)}</text>
        </g>
      `;
    })
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMinYMin meet">
      ${bars}
    </svg>
  `;

  attachTooltip(container);
}

function renderLineChart(container, yearsAxis, series, annotations = []) {
  const width = container.clientWidth || 800;
  const height = 320;
  const padding = { top: 20, right: 20, bottom: 40, left: 50 };
  const maxValue = Math.max(
    1,
    ...series.flatMap((s) => s.values)
  );

  const xStep = (width - padding.left - padding.right) / Math.max(yearsAxis.length - 1, 1);
  const yScale = (value) =>
    height - padding.bottom - ((height - padding.top - padding.bottom) * value) / maxValue;

  const xLabels = yearsAxis
    .map((year, idx) => {
      if (yearsAxis.length > 12 && idx % 2 === 1) return "";
      const x = padding.left + idx * xStep;
      return `<text x="${x}" y="${height - 12}" text-anchor="middle" font-size="11" fill="#596275">${year}</text>`;
    })
    .join("");

  const lines = series
    .map((s) => {
      const path = s.values
        .map((v, idx) => {
          const x = padding.left + idx * xStep;
          const y = yScale(v);
          return `${idx === 0 ? "M" : "L"}${x} ${y}`;
        })
        .join(" ");
      return `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="3" />`;
    })
    .join("");

  const points = series
    .map((s) => {
      return s.values
        .map((v, idx) => {
          const x = padding.left + idx * xStep;
          const y = yScale(v);
          const tooltip = `${s.label} ${yearsAxis[idx]}: ${formatNumber(v)}`;
          return `<circle cx="${x}" cy="${y}" r="4" fill="${s.color}" data-tooltip="${tooltip}" />`;
        })
        .join("");
    })
    .join("");

  const legend = series
    .map((s, idx) => {
      const x = padding.left + idx * 140;
      return `
        <g>
          <rect x="${x}" y="5" width="10" height="10" fill="${s.color}" rx="3" />
          <text x="${x + 16}" y="14" font-size="11" fill="#394150">${s.label}</text>
        </g>
      `;
    })
    .join("");

  const annotationMarkup = annotations
    .map((a) => {
      const idx = yearsAxis.indexOf(a.year);
      if (idx === -1) return "";
      const x = padding.left + idx * xStep;
      return `
        <g>
          <line x1="${x}" y1="${padding.top}" x2="${x}" y2="${height - padding.bottom}" stroke="${a.color}" stroke-dasharray="4 4" stroke-width="1" />
          <text x="${x + 6}" y="${padding.top + 12}" font-size="10" fill="${a.color}">${a.label}</text>
        </g>
      `;
    })
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMinYMin meet">
      ${legend}
      <line x1="${padding.left}" y1="${height - padding.bottom}" x2="${width - padding.right}" y2="${height - padding.bottom}" stroke="#d9d2c6" />
      ${xLabels}
      ${annotationMarkup}
      ${lines}
      ${points}
    </svg>
  `;

  attachTooltip(container);
}

function renderDonut(container, legendEl, data) {
  const total = data.reduce((sum, d) => sum + d.value, 0) || 1;
  let offset = 25;
  const segments = data
    .map((d) => {
      const percentage = (d.value / total) * 100;
      const dash = `${percentage} ${100 - percentage}`;
      const segment = `
        <circle r="15.9" cx="20" cy="20" fill="transparent" stroke="${d.color}" stroke-width="7" stroke-dasharray="${dash}" stroke-dashoffset="${offset}" />
      `;
      offset -= percentage;
      return segment;
    })
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 40 40" class="donut">
      ${segments}
      <circle r="12" cx="20" cy="20" fill="#fffaf2" />
      <text x="20" y="22" text-anchor="middle" font-size="6" fill="#384152">${formatNumber(total)}</text>
    </svg>
  `;

  legendEl.innerHTML = data
    .map(
      (d) => `
      <div class="legend-item">
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="legend-dot" style="background:${d.color}"></span>
          <span>${d.label}</span>
        </div>
        <strong>${formatNumber(d.value)}</strong>
      </div>
    `
    )
    .join("");
}

function renderHostChart(container, items) {
  if (!items.length) {
    container.innerHTML = "<p>No host data available for this range.</p>";
    return;
  }

  const data = items.slice(0, 6).map((d) => ({
    label: `${d.host} ${d.year}`,
    value: d.boost,
    color: d.boost >= 0 ? "#4d9f70" : "#e35a3c",
  }));

  renderBarChart(container, data);
}

function aggregateData(filtered) {
  const totalsByCountry = new Map();
  const totalsByMedal = { GOLD: 0, SILVER: 0, BRONZE: 0 };
  const totalsByYearCountry = new Map();
  const totalsByYear = new Map();
  const totalsBySport = new Map();

  filtered.forEach((row) => {
    const country = row.country;
    const medal = row.medal;

    if (!totalsByCountry.has(country)) {
      totalsByCountry.set(country, { total: 0, GOLD: 0, SILVER: 0, BRONZE: 0 });
    }
    const bucket = totalsByCountry.get(country);
    bucket.total += 1;
    bucket[medal] += 1;

    totalsByMedal[medal] += 1;

    if (!totalsByYearCountry.has(row.year)) {
      totalsByYearCountry.set(row.year, new Map());
    }
    const yearMap = totalsByYearCountry.get(row.year);
    yearMap.set(country, (yearMap.get(country) || 0) + 1);

    totalsByYear.set(row.year, (totalsByYear.get(row.year) || 0) + 1);
    totalsBySport.set(row.discipline, (totalsBySport.get(row.discipline) || 0) + 1);
  });

  return { totalsByCountry, totalsByMedal, totalsByYearCountry, totalsByYear, totalsBySport };
}

function computeHostBoost(filteredAgg, seasonFilter) {
  const hostItems = [];
  const hostEntries = Array.from(hostMap.values())
    .filter((h) => seasonFilter === "All" || h.season === seasonFilter)
    .sort((a, b) => a.year - b.year);

  const medalsByYear = filteredAgg.totalsByYearCountry;
  const perYear = (year, country) => medalsByYear.get(year)?.get(country) || 0;

  hostEntries.forEach((host, idx) => {
    const prev = hostEntries.slice(Math.max(0, idx - 3), idx);
    if (!prev.length) return;
    const prevAvg =
      prev.reduce((sum, p) => sum + perYear(p.year, host.host), 0) / prev.length;
    const current = perYear(host.year, host.host);
    hostItems.push({
      year: host.year,
      host: host.host,
      current,
      prevAvg,
      boost: Math.round(current - prevAvg),
    });
  });

  return hostItems.sort((a, b) => b.boost - a.boost);
}

function updateInsights(filteredAgg, topCountries, spotlight, topSportEntry) {
  const insightEl = el("insight-list");
  const medalsByCountry = topCountries;
  const leader = medalsByCountry[0];

  const totalsByYear = filteredAgg.totalsByYear;
  const highestYear = Array.from(totalsByYear.entries()).sort((a, b) => b[1] - a[1])[0];

  const spotlightTotals = filteredAgg.totalsByCountry.get(spotlight);

  const insights = [];
  if (leader) {
    insights.push(`${leader.label} leads this range with ${formatNumber(leader.value)} medals.`);
  }
  if (highestYear) {
    insights.push(`${highestYear[0]} was the most medal-rich games with ${formatNumber(highestYear[1])} medals awarded.`);
  }
  if (spotlightTotals) {
    insights.push(`${spotlight} earned ${formatNumber(spotlightTotals.total)} medals in the selected window.`);
  }
  if (topSportEntry) {
    insights.push(`${topSportEntry[0]} delivered the most medals (${formatNumber(topSportEntry[1])}) in this selection.`);
  }

  insightEl.innerHTML = insights.map((item) => `<li>${item}</li>`).join("");
}

function updateDashboard() {
  const filtered = records.filter((row) => {
    const seasonOk = state.season === "All" || row.season === state.season;
    const yearOk = row.year >= state.yearStart && row.year <= state.yearEnd;
    const sportOk = state.sport === "All" || row.discipline === state.sport;
    return seasonOk && yearOk && sportOk;
  });

  const agg = aggregateData(filtered);
  const totalsByCountry = agg.totalsByCountry;

  const totals = Array.from(totalsByCountry.entries())
    .map(([country, data]) => ({ label: country, value: data[state.medal === "All" ? "total" : state.medal] }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const topCountries = totals.slice(0, 12);

  const totalMedals = filtered.length;
  const totalCountries = totalsByCountry.size;
  const totalGames = new Set(filtered.map((r) => r.slug)).size;
  const goldShare = totalMedals ? Math.round((agg.totalsByMedal.GOLD / totalMedals) * 100) : 0;

  el("kpi-total").textContent = formatNumber(totalMedals);
  el("kpi-countries").textContent = formatNumber(totalCountries);
  el("kpi-games").textContent = formatNumber(totalGames);
  el("kpi-gold").textContent = `${goldShare}%`;

  const heroHighlight = topCountries[0]
    ? `${topCountries[0].label} is leading with ${formatNumber(topCountries[0].value)} medals.`
    : "No medals in the current range.";
  el("hero-highlight").textContent = heroHighlight;

  renderBarChart(el("bar-chart"), topCountries.map((d, idx) => ({
    ...d,
    color: idx === 0 ? "#e35a3c" : "#1f7a8c",
  })));

  renderDonut(el("donut-chart"), el("donut-legend"), [
    { label: "Gold", value: agg.totalsByMedal.GOLD, color: colors.GOLD },
    { label: "Silver", value: agg.totalsByMedal.SILVER, color: colors.SILVER },
    { label: "Bronze", value: agg.totalsByMedal.BRONZE, color: colors.BRONZE },
  ]);

  const yearsAxis = years.filter((y) => y >= state.yearStart && y <= state.yearEnd);
  const lineSeries = topCountries.slice(0, 5).map((country, idx) => {
    const values = yearsAxis.map((year) => agg.totalsByYearCountry.get(year)?.get(country.label) || 0);
    const palette = ["#e35a3c", "#1f7a8c", "#4d9f70", "#f1b24a", "#7a6f9b"];
    return { label: country.label, values, color: palette[idx % palette.length] };
  });
  renderLineChart(el("line-chart"), yearsAxis, lineSeries, geoAnnotations);

  const spotlight = state.country || topCountries[0]?.label || "";
  const spotlightValues = yearsAxis.map((year) => agg.totalsByYearCountry.get(year)?.get(spotlight) || 0);
  renderLineChart(el("spotlight-chart"), yearsAxis, [
    { label: spotlight, values: spotlightValues, color: "#1f7a8c" },
  ], geoAnnotations);

  const compareA = state.compareA || spotlight;
  const compareB = state.compareB || topCountries[1]?.label || spotlight;
  const compareSeries = [
    { label: compareA, values: yearsAxis.map((year) => agg.totalsByYearCountry.get(year)?.get(compareA) || 0), color: "#e35a3c" },
    { label: compareB, values: yearsAxis.map((year) => agg.totalsByYearCountry.get(year)?.get(compareB) || 0), color: "#1f7a8c" },
  ];
  renderLineChart(el("compare-chart"), yearsAxis, compareSeries, geoAnnotations);

  const totalA = compareSeries[0].values.reduce((sum, v) => sum + v, 0);
  const totalB = compareSeries[1].values.reduce((sum, v) => sum + v, 0);
  const diff = totalA - totalB;
  let summary = `${compareA} ${formatNumber(totalA)} vs ${compareB} ${formatNumber(totalB)}.`;
  if (diff > 0) summary += ` ${compareA} leads by ${formatNumber(diff)} medals.`;
  if (diff < 0) summary += ` ${compareB} leads by ${formatNumber(Math.abs(diff))} medals.`;
  if (diff === 0) summary += " It's a tie.";
  el("compare-summary").textContent = summary;

  const hostBoosts = computeHostBoost(agg, state.season);
  renderHostChart(el("host-chart"), hostBoosts);

  const topSportEntry = Array.from(agg.totalsBySport.entries()).sort((a, b) => b[1] - a[1])[0];
  updateInsights(agg, totals, spotlight, topSportEntry);
}

function buildControls() {
  const yearStart = el("year-start");
  const yearEnd = el("year-end");
  const countrySelect = el("country-select");
  const compareA = el("compare-a");
  const compareB = el("compare-b");
  const sportSelect = el("sport-select");

  years.forEach((year) => {
    const option = document.createElement("option");
    option.value = year;
    option.textContent = year;
    yearStart.appendChild(option.cloneNode(true));
    yearEnd.appendChild(option);
  });

  state.yearStart = years[0];
  state.yearEnd = years[years.length - 1];
  yearStart.value = state.yearStart;
  yearEnd.value = state.yearEnd;

  const sportOptions = ["All", ...sports];
  sportOptions.forEach((sport) => {
    const option = document.createElement("option");
    option.value = sport;
    option.textContent = sport;
    sportSelect.appendChild(option);
  });
  sportSelect.value = state.sport;

  countries.forEach((country) => {
    const option = document.createElement("option");
    option.value = country;
    option.textContent = country;
    countrySelect.appendChild(option.cloneNode(true));
    compareA.appendChild(option.cloneNode(true));
    compareB.appendChild(option.cloneNode(true));
  });

  state.country = countries[0] || "";
  state.compareA = countries[0] || "";
  state.compareB = countries[1] || countries[0] || "";
  countrySelect.value = state.country;
  compareA.value = state.compareA;
  compareB.value = state.compareB;

  yearStart.addEventListener("change", (e) => {
    state.yearStart = Number(e.target.value);
    if (state.yearStart > state.yearEnd) {
      state.yearEnd = state.yearStart;
      yearEnd.value = state.yearEnd;
    }
    updateDashboard();
  });

  yearEnd.addEventListener("change", (e) => {
    state.yearEnd = Number(e.target.value);
    if (state.yearEnd < state.yearStart) {
      state.yearStart = state.yearEnd;
      yearStart.value = state.yearStart;
    }
    updateDashboard();
  });

  el("season-select").addEventListener("change", (e) => {
    state.season = e.target.value;
    updateDashboard();
  });

  el("medal-select").addEventListener("change", (e) => {
    state.medal = e.target.value;
    updateDashboard();
  });

  sportSelect.addEventListener("change", (e) => {
    state.sport = e.target.value;
    updateDashboard();
  });

  countrySelect.addEventListener("change", (e) => {
    state.country = e.target.value;
    updateDashboard();
  });

  compareA.addEventListener("change", (e) => {
    state.compareA = e.target.value;
    updateDashboard();
  });

  compareB.addEventListener("change", (e) => {
    state.compareB = e.target.value;
    updateDashboard();
  });
}

async function loadData() {
  const [medalText, hostText] = await Promise.all([
    fetch("/data/olympic_medals.csv").then((r) => r.text()),
    fetch("/data/olympic_hosts.csv").then((r) => r.text()),
  ]);

  const hostRows = parseCSV(hostText);
  hostRows.forEach((row) => {
    hostMap.set(row.game_slug, {
      year: Number.parseInt(row.game_year, 10),
      season: row.game_season,
      host: row.game_location,
      name: row.game_name,
    });
  });

  const medalRows = parseCSV(medalText);
  const teamKeys = new Set();
  medalRows.forEach((row) => {
    const slug = row.slug_game;
    const host = hostMap.get(slug);
    const year = host?.year ?? getYearFromSlug(slug);
    const season = host?.season ?? "Unknown";

    if (!year) return;

    if (row.participant_type === "GameTeam") {
      const key = `${slug}|${row.event_title}|${row.event_gender}|${row.medal_type}|${row.country_3_letter_code}`;
      if (teamKeys.has(key)) return;
      teamKeys.add(key);
    }

    records.push({
      slug,
      year,
      season,
      country: row.country_name,
      medal: row.medal_type,
      discipline: row.discipline_title,
    });
  });

  years = Array.from(new Set(records.map((r) => r.year))).sort((a, b) => a - b);
  const countryTotals = new Map();
  records.forEach((r) => {
    countryTotals.set(r.country, (countryTotals.get(r.country) || 0) + 1);
  });
  countries = Array.from(countryTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([country]) => country);

  const sportSet = new Set(records.map((r) => r.discipline));
  sports = Array.from(sportSet).sort((a, b) => a.localeCompare(b));

  buildControls();
  updateDashboard();
}

loadData();