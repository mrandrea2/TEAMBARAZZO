import { ROLES, BUDGET } from "./listone.js";
import { trovaGiocatore } from "./motore.js";

/**
 * SPOGLIO DELLE BUSTE
 *
 * Regole, nell'ordine in cui contano:
 *
 * 1. Si valutano TUTTE le offerte di TUTTE le squadre insieme, dalla più alta
 *    alla più bassa. Non busta per busta: altrimenti chi viene aperto per primo
 *    sarebbe avvantaggiato.
 * 2. Il giocatore va a chi ha offerto di più.
 * 3. A parità di offerta vince chi ha consegnato prima.
 * 4. Un'offerta decade se la squadra ha già esaurito il budget o riempito
 *    quel reparto: il giocatore passa a chi ha offerto meno di lei.
 * 5. Chi resta con la rosa incompleta va all'asta a chiamata coi crediti che gli avanzano.
 */

const SLOT = Object.fromEntries(ROLES.map((R) => [R.k, R.slots]));

/** Legge una data scritta a mano in mille formati diversi; se non la capisce, la mette in fondo. */
function quando(testo) {
  if (!testo) return Number.MAX_SAFE_INTEGER;
  if (testo instanceof Date) return testo.getTime();
  const s = String(testo).trim();
  const iso = Date.parse(s);
  if (!Number.isNaN(iso)) return iso;
  // formato italiano: 31/08/2026 20:30
  const m = s.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:[ ,]+(\d{1,2})[:.](\d{2}))?/);
  if (m) {
    const [, g, me, a, h = 0, mi = 0] = m;
    const anno = a.length === 2 ? 2000 + +a : +a;
    return new Date(anno, me - 1, +g, +h, +mi).getTime();
  }
  return Number.MAX_SAFE_INTEGER;
}

export function spoglia(buste) {
  const squadre = {};
  const irregolari = [];
  const nonRiconosciuti = [];
  const tutte = [];

  buste.forEach((b, indice) => {
    const totale = b.offerte.reduce((s, o) => s + o.offerta, 0);
    squadre[b.squadra] = {
      nome: b.squadra,
      consegna: quando(b.consegna),
      ordine: indice,
      budget: BUDGET,
      speso: 0,
      presi: [],
      contaRuoli: Object.fromEntries(ROLES.map((R) => [R.k, 0])),
      offerto: totale,
      offerteFatte: b.offerte.length,
    };
    if (totale > BUDGET) {
      irregolari.push({ squadra: b.squadra, motivo: `ha offerto ${totale} crediti, ${totale - BUDGET} oltre il budget` });
    }

    b.offerte.forEach((o) => {
      const p = trovaGiocatore(o.giocatore, o.ruolo);
      if (!p) {
        nonRiconosciuti.push({ squadra: b.squadra, nome: o.giocatore });
        return;
      }
      tutte.push({ p, squadra: b.squadra, offerta: o.offerta });
    });
  });

  // Il cuore della cosa: tutte le offerte in fila, dalla più alta alla più bassa.
  // A pari offerta decide l'orario di consegna, poi l'ordine di caricamento.
  tutte.sort((a, b) => {
    if (b.offerta !== a.offerta) return b.offerta - a.offerta;
    const sa = squadre[a.squadra];
    const sb = squadre[b.squadra];
    if (sa.consegna !== sb.consegna) return sa.consegna - sb.consegna;
    return sa.ordine - sb.ordine;
  });

  const assegnati = new Map();
  const decadute = [];

  tutte.forEach(({ p, squadra, offerta }) => {
    if (assegnati.has(p.id)) return; // già vinto da chi aveva offerto di più
    const s = squadre[squadra];

    if (s.contaRuoli[p.r] >= SLOT[p.r]) {
      decadute.push({ p, squadra, offerta, motivo: `${ROLES.find((R) => R.k === p.r).label.toLowerCase()} al completo` });
      return;
    }
    const slotRimasti = ROLES.reduce((n, R) => n + (SLOT[R.k] - s.contaRuoli[R.k]), 0);
    if (s.speso + offerta > s.budget - (slotRimasti - 1)) {
      decadute.push({ p, squadra, offerta, motivo: "crediti insufficienti" });
      return;
    }

    assegnati.set(p.id, { p, squadra, prezzo: offerta });
    s.speso += offerta;
    s.contaRuoli[p.r] += 1;
    s.presi.push({ p, prezzo: offerta });
  });

  const classifica = Object.values(squadre)
    .map((s) => ({
      ...s,
      residuo: s.budget - s.speso,
      vuoti: ROLES.reduce((n, R) => n + (SLOT[R.k] - s.contaRuoli[R.k]), 0),
    }))
    .sort((a, b) => b.presi.length - a.presi.length || a.residuo - b.residuo);

  return {
    assegnazioni: [...assegnati.values()].sort((a, b) => b.prezzo - a.prezzo),
    squadre: classifica,
    decadute,
    irregolari,
    nonRiconosciuti,
  };
}

/** Il tabellone finale, da incollare nel gruppo. */
export function tabellone(esito) {
  const righe = ["SPOGLIO DELLE BUSTE", ""];
  esito.squadre.forEach((s) => {
    righe.push(`${s.nome.toUpperCase()} — ${s.presi.length} giocatori, ${s.speso} spesi, ${s.residuo} in cassa`);
    ROLES.forEach((R) => {
      const g = s.presi.filter((x) => x.p.r === R.k);
      if (g.length) righe.push(`  ${R.label}: ${g.map((x) => `${x.p.n} ${x.prezzo}`).join(" · ")}`);
    });
    if (s.vuoti) righe.push(`  Slot da riempire in diretta: ${s.vuoti}`);
    righe.push("");
  });
  return righe.join("\n");
}
