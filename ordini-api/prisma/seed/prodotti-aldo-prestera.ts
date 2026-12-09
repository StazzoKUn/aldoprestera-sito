// Menu ufficiale di Aldo Prestera (Viale J. F. Kennedy 60, Aversa) come pubblicato su Just Eat:
// https://www.justeat.it/restaurants-aldo-prestera-aversa/menu
// Estratto il 2026-11-05 (versione del menu del 2026-08-26), 101 prodotti in 13 categorie.
//
// Riportati così come sono sul sito: nome, ingredienti (descrizione) e prezzo base in euro.
// AGGIORNATO il 2026-12-09: pizze, focaccia e Nutella secondo il listino di Aldo (PDF); il resto invariato.
// Le versioni Senza Glutine sono generate qui sotto dalle pizze singole, allo stesso prezzo.
// Non importati: le aggiunte/varianti a pagamento (modificatori di Just Eat) e le etichette
// "vegetariano"/"alcol", perché lo schema del database non ha colonne per loro.

export type ProdottoMenu = { categoria: Categoria; nome: string; prezzo: number; descrizione: string | null };

export type Categoria = keyof typeof CATEGORIE;

// Prefisso SKU e aliquota IVA per categoria.
// IVA: ipotesi da verificare con il commercialista. 10% per i cibi preparati,
// 22% per le bevande (acqua, bibite, birre, vini) cedute confezionate.
export const CATEGORIE = {
  "Pizze Classiche": { sku: "CLA", iva: 10 },
  "Pizze Classiche Senza Glutine": { sku: "CLA-SG", iva: 10 },
  "Pizze Speciali": { sku: "SPE", iva: 10 },
  "Pizze Speciali Senza Glutine": { sku: "SPE-SG", iva: 10 },
  "Pizze Ripiene": { sku: "RIP", iva: 10 },
  "Pizze al Metro": { sku: "MET", iva: 10 },
  Focacce: { sku: "FOC", iva: 10 },
  Saltimbocca: { sku: "SAL", iva: 10 },
  Fritti: { sku: "FRI", iva: 10 },
  Dolci: { sku: "DOL", iva: 10 },
  Bevande: { sku: "BEV", iva: 22 },
  Birre: { sku: "BIR", iva: 22 },
  Vini: { sku: "VIN", iva: 22 },
} as const;

const p = (categoria: Categoria, nome: string, prezzo: number, descrizione: string | null = null): ProdottoMenu => ({
  categoria,
  nome,
  prezzo,
  descrizione,
});

const BASE: ProdottoMenu[] = [
  // --- Pizze Classiche (25) — listino del PDF di Aldo del 2026-12-09.
  // Nessuna pizza ha gli ingredienti (il PDF non li riporta): si aggiungono quando arrivano.
  p("Pizze Classiche", "Margherita", 4),
  p("Pizze Classiche", "Marinara", 5),
  p("Pizze Classiche", "Diavola", 7.5),
  p("Pizze Classiche", "Capricciosa", 8),
  p("Pizze Classiche", "Filetto", 7),
  p("Pizze Classiche", "Calzone classico", 7.5),
  p("Pizze Classiche", "Bufala", 7.5),
  p("Pizze Classiche", "Carrettiera", 7.5),
  p("Pizze Classiche", "Primavera", 8),
  p("Pizze Classiche", "4 Formaggi", 7.5),
  p("Pizze Classiche", "Mimosa", 7.5),
  p("Pizze Classiche", "Kebab", 7.5),
  p("Pizze Classiche", "Wurstel e Patatine", 7.5),
  p("Pizze Classiche", "Ortolana", 7.5),
  p("Pizze Classiche", "Calzone scarola", 7.5),
  p("Pizze Classiche", "Crocchè", 7.5),
  p("Pizze Classiche", "Nerano", 8),
  p("Pizze Classiche", "Zucca Modomia", 8.5),
  p("Pizze Classiche", "Siciliana", 7),
  p("Pizze Classiche", "Margherita bianca", 5),
  p("Pizze Classiche", "Provola e pepe", 5),
  p("Pizze Classiche", "Olio e pomodoro", 4),
  p("Pizze Classiche", "Parmigiana", 7.5),
  p("Pizze Classiche", "Fritta classica", 7.5),
  p("Pizze Classiche", "Scarpariello", 7.5),

  // --- Pizze Speciali (3)
  p("Pizze Speciali", "Ariccia", 8),
  p("Pizze Speciali", "Pistacchio e mortadella", 8.5),
  p("Pizze Speciali", "Genovese", 9),

  // --- Pizze al Metro (4)
  p("Pizze al Metro", "Margherita al Metro", 13),
  p("Pizze al Metro", "Marinara al Metro", 10),
  p("Pizze al Metro", "Metà Margherita al Metro", 14, "metà margherita e metà un gusto a scelta"),
  p("Pizze al Metro", "Mista al Metro", 16, "due o tre gusti a scelta"),

  // --- Focacce (1)
  p("Focacce", "Focaccia", 2),

  // --- Saltimbocca (14)
  p("Saltimbocca", "Saltimbocca Sorrentina", 8.5, "pomodorini, bocconcini, prosciutto crudo, rucola e grana"),
  p("Saltimbocca", "Saltimbocca Primavera", 8.5, "mozzarella, rucola, prosciutto crudo e grana"),
  p("Saltimbocca", "Saltimbocca Fiocco di Neve", 8.5, "prosciutto cotto, salsiccia, mozzarella e crocchè di patate"),
  p("Saltimbocca", "Saltimbocca Ortolana", 8.5, "peperoni, friarielli, melanzane e mozzarella"),
  p("Saltimbocca", "Saltimbocca Sali e Scendi", 8.5, "salsiccia, peperoni e mozzarella"),
  p("Saltimbocca", "Saltimbocca Kebab", 8.5, "kebab, mozzarella, patatine o insalata"),
  p("Saltimbocca", "Saltimbocca Carrettiera", 8.5, "salsiccia, friarielli e mozzarella"),
  p("Saltimbocca", "Saltimbocca Ariccia", 8.5, "porchetta, provola e funghi"),
  p("Saltimbocca", "Saltimbocca Wep", 8.5, "wurstel, patatine e mozzarella"),
  p("Saltimbocca", "Saltimbocca Prosciutto Cotto e Funghi", 8.5, "prosciutto cotto, funghi e mozzarella"),
  p("Saltimbocca", "Saltimbocca Porchetta e Friarielli", 8.5, "porchetta, provola e friarielli"),
  p("Saltimbocca", "Saltimbocca Siciliana", 8.5, "melanzane a funghetto, mozzarella e salsiccia"),
  p("Saltimbocca", "Saltimbocca Porchetta e Patatine", 8.5, "porchetta, patatine e mozzarella"),
  p("Saltimbocca", "Saltimbocca Prosciutto Cotto e Patate", 8.5, "prosciutto cotto, patatine e mozzarella"),

  // --- Fritti (10)
  p("Fritti", "Fritturina Mista", 3, "zeppolina, crocchè, arancino e polentina 5 pezzi"),
  p("Fritti", "Fritto Misto", 6, "1 crocchè medio, 1 frittatina, 1 arancino e patatine fritte"),
  p("Fritti", "Crocchè Medio", 2, "crocchè di patate imbottito con mozzarella"),
  p("Fritti", "Frittatina Pastellata classica", 3),
  p("Fritti", "Arancino Rosso siciliano", 2.5),
  p("Fritti", "Patatine e Wurstel", 5),
  p("Fritti", "Patatine e Salsiccia", 5),
  p("Fritti", "Patatine e Kebab", 5.5),
  p("Fritti", "Patatine Fritte", 3),
  p("Fritti", "Crocchè Senza Glutine Medio", 3, "crocchè di patate e imbottito con mozzarella"),

  // --- Dolci (1)
  p("Dolci", "Pizza alla Nutella", 5),

  // --- Bevande (6)
  p("Bevande", "Acqua Naturale 50cl", 1.5),
  p("Bevande", "Acqua Frizzante 50cl", 1.5),
  p("Bevande", "Coca-Cola Original Taste Can 33 cl", 2.5, "Bevanda analcolica."),
  p("Bevande", "Coca-Cola Zero Zuccheri 330 ml", 2.5, "Bevanda analcolica senza calorie con edulcoranti."),
  p("Bevande", "Fanta Original Sleek 33 cl", 2.5, "Bevanda analcolica."),
  p("Bevande", "Sprite Can Sleek 33 cl", 2.5, "Bevanda analcolica. Gusto lemon-lime."),

  // --- Birre (5)
  p("Birre", "Birra 33cl", 3.5),
  p("Birre", "Birra 66cl", 3.5),
  p("Birre", "Peroni Birra 66 cl", 3, "Birra alc. 4,7% vol."),
  p("Birre", "Peroni Senza Glutine 33cl", 3.5),
  p("Birre", "Peroni 33 cl", 2.5, "Birra alc. 4,7% vol."),

  // --- Vini (2)
  p("Vini", "Falanghina 25cl", 5),
  p("Vini", "Aglianico 75cl", 5),
];

// Senza glutine: stesso prezzo della pizza normale, nessun supplemento (nota del listino).
// I calzoni, le pizze al metro, la focaccia e la Nutella non hanno la versione senza glutine.
const senzaGlutine = (da: Categoria, a: Categoria): ProdottoMenu[] =>
  BASE.filter((x) => x.categoria === da && !x.nome.startsWith("Calzone")).map((x) => ({ ...x, categoria: a, nome: `${x.nome} Senza Glutine` }));

export const PRODOTTI: ProdottoMenu[] = [
  ...BASE,
  ...senzaGlutine("Pizze Classiche", "Pizze Classiche Senza Glutine"),
  ...senzaGlutine("Pizze Speciali", "Pizze Speciali Senza Glutine"),
];

