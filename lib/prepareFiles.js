// Gör valda filer redo att skickas till Claude: bilder förminskas, PDF och text läses in. Körs i webbläsaren.
import { shrink } from "@/lib/image";

const MAX_BYTES = 4 * 1024 * 1024;

function b64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(new Error("Filen gick inte att läsa."));
    r.readAsDataURL(file);
  });
}
const isImage = (f) => /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp)$/.test((f.name || "").toLowerCase());

// Förminskar så att varje bild håller sig under ungefär 1,5 MB som base64.
async function shrinkFit(f) {
  for (const [max, q] of [[1800, 0.82], [1500, 0.75], [1300, 0.7], [1100, 0.65]]) {
    const d = await shrink(f, max, q);
    if (d.length < 1_500_000) return d;
  }
  return shrink(f, 1000, 0.6);
}

export async function prepare(files) {
  const out = [];
  for (const f of files) {
    const n = (f.name || "").toLowerCase();
    if (isImage(f)) out.push({ mediaType: "image/jpeg", data: await shrinkFit(f) });
    else if (f.type === "application/pdf" || n.endsWith(".pdf")) {
      if (f.size > MAX_BYTES) throw new Error("PDF:en är för stor. Den får vara högst 4 MB.");
      out.push({ mediaType: "application/pdf", data: await b64(f) });
    } else if (/^text\//.test(f.type) || /\.(txt|md)$/.test(n)) out.push({ mediaType: "text/plain", text: await f.text() });
    else throw new Error(`Filtypen för ${f.name} går inte att läsa. Använd bild, PDF eller textfil.`);
  }
  return out;
}

