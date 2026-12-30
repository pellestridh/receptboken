// Räknar näringsvärde per portion. Claude kopplar varje ingrediens till ett livsmedel i
// Livsmedelsverkets databas och uppskattar vikten i gram. Värdena per 100 g hämtas sedan från
// Livsmedelsverket. Går databasen inte att nå används Claudes egen uppskattning för ingrediensen.
import { ensureFoods, candidatesFor, nutrientsFor } from "@/lib/livsmedel";
import { askJson } from "@/lib/claude";


const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          i: { type: "integer", description: "Ingrediensens index" },
          nummer: { type: ["integer", "null"], description: "Valt livsmedelsnummer bland kandidaterna, null om ingen passar" },
          grams: { type: "number", description: "Uppskattad ätbar vikt i gram för hela receptet. 0 för vatten och sådant som inte äts" },
          kcal: { type: "number", description: "Din uppskattning av energi i kcal för den mängden" },
          protein: { type: "number" }, carbs: { type: "number" }, fat: { type: "number" },
        },
        required: ["i", "grams", "kcal", "protein", "carbs", "fat"],
      },
    },
  },
  required: ["items"],
};

// Höjs när uträkningen ändras, så att äldre värden räknas om när receptet öppnas.
export const NUTRITION_VERSION = 2;

export async function computeNutrition(recipe) {
  const ings = (recipe.groups || []).flatMap((g) => g.items).map((it) => ({
    name: it.name, note: it.note || "", amount: it.q == null ? (it.amt || "efter smak") : `${it.q2 != null ? `${it.q}–${it.q2}` : it.q} ${it.unit || "st"}`,
  }));

  let cands = ings.map(() => []);
  let lv = true;
  try { await ensureFoods(); cands = await candidatesFor(ings.map((i) => i.name)); } catch { lv = false; }

  const list = ings.map((it, i) =>
    `${i}. ${it.amount} ${it.name}${it.note ? ` (${it.note})` : ""}` +
    (cands[i]?.length ? `\n   Kandidater: ${cands[i].map((c) => `${c.nummer}=${c.namn}`).join("; ")}` : "")
  ).join("\n");

  const out = await askJson({
    system: `Du räknar näringsvärden för recept, noggrant och utan att överskatta. Välj för varje ingrediens det livsmedelsnummer bland kandidaterna som bäst motsvarar råvaran som den köps och används: rå och okokt om inget annat sägs, aldrig en färdig rätt, en stekt eller friterad variant eller en produkt med tillsatt fett när ingrediensen är en råvara. Passar ingen kandidat, sätt nummer till null.

grams är den mängd som faktiskt äts, för hela receptet:
- Vanliga vikter: en gul lök 100 g, en vitlöksklyfta 5 g, 1 dl vetemjöl 60 g, 1 dl socker 85 g, 1 dl ris 85 g, 1 dl grädde 100 g, 1 msk olja eller smör 13 g, 1 tsk 5 g, en citron 100 g (saften 40 g).
- Olja och fett för fritering: bara det som sugs upp, cirka 10 procent av oljan. Olja eller smör för stekning: cirka hälften.
- Marinad, lake och kokvatten som hälls bort: bara det som stannar kvar, högst en femtedel. Vatten, buljong som kokar in och salt i kokvatten: 0 respektive det som stannar i maten.
- Ben, skal och kärnor räknas inte: kycklinglår med ben ger cirka 70 procent kött.
- Torr pasta, torrt ris och torra bönor räknas torra, med värden för torr vara.
- "Efter smak", garnering och kryddor: en liten mängd.
- Ingredienser i en grupp "till servering" eller "valfritt" räknas med som en vanlig portion.
Ge också din egen uppskattning av kcal, protein, kolhydrater och fett för samma mängd.`,
    content: `Recept: ${recipe.title}, ${recipe.servings} ${recipe.servingsUnit || "portioner"}.\n\nIngredienser:\n${list}`,
    schema: SCHEMA, toolName: "save_nutrition", maxTokens: 4000,
  });
  if (!Array.isArray(out?.items)) throw new Error("Näringsvärdet gick inte att räkna ut.");

  const total = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  const breakdown = [];
  let fromLv = 0, counted = 0;
  for (const it of out.items) {
    const g = Number(it.grams) || 0;
    if (g <= 0) continue;
    counted++;
    let n = null;
    if (lv && it.nummer && cands[it.i]?.some((c) => c.nummer === it.nummer)) {
      try { n = await nutrientsFor(it.nummer); } catch { n = null; }
    }
    const own = { kcal: Number(it.kcal) || 0, protein: Number(it.protein) || 0, carbs: Number(it.carbs) || 0, fat: Number(it.fat) || 0 };
    let use = own, src = "claude";
    if (n) {
      const lvv = { kcal: (n.kcal || 0) * g / 100, protein: (n.protein || 0) * g / 100, carbs: (n.carbs || 0) * g / 100, fat: (n.fat || 0) * g / 100 };
      // Skiljer Livsmedelsverkets värde och Claudes uppskattning sig mycket åt är livsmedlet troligen fel valt
      // (till exempel kokosfett i stället för kokosmjölk). Då används uppskattningen.
      const off = Math.abs(lvv.kcal - own.kcal) > 80 && (lvv.kcal > own.kcal * 1.6 || lvv.kcal < own.kcal / 1.6);
      if (!off || !own.kcal) { use = lvv; src = "lv"; fromLv++; }
    }
    total.kcal += use.kcal; total.protein += use.protein; total.carbs += use.carbs; total.fat += use.fat;
    const ing = ings[it.i];
    const food = n && src === "lv" ? cands[it.i]?.find((c) => c.nummer === it.nummer)?.namn : null;
    if (ing) breakdown.push({ name: ing.name, amount: ing.amount, grams: Math.round(g), kcal: Math.round(use.kcal), food: food || null });
  }
  const s = recipe.servings || 1;
  return {
    kcal: Math.round(total.kcal / s / 10) * 10,
    protein: Math.round(total.protein / s),
    carbs: Math.round(total.carbs / s),
    fat: Math.round(total.fat / s),
    source: counted && fromLv / counted >= 0.6 ? "livsmedelsverket" : "uppskattat",
    breakdown: breakdown.sort((a, b) => b.kcal - a.kcal),
    v: NUTRITION_VERSION,
    computedAt: new Date().toISOString(),
  };
}
