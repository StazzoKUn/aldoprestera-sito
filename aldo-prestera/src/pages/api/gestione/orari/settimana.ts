import type { APIRoute } from 'astro';
import { inoltraOrari } from '../../../../lib/gestione';

export const prerender = false;

/** POST { turni: [{ giorno_settimana, nome, primo_arrivo, ultimo_arrivo, intervallo_minuti }] } → sostituisce tutta la settimana */
export const POST: APIRoute = (ctx) => inoltraOrari(ctx, 'PUT', '/settimana');
