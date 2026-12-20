import { useEffect, useRef, useState } from 'react';
import type { MiniScene } from '../lib/miniScene';

/** Visor 3D de la antena Starlink Mini. Carga three.js recién cuando se ve en pantalla. */
export default function Mini3D() {
    const boxRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<MiniScene | null>(null);
    const [estado, setEstado] = useState<'esperando' | 'listo' | 'error'>('esperando');
    const [abierta, setAbierta] = useState(true);

    useEffect(() => {
        const box = boxRef.current;
        if (!box) return;
        let cancelado = false;
        let creando = false;

        const crear = () => {
            if (creando) return;
            creando = true;
            const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
            import('../lib/miniScene')
                .then(({ createMiniScene }) => {
                    if (cancelado) return;
                    sceneRef.current = createMiniScene(box, { autoRotate: !reduce });
                    setEstado('listo');
                })
                .catch(() => { if (!cancelado) setEstado('error'); });
        };

        // Se crea al acercarse a la pantalla y se pausa cuando sale de vista
        const io = new IntersectionObserver(([e]) => {
            if (e.isIntersecting) crear();
            sceneRef.current?.setActive(e.isIntersecting);
        }, { rootMargin: '200px' });
        io.observe(box);

        return () => {
            cancelado = true;
            io.disconnect();
            sceneRef.current?.dispose();
            sceneRef.current = null;
        };
    }, []);

    const togglePata = () => {
        const next = !abierta;
        setAbierta(next);
        sceneRef.current?.setOpen(next);
    };

    return (
        <figure className="flex flex-col gap-2">
            <div
                ref={boxRef}
                className="relative w-full aspect-[4/3] rounded-[2px] overflow-hidden bg-gradient-to-b from-sunken to-surface cursor-grab active:cursor-grabbing"
                aria-label="Antena Starlink Mini en 3D. Arrastrá de costado para girarla."
                role="img"
            >
                {estado !== 'listo' && (
                    <span className="absolute inset-0 flex items-center justify-center label-mono text-muted">
                        {estado === 'error' ? 'No se pudo cargar el 3D' : 'Cargando 3D…'}
                    </span>
                )}
            </div>
            <figcaption className="flex flex-wrap items-center justify-between gap-2">
                <span className="label-mono text-muted">3D · Arrastrá para girarla</span>
                {estado === 'listo' && (
                    <button
                        type="button"
                        onClick={togglePata}
                        className="min-h-9 px-3 rounded-[2px] border border-line text-sm font-medium hover:border-ink transition-colors cursor-pointer"
                    >
                        {abierta ? 'Plegar la pata' : 'Abrir la pata'}
                    </button>
                )}
            </figcaption>
        </figure>
    );
}
