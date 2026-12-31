// Refuse to run inside another site's page. The host can't send a header to stop that, so this has to come before anything else loads.
// app.js checks again, in case this file is ever skipped.
if (window.top !== window.self) {
  window.stop();
  document.documentElement.textContent = "Open this page directly to use it.";
}
// Runs before the first paint. The opening screen shows once per visit, and never in front of a link to something specific.
try {
  const deep = location.hash && !location.hash.startsWith("#s:");
  if (deep || sessionStorage.getItem("seen")) document.documentElement.classList.add("no-splash");
  sessionStorage.setItem("seen", "1");
} catch {
  /* storage is blocked, so it shows every time */
}
