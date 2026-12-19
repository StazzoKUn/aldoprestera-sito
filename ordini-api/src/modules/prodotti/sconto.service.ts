// Sconti: lettura per il pannello e impostazione su uno o più prodotti insieme.
import { prisma } from "../../db/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { badRequest } from "../../lib/errors.js";
import { conPrezzo } from "./sconto.logica.js";
import type { ScontiInput } from "./sconto.schemas.js";

export async function listaProdotti() {
  const prodotti = await prisma.prodotto.findMany({ where: { attivo: true }, orderBy: { id: "asc" } });
  return { data: prodotti.map((p) => conPrezzo(p)) };
}

/** Tutto o niente: se un prodotto non va bene non si modifica nessuno. Restituisce la lista aggiornata. */
export async function impostaSconti({ prodotto_ids, sconto }: ScontiInput) {
  const ids = [...new Set(prodotto_ids)];
  await prisma.$transaction(async (tx) => {
    const prodotti = await tx.prodotto.findMany({ where: { id: { in: ids } } });
    if (prodotti.length !== ids.length) throw badRequest("Uno o più prodotti non esistono");

    if (sconto?.tipo === "prezzo") {
      const valore = new Prisma.Decimal(sconto.valore);
      const errati = prodotti.filter((p) => !valore.lessThan(p.prezzo));
      if (errati.length > 0) {
        throw badRequest(
          "Il prezzo scontato deve essere più basso del listino",
          errati.map((p) => ({ path: "sconto.valore", message: `${p.nome}: listino ${p.prezzo.toFixed(2)}` })),
        );
      }
    }

    await tx.prodotto.updateMany({
      where: { id: { in: ids } },
      data: {
        sconto_tipo: sconto?.tipo ?? null,
        sconto_valore: sconto?.valore ?? null,
        sconto_dal: sconto?.dal ? new Date(sconto.dal) : null,
        sconto_al: sconto?.al ? new Date(sconto.al) : null,
      },
    });
  });
  return listaProdotti();
}
