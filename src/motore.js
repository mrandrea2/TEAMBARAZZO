/**
 * Motore di calcolo per le due fasi dell'asta.
 *
 * FASE BUSTE   — offerta segreta: paghi quello che scrivi.
 * FASE DIRETTA — asta a chiamata: paghi uno più dell'ultimo rilancio,
 *                quindi non serve un'offerta ma un tetto di rinuncia.
 */

import { DB, ROLES, BUDGET } from "./listone.js";

/** Le buste si vincono con numeri dispari: evita i pareggi. */
export const dispari = (x) => {
  const r = Math.max(1, Math.round(x));
  return r % 2 === 0 ? r + 1 : r;
};

export const chiave = (p) => `${p.n}|${p.r}`;

/**
 * Fotografia della cassa dopo le buste.
 * Ogni slot ancora vuoto va coperto: si tiene 1 credito a testa da parte,
 * altrimenti si arriva in fondo con la rosa incompleta.
 */
export function cassa(stato, prezzi) {
  const presi = DB.filter((p) => stato[p.id] === "preso");
  const spesi = presi.reduce((s, p) => s + (prezzi[p.id] ?? 0), 0);
  const residuo = BUDGET - spesi;

  const mancanti = {};
  ROLES.forEach((R) => {
    mancanti[R.k] = Math.max(0, R.slots - presi.filter((p) => p.r === R.k).length);
  });
  const slotVuoti = Object.values(mancanti).reduce((a, b) => a + b, 0);

  return {
    presi,
    spesi,
    residuo,
    mancanti,
    slotVuoti,
    /** Il massimo che puoi mettere su un singolo giocatore senza restare scoperto. */
    tettoAssoluto: Math.max(1, residuo - Math.max(0, slotVuoti - 1)),
  };
}

/**
 * Come spalmare i crediti rimasti sugli slot ancora vuoti.
 * Il peso di un reparto è il suo valore medio per slot: un attaccante
 * mancante pesa molto più di un terzo portiere.
 * Dentro il reparto, il primo slot prende la fetta più grande.
 */
export function pianoDiretta(stato, prezzi) {
  const c = cassa(stato, prezzi);
  if (c.slotVuoti === 0) return { ...c, reparti: [] };

  const spendibile = Math.max(0, c.residuo - c.slotVuoti);

  const pesi = ROLES.map((R) => ({
    R,
    vuoti: c.mancanti[R.k],
    peso: (R.budget / R.slots) * c.mancanti[R.k],
  }));
  const pesoTot = pesi.reduce((s, x) => s + x.peso, 0) || 1;

  const reparti = pesi
    .filter((x) => x.vuoti > 0)
    .map(({ R, vuoti, peso }) => {
      const quota = Math.round((spendibile * peso) / pesoTot);
      // Dentro il reparto: 1° slot più ricco, poi a scendere (n, n-1, ... 1)
      const scala = Array.from({ length: vuoti }, (_, i) => vuoti - i);
      const scalaTot = scala.reduce((a, b) => a + b, 0);
      const slot = scala.map((s) => Math.max(1, Math.round((quota * s) / scalaTot) + 1));
      return { ruolo: R.k, label: R.label, vuoti, quota: quota + vuoti, slot };
    });

  return { ...c, reparti };
}

/**
 * Candidati per un reparto in diretta.
 * Esclude chi è già tuo, chi è andato ad altri e chi ha un problema aperto:
 * in diretta non c'è tempo per fare verifiche.
 */
export function candidati(ruolo, stato, tetto, limite = 8) {
  return DB.filter(
    (p) =>
      p.r === ruolo &&
      !stato[p.id] &&
      !p.tags.includes("escluso") &&
      p.q <= tetto
  )
    .map((p) => {
      const rischio = p.al ? -3 : 0;
      const titolare = p.tags.includes("titolare") ? 1.5 : 0;
      // Convenienza: quanto rende rispetto a quanto costa, con un premio
      // ai profili sicuri e una penalità a chi ha una situazione aperta.
      return { p, punteggio: p.v * 2 + titolare + rischio + (p.q / Math.max(tetto, 1)) * 1.5 };
    })
    .sort((a, b) => b.punteggio - a.punteggio)
    .slice(0, limite)
    .map((x) => x.p);
}

/** Piano B dopo una busta persa: stesso profilo, prezzo simile. */
export function alternative(perso, stato, creditiLiberi, limite = 3) {
  return DB.filter(
    (p) => p.r === perso.r && p.id !== perso.id && !stato[p.id] && !p.tags.includes("escluso")
  )
    .map((p) => {
      const affinita = p.tags.filter((t) => perso.tags.includes(t)).length;
      const scarto = Math.abs(p.q - perso.q) / Math.max(perso.q, 1);
      const fuoriBudget = p.q <= creditiLiberi ? 0 : -6;
      const rischio = p.al ? -1.5 : 0;
      return { p, punteggio: affinita * 3 + p.v * 2 - scarto * 2.5 + fuoriBudget + rischio };
    })
    .sort((a, b) => b.punteggio - a.punteggio)
    .slice(0, limite)
    .map((x) => x.p);
}

/** Riassunto testuale, da incollare in chat per farsi rivedere la strategia. */
export function riassunto(stato, prezzi, offerte) {
  const c = cassa(stato, prezzi);
  const riga = (p) =>
    stato[p.id] === "preso" ? `${p.n} (${p.t}) preso a ${prezzi[p.id] ?? "?"}` : `${p.n} (${p.t})`;

  const presi = DB.filter((p) => stato[p.id] === "preso").map(riga);
  const persi = DB.filter((p) => stato[p.id] === "perso").map((p) => p.n);
  const attesa = DB.filter((p) => stato[p.id] === "busta").map(
    (p) => `${p.n} (offerta ${offerte[p.id] ?? "?"})`
  );

  return [
    "TEAM BARAZZO — stato asta",
    `Spesi ${c.spesi} di ${BUDGET}, residuo ${c.residuo}, slot vuoti ${c.slotVuoti}.`,
    "",
    `PRESI (${presi.length}): ${presi.join("; ") || "nessuno"}`,
    "",
    `PERSI: ${persi.join(", ") || "nessuno"}`,
    "",
    `ANCORA IN BUSTA: ${attesa.join("; ") || "nessuno"}`,
    "",
    "Slot mancanti per reparto: " +
      ROLES.map((R) => `${R.k} ${c.mancanti[R.k]}`).join(" · "),
  ].join("\n");
}

/* ============================================================
   CHI È USCITO DAL LISTONE
   Riconosce i nomi scritti al volo: senza accenti, solo cognome,
   maiuscole a caso, separati da virgole o a capo.
   ============================================================ */

const normalizza = (s) =>
  (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Analizza un testo libero e dice, riga per riga, chi ha riconosciuto.
 * Ritorna: { riga, trovati[], stato } dove trovati può avere
 * più di un elemento se il nome è ambiguo (es. i due Rrahmani).
 */
export function analizzaElenco(testo, stato = {}) {
  return testo
    .split(/[\n,;]+/)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((riga) => {
      const n = normalizza(riga);
      if (!n) return null;

      // 1) nome esatto  2) inizia per  3) è una delle parole  4) lo contiene
      let trovati = DB.filter((p) => normalizza(p.n) === n);
      if (!trovati.length) trovati = DB.filter((p) => normalizza(p.n).startsWith(n));
      if (!trovati.length) trovati = DB.filter((p) => normalizza(p.n).split(" ").includes(n));
      if (!trovati.length) trovati = DB.filter((p) => normalizza(p.n).includes(n));

      // Chi è già stato sistemato non va riproposto
      const liberi = trovati.filter((p) => !stato[p.id]);
      return {
        riga,
        trovati: liberi.length ? liberi : trovati,
        gia: liberi.length === 0 && trovati.length > 0,
      };
    })
    .filter(Boolean);
}

/** Ritrova un giocatore dal nome (e dal ruolo, se serve a sciogliere gli omonimi). */
export function trovaGiocatore(nome, ruolo) {
  const n = normalizza(nome);
  if (!n) return null;
  // I segnaposto non sono giocatori veri: non devono mai essere agganciati
  const veri = DB.filter((p) => !p.tags.includes("escluso"));
  const perRuolo = ruolo ? veri.filter((p) => p.r === ruolo) : veri;
  const cerca = (lista) =>
    lista.find((p) => normalizza(p.n) === n) ||
    lista.find((p) => normalizza(p.n).startsWith(n)) ||
    lista.find((p) => normalizza(p.n).split(" ").includes(n)) ||
    lista.find((p) => normalizza(p.n).includes(n));
  return cerca(perRuolo) || cerca(veri) || null;
}
