import { useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, FileX, PackageCheck, ShoppingBag, Unlock } from 'lucide-react';
import Antena3D from './Antena3D';
import { WhatsAppIcon } from './SiteChrome';
import { COMPARATIVA, KITS_NOTAS, getWhatsAppUrl } from '../config/storeConfig';

const NOTA_ICON = { sellado: PackageCheck, contrato: FileX, plan: Unlock, ml: ShoppingBag };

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

/**
 * "¿Cuál te conviene?": mostrador con pestañas (una opción a la vez, con su 3D en
 * grande) y abajo una tabla para comparar todas de un vistazo.
 */
export default function Comparativa({ onVer }: Props) {
    const [sel, setSel] = useState(0);
    const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
    const op = COMPARATIVA[sel];
    const filas = COMPARATIVA[0].datos.map(d => d.label);

    const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
        const n = COMPARATIVA.length;
        const next = e.key === 'ArrowRight' ? (sel + 1) % n : e.key === 'ArrowLeft' ? (sel + n - 1) % n
            : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
        if (next < 0) return;
        e.preventDefault();
        setSel(next);
        tabsRef.current[next]?.focus();
    };

    return (
        <section id="comparativa" aria-labelledby="comp-title" className="max-w-7xl mx-auto px-4 sm:px-6 pb-20 scroll-mt-24 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
                <span className="label-mono text-muted">Diferencias</span>
                <h2 id="comp-title" className="font-display font-black uppercase text-[40px] sm:text-[52px] leading-[0.95]">
                    ¿Cuál te conviene?
                </h2>
                <p className="text-muted max-w-2xl">
                    Tocá cada opción para verla en 3D y ver qué trae. Si tenés dudas, escribinos y te ayudamos a elegir.
                </p>
            </div>

            <ul aria-label="Sobre los kits" className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {KITS_NOTAS.map(n => {
                    const Icon = NOTA_ICON[n.icon];
                    return (
                        <li key={n.titulo} className="flex items-start gap-2 sm:gap-3 p-2.5 sm:p-3 bg-surface border border-line rounded-[2px]">
                            <Icon className="w-5 h-5 shrink-0 mt-0.5 text-signal-ink" strokeWidth={1.75} aria-hidden="true" />
                            <span className="flex flex-col min-w-0">
                                <strong className="text-[13px] sm:text-sm font-semibold leading-snug">{n.titulo}</strong>
                                <span className="text-xs sm:text-sm text-muted">{n.texto}</span>
                            </span>
                        </li>
                    );
                })}
            </ul>

            <div role="tablist" aria-label="Opciones de Starlink" onKeyDown={onKey} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {COMPARATIVA.map((o, i) => {
                    const activo = i === sel;
                    return (
                        <button
                            key={o.id}
                            ref={el => { tabsRef.current[i] = el; }}
                            type="button"
                            role="tab"
                            id={`comp-tab-${o.id}`}
                            aria-selected={activo}
                            aria-controls="comp-panel"
                            tabIndex={activo ? 0 : -1}
                            onClick={() => setSel(i)}
                            className={`flex flex-col items-start gap-0.5 min-h-16 px-4 py-3 text-left rounded-[2px] border-2 transition-colors cursor-pointer ${
                                activo ? 'bg-ink text-bg border-ink' : 'bg-surface border-line hover:border-ink'
                            }`}
                        >
                            <span className={`label-mono ${activo ? 'text-bg/70' : 'text-muted'}`}>{o.kicker}</span>
                            <span className="font-display font-black uppercase text-2xl leading-none">{o.tab}</span>
                        </button>
                    );
                })}
            </div>

            <div
                id="comp-panel"
                role="tabpanel"
                aria-labelledby={`comp-tab-${op.id}`}
                className="grid grid-cols-1 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5 md:gap-8 p-4 sm:p-6 bg-surface border border-ink border-t-[4px] border-t-signal rounded-[2px]"
            >
                <div className="flex flex-col gap-4 min-w-0 md:self-center">
                    {op.modelo3d && <Antena3D key={op.modelo3d} modelo={op.modelo3d} />}
                    {op.video && <Video url={op.video} title={op.title} />}
                </div>

                <div className="flex flex-col gap-4 min-w-0">
                    <div className="flex flex-col gap-1">
                        <span className="label-mono text-muted">{op.kicker}</span>
                        <h3 className="font-display font-black uppercase text-[34px] sm:text-[40px] leading-[0.95]">{op.title}</h3>
                        <p className="text-ink-2 mt-1">{op.ideal}</p>
                    </div>

                    <dl className="flex flex-col divide-y divide-line border-y border-line">
                        {op.datos.map(d => (
                            <div key={d.label} className="flex items-baseline justify-between gap-4 py-2">
                                <dt className="label-mono text-muted shrink-0">{d.label}</dt>
                                <dd className="text-sm font-medium text-right">{d.valor}</dd>
                            </div>
                        ))}
                    </dl>

                    {op.incluye && op.incluye.length > 0 && (
                        <div className="flex flex-col gap-2">
                            <span className="label-mono text-muted">Qué trae la caja</span>
                            <ul className="flex flex-wrap gap-1.5">
                                {op.incluye.map(x => (
                                    <li key={x} className="px-2.5 py-1 text-xs font-medium bg-sunken border border-line rounded-[2px]">{x}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="mt-auto flex flex-wrap gap-2 pt-1">
                        <button
                            type="button"
                            onClick={() => onVer(op.query)}
                            className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-[2px] bg-signal text-on-signal font-semibold hover:brightness-95 transition cursor-pointer"
                        >
                            Ver en el catálogo
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <a
                            href={getWhatsAppUrl(`¡Hola! Quería consultar por ${op.title}.`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-[2px] border-2 border-ink font-semibold hover:bg-ink hover:text-bg transition-colors"
                        >
                            <WhatsAppIcon className="w-4 h-4 shrink-0" />
                            Consultar
                        </a>
                    </div>
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <h3 className="label-mono text-muted">Comparar las {COMPARATIVA.length}</h3>
                <div className="overflow-x-auto border border-line rounded-[2px] bg-surface">
                    <table className="w-full min-w-[620px] text-sm border-collapse">
                        <thead>
                            <tr>
                                <th scope="col" className="sticky left-0 z-10 bg-surface w-[120px]" />
                                {COMPARATIVA.map((o, i) => (
                                    <th key={o.id} scope="col" className={`p-0 text-left align-bottom ${i === sel ? 'bg-sunken' : ''}`}>
                                        <button
                                            type="button"
                                            onClick={() => setSel(i)}
                                            className={`w-full px-3 pt-3 pb-2 text-left font-display font-black uppercase text-lg leading-none cursor-pointer border-t-[3px] ${
                                                i === sel ? 'border-signal' : 'border-transparent hover:text-ink-2'
                                            }`}
                                        >
                                            {o.tab}
                                        </button>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {filas.map(label => (
                                <tr key={label} className="border-t border-line">
                                    <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left font-normal label-mono text-muted whitespace-nowrap">
                                        {label}
                                    </th>
                                    {COMPARATIVA.map((o, i) => (
                                        <td key={o.id} className={`px-3 py-2 align-top ${i === sel ? 'bg-sunken font-medium' : ''}`}>
                                            {o.datos.find(d => d.label === label)?.valor ?? '—'}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </section>
    );
}
