/**
 * Starlink Mini en 3D, armada con formas (sin archivos de modelo).
 * Medidas reales: 298,5 × 259 × 38,5 mm. Unidad de la escena: 1 = 1 cm.
 * Se carga aparte (import dinámico) para no sumar peso a la tienda.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const W = 25.9;   // ancho
const H = 29.85;  // alto (lado largo)
const D = 2.6;    // espesor del canto (el relieve de atrás completa los 38,5 mm)
const R = 1.6;    // radio de las esquinas
const LEG = 14;   // largo de la pata
const HINGE_Y = 16.5; // altura de la bisagra medida desde el borde de abajo
const OPEN_TILT = THREE.MathUtils.degToRad(26); // inclinación con la pata abierta

export interface MiniScene {
    /** true = pata abierta (parada), false = acostada */
    setOpen(open: boolean): void;
    /** Pausa el dibujo (cuando no está en pantalla) */
    setActive(active: boolean): void;
    dispose(): void;
}

function roundedRect(w: number, h: number, r: number) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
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
    const camera = new THREE.PerspectiveCamera(32, 1, 1, 500);
    camera.position.set(38, 30, 52);

    // Luces
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9bcc4, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(25, 45, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
    sun.shadow.radius = 6;
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.6);
    fill.position.set(-30, 10, -20);
    scene.add(fill);

    // Piso: solo recibe la sombra
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.18 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Materiales
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.42, metalness: 0 });
    const backWhite = new THREE.MeshStandardMaterial({ color: 0xeceef1, roughness: 0.6 });
    const edgeGrey = new THREE.MeshStandardMaterial({ color: 0x4b4d53, roughness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.7 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0xa9adb5, roughness: 0.35, metalness: 0.55 });

    // Todo el cuerpo cuelga de "pivot", con el eje en el borde de abajo (y = 0)
    const pivot = new THREE.Group();
    scene.add(pivot);
    const body = new THREE.Group();
    body.position.y = H / 2;
    pivot.add(body);

    // Panel: tapas blancas (frente y dorso) + canto gris
    const bevel = 0.35;
    const panelGeo = new THREE.ExtrudeGeometry(roundedRect(W - bevel * 2, H - bevel * 2, R), {
        depth: D - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10,
    });
    panelGeo.translate(0, 0, -(D - bevel * 2) / 2); // centrado en z: frente en +D/2
    const panel = new THREE.Mesh(panelGeo, [white, edgeGrey]);
    panel.castShadow = true;
    panel.receiveShadow = true;
    body.add(panel);

    // Filete blanco fino en el canto de atrás (como en las fotos)
    const lipGeo = new THREE.ExtrudeGeometry(roundedRect(W - 0.1, H - 0.1, R), { depth: 0.25, bevelEnabled: false, curveSegments: 10 });
    const lip = new THREE.Mesh(lipGeo, white);
    lip.position.z = -D / 2 - 0.05;
    body.add(lip);

    // Dorso: relieve en forma de trapecio que baja desde la bisagra
    const backZ = -D / 2 - 0.05;
    const hingeYLocal = HINGE_Y - H / 2;
    const trap = new THREE.Shape();
    trap.moveTo(-W / 2 + 1.2, -H / 2 + 0.8);
    trap.lineTo(W / 2 - 1.2, -H / 2 + 0.8);
    trap.lineTo(5.2, hingeYLocal + 2.6);
    trap.lineTo(-5.2, hingeYLocal + 2.6);
    trap.closePath();
    const trapGeo = new THREE.ExtrudeGeometry(trap, {
        depth: 0.7, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.6, bevelSegments: 2,
    });
    const trapMesh = new THREE.Mesh(trapGeo, backWhite);
    trapMesh.rotation.y = Math.PI; // que crezca hacia atrás
    trapMesh.position.z = backZ;
    trapMesh.castShadow = true;
    body.add(trapMesh);
    const backSurface = backZ - 0.7 - 0.35;

    // Hueco de la bisagra + dos tornillos
    const socket = new THREE.Mesh(new THREE.BoxGeometry(7.4, 2.6, 0.1), dark);
    socket.position.set(0, hingeYLocal, backSurface - 0.02);
    body.add(socket);
    for (const sx of [-5.2, 5.2]) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 16), dark);
        screw.rotation.x = Math.PI / 2;
        screw.position.set(sx, hingeYLocal + 0.6, backSurface - 0.03);
        body.add(screw);
    }
    // LED abajo a la izquierda (visto desde atrás)
    const led = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9fd8ff, emissiveIntensity: 0.8 }));
    led.rotation.x = Math.PI / 2;
    led.position.set(W / 2 - 3, -H / 2 + 3, backZ - 0.03);
    body.add(led);

    // Pata: placa metálica que gira en la bisagra
    const hinge = new THREE.Group();
    hinge.position.set(0, hingeYLocal, backSurface - 0.35);
    body.add(hinge);
    const legShape = new THREE.Shape();
    legShape.moveTo(-3.4, 0);
    legShape.lineTo(3.4, 0);
    legShape.lineTo(2.4, -LEG);
    legShape.lineTo(-2.4, -LEG);
    legShape.closePath();
    const legGeo = new THREE.ExtrudeGeometry(legShape, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 1 });
    legGeo.translate(0, 0, -0.225);
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.castShadow = true;
    hinge.add(leg);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 7, 20), legMat);
    barrel.rotation.z = Math.PI / 2;
    hinge.add(barrel);

    // Pose: inclinación del panel y ángulo de la pata para que apoye en el piso
    const tmp = new THREE.Vector3();
    let tilt = OPEN_TILT;
    let target = OPEN_TILT;

    const backDepth = -(backSurface - 0.35) + 0.4; // del centro del panel a lo más bajo del dorso
    const footY = (phi: number) => {
        hinge.rotation.x = phi;
        pivot.updateMatrixWorld(true);
        return leg.localToWorld(tmp.set(0, -LEG, 0)).y;
    };
    function applyPose() {
        pivot.rotation.x = -Math.PI / 2 + tilt;
        pivot.position.y = backDepth * Math.cos(tilt) + 0.05;
        // La pata se abre desde plegada hasta que la punta toca el piso
        const STEP = 0.05;
        let phi = 0;
        if (footY(0) > 0.1) {
            let prev = 0;
            for (phi = STEP; phi < Math.PI; phi += STEP) {
                if (footY(phi) <= 0.1) break;
                prev = phi;
            }
            let lo = prev, hi = Math.min(phi, Math.PI);
            for (let k = 0; k < 20; k++) { const mid = (lo + hi) / 2; if (footY(mid) > 0.1) lo = mid; else hi = mid; }
            phi = hi;
        }
        hinge.rotation.x = phi;
    }
    applyPose();

    const box = new THREE.Box3().setFromObject(pivot);
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    camera.position.copy(center).add(new THREE.Vector3(0.62, 0.45, 0.64).normalize().multiplyScalar(60));
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.enableZoom = false; // la ruedita/pellizco sigue moviendo la página
    controls.minPolarAngle = THREE.MathUtils.degToRad(15);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(88);
    controls.autoRotate = opts.autoRotate;
    controls.autoRotateSpeed = 1.4;
    controls.update();
    // En el celular: deslizar de costado gira, deslizar vertical mueve la página
    renderer.domElement.style.touchAction = 'pan-y';
    controls.addEventListener('start', () => { controls.autoRotate = false; });

    const resize = () => {
        const w = container.clientWidth, h = container.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        camera.aspect = w / h;
        // En tarjetas angostas se aleja un poco para que entre entera
        const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
        const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
        const dist = (radius * 0.98) / Math.sin(Math.min(halfV, halfH));
        const dir = camera.position.clone().sub(controls.target).normalize();
        camera.position.copy(controls.target).add(dir.multiplyScalar(dist));
        camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    let active = true;
    let raf = 0;
    const loop = () => {
        raf = 0;
        if (!active) return;
        if (Math.abs(target - tilt) > 0.001) {
            tilt += (target - tilt) * 0.12;
            applyPose();
        }
        controls.update();
        renderer.render(scene, camera);
        raf = requestAnimationFrame(loop);
    };
    loop();

    return {
        setOpen(open) { target = open ? OPEN_TILT : 0; },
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
            scene.traverse(o => {
                const m = o as THREE.Mesh;
                if (m.geometry) m.geometry.dispose();
            });
            [white, backWhite, edgeGrey, dark, legMat].forEach(m => m.dispose());
            renderer.dispose();
            renderer.domElement.remove();
        },
    };
}
