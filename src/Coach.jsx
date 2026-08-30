import React, { useState, useRef, useEffect } from "react";

/**
 * Coach AI — presente in tutte le fasi.
 *
 * Tiene il filo del discorso e a ogni domanda rispedisce la fotografia
 * aggiornata dell'asta: cassa, slot vuoti, tetti per reparto, chi è già
 * mio e chi è già andato. Così i consigli sono sempre tarati su quanto
 * resta davvero in tasca, non su un'idea generica di squadra.
 */

const SUGGERITE = {
  buste: [
    "La mia busta è equilibrata?",
    "Su chi sto rischiando troppo?",
    "Dove sto sprecando crediti?",
    "Chi mi manca per essere competitivo?",
  ],
  esito: [
    "Come cambio il piano dopo questi esiti?",
    "Quale reparto è più scoperto?",
    "Devo cambiare strategia per la diretta?",
  ],
  diretta: [
    "Chi prendo adesso e fino a quanto?",
    "Quanto posso spingere sul prossimo attaccante?",
    "Su cosa non devo spendere?",
    "Mi conviene aspettare o alzare subito?",
  ],
};

export default function Coach({ contesto, aperto, onChiudi, domandaEsterna, onConsumata }) {
  const [messaggi, setMessaggi] = useState([]);
  const [testo, setTesto] = useState("");
  const [carico, setCarico] = useState(false);
  const fondo = useRef(null);

  useEffect(() => {
    if (messaggi.length) fondo.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messaggi, carico]);

  // Domanda arrivata da fuori: la lente accanto a un giocatore del listone
  useEffect(() => {
    if (domandaEsterna && !carico) {
      manda(domandaEsterna);
      onConsumata?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domandaEsterna]);

  async function manda(domanda) {
    const q = (domanda ?? testo).trim();
    if (!q || carico) return;
    setTesto("");

    const storia = [...messaggi, { role: "user", content: q }];
    setMessaggi(storia);
    setCarico(true);

    try {
      const r = await fetch("/api/claude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "coach",
          prompt: q,
          contesto,
          // La cronologia serve per le domande di seguito ("e se invece…")
          messages: storia.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const d = await r.json();
      setMessaggi([
        ...storia,
        {
          role: "assistant",
          content: r.ok && !d.error ? d.text : d.error || "Richiesta non riuscita.",
          fonti: d.fonti || [],
        },
      ]);
    } catch {
      setMessaggi([...storia, { role: "assistant", content: "Non c'è connessione con il server. Riprova." }]);
    } finally {
      setCarico(false);
    }
  }

  const chips = SUGGERITE[contesto.fase] || SUGGERITE.buste;

  return (
    <section className={"pannello coach" + (aperto ? " aperto" : "")} id="coach">
      <div className="pannello-testa">
        <h2>Coach</h2>
        <div className="azioni">
          <span className="mono">
            {contesto.residuo} in cassa · {contesto.slotVuoti} slot
          </span>
          {messaggi.length > 0 && (
            <button className="bordo tenue" onClick={() => setMessaggi([])}>Pulisci</button>
          )}
          {aperto && (
            <button className="bordo tenue" onClick={onChiudi} aria-label="Chiudi il coach">✕</button>
          )}
        </div>
      </div>

      {messaggi.length === 0 && (
        <p className="spiega">
          Conosce già la tua cassa, gli slot vuoti e chi è uscito dal listone. Chiedi pure di seguito:
          tiene il filo del discorso.
        </p>
      )}

      <div className="chips scorciatoie">
        {chips.map((c) => (
          <button key={c} className="chip" onClick={() => manda(c)} disabled={carico}>
            {c}
          </button>
        ))}
      </div>

      {messaggi.length > 0 && (
        <div className="conversazione">
          {messaggi.map((m, i) => (
            <div key={i} className={"bolla " + m.role}>
              <p>{m.content}</p>
              {m.fonti?.length > 0 && (
                <div className="fonti">
                  {m.fonti.map((f) => (
                    <a key={f} href={f} target="_blank" rel="noreferrer">
                      {new URL(f).hostname.replace("www.", "")}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
          {carico && <div className="bolla assistant attesa">Sto guardando la tua situazione…</div>}
          <div ref={fondo} />
        </div>
      )}

      <div className="riga-domanda">
        <input
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && manda()}
          placeholder="Chiedi al coach…"
        />
        <button className="pieno" onClick={() => manda()} disabled={carico}>
          {carico ? "…" : "Chiedi"}
        </button>
      </div>
    </section>
  );
}
