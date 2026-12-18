// Menu ufficiale di Aldo Prestera (Viale J. F. Kennedy 60, Aversa) come pubblicato su Just Eat:
// https://www.justeat.it/restaurants-aldo-prestera-aversa/menu
// Estratto il 2026-11-05 (versione del menu del 2026-08-26), 101 prodotti in 13 categorie.
//
// Riportati così come sono sul sito: nome, ingredienti (descrizione) e prezzo base in euro.
// AGGIORNATO il 2026-12-09: pizze, focaccia e Nutella secondo il listino di Aldo (PDF); saltimbocca e pizze al metro invariati; fritti, bevande, birre e vini aggiornati il 2026-12-09.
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
  // Ingredienti dalla foto del menù e dal PDF di Aldo (2026-12-10/11).  Cosacca (in foto, non nel DB) non aggiunta per scelta.
  p("Pizze Classiche", "Margherita", 5, "pomodoro, mozzarella e basilico"), // 2026-12-19: Aldo la vuole a 5 €
  p("Pizze Classiche", "Marinara", 4, "pomodoro, origano e aglio"), // 2026-12-19: Aldo la vuole a 4 €
  p("Pizze Classiche", "Diavola", 7.5, "pomodoro, mozzarella e salame piccante"),
  p("Pizze Classiche", "Capricciosa", 8, "pomodoro, mozzarella, cotto, funghi, carciofi e olive"),
  p("Pizze Classiche", "Filetto", 7, "pomodorino fresco e mozzarella"),
  p("Pizze Classiche", "Calzone classico", 7.5, "ricotta, prosciutto cotto, mozzarella e pepe"),
  p("Pizze Classiche", "Bufala", 7.5, "pomodoro, bufala, olio e basilico"),
  p("Pizze Classiche", "Carrettiera", 7.5, "friarielli, provola e salsiccia"),
  p("Pizze Classiche", "Primavera", 8, "mozzarella, pomodorini freschi, rucola, prosciutto crudo e scaglie di parmigiano"),
  p("Pizze Classiche", "4 Formaggi", 7.5, "gorgonzola, emmental, provola e mozzarella"),
  p("Pizze Classiche", "Mimosa", 7.5, "panna, prosciutto e mais"),
  p("Pizze Classiche", "Kebab", 7.5, "kebab di pollo, provola e patatine"),
  p("Pizze Classiche", "Wurstel e Patatine", 7.5, "wurstel e patatine, mozzarella"),
  p("Pizze Classiche", "Ortolana", 7.5, "mozzarella e verdure di stagione"),
  p("Pizze Classiche", "Calzone scarola", 7.5, "scarola, olive, provola e acciughe"),
  p("Pizze Classiche", "Crocchè", 7.5, "panna, prosciutto cotto, mozzarella e crocchè"),
  p("Pizze Classiche", "Nerano", 8, "crema di zucchine, pancetta, provola e formaggio"),
  p("Pizze Classiche", "Zucca a modo mio", 8.5, "zucca, porchetta, provola e formaggio"),
  p("Pizze Classiche", "Siciliana", 7, "pomodoro, mozzarella e melanzane"),
  p("Pizze Classiche", "Margherita bianca", 5, "mozzarella, olio e basilico"),
  p("Pizze Classiche", "Provola e pepe", 5, "pomodoro, provola, pepe, basilico e olio"),
  p("Pizze Classiche", "Olio e pomodoro", 4, "olio e pomodoro"),
  p("Pizze Classiche", "Parmigiana", 7.5, "parmigiana di melanzane, salsiccia, provola, basilico e olio"),
  p("Pizze Classiche", "Fritta classica", 7.5, "pizza fritta ripiena con ricotta, cicoli, provola, pomodoro e pepe"),
  p("Pizze Classiche", "Scarpariello", 7.5, "sugo allo scarpariello, parmigiano romano, olio e basilico"),

  // --- Pizze Speciali (3)
  p("Pizze Speciali", "Ariccia", 8, "patate al forno, porchetta, fonduta di formaggio e provola"),
  p("Pizze Speciali", "Pistacchio e mortadella", 8.5, "provola, crema di pistacchio, mortadella e granella di pistacchio"),
  p("Pizze Speciali", "Genovese", 9, "genovese napoletana con provola e pecorino"),

  // --- Pizze al Metro (4)
  p("Pizze al Metro", "Margherita al Metro", 13, "pomodoro, mozzarella e basilico"),
  p("Pizze al Metro", "Marinara al Metro", 10, "pomodoro, origano e aglio"),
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

  // --- Fritti (14) — listino di Aldo del 2026-12-09, senza descrizioni
  p("Fritti", "Patatine fritte - porzione piccola", 3),
  p("Fritti", "Patatine fritte - porzione grande", 5),
  p("Fritti", "Patatine e wurstel", 5),
  p("Fritti", "Salsiccia e patatine", 5),
  p("Fritti", "Kebab e patatine", 5),
  p("Fritti", "Crocchè grande", 1.5),
  p("Fritti", "Crocchè piccoli (3 pezzi)", 1),
  p("Fritti", "Arancini (4 pezzi)", 2.5),
  p("Fritti", "Zeppoline (6 pezzi)", 1),
  p("Fritti", "Zeppoline (15 pezzi)", 2),
  p("Fritti", "Polenta (3 pezzi)", 1),
  p("Fritti", "Mozzarella in carrozza (4 pezzi)", 2),
  p("Fritti", "Frittatina classica grande", 2.5),
  p("Fritti", "Frittatina classica piccola", 1.5),

  // --- Dolci (1)
  p("Dolci", "Pizza alla Nutella", 5, "Nutella"),

  // --- Bevande (6) — listino del 2026-12-09 (bibite e acqua)
  p("Bevande", "Fanta", 2),
  p("Bevande", "Pepsi", 2),
  p("Bevande", "Pepsi Zero", 2),
  p("Bevande", "Sprite", 2),
  p("Bevande", "Acqua Lieve piccola", 2),
  p("Bevande", "Acqua minerale 1 L", 2.5),

  // --- Birre (9)
  p("Birre", "Peroni 33 cl", 2),
  p("Birre", "Peroni 66 cl", 3),
  p("Birre", "Peroni analcolica", 3),
  p("Birre", "Heineken 33 cl", 2.5),
  p("Birre", "Heineken 66 cl", 3.5),
  p("Birre", "Tennent's 33 cl", 4),
  p("Birre", "San Diego Gluten Free 33 cl", 5),
  p("Birre", "Aldo Prestera Chiara 33 cl", 4),
  p("Birre", "Aldo Prestera Scura 33 cl", 4),

  // --- Vini (4)
  p("Vini", "Vino della casa bianco 75 cl", 5),
  p("Vini", "Vino della casa rosso 75 cl", 5),
  p("Vini", "Falanghina 75 cl", 7),
  p("Vini", "Aglianico 75 cl", 7),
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

