import car from '../../assets/car.jpg';

/** Turns the photo in 3D toward the pointer (mouse or finger drag). */
function tilt(e) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const box = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - box.left) / box.width - 0.5;
  const y = (e.clientY - box.top) / box.height - 0.5;
  e.currentTarget.firstChild.style.transform = `perspective(900px) rotateY(${x * 28}deg) rotateX(${-y * 12}deg) scale(1.06)`;
}
const reset = (e) => { e.currentTarget.firstChild.style.transform = ''; };

/** Studio car photo with headlights, light sweep and slow zoom. Glow positions match car.jpg. */
export default function CarPhoto({ className = '' }) {
  return (
    <div onPointerMove={tilt} onPointerLeave={reset} onPointerUp={reset} onPointerCancel={reset}
      className={`relative aspect-[1509/596] cursor-grab touch-pan-y select-none overflow-hidden bg-black ${className}`}>
      <div className="absolute inset-0 transition-transform duration-200 ease-out">
      <div className="car-zoom absolute inset-0">
        <img src={car} alt="" draggable="false" className="car-reveal h-full w-full object-cover" />
        <svg viewBox="0 0 1509 596" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 h-full w-full mix-blend-screen">
          <g className="car-lamp blur-[3px]" fill="none" stroke="#cfe2ff" strokeWidth="9" strokeLinecap="round">
            <path d="M256 327 345 318 395 289M330 302l55-9M250 347l85-4-1 27" />
          </g>
          <path className="car-glow blur-[3px]" d="M1298 218l40-1 5 27q-28-1-45-26z" fill="#ff2a2a" />
          <ellipse className="car-glow blur-[6px]" cx="760" cy="535" rx="520" ry="9" fill="#1f5eff" />
        </svg>
      </div>
      </div>
      <div className="car-sweep pointer-events-none absolute inset-0 mix-blend-color-dodge" />
    </div>
  );
}
