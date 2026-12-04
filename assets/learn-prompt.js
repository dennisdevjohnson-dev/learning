// "Learn prompt": clicking .lp-open shows the page's <template id="learn-prompt">
// text in a dialog with a Copy button, ready to paste into any AI chat.
(function () {
  var tpl = document.getElementById("learn-prompt");
  var open = document.querySelector(".lp-open");
  if (!tpl || !open) return;
  var text = tpl.content.textContent.replace(/^[ \t]+/gm, "").trim();

  var dialog = document.createElement("dialog");
  dialog.className = "lp-dialog";
  dialog.setAttribute("aria-labelledby", "lp-heading");
  dialog.innerHTML =
    '<div class="lp-head"><h2 id="lp-heading">Learn prompt</h2>' +
    '<button type="button" class="lp-close" aria-label="Close">×</button></div>' +
    '<p class="lp-hint">Copy this into any AI chat (Claude, ChatGPT, Copilot) to talk through what this page covers.</p>' +
    '<textarea class="lp-text" readonly aria-label="Prompt text"></textarea>' +
    '<div class="lp-actions"><button type="button" class="lp-copy">Copy</button>' +
    '<span class="lp-status" role="status"></span></div>';
  document.body.appendChild(dialog);

  var area = dialog.querySelector(".lp-text");
  var status = dialog.querySelector(".lp-status");
  var copyBtn = dialog.querySelector(".lp-copy");
  area.value = text;

  open.addEventListener("click", function () {
    status.textContent = "";
    if (!dialog.open) dialog.showModal();
    copyBtn.focus();
  });
  dialog.querySelector(".lp-close").addEventListener("click", function () { dialog.close(); });
  // Clicking the dimmed backdrop (outside the box) closes it too.
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });

  var timer;
  function done(msg) {
    status.textContent = msg;
    clearTimeout(timer);
    timer = setTimeout(function () { status.textContent = ""; }, 2500);
  }
  function fallbackCopy() {
    area.focus();
    area.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    done(ok ? "Copied" : "Press Ctrl+C / Cmd+C to copy");
  }
  copyBtn.addEventListener("click", function () {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done("Copied"); }, fallbackCopy);
    } else {
      fallbackCopy();
    }
  });
})();
