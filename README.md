# Busta chiusa

Sala aste per il fantacalcio di Serie A 2026/27. Pensata per le aste a **buste chiuse** con **250 crediti**: scegli i giocatori, l'app calcola l'offerta, e quando ti soffiano un nome ti propone subito chi lo sostituisce.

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
