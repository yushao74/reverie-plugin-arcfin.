/* 一屏一个模块；主页是 dock.js 里的窄条 */
HM.skins.heist = function (root, only) {
  var H = HM, S = H.S, el = H.el, tap = H.tap, page = only, refresh = null;

  root.innerHTML = '<div class="hs-view"></div>';
  var view = root.firstChild;
  function go(p) {
    if (!p) return H.close();
    if (page === p) return;
    // 底部换页留在面板里，短分镜不挡住连续点按。
    var old = root.querySelector(".slash");
    if (old) old.remove();
    var cut = el("div", "slash");
    root.appendChild(cut);
    setTimeout(function () { cut.remove(); }, 210);
    page = p;
    H.setPage(p);
    render();
  }

  /* 阶梯斜条：按住划过去就调 */
  function stairs(label, get, set, fmt, toT, fromT) {
    var box = el("div", "hs-stair", '<div class="t"><span>' + label + '</span><b></b></div><div class="bars"></div>');
    var bars = box.querySelector(".bars"), N = label === "防抖" ? 12 : 23, out = box.querySelector("b");
    for (var i = 0; i < N; i++) { var s = el("i"); s.style.height = (7 + i * .87) + "px"; bars.appendChild(s); }
    H.drag(bars, function (p, e) { if (p !== "up") set(fromT(H.clamp(e.x / e.w, 0.0, 1))); });
    box.draw = function () {
      var ratio = toT(get()), lit = Math.round(ratio * N);
      bars.style.setProperty("--fill", ratio * 100 + "%");
      [].forEach.call(bars.children, function (c, i) { var index = label === "防抖" ? (i % 6) * 2 + Math.floor(i / 6) : i; c.className = index === lit - 1 ? "on edge" : index < lit ? "on" : ""; });
      out.textContent = fmt(get());
      out.dataset.unit = label === "笔径" ? "PX" : "%";
    };
    return box;
  }
  function id(x) { return x; }
  function pct(v) { return Math.round(v * 100); }

  var pages = {
    color: function (b) {
      var hsv = H.hex2hsv(S.color);
      b.innerHTML = '<div class="hs-burst"><canvas></canvas><canvas class="tip"></canvas><div class="core"><b></b></div></div><div class="hs-shards"></div>';
      var cv = b.querySelector("canvas"), shards = b.querySelector(".hs-shards");
      // 切口落在两块颜色之间。绘制和取色共用同一组位移。
      var shift = 13, rise = 14, squash = .855, slope = Math.tan(Math.PI / 8), step = Math.PI / 12;
      function wheel() {
        var base = H.fit(cv, 264, 200), tip = H.fit(b.querySelector(".tip"), 264, 200);
        var selected = Math.round(hsv[0] / 15) % 24;
        for (var i = 0; i < 24; i++) {
          var side = i >= 5 && i <= 16 ? -1 : 1;
          var a = i * step - Math.PI / 2, sel = i === selected;
          var r = [94,86,91,96,103,99,90,84,93,85,92,86][i % 12];
          var inner = sel ? 34 : i % 12 === 5 ? 49 : 54, g = sel ? tip : base;
          g.save();
          g.translate(132 + side * shift, 100 - side * rise);
          g.scale(1, squash);
          g.rotate(a);
          // 靠近切口的色片沿切线伸长，内缘保持足够宽。
          g.beginPath();
          g.moveTo(inner, -inner * .113);
          g.lineTo(sel ? Math.max(r,96) : r, -r * .123);
          g.lineTo((i % 12 === 4) ? 116 : sel ? 92 : r - 9, (i % 12 === 4) ? 14 : (r - 9) * .123);
          g.lineTo(inner, inner * .113);
          g.closePath();
          g.fillStyle = H.hsv2hex(i * 15, .89, .99);
          g.fill();
          // 断口两侧反转前后景，让色样从外缘穿进扇区。
          if (!sel && (i % 12 === 4 || i % 12 === 5)) {
            g.save();
            g.clip();
            g.fillStyle = S.color;
            g.beginPath();
            g.moveTo(46,-12); g.lineTo(69,2); g.lineTo(58,2); g.lineTo(79,19); g.lineTo(45,14);
            g.fill();
            g.globalCompositeOperation = "difference";
            g.fillStyle = "#fff";
            g.beginPath(); g.moveTo(50,-10); g.lineTo(73,6); g.lineTo(59,-2); g.fill();
            g.restore();
          }
          if (sel) {
            g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke();
            g.fillStyle = "#08080a";
            g.beginPath(); g.moveTo(45,-3.5); g.lineTo(56,0); g.lineTo(45,3.5); g.fill();
          }
          g.restore();
        }
      }
      function chips() {
        shards.innerHTML = "";
        [[.18, 1], [.42, .98], [.7, .95], [.95, .92], [1, .7], [.12, .78], [.35, .7], [.6, .66], [.85, .5], [1, .36], [.05, .97], [.08, .55], [.25, .4], [.4, .24], [.0, .06]].forEach(function (c) {
          var hex = H.hsv2hex(hsv[0], c[0], c[1]), s = el("button", hex === S.color ? "on" : "");
          s.style.background = hex; s.setAttribute("aria-label", hex);
          shards.appendChild(tap(s, function () { H.setColor(hex); }));
        });
      }
      function core() { b.querySelector(".core").style.setProperty("--swatch", S.color); var code = b.querySelector(".core b"); code.textContent = S.color.slice(1); code.dataset.code = S.color; }
      H.drag(cv.parentNode, function (p, e) {
        if (p === "down" && e.target.closest(".core")) { cv.tracking = false; return; }
        if (p === "up") return;
        var x = (e.x / e.w - .5) * 264, y = (e.y / e.h - .5) * 200;
        var side = y + x * slope * squash < 0 ? 1 : -1;
        x -= side * shift; y = (y + side * rise) / squash;
        var r = Math.hypot(x,y);
        if (p === "down") cv.tracking = r >= 37 && r < 120;
        if (!cv.tracking || r < 36) return;
        var sector = (Math.round(Math.atan2(x,-y) / step) + 24) % 24;
        hsv[0] = sector * 15;
        if (hsv[1] < .15) hsv[1] = .85; if (hsv[2] < .2) hsv[2] = .9;
        H.setColor(H.hsv2hex(hsv[0], hsv[1], hsv[2]));
      });
      return function () { var n = H.hex2hsv(S.color); if (n[1] > .03 && n[2] > .1) hsv = n; wheel(); chips(); core(); };
    },
    brush: function (b) {
      var rs = [
        stairs("笔径", function () { return S.brush.size; }, H.setSize, id, H.sizeToT, H.tToSize),
        stairs("浓度", function () { return S.brush.opacity; }, H.setOpacity, pct, id, id),
        stairs("流量", function () { return S.brush.flow; }, H.setFlow, pct, id, id),
        stairs("防抖", function () { return S.stab; }, H.setStab, pct, id, id)
      ];
      rs.forEach(function (r) { b.appendChild(r); });
      return function () { rs.forEach(function (r) { r.draw(); }); };
    },
    layer: function (b) {
      b.innerHTML = '<div class="hs-stack"></div><div class="hs-foot"><button data-n>' + H.mark("plus") + '再开一层</button><button data-d>分身</button></div>';
      var st = b.firstChild, frame;
      function showThumbs() {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(function () { H.visibleThumbs(st); });
      }
      st.addEventListener("scroll", showThumbs, { passive: true });
      tap(b.querySelector("[data-n]"), H.layerNew); tap(b.querySelector("[data-d]"), H.layerDup);
      return function () {
        var scroll = st.scrollTop;
        st.innerHTML = "";
        S.layers.forEach(function (l) {
          var c = el("div", "card" + (l.current ? " on" : "") + (l.visible ? "" : " off"),
            '<canvas></canvas><span class="un">' + H.esc(l.name) + '</span><button aria-label="' +
              (l.visible ? "藏" : "现") + '">' + H.mark("view") + '</button>');
          c.style.setProperty("--angle", [-6,5,-8,3,-4,7,-3,6][st.childElementCount % 8] + "deg");
          c.layer = l;
          tap(c.querySelector("button"), function () { H.layerEye(l); });
          st.appendChild(tap(c, function () { H.layerActivate(l); }));
        });
        st.scrollTop = scroll;
        st.setAttribute("aria-busy", !!S.layersBusy);
        showThumbs();
      };
    },
    view: function (b) {
      b.innerHTML = '<div class="hs-angle"><canvas class="dial"></canvas><i class="zero"></i><b></b><span>左右拖动</span></div><div class="hs-grid"></div>';
      var ang = b.querySelector(".hs-angle"), grid = b.querySelector(".hs-grid"), d0;
      // 两截标尺沿同一斜线错开，刻度在固定的指针下转动。
      var dial = ang.querySelector(".dial");
      function drawDial(deg) {
        var g = H.fit(dial, 280, 180);
        var rad = Math.PI / 180;
        // 只遮住中间的接缝，不遮住两边的刻度。
        g.fillStyle = "#08080a";
        g.beginPath(); g.ellipse(140,90,62,46,-Math.PI/8,0,2*Math.PI); g.fill();
        for (var side = 1; side >= -1; side -= 2) {
          g.save();
          g.translate(140 - 19 * side, 90);
          var start = side > 0 ? -112.5 : 67.5;
          g.beginPath();
          g.arc(0,0,85,(start-90)*rad,(start+90)*rad);
          g.fillStyle = "#08080a"; g.fill();
          // 轮廓只留两条不等长的弧。缺口内的刻度照常旋转。
          g.beginPath();
          g.arc(0,0,85,(start - 69)*rad,(start + (side > 0 ? 52 : 65))*rad);
          g.strokeStyle = "#fffefa"; g.lineWidth = 4; g.stroke();
          for (var i = 0; i < 360; i += 5) {
            var a = ((i + deg - start) % 360 + 360) % 360;
            if (a >= 180) continue;
            g.save();
            g.rotate((a + start)*rad);
            var major = i % 45 === 0;
            g.fillStyle = major || i % 15 === 0 ? "#fffefa" : "#a09fa5";
            if (!i) g.fillStyle = "#ee0924";
            var width = !i ? 10 : major ? 5 : i % 15 === 0 ? 2.5 : 1;
            g.fillRect(-width / 2,-80,width,major ? 16 : i%15 === 0 ? 12 : 7);
            g.restore();
          }
          g.restore();
        }
      }
      H.drag(ang, function (p, e) {
        if (p === "down") d0 = S.view.rotationDeg;
        if (p === "move") H.setRot(((d0 + e.dx * .8 + 540) % 360) - 180);
      });
      [["放大", function () { H.setZoom(S.view.zoom * 1.25); }], ["缩小", function () { H.setZoom(S.view.zoom / 1.25); }], ["反转!", H.mirror], ["归位", function () { H.setZoom(1); H.setRot(0); }]]
        .forEach(function (k,i) { grid.appendChild(tap(el("button", "", H.mark(["plus","minus","mirror","reset"][i]) + k[0]), k[1])); });
      var zoom = el("span", "read-zoom");
      grid.appendChild(zoom);
      return function () {
        var read = ang.querySelector("b");
        read.textContent = read.dataset.glyph = Math.round(S.view.rotationDeg) + "°";
        read.classList.toggle("long", read.textContent.length >= 5);
        read.classList.toggle("negative", read.textContent[0] === "-");
        drawDial(S.view.rotationDeg);
        zoom.textContent = Math.round(S.view.zoom * 100) + "%";
        grid.children[2].classList.toggle("on", S.view.flipX);
      };
    },
    keys: function (b) {
      var g = el("div", "hs-keys");
      [["撤回!", H.undo, "", "k0"], ["重来", H.redo, "", "k1"], ["画笔", function () { H.tool("brush"); }, "brush", "k2"], ["橡皮", function () { H.tool("eraser"); }, "eraser", "k3"], ["吸色", function () { H.tool("picker"); }, "picker", "k4"], ["填充", function () { H.tool("fill"); }, "fill", "k5"]]
        .forEach(function (k, i) { var x = el("button", k[3], H.mark(k[2] || (i ? "redo" : "undo")) + "<b>" + k[0] + "</b>"); x.dataset.t = k[2]; g.appendChild(tap(x, k[1])); });
      b.appendChild(g);
      return function () {
        [].forEach.call(g.children, function (x) {
          if (!x.dataset.t) return;
          var active = x.dataset.t === S.tool;
          x.classList.toggle("on", active);
          x.setAttribute("aria-pressed", active);
        });
      };
    },
    time: function (b) {
      b.innerHTML = '<div class="hs-count"><div class="ring"></div><b></b></div><div class="hs-foot"></div>';
      var f = b.querySelector(".hs-foot");
      [15, 25, 45].forEach(function (m) { f.appendChild(tap(el("button", "", "<strong>" + m + "</strong> 分"), function () { H.startTimer(m); })); });
      var cancel = el("button", "", "撤");
      cancel.setAttribute("aria-label","撤销计时");
      f.appendChild(tap(cancel, H.stopTimer));
      return function () {
        var left = H.timeLeft(), t = S.timer.end ? H.clock(left) : "00:00";
        // 表盘被数字切成两段，每段对应一半时间，避免进度在开口处停住。
        var ring = b.querySelector(".ring");
        var fraction = S.timer.end ? H.clamp(left / S.timer.total, 0, 1) : 1;
        f.lastChild.disabled = !S.timer.end;
        ring.style.setProperty("--upper", Math.max(0, fraction * 2 - 1) * 118 + "deg");
        ring.style.setProperty("--lower", Math.min(1, fraction * 2) * 118 + "deg");
        b.querySelector(".hs-count b").innerHTML = "<i>" + t.slice(0,2) + "</i><em>:</em><i>" + t.slice(3) + "</i>";
        [15,25,45].forEach(function (m,i) {
          f.children[i].classList.toggle("on", !!S.timer.end && S.timer.total === m*60000);
        });
      };
    }
  };
  var DEP = { color: ["color"], brush: ["brush", "stab"], layer: ["layer"], view: ["view"], keys: ["tool"], time: ["time"] };
  var TITLE = H.TITLE;

  function title(label, back) {
    return '<header class="hs-title"><button class="hs-back">' + H.mark("back") + back + '</button><h1>' + H.ransom(label) + '</h1></header>';
  }
  function render() {
    root.dataset.page = page;
    view.innerHTML = ""; refresh = null;
    view.classList.toggle("editing", page === "_edit");
    view.scrollTop = 0;
    if (page === "_edit") return edit();
    view.innerHTML = title(TITLE[page], "主页") + '<div class="hs-body ' + page + '"></div><nav class="hs-rail"></nav>';
    var head = view.querySelector("h1 .k0");
    head.dataset.glyph = head.textContent;
    tap(view.querySelector(".hs-back"), function () { go(null); });
    var rail = view.querySelector(".hs-rail");
    H.mods().concat(["_edit"]).forEach(function (m) {
      var tab = el("button", m === page ? "on" : m === "_edit" ? "x" : "", m === "_edit" ? "阵" : H.MODS[m][0]);
      tab.setAttribute("aria-label", TITLE[m] || "换阵");
      rail.appendChild(tap(tab, function () { go(m); }));
    });
    refresh = pages[page](view.querySelector(".hs-body"));
    refresh();
  }
  /* 子页面：点名单，划掉的就是不带的 */
  function edit() {
    view.innerHTML = title("换阵", "返回") + '<p class="hs-note">点名字划掉或召回，点箭头换位</p><div class="hs-roster"></div>';
    view.querySelector("h1 .k0").dataset.glyph = "换";
    var head = view.querySelector("h1 .k0");
    head.dataset.glyph = head.textContent;
    tap(view.querySelector(".hs-back"), function () { go(null); });
    var r = view.querySelector(".hs-roster");
    var active = H.mods();
    S.cfg.order.forEach(function (m) {
      var row = el("div", S.cfg.off.indexOf(m) < 0 ? "" : "out", "<button class=n>" + H.mark(m) + "<span>" + H.ransom(TITLE[m]) + "</span></button><button class=u>" + H.mark("up") + "</button>");
      row.querySelector(".k0").dataset.glyph = TITLE[m][0];
      var rank = active.indexOf(m);
      row.classList.toggle("first", rank === 0);
      row.classList.toggle("core", rank === 1 || rank === 2);
      row.querySelector(".u").setAttribute("aria-label", TITLE[m] + (m === S.cfg.order[0] ? "移到最后" : "往前"));
      row.querySelector(".n").setAttribute("aria-pressed", S.cfg.off.indexOf(m) < 0);
      tap(row.querySelector(".n"), function () { H.toggleMod(m); });
      tap(row.querySelector(".u"), function () { H.moveMod(m, -1); });
      r.appendChild(row);
    });
  }
  render();
  return {
    update: function (k) {
      if (k === "cfg") return render();
      if (k === "layerBusy" && page === "layer") {
        view.querySelector(".hs-stack").setAttribute("aria-busy", "true");
      }
      if (refresh && DEP[page].indexOf(k) >= 0) refresh();
    }
  };
};
