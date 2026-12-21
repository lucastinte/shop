import { useEffect, useRef, useState } from 'react';
import type { ModeloAntena, StarlinkScene } from '../lib/starlinkScene';

const NOMBRE: Record<ModeloAntena, string> = { mini: 'Starlink Mini', minix: 'Starlink Mini X con su Router Mini', carpack: 'Starlink Mini con adaptador de 12 V y cable', v4: 'Starlink Estándar V4 con su router' };

/** Visor 3D de una antena Starlink. Carga three.js recién cuando se ve en pantalla. */
export default function Antena3D({ modelo }: { modelo: ModeloAntena }) {
    const boxRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<StarlinkScene | null>(null);
    const [estado, setEstado] = useState<'esperando' | 'listo' | 'error'>('esperando');

    useEffect(() => {
        const box = boxRef.current;
        if (!box) return;
        let cancelado = false;
        let creando = false;

        const crear = () => {
            if (creando) return;
            creando = true;
            const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
            import('../lib/starlinkScene')
                .then(({ createStarlinkScene }) => {
                    if (cancelado) return;
                    sceneRef.current = createStarlinkScene(box, modelo, { autoRotate: !reduce });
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
    }, [modelo]);

    return (
        <figure className="flex flex-col gap-2">
            <div
                ref={boxRef}
                className="relative w-full aspect-[4/3] rounded-[2px] overflow-hidden bg-gradient-to-b from-sunken to-surface cursor-grab active:cursor-grabbing"
                aria-label={`Antena ${NOMBRE[modelo]} en 3D. Arrastrá de costado para girarla.`}
                role="img"
            >
                {estado !== 'listo' && (
                    <span className="absolute inset-0 flex items-center justify-center label-mono text-muted">
                        {estado === 'error' ? 'No se pudo cargar el 3D' : 'Cargando 3D…'}
                    </span>
                )}
            </div>
            <figcaption className="label-mono text-muted">3D · Arrastrá para girarla</figcaption>
        </figure>
    );
}
