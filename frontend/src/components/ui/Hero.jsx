import { CarArt } from './CarAssembly';

export default function Hero({ title, subtitle }) {
  return (
    <div className="studio garage-banner mb-5 grid items-center rounded-2xl md:grid-cols-[1fr_40%]">
      <div className="px-6 pt-5 md:px-8 md:pb-6">
        <span className="racing-mark mb-2 text-[10px]" aria-hidden="true" />
        <h1 className="text-headline-lg-mobile tracking-tight md:text-headline-lg">{title}</h1>
        {subtitle && <p className="mt-1 text-body-md text-[#bbd1f5]">{subtitle}</p>}
      </div>
      <div className="mx-auto w-full max-w-[370px] px-3"><CarArt compact /></div>
    </div>
  );
}
