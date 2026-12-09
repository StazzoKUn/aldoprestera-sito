// Aggiorna il menù già presente nel DB secondo prisma/seed/prodotti-aldo-prestera.ts.
//   npm run db:menu-aggiorna             -> PROVA: mostra cosa cambierebbe, non scrive nulla
//   npm run db:menu-aggiorna -- --applica -> applica le modifiche
// Regole: lo SKU (categoria + nome) identifica il prodotto. Esistente -> aggiorna prezzo/IVA e lo riattiva
// (allinea anche la descrizione al seed, anche se vuota). Nuovo -> lo crea. Nel DB ma non più nel seed -> lo
// DISATTIVA (mai cancellato: gli ordini passati lo referenziano). Non tocca clienti né ordini.
process.env.LOG_QUERIES ??= "false";

const applica = process.argv.includes("--applica");
const { prisma } = await import("../src/db/prisma.js");
const { CATEGORIE, PRODOTTI } = await import("../prisma/seed/prodotti-aldo-prestera.js");

function slug(testo: string) {
  return testo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

try {
  const usati = new Set<string>();
  const voluti = PRODOTTI.map((p) => {
    const base = `${CATEGORIE[p.categoria].sku}-${slug(p.nome)}`.slice(0, 60);
    let sku = base;
    for (let n = 2; usati.has(sku); n++) sku = `${base}-${n}`;
    usati.add(sku);
    return { sku, nome: p.nome, descrizione: p.descrizione, prezzo: p.prezzo.toFixed(2), aliquota_iva: CATEGORIE[p.categoria].iva.toFixed(2) };
  });

  const nelDb = await prisma.prodotto.findMany();
  const perSku = new Map(nelDb.map((x) => [x.sku, x]));
  const nuovi: string[] = [];
  const prezzi: string[] = [];
  const riattivati: string[] = [];
  const invariati: string[] = [];

  for (const v of voluti) {
    const e = perSku.get(v.sku);
    if (!e) {
      nuovi.push(`${v.nome} (${v.sku}) ${v.prezzo}`);
      if (applica) await prisma.prodotto.create({ data: { ...v, valuta: "EUR", attivo: true } });
      continue;
    }
    const cambiaPrezzo = e.prezzo.toFixed(2) !== v.prezzo;
    const cambiaIva = e.aliquota_iva.toFixed(2) !== v.aliquota_iva;
    const cambiaNome = e.nome !== v.nome;
    const cambiaDesc = e.descrizione !== v.descrizione;
    if (cambiaPrezzo) prezzi.push(`${e.nome}: ${e.prezzo.toFixed(2)} -> ${v.prezzo}`);
    if (!e.attivo) riattivati.push(e.nome);
    if (cambiaPrezzo || cambiaIva || cambiaNome || cambiaDesc || !e.attivo) {
      if (applica) {
        await prisma.prodotto.update({
          where: { id: e.id },
          data: { nome: v.nome, prezzo: v.prezzo, aliquota_iva: v.aliquota_iva, attivo: true, descrizione: v.descrizione },
        });
      }
    } else invariati.push(e.nome);
  }

  const voluteSku = new Set(voluti.map((v) => v.sku));
  const daDisattivare = nelDb.filter((x) => x.attivo && !voluteSku.has(x.sku));
  if (applica && daDisattivare.length) {
    await prisma.prodotto.updateMany({ where: { id: { in: daDisattivare.map((x) => x.id) } }, data: { attivo: false } });
  }

  const elenco = (t: string, l: string[]) => console.log(`\n${t} (${l.length})${l.length ? "\n  " + l.join("\n  ") : ""}`);
  console.log(applica ? "=== APPLICATO ===" : "=== PROVA (non scrive nulla; per applicare: -- --applica) ===");
  elenco("Prezzi cambiati", prezzi);
  elenco("Nuovi prodotti", nuovi);
  elenco("Riattivati", riattivati);
  elenco("Disattivati (non più nel menù)", daDisattivare.map((x) => `${x.nome} (${x.sku}) ${x.prezzo.toFixed(2)}`));
  console.log(`\nInvariati: ${invariati.length}`);
} finally {
  await prisma.$disconnect();
}
