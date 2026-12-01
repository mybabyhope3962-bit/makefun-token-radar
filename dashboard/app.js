// Token Launch Radar — dashboard (plain script, no framework, no network).
//
// Reads window.RADAR from ../data.js, written by main.ts from the same board.json the gate
// reads. Renders: the model and its peer evidence, a filterable / sortable board, a detail
// view per protocol (model arithmetic shown, farm plan verbatim from board.json), the live
// token set the peer multiples were measured from, and the full peer table.
//
// The page recomputes every row's implied value from the raw snapshot figures with the same
// formula lib/model.ts states, and marks any row where the recomputation disagrees — the
// board and the page are the same arithmetic, and the page proves it in the open.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('board');
  var topmeta = document.getElementById('topmeta');
  if (!DATA || !app) return;

  var M = DATA.model;
  var state = { q: '', category: 'all', chain: 'all', watchOnly: false, tab: 'board', sort: 'rank', dir: 1, selected: null };

  var usdFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usdFmt.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + Number(n).toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + ' yrs';
    return Math.round(days) + ' days';
  }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  // The model, restated: peer multiple x growth x reach x maturity, on TVL. Mirrors lib/model.ts.
  function impliedOf(row) {
    var growth = 1 + (clamp(row.change_7d === null ? 0 : row.change_7d, M.growth_floor_pct, M.growth_cap_pct) / 100) * M.growth_weight;
    var reach = 1 + M.reach_per_chain * Math.min(Math.max(row.chains.length - 1, 0), M.reach_max_extra_chains);
    var age = row.age_days === null ? M.unknown_age_days : row.age_days;
    var maturity = M.maturity_floor + (Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days) * M.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * row.peer_multiple * growth * reach * maturity));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { if (r.category) seen[r.category] = true; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var seen = {};
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { seen[c] = true; }); });
    return Object.keys(seen).sort();
  }

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) === -1) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.indexOf(q) === -1) return false;
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var d;
      if (key === 'name') d = a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
      else if (key === 'age') d = (a.age_days || 0) - (b.age_days || 0);
      else d = (a[key] || 0) - (b[key] || 0);
      return d * state.dir;
    });
    return rows;
  }

  function sortButton(label, key, cls) {
    var arrow = state.sort === key ? (state.dir === 1 ? ' ↑' : ' ↓') : '';
    return el('button', {
      text: label + arrow,
      onclick: function () {
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' || key === 'rank' ? 1 : -1; }
        render();
      },
    });
  }

  function renderBoard(rows) {
    var head = el('tr', null,
      el('th', { class: 'num' }, sortButton('#', 'rank', 'num')),
      el('th', null, sortButton('Protocol', 'name')),
      el('th', { class: 'hideS', text: 'Category' }),
      el('th', { class: 'num' }, sortButton('TVL', 'tvl_usd')),
      el('th', { class: 'num hideS' }, sortButton('7d', 'change_7d')),
      el('th', { class: 'num hideS' }, sortButton('Age', 'age_days')),
      el('th', { class: 'num' }, sortButton('Implied value', 'implied_value_usd')),
      el('th', { class: 'num hideS', text: 'Peer x' }));
    var body = el('tbody');
    rows.forEach(function (r) {
      var check = impliedOf(r) === r.implied_value_usd;
      var tr = el('tr', {
        class: state.selected === r.slug ? 'selected' : '',
        onclick: function () { state.selected = state.selected === r.slug ? null : r.slug; render(); },
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null,
          el('span', { class: 'name', text: r.name }),
          el('span', r.watchlist
            ? { class: 'tag', text: 'watchlist' }
            : { class: 'tag early', text: 'early' }),
          el('div', { class: 'slug', text: r.slug + (check ? '' : ' — recompute mismatch') })),
        el('td', { class: 'hideS', text: r.category || '—' }),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num hideS' + (r.change_7d === null ? '' : r.change_7d >= 0 ? ' pos' : ' neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num hideS', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
        el('td', { class: 'num hideS', text: r.peer_multiple.toFixed(2) + 'x' }));
      body.appendChild(tr);
    });
    return el('table', null, el('thead', null, head), body);
  }

  function renderDetail() {
    if (!state.selected) return null;
    var r = null;
    DATA.rows.forEach(function (x) { if (x.slug === state.selected) r = x; });
    if (!r) return null;
    var calc = [
      'TVL                ' + fmtUsd(r.tvl_usd),
      'x peer multiple    ' + r.peer_multiple.toFixed(4) + '  (' + (r.category || 'global') + ', ' + r.peer_sample + ' live peers)',
      'x growth           ' + r.growth_multiplier.toFixed(4) + '  (7d change ' + fmtPct(r.change_7d) + ')',
      'x reach            ' + r.reach_multiplier.toFixed(4) + '  (' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ')',
      'x maturity         ' + r.maturity_multiplier.toFixed(4) + '  (age ' + fmtAge(r.age_days) + ')',
      '= implied value    ' + fmtUsd(r.implied_value_usd),
      'page recompute     ' + fmtUsd(impliedOf(r)) + (impliedOf(r) === r.implied_value_usd ? '  (agrees)' : '  (differs)'),
    ].join('\n');
    var plan = el('ol', { class: 'plan' });
    r.farm_steps.forEach(function (s) { plan.appendChild(el('li', { text: s })); });
    return el('section', { class: 'detail' },
      el('h2', { text: r.name }),
      el('div', {
        class: 'sub',
        text: (r.category || 'Uncategorised') + ' · on ' + (r.chains.join(', ') || 'no chain listed') +
          ' · tracked since ' + (r.listed_at || 'an unrecorded date') + ' · ' +
          (r.watchlist ? 'on the snapshot watchlist' : 'early find below the watchlist floor') +
          ' · records no token yet — implied value is a claim about a launch that may never happen.',
      }),
      el('p', { class: 'sub', text: r.why }),
      el('div', { class: 'detailgrid' },
        el('div', null, el('h3', { text: 'Why this value' }), el('div', { class: 'calc', text: calc })),
        el('div', null, el('h3', { text: 'How to farm it' }), plan)));
  }

  function renderLive() {
    var head = el('tr', null,
      el('th', { text: 'Protocol' }), el('th', { class: 'hideS', text: 'Category' }),
      el('th', { class: 'num', text: 'TVL' }), el('th', { class: 'num', text: 'Market cap' }),
      el('th', { class: 'num', text: 'Actual mcap/TVL' }));
    var body = el('tbody');
    DATA.live.forEach(function (r) {
      body.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'name', text: r.name }), el('div', { class: 'slug', text: r.slug })),
        el('td', { class: 'hideS', text: r.category || '—' }),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_multiple === null ? 'n/a' : r.mcap_multiple.toFixed(2) + 'x' })));
    });
    return el('table', null, el('thead', null, head), body);
  }

  function renderPeers() {
    var head = el('tr', null,
      el('th', { text: 'Category' }), el('th', { class: 'num', text: 'Live peers' }),
      el('th', { class: 'num', text: 'Median mcap/TVL' }), el('th', { class: 'num', text: 'Multiple used' }));
    var body = el('tbody');
    DATA.peers.forEach(function (p) {
      body.appendChild(el('tr', null,
        el('td', { text: p.category }),
        el('td', { class: 'num', text: String(p.sample) }),
        el('td', { class: 'num', text: p.raw_median.toFixed(3) + 'x' }),
        el('td', { class: 'num', text: p.multiple.toFixed(3) + 'x' })));
    });
    return el('table', null, el('thead', null, head), body);
  }

  function render() {
    topmeta.textContent = 'snapshot ' + DATA.as_of + ' · model ' + DATA.model_version + ' · ' + DATA.board_size + ' pre-token protocols ranked';
    var rows = visibleRows();
    var totalImplied = DATA.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    var catSel = el('select', {
      onchange: function () { state.category = catSel.value; render(); },
    }, [el('option', { value: 'all', text: 'All categories' })].concat(categories().map(function (c) {
      var o = el('option', { value: c, text: c });
      if (state.category === c) o.setAttribute('selected', 'selected');
      return o;
    })));
    var chainSel = el('select', {
      onchange: function () { state.chain = chainSel.value; render(); },
    }, [el('option', { value: 'all', text: 'All chains' })].concat(chains().map(function (c) {
      var o = el('option', { value: c, text: c });
      if (state.chain === c) o.setAttribute('selected', 'selected');
      return o;
    })));
    var search = el('input', {
      type: 'search', placeholder: 'name or slug', value: state.q,
      oninput: function () {
        var pos = search.selectionStart;
        state.q = search.value; render();
        var again = document.querySelector('input[type=search]');
        if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) { /* noop */ } }
      },
    });

    app.replaceChildren(
      el('h1', null, 'Protocols that record no token yet, ', el('span', { class: 'hl', text: 'priced by the ones that do.' })),
      el('p', {
        class: 'lede',
        text: 'Every protocol below records no token in the snapshot. Its implied value is what a token would be worth if the market paid for its TVL what it already pays, per dollar of TVL, for live tokens in the same line of business — adjusted for momentum, chain reach and years run without a token. Click any row for the arithmetic and the farm plan.',
      }),
      el('div', { class: 'cards' },
        el('div', { class: 'card' }, el('div', { class: 'k', text: 'Ranked pre-token' }), el('div', { class: 'v', text: String(DATA.board_size) }), el('div', { class: 's', text: DATA.watchlist_size + ' watchlist + ' + DATA.early_size + ' early finds' })),
        el('div', { class: 'card' }, el('div', { class: 'k', text: 'Global peer multiple' }), el('div', { class: 'v', text: DATA.global_multiple.toFixed(3) + 'x' }), el('div', { class: 's', text: 'median mcap/TVL of ' + DATA.global_sample + ' live tokens' })),
        el('div', { class: 'card' }, el('div', { class: 'k', text: 'Combined implied value' }), el('div', { class: 'v', text: fmtUsd(totalImplied) }), el('div', { class: 's', text: 'if every one launched at peer prices' })),
        el('div', { class: 'card' }, el('div', { class: 'k', text: 'Watchlist floor' }), el('div', { class: 'v', text: fmtUsd(DATA.floor_usd) }), el('div', { class: 's', text: 'TVL floor of the snapshot watchlist' }))),
      el('div', { class: 'modelbox' },
        el('h2', { text: 'The model — ' + DATA.model_version + ', stated in full' }),
        el('p', null, el('code', { text: 'implied = TVL x peer multiple x growth x reach x maturity' })),
        el('p', {
          class: 'fine',
          text: 'Peer multiple: the median market-cap/TVL of live-token protocols in the same category (ratios winsorised to [0.01, 3]), shrunk toward the global median by sample size; categories with fewer than ' + M.min_category_sample + ' live peers use the global median. Growth: 1 + clamp(7d TVL change, -50%, +100%) x 0.5. Reach: 1 + 0.02 per extra chain, up to 15. Maturity: 0.70 + 0.30 x age in days / 1460. Live-token protocols are never ranked — they are the evidence, shown below. An implied value is this entry\u2019s own claim about a hypothetical launch, not a prediction that a token will exist.',
        })),
      el('div', { class: 'controls' },
        el('label', null, 'Search', search),
        el('label', null, 'Category', catSel),
        el('label', null, 'Chain', chainSel),
        el('label', { class: 'check' },
          el('input', {
            type: 'checkbox', checked: state.watchOnly ? 'checked' : null,
            onchange: function () { state.watchOnly = !state.watchOnly; render(); },
          }),
          'Watchlist only'),
        el('span', { class: 'count', text: rows.length + ' of ' + DATA.board_size + ' shown' })),
      renderBoard(rows),
      renderDetail(),
      el('section', { class: 'section' },
        el('h2', { text: 'The evidence: live tokens' }),
        el('p', { class: 'fine', text: 'These protocols already trade. The radar does not rank them; it measures them. Their market-cap/TVL ratios are the peer multiples above.' }),
        renderLive()),
      el('section', { class: 'section' },
        el('h2', { text: 'Peer multiples by category' }),
        el('p', { class: 'fine', text: 'Raw medians are shrunk toward the global median (' + DATA.global_multiple.toFixed(3) + 'x) so a category with three wild peers cannot set a wild price.' }),
        renderPeers()),
      el('footer', {
        text: 'Data: the sealed snapshot in the competition kit (DefiLlama protocol list, fetched once, as of ' + DATA.as_of + '). This page runs fully offline; every figure on it is recomputed from that snapshot by the model stated above. Nothing here is financial advice, and a protocol recording no token may never issue one.',
      }));
    app.setAttribute('aria-busy', 'false');
    if (state.selected) {
      var detail = document.querySelector('.detail');
      if (detail) detail.scrollIntoView({ block: 'nearest' });
    }
  }

  render();
})();
