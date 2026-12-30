import { ownRecipe } from "@/lib/household";
import { db } from "@/lib/db";
import { reviseRecipe } from "@/lib/importer";
import { ok, fail, body } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req, { params }) {
  try {
    const { instruction, withId, withRecipe, draft } = await body(req);
    if (!instruction?.trim() && !withId && !withRecipe) throw new Error("Skriv vad som ska ändras.");
    // "nytt" betyder ett recept som ännu inte är sparat: då skickas det med i anropet.
    let base = draft;
    if (params.id !== "nytt") {
      await ownRecipe(params.id);
      const [r] = await db()(`select body from recipes where id = $1`, [params.id]);
      if (!r) return fail("Receptet finns inte.", 404);
      // Har receptet redan ändrats men inte sparats, bygg vidare på den versionen.
      base = draft?.groups ? { ...draft, source: r.body.source, image: r.body.image } : r.body;
    }
    if (!base?.groups) throw new Error("Receptet saknas.");
    let other = null;
    if (withId) {
      await ownRecipe(withId);
      const [o] = await db()(`select body from recipes where id = $1 and deleted_at is null`, [withId]);
      if (!o) throw new Error("Det andra receptet finns inte.");
      other = o.body;
    } else if (withRecipe?.groups) {
      // Ett recept som just lästs in från en länk eller ett foto, utan att sparas.
      other = withRecipe;
    }
    const text = instruction?.trim() || `Lägg till ${other.title} i receptet.`;
    const recipe = await reviseRecipe(base, text, other);
    return ok({ recipe });
  } catch (e) {
    return fail(e);
  }
}
