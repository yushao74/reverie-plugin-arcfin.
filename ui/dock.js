/* 主页窄条：画画时手边要的东西 */
(function () {
  var H = HM, S = H.S, el = H.el, tap = H.tap;
  H.dock = function (root) {
    root.innerHTML = '<div class="top"><button class="chip" aria-label="调色" data-chip></button><div class="read" data-size title="上下拖动调整笔径"><b data-num></b><i>PX</i></div></div>' +
      '<div class="ur"><button data-u aria-label="撤回">' + H.mark("undo") + '撤回</button><button data-r aria-label="重来">' + H.mark("redo") + '重来</button></div>' +
      '<div class="index"><div class="mods" data-mods></div></div><button class="card" data-card></button>';
    var q = function (s) { return root.querySelector(s); };
    var num = q("[data-num]"), chip = q("[data-chip]"), card = q("[data-card]"), s0;
    tap(chip, function () { H.open("color", chip); });
    /* 笔径数字上下拖就能改，不用展开 */
    H.drag(q("[data-size]"), function (p, e) {
      if (p === "down") s0 = H.sizeToT(S.brush.size);
      if (p === "move") H.setSize(H.tToSize(s0 - e.dy / 260));
    });
    tap(q("[data-u]"), H.undo);
    tap(q("[data-r]"), H.redo);
    var list = q("[data-mods]");
    var modules = H.mods();
    list.dataset.count = modules.length;
    modules.forEach(function (m, i) {
      var b = el("button", i === 0 ? "lead" : i < 3 ? "main" : "aux", "<span>" + H.ransom(H.TITLE[m]) + "</span>");
      b.setAttribute("aria-label", H.TITLE[m]);
      if (i === 0) {
        b.querySelector(".k0").dataset.glyph = H.TITLE[m][0];
        b.querySelector(".k1").dataset.glyph = H.TITLE[m][1];
      } else b.dataset.slot = i;
      list.appendChild(tap(b, function () { H.open(m, b); }));
    });
    /* 底部卡片：计时中显示倒计时，否则显示当前图层 */
    tap(card, function () { H.open(S.timer.end ? "time" : "layer", card); });
    function update() {
      num.textContent = S.brush.size; chip.style.setProperty("--color", S.color);
      var l = S.layers.filter(function (x) { return x.current; })[0];
      card.innerHTML = S.timer.end ? H.mark("time") + "<b>" + H.clock(H.timeLeft()) + "</b>"
        : H.mark("layer") + '<span class="un">' + H.esc(l ? l.name : "—") + "</span>";
    }
    update();
    return { update: function (k) { if (k !== "cfg") update(); } };
  };
})();
