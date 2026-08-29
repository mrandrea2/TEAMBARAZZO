/**
 * Ponte verso l'API Anthropic.
 *
 * La chiave vive SOLO qui, letta da process.env.ANTHROPIC_API_KEY.
 * Il browser non la vede mai: manda una domanda a /api/claude e riceve testo.
 *
 * Imposta la variabile su Vercel: Settings → Environment Variables.
 */

const MODEL = "claude-sonnet-4-6";
const MAX_PROMPT = 6000;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Usa POST." });
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return res.status(500).json({
      error:
        "Manca la variabile ANTHROPIC_API_KEY. Aggiungila su Vercel in Settings → Environment Variables, poi rilancia il deploy.",
    });
  }

  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  if (!prompt) {
    return res.status(400).json({ error: "Serve una domanda." });
  }
  if (prompt.length > MAX_PROMPT) {
    return res.status(400).json({ error: "Domanda troppo lunga." });
  }

  const oggi = new Date().toLocaleDateString("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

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
        max_tokens: 1200,
        system:
          `Sei un consulente per l'asta del fantacalcio di Serie A 2026/27. Oggi è ${oggi}. ` +
          "Cerca sempre sul web prima di rispondere: infortuni, trasferimenti e formazioni cambiano ogni giorno. " +
          "Rispondi in italiano, diretto, senza premesse. Se non trovi conferme, dillo invece di inventare. " +
          "Quando parli di crediti usa la scala 250. " +
          "Parla solo di fantacalcio: non dare consigli su scommesse con denaro reale.",
        messages: [{ role: "user", content: prompt }],
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }],
      }),
    });

    const data = await upstream.json();

    if (!upstream.ok) {
      const detail = data?.error?.message || "Errore dall'API.";
      return res.status(upstream.status).json({ error: detail });
    }

    // La risposta mescola blocchi di testo, chiamate di ricerca e risultati:
    // teniamo solo il testo, filtrando per tipo e non per posizione.
    const text = (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

    const fonti = (data.content || [])
      .filter((b) => b.type === "web_search_tool_result")
      .flatMap((b) => (Array.isArray(b.content) ? b.content : []))
      .map((r) => r.url)
      .filter(Boolean)
      .slice(0, 5);

    return res.status(200).json({
      text: text || "Nessuna notizia utile trovata.",
      fonti: [...new Set(fonti)],
    });
  } catch (err) {
    return res.status(502).json({ error: "Non sono riuscito a contattare l'API. Riprova." });
  }
}
