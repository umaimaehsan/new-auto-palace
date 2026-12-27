import { useId, useState } from 'react';
import engine from '../../assets/assembly/mid.webp';
import leftLight from '../../assets/assembly/left.webp';
import rightLight from '../../assets/assembly/right.webp';
import car from '../../assets/car.jpg';
import { tr } from '../../i18n/tr';
import './car-assembly.css';

// All contours and hinge offsets use the 1509 × 596 coordinates of car.jpg.
// One shared texture keeps the highlights aligned when the panels come home.
const parts = [
  ['hood', 'M180 329Q191 305 211 293L277 257Q347 223 519 202L652 219Q434 240 399 282L242 333L194 343Z', -123, -332, -5],
  ['cabin', 'M507 206L689 119Q866 81 1085 115Q1150 123 1212 151L1248 198L1188 219L658 248L643 225Z', 46, -251, 1],
  ['tail', 'M1187 143L1257 167Q1301 190 1340 204L1350 248L1348 323L1354 349L1344 410L1311 424Q1343 307 1256 292Q1151 278 1136 391L1089 389L1113 315L1092 207L1245 199Z', 171, -147, 5, .8],
  ['sill', 'M628 401L685 384L1058 354L1107 387L1147 386L1146 444L631 482Z', 0, 132, 0],
  ['door', 'M656 240L1099 204L1117 324L1068 376Q1045 358 977 372L739 401L682 433L656 437Z', -13, 416, -4],
  ['mirror', 'M664 241L696 217Q747 183 760 215L716 232L726 258L696 256Z', -29, -159, 0],
  ['fender', 'M378 285Q483 229 655 218L662 248L660 429L638 478Q632 301 503 309Q411 309 370 403L341 355Z', -293, -221, -12, .85],
  ['nose', 'M180 329L226 336L274 313L401 281L376 325Q351 354 373 443L378 496Q188 489 178 440L183 424L181 373L186 347Z', -153, 14, 3, .92],
  ['front', 'M394 432C395 367 447 318 510 322C572 322 615 369 613 433C610 496 562 545 498 543C431 541 392 495 394 432Z', -138, 226, -24],
  ['rear', 'M1156 392C1158 342 1194 292 1251 296C1296 299 1325 341 1321 394C1317 447 1280 490 1235 490C1186 490 1153 452 1156 392Z', 38, 238, 23],
];
const outline = 'M180 329Q191 305 211 293L277 257Q347 223 510 203L689 119Q866 81 1085 115Q1150 123 1212 151L1257 167Q1301 190 1340 204L1350 248L1348 323L1354 349L1344 410L1315 423Q1287 505 1208 486Q1166 482 1134 445L631 482L607 471Q566 562 465 540Q421 533 395 495Q188 489 178 440L183 424L181 373L186 347Z';

// Three baked light positions on one Blender model. Blend the specular
// changes independently of the body panels so the part edges stay aligned.
function Chassis({ mask }) {
  const bounds = { x: 208, y: 76, width: 1120, height: 448 };
  return <g className="underbody">
    <ellipse cx="774" cy="455" rx="523" ry="34" fill="#02060f" opacity=".4" style={{ filter: 'blur(18px)' }} />
    <g className="powertrain">
      <image {...bounds} href={engine} />
      <image {...bounds} href={leftLight} className="key-left" />
      <image {...bounds} href={rightLight} className="key-right" />
      <g mask={mask}>
        <ellipse className="work-light" cx="768" cy="295" rx="154" ry="233" fill="#b7eaff" opacity=".14" style={{ filter:'blur(68px)', mixBlendMode:'screen' }}/>
      </g>
    </g>
  </g>;
}

function aimLight(event) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const button = event.currentTarget;
  const rect = button.getBoundingClientRect();
  const x = Math.min(1, Math.max(-1, ((event.clientX - rect.left) / rect.width - .5) * 2.8));
  const y = (event.clientY - rect.top) / rect.height - .5;
  button.style.setProperty('--lamp-left', Math.max(0, -x));
  button.style.setProperty('--lamp-right', Math.max(0, x));
  button.style.setProperty('--spot-x', `${x*428}px`);
  button.style.setProperty('--spot-y', `${y*430}px`);
}

const pivots = {
  hood: '410px 270px', cabin: '880px 173px', tail: '1220px 280px',
  door: '880px 320px', fender: '500px 344px', nose: '285px 390px',
  front: '503px 432px', rear: '1239px 393px',
};

export function CarArt({ compact = false }) {
  const id = useId().replace(/:/g, '');
  const url = name => `url(#${id}-${name})`;
  return (
    <svg viewBox={compact ? '100 30 1330 580' : '0 -191 1530 1080'} aria-hidden="true" className="studio-car" dir="ltr">
      <defs>
        <image id={id} href={car} width="1509" height="596" />
        <clipPath id={`${id}-whole`}><path d={outline}/></clipPath>
        <radialGradient id={`${id}-shadow`}><stop stopColor="#000"/><stop offset="1" stopColor="#000" stopOpacity="0"/></radialGradient>
        {!compact && <mask id={`${id}-alpha`} maskUnits="userSpaceOnUse" x="208" y="76" width="1120" height="448" style={{ maskType:'alpha' }}>
          <image href={engine} x="208" y="76" width="1120" height="448" />
        </mask>}
        {!compact && parts.map(([name,d]) => <clipPath key={name} id={`${id}-${name}`}><path d={d}/></clipPath>)}
      </defs>
      <g className="car-stage">
        <ellipse cx="750" cy="516" rx="703" ry="77" fill={url('shadow')} className="assembled"/>
        {!compact && <>
          <g className="underbody" fill="none" stroke="#87baff" strokeWidth="2.5" strokeDasharray="10 12">
            <path d="M499 416L356 640M1121 364L1264 625M802 325V675M1013 318V-12M352 384H99M1198 335L1409 164M492 296L261 -48M706 300V-28" />
          </g>
          <Chassis mask={url('alpha')} />
          {parts.map(([name,d,x,y,angle,scale=1], i) => (
            <g key={name} className="body-part" style={{ transformOrigin: pivots[name], '--move': `translate(${x}px,${y}px) rotate(${angle}deg) scale(${scale})`, '--wait': `${(i%4)*35}ms` }}>
              <g clipPath={url(name)}>
                <use href={`#${id}`}/>
              </g>
              <path className="underbody" d={d} fill="none" stroke="#aeceff" strokeWidth="2.3" strokeOpacity=".77"/>
            </g>
          ))}
        </>}
        <g className="assembled">
          <use href={`#${id}`} clipPath={url('whole')}/>
          <path d="M253 327L346 318L396 289M330 302L386 293M250 347L335 343L334 370" stroke="#d7eeff" strokeWidth="8" fill="none" className="headlights" />
          <path d="M1299 218L1340 216L1346 245Q1314 244 1299 218" fill="#ef2c2c" opacity=".65" className="taillight"/>
        </g>
      </g>
    </svg>
  );
}

export default function CarAssembly() {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" className="assembly" aria-pressed={open} aria-label={tr('Car parts')}
      onPointerMove={aimLight}
      onPointerDown={aimLight}
      onPointerEnter={e => { if (e.pointerType === 'mouse') { aimLight(e); setOpen(true); } }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setOpen(false); }}
      onClick={() => setOpen(v => !v)}
      onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}
      onBlur={() => setOpen(false)}>
      <CarArt />
    </button>
  );
}
