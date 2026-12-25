export function linesOf(page) {
  const lines = [];
  for (const item of [...page].sort((a, b) => a[1] - b[1])) {
    let line = lines.at(-1);
    if (!line || item[1] - line[0][1] > 2) {
      line = [];
      lines.push(line);
    }
    line.push(item);
  }
  return lines.map((line) => {
    let right = 0,
      text = "";
    for (const [x, y, t, w] of line.sort((a, b) => a[0] - b[0])) {
      text += (x - right > 1 ? " " : "") + t;
      right = x + w;
    }
    return text.trim().replace(/\s+/g, " ");
  });
}

// Keep physical lines: a standalone OPPURE separates complete menus,
// whereas one inside a bullet only changes that ingredient.
export function dietText(pages) {
  return pages
    .flatMap((page) => linesOf(page))
    .filter((line) => !/^\d{1,2} \p{L}+ \d{4}$/u.test(line))
    .join("\n");
}
function food(name, qty, unit = "g", state = "come da piano") {
  name = name
    .trim()
    .replace(/, meglio se integrali/i, "")
    .replace(/^di /i, "");
  if (!name || !(qty > 0)) throw Error("Verifica alimento e quantità");
  if (name === name.toUpperCase()) name = name.toLowerCase();
  return {
    name: name[0].toUpperCase() + name.slice(1),
    qty: Number(qty),
    unit,
    state,
  };
}
function ingredient(value) {
  let s = value.trim().replace(/^un uovo$/i, "1 uovo");
  const state = s.match(/\((peso da [^)]+)\)/i)?.[1];
  const limit = s.match(/max\s*\d+\s*kcal\/100g/i)?.[0] || s.match(/\((\d+\s*kcal)\)/i)?.[1];
  s = s
    .replace(/\s*\((?:peso da|max\s*\d|es\.?|[0-9])[^)]*\)/gi, "")
    .replace(/\s+es\.\s*https?:\/\/\S+/gi, "")
    .trim();
  if (/q\.\s*b\.|quanto basta/i.test(s)) throw Error("Quantità da verificare");
  if (/massimo \d+\s*kcal/i.test(s)) return food(s, 1, "porzione");
  let m = s.match(/^(.+?)\s*(\d+)\s*(g|pz)$/i);
  if (m)
    return food(
      m[1] + (limit ? " (" + limit + ")" : ""),
      m[2],
      m[3].toLowerCase(),
      state,
    );
  m = s.match(/^(\d+)\s*(g\s+|\s+)(.+)$/i);
  if (m) return food(m[3], m[1], m[2].trim() ? "g" : "pz", state);
  throw Error("Quantità o unità da controllare per " + s);
}
// Parentheses may contain preparation instructions and quantities; do not
// interpret their conjunctions as separate foods.
function splitOutside(text, separator) {
  let depth = 0, start = 0;
  const parts = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth = Math.max(0, depth - 1);
    else if (!depth) {
      const match = text.slice(i).match(separator);
      if (match) {
        parts.push(text.slice(start, i));
        i += match[0].length - 1;
        start = i + 1;
      }
    }
  }
  parts.push(text.slice(start));
  return parts;
}
function alternatives(s, warnings) {
  // A q.b. option has no documented numeric quantity. Preserve it as a
  // single review warning rather than deriving a quantity from another food.
  if (/q\.\s*b\.|quanto basta/i.test(s)) {
    warnings.push(s.trim());
    return [];
  }
  // An energy-limited snack and its examples are one option, not unrelated
  // choices with the constraint detached.
  const limited = s.match(/^(.*?)\s+o\s+((?:uno?\s+)?snack\s+da\s+massimo\s+\d+\s*kcal.*)$/i);
  if (limited) return [...alternatives(limited[1], warnings), ingredient(limited[2])];
  const pieces = splitOutside(s
    .replace(/\(\s*es\s*\.[^)]*\)/gi, "")
    .replace(/\(max[^)]*\)/gi, (m) => m.replace(/ o /g, " / "))
    , /^\s+o\s+/i);
  const shared = pieces.at(-1).match(/\s+(\d+\s*g)$/i)?.[1];
  return pieces.flatMap((piece) => {
    try {
      return [ingredient(piece)];
    } catch (error) {
      if (shared && !/\d|q\.\s*b\.|quanto basta/i.test(piece))
        return [ingredient(piece + " " + shared)];
      warnings.push(piece);
      return [];
    }
  });
}
function choices(s, warnings) {
  const options = s
    .replace(/\s*\*vedi.*/i, "")
    .replace(/\s*OPPURE\s+Vedi le alternative.*$/i, "")
    .replace(/\(ALTERNATIVE:\s*/i, " OPPURE ")
    .replace(/\)$/, (x) => (/ALTERNATIVE:/.test(s) ? "" : x));
  return splitOutside(options, /^OPPURE/i)
    .filter((v) => v.trim())
    .flatMap((part) => {
      const pieces = splitOutside(part.trim(), /^\s*\+\s*/);
      if (pieces.length === 1) return alternatives(pieces[0], warnings);
      try {
        const base = pieces.slice(0, -1).map(ingredient);
        return alternatives(pieces.at(-1), warnings).map((item) => [...base, item]);
      } catch {
        warnings.push(part.trim());
        return [];
      }
    });
}
function sections(lines) {
  const result = {};
  let groups,
    aside = false;
  for (const line of lines) {
    if (aside) {
      aside = !line.endsWith(")");
      continue;
    }
    if (line.startsWith("(")) {
      aside = !line.endsWith(")");
      continue;
    }
    const header = line.match(
      /^(Colazione|Spuntino \d+|Pranzo|Cena)(?: \([^)]*\))?\s*(?::|$)/i,
    );
    if (header) {
      const name = header[1];
      if (result[name]) throw Error("Pasto duplicato " + name);
      result[name] = groups = [[]];
      if (/pasto libero/i.test(line)) result[name] = [];
    } else if (!groups) continue;
    else if (line === "OPPURE") groups.push([]);
    else if (line.startsWith("•")) groups.at(-1).push(line.slice(1).trim());
    else if (/^(?:Esempio di|PER QUALSIASI|Di seguito ti riporto)/i.test(line)) groups = null;
    else if (groups.at(-1).length && !/^[([]/.test(line))
      groups.at(-1)[groups.at(-1).length - 1] += " " + line;
  }
  return result;
}
export function parseDiet(text) {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const table = lines.findIndex((l) => /^CATEGORIA ALIMENTO Grammi/i.test(l));
  const specialStart = lines.findIndex((l) =>
    /^Piano alimentare con pasto libero/i.test(l),
  );
  const base = lines[table - 1]?.match(/ALTERNATIVE\s+(?:AI|A)\s*(\d+)\s*G\s+DI\s+(?:PETTO\s+DI\s+)?POLLO/i);
  if (table < 1 || specialStart <= table || !base)
    throw Error("Tabella delle alternative o giornata libera non riconosciuta");
  const warnings = [];
  const replacements = lines.slice(table + 1, specialStart).map((line) => {
    const m = line
      .replace(/^(?:[A-ZÀ-Ü ]+)(?:\([^)]*\)\s*)?(?=[A-Z][a-zà-ü])/u, "")
      .match(/^(.+?)\s+(\d+)$/);
    if (!m) throw Error("Verifica la tabella delle alternative — " + line);
    return food(m[1], m[2]);
  });
  const normal = {},
    special = {};
  for (const [target, part] of [
    [normal, lines.slice(0, table - 1)],
    [special, lines.slice(specialStart + 1)],
  ]) {
    const raw = sections(part);
    for (const [name, variants] of Object.entries(raw)) {
      if (/^come gli altri giorni/i.test(variants[0]?.[0])) {
        target[name] = normal[name];
        continue;
      }
      target[name] = variants.map((groups) => {
        if (!groups.length) throw Error("Gruppo incompleto in " + name);
        return groups.map((line) => {
          let list = choices(line, warnings);
          if (!list.length) throw Error("Controlla le quantità in " + name);
          if (
            /vedi/i.test(line) &&
            /^petto di pollo/i.test(list[0].name) &&
            list[0].qty === Number(base[1])
          ) {
            if (/del pranzo|degli altri giorni/i.test(line)) {
              const lunch = (/degli altri giorni/i.test(line) ? normal : target).Pranzo?.[0].find(
                (g) => g[0].name === list[0].name && g[0].qty === list[0].qty,
              );
              if (!lunch) throw Error("Controlla il rinvio al pranzo");
              list = lunch;
            } else list.push(...replacements);
          }
          return list;
        });
      });
    }
    for (const name of [
      "Colazione",
      "Spuntino 1",
      "Pranzo",
      "Spuntino 2",
      "Cena",
    ]) {
      if (
        !target[name] ||
        (!target[name].length && !(target === special && name === "Cena"))
      )
        throw Error("Manca " + name);
    }
  }
  if (special.Cena.length)
    throw Error("Controlla spuntini e pasto libero");
  const info =
    lines
      .slice(
        Math.max(
          0,
          lines.findIndex((l) => /^VERDURE:/i.test(l)),
        ),
        lines.findIndex((l) => /^Colazione:/i.test(l)) + 1,
      )
      .join(" ") +
    " · " +
    lines
      .filter((l) => /^Spuntino \d+ \(|^Cena: pasto libero/i.test(l))
      .join(" ");
  const ordered = Object.fromEntries(
    [
      "Colazione",
      "Spuntino 1",
      "Pranzo",
      "Spuntino 2",
      "Cena",
      "Spuntino 3",
    ].filter(name => normal[name]).map((name) => [name, normal[name]]),
  );
  return {
    normal: ordered,
    special,
    info,
    warnings,
    tableCount: replacements.length,
    rows: [],
  };
}
