import React, { useState, useMemo, useRef, useEffect } from "react";
import { DB, ROLES, AGGR, BUDGET, AGGIORNATO_AL } from "./listone.js";

const CHIAVE_SALVATAGGIO = "busta-chiusa-v1";

/* Le buste si vincono con numeri dispari: evita i pareggi */
const dispari = (x) => {
  const r = Math.max(1, Math.round(x));
  return r % 2 === 0 ? r + 1 : r;
};

/* Motore Piano B: chi prendo se lo perdo */
function alternative(perso, stato, creditiLiberi, limite = 3) {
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

export default function App() {
  const salvato = (() => {
    try {
      return JSON.parse(localStorage.getItem(CHIAVE_SALVATAGGIO)) || {};
    } catch {
      return {};
    }
  })();

  const [stato, setStato] = useState(salvato.stato || {});
  const [offerte, setOfferte] = useState(salvato.offerte || {});
  const [aggr, setAggr] = useState(salvato.aggr || "equilibrato");
  const [ruolo, setRuolo] = useState("A");
  const [cerca, setCerca] = useState("");
  const [soloAllerte, setSoloAllerte] = useState(false);
  const [lampo, setLampo] = useState(null);
  const [ia, setIa] = useState({ caricamento: false, testo: "", titolo: "", fonti: [] });
  const [domanda, setDomanda] = useState("");
  const rifIa = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHIAVE_SALVATAGGIO, JSON.stringify({ stato, offerte, aggr }));
    } catch {
      /* spazio esaurito o modalità privata: si continua senza salvare */
    }
  }, [stato, offerte, aggr]);

  const consigliata = (p) => dispari(p.q * AGGR[aggr].m);

  const inBusta = DB.filter((p) => stato[p.id] === "target" || stato[p.id] === "won");
  const persi = DB.filter((p) => stato[p.id] === "lost");
  const impegnati = inBusta.reduce((s, p) => s + (offerte[p.id] ?? consigliata(p)), 0);
  const vinti = DB.filter((p) => stato[p.id] === "won").reduce((s, p) => s + (offerte[p.id] ?? consigliata(p)), 0);
  const liberi = BUDGET - impegnati;
  const daControllare = inBusta.filter((p) => p.al);

  function segna(p, s) {
    setStato((prec) => {
      const succ = { ...prec };
      if (succ[p.id] === s) delete succ[p.id];
      else succ[p.id] = s;
      return succ;
    });
    if (s === "target" && offerte[p.id] == null) {
      setOfferte((o) => ({ ...o, [p.id]: consigliata(p) }));
    }
    if (s === "lost") {
      setLampo({ perso: p, alt: alternative(p, { ...stato, [p.id]: "lost" }, Math.max(liberi, p.q)) });
    }
  }

  function promuovi(alt) {
    setStato((prec) => ({ ...prec, [alt.id]: "target" }));
    setOfferte((o) => ({ ...o, [alt.id]: consigliata(alt) }));
    setLampo(null);
  }

  function svuota() {
    if (!confirm("Cancello tutta la busta e ricomincio?")) return;
    setStato({});
    setOfferte({});
    setLampo(null);
  }

  const elenco = useMemo(() => {
    const s = cerca.trim().toLowerCase();
    return DB.filter((p) => p.r === ruolo)
      .filter((p) => !soloAllerte || p.al)
      .filter(
        (p) =>
          !s ||
          p.n.toLowerCase().includes(s) ||
          p.t.toLowerCase().includes(s) ||
          p.tags.join(" ").includes(s)
      )
      .sort((a, b) => b.q - a.q);
  }, [ruolo, cerca, soloAllerte]);

  async function chiedi(prompt, titolo) {
    setIa({ caricamento: true, testo: "", titolo, fonti: [] });
    setTimeout(() => rifIa.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    try {
      const risposta = await fetch("/api/claude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const dati = await risposta.json();
      if (!risposta.ok) {
        setIa({ caricamento: false, testo: dati.error || "Richiesta non riuscita.", titolo, fonti: [] });
        return;
      }
      setIa({ caricamento: false, testo: dati.text, titolo, fonti: dati.fonti || [] });
    } catch {
      setIa({ caricamento: false, testo: "Non c'è connessione con il server. Riprova.", titolo, fonti: [] });
    }
  }

  function notizieSu(p) {
    chiedi(
      `Notizie degli ultimi 5 giorni su ${p.n} del ${p.t}, Serie A 2026/27. ` +
        `Solo: infortuni, trasferimenti in corso, titolarità nelle ultime formazioni, chi batte i rigori. ` +
        `Massimo 6 righe, chiudi con una riga di verdetto: COMPRA, ATTENDI o EVITA, e il perché.`,
      `Ultime su ${p.n}`
    );
  }

  function revisione() {
    const rosa =
      inBusta.map((p) => `${p.n} (${p.t}, ${p.r}) offerta ${offerte[p.id] ?? consigliata(p)}`).join("; ") ||
      "nessuno";
    chiedi(
      `Asta a buste chiuse, 250 crediti, rosa di 3 portieri, 8 difensori, 8 centrocampisti, 6 attaccanti.\n` +
        `La mia busta: ${rosa}.\nGiocatori già persi: ${persi.map((p) => p.n).join(", ") || "nessuno"}.\n` +
        `Crediti liberi: ${liberi}.\n\n` +
        `Controlla le ultime notizie e dimmi: 1) quali miei nomi hanno un problema aperto; ` +
        `2) quali reparti sono scoperti rispetto al budget; 3) tre nomi su cui spostare crediti, con l'offerta consigliata. ` +
        `Massimo 12 righe.`,
      "Revisione della busta"
    );
  }

  function domandaLibera() {
    if (!domanda.trim()) return;
    chiedi(domanda, domanda);
    setDomanda("");
  }

  function copiaOfferte() {
    const testo = ROLES.map((R) => {
      const g = inBusta.filter((p) => p.r === R.k);
      if (!g.length) return null;
      return (
        `${R.label.toUpperCase()}\n` +
        g.map((p) => `${p.n} (${p.t}) — ${offerte[p.id] ?? consigliata(p)}`).join("\n")
      );
    })
      .filter(Boolean)
      .join("\n\n");
    navigator.clipboard?.writeText(`OFFERTE — totale ${impegnati}/${BUDGET}\n\n${testo}`);
  }

  const meta = ROLES.find((r) => r.k === ruolo);
  const inRuolo = inBusta.filter((p) => p.r === ruolo);
  const spesaRuolo = inRuolo.reduce((s, p) => s + (offerte[p.id] ?? consigliata(p)), 0);

  return (
    <div className="app">
      <header className="testata">
        <div className="testata-interno">
          <div>
            <div className="occhiello">SALA ASTE · SERIE A 2026/27 · DATI AL {AGGIORNATO_AL.toUpperCase()}</div>
            <h1>Busta chiusa</h1>
          </div>
          <div className="contatori">
            <Contatore etichetta="impegnati" valore={impegnati} />
            <Contatore etichetta="liberi" valore={liberi} tono={liberi < 0 ? "rosso" : "oro"} grande />
            <Contatore etichetta="vinti" valore={vinti} tono="verde" />
          </div>
        </div>
      </header>

      <main>
        <section className="pannello riga-controlli">
          <span className="etichetta">QUANTO RILANCI</span>
          {Object.entries(AGGR).map(([k, a]) => (
            <button key={k} onClick={() => setAggr(k)} className={"pillola" + (aggr === k ? " attiva" : "")}>
              {a.label}
            </button>
          ))}
          <span className="spiega">{AGGR[aggr].desc}</span>
        </section>

        {daControllare.length > 0 && (
          <section className="pannello allerta">
            <div className="etichetta arancio">DA CONTROLLARE PRIMA DI CONSEGNARE</div>
            {daControllare.map((p) => (
              <div key={p.id} className="riga-allerta">
                <strong>{p.n}</strong> <span>— {p.al}</span>
              </div>
            ))}
          </section>
        )}

        {lampo && (
          <section className="pannello perso comparsa">
            <div className="riga-perso">
              <span className="etichetta rosso">PERSO</span>
              <strong className="barrato">{lampo.perso.n}</strong>
              <span className="spiega">
                {lampo.perso.q} crediti tornano liberi. Chi copre lo stesso profilo:
              </span>
              <button className="chiudi" onClick={() => setLampo(null)} aria-label="Chiudi">✕</button>
            </div>
            <div className="griglia-alt">
              {lampo.alt.map((a, i) => (
                <button key={a.id} onClick={() => promuovi(a)} className={"scheda-alt" + (i === 0 ? " prima" : "")}>
                  <div className="scheda-alt-testa">
                    <strong>{a.n}</strong>
                    <span className="prezzo">{consigliata(a)}</span>
                  </div>
                  <div className="sotto">{a.t} · {a.tags.slice(0, 2).join(" · ")}</div>
                  {a.note && <div className="nota">{a.note}</div>}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="pannello">
          <div className="pannello-testa">
            <h2>La mia busta</h2>
            <div className="azioni">
              <button className="bordo" onClick={copiaOfferte}>Copia le offerte</button>
              <button className="bordo tenue" onClick={svuota}>Ricomincia</button>
            </div>
          </div>

          {inBusta.length === 0 ? (
            <p className="vuoto">Nessun nome in busta. Scegli i giocatori dal listone e l'offerta si calcola da sola.</p>
          ) : (
            <div className="griglia-reparti">
              {ROLES.map((R) => {
                const g = inBusta.filter((p) => p.r === R.k);
                const sp = g.reduce((s, p) => s + (offerte[p.id] ?? consigliata(p)), 0);
                return (
                  <div key={R.k}>
                    <div className="reparto-testa">
                      <span className="etichetta oro">{R.label.toUpperCase()} {g.length}/{R.slots}</span>
                      <span className={"mono" + (sp > R.budget ? " rosso" : "")}>{sp}/{R.budget}</span>
                    </div>
                    <div className="barra"><div style={{ width: `${Math.min(100, (sp / R.budget) * 100)}%` }} className={sp > R.budget ? "riempimento sopra" : "riempimento"} /></div>
                    {g.map((p) => (
                      <div key={p.id} className="riga-busta">
                        <button
                          onClick={() => segna(p, "won")}
                          title="Segna come vinto"
                          className={"spunta" + (stato[p.id] === "won" ? " presa" : "")}
                        />
                        <span className="nome">
                          {p.al && <span className="bang">!</span>} {p.n} <span className="squadra">{p.t}</span>
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={offerte[p.id] ?? consigliata(p)}
                          onChange={(e) => setOfferte((o) => ({ ...o, [p.id]: Number(e.target.value) }))}
                        />
                        <button onClick={() => segna(p, "lost")} title="L'ha preso un altro" className="ics">✕</button>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="pannello scuro" ref={rifIa}>
          <div className="pannello-testa">
            <h2>Controllo notizie</h2>
            <button className="pieno" onClick={revisione}>Rivedi tutta la busta</button>
          </div>
          <div className="riga-domanda">
            <input
              value={domanda}
              onChange={(e) => setDomanda(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && domandaLibera()}
              placeholder="Es. Kean è già ufficiale al Como? Chi gioca punta nella Fiorentina?"
            />
            <button className="bordo" onClick={domandaLibera}>Chiedi</button>
          </div>
          {ia.caricamento && <p className="attesa">Sto cercando le ultime notizie…</p>}
          {!ia.caricamento && ia.testo && (
            <div className="comparsa">
              <div className="etichetta oro">{ia.titolo.toUpperCase()}</div>
              <p className="risposta">{ia.testo}</p>
              {ia.fonti.length > 0 && (
                <div className="fonti">
                  {ia.fonti.map((f) => (
                    <a key={f} href={f} target="_blank" rel="noreferrer">{new URL(f).hostname.replace("www.", "")}</a>
                  ))}
                </div>
              )}
            </div>
          )}
          {!ia.caricamento && !ia.testo && (
            <p className="spiega">Prima di ogni offerta sopra i 15 crediti, controlla qui.</p>
          )}
        </section>

        <section className="pannello">
          <div className="filtri">
            {ROLES.map((R) => (
              <button key={R.k} onClick={() => setRuolo(R.k)} className={"pillola" + (ruolo === R.k ? " attiva" : "")}>
                {R.label}
              </button>
            ))}
            <button onClick={() => setSoloAllerte((v) => !v)} className={"pillola arancio" + (soloAllerte ? " attiva" : "")}>
              Solo situazioni aperte
            </button>
            <input
              className="ricerca"
              value={cerca}
              onChange={(e) => setCerca(e.target.value)}
              placeholder="Cerca nome, squadra o tag"
            />
          </div>

          <div className="sommario">
            <span>{inRuolo.length}/{meta.slots} slot · {spesaRuolo} di {meta.budget} crediti</span>
            <span>{elenco.length} giocatori</span>
          </div>

          <div className="listone">
            {elenco.map((p) => {
              const s = stato[p.id];
              const preso = s === "target" || s === "won";
              return (
                <div key={p.id} className={"riga-giocatore" + (preso ? " scelto" : "") + (s === "lost" ? " fuori" : "")}>
                  <div className="dati">
                    <div className="intestazione">
                      <strong>{p.n}</strong>
                      <span className="squadra">{p.t}</span>
                      {p.tags.slice(0, 2).map((t) => (
                        <span key={t} className="tag">{t.toUpperCase()}</span>
                      ))}
                    </div>
                    {p.note && <div className="nota">{p.note}</div>}
                    {p.al && <div className="nota arancio">! {p.al}</div>}
                  </div>
                  <div className="prezzi">
                    <div className="prezzo">{consigliata(p)}</div>
                    <div className="listino">list. {p.q}</div>
                  </div>
                  <div className="bottoni">
                    <button onClick={() => segna(p, "target")} className={preso ? "pieno" : "bordo"}>
                      {s === "won" ? "Vinto" : s === "target" ? "In busta" : "Aggiungi"}
                    </button>
                    <button onClick={() => segna(p, "lost")} className="bordo rosso">Perso</button>
                    <button onClick={() => notizieSu(p)} className="bordo tenue" title="Cerca le ultime notizie">⌕</button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <p className="pie">
          Quotazioni su scala {BUDGET}, aggiornate al {AGGIORNATO_AL}. La busta resta salvata su questo dispositivo.
        </p>
      </main>
    </div>
  );
}

function Contatore({ etichetta, valore, tono, grande }) {
  return (
    <div className={"contatore" + (grande ? " grande" : "") + (tono ? " " + tono : "")}>
      <div className="etichetta">{etichetta.toUpperCase()}</div>
      <div className="valore">{valore}</div>
    </div>
  );
}
