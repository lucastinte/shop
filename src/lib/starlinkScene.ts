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

    /** Cable USB‑C de 15 m enrollado: vueltas apiladas, abrojo y las dos puntas arriba */
    function buildCableCoil() {
        const g = new THREE.Group();
        const TUBE = 0.42;
        for (let i = 0; i < 6; i++) {
            const loop = new THREE.Mesh(new THREE.TorusGeometry(5.2 + (i % 2) * 0.15, TUBE, 14, 64), accMat);
            loop.rotation.x = Math.PI / 2;
            loop.scale.set(1, 0.78, 1); // un poco ovalado
            loop.position.y = TUBE + i * TUBE * 1.75;
            loop.castShadow = true;
            g.add(loop);
        }
        const top = TUBE + 5 * TUBE * 1.75 + TUBE;
        const strap = new THREE.Mesh(new THREE.BoxGeometry(2.4, top + 0.3, 1.4), strapMat);
        strap.position.set(5.3, (top + 0.3) / 2, 0);
        g.add(strap);
        // Puntas: USB‑C y conector redondo apoyados arriba del rollo
        const plugC = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 0.9), accMat);
        plugC.position.set(-1.2, top + 0.2, -0.9);
        plugC.rotation.y = 0.3;
        g.add(plugC);
        const plugBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 3.2, 20), accMat);
        plugBarrel.rotation.z = Math.PI / 2;
        plugBarrel.rotation.y = 0.15;
        plugBarrel.position.set(-0.9, top + 0.35, 0.6);
        g.add(plugBarrel);
        g.userData.place = [-W / 2 - 7, 6, 0.2];
        return g;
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
     * Router Mini: placa blanca vertical (13 × 8,2 × 1,5 cm) con el logo de círculos
     * y una luz abajo a la izquierda, sobre un pie de chapa doblado en "L" hacia atrás.
     */
    function buildRouterMini() {
        const RW = 8.2, RH = 13, RD = 1.5;
        const g = new THREE.Group();
        const body = new THREE.Group();
        body.rotation.x = THREE.MathUtils.degToRad(-8); // apenas reclinado
        body.position.set(0, 0.35, 0.6);
        g.add(body);
        const shellGeo = new THREE.ExtrudeGeometry(roundedRect(RW - 0.4, RH - 0.4, 0.55, RH / 2), {
            depth: RD - 0.4, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 3, curveSegments: 10,
        });
        shellGeo.translate(0, 0, -(RD - 0.2));
        const shell = new THREE.Mesh(shellGeo, front);
        shell.castShadow = true;
        body.add(shell);
        addLogo(body, 0, RH * 0.6, 1);
        const led = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        led.position.set(-RW / 2 + 1.1, 1.3, 0.012);
        body.add(led);
        // Pie: chapa en "L" que sale de abajo hacia atrás y sube un poco al final
        const plate = (w: number, len: number) => new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, len), hingeMat);
        const foot = plate(RW * 0.82, 6.5);
        foot.position.set(0, 0.11, -2.6);
        foot.castShadow = true;
        g.add(foot);
        const tab = plate(RW * 0.82, 1.6);
        tab.rotation.x = THREE.MathUtils.degToRad(-55);
        tab.position.set(0, 0.7, -6.15);
        g.add(tab);
        return g;
    }

    /** Mini: placa en trapecio con ventana y bisagra redonda; apoya hacia el lado alto */
    function buildMiniLeg() {
        const SOCK_X = 2.9, SOCK_Y0 = 17.0, SOCK_Y1 = 19.7;
        const LEG = 5.4, LEG_W0 = 6.6, LEG_W1 = 8.8, LEG_T = 0.45;
        const WIN_W0 = 3.2, WIN_W1 = 4.4, WIN_Y0 = 2.0, WIN_Y1 = 4.0;

        const socket = new THREE.Mesh(new THREE.PlaneGeometry(SOCK_X * 2, SOCK_Y1 - SOCK_Y0), dark);
        socket.position.set(0, (SOCK_Y0 + SOCK_Y1) / 2, zt - 0.02);
        socket.rotation.y = Math.PI;
        pivot.add(socket);

        const hinge = new THREE.Group();
        hinge.position.set(0, SOCK_Y0 + 0.5, zt - 0.55);
        pivot.add(hinge);
        const legShape = new THREE.Shape();
        legShape.moveTo(-LEG_W0 / 2, 0);
        legShape.lineTo(LEG_W0 / 2, 0);
        legShape.lineTo(LEG_W1 / 2, LEG);
        legShape.lineTo(-LEG_W1 / 2, LEG);
        legShape.closePath();
        const win = new THREE.Path();
        win.moveTo(-WIN_W0 / 2, WIN_Y0);
        win.lineTo(-WIN_W1 / 2, WIN_Y1);
        win.lineTo(WIN_W1 / 2, WIN_Y1);
        win.lineTo(WIN_W0 / 2, WIN_Y0);
        win.closePath();
        legShape.holes.push(win);
        const legGeo = new THREE.ExtrudeGeometry(legShape, { depth: LEG_T, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
        legGeo.translate(0, 0, -LEG_T / 2);
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.castShadow = true;
        leg.receiveShadow = true;
        hinge.add(leg);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, LEG_W0 + 0.4, 24), hingeMat);
        barrel.rotation.z = Math.PI / 2;
        hinge.add(barrel);
        for (const sx of [-1, 1]) {
            const screw = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18), dark);
            screw.position.set(sx * (LEG_W0 / 2 - 0.75), 0.95, -LEG_T / 2 - 0.1);
            screw.rotation.y = Math.PI;
            hinge.add(screw);
        }
        // La pata se abre hasta que la punta toca el piso
        const tmp = new THREE.Vector3();
        const footY = (phi: number) => {
            hinge.rotation.x = -phi;
            pivot.updateMatrixWorld(true);
            return leg.localToWorld(tmp.set(0, LEG, LEG_T / 2)).y;
        };
        let lo = 0, hi = Math.PI;
        for (let phi = 0.02; phi < Math.PI; phi += 0.02) { if (footY(phi) <= 0) { hi = phi; break; } lo = phi; }
        for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (footY(mid) > 0) lo = mid; else hi = mid; }
        hinge.rotation.x = -hi;
        pivot.updateMatrixWorld(true);
    }

    /**
     * V4: pie en forma de marco trapezoidal hueco, parado en el plano de la inclinación.
     * Arriba encastra en el dorso; abajo apoya con una barra en el piso; las patas se
     * abren hacia el lado alto.
     */
    function buildV4Stand() {
        const DEPTH = 3.6;  // ancho del marco (en x)
        const BAR = 1.5;    // grosor de las barras del marco
        const yA = PY1 - 0.6, yB = PY0 + 0.6; // encastre: A del lado alto, B del lado bajo

        // Encastre redondo en la meseta
        const port = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28), dark);
        port.rotation.y = Math.PI;
        port.position.set(0, (PY0 + PY1) / 2, zt - 0.02);
        pivot.add(port);

        // Bloque del encastre: sale del dorso hacia abajo, con un perno redondo al costado
        const MOUNT = 2.6; // cuánto sobresale del dorso
        const nrm = V(0, 0, -1).transformDirection(pivot.matrixWorld); // normal del dorso (hacia afuera)
        const A0 = pivot.localToWorld(V(0, yA, zt)), B0 = pivot.localToWorld(V(0, yB, zt));
        const mount = new THREE.Mesh(new THREE.BoxGeometry(DEPTH + 0.6, MOUNT, A0.distanceTo(B0) + 1.6), hingeMat);
        mount.position.copy(A0.clone().add(B0).multiplyScalar(0.5)).add(nrm.clone().multiplyScalar(MOUNT / 2));
        mount.up.copy(nrm); // alto del bloque = normal del dorso; largo = a lo largo del panel
        mount.lookAt(mount.position.clone().add(A0.clone().sub(B0)));
        mount.castShadow = true;
        scene.add(mount);
        for (const side of [-1, 1]) {
            const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24), dark);
            pin.rotation.z = Math.PI / 2;
            pin.position.copy(mount.position).add(nrm.clone().multiplyScalar(MOUNT * 0.2));
            pin.position.x = side * (DEPTH / 2 + 0.36);
            scene.add(pin);
        }

        // El marco arranca abajo del bloque
        const A = A0.clone().add(nrm.clone().multiplyScalar(MOUNT - 0.3));
        const B = B0.clone().add(nrm.clone().multiplyScalar(MOUNT - 0.3));
        // En 2D: u = hacia el lado alto (−z del mundo), v = altura.
        // Las dos patas se inclinan hacia el lado alto: la de atrás más, la de adelante menos.
        const a = new THREE.Vector2(-A.z, A.y), b = new THREE.Vector2(-B.z, B.y);
        const c = new THREE.Vector2(a.x + a.y * 0.34, 0); // pie del lado alto
        const d = new THREE.Vector2(b.x + b.y * 0.17, 0); // pie del lado bajo
        const outer = [b, d, c, a];
        const inner = insetPolygon(outer, BAR);

        const shape = new THREE.Shape(outer);
        shape.holes.push(new THREE.Path(inner));
        const geo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 2 });
        geo.translate(0, 0, -DEPTH / 2);
        const frame = new THREE.Mesh(geo, legMat);
        frame.rotation.y = Math.PI / 2; // x del dibujo → −z del mundo; espesor → x
        frame.castShadow = true;
        frame.receiveShadow = true;
        scene.add(frame);

        // Tornillos en los dos pies (a los costados del marco)
        for (const p of [c, d]) {
            const toward = p === c ? -1 : 1;
            for (const side of [-1, 1]) {
                const screw = new THREE.Mesh(new THREE.CircleGeometry(0.35, 18), dark);
                screw.position.set(side * (DEPTH / 2 + 0.16), 0.9, -(p.x + toward * 1.0));
                screw.rotation.y = side * Math.PI / 2;
                scene.add(screw);
            }
        }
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
