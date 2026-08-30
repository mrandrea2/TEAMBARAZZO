import React, { useState } from "react";
import { DB, BUDGET } from "./listone.js";
import { trovaGiocatore } from "./motore.js";

/**
 * Studio: qui la busta e i suggerimenti si riscrivono dentro la web app,
 * senza passare da nessun'altra parte.
 *
 * mode "busta"   → ricompone tutti i 25 nomi con le offerte
 * mode "diretta" → propone i tetti per chiudere la rosa all'asta a chiamata
 */
export default function Studio({ mode, esclusi, presi, residuo, onApplica }) {
  const [istruzioni, setIstruzioni] = useState("");
  const [carico, setCarico] = useState(false);
  const [esito, setEsito] = useState(null);
  const [errore, setErrore] = useState("");

  const scorciatoie =
    mode === "busta"
      ? [
          "Voglio un attaccante da almeno 40 crediti",
          "Difesa tutta da modificatore",
          "Nessun giocatore delle neopromosse",
          "Massima prudenza, niente scommesse",
        ]
      : [
          "Priorità all'attacco",
          "Mi serve il portiere titolare",
          "Solo giocatori di squadre da Europa",
          "Tieni da parte più crediti possibile",
        ];

  async function genera() {
    setCarico(true);
    setErrore("");
    setEsito(null);
    try {
      const r = await fetch("/api/claude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, esclusi, presi, residuo, istruzioni }),
      });
      const d = await r.json();
      if (!r.ok || d.error) {
        setErrore(d.error || "Richiesta non riuscita.");
        return;
      }
      // I nomi tornano come testo: qui diventano giocatori veri del listone
      const grezze = mode === "busta" ? d.busta : d.proposte;
      const voci = (grezze || [])
        .map((v) => {
          const p = trovaGiocatore(v.nome, v.ruolo);
          if (!p) return null;
          return { p, cifra: Number(v.offerta ?? v.tetto) || p.q, perche: v.perche || "" };
        })
        .filter(Boolean);

      const scartate = (grezze || []).length - voci.length;
      setEsito({ ...d, voci, scartate });
    } catch {
      setErrore("Non c'è connessione con il server. Riprova.");
    } finally {
      setCarico(false);
    }
  }

  const totale = esito ? esito.voci.reduce((s, v) => s + v.cifra, 0) : 0;
  const tetto = mode === "busta" ? BUDGET : residuo;
  const sfora = totale > tetto;

  return (
    <section className="pannello studio">
      <div className="pannello-testa">
        <h2>{mode === "busta" ? "Riscrivi la busta" : "Come chiudo la rosa"}</h2>
        <span className="mono">{DB.length - esclusi.length} giocatori liberi</span>
      </div>

      <p className="spiega">
        {mode === "busta"
          ? "Dai un'indicazione e la busta viene ricomposta da zero sui giocatori ancora disponibili, con le notizie di oggi."
          : `Con ${residuo} crediti e i giocatori rimasti, ti vengono proposti i tetti a cui fermarti.`}
      </p>

      <div className="chips scorciatoie">
        {scorciatoie.map((s) => (
          <button
            key={s}
            className="chip"
            onClick={() => setIstruzioni((v) => (v ? `${v}. ${s}` : s))}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="riga-domanda">
        <input
          value={istruzioni}
          onChange={(e) => setIstruzioni(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !carico && genera()}
          placeholder="Che squadra vuoi? Scrivilo qui, oppure lascia vuoto."
        />
        <button className="pieno" onClick={genera} disabled={carico}>
          {carico ? "…" : "Genera"}
        </button>
      </div>

      {carico && <p className="attesa">Controllo le notizie e ricompongo tutto…</p>}
      {errore && <p className="sotto rosso">{errore}</p>}

      {esito && (
        <div className="comparsa risultato">
          <p className="risposta">{esito.strategia}</p>
          {esito.evitare && (
            <p className="sotto arancio">Da evitare: {esito.evitare}</p>
          )}

          <div className="tabella">
            {esito.voci.map(({ p, cifra, perche }) => (
              <div key={p.id} className="riga-proposta">
                <span className="ruolino">{p.r}</span>
                <span className="nome">
                  {p.n} <span className="squadra">{p.t}</span>
                  {perche && <span className="perche">{perche}</span>}
                </span>
                <span className="cifra">{cifra}</span>
              </div>
            ))}
          </div>

          <div className="conti">
            <span className={sfora ? "rosso" : "oro"}>
              {totale} di {tetto} crediti
            </span>
            {esito.scartate > 0 && (
              <span className="sotto">{esito.scartate} nomi non riconosciuti, scartati</span>
            )}
          </div>

          <div className="azioni">
            <button className="pieno" onClick={() => onApplica(esito.voci, esito.colpi || [])}>
              {mode === "busta" ? "Usa questa busta" : "Metti in lista"}
            </button>
            <button className="bordo tenue" onClick={() => setEsito(null)}>Scarta</button>
          </div>

          {esito.fonti?.length > 0 && (
            <div className="fonti">
              {esito.fonti.map((f) => (
                <a key={f} href={f} target="_blank" rel="noreferrer">
                  {new URL(f).hostname.replace("www.", "")}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
