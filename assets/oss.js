/* Live npm download counts for the open-source cards (same numbers as lightcode.in).
   Uses npm's public downloads API, which allows browser requests. Counts are cached in
   sessionStorage for the visit; on any failure the badges stay hidden and the static text stays. */
(function () {
  // Translated pages set window.I18N (scripts/build_i18n.py); English is the fallback.
  var T = function (k) { return (window.I18N && window.I18N[k]) || k; };
  var badges = document.querySelectorAll('[data-npm]');
  if (!badges.length || !window.fetch) return;
  var fmt = function (n) { return n.toLocaleString('en-US'); };
  var short = function (n) { return n >= 1000 ? (Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, '') + 'K+' : String(n); };
  var day = function (d) { return d.toISOString().slice(0, 10); };
  var end = new Date();
  // All-time totals: count from before the first package was published (26 Nov 2026).
  // npm allows at most 18 months per request, so longer spans are summed in chunks.
  var FIRST = new Date('2026-11-01T00:00:00Z'), SPAN = 540 * 86400000;

  function stats(pkg) {
    var key = 'npm-dl2:' + pkg;
    try { var hit = JSON.parse(sessionStorage.getItem(key) || 'null'); if (hit) return Promise.resolve(hit); } catch (e) {}
    var get = function (range) {
      return fetch('https://api.npmjs.org/downloads/point/' + range + '/' + pkg).then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (j) { return Number(j.downloads) || 0; });
    };
    var ranges = [];
    for (var a = FIRST.getTime(); a <= end.getTime(); a += SPAN + 86400000) {
      ranges.push(day(new Date(a)) + ':' + day(new Date(Math.min(a + SPAN, end.getTime()))));
    }
    return Promise.all(ranges.map(get).concat([get('last-week')])).then(function (v) {
      var week = v.pop(), total = v.reduce(function (x, y) { return x + y; }, 0);
      var s = { total: total, week: week };
      try { sessionStorage.setItem(key, JSON.stringify(s)); } catch (e) {}
      return s;
    });
  }

  var names = [];
  badges.forEach(function (b) { var n = b.getAttribute('data-npm'); if (/^[a-z0-9][a-z0-9._-]*$/.test(n) && names.indexOf(n) < 0) names.push(n); });
  Promise.all(names.map(function (n) { return stats(n).catch(function () { return null; }); })).then(function (all) {
    var by = {}, total = 0, ok = 0;
    names.forEach(function (n, i) { if (all[i]) { by[n] = all[i]; total += all[i].total; ok++; } });
    badges.forEach(function (b) {
      var s = by[b.getAttribute('data-npm')];
      if (!s || !s.total) return;
      b.innerHTML = '<span class="oss-dl-icon" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg></span>' +
        '<span class="oss-dl-text"><span class="oss-dl-num">' + fmt(s.total) + '</span><span class="oss-dl-label">' + T('downloads') + '</span></span>';
      b.setAttribute('aria-label', T('{n} npm downloads').replace('{n}', fmt(s.total)));
      if (s.week && s.week < s.total) b.title = T('+{n} in the last 7 days').replace('{n}', fmt(s.week));
      b.hidden = false;
    });
    var label = document.querySelector('[data-npm-total]');
    if (label && ok === names.length && total > 0) label.textContent = T('{n} npm packages · {d} downloads').replace('{n}', names.length).replace('{d}', short(total));
  });
})();
