// Sessione di Aldo lato sito: cookie, controllo dell'Origin e verifica presso ordini-api.
// Il browser parla solo con /api/gestione/*: il token di sessione sta nel cookie HttpOnly
// e viene inoltrato all'API dal server del sito (header X-Sessione).
import type { AstroCookies } from 'astro';
import { ApiError, call } from './ordini-api';

export const COOKIE = 'aldo_sessione';
const TRENTA_GIORNI = 30 * 24 * 3600;

export interface Utente {
  id: string;
  username: string;
  nome: string;
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

export const setSessionCookie = (cookies: AstroCookies, token: string) =>
  cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: !import.meta.env.DEV, // fuori dallo sviluppo solo su HTTPS
    path: '/',
    maxAge: TRENTA_GIORNI,
  });

export const clearSessionCookie = (cookies: AstroCookies) => cookies.delete(COOKIE, { path: '/' });

/** Le richieste che scrivono devono arrivare dal sito stesso (difesa extra oltre a SameSite=Strict) */
export const originOk = (request: Request) => {
  const origin = request.headers.get('origin');
  return origin !== null && origin === new URL(request.url).origin;
};

/** Scheda ordine restituita da ordini-api per il pannello (importi in euro, id come stringa) */
export interface Scheda {
  id: string;
  numero_ordine: string;
  /** Codice della pagina di stato /ordine/<codice>; assente se l'API è una versione vecchia */
  codice_pubblico?: string;
  stato: 'ricevuto' | 'accettato' | 'consegnato' | 'rifiutato' | 'annullato' | 'bozza';
  motivo_stato: string | null;
  scaduto: boolean;
  modalita: 'consegna' | 'asporto';
  orario_richiesto: string;
  creato_il: string;
  aggiornato_il: string;
  nome_cliente: string;
  telefono_cliente: string;
  cliente_email: string;
  metodo_pagamento: string;
  indirizzo: string | null;
  citofono: string | null;
  note: string | null;
  righe: { id: string; nome_prodotto: string; quantita: number; prezzo_unitario: number; /** Listino, solo se la riga era scontata */ prezzo_listino?: number | null; totale_riga: number }[];
  costo_consegna: number;
  totale: number;
}

/** Scheda prenotazione restituita da ordini-api per il pannello (nome e telefono letti da Cliente) */
export interface SchedaPrenotazione {
  id: string;
  /** Codice della pagina di stato /prenotazione/<codice> */
  codice_pubblico: string;
  stato: 'richiesta' | 'confermata' | 'rifiutata' | 'annullata';
  motivo_stato: string | null;
  scaduta: boolean;
  persone: number;
  inizio: string;
  note: string | null;
  tavolo_note: string | null;
  creato_il: string;
  aggiornato_il: string;
  nome_cliente: string;
  telefono_cliente: string | null;
  cliente_email: string;
}

/**
 * Esegue un'azione del pannello: controlla l'Origin (se scrive) e la sessione nel cookie, poi
 * traduce gli errori di ordini-api in risposte chiare (401 sessione scaduta, 400/404/409 con il
 * messaggio dell'API, altrimenti 503 generico: dettagli solo nei log).
 */
export async function pannello(
  ctx: { request: Request; cookies: AstroCookies },
  /** `dettagli`: nei 400 di validazione aggiunge i messaggi precisi dell'API (es. «turni sovrapposti») */
  opts: { write?: boolean; dettagli?: boolean },
  run: (session: string) => Promise<unknown>,
): Promise<Response> {
  if (opts.write && !originOk(ctx.request)) return json({ ok: false, error: 'Richiesta non valida.' }, 403);
  const session = ctx.cookies.get(COOKIE)?.value;
  if (!session) return json({ ok: false, error: 'Accesso richiesto.' }, 401);
  try {
    return json({ ok: true, ...((await run(session)) as object) });
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) return json({ ok: false, error: 'Sessione scaduta: accedi di nuovo.' }, 401);
      if ([400, 404, 409].includes(err.status)) {
        const dettagli = opts.dettagli && err.status === 400 ? err.apiDetails : [];
        const error = dettagli.length ? dettagli.join(' · ') : (err.apiMessage ?? 'Operazione non valida.');
        return json({ ok: false, error }, err.status);
      }
    }
    console.error('[gestione] errore', err);
    return json({ ok: false, error: 'Servizio non disponibile.' }, 503);
  }
}

/** Utente della sessione nel cookie, o null (sessione assente, scaduta o API non raggiungibile → errore) */
export async function currentUser(cookies: AstroCookies): Promise<Utente | null> {
  const token = cookies.get(COOKIE)?.value;
  if (!token) return null;
  try {
    return await call<Utente>('/accesso/me', { session: token });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

/**
 * Inoltra a ordini-api una modifica degli orari prenotabili (corpo JSON così com'è: lo valida l'API).
 * Il browser usa solo POST; il metodo vero verso l'API (PATCH/PUT/DELETE) lo sceglie la route del sito.
 */
export async function inoltraOrari(
  ctx: { request: Request; cookies: AstroCookies },
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
): Promise<Response> {
  let body: unknown;
  if (method !== 'DELETE') {
    try {
      body = await ctx.request.json();
    } catch {
      return json({ ok: false, error: 'Richiesta non valida.' }, 400);
    }
  }
  return pannello(ctx, { write: true, dettagli: true }, (session) =>
    call<object>(`/gestione/orari-prenotazioni${path}`, { method, body, session }),
  );
}
