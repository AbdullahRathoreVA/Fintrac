import { ImageResponse } from "next/og";

export const alt = "FinTrac — explainable fraud-risk detection and investigation";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const nodes = [
    [820, 130], [930, 210], [1040, 140], [880, 320], [1010, 290], [960, 430], [1090, 390], [800, 440],
  ];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "linear-gradient(135deg, #04070e 0%, #0a1120 55%, #141a3a 100%)",
          color: "white",
          fontFamily: "sans-serif",
          position: "relative",
          padding: 72,
        }}
      >
        <svg width="1200" height="630" style={{ position: "absolute", left: 0, top: 0 }}>
          {nodes.map(([x, y], i) =>
            nodes.slice(i + 1, i + 3).map(([x2, y2], j) => (
              <line key={`${i}-${j}`} x1={x} y1={y} x2={x2} y2={y2} stroke="#22d3ee" strokeOpacity="0.35" strokeWidth="2" />
            )),
          )}
          {nodes.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i === 4 ? 14 : 8} fill={i === 4 ? "#fb7185" : i % 2 ? "#8b7cf6" : "#22d3ee"} />
          ))}
          <circle cx={1010} cy={290} r={34} fill="none" stroke="#fb7185" strokeOpacity="0.5" strokeWidth="3" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 700 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 16,
                background: "#0a1120",
                border: "3px solid #22d3ee",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ width: 22, height: 22, borderRadius: 11, background: "#fb7185" }} />
            </div>
            <div style={{ fontSize: 44, fontWeight: 700, display: "flex" }}>
              Fin<span style={{ color: "#67e8f9" }}>Trac</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ fontSize: 62, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1.5 }}>
              See the risk. Understand why. Let people decide.
            </div>
            <div style={{ fontSize: 26, color: "#94a3b8", lineHeight: 1.4 }}>
              Explainable transaction-risk alerts, human-led investigation and a scam link &amp; SMS checker.
            </div>
          </div>
          <div style={{ fontSize: 20, color: "#64748b" }}>Final Year Project · University of Karachi</div>
        </div>
      </div>
    ),
    size,
  );
}
