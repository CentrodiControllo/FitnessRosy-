export function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function currentWeek(plan, legacyBlock, today = localDay()) {
  if (plan?.startDay && plan.autoWeek) {
    // Compare calendar dates without DST shifts.
    const delta = Date.parse(today) - Date.parse(plan.startDay);
    if (Number.isFinite(delta))
      return Math.max(1, Math.min(9, 1 + Math.floor(delta / 604800000)));
  }
  return plan?.manualWeek || (legacyBlock ? 3 * legacyBlock - 2 : 1);
}
