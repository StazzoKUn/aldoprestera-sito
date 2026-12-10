import type { APIRoute } from 'astro';
import { inoltraOrari, json } from '../../../../../lib/gestione';

export const prerender = false;

/** POST (stesso corpo della creazione) → sostituisce data, etichetta e turni dell'eccezione */
export const POST: APIRoute = (ctx) => {
  const id = ctx.params.id ?? '';
  if (!/^\d{1,19}$/.test(id)) return json({ ok: false, error: 'Eccezione non valida.' }, 404);
  return inoltraOrari(ctx, 'PUT', `/eccezioni/${id}`);
};
