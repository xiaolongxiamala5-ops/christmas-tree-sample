import * as THREE from 'three';
import { mainGroup } from './scene.js';
import { CONFIG } from './config.js';

let points = null;
let base = null;
let target = null;
let progress = 0;

function build() {
    const count = 6000;
    const { treeHeight, treeRadius } = CONFIG.particles;
    base = new Float32Array(count * 3);
    target = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [new THREE.Color(0xffd777), new THREE.Color(0xfff3d6), new THREE.Color(0xff9ec7), new THREE.Color(0xffffff)];
    for (let i = 0; i < count; i++) {
        const t = Math.pow(Math.random(), 0.8);
        const angle = Math.random() * Math.PI * 2;
        const radius = (treeRadius * (1 - t) * 0.92 + 0.4) * (0.55 + Math.random() * 0.45);
        base[i * 3] = Math.cos(angle) * radius;
        base[i * 3 + 1] = -treeHeight / 2 + t * treeHeight;
        base[i * 3 + 2] = Math.sin(angle) * radius;
        const a2 = Math.random() * Math.PI * 2;
        const r2 = 14 + Math.random() * 18;
        target[i * 3] = Math.cos(a2) * r2;
        target[i * 3 + 1] = (Math.random() - 0.5) * 30;
        target[i * 3 + 2] = Math.sin(a2) * r2 * 0.6;
        const c = palette[Math.floor(Math.random() * palette.length)];
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({ size: 0.32, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    points = new THREE.Points(geo, mat);
    points.visible = false;
    mainGroup.add(points);
}

export function updateScatter(mode, dt) {
    if (!points) build();
    const goal = mode === 'SCATTER' ? 1 : 0;
    progress += (goal - progress) * Math.min(1, dt * 2.2);
    if (progress < 0.01 && goal === 0) { points.visible = false; return; }
    points.visible = true;
    const pos = points.geometry.attributes.position.array;
    const e = progress * progress * (3 - 2 * progress);
    for (let i = 0; i < pos.length; i++) pos[i] = base[i] + (target[i] - base[i]) * e;
    points.geometry.attributes.position.needsUpdate = true;
    points.material.opacity = Math.min(1, progress * 1.6);
}
