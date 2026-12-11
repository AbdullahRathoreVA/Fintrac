/** Static SVG version of the transaction globe, shown when WebGL is unavailable. */
const N = 150;
const pts = Array.from({ length: N }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / N;
  const r = Math.sqrt(1 - y * y);
  const t = i * 2.399963;
  const x = Math.cos(t) * r;
  const z = Math.sin(t) * r;
  // tilt the sphere a little towards the viewer
  const yy = y * 0.94 - z * 0.34;
  const zz = y * 0.34 + z * 0.94;
  return { x: 200 + x * 150, y: 200 - yy * 150, z: zz };
});
const flagged = new Set([12, 47, 83, 101, 129]);
const arcs = [[3, 61], [12, 88], [40, 117], [47, 9], [70, 140], [101, 25], [129, 66], [83, 33]];

export function GlobeFallback() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full motion-safe:animate-[float_9s_ease-in-out_infinite]" role="presentation">
      <defs>
        <radialGradient id="gf-core" cx="40%" cy="35%">
          <stop offset="0%" stopColor="rgb(34 211 238 / 0.18)" />
          <stop offset="100%" stopColor="rgb(139 124 246 / 0.02)" />
        </radialGradient>
      </defs>
      <circle cx="200" cy="200" r="152" fill="url(#gf-core)" stroke="rgb(103 232 249 / 0.18)" />
      <ellipse cx="200" cy="200" rx="152" ry="52" fill="none" stroke="rgb(103 232 249 / 0.10)" />
      <ellipse cx="200" cy="200" rx="60" ry="152" fill="none" stroke="rgb(103 232 249 / 0.08)" />
      {arcs.map(([a, b], i) => {
        const p = pts[a], q = pts[b];
        const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
        const lift = 1.35;
        const cx = 200 + (mx - 200) * lift, cy = 200 + (my - 200) * lift;
        return (
          <path key={i} d={`M${p.x},${p.y} Q${cx},${cy} ${q.x},${q.y}`} fill="none"
            stroke={flagged.has(a) ? "rgb(251 113 133 / 0.55)" : "rgb(103 232 249 / 0.35)"} strokeWidth="1"
            strokeDasharray="4 6" className="motion-safe:animate-[dash_6s_linear_infinite]" />
        );
      })}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={flagged.has(i) ? 3.4 : 1.2 + p.z * 0.8 + 0.8}
          fill={flagged.has(i) ? "rgb(251 113 133)" : "rgb(165 243 252)"}
          opacity={flagged.has(i) ? 1 : 0.25 + (p.z + 1) * 0.3}
          className={flagged.has(i) ? "motion-safe:animate-pulse" : undefined} />
      ))}
    </svg>
  );
}
