// Logica PURA dello sconto (nessun accesso al DB). È l'UNICO punto in cui si calcola il prezzo di vendita:
// sito, pannello e ordini leggono il risultato da qui.
// - `prezzo` è il listino e non viene mai toccato dallo sconto;
// - tipo "prezzo": sconto_valore è il prezzo finale in euro (se non è sotto il listino, lo sconto si ignora);
// - tipo "percentuale": sconto_valore è la % tolta dal listino, arrotondata ai 10 centesimi per difetto;
// - sconto_dal / sconto_al: giorni di Roma, estremi compresi; vuoti = senza limite.
import { Prisma, type TipoSconto } from "../../generated/prisma/client.js";
import { oggiRoma } from "../../lib/tempo.js";

export type CampiSconto = {
  prezzo: Prisma.Decimal;
  sconto_tipo: TipoSconto | null;
  sconto_valore: Prisma.Decimal | null;
  sconto_dal: Date | null; // DATE: Prisma la restituisce a mezzanotte UTC
  sconto_al: Date | null;
};

/** DATE del database → "YYYY-MM-DD" */
export const giorno = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

/** Prezzo scontato valido nel giorno indicato (YYYY-MM-DD), oppure null se vale il listino */
export function prezzoScontato(p: CampiSconto, ymd = oggiRoma()): Prisma.Decimal | null {
  const { prezzo, sconto_tipo, sconto_valore } = p;
  if (!sconto_tipo || !sconto_valore) return null;
  const dal = giorno(p.sconto_dal);
  const al = giorno(p.sconto_al);
  if ((dal && ymd < dal) || (al && ymd > al)) return null;

  const finale =
    sconto_tipo === "prezzo"
      ? sconto_valore
      : prezzo.mul(new Prisma.Decimal(100).minus(sconto_valore)).div(100).toDecimalPlaces(1, Prisma.Decimal.ROUND_DOWN);
  return finale.greaterThan(0) && finale.lessThan(prezzo) ? finale : null;
}

/** Prodotto come esce dall'API: listino in `prezzo`, prezzo da far pagare oggi in `prezzo_finale` */
export function conPrezzo<T extends CampiSconto>(p: T, ymd = oggiRoma()) {
  const scontato = prezzoScontato(p, ymd);
  return {
    ...p,
    sconto_dal: giorno(p.sconto_dal),
    sconto_al: giorno(p.sconto_al),
    in_sconto: scontato !== null,
    prezzo_finale: scontato ?? p.prezzo,
  };
}
