// "Learn prompt": adds "– Learn prompt" beside the explainer's <h1>. Clicking it
// opens a dialog with an AI-ready prompt and a Copy button. The page supplies its
// topic-specific text in <script type="text/plain" id="learn-prompt">; the shared
// teaching instructions below are appended to every prompt.
(function () {
  var TEACH = [
    "How to teach me:",
    "- Start by asking what I already know about this, then adjust to my level.",
    "- Go one point at a time, with concrete examples.",
    "- After each point, ask me a short question to check I understood before moving on.",
    "- Stay on this topic. If I drift to a related one, say so briefly and bring me back.",
    "- When we have covered everything, give me a 5-question quiz and explain any answers I get wrong."
  ].join("\n");

  var source = document.getElementById("learn-prompt");
  var h1 = document.querySelector("header h1");
  if (!source || !h1) return;
  var text = source.textContent.trim() + "\n\n" + TEACH;

  var title = document.createElement("div");
  title.className = "lp-title";
  h1.replaceWith(title);
  title.appendChild(h1);
  var link = document.createElement("span");
  link.className = "lp-link";
  link.innerHTML = '<span class="lp-dash" aria-hidden="true">–</span> ' +
    '<button type="button" class="lp-open" aria-haspopup="dialog">Learn prompt</button>';
  title.appendChild(link);
  var open = link.querySelector(".lp-open");

  var dialog = document.createElement("dialog");
  dialog.className = "lp-dialog";
  dialog.setAttribute("aria-labelledby", "lp-heading");
  dialog.innerHTML =
    '<div class="lp-box">' +
    '<div class="lp-head"><h2 id="lp-heading">Learn prompt</h2>' +
    '<button type="button" class="lp-close" aria-label="Close">×</button></div>' +
    '<p class="lp-hint">Copy this into any AI chat (Claude, ChatGPT, Copilot) to talk through what this page covers.</p>' +
    '<textarea class="lp-text" readonly aria-label="Prompt text"></textarea>' +
    '<div class="lp-actions"><button type="button" class="lp-copy">Copy</button>' +
    '<span class="lp-status" role="status"></span></div>' +
    '</div>';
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

  // Close on a backdrop click only: the press and release must both land outside
  // the box, so clicks in its padding or a text-selection drag never close it.
  function outside(e) {
    var r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
  var pressedOutside = false;
  dialog.addEventListener("mousedown", function (e) { pressedOutside = outside(e); });
  dialog.addEventListener("click", function (e) {
    if (pressedOutside && outside(e)) dialog.close();
    pressedOutside = false;
  });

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
