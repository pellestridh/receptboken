// Ingredienser och steg som vanlig text, en rad per ingrediens eller instruktion, så att ett recept
// kan ändras för hand på telefonen. Rader som inte ändrats behåller allt de hade (skafferi, timer, fri mängd).
// Ingen "@/"-import här.
import { splitAmount } from "./amount";

const n = (x) => String(Math.round(x * 100) / 100).replace(".", ",");
export function itemLine(it) {
  const amt = it.q != null ? `${n(it.q)}${it.q2 != null ? `–${n(it.q2)}` : ""}${it.unit ? ` ${it.unit}` : ""}` : it.amt || "";
  return [amt, it.name].filter(Boolean).join(" ") + (it.note ? `, ${it.note}` : "");
}
export const itemsText = (items) => (items || []).map(itemLine).join("\n");

export function textItems(text, old = []) {
  const byLine = new Map(old.map((it) => [itemLine(it), it]));
  return String(text || "").split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    if (byLine.has(line)) return byLine.get(line);
    const [main, ...rest] = line.split(",");
    const a = splitAmount(main.trim());
    const name = a.name.trim();
    const prev = old.find((o) => o.name.toLowerCase() === name.toLowerCase());
    const it = { q: a.q, unit: a.unit || "", name };
    if (a.q2 != null) it.q2 = a.q2;
    const note = rest.join(",").trim();
    if (note) it.note = note;
    if (prev?.pantry) it.pantry = true;
    if (prev?.shop === false) it.shop = false;
    return it;
  });
}

const stepLine = (s) => (typeof s === "string" ? s : s.t);
export const stepsText = (items) => (items || []).map(stepLine).join("\n");
export function textSteps(text, old = []) {
  const byLine = new Map(old.map((s) => [stepLine(s), s]));
  return String(text || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => byLine.get(l) || l);
}
