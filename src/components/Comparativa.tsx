import { ArrowRight } from 'lucide-react';
import Antena3D from './Antena3D';
import { COMPARATIVA, type Comparativa as Opcion } from '../config/storeConfig';

/** Devuelve la URL para incrustar el video, o null si no es un link reconocido */
function embedDe(url: string): { kind: 'iframe' | 'video'; src: string } | null {
    const u = url.trim();
    if (!u) return null;
    const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    if (yt) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
    const tt = u.match(/tiktok\.com\/.*\/video\/(\d+)/);
    if (tt) return { kind: 'iframe', src: `https://www.tiktok.com/embed/v2/${tt[1]}` };
    const ig = u.match(/instagram\.com\/(?:p|reel|reels)\/([\w-]+)/);
    if (ig) return { kind: 'iframe', src: `https://www.instagram.com/p/${ig[1]}/embed` };
    if (/\.(mp4|webm|mov)(\?|$)/i.test(u)) return { kind: 'video', src: u };
    return null;
}

function Video({ url, title }: { url: string; title: string }) {
    const e = embedDe(url);
    if (!e) return null;
    return (
        <div className="relative w-full aspect-[9/16] max-h-[420px] bg-night rounded-[2px] overflow-hidden">
            {e.kind === 'video' ? (
                <video src={e.src} controls playsInline preload="metadata" className="absolute inset-0 w-full h-full object-contain" />
            ) : (
                <iframe
                    src={e.src}
                    title={`Video: ${title}`}
                    loading="lazy"
                    allow="encrypted-media; picture-in-picture; fullscreen"
                    className="absolute inset-0 w-full h-full border-0"
                />
            )}
        </div>
    );
}

interface Props {
    onVer: (query: string) => void;
}

/** "¿Cuál te conviene?" — diferencias entre Car Pack Mini X, Car Pack V4 y solo la Mini */
export default function Comparativa({ onVer }: Props) {
    return (
        <section id="comparativa" aria-labelledby="comp-title" className="max-w-7xl mx-auto px-4 sm:px-6 pb-20 scroll-mt-24 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
                <span className="label-mono text-muted">Diferencias</span>
                <h2 id="comp-title" className="font-display font-black uppercase text-[40px] sm:text-[52px] leading-[0.95]">
                    ¿Cuál te conviene?
                </h2>
                <p className="text-muted max-w-2xl">
                    Car Pack con Mini X, Car Pack con V4 o solo la Mini. Si tenés dudas, escribinos y te ayudamos a elegir.
                </p>
            </div>

            <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                {COMPARATIVA.map(op => <Tarjeta key={op.id} op={op} onVer={onVer} />)}
            </ul>
        </section>
    );
}

function Tarjeta({ op, onVer }: { op: Opcion; onVer: (q: string) => void }) {
    return (
        <li
            className={`flex flex-col gap-4 p-5 sm:p-6 bg-surface rounded-[2px] border ${
                op.destacado ? 'border-ink border-t-[4px] border-t-signal' : 'border-line'
            }`}
        >
            <div className="flex flex-col gap-1">
                <span className="label-mono text-muted">{op.kicker}</span>
                <h3 className="font-display font-black uppercase text-[30px] leading-[0.95]">{op.title}</h3>
                <p className="text-sm text-ink-2 mt-1">{op.ideal}</p>
            </div>

            {op.modelo3d && <Antena3D modelo={op.modelo3d} />}

            {op.video && <Video url={op.video} title={`${op.kicker} ${op.title}`} />}

            <dl className="flex flex-col divide-y divide-line border-y border-line">
                {op.datos.map(d => (
                    <div key={d.label} className="flex items-baseline justify-between gap-4 py-2.5">
                        <dt className="label-mono text-muted shrink-0">{d.label}</dt>
                        <dd className="text-sm font-medium text-right">{d.valor}</dd>
                    </div>
                ))}
            </dl>

            <button
                type="button"
                onClick={() => onVer(op.query)}
                className="mt-auto inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-[2px] border-2 border-ink font-semibold hover:bg-ink hover:text-bg transition-colors cursor-pointer"
            >
                Ver en el catálogo
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
        </li>
    );
}
