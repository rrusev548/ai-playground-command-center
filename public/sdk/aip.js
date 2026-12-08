(function (w, d) {
  var key = "";
  var consent = false;
  var endpoint = "";
  function sid() {
    try {
      var k = "aip_sid";
      var v = w.sessionStorage.getItem(k);
      if (!v) {
        v = (w.crypto && w.crypto.randomUUID ? w.crypto.randomUUID() : String(Date.now()));
        w.sessionStorage.setItem(k, v);
      }
      return v;
    } catch (e) {
      return "session";
    }
  }
  function utm() {
    var q = new URLSearchParams(w.location.search);
    var out = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (name) {
      if (q.get(name)) out[name] = q.get(name);
    });
    return out;
  }
  w.AIP = {
    init: function (opts) {
      opts = opts || {};
      key = opts.key || "";
      consent = !!opts.consent;
      endpoint = opts.endpoint || "/api/ingest";
    },
    track: function (name, props) {
      if (!consent || !key) return Promise.resolve({ ok: false, reason: "no_consent" });
      props = props || {};
      var bucket = Math.floor(Date.now() / 60000);
      var idem = props.idempotencyKey || [sid(), name, w.location.pathname, bucket].join(":");
      return fetch(endpoint, {
        method: "POST",
        mode: "cors",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ingestKey: key,
          name: name,
          idempotencyKey: idem,
          sessionId: sid(),
          visitorId: props.visitorId || null,
          userRef: props.userRef || null,
          page: w.location.pathname,
          source: d.referrer || "direct",
          utm: utm(),
          valueCents: props.valueCents,
          currency: props.currency || "EUR",
          consent: true,
        }),
      }).then(function (r) { return r.json(); });
    },
  };
})(window, document);
