import { useId } from 'react';

function Wheel({ x }) {
  return (
    <g transform={`translate(${x} 87)`}>
      <circle r="29" fill="#080d19" stroke="#263959" strokeWidth="2" />
      <circle r="21" fill="#192139" stroke="#dde9fc" strokeWidth="2" />
      <circle r="14" fill="#536782" stroke="#0d172c" strokeWidth="2" />
      <path d="M-13 -11Q-22 0 -12 11L-6 6L-7 -7Z" fill="#ff4829" />
      <g className="drive-rim" fill="#c6dbff">
        {[0, 72, 144, 216, 288].map(angle => (
          <path key={angle} transform={`rotate(${angle})`} d="M-3 0L-6 -19H-3L2 -7L6 -19H9L3 0Z" />
        ))}
      </g>
      <circle r="5" fill="#10172b" stroke="#a9caff" strokeWidth="2" />
    </g>
  );
}

/** Compact marker for the selected day on the sales chart. */
export default function DriveBy() {
  const id = useId().replace(/:/g, '');
  const paint = (key) => `url(#${id}-${key})`;
  return (
    <svg className="pace-car" aria-hidden="true" viewBox="0 0 390 126" fill="none" focusable="false">
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#a8e1ff" />
          <stop offset=".18" stopColor="#3479ff" />
          <stop offset=".38" stopColor="#1258ed" />
          <stop offset=".51" stopColor="#448cff" />
          <stop offset=".56" stopColor="#204fcc" />
          <stop offset=".83" stopColor="#0a2f89" />
          <stop offset="1" stopColor="#05193e" />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2=".2">
          <stop stopColor="#04183b" /><stop offset=".48" stopColor="#102344" />
          <stop offset=".56" stopColor="#426498" /><stop offset=".68" stopColor="#192d53" />
          <stop offset="1" stopColor="#040d21" />
        </linearGradient>
        <radialGradient id={`${id}-shadow`}>
          <stop stopColor="#001845" stopOpacity=".83" /><stop offset="1" stopColor="#02256e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="201" cy="114" rx="191" ry="11" fill={paint('shadow')} />
      <path fill="#071023" d="M22 49L9 34H55L63 43L268 48L355 67L378 93L350 103H71L22 88Z" />
      <path d="M19 49L92 37Q143 10 180 10C227 9 247 26 282 44Q343 50 364 65L379 77L377 89L384 98L344 101C353 47 274 34 273 100H115C116 41 40 47 46 96L16 86L10 67Z"
        fill={paint('body')} stroke="#0f346e" strokeWidth="2" />
      <path d="M16 51L84 41Q144 8 181 11Q222 7 282 44L338 56" stroke="#a4d9ff" strokeWidth="3" />
      <path d="M104 43Q154 14 183 16Q214 12 265 44L223 47Z" fill={paint('glass')} stroke="#07152f" strokeWidth="3" />
      <path d="M172 16L161 46H150L166 17M212 19L252 45H266L231 26Z" fill="#071126" />
      <path d="M97 48L219 51L275 46L307 50L131 60L27 58Z" fill="#8bc7ff" opacity=".8" />
      <path d="M140 51L146 88H249L261 56M152 58H168" stroke="#062963" strokeWidth="2" />
      <path d="M109 62L144 65L128 88ZM122 95L260 76L250 90L270 97Z" fill="#091e4c" />
      <path d="M116 96H271M345 97L384 95" stroke="#64d2ff" strokeWidth="3" />
      <path d="M232 47L222 34Q235 30 243 40L240 46Z" fill="#081730" stroke="#589cff" strokeWidth="2" />
      <path d="M176 82L187 63H196L185 82ZM190 82L201 63H210L199 82ZM204 82L215 63H224L213 82Z" fill="#d4efff" />
      <path d="M13 56H52L41 68H15ZM348 80L376 78V91H357Z" fill="#06132f" />
      <path className="drive-tail" d="M13 60H45L37 65H14Z" fill="#ff3d4a" />
      <path d="M331 60L366 65L374 75L348 71Z" fill="#06132f"/>
      <path className="drive-lamp" d="M340 63L364 67L371 73L351 69Z" fill="white" />
      <Wheel x={81} /><Wheel x={309} />
    </svg>
  );
}
