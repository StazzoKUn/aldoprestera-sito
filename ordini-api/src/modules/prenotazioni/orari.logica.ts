// Logica PURA degli orari prenotabili (nessun accesso al DB): dato come sono impostate le regole,
// dice quali arrivi esistono in una data. Regole (vedi schema.prisma):
//   1. un'eccezione (data o periodo) che contiene la data SOSTITUISCE la settimana standard (nessun turno = chiuso);
//   2. altrimenti valgono i turni del giorno della settimana;
//   3. gli arrivi di un turno partono da primo e avanzano di `intervallo` fino a `ultimo` (incluso se ci arriva).
// Gli orari sono minuti dalla mezzanotte sull'orologio di Roma (17:30 = 1050; dopo mezzanotte si supera 1440).
import { dataEMinutiRoma, istanteRoma, oggiRoma, sommaGiorni } from "../../lib/tempo.js";

export type Turno = { nome: string; primo: number; ultimo: number; intervallo: number | null };
export type Eccezione = { da: string; a: string; etichetta: string; turni: Turno[] };
export type ConfigOrari = {
  intervallo: number; // intervallo globale tra gli arrivi, in minuti
  anticipo: number; // minuti di anticipo minimo rispetto all'ora attuale
  giorni: number; // si prenota fino a questi giorni avanti (oggi compreso)
  settimana: Turno[][]; // indice = giorno della settimana (0 = domenica … 6 = sabato)
  eccezioni: Eccezione[];
};

export type ArrivoPubblico = { ora: string; inizio: Date };
export type TurnoPubblico = { nome: string; arrivi: ArrivoPubblico[] };
export type GiornoPubblico = { data: string; etichetta: string | null; turni: TurnoPubblico[] };

/** "17:30" → 1050. Ore 00–29 (le 25:00 sono l'una di notte del giorno dopo). null se il formato non è valido */
export function parseOra(s: string): number | null {
  const m = /^([01]\d|2\d):([0-5]\d)$/.exec(s);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 1050 → "17:30"; oltre 1440 si ricomincia da 00:00 (es. 1470 → "00:30") */
export function formatOra(minuti: number): string {
  const m = minuti % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "HH:MM" con ore fino a 29, come si scrive nel pannello (1470 → "24:30") */
export function formatOraEstesa(minuti: number): string {
  return `${String(Math.floor(minuti / 60)).padStart(2, "0")}:${String(minuti % 60).padStart(2, "0")}`;
}

export function giornoSettimana(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Turni in vigore in una data e, se vengono da un'eccezione, la sua etichetta */
export function turniDelGiorno(cfg: ConfigOrari, ymd: string): { turni: Turno[]; etichetta: string | null } {
  const eccezione = cfg.eccezioni.find((e) => e.da <= ymd && ymd <= e.a);
  if (eccezione) return { turni: eccezione.turni, etichetta: eccezione.etichetta };
  return { turni: cfg.settimana[giornoSettimana(ymd)] ?? [], etichetta: null };
}

/** Arrivi di un turno, in minuti dalla mezzanotte */
export function arriviDelTurno(turno: Turno, intervalloGlobale: number): number[] {
  const passo = turno.intervallo ?? intervalloGlobale;
  const out: number[] = [];
  for (let t = turno.primo; t <= turno.ultimo; t += passo) out.push(t);
  return out;
}

/**
 * Giorni prenotabili da oggi a `giorni` giorni avanti, con gli arrivi ancora disponibili:
 * restano solo quelli che distano almeno `anticipo` minuti da adesso. I giorni senza arrivi non compaiono.
 */
export function giorniPrenotabili(cfg: ConfigOrari, adesso = new Date()): GiornoPubblico[] {
  const oggi = oggiRoma(adesso);
  const primoUtile = adesso.getTime() + cfg.anticipo * 60_000;
  const out: GiornoPubblico[] = [];
  for (let offset = 0; offset <= cfg.giorni; offset++) {
    const data = sommaGiorni(oggi, offset);
    const { turni, etichetta } = turniDelGiorno(cfg, data);
    const turniPubblici: TurnoPubblico[] = [];
    for (const turno of turni) {
      const arrivi = arriviDelTurno(turno, cfg.intervallo)
        .map((m) => ({ ora: formatOra(m), inizio: istanteRoma(data, m) }))
        .filter((a) => a.inizio.getTime() >= primoUtile);
      if (arrivi.length > 0) turniPubblici.push({ nome: turno.nome, arrivi });
    }
    if (turniPubblici.length > 0) out.push({ data, etichetta, turni: turniPubblici });
  }
  return out;
}

/** L'istante è uno degli arrivi prenotabili adesso? */
export function arrivoPrenotabile(cfg: ConfigOrari, inizio: Date, adesso = new Date()): boolean {
  const t = inizio.getTime();
  return giorniPrenotabili(cfg, adesso).some((g) => g.turni.some((tr) => tr.arrivi.some((a) => a.inizio.getTime() === t)));
}

/**
 * L'istante cade dentro un turno (tra primo e ultimo arrivo), senza guardare la griglia degli intervalli?
 * Serve per avvisare Aldo delle prenotazioni già prese che le nuove regole lasciano fuori: cambiare
 * l'intervallo non le rende "fuori orario", chiudere il turno o la giornata sì.
 */
export function dentroOrari(cfg: ConfigOrari, inizio: Date): boolean {
  const { ymd, minuti } = dataEMinutiRoma(inizio);
  const ammesso = (data: string, m: number) => turniDelGiorno(cfg, data).turni.some((t) => t.primo <= m && m <= t.ultimo);
  // Un arrivo dopo mezzanotte appartiene ai turni del giorno prima (minuti oltre 1440)
  return ammesso(ymd, minuti) || ammesso(sommaGiorni(ymd, -1), minuti + 1440);
}

/** Due turni dello stesso giorno non possono sovrapporsi (un arrivo apparterrebbe a entrambi) */
export function turniSovrapposti(turni: { primo: number; ultimo: number }[]): boolean {
  const ordinati = [...turni].sort((a, b) => a.primo - b.primo);
  return ordinati.some((t, i) => i > 0 && t.primo <= ordinati[i - 1]!.ultimo);
}
