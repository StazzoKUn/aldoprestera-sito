import type { APIRoute } from 'astro';
import { getReservationDays } from '../../lib/ordini-api';

export const prerender = false;

/**
 * GET /api/prenotazione-slot → giorni prenotabili con gli arrivi disponibili, come li decide ordini-api
 * (settimana standard, eccezioni e intervallo impostati da Aldo). Il sito non calcola niente.
 */
export const GET: APIRoute = async () => {
  try {
    const days = await getReservationDays();
    return new Response(JSON.stringify({ days }), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('[prenotazione-slot] lettura degli orari da ordini-api fallita', err);
    return new Response(JSON.stringify({ error: 'Orari non disponibili.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
};
