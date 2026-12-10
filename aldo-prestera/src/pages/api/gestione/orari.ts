import type { APIRoute } from 'astro';
import { pannello } from '../../../lib/gestione';
import { call } from '../../../lib/ordini-api';

export const prerender = false;

/** GET: impostazioni, settimana standard, eccezioni e prenotazioni rimaste fuori orario (tutto da ordini-api) */
export const GET: APIRoute = (ctx) => pannello(ctx, {}, (session) => call<object>('/gestione/orari-prenotazioni', { session }));
