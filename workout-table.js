export const validDay = day => Number.isInteger(day) && day >= 1 && day <= 7;
export const trainingDays = (rows = []) =>
  [...new Set(rows.map(row => row.day).filter(validDay))].sort((a,b) => a-b);

// Reconstruct rows by position, since PDF text order may be column-major.
export function workoutTable(pages) {
  const tokens = pages.flatMap((page, index) =>
    page.map(([x, y, text]) => ({
      x,
      y: y + index * 10000,
      text,
      page: index + 1,
    })),
  );
  const header = tokens.find((t) => /^esercizio$/i.test(t.text));
  if (!header) return null;
  const heading = (re) =>
    tokens.find((t) => Math.abs(t.y - header.y) < 3 && re.test(t.text))?.x;
  const left = header.x,
    sets = heading(/^set\s*x\s*rip/i),
    rest = heading(/^rec/i),
    notes = heading(/^note/i);
  if (!(left < sets && sets < rest && rest < notes)) return null;
  const byLine = (a, b) => a.y - b.y || a.x - b.x;
  const titles = [];
  const headingPattern = /^(?:giorno|giornata|day|seduta|allenamento|scheda)\s*([0-9]+|[a-g])(?:\s*[:–—-].*)?$/i;
  const ordered = [...tokens].sort(byLine);
  for (const [i,t] of ordered.entries()) {
    let label = t.text;
    const next = ordered[i+1];
    if (/^(?:giorno|giornata|day|seduta|allenamento|scheda)$/i.test(label) &&
        next && Math.abs(next.y-t.y)<3) label += " " + next.text;
    const match = label.match(headingPattern);
    if (!match) continue;
    const day = /^\d+$/.test(match[1]) ? Number(match[1]) : match[1].toUpperCase().charCodeAt(0)-64;
    if (!validDay(day)) return null;
    titles.push({y:t.y, day});
  }
  if (!titles.length) return null;
  const anchors = tokens
    .filter(
      (t) =>
        Math.abs(t.x - left) < 3 &&
        t.y > header.y &&
        !titles.some(title => Math.abs(title.y-t.y) < 3) &&
        !/^esercizio$/i.test(t.text),
    )
    .sort(byLine);
  const rows = [];
  const parsed = new Set();
  for (let i = 0; i < anchors.length; i++) {
    const item = anchors[i],
      section = titles.findLastIndex(t => t.y < item.y),
      day = titles[section]?.day;
    parsed.add(day);
    const paired = anchors[i + 1]?.text === "SS";
    const second = paired ? anchors[i + 2] : null;
    if (
      !day ||
      item.text === "SS" ||
      (paired && (!second || second.y > titles[section+1]?.y))
    )
      return null;
    if (paired) i += 2;
    const boundary = tokens.find(
      (t) => t.y > (second ?? item).y && t.x > left + 3 && t.x < sets - 3,
    );
    const stop = Math.min(
      boundary?.y ?? Infinity,
      (anchors[i + 1]?.y ?? Infinity) - 6,
      titles[section+1]?.y ?? Infinity,
      (second ?? item).y + 1000,
    );
    const cells = tokens
      .filter((t) => t.y >= item.y - 6 && t.y < stop && !titles.some(title => Math.abs(title.y - t.y) < 3) && !/^\d{1,2} \p{L}+ \d{4}$/u.test(t.text))
      .sort(byLine);
    const column = (lo, hi) =>
      cells
        .filter((t) => t.x >= lo - 3 && t.x < hi - 3)
        .map((t) => t.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    const scheme = column(sets, rest).replace(/\s+/g, "").toLowerCase();
    const pause = column(rest, notes).replace(/\s+/g, "").replace(/’/g, "'");
    const time = pause.match(/^(?:max)?(\d+)(''|"|″|s|'|′|min)$/i);
    if (pause && !time) return null;
    const seconds = time
      ? Number(time[1]) * (["'", "′", "min"].includes(time[2]) ? 60 : 1)
      : null;
    const comment = column(notes, Infinity).replace(/\|/g, "/");
    const add = (a, count, reps, delay, marker = "") =>
      rows.push(
        [
          day,
          a.text,
          count,
          reps,
          delay ?? "NA",
          (
            "[p." +
            a.page +
            "] " +
            marker +
            (pause.startsWith("Max") ? "Recupero massimo. " : "") +
            comment
          ).trim(),
        ].join(" | "),
      );
    const blocks = scheme.match(
      /^sett\.1\.2\.3\.(\d+)x(\d+)sett\.4\.5\.6\.\1x(\d+)sett\.7\.8\.9\.\1x(\d+)$/,
    );
    const cluster = scheme.match(/^(\d+)x\((\d+)x(\d+)\)$/);
    const sequence = scheme.match(/^(\d+)x(\d+)poi(\d+)x(\d+)$/);
    const plain = scheme.match(
      /^(\d+)x(\d+(?:-\d+)?(?:’’|″)?(?:xlato)?)(?:\+(\d+))?$/,
    );
    if (paired && plain) {
      add(item, plain[1], plain[2], null, "SS 1/2. ");
      add(second, plain[1], plain[3] || plain[2], seconds, "SS 2/2. ");
    } else if (paired) return null;
    else if (blocks) add(item, blocks[1], blocks.slice(2).join(" / "), seconds);
    else if (sequence && +sequence[1] + +sequence[3] <= 100) {
      const reps = [
        ...Array(+sequence[1]).fill(sequence[2]),
        ...Array(+sequence[3]).fill(sequence[4]),
      ];
      add(item, reps.length, reps.join(", "), seconds);
    } else if (cluster && cluster.slice(1).every(n => Number(n) > 0 && Number(n) <= 100))
      add(item, cluster[1], cluster[2] + "×" + cluster[3], seconds, "Serie composta: registra un blocco completo per serie; segui recuperi e ripetizioni nelle note del PDF. ");
    else if (plain && !plain[3])
      add(
        item,
        plain[1],
        plain[2].replace("’’", "″").replace("xlato", " per lato"),
        seconds,
      );
    else if (/^\d+[’′]$/.test(scheme))
      add(item, 1, scheme.slice(0, -1) + " minuti", seconds);
    else return null;
  }
  return rows.length && titles.every(t => parsed.has(t.day)) ? rows.join("\n") : null;
}

export function exerciseFields(reps, notes = "") {
  const extra = {};
  if (/^\d+\s*\/\s*\d+\s*\/\s*\d+$/.test(reps))
    extra.blocks = reps.split(/\s*\/\s*/);
  if (/^\d+(?:,\s*\d+)+$/.test(reps))
    extra.sequence = reps.split(",").map(Number);
  const source = notes.match(/^\[p\.(\d+)\]\s*(?:SS ([12])\/2\.)?/);
  if (source) extra.page = Number(source[1]);
  if (source?.[2]) extra.pair = source[2] === "1" ? 1 : -1;
  return extra;
}
