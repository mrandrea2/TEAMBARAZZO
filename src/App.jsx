import React, { useState, useMemo, useRef, useEffect } from "react";
import { DB, ROLES, AGGR, BUDGET, AGGIORNATO_AL, PROPOSTA, COLPI, SQUADRA } from "./listone.js";
import { dispari, chiave, cassa, pianoDiretta, candidati, alternative, riassunto, analizzaElenco } from "./motore.js";
import Pallone from "./Pallone.jsx";
import Studio from "./Studio.jsx";
import Coach from "./Coach.jsx";
import Spoglio from "./Spoglio.jsx";

const CHIAVE_SALVATAGGIO = "team-barazzo-v2";

/* stato[id]: "busta" (offerta pronta) · "preso" (mio) · "perso" (andato ad altri) */

function caricaProposta() {
  const stato = {};
  const offerte = {};
  DB.forEach((p) => {
    const k = chiave(p);
    if (PROPOSTA[k] != null) {
      stato[p.id] = "busta";
      offerte[p.id] = PROPOSTA[k];
    }
  });
  return { stato, offerte, prezzi: {} };
}

export default function App() {
  const salvato = (() => {
    try {
      return JSON.parse(localStorage.getItem(CHIAVE_SALVATAGGIO));
    } catch {
      return null;
    }
  })();
  const iniziale = salvato || caricaProposta();

  const [stato, setStato] = useState(iniziale.stato || {});
  const [offerte, setOfferte] = useState(iniziale.offerte || {});
  const [prezzi, setPrezzi] = useState(iniziale.prezzi || {});
  const [aggr, setAggr] = useState(iniziale.aggr || "equilibrato");
  const [fase, setFase] = useState("buste");
  const [ruolo, setRuolo] = useState("A");
  const [cerca, setCerca] = useState("");
  const [soloAllerte, setSoloAllerte] = useState(false);
  const [lampo, setLampo] = useState(null);
  const [copiato, setCopiato] = useState("");
  const [usciti, setUsciti] = useState("");
  const [colpiVivi, setColpiVivi] = useState(COLPI);
  const [mirini, setMirini] = useState([]);
  const [coachAperto, setCoachAperto] = useState(false);
  const [domandaAlCoach, setDomandaAlCoach] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHIAVE_SALVATAGGIO, JSON.stringify({ stato, offerte, prezzi, aggr }));
    } catch {
      /* modalità privata o spazio esaurito */
    }
  }, [stato, offerte, prezzi, aggr]);

  const consigliata = (p) => dispari(p.q * AGGR[aggr].m);
  const offertaDi = (p) => offerte[p.id] ?? consigliata(p);

  const inBusta = DB.filter((p) => stato[p.id] === "busta");
  const presi = DB.filter((p) => stato[p.id] === "preso");
  const persi = DB.filter((p) => stato[p.id] === "perso");
  const c = useMemo(() => cassa(stato, prezzi), [stato, prezzi]);
  const piano = useMemo(() => pianoDiretta(stato, prezzi), [stato, prezzi]);
  const impegnatoInBuste = inBusta.reduce((s, p) => s + offertaDi(p), 0);
  const daControllare = [...inBusta].filter((p) => p.al);

  /* ---------- azioni ---------- */

  function metti(p) {
    setStato((s) => {
      const n = { ...s };
      if (n[p.id] === "busta") delete n[p.id];
      else n[p.id] = "busta";
      return n;
    });
    if (offerte[p.id] == null) setOfferte((o) => ({ ...o, [p.id]: consigliata(p) }));
  }

  /** Aggiudicato: registra il prezzo davvero pagato. */
  function aggiudica(p, prezzo) {
    const val = Number(prezzo);
    if (!Number.isFinite(val) || val < 1) return;
    setStato((s) => ({ ...s, [p.id]: "preso" }));
    setPrezzi((q) => ({ ...q, [p.id]: val }));
    setLampo(null);
  }

  /** Andato a un altro: propone subito chi lo sostituisce. */
  function scarta(p, proponiAlternative = true) {
    setStato((s) => ({ ...s, [p.id]: "perso" }));
    if (proponiAlternative) {
      setLampo({ perso: p, alt: alternative(p, { ...stato, [p.id]: "perso" }, c.tettoAssoluto) });
    }
  }

  function annulla(p) {
    setStato((s) => {
      const n = { ...s };
      delete n[p.id];
      return n;
    });
    setPrezzi((q) => {
      const n = { ...q };
      delete n[p.id];
      return n;
    });
  }

  function ripristina() {
    if (!confirm("Ricarico la busta consigliata? Gli esiti già registrati vanno persi.")) return;
    const p = caricaProposta();
    setStato(p.stato);
    setOfferte(p.offerte);
    setPrezzi({});
    setLampo(null);
  }

  function svuota() {
    if (!confirm("Cancello tutto e parto da zero?")) return;
    setStato({});
    setOfferte({});
    setPrezzi({});
    setLampo(null);
  }

  /** Segna come andati ad altri tutti i nomi riconosciuti senza ambiguita. */
  function segnaUsciti() {
    const righe = analizzaElenco(usciti, stato);
    const sicuri = righe.filter((r) => r.trovati.length === 1 && !r.gia).map((r) => r.trovati[0]);
    if (!sicuri.length) return;
    setStato((s) => {
      const n = { ...s };
      sicuri.forEach((p) => { n[p.id] = "perso"; });
      return n;
    });
    // Nel testo restano solo le righe non risolte, da sistemare a mano
    const restano = righe.filter((r) => r.trovati.length !== 1 || r.gia).map((r) => r.riga);
    setUsciti(restano.join(", "));
  }

  /** Sostituisce la busta con quella appena generata. */
  function applicaBusta(voci, colpi) {
    const nuovoStato = { ...stato };
    // via i vecchi nomi ancora in attesa, restano presi e usciti
    DB.forEach((p) => { if (nuovoStato[p.id] === "busta") delete nuovoStato[p.id]; });
    const nuoveOfferte = { ...offerte };
    voci.forEach(({ p, cifra }) => {
      nuovoStato[p.id] = "busta";
      nuoveOfferte[p.id] = cifra;
    });
    setStato(nuovoStato);
    setOfferte(nuoveOfferte);
    setColpiVivi(colpi.length ? colpi : COLPI);
  }

  /** Mette in evidenza i nomi proposti per la diretta. */
  function applicaProposte(voci) {
    setMirini(voci.map(({ p, cifra }) => ({ id: p.id, tetto: cifra })));
  }

  /** Traduce il tabellone dello spoglio nella mia situazione personale. */
  function applicaEsiti(esito, mia) {
    const nuovoStato = { ...stato };
    const nuoviPrezzi = { ...prezzi };
    // Tutto ciò che è stato assegnato a qualcuno esce dal listone
    esito.assegnazioni.forEach(({ p, squadra, prezzo }) => {
      if (squadra === mia.nome) {
        nuovoStato[p.id] = "preso";
        nuoviPrezzi[p.id] = prezzo;
      } else {
        nuovoStato[p.id] = "perso";
      }
    });
    // I miei nomi rimasti in busta e non aggiudicati sono persi
    DB.forEach((p) => {
      if (nuovoStato[p.id] === "busta") nuovoStato[p.id] = "perso";
    });
    setStato(nuovoStato);
    setPrezzi(nuoviPrezzi);
    setFase("diretta");
  }

  function fuori(p) {
    setStato((s) => ({ ...s, [p.id]: "perso" }));
  }

  function copia(testo, etichetta) {
    navigator.clipboard?.writeText(testo);
    setCopiato(etichetta);
    setTimeout(() => setCopiato(""), 2000);
  }

  function copiaOfferte() {
    const t = ROLES.map((R) => {
      const g = inBusta.filter((p) => p.r === R.k);
      if (!g.length) return null;
      return `${R.label.toUpperCase()}\n` + g.map((p) => `${p.n} (${p.t}) — ${offertaDi(p)}`).join("\n");
    })
      .filter(Boolean)
      .join("\n\n");
    copia(`${SQUADRA.toUpperCase()} — OFFERTE\nTotale ${impegnatoInBuste}/${BUDGET}\n\n${t}`, "offerte");
  }

  /* ---------- assistente ---------- */

  /** La lente accanto a un giocatore: gira la domanda al coach. */
  function notizieSu(p) {
    setDomandaAlCoach(
      `Ultime notizie su ${p.n} del ${p.t}: infortuni, mercato, titolarità nelle ultime formazioni, rigori. ` +
        `Poi dimmi se conviene a me, vista la mia situazione, e fino a quanto posso arrivare.`
    );
    setCoachAperto(true);
    setTimeout(() => document.getElementById("coach")?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  }

  /* ---------- listone filtrato ---------- */
  const elenco = useMemo(() => {
    const s = cerca.trim().toLowerCase();
    return DB.filter((p) => p.r === ruolo)
      .filter((p) => !soloAllerte || p.al)
      .filter(
        (p) => !s || p.n.toLowerCase().includes(s) || p.t.toLowerCase().includes(s) || p.tags.join(" ").includes(s)
      )
      .sort((a, b) => b.q - a.q);
  }, [ruolo, cerca, soloAllerte]);

  // Chi il modello non deve più proporre: già mio o già di un altro
  const esclusi = DB.filter((p) => stato[p.id] === "preso" || stato[p.id] === "perso").map(chiave);
  const presiTesto = presi.map((p) => `${p.n} (${p.t}, ${p.r}) pagato ${prezzi[p.id]}`);

  // Fotografia dell'asta, rispedita al coach a ogni domanda
  const contestoCoach = {
    fase,
    spesi: c.spesi,
    residuo: c.residuo,
    slotVuoti: c.slotVuoti,
    tettoAssoluto: c.tettoAssoluto,
    tettiPerSlot: piano.reparti,
    presi: presiTesto,
    busta: inBusta.map((p) => `${p.n} (${p.t}, ${p.r}) offerta ${offertaDi(p)}`),
    usciti: persi.map((p) => p.n),
  };

  const meta = ROLES.find((r) => r.k === ruolo);
  const repartoPiano = piano.reparti.find((r) => r.ruolo === ruolo);
  const tettoRuolo = repartoPiano ? repartoPiano.slot[0] : c.tettoAssoluto;

  return (
    <div className="app">
      <header className="testata">
        <div className="testata-interno">
          <div className="stemma">
            <Pallone dimensione={84} />
            <div className="identita">
              <div className="occhiello">SALA ASTE · SERIE A 2026/27</div>
              <h1>{SQUADRA}</h1>
              <div className="sottotitolo">{BUDGET} crediti · rosa da 25</div>
            </div>
          </div>
          <div className="contatori">
            <Contatore etichetta="spesi" valore={c.spesi} />
            <Contatore etichetta="in cassa" valore={c.residuo} tono={c.residuo < c.slotVuoti ? "rosso" : "oro"} grande />
            <Contatore etichetta="slot vuoti" valore={c.slotVuoti} tono="verde" />
          </div>
        </div>
        <nav className="fasi">
          {[
            ["buste", "1 · Buste"],
            ["spoglio", "2 · Spoglio"],
            ["esito", "3 · Esito"],
            ["diretta", "4 · Diretta"],
          ].map(([k, l]) => (
            <button key={k} onClick={() => setFase(k)} className={"fase" + (fase === k ? " attiva" : "")}>
              {l}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {copiato && <div className="toast">Copiato: {copiato}</div>}

        {daControllare.length > 0 && fase !== "diretta" && (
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
              <span className="etichetta rosso">ANDATO A UN ALTRO</span>
              <strong className="barrato">{lampo.perso.n}</strong>
              <span className="spiega">Chi copre lo stesso profilo, entro i {c.tettoAssoluto} crediti che hai:</span>
              <button className="chiudi" onClick={() => setLampo(null)} aria-label="Chiudi">✕</button>
            </div>
            <div className="griglia-alt">
              {lampo.alt.map((a, i) => (
                <div key={a.id} className={"scheda-alt" + (i === 0 ? " prima" : "")}>
                  <div className="scheda-alt-testa">
                    <strong>{a.n}</strong>
                    <span className="prezzo">{consigliata(a)}</span>
                  </div>
                  <div className="sotto">{a.t} · {a.tags.slice(0, 2).join(" · ")}</div>
                  {a.note && <div className="nota">{a.note}</div>}
                  <div className="azioni-alt">
                    <button className="bordo" onClick={() => { metti(a); setLampo(null); }}>In busta</button>
                    <Aggiudica p={a} suggerito={consigliata(a)} onOk={aggiudica} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ================= FASE 1 — LE BUSTE ================= */}
        {fase === "buste" && (
          <>
            <section className="pannello piano">
              <div className="pannello-testa">
                <h2>Il piano</h2>
                <button className="bordo tenue" onClick={ripristina}>Ricarica la proposta</button>
              </div>
              <div className="griglia-piano">
                <div>
                  <div className="etichetta oro">TRE OFFERTE DECISIVE</div>
                  <p>Hojlund, Gonçalo Ramos e Vlasic vanno sovraofferti apposta: in busta chiusa non esistono rilanci.</p>
                </div>
                <div>
                  <div className="etichetta oro">UNA RINUNCIA VOLUTA</div>
                  <p>Niente nomi da 45. Uno solo si porta via un quinto del budget e lascia mezza rosa da riempire con gli scarti.</p>
                </div>
                <div>
                  <div className="etichetta oro">L'OSSATURA</div>
                  <p>Sedici titolari certi tra i 3 e i 15 crediti. È qui che si vince, non sul colpo da copertina.</p>
                </div>
                <div>
                  <div className="etichetta oro">ZERO INFORTUNATI</div>
                  <p>Chi prende Yildiz, Koné, Zaniolo o Pessina gioca in dieci per due mesi.</p>
                </div>
              </div>
            </section>

            <Studio
              mode="busta"
              esclusi={esclusi}
              presi={presiTesto}
              residuo={c.residuo}
              onApplica={applicaBusta}
            />

            <section className="pannello riga-controlli">
              <span className="etichetta">QUANTO RILANCI</span>
              {Object.entries(AGGR).map(([k, a]) => (
                <button key={k} onClick={() => setAggr(k)} className={"pillola" + (aggr === k ? " attiva" : "")}>
                  {a.label}
                </button>
              ))}
              <span className="spiega">{AGGR[aggr].desc}</span>
            </section>

            <section className="pannello">
              <div className="pannello-testa">
                <h2>La busta del Barazzo</h2>
                <div className="azioni">
                  <span className="mono">{impegnatoInBuste}/{BUDGET}</span>
                  <button className="bordo" onClick={copiaOfferte}>Copia le offerte</button>
                  <button className="bordo tenue" onClick={svuota}>Svuota</button>
                </div>
              </div>
              {inBusta.length === 0 ? (
                <p className="vuoto">Busta vuota. Premi “Ricarica la proposta” per rimettere i 25 nomi consigliati.</p>
              ) : (
                <div className="griglia-reparti">
                  {ROLES.map((R) => {
                    const g = inBusta.filter((p) => p.r === R.k);
                    const sp = g.reduce((s, p) => s + offertaDi(p), 0);
                    return (
                      <div key={R.k}>
                        <div className="reparto-testa">
                          <span className="etichetta oro">{R.label.toUpperCase()} {g.length}/{R.slots}</span>
                          <span className={"mono" + (sp > R.budget ? " rosso" : "")}>{sp}/{R.budget}</span>
                        </div>
                        <div className="barra">
                          <div style={{ width: `${Math.min(100, (sp / R.budget) * 100)}%` }} className={sp > R.budget ? "riempimento sopra" : "riempimento"} />
                        </div>
                        {g.map((p) => (
                          <div key={p.id} className={"riga-busta" + (colpiVivi.includes(chiave(p)) ? " colpo" : "")}>
                            <span className="nome">
                              {colpiVivi.includes(chiave(p)) && <span className="stella">★</span>}
                              {p.al && <span className="bang">!</span>} {p.n} <span className="squadra">{p.t}</span>
                            </span>
                            <input
                              type="number"
                              inputMode="numeric"
                              value={offertaDi(p)}
                              onChange={(e) => setOfferte((o) => ({ ...o, [p.id]: Number(e.target.value) }))}
                            />
                            <button onClick={() => metti(p)} className="ics" title="Togli dalla busta">✕</button>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* ================= FASE 2 — SPOGLIO ================= */}
        {fase === "spoglio" && <Spoglio onApplicaEsiti={applicaEsiti} />}

        {/* ================= FASE 3 — ESITO A MANO ================= */}
        {fase === "esito" && (
          <section className="pannello">
            <div className="pannello-testa">
              <h2>Esito delle buste</h2>
              <span className="mono">{presi.length + persi.length} di {inBusta.length + presi.length + persi.length} registrati</span>
            </div>
            <p className="spiega spazio">
              Due tap per giocatore. Se lo hai preso ti chiede quanto hai pagato, perché in busta chiusa
              paghi la tua offerta ma qualche lega arrotonda. Se lo hai perso, ti propongo subito il sostituto.
            </p>

            {inBusta.length === 0 && presi.length === 0 && persi.length === 0 && (
              <p className="vuoto">Non c'è nessuna busta da registrare. Torna alla fase 1.</p>
            )}

            {ROLES.map((R) => {
              const g = DB.filter((p) => ["busta", "preso", "perso"].includes(stato[p.id]) && p.r === R.k);
              if (!g.length) return null;
              return (
                <div key={R.k} className="blocco-esito">
                  <div className="etichetta oro">{R.label.toUpperCase()}</div>
                  {g.map((p) => (
                    <div key={p.id} className={"riga-esito " + (stato[p.id] || "")}>
                      <span className="nome">
                        {p.n} <span className="squadra">{p.t}</span>
                        {stato[p.id] === "preso" && <span className="pagato">pagato {prezzi[p.id]}</span>}
                      </span>
                      {stato[p.id] === "busta" ? (
                        <span className="scelta">
                          <Aggiudica p={p} suggerito={offertaDi(p)} onOk={aggiudica} etichetta="Preso" />
                          <button className="bordo rosso" onClick={() => scarta(p)}>Perso</button>
                        </span>
                      ) : (
                        <button className="bordo tenue" onClick={() => annulla(p)}>Annulla</button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}

            <div className="azioni spazio">
              <button className="bordo" onClick={() => copia(riassunto(stato, prezzi, offerte), "riassunto")}>
                Copia il riassunto per Claude
              </button>
              <button className="pieno" onClick={() => setFase("diretta")}>Vai alla diretta →</button>
            </div>
          </section>
        )}

        {/* ================= FASE 3 — ASTA IN DIRETTA ================= */}
        {fase === "diretta" && (
          <>
            <section className="pannello cassa">
              <div className="pannello-testa">
                <h2>Cassa</h2>
              </div>
              {c.slotVuoti === 0 ? (
                <p className="completa">Rosa completa: {presi.length} giocatori, {c.spesi} crediti spesi. Buona stagione.</p>
              ) : (
                <>
                  <div className="numeroni">
                    <div>
                      <div className="etichetta">IN CASSA</div>
                      <div className="grosso oro">{c.residuo}</div>
                    </div>
                    <div>
                      <div className="etichetta">SLOT VUOTI</div>
                      <div className="grosso">{c.slotVuoti}</div>
                    </div>
                    <div>
                      <div className="etichetta">MAX SU UN SOLO NOME</div>
                      <div className="grosso">{c.tettoAssoluto}</div>
                    </div>
                  </div>
                  <p className="spiega">
                    Il massimo tiene 1 credito da parte per ogni altro slot: se lo superi arrivi in fondo
                    con la rosa incompleta. In diretta si paga uno più dell'ultimo rilancio, quindi questi
                    non sono prezzi da dire, sono tetti oltre i quali ti fermi.
                  </p>

                  <div className="griglia-quote">
                    {piano.reparti.map((r) => (
                      <div key={r.ruolo} className="quota">
                        <div className="etichetta oro">{r.label.toUpperCase()} · {r.vuoti} da prendere</div>
                        <div className="slotini">
                          {r.slot.map((s, i) => (
                            <span key={i} className="slotino">{s}</span>
                          ))}
                        </div>
                        <div className="sotto">tetto per slot, dal più importante al meno</div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            {c.slotVuoti > 0 && (
              <Studio
                mode="diretta"
                esclusi={esclusi}
                presi={presiTesto}
                residuo={c.residuo}
                onApplica={applicaProposte}
              />
            )}

            {c.slotVuoti > 0 && (
              <section className="pannello">
                <div className="filtri">
                  {ROLES.filter((R) => c.mancanti[R.k] > 0).map((R) => (
                    <button key={R.k} onClick={() => setRuolo(R.k)} className={"pillola" + (ruolo === R.k ? " attiva" : "")}>
                      {R.label} · {c.mancanti[R.k]}
                    </button>
                  ))}
                </div>
                <div className="sommario">
                  <span>Candidati entro {tettoRuolo} crediti</span>
                  <span>già andati: {persi.length}</span>
                </div>
                <div className="listone">
                  {candidati(ruolo, stato, tettoRuolo).map((p, i) => {
                    const mirino = mirini.find((m) => m.id === p.id);
                    return (
                    <div key={p.id} className={"riga-giocatore" + (i === 0 ? " primo" : "") + (mirino ? " mirino" : "")}>
                      <div className="dati">
                        <div className="intestazione">
                          {(mirino || i === 0) && <span className="stella">★</span>}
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
                        <div className="prezzo">{mirino ? mirino.tetto : Math.min(consigliata(p), tettoRuolo)}</div>
                        <div className="listino">non oltre</div>
                      </div>
                      <div className="bottoni">
                        <Aggiudica p={p} suggerito={mirino ? mirino.tetto : Math.min(consigliata(p), tettoRuolo)} onOk={aggiudica} etichetta="Preso" />
                        <button className="bordo rosso" onClick={() => scarta(p, false)}>Va a un altro</button>
                        <button className="bordo tenue" onClick={() => notizieSu(p)} title="Ultime notizie">⌕</button>
                      </div>
                    </div>
                  );})}
                  {candidati(ruolo, stato, tettoRuolo).length === 0 && (
                    <p className="vuoto">Nessun candidato entro {tettoRuolo} crediti. Alza il tetto liberando slot altrove.</p>
                  )}
                </div>
              </section>
            )}

            <section className="pannello">
              <div className="pannello-testa">
                <h2>Rosa</h2>
                <button className="bordo tenue" onClick={() => copia(riassunto(stato, prezzi, offerte), "riassunto")}>
                  Copia per Claude
                </button>
              </div>
              {presi.length === 0 ? (
                <p className="vuoto">Ancora nessun giocatore aggiudicato.</p>
              ) : (
                <div className="griglia-reparti">
                  {ROLES.map((R) => {
                    const g = presi.filter((p) => p.r === R.k);
                    const sp = g.reduce((s, p) => s + (prezzi[p.id] ?? 0), 0);
                    return (
                      <div key={R.k}>
                        <div className="reparto-testa">
                          <span className="etichetta oro">{R.label.toUpperCase()} {g.length}/{R.slots}</span>
                          <span className="mono">{sp}</span>
                        </div>
                        {g.map((p) => (
                          <div key={p.id} className="riga-busta">
                            <span className="nome">{p.n} <span className="squadra">{p.t}</span></span>
                            <span className="mono">{prezzi[p.id]}</span>
                            <button className="ics" onClick={() => annulla(p)} title="Annulla">✕</button>
                          </div>
                        ))}
                        {g.length === 0 && <div className="sotto">—</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}


        {/* ============ CHI È USCITO DAL LISTONE ============ */}
        <section className="pannello usciti">
          <div className="pannello-testa">
            <h2>Chi è uscito</h2>
            <span className="mono">{persi.length} già presi da altri</span>
          </div>
          <p className="spiega">
            Scrivi i nomi che le altre squadre si sono aggiudicate, uno alla volta o tutti insieme
            separati da virgola. Bastano i cognomi, senza accenti.
          </p>
          <textarea
            className="area-usciti"
            rows={2}
            value={usciti}
            onChange={(e) => setUsciti(e.target.value)}
            placeholder="Lautaro, Dimarco, McTominay, Kean…"
          />
          <Anteprima testo={usciti} stato={stato} onFuori={fuori} onSegna={segnaUsciti} />
          {persi.length > 0 && (
            <details className="elenco-persi">
              <summary>Vedi i {persi.length} usciti</summary>
              <div className="chips">
                {persi.map((p) => (
                  <button key={p.id} className="chip" onClick={() => annulla(p)} title="Rimettilo nel listone">
                    {p.n} <span>✕</span>
                  </button>
                ))}
              </div>
            </details>
          )}
        </section>

        {/* ================= COACH — presente in ogni fase ================= */}
        <Coach
          contesto={contestoCoach}
          aperto={coachAperto}
          onChiudi={() => setCoachAperto(false)}
          domandaEsterna={domandaAlCoach}
          onConsumata={() => setDomandaAlCoach(null)}
        />

        {/* ================= LISTONE (fase 1) ================= */}
        {fase === "buste" && (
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
              <input className="ricerca" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca nome, squadra o tag" />
            </div>
            <div className="sommario">
              <span>{inBusta.filter((p) => p.r === ruolo).length}/{meta.slots} slot in busta</span>
              <span>{elenco.length} giocatori</span>
            </div>
            <div className="listone">
              {elenco.map((p) => {
                const s = stato[p.id];
                return (
                  <div key={p.id} className={"riga-giocatore" + (s === "busta" ? " scelto" : "") + (s === "perso" ? " fuori" : "")}>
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
                      <button onClick={() => metti(p)} className={s === "busta" ? "pieno" : "bordo"}>
                        {s === "busta" ? "In busta" : "Aggiungi"}
                      </button>
                      {s === "perso" ? (
                        <button onClick={() => annulla(p)} className="bordo tenue" title="Rimettilo nel listone">Ripesca</button>
                      ) : (
                        <button onClick={() => fuori(p)} className="bordo rosso" title="Preso da un'altra squadra">Uscito</button>
                      )}
                      <button onClick={() => notizieSu(p)} className="bordo tenue" title="Ultime notizie">⌕</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <button
          className="bolla-coach"
          onClick={() => {
            setCoachAperto(true);
            document.getElementById("coach")?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
          aria-label="Apri il coach"
        >
          Coach
        </button>

        <p className="pie">
          {SQUADRA} · quotazioni su scala {BUDGET}, aggiornate al {AGGIORNATO_AL}. Tutto resta salvato su questo dispositivo.
        </p>
      </main>
    </div>
  );
}


/** Mostra in tempo reale chi verrà riconosciuto, e fa scegliere sugli ambigui. */
function Anteprima({ testo, stato, onFuori, onSegna }) {
  const righe = React.useMemo(() => analizzaElenco(testo, stato), [testo, stato]);
  if (!righe.length) return null;

  const sicuri = righe.filter((r) => r.trovati.length === 1 && !r.gia);
  const ambigui = righe.filter((r) => r.trovati.length > 1);
  const ignoti = righe.filter((r) => r.trovati.length === 0);
  const gia = righe.filter((r) => r.gia);

  return (
    <div className="anteprima">
      {sicuri.length > 0 && (
        <div className="blocco-ant">
          <div className="chips">
            {sicuri.map((r) => (
              <span key={r.riga} className="chip ok">
                {r.trovati[0].n} <em>{r.trovati[0].t}</em>
              </span>
            ))}
          </div>
          <button className="pieno" onClick={onSegna}>
            Segna {sicuri.length === 1 ? "questo" : `questi ${sicuri.length}`} come usciti
          </button>
        </div>
      )}

      {ambigui.map((r) => (
        <div key={r.riga} className="blocco-ant">
          <span className="etichetta arancio">“{r.riga}” — quale dei due?</span>
          <div className="chips">
            {r.trovati.map((p) => (
              <button key={p.id} className="chip scegli" onClick={() => onFuori(p)}>
                {p.n} <em>{p.t} · {p.r}</em>
              </button>
            ))}
          </div>
        </div>
      ))}

      {gia.length > 0 && (
        <div className="sotto">Già sistemati: {gia.map((r) => r.riga).join(", ")}</div>
      )}
      {ignoti.length > 0 && (
        <div className="sotto rosso">Non trovati nel listone: {ignoti.map((r) => r.riga).join(", ")}</div>
      )}
    </div>
  );
}

/** Bottone che chiede il prezzo pagato prima di registrare l'acquisto. */
function Aggiudica({ p, suggerito, onOk, etichetta = "Preso a…" }) {
  const [aperto, setAperto] = useState(false);
  const [val, setVal] = useState(suggerito);
  if (!aperto)
    return (
      <button className="pieno" onClick={() => { setVal(suggerito); setAperto(true); }}>
        {etichetta}
      </button>
    );
  return (
    <span className="conferma">
      <input
        type="number"
        inputMode="numeric"
        autoFocus
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onOk(p, val)}
      />
      <button className="pieno" onClick={() => onOk(p, val)}>OK</button>
      <button className="bordo tenue" onClick={() => setAperto(false)}>✕</button>
    </span>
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
