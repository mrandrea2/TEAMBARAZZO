import React, { useState } from "react";
import * as XLSX from "xlsx";
import { ROLES, BUDGET, SQUADRA } from "./listone.js";
import { spoglia, tabellone } from "./spoglio.js";

/**
 * Spoglio: si caricano tutti i file Excel consegnati e l'app dice
 * a chi spetta ogni giocatore, applicando le regole in un colpo solo.
 */

const normalizza = (s) => String(s || "").toLowerCase().trim();

/** Legge un file compilato col modello, ma tollera anche fogli fatti a modo proprio. */
function leggiBusta(file, buffer) {
  const wb = XLSX.read(buffer, { type: "array", cellDates: true });
  const foglio = wb.Sheets["Busta"] || wb.Sheets[wb.SheetNames[0]];
  const righe = XLSX.utils.sheet_to_json(foglio, { header: 1, blankrows: false, defval: "" });

  let squadra = "";
  let consegna = "";
  let intestazione = -1;
  let colNome = 0;
  let colOfferta = 2;
  let colRuolo = 1;

  righe.forEach((r, i) => {
    r.forEach((cella, j) => {
      const v = normalizza(cella);
      if (!squadra && (v === "nome squadra" || v === "squadra")) squadra = String(r[j + 1] || "").trim();
      if (!consegna && v.startsWith("consegnata")) consegna = r[j + 1] || "";
      if (intestazione === -1 && v === "giocatore") {
        intestazione = i;
        colNome = j;
        r.forEach((c2, j2) => {
          const v2 = normalizza(c2);
          if (v2 === "offerta") colOfferta = j2;
          if (v2 === "ruolo") colRuolo = j2;
        });
      }
    });
  });

  if (!squadra) squadra = file.name.replace(/\.(xlsx|xlsm|xls|csv)$/i, "").trim();

  const offerte = [];
  righe.slice(intestazione === -1 ? 1 : intestazione + 1).forEach((r) => {
    const nome = String(r[colNome] || "").trim();
    const offerta = Number(r[colOfferta]);
    if (!nome || !Number.isFinite(offerta) || offerta < 1) return;
    const ruolo = String(r[colRuolo] || "").trim().toUpperCase();
    offerte.push({ giocatore: nome, ruolo: "PDCA".includes(ruolo) ? ruolo : undefined, offerta: Math.round(offerta) });
  });

  return { squadra, consegna, offerte, file: file.name };
}

export default function Spoglio({ onApplicaEsiti }) {
  const [buste, setBuste] = useState([]);
  const [esito, setEsito] = useState(null);
  const [errori, setErrori] = useState([]);
  const [copiato, setCopiato] = useState(false);

  async function carica(files) {
    const nuovi = [];
    const problemi = [];
    for (const f of Array.from(files)) {
      try {
        const buffer = await f.arrayBuffer();
        const b = leggiBusta(f, buffer);
        if (!b.offerte.length) problemi.push(`${f.name}: nessuna offerta leggibile`);
        else nuovi.push(b);
      } catch {
        problemi.push(`${f.name}: file non leggibile`);
      }
    }
    setErrori(problemi);
    setBuste((prec) => {
      // Se una squadra rimanda il file, vale l'ultimo caricato
      const mappa = new Map(prec.map((b) => [normalizza(b.squadra), b]));
      nuovi.forEach((b) => mappa.set(normalizza(b.squadra), b));
      return [...mappa.values()];
    });
    setEsito(null);
  }

  function esegui() {
    setEsito(spoglia(buste));
  }

  /** Sposta una busta nell'ordine di arrivo: a parità di offerta vince chi è più in alto. */
  function muovi(indice, verso) {
    setBuste((prec) => {
      const n = [...prec];
      const dove = indice + verso;
      if (dove < 0 || dove >= n.length) return prec;
      [n[indice], n[dove]] = [n[dove], n[indice]];
      return n;
    });
    setEsito(null);
  }

  function copia() {
    navigator.clipboard?.writeText(tabellone(esito));
    setCopiato(true);
    setTimeout(() => setCopiato(false), 2000);
  }

  const mia = esito?.squadre.find((s) => normalizza(s.nome) === normalizza(SQUADRA));

  return (
    <>
      <section className="pannello">
        <div className="pannello-testa">
          <h2>Spoglio delle buste</h2>
          <span className="mono">{buste.length} buste caricate</span>
        </div>

        <p className="spiega">
          Carica i file Excel di tutte le squadre, anche tutti insieme. Il nome della squadra viene
          letto dal foglio; se manca, si usa il nome del file.
        </p>

        <p className="spiega">
          Non hai ancora il modello da distribuire?{" "}
          <a href="/modello-busta.xlsx" download>Scaricalo qui</a> e mandalo a tutti prima dell'asta.
        </p>

        <label className="carica">
          <input
            type="file"
            multiple
            accept=".xlsx,.xlsm,.xls,.csv"
            onChange={(e) => carica(e.target.files)}
          />
          <span>Scegli i file delle buste</span>
        </label>

        {buste.length > 0 && (
          <div className="spazio">
            <div className="etichetta">
              ORDINE DI ARRIVO — a parità di offerta vince chi sta più in alto
            </div>
            <div className="ordine-buste">
              {buste.map((b, i) => (
                <div key={b.squadra} className="riga-busta-caricata">
                  <span className="posizione">{i + 1}</span>
                  <span className="nome">
                    {b.squadra} <em>{b.offerte.length} offerte</em>
                    {!b.consegna && <span className="senza-ora">nessun orario in busta</span>}
                  </span>
                  <span className="frecce">
                    <button className="bordo tenue" onClick={() => muovi(i, -1)} disabled={i === 0} aria-label="Sposta prima">↑</button>
                    <button className="bordo tenue" onClick={() => muovi(i, 1)} disabled={i === buste.length - 1} aria-label="Sposta dopo">↓</button>
                  </span>
                </div>
              ))}
            </div>
            {buste.some((b) => !b.consegna) && (
              <p className="spiega">
                Alcune buste non hanno l'orario di consegna. Mettile nell'ordine in cui ti sono
                arrivate: le parità si decidono così.
              </p>
            )}
          </div>
        )}

        {errori.length > 0 && (
          <div className="sotto rosso spazio">{errori.join(" · ")}</div>
        )}

        {buste.length > 0 && (
          <div className="azioni spazio">
            <button className="pieno" onClick={esegui}>Apri le buste</button>
            <button className="bordo tenue" onClick={() => { setBuste([]); setEsito(null); setErrori([]); }}>
              Ricomincia
            </button>
          </div>
        )}
      </section>

      {esito && (
        <>
          {esito.irregolari.length > 0 && (
            <section className="pannello allerta">
              <div className="etichetta arancio">BUSTE IRREGOLARI</div>
              {esito.irregolari.map((i) => (
                <div key={i.squadra} className="riga-allerta">
                  <strong>{i.squadra}</strong> <span>— {i.motivo}</span>
                </div>
              ))}
              <p className="spiega">
                Lo spoglio le ha comunque considerate, fermandosi al budget. Decidete voi se rifarle.
              </p>
            </section>
          )}

          <section className="pannello">
            <div className="pannello-testa">
              <h2>Il tabellone</h2>
              <div className="azioni">
                <button className="bordo" onClick={copia}>{copiato ? "Copiato" : "Copia per il gruppo"}</button>
                {mia && (
                  <button className="pieno" onClick={() => onApplicaEsiti(esito, mia)}>
                    Carica i miei esiti
                  </button>
                )}
              </div>
            </div>

            {esito.squadre.map((s) => (
              <div key={s.nome} className="squadra-esito">
                <div className="squadra-testa">
                  <strong>{s.nome}</strong>
                  <span className="mono">
                    {s.presi.length} giocatori · {s.speso} spesi · {s.residuo} in cassa
                    {s.vuoti > 0 && ` · ${s.vuoti} da fare in diretta`}
                  </span>
                </div>
                {ROLES.map((R) => {
                  const g = s.presi.filter((x) => x.p.r === R.k);
                  if (!g.length) return null;
                  return (
                    <div key={R.k} className="riga-reparto">
                      <span className="ruolino">{R.k}</span>
                      <span>
                        {g.map((x) => (
                          <span key={x.p.id} className="vinto">
                            {x.p.n} <b>{x.prezzo}</b>
                          </span>
                        ))}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </section>

          {esito.decadute.length > 0 && (
            <section className="pannello">
              <details>
                <summary className="etichetta">
                  {esito.decadute.length} OFFERTE DECADUTE — perché la squadra era già piena o senza crediti
                </summary>
                <div className="tabella spazio">
                  {esito.decadute.map((d, i) => (
                    <div key={i} className="riga-proposta">
                      <span className="ruolino">{d.p.r}</span>
                      <span className="nome">
                        {d.p.n} <span className="squadra">offerta da {d.squadra}</span>
                        <span className="perche">{d.motivo}</span>
                      </span>
                      <span className="cifra">{d.offerta}</span>
                    </div>
                  ))}
                </div>
              </details>
            </section>
          )}

          {esito.nonRiconosciuti.length > 0 && (
            <section className="pannello">
              <div className="sotto rosso">
                Nomi non trovati nel listone, ignorati:{" "}
                {esito.nonRiconosciuti.map((n) => `${n.nome} (${n.squadra})`).join(", ")}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
