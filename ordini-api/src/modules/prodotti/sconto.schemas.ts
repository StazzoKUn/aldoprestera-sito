// Input degli sconti dal pannello di Aldo.
import { z } from "zod";
import { idSchema, importoSchema } from "../../lib/schemas.js";

// Giorno di calendario "YYYY-MM-DD" realmente esistente
const giornoSchema = z.iso.date({ message: "data non valida (formato AAAA-MM-GG)" });

const sconto = z
  .strictObject({
    tipo: z.enum(["prezzo", "percentuale"]),
    valore: importoSchema, // euro (prezzo finale) oppure percentuale
    dal: giornoSchema.nullish(),
    al: giornoSchema.nullish(),
  })
  .superRefine((v, ctx) => {
    const n = Number(v.valore);
    if (v.tipo === "percentuale" && (n < 1 || n > 99)) {
      ctx.addIssue({ code: "custom", path: ["valore"], message: "la percentuale va da 1 a 99" });
    }
    if (v.tipo === "prezzo" && n <= 0) ctx.addIssue({ code: "custom", path: ["valore"], message: "il prezzo deve essere maggiore di 0" });
    if (v.dal && v.al && v.al < v.dal) ctx.addIssue({ code: "custom", path: ["al"], message: "la fine non può precedere l'inizio" });
  });

export const scontiSchema = z.strictObject({
  prodotto_ids: z.array(idSchema).min(1).max(500),
  sconto: sconto.nullable(),
});

export type ScontiInput = z.infer<typeof scontiSchema>;
