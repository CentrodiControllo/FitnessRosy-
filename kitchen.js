// A meal is a collection of required groups. Pick one intact option per group.
export function menuFor(plan, day, free, swap) {
  const options = { ...(day === free ? plan.special : plan.normal) };
  if (day === free && swap)
    [options.Pranzo, options.Cena] = [options.Cena, options.Pranzo];
  if (!plan.normal) {
    for (const name of new Set(plan.rows.map((r) => r.meal))) {
      const rows = plan.rows.filter((r) => r.meal === name);
      Object.defineProperty(options, name, {
        enumerable: true,
        value: [
          [...new Set(rows.map((r) => r.group))].map((group) =>
            rows.filter((r) => r.group === group),
          ),
        ],
      });
    }
  }
  return options;
}
export function generateMenu(
  plan,
  {
    days = 1,
    only,
    free = 0,
    swap = false,
    excluded = [],
    pantry = [],
    cycle = 0,
  } = {},
) {
  const menu = [];
  for (let day = 1; day <= days; day++) {
    const options = menuFor(plan, day, free, swap);
    for (const meal of only ? [only] : Object.keys(options)) {
      if (!Object.hasOwn(options, meal))
        throw Error("Questo pasto non è previsto nel giorno scelto.");
      if (!options[meal].length) {
        menu.push({ day, meal, free: true });
        continue;
      }
      const variants = options[meal]
        .map((groups) =>
          groups.map((group) =>
            group
              .map((choice) => [choice].flat())
              .filter((parts) =>
                parts.every(
                  (item) =>
                    (!pantry.length || pantry.includes(item.name)) &&
                    !excluded.some((v) => item.name.toLowerCase().includes(v)),
                ),
              ),
          ),
        )
        .filter((groups) => groups.every((group) => group.length));
      if (!variants.length)
        throw Error(
          "Nessuna combinazione completa per " +
            meal +
            ". Controlla gli ingredienti e le esclusioni.",
        );
      const turn = cycle + day - 1,
        variant = turn % variants.length;
      for (const [group, choices] of variants[variant].entries()) {
        const selected =
          (turn * (choices.length > 20 && choices.length % 17 ? 17 : 1) +
            (meal === "Cena" ? Math.floor(choices.length / 2) : 0)) %
          choices.length;
        choices[selected].forEach((item, part) =>
          menu.push({
            ...item,
            meal,
            day,
            group,
            part,
            choices,
            selected,
            linked: true,
            variant,
            variantCount: variants.length,
          }),
        );
      }
    }
  }
  return menu;
}
export function shopping(rows) {
  const list = new Map();
  for (const x of rows.filter((x) => !x.free)) {
    const key = [x.name, x.unit, x.state].join(" · ");
    if (!list.has(key))
      list.set(key, {
        name: x.name,
        state: x.state,
        unit: x.unit,
        qty: 0,
        count: 0,
      });
    const item = list.get(key);
    item.qty = +(item.qty + x.qty).toFixed(4);
    item.count++;
  }
  return list;
}
export function mealValues(rows, labels = {}) {
  const values = [0, 0, 0, 0],
    missing = [];
  for (const x of rows) {
    const label = labels[JSON.stringify([x.name, x.unit, x.state])];
    const data = x.macros ?? label?.values.map((v) => (v * x.qty) / label.base);
    if (!data || data.length !== 4 || !data.every(Number.isFinite)) {
      missing.push(x.name || "Pasto libero");
      continue;
    }
    data.forEach((v, i) => (values[i] += v));
  }
  return missing.length
    ? { missing }
    : { values: values.map((v) => Math.round(v * 10) / 10) };
}

const shortName = (x) => x.name.split(" (")[0];
export function preparation(rows) {
  const names = rows.map(shortName);
  const has = (re) => names.find((n) => re.test(n));
  const dairy = has(/yogurt|dessert proteico|latte parzialmente|high pro/i);
  const fruit = has(
    /mela$|pera$|ananas|banana|kiwi|arancia|mandarin|cachi|lamponi|mirtilli|uva$|pompelmo|mango|melone|clementin|papaya|melograno/i,
  );
  const cereal = has(/cereali da colazione|fiocchi d.avena/i);
  const flour = has(/farina/i),
    white = has(/albume/i);
  const starch = has(/^(pasta|gnocchi|riso|pane|patate|frisella|piadina)$/i);
  const oil = has(/^olio/i);
  const main = names.find(
    (n) => n !== starch && n !== oil && !/verdure|olive verdi|grana$/i.test(n),
  );
  let title = names.slice(0, 2).join(" e "),
    minutes = 5,
    steps = [];
  if (flour && white && rows.length === 3) {
    title = "Pancake con albume";
    minutes = 15;
    steps = [
      "Mescola la farina e l’albume fino a eliminare i grumi.",
      "Versa l’impasto in una padella antiaderente calda. Gira il pancake e cuocilo completamente anche al centro.",
      "Completa con " +
        names.find((n) => n !== flour && n !== white) +
        " nella quantità indicata.",
    ];
  } else if (dairy && rows.length > 1) {
    title =
      (/latte parzialmente/i.test(dairy) ? "Tazza di latte" : dairy) +
      " con " +
      (fruit || cereal || names.find((n) => n !== dairy)).toLowerCase();
    if (fruit)
      steps.push(
        "Lava la frutta, elimina le parti non edibili e dividila a pezzetti.",
      );
    steps.push("Versa " + dairy.toLowerCase() + " in una ciotola.");
    if (cereal)
      steps.push(
        "Unisci " +
          cereal.toLowerCase() +
          " poco prima di servire per mantenerli croccanti.",
      );
    const rest = names.filter((n) => n !== dairy && n !== cereal);
    if (rest.length)
      steps.push("Completa la porzione con " + rest.join(" e ") + ".");
  } else if (starch || rows.length > 1) {
    if (starch && main) title = starch + " con " + main.toLowerCase();
    if (/^(pasta|gnocchi|riso)$/i.test(starch || "")) {
      steps.push(
        "Cuoci " +
          starch.toLowerCase() +
          " in acqua secondo la confezione. Scola e tieni da parte poca acqua di cottura.",
      );
      minutes = 20;
    } else if (/^patate$/i.test(starch || "")) {
      steps.push(
        "Lava le patate, tagliale in pezzi uniformi e lessale finché sono tenere. Scolale e schiacciale leggermente.",
      );
      minutes = 30;
    } else if (starch)
      steps.push(
        /^frisella$/i.test(starch)
          ? "Inumidisci la frisella con poca acqua."
          : "Scalda " + starch.toLowerCase() + " su una piastra asciutta.",
      );
    for (const x of rows) {
      const n = shortName(x);
      if (n === starch || n === oil) continue;
      if (/^verdure/i.test(n)) {
        steps.push(
          "Lava le verdure e segui le indicazioni del piano per servirle crude o cotte." +
            (/opzionali/i.test(x.name) ? " Puoi ometterle." : ""),
        );
        continue;
      }
      if (/albume|^uov/i.test(n)) {
        steps.push(
          "Cuoci " +
            n.toLowerCase() +
            " in padella antiaderente fino a completa solidificazione.",
        );
        minutes = minutes && minutes + 7;
        continue;
      }
      if (
        /sgocciolat|in scatola|al naturale/i.test(x.name + " " + x.state) &&
        !/surgelat/i.test(x.name + " " + x.state)
      ) {
        steps.push(
          "Sgocciola " + n.toLowerCase() + " e prepara la porzione indicata.",
        );
        continue;
      }
      if (/secch[ie]$/i.test(n) && /ceci|lenticch|fagiol/i.test(n)) {
        steps.push(
          "Segui ammollo e cottura completa sulla confezione per " +
            n.toLowerCase() +
            ".",
        );
        minutes = null;
        continue;
      }
      if (
        /prosciutto|bresaola|affumicat|formaggio|grana|ricotta|mozzarella|fiocchi di latte|olive|sottilett|philadelphia|asiago|feta|stracchino|robiola|emmenthal|avocado|caciotta/i.test(
          n,
        )
      ) {
        steps.push(
          "Dividi " +
            n +
            " in piccoli pezzi e tienili da parte per la finitura.",
        );
        continue;
      }
      if (
        /pollo|tacchino|vitell|scottona|maiale|coniglio|hamburger|bovino|suino/i.test(
          n,
        )
      ) {
        steps.push(
          "Usa utensili separati per la carne cruda. Cuoci " +
            n.toLowerCase() +
            " in padella antiaderente secondo le indicazioni del prodotto, verificando la cottura al cuore prima di affettare.",
        );
        minutes = minutes && minutes + 20;
        continue;
      }
      if (
        /alici|totano|calamari|gamber|merluzzo|moscardini|orata|pesce|platessa|polpo|salmone|seppia|sgombro|sogliola|spigola|tonno fresco|triglia|vongole/i.test(
          n,
        )
      ) {
        steps.push(
          "Pulisci " +
            n.toLowerCase() +
            " e cuoci completamente secondo le indicazioni del prodotto. Elimina eventuali lische o gusci prima di servire.",
        );
        minutes = null;
        continue;
      }
      if (/piselli|tempeh|tofu|seitan/i.test(n)) {
        steps.push(
          "Prepara " +
            n +
            " secondo la confezione, completando la cottura se richiesta.",
        );
        minutes = null;
        continue;
      }
      if (n === fruit) steps.push("Lava la frutta e tagliala a pezzi.");
      else
        steps.push(
          "Prepara la porzione di " +
            n +
            " secondo le indicazioni della confezione.",
        );
    }
    if (/^(pane|piadina|frisella)$/i.test(starch || ""))
      steps.push("Disponi la farcitura sulla base e servi subito.");
    else if (starch)
      steps.push(
        "Servi gli ingredienti preparati con la base di " +
          starch.toLowerCase() +
          ".",
      );
    if (oil) steps.push("Distribuisci a crudo solo l’olio indicato.");
  } else {
    title = names[0];
    steps = [
      fruit
        ? "Lava la frutta e rimuovi le parti non edibili. Prepara la porzione indicata."
        : "Prepara la porzione indicata seguendo le istruzioni del prodotto.",
    ];
  }
  return { title, minutes, steps: steps.join("\n") };
}
