/* Cookie-free visit counter for hanif-2000.github.io, reported to the LightCode analytics
   dashboard. Sends the page path, referring site and utm tags; no cookies, no storage of IPs,
   and nothing at all when Do Not Track / Global Privacy Control is on. */
(function () {
  var ENDPOINT = 'https://lightcode.in/api/track';
  try {
    if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return;
    if (!/(^|\.)hanif-2000\.github\.io$/.test(location.hostname)) return; // not on local previews
  } catch (e) { return; }

  function send(body) {
    body.site = 'portfolio';
    var data = JSON.stringify(body);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([data], { type: 'text/plain' }))) return;
      fetch(ENDPOINT, { method: 'POST', body: data, keepalive: true, mode: 'no-cors' }).catch(function () {});
    } catch (e) { /* never break the page */ }
  }

  var q = new URLSearchParams(location.search);
  send({
    path: location.pathname,
    ref: document.referrer,
    utm_source: q.get('utm_source') || q.get('ref') || '',
    utm_medium: q.get('utm_medium') || '',
    utm_campaign: q.get('utm_campaign') || ''
  });

  // Clicks on links that leave the site (store, GitHub, npm, Upwork, email…) and [data-track] elements.
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('a,button,[data-track]') : null;
    if (!el) return;
    var named = el.closest('[data-track]');
    var name = named ? named.getAttribute('data-track') : '';
    var href = el.tagName === 'A' ? el.href : '';
    var outbound = false;
    try { outbound = !!href && (/^(mailto|tel):/.test(href) || new URL(href).host !== location.host); } catch (e2) {}
    if (!name && !outbound) return;
    send({ type: 'event', name: name || 'outbound', target: outbound ? href : '', path: location.pathname });
  }, true);
})();
