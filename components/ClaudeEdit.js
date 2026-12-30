"use client";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";

// Ändra ett recept med Claude: fritt önskemål, eller hämta en del från ett annat recept,
// till exempel rotselleripurén i stället för kokt potatis. Fungerar för sparade recept och för nya.
export default function ClaudeEdit({ id = "nytt", recipe, recipes = [], onResult }) {
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState("");
  const [other, setOther] = useState(null);
  const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u0303\u0327]/g, "").normalize("NFC");
  const hits = useMemo(() => {
    const w = fold(q).split(/\s+/).filter(Boolean);
    const pool = recipes.filter((r) => r.id !== id);
    const list = w.length ? pool.filter((r) => w.every((x) => fold(`${r.title} ${r.type}`).includes(x))) : pool.filter((r) => /tillbehör|sås|bröd/i.test(r.type || ""));
    return list.slice(0, 8);
  }, [q, recipes, id]);

  async function go() {
    if (!ask.trim() && !other) return;
    setBusy(true); setErr("");
    try {
      const d = await api(`/api/recipes/${id}/revise`, { method: "POST", json: { instruction: ask.trim(), withId: other?.id, draft: recipe } });
      onResult(d.recipe); setAsk(""); setOther(null); setPicking(false); setQ("");
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="panel narrow claudeedit" style={{ marginTop: 0, marginBottom: "1.5rem" }}>
      <h2 style={{ fontSize: "1.5rem" }}>Ändra med Claude</h2>
      <p className="hint">Skriv vad som ska ändras, till exempel "mer citron och dill i stället för persilja" eller "gör den för 6 personer och lite starkare".</p>
      {other && (
        <p className="ce-other">Hämtar från <b>{other.title}</b> <button className="link" type="button" onClick={() => setOther(null)}>Ta bort</button></p>
      )}
      <textarea className="tin" rows={3} value={ask} onChange={(e) => setAsk(e.target.value)}
        placeholder={other ? `Till exempel "byt den kokta potatisen mot ${other.title.toLowerCase()}"` : ""} />
      {!other && (picking ? (
        <div className="ce-pick">
          <input className="tin" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sök bland era recept, till exempel rotselleri" autoFocus />
          <div className="frow">{hits.map((r) => <button key={r.id} type="button" className="chip" onClick={() => { setOther(r); setPicking(false); }}>{r.title}</button>)}</div>
          {!hits.length && <p className="muted">Inget recept matchar.</p>}
          <button className="link" type="button" onClick={() => setPicking(false)}>Avbryt</button>
        </div>
      ) : (
        <p><button className="link" type="button" onClick={() => setPicking(true)}>Hämta en del från ett annat recept, till exempel ett tillbehör ›</button></p>
      ))}
      <div className="arow">
        <button className="btn" type="button" disabled={busy || (!ask.trim() && !other)} onClick={go}>Ändra receptet</button>
        {busy && <span className="muted"><span className="spinner" />Claude ändrar receptet …</span>}
        {err && <span className="err">{err}</span>}
      </div>
    </div>
  );
}
