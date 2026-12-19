const seconds = (ms) => Math.max(0, Math.floor(ms / 1000));

// A separate live region stays mounted across list renders and outside aria-busy.
export function showPackageProgress(document, label, packages) {
  const panel = document.createElement("aside");
  panel.className = "spme-progress";
  panel.setAttribute("aria-label", "Plugin activity");
  panel.innerHTML = `
    <strong></strong>
    <span role="status"></span>
    <div class="spme-track" role="progressbar"><i></i></div>
    <small></small>
    <details><summary>Details</summary><div></div></details>
    <button type="button" hidden aria-label="Dismiss plugin activity">×</button>`;
  const title = panel.querySelector("strong");
  const status = panel.querySelector("[role=status]");
  const track = panel.querySelector(".spme-track");
  const time = panel.querySelector("small");
  const summary = panel.querySelector("summary");
  const close = panel.querySelector("button");
  title.textContent = label;
  track.setAttribute("aria-label", label);
  panel.querySelector("details div").textContent = packages.map(pkg => pkg.name).join(", ");
  const count = packages.length === 1 ? "1 plugin" : `${packages.length} plugins`;
  summary.textContent = count;
  document.body.append(panel);

  const start = Date.now();
  let lastReply;
  let changed = start;
  let phase = "Submitting request";
  let percent;
  let expiry;
  function paint() {
    const now = Date.now();
    const age = seconds(now - (lastReply ?? start));
    const stale = age >= 10;
    const unchanged = percent != null && seconds(now - changed) >= 20;
    const note = stale ? "Waiting for Stash to reply" : unchanged ? "Progress unchanged" : "";
    const text = [phase, percent != null ? `${percent}%` : "", note].filter(Boolean).join(" · ");
    if (status.textContent !== text) status.textContent = text;
    panel.classList.toggle("is-stale", stale || unchanged);
    time.textContent = `${seconds(now - start)}s elapsed` +
      (lastReply == null ? "" : ` · Last reply ${age}s ago`);
  }
  paint();
  const timer = setInterval(paint, 1000);
  function dispose() {
    clearInterval(timer);
    clearTimeout(expiry);
    panel.remove();
  }
  close.onclick = dispose;
  return {
    dispose,
    update(next, value, id) {
      if (id != null) summary.textContent = `${count} · Job ${id}`;
      const nextPercent = Number.isFinite(value) && value > 0 && value <= 1
        ? Math.min(99, Math.floor(value * 100)) : undefined;
      if (nextPercent !== percent || phase !== next) changed = Date.now();
      lastReply = Date.now();
      phase = next;
      percent = nextPercent;
      if (percent == null) track.removeAttribute("aria-valuenow");
      else track.setAttribute("aria-valuenow", String(percent));
      track.style.setProperty("--progress", `${percent ?? 35}%`);
      paint();
    },
    finish(ok, message) {
      clearInterval(timer);
      panel.classList.remove("is-stale");
      panel.dataset.result = ok ? "success" : "error";
      track.remove();
      status.textContent = message;
      time.textContent = `${seconds(Date.now() - start)}s elapsed`;
      close.hidden = false;
      if (ok) expiry = setTimeout(dispose, 7000);
    },
  };
}
