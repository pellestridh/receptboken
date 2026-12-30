"use client";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { prepare } from "@/lib/prepareFiles";

// Ändra ett recept med Claude: fritt önskemål, eller hämta en del från ett annat recept,
// till exempel rotselleripurén i stället för kokt potatis. Det andra receptet kan vara ett av era,
// en länk eller ett foto. Fungerar för sparade recept och för nya.
export default function ClaudeEdit({ id = "nytt", recipe, recipes = [], onResult }) {
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [picking, setPicking] = useState(false);
  const [src, setSrc] = useState("egna"); // egna | lank | foto
  const [q, setQ] = useState("");
  const [link, setLink] = useState("");
  const [files, setFiles] = useState([]);
  const [other, setOther] = useState(null); // { id?, title, recipe? }
  const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u0303\u0327]/g, "").normalize("NFC");
  const hits = useMemo(() => {
    const w = fold(q).split(/\s+/).filter(Boolean);
    const pool = recipes.filter((r) => r.id !== id);
    const list = w.length ? pool.filter((r) => w.every((x) => fold(`${r.title} ${r.type}`).includes(x))) : pool.filter((r) => /tillbehör|sås|bröd/i.test(r.type || ""));
    return list.slice(0, 8);
  }, [q, recipes, id]);

  // Läser in det andra receptet från länk eller foto, utan att spara det.
  async function fetchOther() {
    setBusy("Läser in det andra receptet …"); setErr("");
    try {
      const input = src === "lank" ? { url: link.trim(), force: true } : { files: await prepare(files) };
      const d = await api("/api/import", { method: "POST", json: input });
      if (!d.recipe) throw new Error("Receptet gick inte att läsa.");
      setOther({ title: d.recipe.title, recipe: d.recipe }); setPicking(false); setLink(""); setFiles([]);
    } catch (e) { setErr(e.message); } finally { setBusy(""); }
  }

  async function go() {
    if (!ask.trim() && !other) return;
    setBusy("Claude ändrar receptet …"); setErr("");
    try {
      const d = await api(`/api/recipes/${id}/revise`, { method: "POST", json: { instruction: ask.trim(), withId: other?.id, withRecipe: other?.recipe, draft: recipe } });
      onResult(d.recipe); setAsk(""); setOther(null); setPicking(false); setQ("");
    } catch (e) { setErr(e.message); } finally { setBusy(""); }
  }

  return (
    <div className="panel narrow claudeedit" style={{ marginTop: 0, marginBottom: "1.5rem" }}>
      <h2 style={{ fontSize: "1.5rem" }}>Ändra med Claude</h2>
      <p className="hint">Skriv vad som ska ändras, till exempel "mer citron och dill i stället för persilja", eller hämta en del från ett annat recept.</p>
      {other && <p className="ce-other">Hämtar från <b>{other.title}</b> <button className="link" type="button" onClick={() => setOther(null)}>Ta bort</button></p>}
      {!other && (picking ? (
        <div className="ce-pick">
          <div className="boxseg small" role="tablist">{[["egna", "Era recept"], ["lank", "Länk"], ["foto", "Foto"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={src === k} onClick={() => setSrc(k)}>{l}</button>)}</div>
          {src === "egna" && <>
            <input className="tin" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sök bland era recept, till exempel rotselleri" />
            <div className="frow">{hits.map((r) => <button key={r.id} type="button" className="chip" onClick={() => { setOther({ id: r.id, title: r.title }); setPicking(false); }}>{r.title}</button>)}</div>
            {!hits.length && <p className="muted">Inget recept matchar.</p>}
          </>}
          {src === "lank" && <>
            <input className="tin" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://… länk till till exempel rotselleripuré" />
            <span><button className="btn ghost" type="button" disabled={!/^https?:\/\//.test(link.trim()) || !!busy} onClick={fetchOther}>Hämta receptet</button></span>
          </>}
          {src === "foto" && <>
            <span className="arow">
              <label className="btn ghost">Ta foto<input className="vh" type="file" accept="image/*" capture="environment" onChange={(e) => { setFiles([...files, ...e.target.files]); e.target.value = ""; }} /></label>
              <label className="btn ghost">Välj bild<input className="vh" type="file" accept="image/*,application/pdf" multiple onChange={(e) => { setFiles([...files, ...e.target.files]); e.target.value = ""; }} /></label>
            </span>
            {files.length > 0 && <p className="muted">{files.length} {files.length === 1 ? "bild vald" : "bilder valda"} <button className="link" type="button" onClick={() => setFiles([])}>Ta bort</button></p>}
            <span><button className="btn ghost" type="button" disabled={!files.length || !!busy} onClick={fetchOther}>Läs in receptet</button></span>
          </>}
          <button className="link" type="button" onClick={() => setPicking(false)} style={{ justifySelf: "start" }}>Avbryt</button>
        </div>
      ) : (
        <p><button className="link" type="button" onClick={() => setPicking(true)}>Hämta en del från ett annat recept: era recept, en länk eller ett foto ›</button></p>
      ))}
      <textarea className="tin" rows={3} value={ask} onChange={(e) => setAsk(e.target.value)}
        placeholder={other ? `Till exempel "byt den kokta potatisen mot ${other.title.toLowerCase()}"` : ""} />
      <div className="arow">
        <button className="btn" type="button" disabled={!!busy || (!ask.trim() && !other)} onClick={go}>Ändra receptet</button>
        {busy && <span className="muted"><span className="spinner" />{busy}</span>}
        {err && <span className="err">{err}</span>}
      </div>
    </div>
  );
}
