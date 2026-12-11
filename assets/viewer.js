(function () {
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function scalar(v) {
    if (v === null) return el("span", "json-null", "null");
    if (typeof v === "string") return el("span", "json-string", JSON.stringify(v));
    if (typeof v === "number") return el("span", "json-number", String(v));
    if (typeof v === "boolean") return el("span", "json-boolean", String(v));
    return el("span", "", String(v));
  }

  function label(key) {
    var f = document.createDocumentFragment();
    if (key != null) {
      f.appendChild(el("span", "json-key", typeof key === "number" ? String(key) : key));
      f.appendChild(document.createTextNode(": "));
    }
    return f;
  }

  function node(key, v, depth, openDepth) {
    var isObj = v !== null && typeof v === "object";
    if (!isObj) {
      var row = el("div", "json-row");
      row.appendChild(label(key));
      row.appendChild(scalar(v));
      return row;
    }
    var isArr = Array.isArray(v);
    var keys = isArr ? v.map(function (_, i) { return i; }) : Object.keys(v);
    var d = el("details");
    if (depth < openDepth) d.open = true;
    var s = el("summary");
    s.appendChild(label(key));
    s.appendChild(el("span", "json-meta", isArr ? "[" + keys.length + " items]" : "{" + keys.length + " keys}"));
    d.appendChild(s);
    var filled = false;
    function fill() {
      if (filled) return;
      filled = true;
      keys.forEach(function (k) { d.appendChild(node(k, v[k], depth + 1, openDepth)); });
    }
    if (d.open) fill();
    d.addEventListener("toggle", fill);
    return d;
  }

  window.renderJSON = function (value, opts) {
    opts = opts || {};
    var root = el("div", "json-view");
    if (typeof value === "string") {
      try { value = JSON.parse(value); } catch (e) {}
    }
    root.appendChild(node(null, value, 0, opts.openDepth == null ? 1 : opts.openDepth));
    return root;
  };

  window.renderCode = function (text, opts) {
    opts = opts || {};
    var trimmed = (text || "").trim();
    if (/^[\[{]/.test(trimmed)) {
      try { return window.renderJSON(JSON.parse(trimmed), opts); } catch (e) {}
    }
    var pre = el("pre");
    pre.appendChild(el("code", "", text));
    return pre;
  };

  function enhance() {
    document.querySelectorAll("pre[data-json], script[type='application/json'][data-view]").forEach(function (n) {
      var view = window.renderJSON(n.textContent, { openDepth: Number(n.getAttribute("data-open") || 1) });
      n.replaceWith(view);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enhance);
  else enhance();
})();
