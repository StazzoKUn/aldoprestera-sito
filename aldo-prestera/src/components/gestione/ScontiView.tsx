import { useEffect, useState } from 'preact/hooks';
import { eur } from '../../lib/format';
import { api } from './api';
import { Modal } from './Modal';

// Sezione "Sconti" del pannello di Aldo: si scelgono uno o più prodotti e si mettono in sconto
// (percentuale o prezzo finale, con date facoltative). Il prezzo vero lo calcola ordini-api
// (modules/prodotti/sconto.logica.ts): qui c'è solo l'anteprima, con lo stesso arrotondamento.

interface Prodotto {
  id: string;
  sku: string;
  nome: string;
  prezzo: number;
  sconto_tipo: 'prezzo' | 'percentuale' | null;
  sconto_valore: number | null;
  sconto_dal: string | null;
  sconto_al: string | null;
  in_sconto: boolean;
  prezzo_finale: number;
}

// Categoria dal prefisso dello SKU, come nel menù del sito (lib/ordini-api.ts)
const CATEGORIE: [string, string][] = [
  ['SPE', 'Pizze speciali'],
  ['CLA', 'Pizze classiche'],
  ['RIP', 'Pizze ripiene'],
  ['MET', 'Pizze al metro'],
  ['SAL', 'Saltimbocca'],
  ['FOC', 'Focacce'],
  ['FRI', 'Fritti'],
  ['DOL', 'Dolci'],
  ['BEV', 'Bevande'],
  ['BIR', 'Birre'],
  ['VIN', 'Vini'],
];

const categoria = (sku: string) => {
  const [prefisso = '', secondo] = sku.split('-');
  const nome = CATEGORIE.find(([p]) => p === prefisso)?.[1] ?? 'Altro';
  return secondo === 'SG' ? `${nome} senza glutine` : nome;
};
const ordineCategoria = (sku: string) => {
  const [prefisso = '', secondo] = sku.split('-');
  const i = CATEGORIE.findIndex(([p]) => p === prefisso);
  return (i < 0 ? CATEGORIE.length : i) * 2 + (secondo === 'SG' ? 1 : 0);
};

/** La stessa pizza senza glutine: "CLA-MARGHERITA" → "CLA-SG-MARGHERITA-SENZA-GLUTINE" */
const gemella = (p: Prodotto, tutti: Prodotto[]) => {
  const [prefisso, secondo, ...resto] = p.sku.split('-');
  if (secondo === 'SG') return undefined;
  const sku = [prefisso, 'SG', secondo, ...resto, 'SENZA-GLUTINE'].join('-');
  return tutti.find((x) => x.sku === sku);
};

/** Voce in fondo alle categorie: tutti i prodotti che hanno uno sconto */
const SCONTATI = 'In sconto';
/** Voce in cima: tutto il menù, diviso per categoria */
const TUTTI = 'Tutti i prodotti';

const oggi = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
const dataBreve = (ymd: string) =>
  new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T12:00:00Z`)).replace(/\./g, '');

/** "-20% · dal 1 gen al 6 gen" */
const descriviSconto = (p: Prodotto) => {
  const cosa = p.sconto_tipo === 'percentuale' ? `-${p.sconto_valore}%` : `a ${eur(p.sconto_valore!)}`;
  const quando = [p.sconto_dal && `dal ${dataBreve(p.sconto_dal)}`, p.sconto_al && `fino al ${dataBreve(p.sconto_al)}`].filter(Boolean).join(' ');
  return quando ? `${cosa} · ${quando}` : cosa;
};

const statoSconto = (p: Prodotto): { testo: string; classe: string } | null => {
  if (!p.sconto_tipo) return null;
  if (p.in_sconto) return { testo: 'In sconto', classe: 'attivo' };
  if (p.sconto_al && p.sconto_al < oggi()) return { testo: 'Scaduto', classe: 'spento' };
  if (p.sconto_dal && p.sconto_dal > oggi()) return { testo: 'In programma', classe: 'attesa' };
  return { testo: 'Non applicato', classe: 'spento' }; // prezzo fisso non più sotto il listino
};

/** Anteprima del prezzo scontato, o null se lo sconto non abbasserebbe il listino */
const anteprima = (listino: number, tipo: 'prezzo' | 'percentuale', valore: number) => {
  if (!(valore > 0)) return null;
  const finale = tipo === 'prezzo' ? valore : Math.floor((Math.round(listino * 100) * (100 - valore)) / 1000 + 1e-9) / 10;
  return finale > 0 && finale < listino ? finale : null;
};

function ScontoModal(p: { scelti: Prodotto[]; tutti: Prodotto[]; onClose: () => void; onSaved: (lista: Prodotto[], quanti: number) => void }) {
  // Con un solo prodotto già scontato si parte dai suoi valori
  const uno = p.scelti.length === 1 ? p.scelti[0]! : null;
  const [tipo, setTipo] = useState<'prezzo' | 'percentuale'>(uno?.sconto_tipo ?? 'percentuale');
  const [valore, setValore] = useState(uno?.sconto_valore ? String(uno.sconto_valore) : '');
  const [dal, setDal] = useState(uno?.sconto_dal ?? '');
  const [al, setAl] = useState(uno?.sconto_al ?? '');
  const [conGemelle, setConGemelle] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const gemelle = p.scelti.map((x) => gemella(x, p.tutti)).filter((x): x is Prodotto => !!x && !p.scelti.includes(x));
  const finali = conGemelle ? [...p.scelti, ...gemelle] : p.scelti;
  const n = Number(valore.replace(',', '.'));

  const save = async () => {
    setError('');
    if (!(n > 0)) return setError(tipo === 'percentuale' ? 'Scrivi la percentuale di sconto.' : 'Scrivi il prezzo scontato.');
    if (al && al < (dal || oggi())) return setError('La data di fine è già passata o precede l’inizio.');
    setBusy(true);
    const res = await api('/api/gestione/sconti', {
      prodotto_ids: finali.map((x) => x.id),
      sconto: { tipo, valore: String(n), dal: dal || null, al: al || null },
    });
    setBusy(false);
    if (!res.ok) return setError(res.data?.error ?? 'Non salvato: controlla la connessione.');
    p.onSaved(res.data.data, finali.length);
  };

  return (
    <Modal title={uno ? uno.nome : `${p.scelti.length} prodotti`} onClose={p.onClose}>
      <fieldset class="g-reasons">
        <legend class="g-label">Tipo di sconto</legend>
        {(
          [
            ['percentuale', 'Percentuale (es. 20%)'],
            ['prezzo', 'Prezzo finale (es. 6,00 €)'],
          ] as const
        ).map(([id, label]) => (
          <label class="g-radio" key={id}>
            <input type="radio" name="tipo" checked={tipo === id} onChange={() => setTipo(id)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <label class="g-label" for="sc-val">
        {tipo === 'percentuale' ? 'Sconto (%)' : 'Nuovo prezzo (€)'}
      </label>
      <input id="sc-val" class="g-input" type="text" inputMode="decimal" value={valore} onInput={(e) => setValore((e.currentTarget as HTMLInputElement).value)} />
      <div class="g-ecc__date">
        <div>
          <label class="g-label" for="sc-dal">
            Dal (facoltativo)
          </label>
          <input id="sc-dal" class="g-input" type="date" value={dal} onInput={(e) => setDal((e.currentTarget as HTMLInputElement).value)} />
        </div>
        <div>
          <label class="g-label" for="sc-al">
            Al, compreso (facoltativo)
          </label>
          <input id="sc-al" class="g-input" type="date" min={dal || oggi()} value={al} onInput={(e) => setAl((e.currentTarget as HTMLInputElement).value)} />
        </div>
      </div>
      <p class="g-hint">Senza date lo sconto parte subito e resta finché non lo togli.</p>
      {gemelle.length > 0 && (
        <label class="g-check">
          <input type="checkbox" checked={conGemelle} onChange={(e) => setConGemelle((e.currentTarget as HTMLInputElement).checked)} />
          <span>Sconta anche la versione senza glutine ({gemelle.length})</span>
        </label>
      )}
      {n > 0 && (
        <ul class="g-sconti__prev" aria-label="Anteprima dei prezzi">
          {finali.map((x) => {
            const f = anteprima(x.prezzo, tipo, n);
            return (
              <li key={x.id}>
                <span>{x.nome}</span>
                {f === null ? (
                  <em>nessuno sconto su {eur(x.prezzo)}</em>
                ) : (
                  <span>
                    <s>{eur(x.prezzo)}</s> <b>{eur(f)}</b>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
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

export default function ScontiView({ say }: { say: (text: string, opts?: { error?: boolean }) => void }) {
  const [prodotti, setProdotti] = useState<Prodotto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  const [scelti, setScelti] = useState<string[]>([]);
  const [aperta, setAperta] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Voce aperta nell'elenco a lato: una categoria oppure SCONTATI */
  const [scelta, setScelta] = useState('');
  /** Elenco delle categorie aperto (solo sul telefono, su computer è sempre visibile) */
  const [elencoAperto, setElencoAperto] = useState(false);

  const load = async () => {
    const res = await api('/api/gestione/sconti');
    if (res.ok && res.data) {
      setFailed(false);
      setProdotti(res.data.data);
    } else setFailed(true);
  };
  useEffect(() => {
    load();
  }, []);

  if (!prodotti) {
    return failed ? (
      <main class="g-orari">
        <p class="g-empty">
          Non riesco a caricare i prodotti.{' '}
          <button class="g-link" onClick={load}>
            Riprova
          </button>
        </p>
      </main>
    ) : (
      <p class="g-empty">Carico i prodotti…</p>
    );
  }

  const testo = q.trim().toLowerCase();
  const ordinati = [...prodotti].sort((a, b) => ordineCategoria(a.sku) - ordineCategoria(b.sku));
  const raggruppa = (lista: Prodotto[]) =>
    [...new Set(lista.map((p) => categoria(p.sku)))].map((nome) => ({ nome, voci: lista.filter((p) => categoria(p.sku) === nome) }));
  const gruppi = raggruppa(ordinati);
  const scontati = ordinati.filter((p) => p.sconto_tipo);
  const corrente = scelta === SCONTATI || scelta === TUTTI ? scelta : (gruppi.find((g) => g.nome === scelta) ?? gruppi[0])?.nome;
  // Una voce per volta; cercando un testo si vedono invece i risultati di tutte le categorie
  const mostrati = testo
    ? raggruppa(ordinati.filter((p) => `${p.nome} ${categoria(p.sku)}`.toLowerCase().includes(testo)))
    : corrente === SCONTATI
      ? raggruppa(scontati)
      : corrente === TUTTI
      ? gruppi
      : gruppi.filter((g) => g.nome === corrente);
  /** Scegliere una voce chiude la ricerca */
  const apri = (nome: string) => {
    setScelta(nome);
    setQ('');
    setElencoAperto(false);
  };
  const selezionati = prodotti.filter((p) => scelti.includes(p.id));

  const toggle = (ids: string[], si: boolean) => setScelti((s) => (si ? [...new Set([...s, ...ids])] : s.filter((x) => !ids.includes(x))));

  const togli = async () => {
    setBusy(true);
    const res = await api('/api/gestione/sconti', { prodotto_ids: selezionati.map((x) => x.id), sconto: null });
    setBusy(false);
    if (!res.ok) return say(res.data?.error ?? 'Non salvato: controlla la connessione.', { error: true });
    setProdotti(res.data.data);
    setScelti([]);
    say('Sconto tolto.');
  };

  return (
    <main class="g-orari g-sconti">
      <section class="g-orari__sec g-sconti__sec" aria-labelledby="sc-titolo">
        <h2 id="sc-titolo">Sconti</h2>
        <aside class="g-rules" aria-label="Come funziona">
          Tocca uno o più prodotti, poi «Metti in sconto». Il prezzo di listino non cambia: finito lo sconto si torna da soli al prezzo normale.
        </aside>
        <div class="g-sconti__corpo">
          <div class="g-sconti__colonna">
            <input
              class="g-input g-sconti__cerca"
              type="search"
              placeholder="Cerca un prodotto"
              aria-label="Cerca un prodotto o una categoria"
              value={q}
              onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)}
            />
            <h3 class="g-sconti__titolo" id="sc-cat">
              Categorie
            </h3>
            <button
              type="button"
              class="g-sconti__apri"
              aria-expanded={elencoAperto}
              aria-controls="sc-elenco-cat"
              aria-describedby="sc-cat"
              onClick={() => setElencoAperto(!elencoAperto)}
            >
              <span>{testo ? 'Risultati della ricerca' : corrente}</span>
              <span class="g-sconti__freccia" aria-hidden="true" />
            </button>
            <nav
              id="sc-elenco-cat"
              class={`g-sconti__lato${elencoAperto ? ' is-open' : ''}`}
              aria-labelledby="sc-cat"
              onKeyDown={(e) => e.key === 'Escape' && setElencoAperto(false)}
            >
              <button
                type="button"
                class={!testo && corrente === TUTTI ? 'is-active' : ''}
                aria-current={!testo && corrente === TUTTI ? 'true' : undefined}
                onClick={() => apri(TUTTI)}
              >
                <span>{TUTTI}</span>
                <small>{prodotti.length}</small>
              </button>
              {gruppi.map((g) => {
                const inSconto = g.voci.filter((v) => v.sconto_tipo).length;
                const quantiScelti = g.voci.filter((v) => scelti.includes(v.id)).length;
                const attiva = !testo && g.nome === corrente;
                return (
                  <button type="button" key={g.nome} class={attiva ? 'is-active' : ''} aria-current={attiva ? 'true' : undefined} onClick={() => apri(g.nome)}>
                    <span>{g.nome}</span>
                    <small>
                      {quantiScelti > 0 && <b>{quantiScelti} ✓</b>}
                      {inSconto > 0 && <i aria-label={`${inSconto} in sconto`}>{inSconto}</i>}
                      {g.voci.length}
                    </small>
                  </button>
                );
              })}
              <button
                type="button"
                class={`g-sconti__scontati${!testo && corrente === SCONTATI ? ' is-active' : ''}`}
                aria-current={!testo && corrente === SCONTATI ? 'true' : undefined}
                onClick={() => apri(SCONTATI)}
              >
                <span>{SCONTATI}</span>
                <small>{scontati.length}</small>
              </button>
            </nav>
          </div>
        <div class="g-sconti__elenco">
        {mostrati.length === 0 && <p class="g-empty">{testo ? 'Nessun prodotto trovato.' : 'Nessun prodotto ha uno sconto.'}</p>}
        {mostrati.map((g) => {
          const ids = g.voci.map((v) => v.id);
          const tutti = ids.every((id) => scelti.includes(id));
          return (
            <div class="g-sconti__cat" key={g.nome}>
              <div class="g-sconti__head">
                <h3>{g.nome}</h3>
                <button type="button" class="g-link" onClick={() => toggle(ids, !tutti)}>
                  {tutti ? 'Togli selezione' : 'Seleziona tutti'}
                </button>
              </div>
              <div class="g-sconti__voci">
              {g.voci.map((p) => {
                const stato = statoSconto(p);
                return (
                  <label class="g-check g-sconti__riga" key={p.id}>
                    <input type="checkbox" checked={scelti.includes(p.id)} onChange={(e) => toggle([p.id], (e.currentTarget as HTMLInputElement).checked)} />
                    <span class="g-sconti__nome">
                      {p.nome}
                      {stato && (
                        <small class={`g-sconti__stato is-${stato.classe}`}>
                          {stato.testo}: {descriviSconto(p)}
                        </small>
                      )}
                    </span>
                    <span class="g-sconti__prezzo">
                      {p.in_sconto ? (
                        <>
                          <s>{eur(p.prezzo)}</s> <b>{eur(p.prezzo_finale)}</b>
                        </>
                      ) : (
                        eur(p.prezzo)
                      )}
                    </span>
                  </label>
                );
              })}
              </div>
            </div>
          );
        })}
        </div>
        </div>

        {selezionati.length > 0 && (
          <div class="g-sconti__barra" role="group" aria-label="Azioni sui prodotti scelti">
            <span>
              {selezionati.length === 1 ? '1 prodotto scelto' : `${selezionati.length} prodotti scelti`}
              <button type="button" class="g-link" onClick={() => setScelti([])}>
                Annulla
              </button>
            </span>
            <div>
              {selezionati.some((p) => p.sconto_tipo) && (
                <button class="g-btn g-btn--danger" disabled={busy} onClick={togli}>
                  Togli sconto
                </button>
              )}
              <button class="g-btn g-btn--primary" onClick={() => setAperta(true)}>
                Metti in sconto
              </button>
            </div>
          </div>
        )}
      </section>

      {aperta && (
        <ScontoModal
          scelti={selezionati}
          tutti={prodotti}
          onClose={() => setAperta(false)}
          onSaved={(lista, quanti) => {
            setAperta(false);
            setProdotti(lista);
            setScelti([]);
            say(quanti === 1 ? 'Sconto salvato.' : `Sconto salvato su ${quanti} prodotti.`);
          }}
        />
      )}
    </main>
  );
}
