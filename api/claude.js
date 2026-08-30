/**
 * Ponte verso l'API Anthropic.
 *
 * La chiave vive SOLO qui, letta da process.env.ANTHROPIC_API_KEY.
 * Il browser non la vede mai.
 *
 * Tre modalità:
 *   "chat"    → risposta libera in testo (notizie su un giocatore, domande)
 *   "busta"   → ricostruisce l'intera busta e la restituisce in JSON
 *   "diretta" → propone i prossimi acquisti per chiudere la rosa, in JSON
 */

import { DB, ROLES, BUDGET } from "../src/listone.js";

const MODEL = "claude-sonnet-4-6";
const MAX_PROMPT = 8000;

const oggi = () =>
  new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });


/**
 * La dottrina del coach: i principi che devono guidare ogni consiglio.
 * Sono le regole che distinguono un consiglio da fantacalcio vero
 * da un elenco di nomi famosi.
 */
const DOTTRINA = `
COME SI RAGIONA AL FANTACALCIO

Titolarità prima del talento. Un buon giocatore che gioca 34 partite vale più di un fuoriclasse che ne gioca 18. Prima di ogni consiglio chiediti se quel giocatore è titolare oggi, non se lo era l'anno scorso.

I bonus pesano più della media voto, tranne in difesa. Un gol vale 3 punti, un assist 1: chi ne fa dieci sposta il campionato. In difesa invece conta il modificatore, quindi servono voti alti e costanti più che gol.

I rigoristi valgono un premio. Chi calcia i rigori porta 4-6 punti in più a stagione a parità di tutto il resto: pagalo di più senza esitare.

Non pagare l'hype. Il talento giovane e le voci di mercato gonfiano i prezzi. Il valore sta in chi rende quanto un big e costa metà.

Meglio due buoni che un fenomeno e uno scarto. Chi spende metà budget su un solo nome poi schiera dodici riserve. La rosa competitiva ha una linea di titolari, non una stella.

Gli infortunati non sono occasioni. Un mese di stop sono quattro giornate a zero: prendili solo a prezzo di quarto slot.

I crediti avanzati a fine asta sono crediti buttati. Meglio arrivare a zero avendo alzato un reparto che restare con venti in tasca.

LE DUE MATEMATICHE

A buste chiuse si paga esattamente la cifra scritta e non ci sono rilanci. Quindi: sovraofferta decisa e volontaria su due o tre nomi, prezzo di listino su tutti gli altri, e numeri dispari per evitare i pareggi. Sovraofferire su tutti significa finire il budget a metà rosa.

All'asta a chiamata si paga uno più dell'ultimo rilancio. Quindi non si dicono offerte ma si fissano TETTI: la cifra oltre la quale ti alzi e passi al nome dopo. Lascia che siano gli altri a spingere sui nomi da copertina, e prendi la seconda fascia quando le casse altrui sono vuote.

Serve sempre almeno 1 credito per ogni slot ancora da riempire: chi lo dimentica chiude l'asta con la rosa incompleta.
`;

const BASE =
  `Sei il capo scouting del Team Barazzo per l'asta di fantacalcio della Serie A 2026/27. Oggi è ${oggi()}. ` +
  `Cerca sempre sul web prima di rispondere: infortuni, trasferimenti e formazioni cambiano ogni giorno. ` +
  `Scrivi in italiano, diretto, senza premesse. Se non trovi conferme, dillo invece di inventare. ` +
  `Parla solo di fantacalcio: mai di scommesse con denaro reale.`;

/** Il listone in forma compatta, così il modello sceglie solo tra chi esiste davvero. */
function pool(esclusi = []) {
  const fuori = new Set(esclusi);
  return DB.filter((p) => !fuori.has(`${p.n}|${p.r}`) && !p.tags.includes("escluso"))
    .map((p) => `${p.n}|${p.r}|${p.t}|q${p.q}|v${p.v}${p.al ? "|ALLERTA:" + p.al : ""}`)
    .join("\n");
}

const REGOLE_ROSA =
  ROLES.map((R) => `${R.slots} ${R.label.toLowerCase()}`).join(", ") +
  `, per un totale di ${ROLES.reduce((s, R) => s + R.slots, 0)} giocatori e ${BUDGET} crediti`;

function costruisci(body) {
  const { mode = "chat", prompt = "", esclusi = [], presi = [], residuo = BUDGET, istruzioni = "" } = body;

  if (mode === "busta") {
    return {
      system:
        BASE +
        `\n\nDevi comporre una busta per un'asta a offerte segrete: si paga esattamente la cifra che si scrive, ` +
        `non esistono rilanci. Quindi su due o tre nomi conviene sovraofferire in modo deciso, e su tutti gli ` +
        `altri restare vicini al valore di listino. Usa numeri dispari per evitare i pareggi.` +
        `\n\nRosa da comporre: ${REGOLE_ROSA}.` +
        `\n\nScegli ESCLUSIVAMENTE dal listone che ti viene dato. Il campo q è la quotazione su scala ${BUDGET}, ` +
        `v va da 1 a 5 e indica quanto rende rispetto a quanto costa. Chi ha una ALLERTA ha un infortunio o una ` +
        `trattativa aperta: evitalo, salvo motivo forte.` +
        `\n\nRispondi SOLO con un oggetto JSON, senza testo prima o dopo:` +
        `\n{"strategia":"due frasi sulla logica scelta","colpi":["Nome|R","Nome|R"],` +
        `"busta":[{"nome":"Nome esatto dal listone","ruolo":"P","offerta":13,"perche":"mezza riga"}]}` +
        `\n\nIl campo colpi elenca i due o tre nomi su cui stai sovraofferendo apposta. ` +
        `La somma delle offerte deve stare tra ${BUDGET - 10} e ${BUDGET}.`,
      user:
        `Listone disponibile:\n${pool(esclusi)}\n\n` +
        (istruzioni ? `Richieste del presidente, da rispettare: ${istruzioni}\n\n` : "") +
        `Componi la busta.`,
    };
  }

  if (mode === "diretta") {
    return {
      system:
        BASE +
        `\n\nLa fase a buste è finita, ora si va all'asta a chiamata: si paga uno più dell'ultimo rilancio. ` +
        `Quindi non servono offerte ma TETTI, cioè la cifra oltre la quale ci si ferma e si passa oltre.` +
        `\n\nRosa completa: ${REGOLE_ROSA}.` +
        `\n\nScegli ESCLUSIVAMENTE dal listone dato, che contiene solo i giocatori ancora liberi.` +
        `\n\nRispondi SOLO con un oggetto JSON:` +
        `\n{"strategia":"due frasi su come spendere il residuo","evitare":"su cosa non spendere",` +
        `"proposte":[{"nome":"Nome esatto","ruolo":"A","tetto":17,"perche":"mezza riga"}]}` +
        `\n\nLe proposte devono coprire gli slot vuoti e la somma dei tetti non deve superare il residuo.`,
      user:
        `Listone ancora libero:\n${pool(esclusi)}\n\n` +
        `Ho già preso: ${presi.join("; ") || "nessuno"}.\n` +
        `Mi restano ${residuo} crediti.\n\n` +
        (istruzioni ? `Richieste del presidente: ${istruzioni}\n\n` : "") +
        `Dimmi come chiudere la rosa.`,
    };
  }


  if (mode === "coach") {
    const x = body.contesto || {};
    const reparti = (x.tettiPerSlot || [])
      .map((r) => `${r.label}: ${r.vuoti} da prendere, tetti ${r.slot.join("/")}`)
      .join("\n  ");

    return {
      system:
        BASE +
        "\n" + DOTTRINA +
        `\n\nLA SITUAZIONE ADESSO` +
        `\nFase: ${x.fase === "diretta" ? "asta a chiamata sui giocatori rimasti" : x.fase === "esito" ? "registrazione degli esiti delle buste" : "preparazione delle buste"}.` +
        `\nBudget ${BUDGET}. Spesi ${x.spesi ?? 0}, in cassa ${x.residuo ?? BUDGET}.` +
        `\nRosa: ${REGOLE_ROSA}. Slot ancora vuoti: ${x.slotVuoti ?? "—"}.` +
        `\nMassimo su un singolo nome senza restare scoperto: ${x.tettoAssoluto ?? "—"} crediti.` +
        (reparti ? `\nCome sono spalmati i crediti rimasti:\n  ${reparti}` : "") +
        `\nGià miei: ${(x.presi || []).join("; ") || "nessuno"}.` +
        `\nAncora in busta, non ancora assegnati: ${(x.busta || []).join("; ") || "nessuno"}.` +
        `\nGià presi da altre squadre: ${(x.usciti || []).join(", ") || "nessuno"}.` +
        `\n\nCOME RISPONDERE` +
        `\nDai sempre numeri concreti su scala ${BUDGET}, mai percentuali vaghe. Quando proponi un giocatore ` +
        `di' fino a quanto arrivare e perché ti fermi lì. Non proporre chi è già mio o già di un altro. ` +
        `Se il consiglio contraddice quello che ha già in busta, dillo apertamente invece di assecondarlo. ` +
        `Massimo 10 righe, niente elenchi lunghi: tre nomi ben motivati battono dieci nomi buttati lì.`,
      user: prompt,
    };
  }

  return { system: BASE, user: prompt };
}

/** Il modello a volte incornicia il JSON: si toglie la cornice e si legge il contenuto. */
function leggiJson(testo) {
  const pulito = testo.replace(/```json|```/g, "").trim();
  const apre = pulito.indexOf("{");
  const chiude = pulito.lastIndexOf("}");
  if (apre === -1 || chiude === -1) return null;
  try {
    return JSON.parse(pulito.slice(apre, chiude + 1));
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST." });

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return res.status(500).json({
      error:
        "Manca la variabile ANTHROPIC_API_KEY. Aggiungila su Vercel in Settings → Environment Variables, poi rilancia il deploy.",
    });
  }

  const body = req.body || {};
  const mode = body.mode || "chat";
  if ((mode === "chat" || mode === "coach") && (!body.prompt || body.prompt.length > MAX_PROMPT)) {
    return res.status(400).json({ error: "Domanda mancante o troppo lunga." });
  }

  const { system, user } = costruisci(body);

  try {
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: mode === "busta" || mode === "diretta" ? 3000 : 1200,
        system,
        messages: mode === "coach" && Array.isArray(body.messages) && body.messages.length
          ? body.messages
          : [{ role: "user", content: user }],
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: mode === "busta" || mode === "diretta" ? 8 : 5 }],
      }),
    });

    const dati = await upstream.json();
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: dati?.error?.message || "Errore dall'API." });
    }

    // La risposta mescola testo, chiamate di ricerca e risultati: si filtra per tipo.
    const testo = (dati.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

    const fonti = [
      ...new Set(
        (dati.content || [])
          .filter((b) => b.type === "web_search_tool_result")
          .flatMap((b) => (Array.isArray(b.content) ? b.content : []))
          .map((r) => r.url)
          .filter(Boolean)
      ),
    ].slice(0, 5);

    if (mode === "chat" || mode === "coach") {
      return res.status(200).json({ text: testo || "Non ho trovato niente di utile.", fonti });
    }

    const dato = leggiJson(testo);
    if (!dato) {
      return res.status(502).json({ error: "Risposta non leggibile. Riprova.", text: testo, fonti });
    }
    return res.status(200).json({ ...dato, fonti });
  } catch {
    return res.status(502).json({ error: "Non sono riuscito a contattare l'API. Riprova." });
  }
}
