import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a1120",
        }}
      >
        <svg width="132" height="132" viewBox="0 0 32 32">
          <path d="M7 21 L12.5 14.5 L17.5 18.5 L24.5 9.5" stroke="#38bdf8" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24.5" cy="9.5" r="3" fill="#fb7185" />
          <circle cx="7" cy="21" r="2" fill="#22d3ee" />
          <circle cx="12.5" cy="14.5" r="2" fill="#5fc4f2" />
          <circle cx="17.5" cy="18.5" r="2" fill="#8b7cf6" />
          <path d="M7 25.5h18" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </div>
    ),
    size,
  );
}
