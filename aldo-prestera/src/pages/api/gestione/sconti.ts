import type { APIRoute } from 'astro';
import { json, pannello } from '../../../lib/gestione';
import { call } from '../../../lib/ordini-api';

export const prerender = false;

/** GET: prodotti attivi con listino, sconto impostato e prezzo di oggi */
export const GET: APIRoute = (ctx) => pannello(ctx, {}, (session) => call<object>('/gestione/prodotti', { session }));

/** POST { prodotto_ids, sconto: {tipo, valore, dal?, al?} | null } → imposta o toglie lo sconto (lo valida ordini-api) */
export const POST: APIRoute = async (ctx) => {
  let body: unknown;
  try {
    body = await ctx.request.json();
  } catch {
    return json({ ok: false, error: 'Richiesta non valida.' }, 400);
  }
  return pannello(ctx, { write: true, dettagli: true }, (session) => call<object>('/gestione/prodotti/sconti', { method: 'PUT', body, session }));
};
