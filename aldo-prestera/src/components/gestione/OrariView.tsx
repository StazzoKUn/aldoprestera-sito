import { useEffect, useState } from 'preact/hooks';
import { festivoItaliano } from '../../lib/festivi';
import { api } from './api';
import { Modal } from './Modal';

// Sezione "Orari" del pannello di Aldo: quando si può prenotare un tavolo.
// Tre livelli (vince il più specifico): impostazioni globali → settimana standard → eccezioni per data o periodo.
// Un'eccezione sostituisce per intero la giornata della settimana standard (nessun turno = chiuso).
// Le regole le applica ordini-api: qui si modificano soltanto. Le prenotazioni già prese non cambiano mai.

interface TurnoApi {
  nome: string;
  primo_arrivo: string;
  ultimo_arrivo: string;
  intervallo_minuti: number | null;
}
interface Impostazioni {
  intervallo_minuti: number;
  anticipo_minimo_minuti: number;
  giorni_anticipo: number;
}
interface Eccezione {
  id: string;
  data_da: string;
  data_a: string;
  etichetta: string;
  turni: TurnoApi[];
}
interface FuoriOrario {
  id: string;
  stato: 'richiesta' | 'confermata';
  inizio: string;
  persone: number;
  nome_cliente: string;
}
interface Orari {
  impostazioni: Impostazioni;
  settimana: (TurnoApi & { giorno_settimana: number })[];
  eccezioni: Eccezione[];
  prenotazioni_fuori_orario: FuoriOrario[];
}

/** Un turno come lo si modifica nei campi: orari "HH:MM" del giorno (un ultimo arrivo minore del primo è dopo mezzanotte) */
interface TurnoForm {
  nome: string;
  primo: string;
  ultimo: string;
  /** Vuoto = vale l'intervallo globale */
  intervallo: string;
}

const GIORNI = [
  { n: 1, nome: 'Lunedì' },
  { n: 2, nome: 'Martedì' },
  { n: 3, nome: 'Mercoledì' },
  { n: 4, nome: 'Giovedì' },
  { n: 5, nome: 'Venerdì' },
  { n: 6, nome: 'Sabato' },
  { n: 0, nome: 'Domenica' },
];

const NUOVO_TURNO: TurnoForm = { nome: 'Cena', primo: '19:00', ultimo: '22:30', intervallo: '' };

/* ---------- Orari: conversioni ---------- */

const toMin = (hm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
const hm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Dall'API ("24:30") ai campi ("00:30") */
const toForm = (t: TurnoApi): TurnoForm => ({
  nome: t.nome,
  primo: hm(toMin(t.primo_arrivo) % 1440),
  ultimo: hm(toMin(t.ultimo_arrivo) % 1440),
  intervallo: t.intervallo_minuti === null ? '' : String(t.intervallo_minuti),
});

/** Minuti di primo e ultimo arrivo; un ultimo arrivo minore del primo è dopo mezzanotte (+24 ore) */
const range = (f: TurnoForm): [number, number] | null => {
  const p = toMin(f.primo);
  let u = toMin(f.ultimo);
  if (Number.isNaN(p) || Number.isNaN(u)) return null;
  if (u < p) u += 1440;
  return [p, u];
};

/** Dai campi all'API ("00:30" dopo le 19:00 → "24:30") */
const toApi = (f: TurnoForm): TurnoApi => {
  const r = range(f) ?? [0, 0];
  return {
    nome: f.nome.trim(),
    primo_arrivo: hm(r[0]),
    ultimo_arrivo: hm(r[1]),
    intervallo_minuti: f.intervallo.trim() === '' ? null : Number(f.intervallo),
  };
};

/** "19:00–00:30": gli orari oltre mezzanotte si mostrano come si leggono sull'orologio */
const orario = (t: TurnoApi) => {
  const f = toForm(t);
  return f.primo === f.ultimo ? f.primo : `${f.primo}–${f.ultimo}`;
};

/** Anteprima degli arrivi che vedrà il cliente: "19:00, 19:30 … 21:00 · 5 arrivi" */
const anteprima = (f: TurnoForm, globale: number): string => {
  const r = range(f);
  const passo = f.intervallo.trim() === '' ? globale : Number(f.intervallo);
  if (!r || !Number.isInteger(passo) || passo < 5) return '';
  const out: string[] = [];
  for (let t = r[0]; t <= r[1] && out.length < 200; t += passo) out.push(hm(t % 1440));
  const lista = out.length <= 8 ? out.join(', ') : `${out.slice(0, 3).join(', ')} … ${out[out.length - 1]}`;
  return `${lista} · ${out.length} ${out.length === 1 ? 'arrivo' : 'arrivi'}`;
};

const dataBreve = (ymd: string) =>
  new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T12:00:00Z`)).replace(/\./g, '');
const periodo = (e: { data_da: string; data_a: string }) =>
  e.data_da === e.data_a ? dataBreve(e.data_da) : `dal ${dataBreve(e.data_da)} al ${dataBreve(e.data_a)}`;
const quando = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hourCycle: 'h23', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    .format(new Date(iso))
    .replace(/\./g, '');
const oggi = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());

/* ---------- Editor dei turni (settimana ed eccezioni) ---------- */

function TurniEditor(p: { turni: TurnoForm[]; globale: number; onChange: (t: TurnoForm[]) => void; idPrefix: string; vuoto?: string }) {
  const set = (i: number, k: keyof TurnoForm, v: string) => p.onChange(p.turni.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  return (
    <div class="g-turni">
      {p.turni.length === 0 && p.vuoto && <p class="g-empty g-turni__vuoto">{p.vuoto}</p>}
      {p.turni.map((t, i) => {
        const id = `${p.idPrefix}-${i}`;
        const prev = anteprima(t, p.globale);
        return (
          <section class="g-turno" key={i} aria-label={`Turno ${i + 1}${t.nome ? `: ${t.nome}` : ''}`}>
            <header class="g-turno__head">
              <h4 class="g-turno__tit">Turno {i + 1}</h4>
              <button type="button" class="g-btn g-btn--danger g-turno__del" aria-label={`Rimuovi il turno ${t.nome}`} onClick={() => p.onChange(p.turni.filter((_, j) => j !== i))}>
                Rimuovi
              </button>
            </header>
            <div class="g-turno__grid">
              <div class="g-turno__f g-turno__f--nome">
                <label class="g-label" for={`${id}-n`}>
                  Nome turno
                </label>
                <input id={`${id}-n`} class="g-input" type="text" maxLength={50} value={t.nome} onInput={(e) => set(i, 'nome', (e.currentTarget as HTMLInputElement).value)} />
              </div>
              <div class="g-turno__f">
                <label class="g-label" for={`${id}-p`}>
                  Primo arrivo
                </label>
                <input id={`${id}-p`} class="g-input" type="time" value={t.primo} onInput={(e) => set(i, 'primo', (e.currentTarget as HTMLInputElement).value)} />
              </div>
              <div class="g-turno__f">
                <label class="g-label" for={`${id}-u`}>
                  Ultimo arrivo
                </label>
                <input id={`${id}-u`} class="g-input" type="time" value={t.ultimo} onInput={(e) => set(i, 'ultimo', (e.currentTarget as HTMLInputElement).value)} />
              </div>
              <div class="g-turno__f">
                <label class="g-label" for={`${id}-i`}>
                  Ogni (minuti)
                </label>
                <input
                  id={`${id}-i`}
                  class="g-input"
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={180}
                  placeholder={`${p.globale} (standard)`}
                  value={t.intervallo}
                  onInput={(e) => set(i, 'intervallo', (e.currentTarget as HTMLInputElement).value)}
                />
              </div>
            </div>
            {prev && <p class="g-turno__prev">{prev}</p>}
          </section>
        );
      })}
      <button type="button" class="g-btn g-btn--primary g-turni__add" onClick={() => p.onChange([...p.turni, { ...NUOVO_TURNO }])}>
        + Aggiungi turno
      </button>
    </div>
  );
}

/* ---------- Modali ---------- */

function EccezioneModal(p: {
  eccezione: Eccezione | null;
  /** Giorno scelto sul calendario per una nuova eccezione */
  dataIniziale?: string;
  globale: number;
  onDelete?: () => void;
  onClose: () => void;
  onSaved: (o: Orari) => void;
}) {
  const e = p.eccezione;
  // Su un festivo il nome si propone da solo (si può cambiare)
  const [etichetta, setEtichetta] = useState(e?.etichetta ?? (p.dataIniziale ? (festivoItaliano(p.dataIniziale) ?? '') : ''));
  const [da, setDa] = useState(e?.data_da ?? p.dataIniziale ?? '');
  const [a, setA] = useState(e?.data_a ?? p.dataIniziale ?? '');
  const [chiuso, setChiuso] = useState(e ? e.turni.length === 0 : false);
  const [turni, setTurni] = useState<TurnoForm[]>(e ? e.turni.map(toForm) : [{ ...NUOVO_TURNO }]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError('');
    if (!etichetta.trim()) return setError('Scrivi un nome (es. «Capodanno»).');
    if (!da) return setError('Scegli la data di inizio.');
    const fine = a || da;
    if (!chiuso && turni.length === 0) return setError('Aggiungi almeno un turno, oppure segna il giorno come chiuso.');
    if (!chiuso && turni.some((t) => !t.nome.trim() || range(t) === null)) return setError('Compila nome e orari di ogni turno.');
    setBusy(true);
    const res = await api(e ? `/api/gestione/orari/eccezioni/${e.id}` : '/api/gestione/orari/eccezioni', {
      data_da: da,
      data_a: fine,
      etichetta: etichetta.trim(),
      turni: chiuso ? [] : turni.map(toApi),
    });
    setBusy(false);
    if (!res.ok) return setError(res.data?.error ?? 'Non salvato: controlla la connessione.');
    p.onSaved(res.data);
  };

  return (
    <Modal title={e ? 'Modifica eccezione' : 'Nuova eccezione'} onClose={p.onClose}>
            <label class="g-label" for="ecc-nome">
        Nome
      </label>
      <input id="ecc-nome" class="g-input" type="text" maxLength={100} placeholder="Es. Capodanno, Promozione di giugno" value={etichetta} onInput={(ev) => setEtichetta((ev.currentTarget as HTMLInputElement).value)} />
      <div class="g-ecc__date">
        <div>
          <label class="g-label" for="ecc-da">
            Dal
          </label>
          <input
            id="ecc-da"
            class="g-input"
            type="date"
            min={oggi()}
            value={da}
            onInput={(ev) => {
              const v = (ev.currentTarget as HTMLInputElement).value;
              setDa(v);
              if (!a || a < v) setA(v); // il periodo non può finire prima di iniziare
            }}
          />
        </div>
        <div>
          <label class="g-label" for="ecc-a">
            Al (compreso)
          </label>
          <input id="ecc-a" class="g-input" type="date" min={da || oggi()} value={a} onInput={(ev) => setA((ev.currentTarget as HTMLInputElement).value)} />
        </div>
      </div>
      <label class="g-radio g-ecc__chiuso">
        <input type="checkbox" checked={chiuso} onChange={(ev) => setChiuso((ev.currentTarget as HTMLInputElement).checked)} />
        <span>Chiuso: nessuna prenotazione in queste date</span>
      </label>
      {!chiuso && <TurniEditor turni={turni} globale={p.globale} onChange={setTurni} idPrefix="ecc-t" />}
      {error && (
        <p class="g-error" role="alert">
          {error}
        </p>
      )}
      <div class="g-modal__actions">
        <button class="g-btn g-btn--ghost" onClick={p.onClose}>
          Indietro
        </button>
        {p.onDelete && (
          <button class="g-btn g-btn--danger" onClick={p.onDelete}>
            Elimina
          </button>
        )}
        <button class="g-btn g-btn--primary" disabled={busy} onClick={save}>
          {busy ? 'Salvo…' : 'Salva'}
        </button>
      </div>
    </Modal>
  );
}

function EliminaModal(p: { eccezione: Eccezione; onClose: () => void; onDone: (o: Orari) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const res = await api(`/api/gestione/orari/eccezioni/${p.eccezione.id}/elimina`, {});
    setBusy(false);
    if (!res.ok) return setError(res.data?.error ?? 'Non eliminata: controlla la connessione.');
    p.onDone(res.data);
  };
  return (
    <Modal title={`Elimina · ${p.eccezione.etichetta}`} onClose={p.onClose}>
      <p class="g-modal__hint">
        Per {periodo(p.eccezione)} tornano a valere gli orari della settimana standard. Le prenotazioni già prese non cambiano.
      </p>
      {error && (
        <p class="g-error" role="alert">
          {error}
        </p>
      )}
      <div class="g-modal__actions">
        <button class="g-btn g-btn--ghost" onClick={p.onClose}>
          Indietro
        </button>
        <button class="g-btn g-btn--danger" disabled={busy} onClick={go}>
          Elimina eccezione
        </button>
      </div>
    </Modal>
  );
}

/** Modifica dei turni di un giorno della settimana: salva subito (sostituisce la settimana) e può copiarli su altri giorni */
function GiornoModal(p: { giorno: { n: number; nome: string }; data: Orari; globale: number; onClose: () => void; onSaved: (o: Orari) => void }) {
  const attuali = settimanaForm(p.data);
  const [turni, setTurni] = useState<TurnoForm[]>(attuali[p.giorno.n] ?? []);
  const [copia, setCopia] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError('');
    if (turni.some((t) => !t.nome.trim() || range(t) === null)) return setError('Compila nome e orari di ogni turno.');
    const week = { ...attuali };
    for (const n of [p.giorno.n, ...copia]) week[n] = turni;
    setBusy(true);
    const res = await api('/api/gestione/orari/settimana', {
      turni: GIORNI.flatMap((g) => (week[g.n] ?? []).map((t) => ({ giorno_settimana: g.n, ...toApi(t) }))),
    });
    setBusy(false);
    if (!res.ok) return setError(res.data?.error ?? 'Non salvato: controlla la connessione.');
    p.onSaved(res.data);
  };

  return (
    <Modal title={p.giorno.nome} onClose={p.onClose}>
      <TurniEditor turni={turni} globale={p.globale} onChange={setTurni} idPrefix="gio-t" vuoto="Chiuso: nessun turno, nessuna prenotazione." />
      <fieldset class="g-reasons g-copia">
        <legend class="g-label">Applica gli stessi orari anche a</legend>
        <div class="g-copia__list">
          {GIORNI.filter((g) => g.n !== p.giorno.n).map((g) => (
            <label class="g-radio" key={g.n}>
              <input
                type="checkbox"
                checked={copia.includes(g.n)}
                onChange={(e) => setCopia((c) => ((e.currentTarget as HTMLInputElement).checked ? [...c, g.n] : c.filter((x) => x !== g.n)))}
              />
              <span>{g.nome}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p class="g-error" role="alert">
          {error}
        </p>
      )}
      <div class="g-modal__actions">
        <button class="g-btn g-btn--ghost" onClick={p.onClose}>
          Indietro
        </button>
        <button class="g-btn g-btn--primary" disabled={busy} onClick={save}>
          {busy ? 'Salvo…' : 'Salva'}
        </button>
      </div>
    </Modal>
  );
}

/* ---------- Calendario delle eccezioni ---------- */

const pad = (n: number) => String(n).padStart(2, '0');
const DOW = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const MESI_AVANTI = 24;

/** Un mese alla volta: si tocca un giorno per impostarne le eccezioni (o aprire quella che lo copre) */
function Calendario(p: { eccezioni: Eccezione[]; onPick: (ymd: string, e: Eccezione | null) => void }) {
  const today = oggi();
  const [ty, tm] = today.split('-').map(Number) as [number, number];
  const [view, setView] = useState({ y: ty, m: tm });
  const sfasamento = (new Date(Date.UTC(view.y, view.m - 1, 1)).getUTCDay() + 6) % 7; // la settimana parte da lunedì
  const giorni = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate();
  const mesiDa = (view.y - ty) * 12 + (view.m - tm);
  const vai = (d: number) => {
    const t = new Date(Date.UTC(view.y, view.m - 1 + d, 1));
    setView({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 });
  };
  const titolo = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(view.y, view.m - 1, 1)));

  return (
    <div class="g-cal">
      <div class="g-cal__head">
        <button type="button" class="g-btn g-btn--ghost g-cal__nav" aria-label="Mese precedente" disabled={mesiDa <= 0} onClick={() => vai(-1)}>
          ‹
        </button>
        <h3 class="g-cal__title">{titolo}</h3>
        <button type="button" class="g-btn g-btn--ghost g-cal__nav" aria-label="Mese successivo" disabled={mesiDa >= MESI_AVANTI} onClick={() => vai(1)}>
          ›
        </button>
      </div>
      <div class="g-cal__grid">
        {DOW.map((d) => (
          <span class="g-cal__dow" key={d}>
            {d}
          </span>
        ))}
        {Array.from({ length: sfasamento }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {Array.from({ length: giorni }, (_, i) => {
          const d = i + 1;
          const ymd = `${view.y}-${pad(view.m)}-${pad(d)}`;
          const e = p.eccezioni.find((x) => x.data_da <= ymd && ymd <= x.data_a) ?? null;
          const passato = ymd < today;
          const festivo = festivoItaliano(ymd);
          const stato = e ? (e.turni.length === 0 ? ' is-closed' : ' is-special') : festivo ? ' is-festivo' : '';
          return (
            <button
              type="button"
              key={ymd}
              class={`g-cal__day${stato}${ymd === today ? ' is-today' : ''}`}
              disabled={passato}
              aria-label={`${d} ${titolo.split(' ')[0]}${festivo ? `, festivo: ${festivo}` : ''}${e ? `: ${e.etichetta}, ${e.turni.length === 0 ? 'chiuso' : 'orari speciali'}` : ''}`}
              onClick={() => p.onPick(ymd, e)}
            >
              <span class="g-cal__n">{d}</span>
              {(e || festivo) && <span class="g-cal__lab">{e ? e.etichetta : festivo}</span>}
            </button>
          );
        })}
      </div>
      <ul class="g-cal__legend" aria-label="Legenda">
        <li>
          <i class="g-cal__dot g-cal__dot--special" /> Orari speciali
        </li>
        <li>
          <i class="g-cal__dot g-cal__dot--closed" /> Chiuso
        </li>
        <li>
          <i class="g-cal__dot g-cal__dot--festivo" /> Festivo
        </li>
        <li>
          <i class="g-cal__dot g-cal__dot--today" /> Oggi
        </li>
      </ul>
    </div>
  );
}

/* ---------- Sezione ---------- */

const settimanaForm = (o: Orari): Record<number, TurnoForm[]> => {
  const w: Record<number, TurnoForm[]> = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const t of o.settimana) w[t.giorno_settimana]!.push(toForm(t));
  return w;
};

export default function OrariView({ say }: { say: (text: string, opts?: { error?: boolean }) => void }) {
  const [data, setData] = useState<Orari | null>(null);
  const [failed, setFailed] = useState(false);
  const [imp, setImp] = useState({ intervallo: '', anticipo: '', giorni: '' });
  const [editingDay, setEditingDay] = useState<{ n: number; nome: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState<Eccezione | { data: string } | null>(null);
  const [deleting, setDeleting] = useState<Eccezione | null>(null);
  const [sub, setSub] = useState<'generali' | 'settimana' | 'eccezioni'>('generali');

  /** Sostituisce lo stato con quello restituito dall'API e riallinea i campi */
  const apply = (o: Orari) => {
    setData(o);
    setImp({ intervallo: String(o.impostazioni.intervallo_minuti), anticipo: String(o.impostazioni.anticipo_minimo_minuti), giorni: String(o.impostazioni.giorni_anticipo) });
  };

  const load = async () => {
    const res = await api('/api/gestione/orari');
    if (res.ok && res.data) {
      setFailed(false);
      apply(res.data);
    } else setFailed(true);
  };
  useEffect(() => {
    load();
  }, []);

  if (!data) {
    return failed ? (
      <main class="g-orari">
        <p class="g-empty">
          Non riesco a caricare gli orari.{' '}
          <button class="g-link" onClick={load}>
            Riprova
          </button>
        </p>
      </main>
    ) : (
      <p class="g-empty">Carico gli orari…</p>
    );
  }

  const globale = data.impostazioni.intervallo_minuti;
  const settimana = settimanaForm(data);

  const saveImp = async () => {
    setBusy('imp');
    const res = await api('/api/gestione/orari/impostazioni', {
      intervallo_minuti: Number(imp.intervallo),
      anticipo_minimo_minuti: Number(imp.anticipo),
      giorni_anticipo: Number(imp.giorni),
    });
    setBusy('');
    if (res.ok) {
      apply(res.data);
      say('Impostazioni salvate.');
    } else say(res.data?.error ?? 'Non salvato: controlla la connessione.', { error: true });
  };

  const fuori = data.prenotazioni_fuori_orario;

  return (
    <main class="g-orari">
      {fuori.length > 0 && (
        <section class="g-orari__avviso" role="alert" aria-label="Prenotazioni fuori orario">
          <strong>
            {fuori.length === 1 ? '1 prenotazione resta' : `${fuori.length} prenotazioni restano`} fuori dagli orari attuali.
          </strong>
          <p>Non sono state toccate: controlla se puoi accoglierle oppure avvisa i clienti dalla sezione Prenotazioni.</p>
          <ul>
            {fuori.map((f) => (
              <li key={f.id}>
                {quando(f.inizio)} · {f.nome_cliente} · {f.persone === 1 ? '1 persona' : `${f.persone} persone`} ({f.stato === 'richiesta' ? 'da confermare' : 'confermata'})
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav class="g-subtabs" aria-label="Orari">
        {(
          [
            ['generali', 'Generali'],
            ['settimana', 'Settimana'],
            ['eccezioni', 'Eccezioni'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} class={sub === id ? 'is-active' : ''} aria-current={sub === id ? 'true' : undefined} onClick={() => setSub(id)}>
            {label}
            {id === 'eccezioni' && data.eccezioni.length > 0 && <span class="g-badge">{data.eccezioni.length}</span>}
          </button>
        ))}
      </nav>

      {sub === 'generali' && (
        <section class="g-orari__sec g-orari__sec--stretta" aria-labelledby="ora-imp">
          <h2 id="ora-imp">Impostazioni generali</h2>
          <div class="g-card g-orari__form">
            <div>
              <label class="g-label" for="imp-int">
                Arrivi ogni (minuti)
              </label>
              <input id="imp-int" class="g-input" type="number" inputMode="numeric" min={5} max={180} value={imp.intervallo} onInput={(e) => setImp({ ...imp, intervallo: (e.currentTarget as HTMLInputElement).value })} />
              <p class="g-hint">Distanza tra un orario prenotabile e il successivo (da 5 a 180). Un turno può avere un intervallo suo.</p>
            </div>
            <div>
              <label class="g-label" for="imp-ant">
                Anticipo minimo (minuti)
              </label>
              <input id="imp-ant" class="g-input" type="number" inputMode="numeric" min={0} max={1440} value={imp.anticipo} onInput={(e) => setImp({ ...imp, anticipo: (e.currentTarget as HTMLInputElement).value })} />
              <p class="g-hint">Oggi non si può prenotare un arrivo più vicino di così all’ora attuale.</p>
            </div>
            <div>
              <label class="g-label" for="imp-gio">
                Si prenota fino a (giorni)
              </label>
              <input id="imp-gio" class="g-input" type="number" inputMode="numeric" min={0} max={90} value={imp.giorni} onInput={(e) => setImp({ ...imp, giorni: (e.currentTarget as HTMLInputElement).value })} />
              <p class="g-hint">Quanti giorni in avanti, oggi compreso (0 = solo oggi).</p>
            </div>
            <button class="g-btn g-btn--primary" disabled={busy === 'imp'} onClick={saveImp}>
              {busy === 'imp' ? 'Salvo…' : 'Salva impostazioni'}
            </button>
          </div>
          <Regole>
            <li>Valgono per tutti i giorni, a meno che un turno o un’eccezione non indichi altro.</li>
            <li>Le modifiche si vedono sul sito subito dopo il salvataggio.</li>
            <li>Le prenotazioni già prese non cambiano mai.</li>
          </Regole>
        </section>
      )}

      {sub === 'settimana' && (
        <section class="g-orari__sec" aria-labelledby="ora-sett">
          <h2 id="ora-sett">Settimana standard</h2>
          <div class="g-giorni">
            {GIORNI.map((g) => {
              const turni = data.settimana.filter((t) => t.giorno_settimana === g.n);
              return (
                <button type="button" class="g-giorno-cell" key={g.n} onClick={() => setEditingDay(g)} aria-label={`${g.nome}: modifica gli orari`}>
                  <span class="g-giorno-cell__nome">{g.nome}</span>
                  {turni.length === 0 ? (
                    <span class="g-giorno-cell__chiuso">Chiuso</span>
                  ) : (
                    turni.map((t, i) => (
                      <span class="g-giorno-cell__turno" key={i}>
                        <small>{t.nome}</small>
                        <b>{orario(t)}</b>
                        {t.intervallo_minuti ? <small>ogni {t.intervallo_minuti} min</small> : null}
                      </span>
                    ))
                  )}
                  <span class="g-giorno-cell__edit">Modifica</span>
                </button>
              );
            })}
          </div>
          <Regole>
            <li>Tocca un giorno per cambiarne i turni. Un giorno senza turni è chiuso.</li>
            <li>Gli orari prenotabili partono dal primo arrivo e proseguono ogni «Ogni» minuti fino all’ultimo arrivo.</li>
            <li>Lascia «Ogni» vuoto per usare l’intervallo generale ({globale} minuti).</li>
            <li>Se un turno finisce dopo mezzanotte scrivi l’orario del giorno dopo (es. 00:30).</li>
            <li>Puoi copiare gli stessi orari su altri giorni dalla finestra del giorno.</li>
            <li>Per un giorno particolare (festivo, ponte) usa le Eccezioni: sostituiscono questa settimana.</li>
          </Regole>
        </section>
      )}

      {sub === 'eccezioni' && (
        <section class="g-orari__sec g-orari__sec--stretta" aria-labelledby="ora-ecc">
          <h2 id="ora-ecc">Eccezioni</h2>
          <Calendario eccezioni={data.eccezioni} onPick={(ymd, e) => setEditing(e ?? { data: ymd })} />
          <Regole>
            <li>Tocca un giorno del calendario per dargli orari propri (festivi, ponti, promozioni) o per chiuderlo.</li>
            <li>Per un periodo scegli il primo giorno e poi indica l’ultimo in «Al» (compreso).</li>
            <li>In quelle date valgono solo i turni dell’eccezione: sostituiscono quelli della settimana.</li>
            <li>«Chiuso» significa nessuna prenotazione in quelle date.</li>
            <li>Tocca un giorno già colorato per modificare o eliminare la sua eccezione. Due eccezioni non possono sovrapporsi.</li>
          </Regole>
        </section>
      )}

      {editingDay && (
        <GiornoModal
          giorno={editingDay}
          data={data}
          globale={globale}
          onClose={() => setEditingDay(null)}
          onSaved={(o) => {
            setEditingDay(null);
            apply(o);
            say('Orari salvati.');
          }}
        />
      )}
      {editing && (
        <EccezioneModal
          eccezione={'id' in editing ? editing : null}
          dataIniziale={'id' in editing ? undefined : editing.data}
          globale={globale}
          onDelete={'id' in editing ? () => {
            const e = editing;
            setEditing(null);
            setDeleting(e);
          } : undefined}
          onClose={() => setEditing(null)}
          onSaved={(o) => {
            setEditing(null);
            apply(o);
            say('Eccezione salvata.');
          }}
        />
      )}
      {deleting && (
        <EliminaModal
          eccezione={deleting}
          onClose={() => setDeleting(null)}
          onDone={(o) => {
            setDeleting(null);
            apply(o);
            say('Eccezione eliminata.');
          }}
        />
      )}
    </main>
  );
}

/** Le regole di una scheda, scritte prima dei campi */
function Regole({ children }: { children: preact.ComponentChildren }) {
  return (
    <aside class="g-rules" aria-label="Come funziona">
      <h3>Come funziona</h3>
      <ul>{children}</ul>
    </aside>
  );
}
