/**
 * Starlink Mini en 3D, armada con formas (sin archivos de modelo).
 * Medidas reales: 298,5 × 259 × 38,5 mm. Unidad de la escena: 1 = 1 cm.
 * Proporciones del dorso, la meseta y la pata tomadas de fotos del producto.
 * Se carga aparte (import dinámico) para no sumar peso a la tienda.
 *
 * Ejes del cuerpo: x = ancho (25,9), y = largo (29,85; y = 0 es el borde que
 * apoya en el piso), z = espesor (frente en z = 0, dorso hacia z negativo).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const W = 25.9;     // ancho
const H = 29.85;    // largo
const T = 1.15;     // espesor del canto (el borde gris)
const TOTAL = 3.85; // espesor total, en la meseta del dorso
const R = 1.1;      // radio de las esquinas
const INSET = 0.7;  // franja plana del dorso antes de que empiece la pirámide

// Meseta del dorso (medida desde el borde que apoya)
const PLAT_X = 4.9;
const PLAT_Y0 = 15.5;
const PLAT_Y1 = 20.3;
// Hueco de la bisagra
const SOCK_X = 2.9;
const SOCK_Y0 = 17.0;
const SOCK_Y1 = 19.7;

// Pata
const LEG = 5.6;
const LEG_W0 = 5.6;
const LEG_W1 = 5.0;
const TILT = THREE.MathUtils.degToRad(22); // inclinación del panel

export interface MiniScene {
    /** Pausa el dibujo (cuando no está en pantalla) */
    setActive(active: boolean): void;
    dispose(): void;
}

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

/** Arma una malla de caras planas (cuadriláteros) con las normales hacia afuera */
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

export function createMiniScene(container: HTMLElement, opts: { autoRotate: boolean }): MiniScene {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 500);

    // Luz de estudio: pareja y suave, como en las fotos de producto
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc4c7ce, 1.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(20, 50, 35);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 });
    key.shadow.radius = 8;
    scene.add(key);
    const rimLight = new THREE.DirectionalLight(0xffffff, 1.3);
    rimLight.position.set(-35, 15, -30);
    scene.add(rimLight);
    // Luz baja desde atrás: el dorso blanco se ve claro como en las fotos, y marca las caras
    const backFill = new THREE.DirectionalLight(0xffffff, 1.4);
    backFill.position.set(18, -6, -40);
    scene.add(backFill);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.14 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Materiales
    const front = new THREE.MeshStandardMaterial({ color: 0xf7f7f8, roughness: 0.38 });
    const back = new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.55, flatShading: true });
    const edge = new THREE.MeshStandardMaterial({ color: 0x55575d, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xc3c7ce, roughness: 0.3, metalness: 0.6 });
    const mats = [front, back, edge, dark, metal];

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
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const b0 = V(-W / 2 + INSET, INSET, zb), b1 = V(W / 2 - INSET, INSET, zb);
    const b2 = V(W / 2 - INSET, H - INSET, zb), b3 = V(-W / 2 + INSET, H - INSET, zb);
    const t0 = V(-PLAT_X, PLAT_Y0, zt), t1 = V(PLAT_X, PLAT_Y0, zt);
    const t2 = V(PLAT_X, PLAT_Y1, zt), t3 = V(-PLAT_X, PLAT_Y1, zt);
    const pyramid = new THREE.Mesh(
        facets([[b0, b1, t1, t0], [b1, b2, t2, t1], [b2, b3, t3, t2], [b3, b0, t0, t3], [t0, t1, t2, t3]], V(0, 0, -1)),
        back,
    );
    pyramid.castShadow = true;
    pyramid.receiveShadow = true;
    pivot.add(pyramid);

    // Hueco de la bisagra (oscuro) y dos tornillos
    const socket = new THREE.Mesh(new THREE.PlaneGeometry(SOCK_X * 2, SOCK_Y1 - SOCK_Y0), dark);
    socket.position.set(0, (SOCK_Y0 + SOCK_Y1) / 2, zt - 0.02);
    socket.rotation.y = Math.PI;
    pivot.add(socket);
    for (const sx of [-4.1, 4.1]) {
        const screw = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), dark);
        screw.rotation.y = Math.PI;
        screw.position.set(sx, SOCK_Y0 + 0.7, zt - 0.02);
        pivot.add(screw);
    }

    // Pata: placa corta y ancha que sale del hueco y apoya hacia el lado alto
    const hinge = new THREE.Group();
    hinge.position.set(0, SOCK_Y0 + 0.4, zt - 0.3);
    pivot.add(hinge);
    const legShape = new THREE.Shape();
    legShape.moveTo(-LEG_W0 / 2, 0);
    legShape.lineTo(LEG_W0 / 2, 0);
    legShape.lineTo(LEG_W1 / 2, LEG);
    legShape.lineTo(-LEG_W1 / 2, LEG);
    legShape.closePath();
    const legGeo = new THREE.ExtrudeGeometry(legShape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
    legGeo.translate(0, 0, -0.15);
    const leg = new THREE.Mesh(legGeo, metal);
    leg.castShadow = true;
    hinge.add(leg);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, LEG_W0 - 0.2, 20), dark);
    barrel.rotation.z = Math.PI / 2;
    hinge.add(barrel);

    // Pose fija: panel inclinado sobre su borde corto y la pata tocando el piso
    pivot.rotation.x = -Math.PI / 2 + TILT;
    pivot.position.y = T * Math.cos(TILT) + 0.02;
    const tmp = new THREE.Vector3();
    const footY = (phi: number) => {
        hinge.rotation.x = -phi;
        pivot.updateMatrixWorld(true);
        return leg.localToWorld(tmp.set(0, LEG, 0)).y;
    };
    // La pata gira desde "pegada al dorso apuntando al lado alto" hacia afuera
    let lo = 0, hi = Math.PI;
    for (let phi = 0.02; phi < Math.PI; phi += 0.02) { if (footY(phi) <= 0) { hi = phi; break; } lo = phi; }
    for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (footY(mid) > 0) lo = mid; else hi = mid; }
    hinge.rotation.x = -hi;
    pivot.updateMatrixWorld(true);

    // Cámara: vista 3/4 desde adelante y un poco arriba (como la primera foto)
    const box = new THREE.Box3().setFromObject(pivot);
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    camera.position.copy(center).add(new THREE.Vector3(0.85, 0.32, 0.42).normalize().multiplyScalar(60));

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
        const dist = (radius * 0.95) / Math.sin(Math.min(halfV, halfH));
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
