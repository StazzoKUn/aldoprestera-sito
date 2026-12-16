// Route del pannello di Aldo. Montate in app.ts DOPO authenticate (token del sito)
// e con richiediSessione: servono sia il token sia la sessione di Aldo.
import { Router } from "express";
import { idParams } from "../../lib/schemas.js";
import { gestioneStatoSchema, storicoQuery } from "./gestione.schemas.js";
import { scontiSchema } from "../prodotti/sconto.schemas.js";
import * as sconti from "../prodotti/sconto.service.js";
import { prenotazioneStatoSchema, prenotazioneTavoloSchema } from "../prenotazioni/prenotazioni.schemas.js";
import { eccezioneSchema, impostazioniSchema, settimanaSchema } from "../prenotazioni/orari.schemas.js";
import * as orari from "../prenotazioni/orari.service.js";
import * as prenotazioni from "../prenotazioni/prenotazioni.service.js";
import * as service from "./gestione.service.js";

export const gestioneRouter = Router();

// Le tre liste (da accettare, in corso, chiusi oggi) + gli id scaduti in questa lettura
gestioneRouter.get("/ordini", async (_req, res) => {
  res.json(await service.listaPannello());
});

// Storico con ricerca: ?q=numero|nome|telefono&data=AAAA-MM-GG&page=1
gestioneRouter.get("/ordini/storico", async (req, res) => {
  res.json(await service.storico(storicoQuery.parse(req.query)));
});

gestioneRouter.post("/ordini/:id/stato", async (req, res) => {
  const { id } = idParams.parse(req.params);
  res.json(await service.impostaStato(id, gestioneStatoSchema.parse(req.body)));
});

// ---- Prenotazioni tavolo

// Le liste (da confermare, confermate, chiuse) da oggi in avanti + gli id scaduti in questa lettura
gestioneRouter.get("/prenotazioni", async (_req, res) => {
  res.json(await prenotazioni.listaPannello());
});

gestioneRouter.post("/prenotazioni/:id/stato", async (req, res) => {
  const { id } = idParams.parse(req.params);
  res.json(await prenotazioni.impostaStato(id, prenotazioneStatoSchema.parse(req.body)));
});

// Promemoria libero di Aldo sul tavolo ("T3+T4 uniti")
gestioneRouter.patch("/prenotazioni/:id/tavolo", async (req, res) => {
  const { id } = idParams.parse(req.params);
  res.json(await prenotazioni.impostaTavolo(id, prenotazioneTavoloSchema.parse(req.body)));
});

// ---- Orari prenotabili (settimana standard, eccezioni per data o periodo, intervallo tra gli arrivi)
// Ogni risposta contiene lo stato completo + `prenotazioni_fuori_orario` (richieste e confermate che le regole lasciano fuori).

gestioneRouter.get("/orari-prenotazioni", async (_req, res) => {
  res.json(await orari.leggiOrari());
});

// Impostazioni globali: si cambia solo ciò che è nel body
gestioneRouter.patch("/orari-prenotazioni/impostazioni", async (req, res) => {
  res.json(await orari.aggiornaImpostazioni(impostazioniSchema.parse(req.body)));
});

// Sostituisce tutta la settimana standard
gestioneRouter.put("/orari-prenotazioni/settimana", async (req, res) => {
  res.json(await orari.sostituisciSettimana(settimanaSchema.parse(req.body)));
});

gestioneRouter.post("/orari-prenotazioni/eccezioni", async (req, res) => {
  res.status(201).json(await orari.creaEccezione(eccezioneSchema.parse(req.body)));
});

gestioneRouter.put("/orari-prenotazioni/eccezioni/:id", async (req, res) => {
  const { id } = idParams.parse(req.params);
  res.json(await orari.aggiornaEccezione(id, eccezioneSchema.parse(req.body)));
});

gestioneRouter.delete("/orari-prenotazioni/eccezioni/:id", async (req, res) => {
  const { id } = idParams.parse(req.params);
  res.json(await orari.eliminaEccezione(id));
});

// ---- Sconti sui prodotti (calcolo in modules/prodotti/sconto.logica.ts)

// Prodotti attivi con listino, sconto impostato (anche futuro o scaduto) e prezzo di oggi
gestioneRouter.get("/prodotti", async (_req, res) => {
  res.json(await sconti.listaProdotti());
});

// Imposta lo stesso sconto su uno o più prodotti; "sconto": null lo toglie
gestioneRouter.put("/prodotti/sconti", async (req, res) => {
  res.json(await sconti.impostaSconti(scontiSchema.parse(req.body)));
});
