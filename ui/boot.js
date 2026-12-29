(function () {
  var H = window.HM, S = H.S, stage = document.getElementById("stage"), fx = document.getElementById("fx");
  var cur = null, page = null, busy = false, homeX = null, movedX = null;
  var DOCK = [120, 264], OPEN = [224, 328];

  function mount() {
    stage.innerHTML = "";
    stage.className = page ? "zoom" : "";
    var root = H.el("div", page ? "heist" : "dock");
    stage.appendChild(root);
    cur = page ? H.skins.heist(root, page) : H.dock(root);
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function bounds(size, extra) {
    var a = { id: "deck", width: size[0], height: size[1], persist: true };
    for (var k in extra) a[k] = extra[k];
    return H.call("panel.setBounds", a, true);
  }
  /* 贴右边时往左让，回主页再放回去；期间被手动拖过就不动它 */
  function place(open) {
    return H.call("panel.getBounds", { id: "deck" }, true).then(function (b) {
      if (!b || typeof b.x !== "number") return bounds(open ? OPEN : DOCK);
      if (open) {
        var max = b.viewportWidth - OPEN[0] - 4;
        if (b.x > max && max > 0) { homeX = b.x; movedX = max; return bounds(OPEN, { x: max, y: b.y }); }
        homeX = null; return bounds(OPEN);
      }
      if (homeX !== null && Math.abs(b.x - movedX) < 4) { var x = homeX; homeX = null; return bounds(DOCK, { x: x, y: b.y }); }
      return bounds(DOCK);
    });
  }
  /* 停在哪一页记下来：面板被收成小球、网页重建之后还回到这里 */
  H.setPage = function (p) { page = p; S.cfg.page = p; H.saveCfg(); };

  // 入场的分镜从入口本身展开，用百分比保持面板变宽时的位置。
  function go(next, target) {
    if (busy) return;
    busy = true;
    var r = target && target.getBoundingClientRect();
    fx.style.setProperty("--cx", r ? (r.x + r.width / 2) / innerWidth * 100 + "%" : "50%");
    fx.style.setProperty("--cy", r ? (r.y + r.height / 2) / innerHeight * 100 + "%" : "50%");
    fx.innerHTML = '<div class="wipe"><div class="frame"><b>' + H.ransom(next ? H.TITLE[next] : "主页") + '</b></div></div>';
    wait(135).then(function () { cur = null; stage.innerHTML = ""; H.setPage(next); return place(!!next); })
      .then(function () { return wait(130); })
      .then(function () { mount(); fx.className = "out"; return wait(145); })
      .then(function () { fx.innerHTML = ""; fx.className = ""; busy = false; });
  }
  H.open = go;
  H.close = function () { go(null, stage.querySelector(".hs-back")); };

  // 动画只锁定换页。已经挂载的页面仍需接收数据，未挂载时由 mount 读取最新状态。
  H.subs.push(function (k) { if (cur) cur.update(k); });

  var rt;
  window.addEventListener("resize", function () {
    clearTimeout(rt);
    rt = setTimeout(function () { if (!busy && page && !stage.querySelector("[data-busy]")) mount(); }, 160);
  });

  setInterval(function () {
    if (!S.timer.end) return;
    if (H.timeLeft() <= 0) H.finishTimer();
    else H.emit("time");
  }, 1000);

  var switched = false;
  function get(k) {
    return H.call("store.get", { key: k }, true).then(function (r) {
      try { return r && r.value ? JSON.parse(r.value) : null; } catch (e) { return null; }
    });
  }
  Promise.all([get("cfg"), get("timer"), get("seen")]).then(function (r) {
    var c = r[0];
    // 仅迁移旧版的默认排列。用户手排以及新版主动调回的顺序均保留。
    if (c && Array.isArray(c.order)) {
      var legacy = !c.layout && c.order.join(",") === "color,brush,layer,view,keys,time";
      if (!legacy) S.cfg.order = c.order;
      S.cfg.off = c.off || [];
      S.cfg.page = c.page || null;
    }
    page = S.cfg.page && (H.TITLE[S.cfg.page] || S.cfg.page === "_edit") ? S.cfg.page : null;
    if (!switched && r[1] && r[1].end > Date.now()) S.timer = r[1];
    /* 开场预告信：隔了十分钟以上才放，免得每次展开小球都看一遍 */
    var intro = !(r[2] > Date.now() - 600000);
    H.call("store.set", { key: "seen", value: JSON.stringify(Date.now()) }, true);
    if (intro) { busy = true; fx.innerHTML = '<div class="act"><div class="frame"><b>' + H.ransom("预告") + "</b></div></div>"; }
    bounds(page ? OPEN : DOCK).then(function () { return wait(260); }).then(function () {
      mount();
      H.loadBrush(); H.loadColor(); H.loadLayers(); H.loadView(); H.loadOther();
      if (intro) wait(260).then(function () { fx.innerHTML = ""; busy = false; });
    });
  });

  var lt;
  window.reverie.on("*", function (p) {
    var t = (p && p.type) || "";
    if (t === "document.opened" || t === "document.closed") {
      switched = true;
      S.timer = { end: 0, total: 0 };
      H.emit("time");
    }
    if (/^brush\./.test(t)) H.loadBrush();
    else if (t === "color.changed") H.loadColor();
    else if (/^layer/.test(t) || /history|document/.test(t)) { clearTimeout(lt); lt = setTimeout(H.loadLayers, 250); }
    else if (t === "viewport.changed") H.loadView();
    else if (/^tool\./.test(t)) H.loadOther();
  });
})();
