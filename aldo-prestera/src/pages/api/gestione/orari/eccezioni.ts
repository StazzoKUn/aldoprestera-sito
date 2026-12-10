import type { APIRoute } from 'astro';
import { inoltraOrari } from '../../../../lib/gestione';

export const prerender = false;

/** POST { data_da, data_a, etichetta, turni } → nuova eccezione (nessun turno = chiuso) */
export const POST: APIRoute = (ctx) => inoltraOrari(ctx, 'POST', '/eccezioni');
