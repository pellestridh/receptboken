import { hh } from "@/lib/household";
import { db } from "@/lib/db";
import { fetchRecipePage } from "@/lib/fetchRecipe";
import { callRecipeTool, cleanRecipe, rules, fetchPageViaClaude } from "@/lib/claude";
import { readSettings } from "@/lib/settings";

async function categories() {
  try {
    const rows = await db()(`select distinct kitchen, type, base from recipes where deleted_at is null and hh = $1`, [hh()]);
    const pick = (k) => [...new Set(rows.map((r) => r[k]).filter(Boolean))];
    return { kitchen: pick("kitchen"), type: pick("type"), base: pick("base") };
  } catch {
    return {};
  }
}

// files: [{ mediaType, data (base64) }]
export async function importRecipe({ url, text, files = [] }) {
  const content = [];
  let page = null;
  if (url && !text) {
    try {
      page = await fetchRecipePage(url);
    } catch (e) {
      // Sajten stänger ute appens server (vanligt hos ica.se). Låt Claude hämta sidan i stället.
      if (/fel 40[13]|fel 429|gick inte att hämta|svarade inte i tid/.test(e.message)) {
        try {
          const via = await fetchPageViaClaude(url);
          page = { text: via.text, image: via.image, site: new URL(url).hostname.replace(/^www\./, ""), author: "" };
        } catch {
          throw new Error(`${new URL(url).hostname.replace(/^www\./, "")} släpper inte in appen just nu. Öppna receptet i Safari, markera och kopiera texten och klistra in den här under Text, eller ta en skärmbild och välj Foto.`);
        }
      } else throw e;
    }
    text = page.text;
  }
  for (const f of files) {
    if (f.mediaType === "application/pdf") {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data } });
    } else if (/^image\/(jpeg|png|webp|gif)$/.test(f.mediaType)) {
      content.push({ type: "image", source: { type: "base64", media_type: f.mediaType, data: f.data } });
    } else if (f.text) {
      text = [text, f.text].filter(Boolean).join("\n\n---\n\n");
    }
  }
  if (!content.length && !text) throw new Error("Inget recept att läsa. Klistra in en länk, text eller välj en fil.");

  const intro = files.length
    ? "Gör om receptet i bifogade bilder eller filer till receptbokens format."
    : "Gör om receptet nedan till receptbokens format.";
  content.push({
    type: "text",
    text: [
      intro,
      url ? `Källa: ${url}${page?.site ? ` (${page.site})` : ""}. Sätt source.url till länken och source.name till sajtens namn och kockens namn om det framgår.` : "Sätt source.name till kokbokens titel eller kockens namn om det syns, annars lämna source tomt.",
      text ? `\nRECEPTET:\n${text.slice(0, 60000)}` : "",
    ].join("\n"),
  });

  const raw = await callRecipeTool({ system: rules(await categories(), (await readSettings()).allergies), content });
  const r = cleanRecipe(raw);
  if (url) r.source = { ...(r.source || {}), url };
  if (page?.image && !r.image) r.image = page.image;
  return r;
}

export async function reviseRecipe(recipe, instruction, other = null) {
  // Ett annat recept att hämta en del från, till exempel rotselleripurén i stället för kokt potatis.
  const extra = other
    ? `\n\nHÄMTA FRÅN DETTA RECEPT ("${other.title}"):
- Lägg in dess ingredienser som en egen ingrediensgrupp med rubriken exakt "${other.title}". Ta med exakt samma ingredienser som i originalet, utan att lägga till, ta bort eller byta något. Appen räknar själv om mängderna till rätt antal portioner.
- Passa in dess steg i rätt ordning i tidsplanen, så att allt blir klart samtidigt, och behåll originalets sätt att göra det.
- Ta bort det som ersätts överallt: ingredienser, steg, tips, restaurangknep, serveringsförslag, short och lede. Inget får längre nämna det som ersattes.
- Uppdatera titeln så att det nya framgår, till exempel "Entrecôte med rotselleripuré" i stället för "Entrecôte med kokt potatis", och skriv om short och lede så att de stämmer.
${JSON.stringify({ title: other.title, servings: other.servings, groups: other.groups, steps: other.steps })}`
    : "";
  const content = [{
    type: "text",
    text: `Här är ett recept ur receptboken som JSON. Ändra det enligt önskemålet och returnera hela receptet. Ändra bara det som önskemålet gäller, och lägg till en rad i "changes" om vad du ändrade.\n\nÖNSKEMÅL: ${instruction}\n\nRECEPTET:\n${JSON.stringify(recipe)}${extra}`,
  }];
  const raw = await callRecipeTool({ system: rules(await categories(), (await readSettings()).allergies), content });
  const r = cleanRecipe(raw);
  if (recipe.source) r.source = recipe.source;
  if (recipe.image && !r.image) r.image = recipe.image;
  r.pairsWith = recipe.pairsWith || [];
  if (recipe.drinks) r.drinks = recipe.drinks;
  if (!r.dishes?.length && recipe.dishes?.length) r.dishes = recipe.dishes;
  if (other) keepOtherIngredients(r, other);
  return r;
}

// Det andra receptets ingredienser läggs in exakt som i originalet, bara omräknade till rätt antal portioner,
// så att Claude inte kan skriva om dem. Gruppen hittas på rubriken eller på flest gemensamma ingredienser.
function keepOtherIngredients(r, other) {
  const factor = other.servings && r.servings ? r.servings / other.servings : 1;
  const nice = (q) => {
    if (q == null) return q;
    const x = q * factor;
    return x >= 100 ? Math.round(x / 10) * 10 : x >= 10 ? Math.round(x) : Math.round(x * 4) / 4 || 0.25;
  };
  const items = (other.groups || []).flatMap((g) => g.items || []).map((it) => ({ ...it, q: nice(it.q), ...(it.q2 != null ? { q2: nice(it.q2) } : {}) }));
  if (!items.length) return;
  const names = new Set(items.map((it) => it.name.toLowerCase()));
  const norm = (s) => String(s || "").toLowerCase().trim();
  let idx = (r.groups || []).findIndex((g) => norm(g.name) === norm(other.title));
  if (idx < 0) {
    let best = 0;
    (r.groups || []).forEach((g, i) => { const n = (g.items || []).filter((it) => names.has(it.name.toLowerCase())).length; if (n > best) { best = n; idx = i; } });
    if (best < Math.min(2, names.size)) idx = -1;
  }
  const group = { name: other.title, items };
  if (idx >= 0) r.groups[idx] = group; else r.groups = [...(r.groups || []), group];
}
