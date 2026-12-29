function call(m, a) { return JSON.parse(host.invoke(m, a || {})); }
function openDeck() { call("panel.open", { id: "deck" }); return { ok: true }; }
function main() { return openDeck(); }

// 切换文档时宿主会取消任务，插件还要清除持久化的计时和浮球状态。
function resetTimer() {
  call("store.set", { key: "timer", value: "" });
  call("panel.setStatus", { id: "deck", clear: true });
  return {};
}

// 只有当前轮次的回调可以续约，收起事件只在没有待执行任务时接手。
function timerTick(args) {
  var r = call("store.get", { key: "timer" });
  if (!r.ok || !r.value || !r.value.value) return {};
  var t;
  try { t = JSON.parse(r.value.value); } catch (e) { return resetTimer(); }
  if (!t || !t.end || !(t.total > 0)) return resetTimer();
  var job = args && args.token !== undefined;
  if (job && (args.token !== t.end || args.step !== t.step)) return {};
  var now = Date.now(), left = t.end - now;
  if (left <= 0) {
    resetTimer();
    call("ui.toast", { message: "时间到。起来活动一下手腕。" });
    return {};
  }
  call("panel.setStatus", { id: "deck", text: Math.ceil(left / 60000) + " 分", subText: "专注中", progress: 1 - left / t.total });
  if (!job && t.next > now) return {};
  var wait = Math.min(left + 50, 20000);
  t.step = (t.step || 0) + 1;
  t.next = now + wait + 2000;
  if (!call("store.set", { key: "timer", value: JSON.stringify(t) }).ok) return {};
  var scheduled = call("jobs.afterScript", { delayMs: wait, entry: "timerTick", args: { token: t.end, step: t.step } });
  if (!scheduled.ok) {
    t.next = 0;
    call("store.set", { key: "timer", value: JSON.stringify(t) });
    call("ui.toast", { message: "后台计时未能启动，请展开面板。" });
  }
  return {};
}
