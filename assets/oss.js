/* Live npm download counts for the open-source cards (same numbers as lightcode.in).
   Uses npm's public downloads API, which allows browser requests. Counts are cached in
   sessionStorage for the visit; on any failure the badges stay hidden and the static text stays. */
(function () {
  var badges = document.querySelectorAll('[data-npm]');
  if (!badges.length || !window.fetch) return;
  var fmt = function (n) { return n.toLocaleString('en-US'); };
  var short = function (n) { return n >= 1000 ? (Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, '') + 'K+' : String(n); };
  var day = function (d) { return d.toISOString().slice(0, 10); };
  var end = new Date();
  var start = new Date(end.getTime() - 540 * 86400000); // npm allows up to 18 months per request

  function stats(pkg) {
    var key = 'npm-dl:' + pkg;
    try { var hit = JSON.parse(sessionStorage.getItem(key) || 'null'); if (hit) return Promise.resolve(hit); } catch (e) {}
    var get = function (range) {
      return fetch('https://api.npmjs.org/downloads/point/' + range + '/' + pkg).then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (j) { return Number(j.downloads) || 0; });
    };
    return Promise.all([get(day(start) + ':' + day(end)), get('last-week')]).then(function (v) {
      var s = { total: v[0], week: v[1] };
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
      b.textContent = fmt(s.total) + ' downloads';
      if (s.week && s.week < s.total) b.title = '+' + fmt(s.week) + ' in the last 7 days';
      b.hidden = false;
    });
    var label = document.querySelector('[data-npm-total]');
    if (label && ok === names.length && total > 0) label.textContent = names.length + ' npm packages · ' + short(total) + ' downloads';
  });
})();
