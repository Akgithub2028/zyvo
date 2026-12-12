import React from "react";

export function Mark() {
  return <svg viewBox="0 0 32 32" className="zyvoMark" aria-hidden="true" fill="currentColor">
    <path d="M4 3h27l-4 7L12 23h16l-3 6H1l4-7L20 9H1z" />
  </svg>;
}

// Layered server blades on a routed circuit. Decorative and independent of server status.
export function StackArt() {
  return <svg aria-hidden="true" className="stackArt" viewBox="0 0 640 240" fill="none" stroke="currentColor" strokeLinejoin="round">
    <defs>
      <pattern id="mesh" width="76" height="38" patternUnits="userSpaceOnUse">
        <path d="M0 19 38 0l38 19-38 19Z" opacity=".15"/>
      </pattern>
      <linearGradient id="cap" x2="0.9" y2="1">
        <stop stopColor="currentColor" stopOpacity=".52"/><stop offset="1" stopColor="currentColor" stopOpacity=".06"/>
      </linearGradient>
    </defs>
    <path fill="url(#mesh)" stroke="none" d="M0 0h640v240H0z"/>
    <g opacity=".8">
      <path d="m62 88 74 37 48-24 95 47M47 210l138-69 50 25 72-36M390 146l64-32 38 19 114-57M366 162l76-38 146 73"/>
      {[[136,125],[184,101],[185,141],[454,114],[492,133],[560,99],[537,171]].map(([x,y])=><circle key={x} cx={x} cy={y} r="3" fill="currentColor"/>)}
    </g>
    <path d="m216 151 104-52 104 52-104 52Z" fill="url(#cap)" strokeDasharray="4 4"/>
    {[0,1,2].map(i=><g key={i} transform={"translate(320 "+(144-i*36)+")"}>
      <path fill="var(--color-panel)" d="M-76 0 0-38 76 0v16L0 54l-76-38Z"/>
      <path fill="url(#cap)" d="M-76 0 0-38 76 0 0 38Z"/>
      <path d="M0 38v16M14 39l25-12m8-4 6-3m5-2 6-3" strokeWidth="2"/>
      <path d="m-61 15 5 2.5m5 2.5 5 2.5" strokeWidth="3"/>
    </g>)}
    <path d="m320 58 28 14-28 14-28-14Z" fill="currentColor"/>
  </svg>;
}
