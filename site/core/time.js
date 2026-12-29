// Times in words, always relative to the moment being looked at.
import { now } from "./state.js";

export const HOUR = 36e5;
export const DAY = 24 * HOUR;
export const ago = t => {
  const m = Math.max(0, Math.round((now() - t) / 6e4));
  return m < 1
    ? "just now"
    : m < 60
      ? `${m} min ago`
      : m < 2880
        ? `${Math.round(m / 60)} hr ago`
        : `${Math.round(m / 1440)} days ago`;
};
export const when = e => {
  if (e.dayOnly) {
    const d = Math.floor(now() / DAY) - Math.floor(e.time / DAY);
    return d <= 0 ? "today" : d === 1 ? "yesterday" : d + " days ago";
  }
  return e.ongoing ? "ongoing" : ago(e.time);
};
export const stamp = t =>
  new Date(t).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }) + " UTC";
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const updown = n => (n > 0 ? "up " + n : "down " + -n);
