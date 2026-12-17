/**
 * 树身：装饰物（方块 / 球 / 拐杖糖）、顶端的星星、悬浮金尘。
 *
 * 装饰物和金尘全部走 InstancedMesh：同一种「几何体 + 材质」的组合只提交一次
 * draw call。合起来 3500 个粒子从 3500 次 draw call 降到 6 次，
 * 这是中低端设备能跑满帧的关键。
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup, camera, clock, scene } from './scene.js';
import { Particle, particleSystem, registerInstancedMesh } from './particle.js';
import { createCaneTexture } from './utils.js';

let star = null;
let themeMats = null;

export function createTree() {
    star = createStar();
    mainGroup.add(star);
    createGarland();
    createGlow();
    createParticleTree();
    createFireworks();
}

/** 按权重把 total 个名额分配给各种装饰物。 */
function rollKinds(kinds, total) {
    const counts = new Array(kinds.length).fill(0);

    for (let i = 0; i < total; i++) {
        let r = Math.random();
        let k = 0;
        while (k < kinds.length - 1 && (r -= kinds[k].weight) >= 0) k++;
        counts[k]++;
    }

    return counts;
}

function makeInstancedMesh(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 粒子散开后会远超初始包围球，交给 GPU 画就好，不值得每帧重算
    mesh.frustumCulled = false;
    mainGroup.add(mesh);
    return registerInstancedMesh(mesh);
}

/**
 * 让星星始终正对镜头。
 *
 * 星星是一个沿 Z 轴挤出的扁平五角星，而整棵树是持续自转的 —— 每转过 90°
 * 就会看到它的侧面，变成一块没有形状的金片。做成 billboard 之后，
 * 无论树怎么转、用户怎么拖动视角，星星都保持完整的五角形。
 */
export function updateStar() {
    if (particleTreeMat) {
        particleTreeMat.opacity = 0.82 + 0.18 * Math.sin(clock.elapsedTime * 2.2);
    }
    if (particleTreePoints && particleBase) {
        const pos = particleTreePoints.geometry.attributes.position.array;
        const { treeHeight } = CONFIG.particles;
        // 喷泉下落：粒子沿树身缓缓往下流，到底部回到顶部循环。
        // 用高度比例 t 计算，x/z 按锥面半径同步缩放，避免粒子跳到树顶外圈。
        const flow = (clock.elapsedTime * 0.12) % 1;
        for (let i = 0; i < particlePhase.length; i++) {
            const tBase = particleBase[i * 3 + 1] / treeHeight + 0.5; // 0 底部 → 1 顶部
            const drop = (particlePhase[i] + flow) % 1;
            let t = tBase - drop * 0.35;
            if (t < 0) t += 1;
            const scale = (1 - t) / Math.max(1 - tBase, 0.05);
            pos[i * 3] = particleBase[i * 3] * scale;
            pos[i * 3 + 1] = (t - 0.5) * treeHeight;
            pos[i * 3 + 2] = particleBase[i * 3 + 2] * scale;
        }
        particleTreePoints.geometry.attributes.position.needsUpdate = true;
    }
    if (particleTreePoints) {
        const target = STATE.mode === 'SCATTER' ? 1.9 : 1;
        const cur = particleTreePoints.scale.x;
        particleTreePoints.scale.setScalar(cur + (target - cur) * 0.045);
    }
    updateFireworks(clock.elapsedTime);
    if (!star) return;

    star.lookAt(camera.position);

    // 轻微的明暗呼吸，让树顶不至于死板
    star.material.emissiveIntensity = 1.0 + 0.35 * Math.sin(clock.elapsedTime * 1.6);
}

function createStar() {
    const shape = new THREE.Shape();
    const points = 5;
    const outerRadius = 1.5;
    const innerRadius = 0.7;

    for (let i = 0; i < points * 2; i++) {
        const angle = (i * Math.PI) / points + Math.PI / 2;
        const r = i % 2 === 0 ? outerRadius : innerRadius;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.4,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 2,
    });
    geometry.center();

    const material = new THREE.MeshStandardMaterial({
        color: 0xffdd88,
        emissive: 0xffaa00, emissiveIntensity: 1.0,
        metalness: 1.0, roughness: 0,
    });

    const star = new THREE.Mesh(geometry, material);
    star.position.set(0, CONFIG.particles.treeHeight / 2 + 1.2, 0);
    return star;
}

/** 悬浮的金色尘埃，只在「散开」状态下可见。 */
export function createDust() {
    const count = CONFIG.particles.dustCount;
    if (!count) return;

    const geometry = new THREE.TetrahedronGeometry(0.08, 0);
    const material = new THREE.MeshBasicMaterial({ color: 0xffeebb, transparent: true, opacity: 0.8 });
    const instanced = makeInstancedMesh(geometry, material, count);

    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.5 + Math.random());
        particleSystem.push(new Particle(holder, 'DUST', true, { mesh: instanced, index: i }));
    }
}

/** 页面上点「换颜色」时实时换树身配色，不用重新部署。 */
export function setTreeTheme(colors) {
    if (!themeMats) return;
    themeMats.gold.color.set(colors.champagneGold);
    themeMats.green.color.set(colors.deepGreen);
    themeMats.red.color.set(colors.accentRed);
}

/** 螺旋金色灯带：绕树身的发光珠串，别人家款式最出片的就是这条线。 */
function createGarland() {
    const turns = 5;
    const points = 420;
    const positions = new Float32Array(points * 3);
    const { treeHeight, treeRadius } = CONFIG.particles;
    for (let i = 0; i < points; i++) {
        const t = i / (points - 1);
        const angle = t * turns * Math.PI * 2;
        const radius = treeRadius * (1 - t) * 0.92 + 0.4;
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = -treeHeight / 2 + t * treeHeight;
        positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 64;
    const dctx = dot.getContext('2d');
    const dgrad = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    dgrad.addColorStop(0, 'rgba(255,240,200,1)');
    dgrad.addColorStop(0.4, 'rgba(255,220,150,0.8)');
    dgrad.addColorStop(1, 'rgba(255,210,120,0)');
    dctx.fillStyle = dgrad;
    dctx.fillRect(0, 0, 64, 64);
    const material = new THREE.PointsMaterial({
        color: 0xffe9a8, size: 0.85, transparent: true, opacity: 0.85,
        map: new THREE.CanvasTexture(dot),
        blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const garland = new THREE.Points(geometry, material);
    garland.frustumCulled = false;
    mainGroup.add(garland);
    const lineMat = new THREE.LineBasicMaterial({
        color: 0xcfe8ff, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const line = new THREE.Line(geometry, lineMat);
    line.frustumCulled = false;
    line.scale.set(1.18, 1, 1.18);
    mainGroup.add(line);
}

/** 树后暖光光晕，让树从纯黑背景里浮出来。 */
function createGlow() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255, 214, 130, 0.45)');
    grad.addColorStop(0.5, 'rgba(255, 190, 90, 0.15)');
    grad.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(canvas),
        blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sprite.scale.set(42, 42, 1);
    sprite.position.set(0, 1, -6);
    mainGroup.add(sprite);
}

let particleTreeMat = null;
let particleTreePoints = null;
let particleBase = null;
let particlePhase = null;

/**
 * 粒子光效树身：数千个发光小点按锥体分布填满树身，
 * 这是别人家树看起来饱满、光效多的关键；方块和球只作点缀。
 */
function createParticleTree() {
    const count = 7000;
    const { treeHeight, treeRadius } = CONFIG.particles;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
        new THREE.Color(0xffd966), // 金
        new THREE.Color(0xfff3c4), // 暖白
        new THREE.Color(0x2e8b57), // 绿
        new THREE.Color(0xff6b6b), // 红
        new THREE.Color(0xffb347), // 橙金
    ];
    const weights = [0.42, 0.28, 0.18, 0.05, 0.07];
    for (let i = 0; i < count; i++) {
        const t = Math.pow(Math.random(), 0.85); // 0 底部 → 1 顶部
        const radius = treeRadius * (1 - t) * Math.sqrt(Math.random()) * 0.98;
        const angle = Math.random() * Math.PI * 2;
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = -treeHeight / 2 + t * treeHeight;
        positions[i * 3 + 2] = Math.sin(angle) * radius;
        let r = Math.random(); let k = 0;
        while (k < weights.length - 1 && (r -= weights[k]) >= 0) k++;
        const c = palette[k];
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 64;
    const dctx = dot.getContext('2d');
    const dgrad = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    dgrad.addColorStop(0, 'rgba(255,255,255,1)');
    dgrad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    dgrad.addColorStop(1, 'rgba(255,255,255,0)');
    dctx.fillStyle = dgrad;
    dctx.fillRect(0, 0, 64, 64);
    particleTreeMat = new THREE.PointsMaterial({
        size: 0.42, vertexColors: true, transparent: true, opacity: 0.9,
        map: new THREE.CanvasTexture(dot),
        blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geometry, particleTreeMat);
    points.frustumCulled = false;
    particleTreePoints = points;
    particleBase = positions.slice();
    particlePhase = new Float32Array(count);
    for (let i = 0; i < count; i++) particlePhase[i] = Math.random();
    mainGroup.add(points);
}

/* ---------- 烟花（点灯仪式感，学函馆点灯款） ---------- */
const fireworks = [];
function createFireworks() {
    const dot = document.createElement('canvas');
    dot.width = dot.height = 64;
    const dctx = dot.getContext('2d');
    const dgrad = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    dgrad.addColorStop(0, 'rgba(255,255,255,1)');
    dgrad.addColorStop(1, 'rgba(255,255,255,0)');
    dctx.fillStyle = dgrad;
    dctx.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(dot);
    const colors = [0xffd966, 0xff9ecb, 0x9fd8ff];
    for (let b = 0; b < 3; b++) {
        const count = 220;
        const dirs = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const speed = 4.5 + Math.random() * 3.5;
            dirs[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
            dirs[i * 3 + 1] = Math.cos(phi) * speed;
            dirs[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        const material = new THREE.PointsMaterial({
            color: colors[b], size: 0.5, transparent: true, opacity: 0,
            map: texture, blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        points.position.set((b - 1) * 17, 10 + b * 3, -12);
        scene.add(points);
        fireworks.push({ points, dirs, offset: b * 1.7, period: 5.2 });
    }
}
function updateFireworks(time) {
    for (const fw of fireworks) {
        const t = ((time + fw.offset) % fw.period) / fw.period;
        const life = Math.min(t / 0.32, 1);
        const pos = fw.points.geometry.attributes.position.array;
        for (let i = 0; i < fw.dirs.length; i += 3) {
            pos[i] = fw.dirs[i] * life;
            pos[i + 1] = fw.dirs[i + 1] * life - 2.2 * life * life;
            pos[i + 2] = fw.dirs[i + 2] * life;
        }
        fw.points.geometry.attributes.position.needsUpdate = true;
        fw.points.material.opacity = life < 1 ? 0.9 * (1 - life * 0.6) : 0;
    }
}
