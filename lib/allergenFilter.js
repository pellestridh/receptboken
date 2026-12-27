// "Kan innehålla" gäller bara färdiga produkter där nötter faktiskt brukar ingå. Ost, kött, chark,
// grönsaker, mjöl och liknande råvaror räknas aldrig, även om Claude skulle föreslå det.
export const RISKY = /pesto|curry|korma|tikka|müsli|musli|granola|nougat|pralin|baklava|dukkah|marsipan|choklad|kex|kakor|kaka|tårta|glass|crunch|crumble|nötmix|nötsmör|satay|\bmole\b|romesco|dukka|halva|tahini/i;
export const realMay = (list) => (list || []).filter((m) => RISKY.test(`${m.ingredient || ""}`) && !/jordnöt/i.test(`${m.ingredient || ""}`));


// Ord som betyder en viss allergi. Används både för att hitta träffar och för att rensa bort felaktiga.
export const ALIASES = {
  cashew: ["cashew", "kashew", "acajou"],
  pistage: ["pistage", "pistasch", "pistach"],
  jordnöt: ["jordnöt", "jordnötter", "peanut"],
  hasselnöt: ["hasselnöt", "nutella", "gianduja"],
  mandel: ["mandel", "mandlar", "mandelmjöl", "marsipan"],
  valnöt: ["valnöt"],
  sesam: ["sesam", "tahini"],
};
// Nötter utan sort: kan vara vad som helst, så de räknas som träff för alla nötallergier.
const ANY_NUT = /(^|[^a-zåäö])(nötter|nötmix|nötblandning|blandade nötter|rostade nötter|hackade nötter|nötkräm|nötsmör)/;
const NAMED_NUT = /jordnöt|hasselnöt|valnöt|pekan|macadamia|paranöt|kokos|mandel|cashew|pistage|pistasch|muskot|kastanj|pinje/;
const keysOf = (allergen) => Object.keys(ALIASES).filter((k) => String(allergen || "").toLowerCase().includes(k));

// Behåller bara träffar där ingrediensen verkligen är det familjen är allergisk mot. Jordnötter är inte cashew.
export function realHits(hits) {
  return (hits || []).filter((h) => {
    const keys = keysOf(h.allergen);
    if (!keys.length) return true; // okänd allergi, till exempel skaldjur: lita på bedömningen
    const ing = String(h.ingredient || "").toLowerCase();
    if (keys.some((k) => ALIASES[k].some((w) => ing.includes(w)))) return true;
    const nutAllergy = keys.some((k) => k !== "sesam");
    return nutAllergy && ANY_NUT.test(ing) && !NAMED_NUT.test(ing);
  });
}
