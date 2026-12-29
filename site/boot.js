// Runs before the first paint. The opening screen shows once per visit, and never in front of a link to something specific.
try {
  const deep = location.hash && !location.hash.startsWith("#s:");
  if (deep || sessionStorage.getItem("seen")) document.documentElement.classList.add("no-splash");
  sessionStorage.setItem("seen", "1");
} catch {
  /* storage is blocked, so it shows every time */
}
