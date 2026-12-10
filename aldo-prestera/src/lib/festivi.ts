// Festivi nazionali italiani, solo per segnarli sul calendario del pannello: non cambiano gli orari.
// Gli orari restano quelli della settimana standard finché Aldo non imposta un'eccezione.

const FISSI: Record<string, string> = {
  '01-01': 'Capodanno',
  '01-06': 'Epifania',
  '04-25': 'Festa della Liberazione',
  '05-01': 'Festa dei lavoratori',
  '06-02': 'Festa della Repubblica',
  '08-15': 'Ferragosto',
  '11-01': 'Ognissanti',
  '12-08': 'Immacolata Concezione',
  '12-25': 'Natale',
  '12-26': 'Santo Stefano',
};

/** Pasqua (calendario gregoriano) come [mese 1–12, giorno]: algoritmo di Meeus/Jones/Butcher */
function pasqua(anno: number): [number, number] {
  const a = anno % 19;
  const b = Math.floor(anno / 100);
  const c = anno % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31);
  const giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return [mese, giorno];
}

/** Nome del festivo nazionale della data AAAA-MM-GG (Pasqua e Lunedì dell'Angelo compresi), altrimenti null */
export function festivoItaliano(ymd: string): string | null {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const fisso = FISSI[ymd.slice(5)];
  if (fisso) return fisso;
  const [pm, pd] = pasqua(y);
  if (m === pm && d === pd) return 'Pasqua';
  const lunedi = new Date(Date.UTC(y, pm - 1, pd + 1)); // Pasquetta: il giorno dopo
  if (m === lunedi.getUTCMonth() + 1 && d === lunedi.getUTCDate()) return 'Lunedì dell’Angelo';
  return null;
}
