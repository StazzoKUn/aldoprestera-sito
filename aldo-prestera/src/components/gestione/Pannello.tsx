import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { eur } from '../../lib/format';
import { MOTIVI_RIFIUTO } from '../../lib/motivi';
import type { Scheda } from '../../lib/gestione';
import { api } from './api';
import { Modal } from './Modal';
import OrariView from './OrariView';
import ScontiView from './ScontiView';
import {
  CancelReservationModal,
  PrenotazioniColumns,
  RejectReservationModal,
  type Lists as PrenLists,
  type PrenAction,
  type PrenCard,
} from './PrenotazioniView';

// Pannello di Aldo (/gestione): tre liste di ordini e tre di prenotazioni che si aggiornano ogni 3 secondi,
// suono finché ci sono ordini da accettare o prenotazioni da confermare, azioni con un tocco e storico ordini.
// Parla solo con /api/gestione/*.

type Card = Scheda & { email_non_inviata: boolean };
interface Lists {
  da_accettare: Card[];
  in_corso: Card[];
  chiusi_oggi: Card[];
}
type Tab = 'da' | 'corso' | 'chiusi';

interface Props {
  userName: string;
  logo: { src: string; srcset: string };
}

const POLL_MS = 3_000;
const BEEP_EVERY_MS = 4_000;
const UNDO_MS = 6_000;

/* ---------- Utilità ---------- */

const hhmm = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const cents = (n: number) => Math.round(n * 100);
const telHref = (p: string) => 'tel:' + p.replace(/[^\d+]/g, '');
const shortNum = (n: string) => n.replace(/^ORD-\d{4}-0*/, '#');
const deliverLabel = (o: Card) => (o.modalita === 'consegna' ? 'Consegnato' : 'Ritirato');

const statoLabel = (o: Card) => {
  if (o.stato === 'ricevuto') return 'Da accettare';
  if (o.stato === 'accettato') return 'Accettato';
  if (o.stato === 'consegnato') return deliverLabel(o);
  if (o.stato === 'rifiutato') return o.scaduto ? 'Scaduto' : 'Rifiutato';
  return 'Annullato';
};

/** Due note ripetute: si sente anche con il telefono in tasca */
function beep(ctx: AudioContext) {
  const t = ctx.currentTime;
  [
    [0, 880],
    [0.25, 1175],
  ].forEach(([at, freq]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq!;
    gain.gain.setValueAtTime(0.0001, t + at!);
    gain.gain.exponentialRampToValueAtTime(0.5, t + at! + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + at! + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t + at!);
    osc.stop(t + at! + 0.25);
  });
}

/* ---------- Componenti ---------- */

function OrderCard(p: {
  o: Card;
  i?: number;
  busy: boolean;
  onAccept?: () => void;
  onReject?: () => void;
  onDeliver?: () => void;
}) {
  const { o } = p;
  const isC = o.modalita === 'consegna';
  const decided = o.stato === 'accettato' || o.stato === 'rifiutato';
  // Gli ordini chiusi si ripiegano per occupare meno spazio: restano visibili orario, nome e totale
  const closed = o.stato === 'consegnato' || o.stato === 'rifiutato' || o.stato === 'annullato';
  const [open, setOpen] = useState(false);
  /** Quanto è stato tolto dal listino, in centesimi */
  const sconto = o.righe.reduce((a, r) => (r.prezzo_listino != null ? a + cents(r.prezzo_listino) * r.quantita - cents(r.totale_riga) : a), 0);
  const folded = closed && !open;
  return (
    <article class={`g-card g-card--${o.stato}`} style={{ '--i': Math.min(p.i ?? 0, 8) }} aria-label={`Ordine ${o.numero_ordine}`}>
      <header class="g-card__head">
        <span class="g-card__time">{hhmm(o.orario_richiesto)}</span>
        <span class={`g-tag g-tag--${isC ? 'consegna' : 'ritiro'}`}>{isC ? 'Consegna' : 'Ritiro'}</span>
        <span class="g-card__num">{shortNum(o.numero_ordine)}</span>
        <span class={`g-status g-status--${o.stato}${o.scaduto ? ' is-scaduto' : ''}`}>{statoLabel(o)}</span>
      </header>

      {closed && (
        <button type="button" class="g-card__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span class="g-card__toggle-name">{o.nome_cliente}</span>
          <span>{eur(o.totale)}</span>
          <span class="g-card__chev" aria-hidden="true" />
          <span class="g-sr">{open ? 'Chiudi dettagli' : 'Mostra dettagli'}</span>
        </button>
      )}
      <div class={`g-card__fold${closed ? ' is-foldable' : ''}${folded ? '' : ' is-open'}`}>
        <div class="g-card__foldin">
      <div class="g-card__who">
        {!closed && <strong>{o.nome_cliente}</strong>}
        <span>Paga in contanti</span>
      </div>
      {isC && (
        <p class="g-card__addr">
          {o.indirizzo ?? 'Indirizzo non indicato'}
          {o.citofono && <span> · citofono {o.citofono}</span>}
        </p>
      )}

      <ul class="g-card__items">
        {o.righe.map((r) => (
          <li key={r.id}>
            <span>
              <b>{r.quantita}×</b> {r.nome_prodotto}
            </span>
            <span class="g-card__prezzo">
              {r.prezzo_listino != null && <s>{eur(r.prezzo_listino * r.quantita)}</s>}
              <span class={r.prezzo_listino != null ? 'is-scontato' : undefined}>{eur(r.totale_riga)}</span>
            </span>
          </li>
        ))}
      </ul>
      {o.note && <p class="g-card__notes">Note: {o.note}</p>}

      {sconto > 0 && (
        <div class="g-card__sconto">
          <span>Sconto applicato</span>
          <span>−{eur(sconto / 100)}</span>
        </div>
      )}
      <div class="g-card__total">
        <span>Totale{isC && o.costo_consegna > 0 ? ` (con consegna ${eur(o.costo_consegna)})` : ''}</span>
        <strong>{eur(o.totale)}</strong>
      </div>

      {o.stato === 'rifiutato' && o.motivo_stato && <p class="g-card__reason">Motivo: {o.motivo_stato}</p>}
      {o.email_non_inviata && decided && (
        <p class="g-card__mailfail" role="alert">
          Email non inviata: avvisa il cliente a voce.
        </p>
      )}

      <div class="g-card__actions">
        {o.stato === 'ricevuto' && (
          <>
            <button class="g-btn g-btn--primary" disabled={p.busy} onClick={p.onAccept}>
              Accetta
            </button>
            <button class="g-btn g-btn--danger" disabled={p.busy} onClick={p.onReject}>
              Rifiuta
            </button>
          </>
        )}
        {o.stato === 'accettato' && (
          <button class="g-btn g-btn--primary" disabled={p.busy} onClick={p.onDeliver}>
            {deliverLabel(o)}
          </button>
        )}
        <a class={`g-btn ${o.email_non_inviata && decided ? 'g-btn--call-alert' : 'g-btn--ghost'}`} href={telHref(o.telefono_cliente)}>
          Chiama
        </a>
      </div>
        </div>
      </div>
    </article>
  );
}

function RejectModal({ o, onCancel, onConfirm }: { o: Card; onCancel: () => void; onConfirm: (motivo: string) => void }) {
  const [motivo, setMotivo] = useState('');
  return (
    <Modal title={`Rifiuta ${shortNum(o.numero_ordine)} · ${o.nome_cliente}`} onClose={onCancel}>
      <p class="g-modal__hint">Il cliente riceve il motivo per email e lo vede sulla pagina di attesa.</p>
      <fieldset class="g-reasons">
        <legend class="g-label">Motivo</legend>
        {MOTIVI_RIFIUTO.map((m) => (
          <label class="g-radio" key={m}>
            <input type="radio" name="motivo" value={m} checked={motivo === m} onChange={() => setMotivo(m)} />
            <span>{m}</span>
          </label>
        ))}
      </fieldset>
      <div class="g-modal__actions">
        <button class="g-btn g-btn--ghost" onClick={onCancel}>
          Indietro
        </button>
        <button class="g-btn g-btn--danger" disabled={!motivo} onClick={() => onConfirm(motivo)}>
          Conferma rifiuto
        </button>
      </div>
    </Modal>
  );
}

/* ---------- Storico ---------- */

function Storico({ busy, tick }: { busy: boolean; tick: number }) {
  const [q, setQ] = useState('');
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Card[]>([]);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');

  useEffect(() => {
    setPage(1);
  }, [q, date]);

  useEffect(() => {
    let alive = true;
    setState('loading');
    const t = setTimeout(async () => {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (date) qs.set('data', date);
      qs.set('page', String(page));
      const res = await api(`/api/gestione/ordini/storico?${qs}`);
      if (!alive) return;
      if (!res.ok) return setState('error');
      setRows(res.data.ordini);
      setPages(res.data.pagination.pagine || 1);
      setTotal(res.data.pagination.totale);
      setState('ok');
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, date, page, tick]);

  return (
    <section class="g-history" aria-label="Storico ordini">
      <div class="g-search">
        <div>
          <label class="g-label" for="g-q">
            Cerca per numero, nome o telefono
          </label>
          <input id="g-q" class="g-input" type="search" inputMode="search" value={q} onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} />
        </div>
        <div>
          <label class="g-label" for="g-date">
            Data
          </label>
          <input id="g-date" class="g-input" type="date" value={date} onInput={(e) => setDate((e.currentTarget as HTMLInputElement).value)} />
        </div>
      </div>
      {state === 'error' && (
        <p class="g-error" role="alert">
          Non riusciamo a caricare lo storico.
        </p>
      )}
      {state === 'ok' && <p class="g-history__count">{total === 1 ? '1 ordine' : `${total} ordini`}</p>}
      <div class="g-history__list">
        {rows.map((o, i) => (
          <OrderCard key={o.id} o={o} i={i} busy={busy} />
        ))}
        {state === 'ok' && rows.length === 0 && <p class="g-empty">Nessun ordine trovato.</p>}
      </div>
      {pages > 1 && (
        <nav class="g-pager" aria-label="Pagine">
          <button class="g-btn g-btn--ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ← Precedente
          </button>
          <span>
            {page} / {pages}
          </span>
          <button class="g-btn g-btn--ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Successiva →
          </button>
        </nav>
      )}
    </section>
  );
}

/* ---------- Pannello ---------- */

export default function Pannello({ userName, logo }: Props) {
  const [started, setStarted] = useState(false);
  const [lists, setLists] = useState<Lists | null>(null);
  const [offline, setOffline] = useState(false);
  const [tab, setTab] = useState<Tab>('da');
  const [view, setView] = useState<'oggi' | 'storico'>('oggi');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean; undo?: () => void } | null>(null);
  const [rejecting, setRejecting] = useState<Card | null>(null);
  /** si incrementa a ogni aggiornamento: lo storico si ricarica insieme alle liste */
  const [tick, setTick] = useState(0);
  // Prenotazioni tavolo
  const [area, setArea] = useState<'ordini' | 'prenotazioni' | 'orari' | 'sconti'>('ordini');
  const [prenLists, setPrenLists] = useState<PrenLists | null>(null);
  const [prenTab, setPrenTab] = useState<Tab>('da');
  const [prenRejecting, setPrenRejecting] = useState<PrenCard | null>(null);
  const [prenCanceling, setPrenCanceling] = useState<PrenCard | null>(null);
  /** Menù delle sezioni aperto (solo sul telefono) */
  const [menuOpen, setMenuOpen] = useState(false);

  const audio = useRef<AudioContext | null>(null);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);
  const toastTimer = useRef<number>(0);
  const [wakeOk, setWakeOk] = useState(true);

  const pendingOrders = lists?.da_accettare.length ?? 0;
  const pendingBookings = prenLists?.da_confermare.length ?? 0;
  /** ordini da accettare + prenotazioni da confermare: fanno suonare il pannello */
  const pending = pendingOrders + pendingBookings;

  const inFlight = useRef(false);
  const signature = useRef('');
  const prenSignature = useRef('');
  const reload = useCallback(async () => {
    if (inFlight.current) return; // con il controllo frequente non si sovrappongono le richieste
    inFlight.current = true;
    try {
      const [res, prenRes] = await Promise.all([api('/api/gestione/ordini'), api('/api/gestione/prenotazioni')]);
      if (res.ok && res.data) {
        const next: Lists = { da_accettare: res.data.da_accettare, in_corso: res.data.in_corso, chiusi_oggi: res.data.chiusi_oggi };
        // aggiorna solo se è cambiato qualcosa (ordini, stati, email): niente ridisegni né richieste inutili allo storico
        const sig = JSON.stringify(next);
        if (sig !== signature.current) {
          signature.current = sig;
          setLists(next);
          setTick((n) => n + 1);
        }
      }
      if (prenRes.ok && prenRes.data) {
        const next: PrenLists = { da_confermare: prenRes.data.da_confermare, confermate: prenRes.data.confermate, chiuse: prenRes.data.chiuse };
        const sig = JSON.stringify(next);
        if (sig !== prenSignature.current) {
          prenSignature.current = sig;
          setPrenLists(next);
        }
      }
      // avviso rosso finché non tornano entrambe le liste
      setOffline(!(res.ok && res.data) || !(prenRes.ok && prenRes.data));
    } finally {
      inFlight.current = false;
    }
  }, []);

  // Aggiornamento ogni 3 secondi (e subito all'avvio)
  useEffect(() => {
    if (!started) return;
    reload();
    const t = setInterval(reload, POLL_MS);
    const onOnline = () => reload();
    const onOffline = () => setOffline(true);
    addEventListener('online', onOnline);
    addEventListener('offline', onOffline);
    return () => {
      clearInterval(t);
      removeEventListener('online', onOnline);
      removeEventListener('offline', onOffline);
    };
  }, [started, reload]);

  // Suono ripetuto finché ci sono ordini da accettare
  useEffect(() => {
    if (!started || pending === 0) return;
    const play = () => audio.current && audio.current.state === 'running' && beep(audio.current);
    play();
    const t = setInterval(play, BEEP_EVERY_MS);
    return () => clearInterval(t);
  }, [started, pending > 0]);

  // Titolo della scheda del browser con il numero di ordini da accettare
  useEffect(() => {
    document.title = pending > 0 ? `(${pending}) Da accettare · Gestione ordini` : 'Gestione ordini · Aldo Prestera Pizzeria';
  }, [pending]);

  // Schermo acceso (Wake Lock): si perde quando la scheda va in background, quindi si richiede di nuovo
  const requestWake = useCallback(async () => {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
      if (!nav.wakeLock) return setWakeOk(false);
      wake.current = await nav.wakeLock.request('screen');
      setWakeOk(true);
    } catch {
      setWakeOk(false);
    }
  }, []);
  useEffect(() => {
    if (!started) return;
    const onVis = () => document.visibilityState === 'visible' && requestWake();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [started, requestWake]);

  const start = async () => {
    // Serve un tocco dell'utente: è così che il browser permette il suono
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audio.current = new AC();
      await audio.current.resume();
      beep(audio.current); // prova: se la senti, il suono funziona
    } catch {
      /* senza audio il pannello funziona comunque */
    }
    requestWake();
    setStarted(true);
  };

  const say = (text: string, opts: { error?: boolean; undo?: () => void } = {}) => {
    clearTimeout(toastTimer.current);
    setToast({ text, ...opts });
    toastTimer.current = window.setTimeout(() => setToast(null), opts.undo ? UNDO_MS : 5000);
  };

  const setStato = async (o: Card, stato: 'accettato' | 'rifiutato' | 'consegnato', motivo?: string) => {
    setBusyId(o.id);
    const res = await api(`/api/gestione/ordini/${o.id}/stato`, { stato, motivo });
    setBusyId(null);
    if (!res.ok) {
      say(res.data?.error ?? 'Operazione non riuscita: controlla la connessione.', { error: true });
    } else if (stato === 'consegnato') {
      // "Annulla" per qualche secondo: riporta l'ordine ad accettato (correzione)
      say(`${shortNum(o.numero_ordine)} ${deliverLabel(o).toLowerCase()}`, {
        undo: async () => {
          const back = await api(`/api/gestione/ordini/${o.id}/stato`, { stato: 'accettato' });
          say(back.ok ? 'Annullato: ordine di nuovo in corso.' : (back.data?.error ?? 'Impossibile annullare.'), { error: !back.ok });
          reload();
        },
      });
    } else if (res.data?.ordine?.email_non_inviata) {
      say('Fatto, ma l’email al cliente non è partita: chiamalo.', { error: true });
    }
    reload();
  };

  /** Conferma, rifiuto (con motivo) o annullo di una prenotazione: l'email al cliente la manda il sito */
  const setPrenStato = async (o: PrenCard, stato: PrenAction, motivo?: string) => {
    setBusyId(o.id);
    const res = await api(`/api/gestione/prenotazioni/${o.id}/stato`, { stato, motivo });
    setBusyId(null);
    if (!res.ok) {
      say(res.data?.error ?? 'Operazione non riuscita: controlla la connessione.', { error: true });
    } else if (res.data?.prenotazione?.email_non_inviata) {
      say('Fatto, ma l’email al cliente non è partita: chiamalo.', { error: true });
    } else {
      say(stato === 'confermata' ? 'Prenotazione confermata: il cliente riceve l’email.' : 'Fatto: il cliente riceve l’email.');
    }
    reload();
  };

  const setTavolo = async (o: PrenCard, nota: string | null) => {
    const res = await api(`/api/gestione/prenotazioni/${o.id}/tavolo`, { tavolo_note: nota });
    if (!res.ok) say(res.data?.error ?? 'Nota non salvata: controlla la connessione.', { error: true });
    reload();
  };

  const tabs: { id: Tab; label: string; n: number }[] =
    area === 'ordini'
      ? [
          { id: 'da', label: 'Da accettare', n: lists?.da_accettare.length ?? 0 },
          { id: 'corso', label: 'In corso', n: lists?.in_corso.length ?? 0 },
          { id: 'chiusi', label: 'Chiusi oggi', n: lists?.chiusi_oggi.length ?? 0 },
        ]
      : [
          { id: 'da', label: 'Da confermare', n: prenLists?.da_confermare.length ?? 0 },
          { id: 'corso', label: 'Confermate', n: prenLists?.confermate.length ?? 0 },
          { id: 'chiusi', label: 'Chiuse', n: prenLists?.chiuse.length ?? 0 },
        ];
  const activeTab = area === 'ordini' ? tab : prenTab;
  const setActiveTab = area === 'ordini' ? setTab : setPrenTab;

  const column = (id: Tab, title: string, items: Card[] | undefined, empty: string) => (
    <section class={`g-col g-col--${id}${tab === id ? ' is-active' : ''}`} aria-labelledby={`g-col-${id}`}>
      <h2 id={`g-col-${id}`} class="g-col__title">
        {title} <span class="g-col__n">{items?.length ?? 0}</span>
      </h2>
      {items?.map((o, i) => (
        <OrderCard
          key={o.id}
          i={i}
          o={o}
          busy={busyId === o.id}
          onAccept={() => setStato(o, 'accettato')}
          onReject={() => setRejecting(o)}
          onDeliver={() => setStato(o, 'consegnato')}
        />
      ))}
      {items && items.length === 0 && <p class="g-empty">{empty}</p>}
    </section>
  );

  /* ----- Schermata iniziale ----- */
  if (!started) {
    return (
      <main class="g-start">
        <img src={logo.src} srcset={logo.srcset} alt="Aldo Prestera Pizzeria" height={40} />
        <h1>Ciao {userName}</h1>
        <p>
          Premi il pulsante per iniziare il servizio: il pannello suonerà finché ci sono ordini da accettare e terrà acceso lo schermo.
          Alza il volume del telefono.
        </p>
        <button class="g-btn g-btn--primary g-start__btn" onClick={start}>
          Inizia servizio
        </button>
        <button type="button" class="g-link" onClick={logout}>
          Esci
        </button>
      </main>
    );
  }

  return (
    <div class="g-app">
      {offline && (
        <div class="g-offline" role="alert">
          <strong>Connessione persa.</strong> Gli ordini potrebbero non essere aggiornati: sto riprovando.
        </div>
      )}
      <header class="g-header">
        <img src={logo.src} srcset={logo.srcset} alt="Aldo Prestera Pizzeria" height={40} />
        <span class="g-live">In servizio</span>
        {area === 'ordini' && (
          <div class="g-seg" role="group" aria-label="Vista">
            <button aria-pressed={view === 'oggi'} onClick={() => setView('oggi')}>
              Oggi
            </button>
            <button aria-pressed={view === 'storico'} onClick={() => setView('storico')}>
              Storico
            </button>
          </div>
        )}
        <button class="g-link g-header__exit" onClick={logout} title={userName}>
          Esci
        </button>
      </header>
      {!wakeOk && <p class="g-note">Lo schermo potrebbe spegnersi: impostalo su “sempre acceso” o tieni il telefono in carica.</p>}

      <nav
        class={`g-areas${menuOpen ? ' is-open' : ''}`}
        aria-label="Sezione"
        onClick={(e) => (e.target as HTMLElement).closest('.g-areas__list button') && setMenuOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setMenuOpen(false)}
      >
        <button type="button" class="g-areas__toggle" aria-expanded={menuOpen} aria-controls="g-sezioni" onClick={() => setMenuOpen(!menuOpen)}>
          <span class="g-areas__icona" aria-hidden="true" />
          <span>{{ ordini: 'Ordini', prenotazioni: 'Prenotazioni', orari: 'Orari', sconti: 'Sconti' }[area]}</span>
          {pending > 0 && (
            <span class="g-badge g-badge--alert" aria-label={`${pending} da gestire`}>
              {pending}
            </span>
          )}
        </button>
        <div class="g-areas__list" id="g-sezioni">
        <button class={area === 'ordini' ? 'is-active' : ''} aria-current={area === 'ordini' ? 'true' : undefined} onClick={() => setArea('ordini')}>
          Ordini
          <span class={`g-badge${pendingOrders > 0 ? ' g-badge--alert' : ''}`}>{pendingOrders}</span>
        </button>
        <button
          class={area === 'prenotazioni' ? 'is-active' : ''}
          aria-current={area === 'prenotazioni' ? 'true' : undefined}
          onClick={() => setArea('prenotazioni')}
        >
          Prenotazioni
          <span class={`g-badge${pendingBookings > 0 ? ' g-badge--alert' : ''}`}>{pendingBookings}</span>
        </button>
        <button class={area === 'orari' ? 'is-active' : ''} aria-current={area === 'orari' ? 'true' : undefined} onClick={() => setArea('orari')}>
          Orari
        </button>
        <button class={area === 'sconti' ? 'is-active' : ''} aria-current={area === 'sconti' ? 'true' : undefined} onClick={() => setArea('sconti')}>
          Sconti
        </button>
        </div>
      </nav>

      {area === 'orari' ? (
        <OrariView say={say} />
      ) : area === 'sconti' ? (
        <ScontiView say={say} />
      ) : area === 'prenotazioni' ? (
        <>
          <nav class="g-tabs" aria-label="Liste prenotazioni">
            {tabs.map((t) => (
              <button key={t.id} class={activeTab === t.id ? 'is-active' : ''} aria-current={activeTab === t.id ? 'true' : undefined} onClick={() => setActiveTab(t.id)}>
                {t.label}
                <span class={`g-badge${t.id === 'da' && t.n > 0 ? ' g-badge--alert' : ''}`}>{t.n}</span>
              </button>
            ))}
          </nav>
          {!prenLists ? (
            <p class="g-empty">Carico le prenotazioni…</p>
          ) : (
            <PrenotazioniColumns
              lists={prenLists}
              tab={prenTab}
              busyId={busyId}
              onAction={(o, a) => setPrenStato(o, a)}
              onAskReject={setPrenRejecting}
              onAskCancel={setPrenCanceling}
              onTable={setTavolo}
            />
          )}
        </>
      ) : view === 'oggi' ? (
        <>
          <nav class="g-tabs" aria-label="Liste ordini">
            {tabs.map((t) => (
              <button key={t.id} class={activeTab === t.id ? 'is-active' : ''} aria-current={activeTab === t.id ? 'true' : undefined} onClick={() => setActiveTab(t.id)}>
                {t.label}
                <span class={`g-badge${t.id === 'da' && t.n > 0 ? ' g-badge--alert' : ''}`}>{t.n}</span>
              </button>
            ))}
          </nav>
          {!lists ? (
            <p class="g-empty">Carico gli ordini…</p>
          ) : (
            <main class="g-cols">
              {column('da', 'Da accettare', lists.da_accettare, 'Nessun ordine in attesa.')}
              {column('corso', 'In corso', lists.in_corso, 'Nessun ordine in corso.')}
              {column('chiusi', 'Chiusi oggi', lists.chiusi_oggi, 'Ancora nessun ordine chiuso oggi.')}
            </main>
          )}
        </>
      ) : (
        <main class="g-cols g-cols--single">
          <Storico busy={false} tick={tick} />
        </main>
      )}

      {toast && (
        <div class={`g-toast${toast.error ? ' g-toast--error' : ''}`} role={toast.error ? 'alert' : 'status'}>
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              class="g-toast__undo"
              onClick={() => {
                const u = toast.undo!;
                setToast(null);
                u();
              }}
            >
              Annulla
            </button>
          )}
        </div>
      )}

      {prenRejecting && (
        <RejectReservationModal
          o={prenRejecting}
          onCancel={() => setPrenRejecting(null)}
          onConfirm={(m) => {
            const o = prenRejecting;
            setPrenRejecting(null);
            setPrenStato(o, 'rifiutata', m);
          }}
        />
      )}
      {prenCanceling && (
        <CancelReservationModal
          o={prenCanceling}
          onCancel={() => setPrenCanceling(null)}
          onConfirm={() => {
            const o = prenCanceling;
            setPrenCanceling(null);
            setPrenStato(o, 'annullata');
          }}
        />
      )}

      {rejecting && (
        <RejectModal
          o={rejecting}
          onCancel={() => setRejecting(null)}
          onConfirm={(m) => {
            const o = rejecting;
            setRejecting(null);
            setStato(o, 'rifiutato', m);
          }}
        />
      )}
    </div>
  );
}

async function logout() {
  await api('/api/gestione/logout', {});
  location.assign('/gestione/login');
}
