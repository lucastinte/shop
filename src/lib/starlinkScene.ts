/**
 * Antenas Starlink en 3D, armadas con formas (sin archivos de modelo).
 * Unidad de la escena: 1 = 1 cm. Medidas oficiales; dorso y pata según fotos del producto.
 * Se carga aparte (import dinámico) para no sumar peso a la tienda.
 *
 * Ejes del cuerpo: x = ancho, y = largo (y = 0 es el borde que apoya en el piso),
 * z = espesor (frente en z = 0, dorso hacia z negativo).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/** mini = solo la antena · minix = Mini + Router Mini · carpack = Mini + adaptador 12 V y cable · v4 = Estándar */
export type ModeloAntena = 'mini' | 'minix' | 'carpack' | 'v4';

interface Spec {
    W: number;      // ancho
    H: number;      // largo
    T: number;      // espesor del canto (borde gris)
    TOTAL: number;  // espesor total, en la meseta del dorso
    R: number;      // radio de las esquinas
    INSET: number;  // franja plana del dorso antes de la pirámide
    plat: { x: number; y0: number; y1: number }; // meseta del dorso
    tilt: number;   // inclinación del panel (grados)
}

const SPECS: Record<'mini' | 'v4', Spec> = {
    // Starlink Mini: 298,5 × 259 × 38,5 mm
    mini: { W: 25.9, H: 29.85, T: 1.15, TOTAL: 3.85, R: 1.1, INSET: 0.7, plat: { x: 4.9, y0: 15.5, y1: 20.3 }, tilt: 20 },
    // Starlink Estándar (V4): 594 × 383 × 39,7 mm
    v4: { W: 38.3, H: 59.4, T: 1.4, TOTAL: 3.97, R: 1.0, INSET: 0.9, plat: { x: 3.2, y0: 31.0, y1: 36.5 }, tilt: 27 },
};

export interface StarlinkScene {
    /** Pausa el dibujo (cuando no está en pantalla) */
    setActive(active: boolean): void;
    dispose(): void;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function roundedRect(w: number, h: number, r: number, cy: number) {
    const s = new THREE.Shape();
    const x = -w / 2, y = cy - h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
}

/** Malla de caras planas (cuadriláteros) con las normales hacia afuera */
function facets(quads: THREE.Vector3[][], outward: THREE.Vector3) {
    const pos: number[] = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
    for (const q of quads) {
        for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
            const p0 = q[i], p1 = q[j], p2 = q[k];
            n.crossVectors(a.subVectors(p1, p0), b.subVectors(p2, p0));
            const tri = n.dot(outward) >= 0 ? [p0, p1, p2] : [p0, p2, p1];
            for (const p of tri) pos.push(p.x, p.y, p.z);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
}

/** Polígono convexo achicado hacia adentro una distancia d (para marcos) */
function insetPolygon(pts: THREE.Vector2[], d: number) {
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; area += p.x * q.y - q.x * p.y; }
    const sign = area > 0 ? 1 : -1; // CCW: el interior queda a la izquierda
    const lines = pts.map((p, i) => {
        const q = pts[(i + 1) % n];
        const dir = q.clone().sub(p).normalize();
        const nrm = new THREE.Vector2(-dir.y, dir.x).multiplyScalar(sign * d);
        return { p: p.clone().add(nrm), dir };
    });
    return lines.map((l, i) => {
        const m = lines[(i + n - 1) % n];
        // m.p + s*m.dir = l.p + t*l.dir
        const det = m.dir.x * -l.dir.y - m.dir.y * -l.dir.x;
        const rx = l.p.x - m.p.x, ry = l.p.y - m.p.y;
        const s = (rx * -l.dir.y - ry * -l.dir.x) / det;
        return m.p.clone().add(m.dir.clone().multiplyScalar(s));
    });
}

export function createStarlinkScene(container: HTMLElement, modelo: ModeloAntena, opts: { autoRotate: boolean }): StarlinkScene {
    const S = SPECS[modelo === 'v4' ? 'v4' : 'mini'];
    const { W, H, T, TOTAL, R, INSET } = S;
    const TILT = THREE.MathUtils.degToRad(S.tilt);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 800);

    // Luz de estudio: pareja y suave, como en las fotos de producto
    const L = Math.max(W, H) / 30; // escala de luces y sombras según el tamaño
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc4c7ce, 1.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(20 * L, 50 * L, 35 * L);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -32 * L, right: 32 * L, top: 32 * L, bottom: -32 * L, far: 200 * L });
    key.shadow.radius = 8;
    scene.add(key);
    const rimLight = new THREE.DirectionalLight(0xffffff, 1.3);
    rimLight.position.set(-35, 15, -30);
    scene.add(rimLight);
    // Luz baja desde atrás: el dorso blanco se ve claro y se marcan las caras
    const backFill = new THREE.DirectionalLight(0xffffff, 1.4);
    backFill.position.set(18, -6, -40);
    scene.add(backFill);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.14 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Materiales
    const front = new THREE.MeshStandardMaterial({ color: 0xf7f7f8, roughness: 0.38 });
    const back = new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.55, flatShading: true });
    const edge = new THREE.MeshStandardMaterial({ color: 0x55575d, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.8 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0xe9ebee, roughness: 0.35, metalness: 0.25 });
    const hingeMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd3, roughness: 0.3, metalness: 0.5 });
    const mats: THREE.Material[] = [front, back, edge, dark, legMat, hingeMat];

    const pivot = new THREE.Group(); // eje en el borde que apoya
    scene.add(pivot);

    // Canto: frente blanco, lados grises
    const bevel = 0.22;
    const rimGeo = new THREE.ExtrudeGeometry(roundedRect(W - bevel * 2, H - bevel * 2, R, H / 2), {
        depth: T - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10,
    });
    rimGeo.translate(0, 0, -(T - bevel));
    const rimMesh = new THREE.Mesh(rimGeo, [front, edge]);
    rimMesh.castShadow = true;
    pivot.add(rimMesh);
    // Tapa trasera blanca (el filete blanco que se ve abajo del canto)
    const backCap = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(W - 0.05, H - 0.05, R, H / 2), 10), back);
    backCap.position.z = -T - 0.005;
    backCap.rotation.y = Math.PI;
    pivot.add(backCap);

    // Dorso: pirámide baja de 4 caras planas hasta la meseta
    const zb = -T - 0.01, zt = -TOTAL;
    const { x: PX, y0: PY0, y1: PY1 } = S.plat;
    const b0 = V(-W / 2 + INSET, INSET, zb), b1 = V(W / 2 - INSET, INSET, zb);
    const b2 = V(W / 2 - INSET, H - INSET, zb), b3 = V(-W / 2 + INSET, H - INSET, zb);
    const t0 = V(-PX, PY0, zt), t1 = V(PX, PY0, zt), t2 = V(PX, PY1, zt), t3 = V(-PX, PY1, zt);
    const pyramid = new THREE.Mesh(
        facets([[b0, b1, t1, t0], [b1, b2, t2, t1], [b2, b3, t3, t2], [b3, b0, t0, t3], [t0, t1, t2, t3]], V(0, 0, -1)),
        back,
    );
    pyramid.castShadow = true;
    pyramid.receiveShadow = true;
    pivot.add(pyramid);

    // Pose fija: panel inclinado sobre su borde corto
    pivot.rotation.x = -Math.PI / 2 + TILT;
    pivot.position.y = T * Math.cos(TILT) + 0.02;
    pivot.updateMatrixWorld(true);

    if (modelo === 'v4') buildV4Stand();
    else buildMiniLeg();
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x6b6e75 });
    const accMat = new THREE.MeshStandardMaterial({ color: 0x45474d, roughness: 0.6 });   // adaptador y cable
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x5c5f66, roughness: 0.95 }); // abrojo
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd9dce1, roughness: 0.2, metalness: 0.9 });
    mats.push(lineMat, accMat, strapMat, chrome);
    const extras: THREE.Object3D[] = [];
    if (modelo === 'minix') extras.push(buildRouterMini());
    if (modelo === 'v4') extras.push(buildRouter3());
    if (modelo === 'carpack') extras.push(buildCarAdapter(), buildCableCoil());

    /**
     * Mini Car Adapter 12 V: gris oscuro, parado sobre su base ancha (cono), con el cuerpo
     * del enchufe más angosto, la punta de metal y los dos contactos a los costados.
     */
    function buildCarAdapter() {
        const g = new THREE.Group();
        const profile = [
            [0, 0], [2.3, 0], [2.35, 0.15], [1.95, 3.1], [1.85, 3.25], // base
            [1.15, 3.35], [1.12, 4.2], [1.02, 7.0], [0.85, 7.6], [0.45, 7.8], [0, 7.8], // cuerpo
        ].map(([x, y]) => new THREE.Vector2(x, y));
        const bodyGeo = new THREE.LatheGeometry(profile, 48);
        const adapter = new THREE.Mesh(bodyGeo, accMat);
        adapter.castShadow = true;
        g.add(adapter);
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.7, 20), chrome);
        tip.position.y = 8.1;
        g.add(tip);
        for (const side of [-1, 1]) {
            const spring = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.2, 0.55), chrome);
            spring.position.set(side * 1.12, 5.4, 0);
            g.add(spring);
        }
        g.userData.place = [-W / 2 - 6, 22, 0.6];
        return g;
    }

    /**
     * Cable USB‑C de 15 m enrollado (como en la foto: vueltas apiladas y un poco ovaladas),
     * el abrojo que abraza el rollo y los dos extremos saliendo por arriba: la ficha USB‑C
     * (alargada, con la punta de metal y una lucecita) y el conector redondo (anillos de
     * goma y la punta de metal).
     */
    function buildCableCoil() {
        const g = new THREE.Group();
        const TUBE = 0.42, R = 5.2, OVAL = 0.78, TURNS = 7, STEP = TUBE * 1.75;
        for (let i = 0; i < TURNS; i++) {
            const loop = new THREE.Mesh(new THREE.TorusGeometry(R + (i % 2) * 0.12, TUBE, 14, 72), accMat);
            loop.rotation.x = Math.PI / 2;
            loop.scale.set(1, OVAL, 1);
            loop.position.y = TUBE + i * STEP;
            loop.castShadow = true;
            g.add(loop);
        }
        const top = TUBE + (TURNS - 1) * STEP + TUBE;

        // Abrojo: banda que abraza el rollo en un costado
        const band = new THREE.Shape([
            new THREE.Vector2(R - TUBE - 0.25, -0.05), new THREE.Vector2(R + TUBE + 0.25, -0.05),
            new THREE.Vector2(R + TUBE + 0.25, top + 0.25), new THREE.Vector2(R - TUBE - 0.25, top + 0.25),
        ]);
        band.holes.push(new THREE.Path([
            new THREE.Vector2(R - TUBE, 0), new THREE.Vector2(R + TUBE, 0),
            new THREE.Vector2(R + TUBE, top), new THREE.Vector2(R - TUBE, top),
        ]));
        const strapGeo = new THREE.ExtrudeGeometry(band, { depth: 2.6, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
        strapGeo.translate(0, 0, -1.3);
        const strap = new THREE.Mesh(strapGeo, strapMat);
        strap.castShadow = true;
        g.add(strap);

        // Extremos: un tramo de cable que sube del rollo hasta cada ficha
        const tail = (from: THREE.Vector3, mid: THREE.Vector3, to: THREE.Vector3) => {
            const curve = new THREE.CatmullRomCurve3([from, mid, to]);
            const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, TUBE * 0.92, 12), accMat);
            m.castShadow = true;
            g.add(m);
        };
        const ya = top + 0.55;
        // Ficha USB‑C: cuerpo alargado y chato, punta de metal y lucecita
        const cGroup = new THREE.Group();
        cGroup.position.set(-1.4, ya, -1.3);
        cGroup.rotation.set(0, 0.35, 0.12);
        g.add(cGroup);
        const cBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 3.6, 6, 16), accMat);
        cBody.rotation.z = Math.PI / 2;
        cBody.scale.set(1, 1, 0.62);
        cBody.castShadow = true;
        cGroup.add(cBody);
        const cTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.62, 4, 12), chrome);
        cTip.rotation.z = Math.PI / 2;
        cTip.scale.set(1, 1, 0.45);
        cTip.position.x = -2.55;
        cGroup.add(cTip);
        const cLed = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), new THREE.MeshBasicMaterial({ color: 0x9aa0a8 }));
        cLed.position.set(-0.6, 0.33, 0);
        cGroup.add(cLed);
        tail(V(R * 0.2, top - TUBE, -R * OVAL + 0.2), V(1.2, ya - 0.2, -2.6), cGroup.position.clone().add(V(2.2, 0, -0.6)));

        // Conector redondo: anillos de goma, cuerpo y punta de metal
        const bGroup = new THREE.Group();
        bGroup.position.set(-0.6, ya + 0.1, 0.9);
        bGroup.rotation.set(0, -0.2, 0.08);
        g.add(bGroup);
        const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 2.2, 20), accMat);
        bBody.rotation.z = Math.PI / 2;
        bBody.castShadow = true;
        bGroup.add(bBody);
        for (let i = 0; i < 4; i++) {
            const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.16, 24), accMat);
            rib.rotation.z = Math.PI / 2;
            rib.position.x = 0.5 + i * 0.36;
            bGroup.add(rib);
        }
        const bMetal = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 20), chrome);
        bMetal.rotation.z = Math.PI / 2;
        bMetal.position.x = -1.65;
        bGroup.add(bMetal);
        const bHole = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), dark);
        bHole.rotation.y = -Math.PI / 2;
        bHole.position.x = -2.26;
        bGroup.add(bHole);
        tail(V(R * 0.35, top - TUBE, R * OVAL - 0.3), V(2.4, ya - 0.1, 1.8), bGroup.position.clone().add(V(2.2, 0, 0.3)));

        g.userData.place = [-W / 2 - 7, 6, 0.2];
        return g;
    }

    /** Sólido cerrado a partir de caras planas (polígonos convexos), con normales hacia afuera */
    function solid(faces: THREE.Vector3[][], center: THREE.Vector3, mat: THREE.Material) {
        const pos: number[] = [];
        const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
        for (const f of faces) for (let i = 1; i < f.length - 1; i++) {
            const p0 = f[0], p1 = f[i], p2 = f[i + 1];
            n.crossVectors(e1.subVectors(p1, p0), e2.subVectors(p2, p0));
            m.copy(p0).add(p1).add(p2).divideScalar(3).sub(center);
            for (const pt of n.dot(m) >= 0 ? [p0, p1, p2] : [p0, p2, p1]) pos.push(pt.x, pt.y, pt.z);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
    }

    /** Logo de los routers: dos círculos finos (uno corrido), punto al centro y dos puntitos */
    function addLogo(parent: THREE.Object3D, cx: number, cy: number, k: number) {
        const ring = (r: number, dx: number) => {
            const m = new THREE.Mesh(new THREE.RingGeometry((r - 0.05) * k, r * k, 64), lineMat);
            m.position.set(cx + dx * k, cy, 0.01);
            parent.add(m);
        };
        ring(1.95, 0);
        ring(1.5, -0.25);
        for (const [y, r] of [[0, 0.14], [1.95, 0.08], [-1.95, 0.08]]) {
            const dot = new THREE.Mesh(new THREE.CircleGeometry(r * k, 16), lineMat);
            dot.position.set(cx, cy + y * k, 0.012);
            parent.add(dot);
        }
    }

    /**
     * Router 3 de la V4: placa apaisada (26 × 10,5 × 3,6 cm) parada sobre el lado largo.
     * Frente plano con el logo; atrás los costados biselados y abajo tres huecos oscuros
     * con las conexiones.
     */
    function buildRouter3() {
        const RW = 26, RH = 10.5, RD = 3.6, CH = 1.8; // CH: bisel de los costados de atrás
        const g = new THREE.Group();
        const body = new THREE.Group();
        body.rotation.x = THREE.MathUtils.degToRad(-4);
        body.position.set(0, 0, 0.3);
        g.add(body);
        const f0 = V(-RW / 2, 0, 0), f1 = V(RW / 2, 0, 0), f2 = V(RW / 2, RH, 0), f3 = V(-RW / 2, RH, 0);
        const k0 = V(-RW / 2 + CH, 0, -RD), k1 = V(RW / 2 - CH, 0, -RD), k2 = V(RW / 2 - CH, RH, -RD), k3 = V(-RW / 2 + CH, RH, -RD);
        const c = V(0, RH / 2, -RD / 2);
        const faces = [[f0, f1, f2, f3], [k0, k1, k2, k3], [f1, k1, k2, f2], [f0, f3, k3, k0], [f3, f2, k2, k3], [f0, k0, k1, f1]];
        // Cada cara con su normal hacia afuera (desde el centro)
        const pos: number[] = [];
        const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
        for (const q of faces) for (const [i, j, kk] of [[0, 1, 2], [0, 2, 3]]) {
            const p0 = q[i], p1 = q[j], p2 = q[kk];
            n.crossVectors(e1.subVectors(p1, p0), e2.subVectors(p2, p0));
            m.copy(p0).add(p1).add(p2).divideScalar(3).sub(c);
            for (const pt of n.dot(m) >= 0 ? [p0, p1, p2] : [p0, p2, p1]) pos.push(pt.x, pt.y, pt.z);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        const shell = new THREE.Mesh(geo, back);
        shell.castShadow = true;
        body.add(shell);
        addLogo(body, 0, RH * 0.55, 1.35);
        // Conexiones atrás: tres paneles oscuros abajo (DC · 2 × LAN · alimentación)
        for (const [x, w] of [[-4.2, 3.2], [0, 4.2], [4.2, 3.2]]) {
            const port = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.6), dark);
            port.rotation.y = Math.PI;
            port.position.set(x * 1.05, 1.5, -RD - 0.02);
            body.add(port);
        }
        return g;
    }

    /**
     * Router Mini (Mini X): placa blanca vertical de 13 × 8,2 cm que de costado es una cuña
     * (fina arriba, gruesa abajo). Frente plano con el logo y la luz; atrás las esquinas
     * de abajo cortadas en diagonal y un panel oscuro con el enchufe y dos puertos de red.
     * Se para sobre una chapa doblada que va por el piso hacia atrás y sube en la punta.
     */
    function buildRouterMini() {
        const RW = 8.2, RH = 13, D0 = 3.0, D1 = 1.0, CUT = 1.3, CUT_H = RH * 0.32;
        const g = new THREE.Group();
        const body = new THREE.Group();
        body.position.set(0, 0.28, 0);
        g.add(body);
        const zBack = (y: number) => -(D0 - (D0 - D1) * (y / RH));
        // Frente (rectángulo) y dorso (hexágono con las esquinas de abajo cortadas)
        const fBL = V(-RW / 2, 0, 0), fBR = V(RW / 2, 0, 0), fTR = V(RW / 2, RH, 0), fTL = V(-RW / 2, RH, 0);
        const bx = RW / 2 - 0.35;
        const bTL = V(-bx, RH, zBack(RH)), bTR = V(bx, RH, zBack(RH));
        const bR = V(bx, CUT_H, zBack(CUT_H)), bL = V(-bx, CUT_H, zBack(CUT_H));
        const bBR = V(bx - CUT, 0, zBack(0)), bBL = V(-bx + CUT, 0, zBack(0));
        const faces = [
            [fBL, fBR, fTR, fTL],             // frente
            [bTL, bTR, bR, bBR, bBL, bL],     // dorso
            [fTL, fTR, bTR, bTL],             // arriba
            [fBL, bBL, bBR, fBR],             // abajo
            [fTR, fBR, bR, bTR], [fBR, bBR, bR],   // costado derecho + bisel
            [fTL, bTL, bL, fBL], [fBL, bL, bBL],   // costado izquierdo + bisel
        ];
        body.add(solid(faces, V(0, RH / 2, -D0 / 2), back));
        addLogo(body, 0, RH * 0.6, 1);
        const led = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        led.position.set(-RW / 2 + 1.1, 1.3, 0.012);
        body.add(led);

        // Panel de conexiones en el dorso inclinado: enchufe redondo y dos puertos de red
        const slope = Math.atan((D0 - D1) / RH);
        const panel = new THREE.Group();
        panel.position.set(0, 1.25, zBack(1.25) - 0.015);
        panel.rotation.set(slope, Math.PI, 0);
        body.add(panel);
        const pBg = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.7), new THREE.MeshStandardMaterial({ color: 0xe4e6ea, roughness: 0.7 }));
        panel.add(pBg);
        const jackRim = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), dark);
        jackRim.position.set(-1.9, 0, 0.005);
        panel.add(jackRim);
        const jack = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), chrome);
        jack.position.set(-1.9, 0, 0.01);
        panel.add(jack);
        for (const x of [0, 1.6]) {
            const rj = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.0), dark);
            rj.position.set(x, -0.05, 0.005);
            panel.add(rj);
        }

        // Pie de chapa (según la foto de la pieza suelta): base plana en el piso con una
        // ventana grande y las esquinas de atrás cortadas; el router se para en el borde de
        // adelante, sostenido por una pestaña; atrás la chapa sube en una lengüeta en
        // trapecio, apenas inclinada, con dos agujeros.
        const PW = RW + 0.6, TH = 0.18, FRONT = 0.5, BACK = 7.6, CH = 1.2;
        const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
        // En el dibujo: x = ancho, y = hacia atrás (y = −z del mundo)
        const baseShape = new THREE.Shape([
            V2(-PW / 2, -FRONT), V2(PW / 2, -FRONT), V2(PW / 2, BACK - CH), V2(PW / 2 - CH, BACK),
            V2(-PW / 2 + CH, BACK), V2(-PW / 2, BACK - CH),
        ]);
        baseShape.holes.push(new THREE.Path([
            V2(-PW / 2 + 0.85, 1.1), V2(PW / 2 - 0.85, 1.1), V2(PW / 2 - 0.85, BACK - CH - 0.2),
            V2(PW / 2 - CH - 0.55, BACK - 0.85), V2(-PW / 2 + CH + 0.55, BACK - 0.85), V2(-PW / 2 + 0.85, BACK - CH - 0.2),
        ]));
        const baseGeo = new THREE.ExtrudeGeometry(baseShape, { depth: TH, bevelEnabled: false });
        const base = new THREE.Mesh(baseGeo, hingeMat);
        base.rotation.x = -Math.PI / 2; // queda en el piso; el espesor apunta hacia arriba
        base.castShadow = true;
        base.receiveShadow = true;
        g.add(base);
        // Pestaña que sostiene el router por detrás
        const clip = new THREE.Mesh(new THREE.BoxGeometry(RW * 0.55, 1.3, TH), hingeMat);
        clip.position.set(0, 0.65, -D0 - 0.15);
        clip.castShadow = true;
        g.add(clip);
        // Lengüeta de atrás en trapecio, con dos agujeros
        const TW0 = PW - CH * 2, TW1 = TW0 - 1.0, TAB = 2.4;
        const tabShape = new THREE.Shape([V2(-TW0 / 2, 0), V2(TW0 / 2, 0), V2(TW1 / 2, TAB), V2(-TW1 / 2, TAB)]);
        for (const x of [-TW1 / 2 + 0.75, TW1 / 2 - 0.75]) {
            const h = new THREE.Path();
            h.absarc(x, TAB - 0.75, 0.3, 0, Math.PI * 2, false);
            tabShape.holes.push(h);
        }
        const tab = new THREE.Mesh(new THREE.ExtrudeGeometry(tabShape, { depth: TH, bevelEnabled: false, curveSegments: 16 }), hingeMat);
        tab.position.set(0, 0, -BACK);
        tab.rotation.x = THREE.MathUtils.degToRad(-14); // apenas inclinada hacia atrás
        tab.castShadow = true;
        g.add(tab);
        return g;
    }

    /**
     * Pata con bisagra (Mini y V4): placa en trapecio, más ancha en la punta que apoya,
     * con una ventana. Plegada queda pegada al dorso apuntando al lado alto; abierta gira
     * hacia afuera hasta que la punta toca el piso.
     */
    function buildHingedLeg(o: {
        hingeY: number; hingeZ: number; len: number; w0: number; w1: number; t: number; bar: number;
        screws: 'bisagra' | 'pie'; barrel: number;
    }) {
        const hinge = new THREE.Group();
        hinge.position.set(0, o.hingeY, o.hingeZ);
        pivot.add(hinge);
        const outer = [new THREE.Vector2(-o.w0 / 2, 0), new THREE.Vector2(o.w0 / 2, 0), new THREE.Vector2(o.w1 / 2, o.len), new THREE.Vector2(-o.w1 / 2, o.len)];
        const legShape = new THREE.Shape(outer);
        legShape.holes.push(new THREE.Path(insetPolygon(outer, o.bar)));
        const legGeo = new THREE.ExtrudeGeometry(legShape, { depth: o.t, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
        legGeo.translate(0, 0, -o.t / 2);
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.castShadow = true;
        leg.receiveShadow = true;
        hinge.add(leg);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(o.barrel, o.barrel, o.w0 + 0.4, 24), hingeMat);
        barrel.rotation.z = Math.PI / 2;
        hinge.add(barrel);
        const r = o.bar * 0.22;
        const spots = o.screws === 'bisagra'
            ? [[-(o.w0 / 2 - o.bar / 2), o.bar * 0.65], [o.w0 / 2 - o.bar / 2, o.bar * 0.65]]
            : [[-(o.w1 / 2 - o.bar * 0.75), o.len - o.bar / 2], [o.w1 / 2 - o.bar * 0.75, o.len - o.bar / 2]];
        for (const [x, y] of spots) {
            const screw = new THREE.Mesh(new THREE.CircleGeometry(r, 18), dark);
            screw.position.set(x, y, -o.t / 2 - 0.1);
            screw.rotation.y = Math.PI;
            hinge.add(screw);
        }
        const tmp = new THREE.Vector3();
        const footY = (phi: number) => {
            hinge.rotation.x = -phi;
            pivot.updateMatrixWorld(true);
            return leg.localToWorld(tmp.set(0, o.len, o.t / 2)).y;
        };
        let lo = 0, hi = Math.PI;
        for (let phi = 0.02; phi < Math.PI; phi += 0.02) { if (footY(phi) <= 0) { hi = phi; break; } lo = phi; }
        for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (footY(mid) > 0) lo = mid; else hi = mid; }
        hinge.rotation.x = -hi;
        pivot.updateMatrixWorld(true);
    }

    /** Mini: hueco oscuro en el dorso y la pata chica con los tornillos cerca de la bisagra */
    function buildMiniLeg() {
        const SOCK_X = 2.9, SOCK_Y0 = 17.0, SOCK_Y1 = 19.7;
        const socket = new THREE.Mesh(new THREE.PlaneGeometry(SOCK_X * 2, SOCK_Y1 - SOCK_Y0), dark);
        socket.position.set(0, (SOCK_Y0 + SOCK_Y1) / 2, zt - 0.02);
        socket.rotation.y = Math.PI;
        pivot.add(socket);
        buildHingedLeg({ hingeY: SOCK_Y0 + 0.5, hingeZ: zt - 0.55, len: 5.4, w0: 6.6, w1: 8.8, t: 0.45, bar: 1.15, screws: 'bisagra', barrel: 0.55 });
    }

    /**
     * V4: bloque que sobresale del dorso y, desde su punta del lado bajo, la misma pata
     * con bisagra que la Mini pero más grande, con los tornillos en la barra que apoya.
     */
    function buildV4Stand() {
        const MOUNT = 2.4, BW = 7.4; // cuánto sobresale el bloque y su ancho
        const len = PY1 - PY0 + 1.2;
        const mount = new THREE.Mesh(new THREE.BoxGeometry(BW, len, MOUNT), hingeMat);
        mount.position.set(0, (PY0 + PY1) / 2, zt - MOUNT / 2 + 0.05);
        mount.castShadow = true;
        pivot.add(mount);
        // Perno de la bisagra (el círculo oscuro a los costados del bloque)
        for (const side of [-1, 1]) {
            const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.1, 24), dark);
            pin.rotation.z = Math.PI / 2;
            pin.position.set(side * (BW / 2 + 0.05), PY0 + 0.4, zt - MOUNT + 0.6);
            pivot.add(pin);
        }
        buildHingedLeg({ hingeY: PY0 + 0.4, hingeZ: zt - MOUNT + 0.6, len: 12, w0: 8, w1: 11.5, t: 0.8, bar: 1.5, screws: 'pie', barrel: 0.75 });
    }

    // Router a la izquierda de la antena, mirando a la cámara (como en la foto del kit)
    for (const e of extras) {
        const place = e.userData.place as [number, number, number] | undefined;
        if (place) { e.position.set(place[0], 0, place[1]); e.rotation.y = place[2]; }
        else if (modelo === 'v4') { e.position.set(-W / 2 - 14, 0, 16); e.rotation.y = 0.75; }
        else { e.position.set(-W / 2 - 9, 0, 9); e.rotation.y = 0.75; }
        scene.add(e);
    }

    // Cámara: vista 3/4 desde adelante y un poco arriba
    const box = new THREE.Box3().setFromObject(pivot);
    for (const e of extras) box.union(new THREE.Box3().setFromObject(e));
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    camera.position.copy(center).add(new THREE.Vector3(0.85, 0.32, 0.42).normalize().multiplyScalar(radius * 3));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.enableZoom = false; // la ruedita/pellizco sigue moviendo la página
    controls.minPolarAngle = THREE.MathUtils.degToRad(10);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(92);
    controls.autoRotate = opts.autoRotate;
    controls.autoRotateSpeed = 1.2;
    renderer.domElement.style.touchAction = 'pan-y'; // en el celular, deslizar vertical mueve la página
    controls.addEventListener('start', () => { controls.autoRotate = false; });

    const resize = () => {
        const w = container.clientWidth, h = container.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        camera.aspect = w / h;
        const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
        const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
        const dist = (radius * 0.8) / Math.sin(Math.min(halfV, halfH));
        const dir = camera.position.clone().sub(controls.target).normalize();
        camera.position.copy(controls.target).add(dir.multiplyScalar(dist));
        camera.updateProjectionMatrix();
        controls.update();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    let active = true;
    let raf = 0;
    const loop = () => {
        raf = 0;
        if (!active) return;
        controls.update();
        renderer.render(scene, camera);
        raf = requestAnimationFrame(loop);
    };
    loop();

    return {
        setActive(a) {
            if (a === active) return;
            active = a;
            if (a && !raf) loop();
        },
        dispose() {
            active = false;
            if (raf) cancelAnimationFrame(raf);
            ro.disconnect();
            controls.dispose();
            scene.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
            mats.forEach(m => m.dispose());
            renderer.dispose();
            renderer.domElement.remove();
        },
    };
}
