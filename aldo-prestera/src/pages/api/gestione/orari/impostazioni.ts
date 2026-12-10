import type { APIRoute } from 'astro';
import { inoltraOrari } from '../../../../lib/gestione';

export const prerender = false;

/** POST { intervallo_minuti?, anticipo_minimo_minuti?, giorni_anticipo? } → cambia solo ciò che è presente */
export const POST: APIRoute = (ctx) => inoltraOrari(ctx, 'PATCH', '/impostazioni');
