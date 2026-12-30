"use client";
import { useState } from "react";
import RecipeBody from "@/components/RecipeBody";
import { accentVar } from "@/lib/format";
import { DISHES, dishesOf } from "@/lib/dishes";
import { HOLIDAYS, holidaysOf } from "@/lib/holidays";
import { itemsText, textItems, stepsText, textSteps } from "@/lib/recipeText";

// Granskning före sparning. Används både för nya recept och för ändringar.
export default function ReviewForm({ recipe, recipes = [], onSave, onDiscard, saveLabel = "Spara i Receptboken", busy, dupWarning }) {
  const [m, setM] = useState({
    title: recipe.title || "", kitchen: recipe.kitchen || "", type: recipe.type || "", base: recipe.base || "",
    minutes: recipe.minutes || "", servings: recipe.servings || "", source: recipe.source?.name || "", difficulty: recipe.difficulty || "",
  });
  const [armed, setArmed] = useState(false);
  const [dishes, setDishes] = useState(() => dishesOf(recipe));
  const [hol, setHol] = useState(() => holidaysOf(recipe));
  const [tags, setTags] = useState(() => (recipe.tags || []).slice());
  const [newTag, setNewTag] = useState("");
  const toggleTag = (t) => setTags((cur) => cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].slice(0, 5));
  const addTag = () => { const t = newTag.trim(); if (t) { const T = t[0].toUpperCase() + t.slice(1); if (!tags.includes(T)) setTags([...tags, T].slice(0, 5)); } setNewTag(""); };
  const tagCount = {};
  for (const r of recipes) for (const t of r.tags || []) tagCount[t] = (tagCount[t] || 0) + 1;
  const tagOpts = [...new Set([...tags, ...Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t]) => t)])];
  // Ingredienser och steg som text, en rad per ingrediens eller instruktion.
  const [eg, setEg] = useState(() => (recipe.groups || []).map((g) => ({ name: g.name || "", text: itemsText(g.items) })));
  const [es, setEs] = useState(() => (recipe.steps || []).map((x) => ({ title: x.title || "", sub: x.sub, text: stepsText(x.items) })));
  const [editing, setEditing] = useState(() => typeof window !== "undefined" && window.location.hash === "#for-hand");
  const setG = (i, k, v) => setEg((cur) => cur.map((g, j) => (j === i ? { ...g, [k]: v } : g)));
  const setS = (i, k, v) => setEs((cur) => cur.map((g, j) => (j === i ? { ...g, [k]: v } : g)));
  const oldItems = (recipe.groups || []).flatMap((g) => g.items || []);
  const oldSteps = (recipe.steps || []).flatMap((x) => x.items || []);
  const toggleHol = (k) => setHol((cur) => cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]);
  const toggleDish = (k) => setDishes((cur) => cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k].slice(-2));
  const opts = (k) => [...new Set([...recipes.map((r) => r[k]), recipe[k]].filter(Boolean))];
  const set = (k) => (e) => setM({ ...m, [k]: e.target.value });

  function result() {
    const d = JSON.parse(JSON.stringify(recipe));
    d.title = m.title.trim() || d.title;
    if (editing) {
      d.groups = eg.map((g) => ({ name: g.name.trim(), items: textItems(g.text, oldItems) })).filter((g) => g.items.length);
      d.steps = es.map((x) => ({ title: x.title.trim(), ...(x.sub ? { sub: x.sub } : {}), items: textSteps(x.text, oldSteps) })).filter((x) => x.items.length);
    }
    d.dishes = dishes;
    d.holidays = hol;
    d.tags = tags;
    d.kitchen = m.kitchen.trim(); d.type = m.type.trim(); d.base = m.base.trim();
    if (m.difficulty) d.difficulty = m.difficulty;
    const mn = parseInt(m.minutes, 10); if (mn > 0) d.minutes = mn;
    const sv = parseInt(m.servings, 10);
    if (sv > 0 && sv !== d.servings) {
      const f = sv / d.servings;
      d.groups.forEach((g) => g.items.forEach((it) => {
        if (it.q != null) it.q = Math.round(it.q * f * 100) / 100;
        if (it.q2 != null) it.q2 = Math.round(it.q2 * f * 100) / 100;
      }));
      d.servings = sv;
    }
    d.source = { ...(d.source || {}), name: m.source.trim() || undefined };
    if (!d.source.name && !d.source.url) delete d.source;
    return d;
  }

  const bar = (
    <div className="savebar">
      <div><b>Granska receptet</b><br /><span className="muted" style={{ fontSize: ".9rem" }}>Ändra rubrik och kategorier vid behov och spara sedan.</span></div>
      <div className="arow">
        {armed
          ? <button className="btn ghost" type="button" onClick={onDiscard}>Tryck igen för att slänga</button>
          : <button className="btn ghost" type="button" onClick={() => { setArmed(true); setTimeout(() => setArmed(false), 4000); }}>Släng</button>}
        <button className="btn" type="button" disabled={busy} onClick={() => onSave(result())}>{busy ? "Sparar …" : saveLabel}</button>
      </div>
    </div>
  );

  const list = (id, k) => (
    <datalist id={id}>{opts(k).map((v) => <option key={v} value={v} />)}</datalist>
  );

  return (
    <article className="r" style={{ "--rc": accentVar(recipe.accent) }}>
      {bar}
      {dupWarning && <p className="warn">{dupWarning}</p>}
      <div className="meta-edit" id="kategorier">
        <label className="fld wide"><span>Rubrik</span><input className="tin" value={m.title} onChange={set("title")} /></label>
        <label className="fld"><span>Kök</span><input className="tin" list="l-kitchen" value={m.kitchen} onChange={set("kitchen")} />{list("l-kitchen", "kitchen")}</label>
        <label className="fld"><span>Del av måltiden</span><input className="tin" list="l-type" value={m.type} onChange={set("type")} />{list("l-type", "type")}</label>
        <label className="fld"><span>Bas</span><input className="tin" list="l-base" value={m.base} onChange={set("base")} />{list("l-base", "base")}</label>
        <label className="fld"><span>Minuter totalt</span><input className="tin" type="number" min="1" inputMode="numeric" value={m.minutes} onChange={set("minutes")} /></label>
        <div className="fld"><span>Nivå</span><div className="frow">{[["enkel", "Enkel"], ["medel", "Medel"], ["avancerad", "Avancerad"]].map(([v, l]) => <button key={v} type="button" className="chip" aria-pressed={m.difficulty === v} onClick={() => setM({ ...m, difficulty: v })}>{l}</button>)}</div></div>
        <label className="fld"><span>Antal {recipe.servingsUnit || "portioner"}</span><input className="tin" type="number" min="1" inputMode="numeric" value={m.servings} onChange={set("servings")} /></label>
        <div className="fld wide"><span>Typ av rätt, en eller två (styr korten i Receptlådan)</span>
          <div className="frow">{DISHES.map((x) => <button key={x.key} type="button" className="chip" aria-pressed={dishes.includes(x.key)} onClick={() => toggleDish(x.key)}>{x.name}</button>)}</div>
        </div>
        <div className="fld wide"><span>Högtid (valfritt)</span>
          <div className="frow">{HOLIDAYS.map((x) => <button key={x.key} type="button" className="chip" aria-pressed={hol.includes(x.key)} onClick={() => toggleHol(x.key)}>{x.name}</button>)}</div>
        </div>
        <div className="fld wide"><span>Egenskaper (valfritt, högst fem)</span>
          <div className="frow">{tagOpts.map((t) => <button key={t} type="button" className="chip" aria-pressed={tags.includes(t)} onClick={() => toggleTag(t)}>{t}</button>)}
            <input className="tin" style={{ maxWidth: "12rem" }} value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} onBlur={addTag} placeholder="Egen, till exempel Grill" />
          </div>
        </div>
        <label className="fld wide"><span>Källa</span><input className="tin" value={m.source} onChange={set("source")} placeholder="Till exempel Köket.se eller en kokbok" /></label>
        <div className="fld wide"><button className="btn" type="button" disabled={busy} onClick={() => onSave(result())}>{busy ? "Sparar …" : saveLabel}</button></div>
      </div>
      <details className="panel handedit" id="for-hand" open={editing} onToggle={(e) => e.currentTarget.open && setEditing(true)}>
        <summary><h2>Ändra ingredienser och steg för hand</h2> <span className="muted">Byt ut, lägg till eller ta bort</span></summary>
        <p className="hint">En rad per ingrediens, med mängd först: "500 g rotselleri, i bitar". En rad per instruktion i stegen. Töm en ruta för att ta bort gruppen eller steget.</p>
        <h3>Ingredienser</h3>
        {eg.map((g, i) => (
          <div className="hegroup" key={i}>
            <input className="tin" value={g.name} onChange={(e) => setG(i, "name", e.target.value)} placeholder="Rubrik, till exempel Sås (valfritt)" />
            <textarea className="tin" rows={Math.max(3, g.text.split("\n").length + 1)} value={g.text} onChange={(e) => setG(i, "text", e.target.value)} />
          </div>
        ))}
        <button className="btn ghost" type="button" onClick={() => setEg([...eg, { name: "", text: "" }])}>Lägg till ingrediensgrupp</button>
        <h3>Gör så här</h3>
        {es.map((x, i) => (
          <div className="hegroup" key={i}>
            <input className="tin" value={x.title} onChange={(e) => setS(i, "title", e.target.value)} placeholder={`Steg ${i + 1}, rubrik`} />
            <textarea className="tin" rows={Math.max(3, Math.ceil(x.text.length / 45) + 1)} value={x.text} onChange={(e) => setS(i, "text", e.target.value)} />
          </div>
        ))}
        <button className="btn ghost" type="button" onClick={() => setEs([...es, { title: "", text: "" }])}>Lägg till steg</button>
        <div style={{ marginTop: ".8rem" }}><button className="btn" type="button" disabled={busy} onClick={() => onSave(result())}>{busy ? "Sparar …" : saveLabel}</button></div>
      </details>
      {recipe.image && <div className="rhero"><img src={recipe.image} alt="" referrerPolicy="no-referrer" /></div>}
      <header className="rhead"><h1>{m.title}</h1>{recipe.lede && <p className="lede">{recipe.lede}</p>}</header>
      <RecipeBody recipe={editing ? result() : recipe} id="preview" />
      <div style={{ marginTop: "2rem" }}>{bar}</div>
    </article>
  );
}
