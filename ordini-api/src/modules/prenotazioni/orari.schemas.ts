// Validazione degli input per impostare gli orari prenotabili (pannello di Aldo).
// Gli orari arrivano come "HH:MM" (ore 00–29: "25:00" è l'una di notte del giorno dopo) e diventano
// minuti dalla mezzanotte; l'intervallo è in minuti, tra 5 e 180.
import { z } from "zod";
import { parseOra, turniSovrapposti } from "./orari.logica.js";

const ora = z
  .string()
  .transform((v, ctx) => {
    const m = parseOra(v);
    if (m === null) ctx.addIssue({ code: "custom", message: "formato HH:MM (ore da 00 a 29)" });
    return m ?? 0;
  });

const intervallo = z.number().int().min(5).max(180);

const turnoBase = {
  nome: z.string().trim().min(1).max(50),
  primo_arrivo: ora,
  ultimo_arrivo: ora,
  // Vuoto: vale l'intervallo globale
  intervallo_minuti: intervallo.nullish().transform((v) => v ?? null),
};

const ultimoDopoPrimo = { message: "l'ultimo arrivo non può precedere il primo", path: ["ultimo_arrivo"] };

const turnoEccezioneSchema = z.strictObject(turnoBase).refine((t) => t.ultimo_arrivo >= t.primo_arrivo, ultimoDopoPrimo);
const turnoSettimanaSchema = z
  .strictObject({ giorno_settimana: z.number().int().min(0).max(6), ...turnoBase })
  .refine((t) => t.ultimo_arrivo >= t.primo_arrivo, ultimoDopoPrimo);

// Impostazioni globali: si cambia solo ciò che è presente nel body
export const impostazioniSchema = z
  .strictObject({
    intervallo_minuti: intervallo,
    anticipo_minimo_minuti: z.number().int().min(0).max(1440),
    giorni_anticipo: z.number().int().min(0).max(90),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "indica almeno un valore da cambiare" });

// Settimana standard: sostituisce TUTTI i turni. Nessun turno in un giorno = chiuso.
export const settimanaSchema = z.strictObject({
  turni: z
    .array(turnoSettimanaSchema)
    .max(42)
    .superRefine((turni, ctx) => {
      for (let g = 0; g <= 6; g++) {
        const del = turni.filter((t) => t.giorno_settimana === g).map((t) => ({ primo: t.primo_arrivo, ultimo: t.ultimo_arrivo }));
        if (turniSovrapposti(del)) ctx.addIssue({ code: "custom", message: `turni sovrapposti nel giorno ${g}` });
      }
    }),
});

// Eccezione: una data o un periodo (data_da…data_a inclusi). Senza turni = chiuso.
export const eccezioneSchema = z
  .strictObject({
    data_da: z.iso.date(),
    data_a: z.iso.date(),
    etichetta: z.string().trim().min(1).max(100),
    turni: z
      .array(turnoEccezioneSchema)
      .max(6)
      .default([])
      .refine((turni) => !turniSovrapposti(turni.map((t) => ({ primo: t.primo_arrivo, ultimo: t.ultimo_arrivo }))), {
        message: "turni sovrapposti",
      }),
  })
  .refine((e) => e.data_a >= e.data_da, { message: "la data di fine non può precedere quella di inizio", path: ["data_a"] })
  .refine((e) => (Date.parse(e.data_a) - Date.parse(e.data_da)) / 86_400_000 <= 366, {
    message: "il periodo non può superare un anno",
    path: ["data_a"],
  });

export type Impostazioni = z.infer<typeof impostazioniSchema>;
export type SettimanaInput = z.infer<typeof settimanaSchema>;
export type EccezioneInput = z.infer<typeof eccezioneSchema>;
