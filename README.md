# Team Barazzo — Busta chiusa

Gestionale d'asta del **Team Barazzo** per il fantacalcio di Serie A 2026/27. Pensata per le aste a **buste chiuse** con **250 crediti**: scegli i giocatori, l'app calcola l'offerta, e quando ti soffiano un nome ti propone subito chi lo sostituisce.

Listone aggiornato al **29 agosto 2026**. Il mercato chiude il 1° settembre alle 20.

---

## Cosa fa

- **Listone integrato** — circa 200 giocatori con quotazione su scala 250, tag (rigorista, titolare, novità, infortunato) e una nota sul perché prenderlo.
- **Offerte automatiche** — tre livelli di aggressività. I numeri escono sempre dispari, così eviti i pareggi in busta.
- **Motore Piano B** — segni un giocatore come perso e ti arrivano tre sostituti con lo stesso profilo, entro i crediti che ti sono tornati liberi. Un click e sale in busta con l'offerta ricalcolata.
- **Controllo notizie** — la lente accanto a ogni nome cerca sul web infortuni, trasferimenti e formazioni recenti, e chiude con un verdetto: compra, attendi o evita.
- **Salvataggio automatico** — la busta resta sul dispositivo anche se chiudi la pagina.
- **Budget per reparto** — le barre diventano rosse quando sfori.

---

## Metterla online

### 1. Carica il progetto su GitHub

```bash
cd busta-chiusa
git init
git add .
git commit -m "Prima versione"
git branch -M main
git remote add origin https://github.com/TUO-UTENTE/busta-chiusa.git
git push -u origin main
```

Il file `.gitignore` esclude già `node_modules`, `dist` e qualsiasi `.env`, quindi non rischi di pubblicare la chiave.

### 2. Collega Vercel

Su [vercel.com](https://vercel.com) scegli **Add New → Project**, seleziona il repository e conferma. Vercel riconosce Vite da solo: build `npm run build`, output `dist`.

### 3. Aggiungi la tua chiave API

Questo passaggio devi farlo tu: la chiave è un tuo segreto e non deve passare da nessun'altra parte.

Nel progetto Vercel vai in **Settings → Environment Variables** e aggiungi:

| Nome | Valore |
|---|---|
| `ANTHROPIC_API_KEY` | la tua chiave, quella che inizia per `sk-ant-` |

Selezionala per tutti e tre gli ambienti (Production, Preview, Development), salva e lancia un nuovo deploy da **Deployments → Redeploy**. Le variabili vengono lette solo al momento della build, quindi senza il redeploy resta vuota.

La chiave la trovi su [console.anthropic.com](https://console.anthropic.com) in **API Keys**. Se non ne hai ancora una, creane una nuova da lì.

---

## Perché la chiave sta sul server

`api/claude.js` è una funzione serverless: gira sui server di Vercel, non nel browser. Il telefono manda una domanda a `/api/claude`, la funzione aggiunge la chiave e inoltra la richiesta ad Anthropic, poi rispedisce indietro solo il testo.

Se la chiave stesse nel codice del sito, chiunque apra gli strumenti di sviluppo potrebbe leggerla e usarla a tue spese. Per lo stesso motivo, **non incollare mai la chiave dentro un file del progetto**: usa solo le variabili d'ambiente.

---

## Provarla in locale

```bash
npm install
npm run dev
```

L'app parte su `http://localhost:5173`. Il listone e le offerte funzionano subito.

Il **controllo notizie**, però, ha bisogno della funzione serverless, che in locale non gira con `vite dev`. Per averla:

```bash
npm i -g vercel
vercel dev
```

e crea un file `.env.local` (copiando `.env.example`) con dentro la tua chiave. Quel file è già escluso da git.

---

## Aggiornare il listone

Tutti i dati stanno in `src/listone.js`, un array di righe:

```js
["Nome", "Squadra", "R", quotazione, valore, "tag,separati", "nota", "allerta"]
```

- `R` è `P`, `D`, `C` o `A`
- `quotazione` è su scala 250
- `valore` va da 1 a 5 e indica la convenienza rispetto al prezzo, non il talento
- `allerta` compare in arancione: infortuni o trattative ancora aperte

Cambi una riga, fai commit e Vercel ricostruisce da solo.

---

## Da sapere

Le quotazioni sono una lettura personale, non il listone ufficiale. Verifica sempre i ruoli assegnati dalla tua lega prima dell'asta: un esterno offensivo listato centrocampista vale molto più dello stesso giocatore listato attaccante.

L'app parla di fantacalcio. Non dà e non deve dare indicazioni su scommesse con denaro reale.

---

## La busta proposta

L'app si apre con 25 nomi già dentro e 245 crediti impegnati. Cinque restano da parte per gli eventuali secondi giri.

| Reparto | Crediti | Nomi |
|---|---|---|
| Portieri | 19 | Meret 13 · Corvi 3 · Palmisani 3 |
| Difensori | 36 | Molina 9 · Doekhi 7 · Vitík 5 · Idzes 3 · Bracaglia 3 · Mitaj 3 · Haps 3 · Fortini 3 |
| Centrocampisti | 70 | Vlasic 15 · Rowe 13 · Frattesi 11 · Mandragora 7 · Gaetano 7 · Schmid 7 · Pobega 5 · Adzic 5 |
| Attaccanti | 120 | Hojlund 37 · Gonçalo Ramos 31 · Kolo Muani 27 · Bowie 11 · Maldini 9 · Camarda 5 |

Le tre offerte con la stella (Hojlund, Gonçalo Ramos, Vlasic) sono sovraofferte volute: in busta chiusa non si rilancia.

Per rimettere tutto com'era dopo aver fatto modifiche: **Ricarica la proposta**, in alto nel pannello "Il piano".

---

## Le tre fasi

L'app si usa in tre momenti diversi, con la barra in alto.

### 1 · Le buste
Il piano d'asta, i 25 nomi con le offerte e il listone completo per cambiarli. Qui si prepara tutto prima di consegnare.

### 2 · Esito
Finita la consegna, registri com'è andata: **Preso** (ti chiede quanto hai pagato) o **Perso**. Ogni volta che perdi un nome ti compare subito la scheda con tre sostituti dello stesso profilo, entro i crediti che ti restano davvero.

Il bottone **Copia il riassunto per Claude** ti mette negli appunti lo stato completo dell'asta: incollalo in chat e ti si ragiona sopra insieme.

### 3 · Diretta
Per l'asta a chiamata sui giocatori rimasti. Qui la matematica cambia: non paghi la tua offerta ma uno più dell'ultimo rilancio, quindi i numeri non sono prezzi da dire, sono **tetti oltre i quali ti fermi**.

L'app calcola:

- **In cassa** — quanto ti resta davvero
- **Max su un solo nome** — il residuo meno 1 credito tenuto da parte per ogni altro slot vuoto, così non arrivi in fondo con la rosa incompleta
- **Tetti per slot** — i crediti spalmati sui posti liberi, reparto per reparto, dal più importante al meno. Un attaccante mancante pesa più di un terzo portiere, e il primo slot di ogni reparto prende la fetta più grande

Sotto, i candidati ancora liberi entro quel tetto, ordinati per convenienza. Chi ha un infortunio o una trattativa aperta scende in fondo: in diretta non c'è tempo per verificare.

Il bottone **Come chiudo la rosa?** manda tutta la situazione a Claude, che controlla le ultime notizie e ti dice quali ruoli coprire per primi e su quale reparto non spendere.


---

## Riscrivere tutto dall'app

Non serve più tornare in chat: la busta e i suggerimenti si rigenerano dentro la web app.

### Riscrivi la busta (fase 1)

Il pannello **Riscrivi la busta** ricompone tutti i 25 nomi da zero, con le notizie del giorno e solo sui giocatori ancora liberi. Puoi lasciare vuoto il campo o dare un'indicazione:

- *Voglio un attaccante da almeno 40 crediti*
- *Difesa tutta da modificatore*
- *Nessun giocatore delle neopromosse*
- *Massima prudenza, niente scommesse*

Ci sono quattro scorciatoie da toccare, e puoi sommarle. La proposta arriva con la strategia, la tabella completa e il totale: se ti convince, **Usa questa busta** e sostituisce quella corrente. I presi e gli usciti restano al loro posto.

### Come chiudo la rosa (fase 3)

Stessa cosa in diretta, ma con i tetti invece delle offerte. Tiene conto dei crediti che ti restano davvero e degli slot ancora vuoti. **Metti in lista** evidenzia i nomi proposti tra i candidati, con la stella e il tetto già impostato sul pulsante Preso.

I nomi che tornano dal modello vengono riagganciati al listone: se ne inventa uno che non esiste, viene scartato e te lo dice.


---

## Il Coach

In fondo a ogni fase, e a un tocco dal pulsante rotondo in basso a destra.


Tiene il filo del discorso: puoi chiedere di seguito senza ripetere il contesto.

Nel prompt di sistema è scritta la dottrina che deve seguire:

- titolarità prima del talento
- i bonus contano più della media voto, tranne in difesa dove vale il modificatore
- i rigoristi valgono un premio, si pagano di più senza esitare
- non pagare l'hype dei giovani e delle voci di mercato
- meglio due buoni che un fenomeno e uno scarto
- gli infortunati non sono occasioni
- i crediti avanzati a fine asta sono crediti buttati

E soprattutto le due matematiche, che non vanno mai confuse: **a buste chiuse** paghi la cifra che scrivi, quindi si sovraofferisce solo su due o tre nomi; **a chiamata** paghi uno più dell'ultimo rilancio, quindi non si dicono offerte ma si fissano tetti.

Le domande pronte cambiano da sola a seconda della fase. In diretta diventano *"Chi prendo adesso e fino a quanto?"*, *"Su cosa non devo spendere?"*, *"Mi conviene aspettare o alzare subito?"*.

La lente ⌕ accanto a ogni giocatore del listone gira la domanda al coach: cerca le ultime notizie e ti dice anche se conviene a te, con i crediti che hai.


---

## Spoglio delle buste (fase 2)

Se tutti consegnano un Excel invece di un foglio scritto a mano, l'assegnazione dei giocatori si fa in un colpo solo.

### Il modello da distribuire

`public/modello-busta.xlsx`, scaricabile anche dall'app. Ogni partecipante lo compila: scrive il nome squadra, l'ora di consegna e la lista di nomi con le offerte. Il foglio fa da solo il resto — ruolo, squadra reale e quotazione compaiono automaticamente, i doppioni si colorano di rosso, e in alto una casella dice **BUSTA VALIDA** solo quando è tutto a posto. C'è il listone completo in un foglio a parte e le regole in un altro.

### Le regole di assegnazione

1. Si valutano tutte le offerte di tutte le squadre insieme, dalla più alta alla più bassa. Non busta per busta: aprire in ordine avvantaggerebbe chi viene letto per primo.
2. Il giocatore va a chi ha offerto di più.
3. A parità vince chi ha consegnato prima — per questo serve la casella con data e ora.
4. Un'offerta decade se quella squadra ha già esaurito il budget o riempito quel reparto: il giocatore passa a chi ha offerto meno.
5. Chi resta con la rosa incompleta va all'asta a chiamata coi crediti che gli avanzano.

Ogni squadra tiene sempre almeno 1 credito per ogni slot ancora vuoto, così nessuno chiude l'asta con la rosa monca.

### Come si usa

Carichi tutti i file insieme, premi **Apri le buste** e arriva il tabellone: cosa ha preso ogni squadra, a che prezzo, quanto le resta in cassa e quanti slot deve ancora riempire. **Copia per il gruppo** ti mette tutto negli appunti in formato leggibile.

**Carica i miei esiti** traduce il tabellone nella tua situazione personale: i tuoi giocatori diventano presi coi prezzi giusti, tutti gli altri escono dal listone, e ti porta direttamente alla diretta con la cassa già aggiornata.

C'è anche il dettaglio delle offerte decadute, così se qualcuno protesta gli fai vedere esattamente perché ha perso quel giocatore.

### Una nota sulla fiducia

Se sei tu a raccogliere le buste e a fare lo spoglio, e nel frattempo giochi, qualcuno potrà sempre dire che hai visto le offerte altrui prima di consegnare la tua. Due accorgimenti che tolgono ogni dubbio:

- consegna la tua busta per primo e falla vedere a tutti, oppure mandala a una persona che non gioca
- fai lo spoglio in diretta davanti al gruppo, e condividi tutti i file dopo l'apertura

Il tabellone è ricostruibile da chiunque abbia gli stessi file: le regole sono deterministiche, non c'è margine di scelta.

---

## Stato al 1° settembre 2026, ore 20 — mercato chiuso

Listone: 532 giocatori, i 518 ufficiali di fantacalcio.it più gli arrivi successivi, meno chi ha lasciato la Serie A. Ultime ufficialità applicate: Woltemade e Pape Sarr alla Juventus, Rowe all'Atalanta, Gudmundsson alla Lazio, Nzola al Cagliari, Mandragora al Torino, Mbangula al Bologna, Zeballos al Monza; usciti David, Kuhn, Fofana e Bondo.

La busta caricata nell'app è quella consegnata: 25 nomi, 250 crediti. Da qui in poi si usa la fase Esito o lo Spoglio, e poi la Diretta.
