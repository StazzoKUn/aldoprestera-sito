// Client (solo server) del backend ordini-api: menù da MariaDB e salvataggio degli ordini.
// Il browser non parla mai con l'API: passa sempre dagli endpoint /api/* di questo sito.
import type { MenuCategory, MenuItem } from '../data/menu';
import type { ReservationDay } from './prenotazione';

const env = (k: string): string | undefined => process.env[k] ?? import.meta.env[k];

const baseUrl = () => (env('ORDINI_API_URL') ?? 'http://127.0.0.1:3000').replace(/\/$/, '');

/** Errore di una chiamata all'API; `status` 0 = API non raggiungibile */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    /** Corpo grezzo della risposta d'errore (JSON { error: { message } } di ordini-api) */
    public detail = '',
  ) {
    super(message);
  }

  /** Messaggi di dettaglio di una validazione fallita (es. "turni sovrapposti"), se ci sono */
  get apiDetails(): string[] {
    try {
      const d = (JSON.parse(this.detail) as { error?: { details?: unknown } }).error?.details;
      return Array.isArray(d) ? d.map((x) => (x as { message?: unknown })?.message).filter((m): m is string => typeof m === 'string') : [];
    } catch {
      return [];
    }
  }

  /** Messaggio d'errore pulito di ordini-api, se c'è (es. "Cambio di stato non consentito") */
  get apiMessage(): string | null {
    try {
      const m = (JSON.parse(this.detail) as { error?: { message?: string } }).error?.message;
      return typeof m === 'string' ? m : null;
    } catch {
      return null;
    }
  }
}

export async function call<T>(path: string, init?: { method?: string; body?: unknown; session?: string }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(baseUrl() + path, {
      method: init?.method ?? 'GET',
      headers: {
        // Segreto condiviso: l'API rifiuta tutto ciò che non arriva dal server del sito
        Authorization: `Bearer ${env('ORDINI_API_TOKEN') ?? ''}`,
        ...(init?.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        // Sessione di Aldo (dal cookie HttpOnly) per le route di gestione
        ...(init?.session ? { 'X-Sessione': init.session } : {}),
      },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    throw new ApiError(`ordini-api non raggiungibile: ${err instanceof Error ? err.message : err}`, 0);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new ApiError(`ordini-api ${init?.method ?? 'GET'} ${path} → ${res.status} ${detail.slice(0, 300)}`, res.status, detail);
  }
  return (await res.json()) as T;
}

/* ---------- Menù ---------- */

interface Prodotto {
  id: string;
  sku: string;
  nome: string;
  descrizione: string | null;
  prezzo: number;
  in_sconto?: boolean;
  prezzo_finale?: number;
}

// Categoria dal prefisso dello SKU (vedi ordini-api/prisma/seed/prodotti-aldo-prestera.ts).
// L'ordine è quello del menù; `oven` = occupa il forno (conta per la capacità degli slot).
const CATEGORIES: { prefix: string; name: string; short: string; oven: boolean }[] = [
  { prefix: 'SPE', name: 'Pizze speciali', short: 'Speciali', oven: true },
  { prefix: 'CLA', name: 'Pizze classiche', short: 'Classiche', oven: true },
  { prefix: 'RIP', name: 'Pizze ripiene', short: 'Ripiene', oven: true },
  { prefix: 'MET', name: 'Pizze al metro', short: 'Al metro', oven: true },
  { prefix: 'SAL', name: 'Saltimbocca', short: 'Saltimbocca', oven: true },
  { prefix: 'FOC', name: 'Focacce', short: 'Focacce', oven: true },
  { prefix: 'FRI', name: 'Fritti', short: 'Fritti', oven: false },
  { prefix: 'DOL', name: 'Dolci', short: 'Dolci', oven: true },
  { prefix: 'BEV', name: 'Bevande', short: 'Bevande', oven: false },
  { prefix: 'BIR', name: 'Birre', short: 'Birre', oven: false },
  { prefix: 'VIN', name: 'Vini', short: 'Vini', oven: false },
];

// Le varianti senza glutine (SPE-SG-…, CLA-SG-…) hanno una categoria a parte, subito dopo la base
const GLUTEN_FREE = new Set(['SPE', 'CLA']);

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function groupMenu(prodotti: Prodotto[]): MenuCategory[] {
  const groups = new Map<string, MenuCategory>();
  const bucket = (prefix: string, sg: boolean): MenuCategory | undefined => {
    const base = CATEGORIES.find((c) => c.prefix === prefix);
    if (!base) return undefined;
    const id = (prefix + (sg ? '-sg' : '')).toLowerCase();
    let cat = groups.get(id);
    if (!cat) {
      cat = {
        id,
        name: sg ? `${base.name} senza glutine` : base.name,
        short: sg ? `${base.short} s.g.` : base.short,
        layout: 'rows',
        oven: base.oven,
        items: [],
      };
      groups.set(id, cat);
    }
    return cat;
  };

  for (const p of prodotti) {
    const [prefix = '', second] = p.sku.split('-');
    const cat = bucket(prefix, GLUTEN_FREE.has(prefix) && second === 'SG');
    if (!cat) continue; // categoria sconosciuta: non ordinabile online finché non viene mappata qui
    const item: MenuItem = { id: p.id, name: p.nome, desc: p.descrizione ? capitalize(p.descrizione) : '', price: p.prezzo };
    if (p.in_sconto && p.prezzo_finale !== undefined) Object.assign(item, { price: p.prezzo_finale, listPrice: p.prezzo });
    cat.items.push(item);
  }

  // Ordine del menù: ogni categoria base seguita dalla sua variante senza glutine
  const order = CATEGORIES.flatMap((c) => [c.prefix.toLowerCase(), `${c.prefix.toLowerCase()}-sg`]);
  return order.flatMap((id) => groups.get(id) ?? []);
}

// In sviluppo niente cache: uno sconto o un prezzo cambiato si vede ricaricando la pagina
const MENU_TTL_MS = import.meta.env.DEV ? 0 : 60_000;
let menuCache: { at: number; menu: MenuCategory[] } | null = null;

/** Menù dei prodotti attivi. In cache per 60 s; se l'API non risponde si usa l'ultima copia, se c'è. */
export async function loadMenu(): Promise<MenuCategory[]> {
  if (menuCache && Date.now() - menuCache.at < MENU_TTL_MS) return menuCache.menu;
  try {
    const prodotti: Prodotto[] = [];
    for (let page = 1; ; page++) {
      const res = await call<{ data: Prodotto[]; pagination: { pagine: number } }>(
        `/prodotti?attivo=true&page_size=100&page=${page}`,
      );
      prodotti.push(...res.data);
      if (page >= res.pagination.pagine) break;
    }
    menuCache = { at: Date.now(), menu: groupMenu(prodotti) };
  } catch (err) {
    if (!menuCache) throw err;
    console.error('[ordini-api] menù non aggiornato, uso la copia in cache', err);
  }
  return menuCache.menu;
}

/* ---------- Ordini ---------- */

interface Cliente {
  id: string;
  email: string;
}

const splitName = (full: string) => {
  const [nome = '', ...rest] = full.trim().split(/\s+/);
  return { nome: nome.slice(0, 100), cognome: (rest.join(' ') || '-').slice(0, 100) };
};

// L'API accetta solo cifre e spazi, con + iniziale facoltativo
const apiPhone = (phone: string) => {
  const p = phone.replace(/[./-]/g, '').trim();
  return /^\+?[0-9 ]{6,20}$/.test(p) ? p : null;
};

/** Cliente con questa email: se esiste lo riusa (senza sovrascriverne i dati), altrimenti lo crea */
async function findOrCreateCliente(c: { name: string; email: string; phone: string }): Promise<string> {
  const email = c.email.trim().toLowerCase();
  const find = async () => {
    const res = await call<{ data: Cliente[] }>(`/clienti?q=${encodeURIComponent(email)}&page_size=20`);
    return res.data.find((x) => x.email.toLowerCase() === email)?.id;
  };
  const existing = await find();
  if (existing) return existing;
  try {
    const created = await call<Cliente>('/clienti', {
      method: 'POST',
      body: { email, ...splitName(c.name), telefono: apiPhone(c.phone) },
    });
    return created.id;
  } catch (err) {
    // due ordini simultanei con la stessa email: l'altro ha già creato il cliente
    if (err instanceof ApiError && err.status === 409) {
      const again = await find();
      if (again) return again;
    }
    throw err;
  }
}

interface Indirizzo {
  id: string;
  via: string;
  cap: string;
  citta: string;
}

/** Indirizzo di consegna del cliente: se già presente (stessa via, CAP e città) lo riusa, altrimenti lo crea */
async function findOrCreateIndirizzo(
  clienteId: string,
  recipient: string,
  d: { street: string; city: string; cap: string; province: string },
): Promise<string> {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const { data } = await call<{ data: Indirizzo[] }>(`/clienti/${clienteId}/indirizzi`);
  const found = data.find((i) => same(i.via, d.street) && i.cap === d.cap && same(i.citta, d.city));
  if (found) return found.id;
  const created = await call<Indirizzo>(`/clienti/${clienteId}/indirizzi`, {
    method: 'POST',
    body: {
      destinatario: recipient.trim().slice(0, 150),
      via: d.street.slice(0, 255),
      cap: d.cap,
      citta: d.city,
      provincia: d.province,
      nazione: 'IT',
      predefinito: data.length === 0,
    },
  });
  return created.id;
}

export interface NewOrder {
  customer: { name: string; email: string; phone: string; intercom: string; notes: string };
  mode: 'consegna' | 'asporto';
  /** Orario richiesto: oggi + slot, calcolato dal server */
  requestedAt: Date;
  pay: string;
  /** { idProdotto: quantità } */
  cart: Record<string, number>;
  /** Costo della consegna in euro (0 per il ritiro): l'API lo somma al totale */
  fee: number;
  /** Solo per la consegna: viene salvato tra gli indirizzi del cliente e collegato all'ordine */
  delivery?: { street: string; city: string; cap: string; province: string };
}

/** Salva l'ordine direttamente in stato "ricevuto": restituisce id, numero e codice pubblico assegnati dal server */
export async function createOrder(o: NewOrder): Promise<{ id: string; number: string; code: string }> {
  const clienteId = await findOrCreateCliente(o.customer);
  const indirizzoId = o.delivery ? await findOrCreateIndirizzo(clienteId, o.customer.name, o.delivery) : null;
  const ordine = await call<{ id: string; numero_ordine: string; codice_pubblico: string }>('/ordini', {
    method: 'POST',
    body: {
      cliente_id: clienteId,
      indirizzo_spedizione_id: indirizzoId,
      stato: 'ricevuto',
      modalita: o.mode,
      orario_richiesto: o.requestedAt.toISOString(),
      metodo_pagamento: o.pay,
      nome_cliente: o.customer.name.trim(),
      telefono_cliente: o.customer.phone.trim(),
      citofono: o.customer.intercom.trim() || null,
      costo_consegna: o.fee,
      note: o.customer.notes.trim() || null,
      righe: Object.entries(o.cart).map(([prodotto_id, quantita]) => ({ prodotto_id, quantita })),
    },
  });
  return { id: ordine.id, number: ordine.numero_ordine, code: ordine.codice_pubblico };
}

/* ---------- Prenotazioni tavolo ---------- */

export interface NewReservation {
  customer: { name: string; email: string; phone: string; notes: string };
  people: number;
  /** Orario di arrivo prenotato, calcolato dal server dal giorno e dallo slot scelti */
  start: Date;
}

/**
 * Salva la richiesta (stato "richiesta"). Nome e telefono stanno solo su Cliente (nessun duplicato
 * sulla prenotazione): se il cliente esiste già li aggiorna con quelli appena inseriti.
 * Gli ordini già fatti non cambiano, hanno la loro copia.
 */
export async function createReservation(r: NewReservation): Promise<{ id: string; code: string }> {
  const clienteId = await findOrCreateCliente(r.customer);
  const telefono = apiPhone(r.customer.phone);
  await call(`/clienti/${clienteId}`, {
    method: 'PATCH',
    body: { ...splitName(r.customer.name), ...(telefono ? { telefono } : {}) },
  });
  const p = await call<{ id: string; codice_pubblico: string }>('/prenotazioni', {
    method: 'POST',
    body: {
      cliente_id: clienteId,
      persone: r.people,
      inizio: r.start.toISOString(),
      note: r.customer.notes.trim() || null,
    },
  });
  return { id: p.id, code: p.codice_pubblico };
}

/** Giorni e arrivi prenotabili adesso, con le regole di Aldo (settimana, eccezioni, intervallo) */
export const getReservationDays = async () => (await call<{ giorni: ReservationDay[] }>('/prenotazioni/orari')).giorni;

export type ReservationState = 'richiesta' | 'confermata' | 'rifiutata' | 'annullata';

/** Risposta dell'API per la pagina di attesa della prenotazione */
export interface PublicReservation {
  stato: ReservationState;
  motivo_stato: string | null;
  persone: number;
  inizio: string;
  note: string | null;
  attesa_secondi: number;
  appena_scaduta: boolean;
  /** Solo se la richiesta è scaduta proprio ora: serve per l'email, non va mandato al browser */
  contatto: { nome: string; email: string } | null;
}

export const getPublicReservation = (code: string) =>
  call<PublicReservation>(`/prenotazioni/pubblico/${encodeURIComponent(code)}`);

/* ---------- Pagina di attesa ---------- */

export type OrderState = 'bozza' | 'ricevuto' | 'accettato' | 'consegnato' | 'rifiutato' | 'annullato';

/** Risposta dell'API per la pagina di attesa (importi già in euro) */
export interface PublicOrder {
  numero_ordine: string;
  /** Aggiunto dal sito (non dall'API): codice usato per chiamare getPublicOrder */
  codice?: string;
  stato: OrderState;
  motivo_stato: string | null;
  modalita: 'consegna' | 'asporto';
  orario_richiesto: string;
  metodo_pagamento: string;
  attesa_secondi: number;
  costo_consegna: number;
  totale: number;
  righe: { nome_prodotto: string; quantita: number; totale_riga: number }[];
  appena_scaduto: boolean;
  /** Solo se l'ordine è scaduto proprio ora: serve per l'email, non va mandato al browser */
  contatto: { nome: string; email: string } | null;
}

export const getPublicOrder = (code: string) => call<PublicOrder>(`/ordini/pubblico/${encodeURIComponent(code)}`);
