/* 数据层，只管读写宿主，不画任何东西 */
(function () {
  "use strict";
  var H = window.HM = { skins: {}, subs: [] };
  H.TITLE = { color: "调色", brush: "凶器", layer: "图层", view: "视角", keys: "手段", time: "期限" };
  /* 剪报字：一个字一张纸片 */
  H.ransom = function (w) { return w.split("").map(function (c, i) { return '<em class="k' + i % 2 + '" style="--i:' + i + '">' + c + "</em>"; }).join(""); };
  var S = H.S = {
    brush: { size: 24, opacity: 1, flow: 1, isEraser: false },
    color: "#2F6F8F", recent: [], layers: [], tool: "brush",
    view: { zoom: 1, rotationDeg: 0, flipX: false },
    stab: 0, timer: { end: 0, total: 0 },
    cfg: { layout: 2, page: null, order: ["color", "layer", "view", "brush", "keys", "time"], off: [] }
  };
  H.MODS = { color: ["色", "COLOR"], brush: ["笔", "BRUSH"], layer: ["层", "LAYER"], view: ["镜", "VIEW"], keys: ["键", "KEYS"], time: ["时", "TIMER"] };

  H.emit = function (k) { H.subs.forEach(function (f) { f(k); }); };

  var lastErr = "", toastT;
  H.toast = function (m) {
    var t = document.getElementById("toast");
    t.textContent = m; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("on"); }, 2200);
  };
  function explain(e) {
    if (/permission denied/.test(e)) return "没有权限：到插件详情里打开高危权限（" + e.split(": ")[1] + "）";
    if (/locked/.test(e)) return "这个图层锁住了";
    return "没执行成功：" + e;
  }
  function failed(e, quiet) {
    e = String(e || "无响应");
    if (!quiet && e !== lastErr) {
      lastErr = e; H.toast(explain(e)); setTimeout(function () { lastErr = ""; }, 2500);
    }
    return null;
  }
  H.call = function (method, args, quiet) {
    try {
      return window.reverie.invokeAsync(method, args || {}).then(function (r) {
        if (!r || !r.ok) return failed(r && r.error, quiet);
        return r.value === undefined || r.value === null ? true : r.value;
      }, function (e) { return failed(e, quiet); });
    } catch (e) { return Promise.resolve(failed(e, quiet)); }
  };

  // 同一属性只发一个请求，拖动中只保留最新值。失败先回退，再向宿主核对。
  var writes = {}, changed = {}, serial = 0;
  function edit(obj, key, value, event, method, args, reload) {
    var w = writes[key];
    if (!w) w = writes[key] = { confirmed: obj[key] };
    obj[key] = value;
    w.pending = { value: value, args: args };
    H.emit(event);
    if (w.sending) return;
    function send() {
      var item = w.pending;
      w.pending = null; w.sending = true;
      H.call(method, item.args).then(function (r) {
        if (r !== null) w.confirmed = item.value;
        if (w.pending) return send();
        delete writes[key];
        changed[key] = ++serial;
        if (r === null) {
          obj[key] = w.confirmed;
          H.emit(event);
          reload();
        }
      });
    }
    send();
  }
  // 读请求可能晚于下一次操作返回。逐项合并，避免笔径回读覆盖正在调整的浓度。
  function merge(obj, values, request) {
    Object.keys(values).forEach(function (key) {
      if (writes[key] || changed[key] > request || values[key] === undefined) return;
      obj[key] = values[key]; changed[key] = request;
    });
  }

  H.clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  /* 笔径用对数刻度，小笔号更好调 */
  H.SMIN = 1; H.SMAX = 500;
  H.sizeToT = function (s) { return H.clamp(Math.log(s / H.SMIN) / Math.log(H.SMAX / H.SMIN), 0, 1); };
  H.tToSize = function (t) { var v = H.SMIN * Math.pow(H.SMAX / H.SMIN, H.clamp(t, 0, 1)); return v < 10 ? Math.round(v * 10) / 10 : Math.round(v); };

  H.hsv2hex = function (h, s, v) {
    function f(n) { var k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }
    return "#" + [f(5), f(3), f(1)].map(function (x) { return ("0" + Math.round(x * 255).toString(16)).slice(-2); }).join("").toUpperCase();
  };
  H.hex2hsv = function (hex) {
    var n = parseInt(hex.slice(-6), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var v = Math.max(r, g, b), d = v - Math.min(r, g, b), h = 0;
    if (d) h = v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, v ? d / v : 0, v];
  };

  H.setSize = function (v) {
    edit(S.brush, "size", v, "brush", "brush.setSize", { size: v }, H.loadBrush);
  };
  H.setOpacity = function (v) {
    v = H.clamp(v, 0, 1);
    edit(S.brush, "opacity", v, "brush", "brush.setOpacity", { opacity: v }, H.loadBrush);
  };
  H.setFlow = function (v) {
    v = H.clamp(v, 0, 1);
    edit(S.brush, "flow", v, "brush", "brush.setFlow", { flow: v }, H.loadBrush);
  };
  H.setColor = function (hex) {
    edit(S, "color", hex, "color", "colors.set", { color: hex }, H.loadColor);
  };
  H.setStab = function (v) {
    v = H.clamp(v, 0, 1);
    edit(S, "stab", v, "stab", "tool.options.set", { section: "stabilizer", amount: v }, H.loadOther);
  };
  H.setRot = function (d) {
    d = Math.round(d);
    edit(S.view, "rotationDeg", d, "view", "canvas.setRotation", { deg: d }, H.loadView);
  };
  H.setZoom = function (z) {
    z = H.clamp(z, 0.05, 64);
    edit(S.view, "zoom", z, "view", "canvas.zoomTo", { zoom: z }, H.loadView);
  };
  H.mirror = function () {
    var flip = !S.view.flipX;
    edit(S.view, "flipX", flip, "view", "canvas.setMirror", { mirror: flip }, H.loadView);
  };

  H.undo = function () { return H.call("shortcut.run", { id: "undo" }); };
  H.redo = function () { return H.call("shortcut.run", { id: "redo" }); };
  H.tool = function (id) { H.call("tool.select", { tool: id }).then(function (r) { if (r) { S.tool = id; H.emit("tool"); } }); };

  // 图层索引只在当前快照内有效。事件到达就作废旧行和未完成的读取。
  var revision = 0, documentId = 0, refreshTimer, reading = null, writing = false;
  var cache = new Map(), activeThumbs = 0, waiting = new Map(), pending = new Map();
  function rows(v) {
    return Array.isArray(v) ? v : v && Array.isArray(v.layers) ? v.layers : null;
  }
  function invalidate() {
    revision++;
    S.layersBusy = true;
    waiting.clear();
    H.emit("layerBusy");
  }
  H.layersChanged = function (event) {
    if (event === "document.opened" || event === "document.closed") {
      documentId++;
      S.layers = [];
      cache.clear();
      H.emit("layer");
    } else if (event === "history.changed" || event === "document.saved") {
      cache.clear();
    } else if (event === "layers.changed") {
      // 作画也可能触发变更。只丢弃当前层，其他层按 UUID 复用。
      S.layers.forEach(function (l) { if (l.current) cache.delete(l.uuid); });
    }
    invalidate();
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(H.loadLayers, 50);
  };
  H.loadLayers = function () {
    clearTimeout(refreshTimer);
    if (reading && reading.rev === revision) return reading.promise;
    var req = reading = { rev: revision };
    req.promise = H.call("layers.list", {}, true).then(function (v) {
      if (reading !== req) return;
      reading = null;
      if (req.rev !== revision) return;
      var list = rows(v);
      S.layers = list ? list.slice().reverse() : [];
      S.layersBusy = false;
      H.emit("layer");
    });
    return req.promise;
  };

  function mutate(method, target) {
    if (writing || S.layersBusy || (!target && method !== "layers.create")) return;
    if (target && (!target.uuid || S.layers.indexOf(target) < 0)) return;
    var rev = revision, doc = documentId;
    writing = true;
    // 不用旧行上的 index。预检期间若收到新事件，丢弃这次操作。
    var action = target ? H.call("layers.list", {}).then(function (v) {
      if (rev !== revision) return;
      var found = (rows(v) || []).filter(function (l) { return l.uuid === target.uuid; });
      if (found.length !== 1 || !Number.isInteger(found[0].index) || found[0].index < 0) return;
      var fresh = found[0], args = { index: fresh.index };
      if (method === "layers.duplicate" && !fresh.current) return;
      if (method === "layers.setVisible") args.visible = !fresh.visible;
      return H.call(method, args);
    }) : H.call(method, {});
    return action.then(function () {
      writing = false;
      if (doc !== documentId) return;
      if (rev !== revision && !S.layersBusy) return;
      if (rev === revision) invalidate();
      return H.loadLayers();
    });
  }
  H.layerActivate = function (l) { return mutate("layers.setActive", l); };
  H.layerEye = function (l) { return mutate("layers.setVisible", l); };
  H.layerNew = function () { return mutate("layers.create"); };
  H.layerDup = function () {
    var c = S.layers.find(function (l) { return l.current; });
    if (c) return mutate("layers.duplicate", c);
  };

  function paint(canvas, t) {
    canvas.width = t.width; canvas.height = t.height;
    var raw = atob(t.data), img = canvas.getContext("2d").createImageData(t.width, t.height), d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var a = raw.charCodeAt(i + 3);
      for (var c = 0; c < 3; c++) d[i + c] = a ? Math.min(255, raw.charCodeAt(i + c) * 255 / a) : 0;
      d[i + 3] = a;
    }
    canvas.getContext("2d").putImageData(img, 0, 0);
    canvas.loaded = true;
  }

  // 滚动后只保留当前视口的队列。同时最多两次桥接调用，缓存最多 48 张。
  function startThumb(job) {
    var key = job.layer.uuid;
    pending.set(key, job);
    activeThumbs++;
    H.call("layers.thumbnail", { index: job.layer.index, maxSize: 72 }, true).then(function (t) {
      if (job.rev !== revision || !t || !t.data) return;
      if (cache.size >= 48) cache.delete(cache.keys().next().value);
      cache.set(key, t);
      if (job.canvas.isConnected) paint(job.canvas, t);
    }).finally(function () {
      pending.delete(key);
      activeThumbs--;
      pump();
    });
  }
  function pump() {
    if (S.layersBusy) return;
    waiting.forEach(function (job, key) {
      if (activeThumbs >= 2 || pending.has(key)) return;
      waiting.delete(key);
      if (job.rev === revision && job.canvas.isConnected) startThumb(job);
    });
  }
  H.visibleThumbs = function (stack) {
    if (S.layersBusy || !stack.isConnected) return;
    var bounds = stack.getBoundingClientRect();
    waiting.clear();
    // 从首个相交的行开始，滚动到底部也不逐行测量整个文档。
    var lo = 0, hi = stack.children.length;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (stack.children[mid].getBoundingClientRect().bottom <= bounds.top) lo = mid + 1;
      else hi = mid;
    }
    for (var i = lo; i < stack.children.length; i++) {
      var row = stack.children[i], r = row.getBoundingClientRect();
      if (r.top >= bounds.bottom) break;
      if (r.bottom <= bounds.top) continue;
      var l = row.layer, key = l.uuid, canvas = row.querySelector("canvas");
      if (!key || canvas.loaded) continue;
      var t = cache.get(key), job = pending.get(key);
      if (t) paint(canvas, t);
      else if (job && job.rev === revision) job.canvas = canvas;
      else waiting.set(key, { layer: l, canvas: canvas, rev: revision });
    }
    pump();
  };

  // 这两次短调用同步完成，避免收起面板销毁网页时只保存了计时却没有安排任务。
  function timerCall(method, args) {
    try {
      var r = window.reverie.invoke(method, args);
      if (r && r.ok) return r;
      return failed(r && r.error);
    } catch (e) { return failed(e); }
  }
  H.startTimer = function (min) {
    var total = min * 60000, now = Date.now();
    var t = { end: now + total, total: total, step: 1, next: now + 2500 };
    if (!timerCall("store.set", { key: "timer", value: JSON.stringify(t) })) return;
    S.timer = t;
    if (!timerCall("jobs.afterScript", { delayMs: 500, entry: "timerTick", args: { token: t.end, step: t.step } })) {
      t.next = 0;
      timerCall("store.set", { key: "timer", value: JSON.stringify(t) });
      H.toast("后台计时未能启动，请保持面板展开。");
    }
    H.emit("time");
  };
  H.stopTimer = function () {
    if (!timerCall("store.set", { key: "timer", value: "" })) return;
    S.timer = { end: 0, total: 0 };
    H.call("panel.setStatus", { id: "deck", clear: true }, true);
    H.emit("time");
  };
  H.finishTimer = function () {
    // 后台通常会先清除记录并提醒。只在任务丢失、相同记录仍在时补发。
    var end = S.timer.end;
    S.timer = { end: 0, total: 0 };
    H.emit("time");
    setTimeout(function () {
      if (S.timer.end) return;
      var r = timerCall("store.get", { key: "timer" });
      if (!r || !r.value || !r.value.value) return;
      var t;
      try { t = JSON.parse(r.value.value); } catch (e) { return; }
      if (t && t.end === end) { H.stopTimer(); H.toast("时间到。起来活动一下手腕。"); }
    }, 1200);
  };
  H.timeLeft = function () { return Math.max(0, S.timer.end - Date.now()); };
  H.clock = function (ms) { var s = Math.ceil(ms / 1000); return ("0" + Math.floor(s / 60)).slice(-2) + ":" + ("0" + s % 60).slice(-2); };

  H.saveCfg = function () { H.call("store.set", { key: "cfg", value: JSON.stringify(S.cfg) }, true); };
  H.mods = function () { return S.cfg.order.filter(function (m) { return S.cfg.off.indexOf(m) < 0; }); };
  H.toggleMod = function (m) {
    var i = S.cfg.off.indexOf(m);
    if (i >= 0) S.cfg.off.splice(i, 1);
    else if (H.mods().length > 1) S.cfg.off.push(m);
    else return H.toast("至少留一个模块");
    H.saveCfg(); H.emit("cfg");
  };
  H.moveMod = function (m, d) {
    var o = S.cfg.order, i = o.indexOf(m), j = (i + d + o.length) % o.length;
    o.splice(i, 1); o.splice(j, 0, m);
    H.saveCfg(); H.emit("cfg");
  };

  H.loadBrush = function () {
    var request = ++serial;
    return H.call("brush.engine.get", {}, true).then(function (b) {
      if (!b) return;
      merge(S.brush, { size: b.size, opacity: b.opacity, flow: b.flow, isEraser: b.isEraser }, request); H.emit("brush");
    });
  };
  H.loadColor = function () {
    var request = ++serial;
    return H.call("colors.current", {}, true).then(function (c) {
      if (c && c.foreground) merge(S, { color: "#" + c.foreground.slice(-6).toUpperCase() }, request);
      return H.call("colors.recent", {}, true);
    }).then(function (r) {
      if (r && r.colors) S.recent = r.colors.map(function (x) { return "#" + String(x).slice(-6).toUpperCase(); });
      H.emit("color");
    });
  };
  H.loadView = function () {
    var request = ++serial;
    return H.call("view.get", {}, true).then(function (v) {
      if (!v) return;
      merge(S.view, { zoom: v.zoom, rotationDeg: v.rotationDeg, flipX: v.flipX }, request); H.emit("view");
    });
  };
  H.loadOther = function () {
    var request = ++serial;
    H.call("tool.current", {}, true).then(function (t) { if (t) { S.tool = t.isEraser ? "eraser" : t.tool; H.emit("tool"); } });
    H.call("tool.options.get", { section: "stabilizer" }, true).then(function (v) {
      if (!v) return;
      var s = v.stabilizer || v;
      if (typeof s.amount === "number") { merge(S, { stab: s.amount }, request); H.emit("stab"); }
    });
  };

  /* 通用拖动手势：版式自己决定坐标怎么换算成数值 */
  H.drag = function (el, on) {
    el.classList.add("drag");
    var id = null, start;
    function info(e) {
      var r = el.getBoundingClientRect();
      return { target: e.target, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height, dx: e.clientX - start[0], dy: e.clientY - start[1] };
    }
    el.addEventListener("pointerdown", function (e) {
      id = e.pointerId; start = [e.clientX, e.clientY]; el.dataset.busy = "1";
      try { el.setPointerCapture(id); } catch (x) {}
      on("down", info(e));
    });
    el.addEventListener("pointermove", function (e) { if (e.pointerId === id) on("move", info(e)); });
    function up(e) { if (e.pointerId === id) { id = null; delete el.dataset.busy; on("up", info(e)); } }
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  };

  H.el = function (tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };
  H.esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  H.tap = function (el, fn) { el.addEventListener("click", function (e) { e.stopPropagation(); fn(); }); return el; };
  H.fit = function (cv, w, h) {
    var d = window.devicePixelRatio || 1;
    cv.width = w * d; cv.height = h * d; cv.style.width = w + "px"; cv.style.height = h + "px";
    var g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); return g;
  };
})();
