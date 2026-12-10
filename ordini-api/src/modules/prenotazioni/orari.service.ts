// Orari prenotabili nel DB: lettura per il sito, controllo dell'arrivo scelto, modifica da parte di Aldo.
// Le regole sono in orari.logica.ts (pura). Ogni modifica è una transazione che blocca la riga delle
// impostazioni, così due modifiche insieme non creano eccezioni sovrapposte.
import { prisma } from "../../db/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { oggiRoma, sommaGiorni } from "../../lib/tempo.js";
import {
  arrivoPrenotabile,
  dentroOrari,
  formatOraEstesa,
  giorniPrenotabili,
  type ConfigOrari,
  type Turno,
} from "./orari.logica.js";
import type { EccezioneInput, Impostazioni, SettimanaInput } from "./orari.schemas.js";

type Db = Prisma.TransactionClient;

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const aData = (s: string) => new Date(`${s}T00:00:00.000Z`); // colonne DATE: mezzanotte UTC

// ---------------------------------------------------------------- lettura

/** Impostazioni, settimana ed eccezioni non ancora finite (da ieri: servono per gli arrivi dopo mezzanotte) */
async function caricaConfig(db: Db): Promise<ConfigOrari> {
  const [imp, righe, eccezioni] = await Promise.all([
    db.impostazioniPrenotazioni.findUniqueOrThrow({ where: { id: 1 } }),
    db.orarioSettimanale.findMany({ orderBy: [{ giorno_settimana: "asc" }, { primo_arrivo: "asc" }] }),
    db.eccezionePrenotazione.findMany({
      where: { data_a: { gte: aData(sommaGiorni(oggiRoma(), -1)) } },
      include: { turni: { orderBy: { primo_arrivo: "asc" } } },
      orderBy: { data_da: "asc" },
    }),
  ]);
  const turno = (t: { nome: string; primo_arrivo: number; ultimo_arrivo: number; intervallo_minuti: number | null }): Turno => ({
    nome: t.nome,
    primo: t.primo_arrivo,
    ultimo: t.ultimo_arrivo,
    intervallo: t.intervallo_minuti,
  });
  const settimana: Turno[][] = [[], [], [], [], [], [], []];
  for (const r of righe) settimana[r.giorno_settimana]?.push(turno(r));
  return {
    intervallo: imp.intervallo_minuti,
    anticipo: imp.anticipo_minimo_minuti,
    giorni: imp.giorni_anticipo,
    settimana,
    eccezioni: eccezioni.map((e) => ({ da: ymd(e.data_da), a: ymd(e.data_a), etichetta: e.etichetta, turni: e.turni.map(turno) })),
  };
}

/** Per il sito: i giorni prenotabili adesso, con gli arrivi (ora "HH:MM" e istante ISO) divisi per turno */
export async function orariPubblici() {
  const cfg = await caricaConfig(prisma);
  return {
    anticipo_minimo_minuti: cfg.anticipo,
    giorni_anticipo: cfg.giorni,
    giorni: giorniPrenotabili(cfg).map((g) => ({
      data: g.data,
      etichetta: g.etichetta,
      turni: g.turni.map((t) => ({ nome: t.nome, arrivi: t.arrivi.map((a) => ({ ora: a.ora, inizio: a.inizio.toISOString() })) })),
    })),
  };
}

/** Controllo del server: l'arrivo scelto deve essere uno di quelli prenotabili adesso (400 altrimenti) */
export async function verificaArrivo(inizio: Date) {
  const cfg = await caricaConfig(prisma);
  if (!arrivoPrenotabile(cfg, inizio)) {
    throw badRequest("Questo orario non è prenotabile", [{ path: "inizio", message: "orario non disponibile per la prenotazione" }]);
  }
}

// ---------------------------------------------------------------- pannello di Aldo

type TurnoDb = { nome: string; primo_arrivo: number; ultimo_arrivo: number; intervallo_minuti: number | null };
const turnoJson = (t: TurnoDb) => ({
  nome: t.nome,
  primo_arrivo: formatOraEstesa(t.primo_arrivo),
  ultimo_arrivo: formatOraEstesa(t.ultimo_arrivo),
  intervallo_minuti: t.intervallo_minuti,
});

/**
 * Tutto ciò che serve alla schermata degli orari + le prenotazioni (richieste e confermate, da adesso in
 * avanti) che le regole attuali lasciano fuori orario: dopo una modifica Aldo deve poterle richiamare.
 */
async function pannello(db: Db) {
  const [impostazioni, settimana, eccezioni, cfg] = await Promise.all([
    db.impostazioniPrenotazioni.findUniqueOrThrow({ where: { id: 1 } }),
    db.orarioSettimanale.findMany({ orderBy: [{ giorno_settimana: "asc" }, { primo_arrivo: "asc" }] }),
    db.eccezionePrenotazione.findMany({
      where: { data_a: { gte: aData(oggiRoma()) } },
      include: { turni: { orderBy: { primo_arrivo: "asc" } } },
      orderBy: { data_da: "asc" },
    }),
    caricaConfig(db),
  ]);
  const attive = await db.prenotazione.findMany({
    where: { stato: { in: ["richiesta", "confermata"] }, inizio: { gte: new Date() } },
    include: { cliente: { select: { nome: true, cognome: true } } },
    orderBy: { inizio: "asc" },
  });
  return {
    impostazioni: {
      intervallo_minuti: impostazioni.intervallo_minuti,
      anticipo_minimo_minuti: impostazioni.anticipo_minimo_minuti,
      giorni_anticipo: impostazioni.giorni_anticipo,
    },
    settimana: settimana.map((r) => ({ giorno_settimana: r.giorno_settimana, ...turnoJson(r) })),
    eccezioni: eccezioni.map((e) => ({
      id: e.id,
      data_da: ymd(e.data_da),
      data_a: ymd(e.data_a),
      etichetta: e.etichetta,
      turni: e.turni.map(turnoJson),
    })),
    prenotazioni_fuori_orario: attive
      .filter((p) => !dentroOrari(cfg, p.inizio))
      .map((p) => ({
        id: p.id,
        stato: p.stato,
        inizio: p.inizio,
        persone: p.persone,
        nome_cliente: `${p.cliente.nome} ${p.cliente.cognome}`.trim(),
      })),
  };
}

export const leggiOrari = () => pannello(prisma);

/** Blocca la riga delle impostazioni: le modifiche agli orari si eseguono una alla volta */
async function bloccaOrari(tx: Db) {
  await tx.$queryRaw`SELECT id FROM impostazioni_prenotazioni WHERE id = 1 FOR UPDATE`;
}

export async function aggiornaImpostazioni(input: Impostazioni) {
  return prisma.$transaction(async (tx) => {
    await bloccaOrari(tx);
    await tx.impostazioniPrenotazioni.update({ where: { id: 1 }, data: input });
    return pannello(tx);
  });
}

export async function sostituisciSettimana(input: SettimanaInput) {
  return prisma.$transaction(async (tx) => {
    await bloccaOrari(tx);
    await tx.orarioSettimanale.deleteMany();
    await tx.orarioSettimanale.createMany({
      data: input.turni.map((t) => ({
        giorno_settimana: t.giorno_settimana,
        nome: t.nome,
        primo_arrivo: t.primo_arrivo,
        ultimo_arrivo: t.ultimo_arrivo,
        intervallo_minuti: t.intervallo_minuti,
      })),
    });
    return pannello(tx);
  });
}

// I periodi non si sovrappongono: MariaDB non lo esprime come vincolo, quindi si controlla qui (sotto lock)
async function verificaNessunaSovrapposizione(tx: Db, input: EccezioneInput, escludiId?: bigint) {
  const altra = await tx.eccezionePrenotazione.findFirst({
    where: {
      data_da: { lte: aData(input.data_a) },
      data_a: { gte: aData(input.data_da) },
      ...(escludiId ? { id: { not: escludiId } } : {}),
    },
  });
  if (altra) {
    throw conflict(`Il periodo si sovrappone a «${altra.etichetta}» (${ymd(altra.data_da)} – ${ymd(altra.data_a)})`);
  }
}

function verificaNonPassata(input: EccezioneInput) {
  if (input.data_a < oggiRoma()) {
    throw badRequest("L'eccezione è già finita", [{ path: "data_a", message: "deve essere oggi o dopo" }]);
  }
}

const turniData = (turni: EccezioneInput["turni"]) =>
  turni.map((t) => ({ nome: t.nome, primo_arrivo: t.primo_arrivo, ultimo_arrivo: t.ultimo_arrivo, intervallo_minuti: t.intervallo_minuti }));

export async function creaEccezione(input: EccezioneInput) {
  verificaNonPassata(input);
  return prisma.$transaction(async (tx) => {
    await bloccaOrari(tx);
    await verificaNessunaSovrapposizione(tx, input);
    await tx.eccezionePrenotazione.create({
      data: {
        data_da: aData(input.data_da),
        data_a: aData(input.data_a),
        etichetta: input.etichetta,
        turni: { create: turniData(input.turni) },
      },
    });
    return pannello(tx);
  });
}

/** Sostituisce data, etichetta e turni dell'eccezione */
export async function aggiornaEccezione(id: bigint, input: EccezioneInput) {
  verificaNonPassata(input);
  return prisma.$transaction(async (tx) => {
    await bloccaOrari(tx);
    if (!(await tx.eccezionePrenotazione.findUnique({ where: { id }, select: { id: true } }))) throw notFound(`Eccezione ${id} non trovata`);
    await verificaNessunaSovrapposizione(tx, input, id);
    await tx.eccezioneTurno.deleteMany({ where: { eccezione_id: id } });
    await tx.eccezionePrenotazione.update({
      where: { id },
      data: {
        data_da: aData(input.data_da),
        data_a: aData(input.data_a),
        etichetta: input.etichetta,
        turni: { create: turniData(input.turni) },
      },
    });
    return pannello(tx);
  });
}

export async function eliminaEccezione(id: bigint) {
  return prisma.$transaction(async (tx) => {
    await bloccaOrari(tx);
    if (!(await tx.eccezionePrenotazione.findUnique({ where: { id }, select: { id: true } }))) throw notFound(`Eccezione ${id} non trovata`);
    await tx.eccezionePrenotazione.delete({ where: { id } }); // i turni spariscono con lei (CASCADE)
    return pannello(tx);
  });
}
