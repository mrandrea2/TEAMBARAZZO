import React from "react";

/**
 * Il pallone del Team Barazzo.
 * Pentagono centrale, cinque cuciture verso il bordo e cinque toppe sul rim:
 * è la costruzione classica del pallone da calcio, disegnata a mano in SVG
 * così resta nitida a qualunque dimensione e cambia colore col tema.
 */
export default function Pallone({ dimensione = 76 }) {
  // Vertici del pentagono centrale (raggio 17, una punta rivolta in alto)
  const punte = [-90, -18, 54, 126, 198].map((a) => {
    const r = (a * Math.PI) / 180;
    return [50 + 17 * Math.cos(r), 50 + 17 * Math.sin(r)];
  });
  const centrale = punte.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  // Cuciture: da ogni vertice verso il bordo, lungo lo stesso raggio
  const cuciture = punte.map(([x, y]) => {
    const a = Math.atan2(y - 50, x - 50);
    return [x, y, 50 + 47 * Math.cos(a), 50 + 47 * Math.sin(a)];
  });

  // Toppe sul bordo, negli spazi tra una cucitura e l'altra
  const toppe = [-54, 18, 90, 162, 234].map((a) => {
    const r = (a * Math.PI) / 180;
    const cx = 50 + 50 * Math.cos(r);
    const cy = 50 + 50 * Math.sin(r);
    const p = [0, 72, 144, 216, 288].map((b) => {
      const t = ((b + a + 180) * Math.PI) / 180;
      return `${(cx + 15 * Math.cos(t)).toFixed(1)},${(cy + 15 * Math.sin(t)).toFixed(1)}`;
    });
    return p.join(" ");
  });

  return (
    <svg
      className="pallone"
      width={dimensione}
      height={dimensione}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Stemma del Team Barazzo"
    >
      <defs>
        <clipPath id="dentro-il-pallone">
          <circle cx="50" cy="50" r="47" />
        </clipPath>
        <radialGradient id="luce-pallone" cx="36%" cy="28%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="var(--carta)" />
          <stop offset="100%" stopColor="#C9C2B0" />
        </radialGradient>
      </defs>

      <circle cx="50" cy="50" r="48" fill="var(--oro)" />
      <circle cx="50" cy="50" r="45.5" fill="url(#luce-pallone)" />

      <g clipPath="url(#dentro-il-pallone)">
        <polygon points={centrale} fill="var(--navy)" />
        {toppe.map((p, i) => (
          <polygon key={i} points={p} fill="var(--navy)" />
        ))}
        {cuciture.map(([x1, y1, x2, y2], i) => (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--navy)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        ))}
      </g>

      <circle cx="50" cy="50" r="46.5" fill="none" stroke="var(--oro)" strokeWidth="3" />
    </svg>
  );
}
