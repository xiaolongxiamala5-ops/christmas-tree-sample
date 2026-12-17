/**
 * 入口：按顺序搭好场景，先跑起渲染循环，再去后台加载手势模型。
 */
import { CONFIG, STATE, applyQuality } from './config.js';
import { initScene, renderer, scene, camera, controls, mainGroup, clock } from './scene.js';
import { createTree, createDust, updateStar } from './tree.js';
import { createSnow, updateSnow } from './snow.js';
import { initPhotos, loadInitialPhotos } from './photos.js';
import { updateParticles } from './particle.js';
import { initGestures, stopGestures } from './gestures.js';
import { initUI, hideLoader, setStatus } from './ui.js?v=23';
import { initDemo, isDemoMode, updateDemo } from './demo.js';
import { particleSystem } from './particle.js';
import { applyCustomer } from './customer.js';
import { updateScatter } from './scatter.js';

async function boot() {
    await applyCustomer();
    const tier = applyQuality();
    console.info(
        `[tree] 画质档位：${tier}（装饰物 ${CONFIG.particles.count} / 金尘 ${CONFIG.particles.dustCount} / 雪花 ${CONFIG.particles.snowCount}）` +
        ' · 可用 ?quality=high|medium|low 强制指定'
    );

    // 要在 initUI 之前确定，否则首次引导会盖在演示画面上
    initDemo(pickRandomPhoto);

    initScene();
    // 树身外观由 tree-bg.html（第二套模板的鎏金星光树）提供，这里只挂照片。
    initPhotos();
    initUI();

    // 关键：先让画面动起来再做别的。
    // 旧版本要 await 完 MediaPipe 才调 animate()，模型下载失败就是一片永久黑屏。
    animate();
    hideLoader();

    loadInitialPhotos();

    if (isDemoMode()) return;

    // 等用户看完引导、点了「开始」再请求摄像头，避免权限弹窗和引导层打架
    window.addEventListener('tree:start-gestures', () => {
        setStatus('正在加载手势模型…');
        initGestures().then((ok) => {
            if (ok) return;
            console.info('[tree] 手势不可用，可用下方按钮切换形态、拖拽旋转视角');
        });
    });
    window.addEventListener('tree:stop-gestures', stopGestures);
}

/** 随机挑一张照片作为 FOCUS 目标。 */
function pickRandomPhoto() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO');
    return photos.length ? photos[Math.floor(Math.random() * photos.length)].mesh : null;
}

let lastTreeMode = '';
function syncTreeBg() {
    if (STATE.mode === lastTreeMode) return;
    lastTreeMode = STATE.mode;
    const bg = document.getElementById('tree-bg');
    if (!bg) return;
    if (STATE.mode === 'SCATTER') {
        bg.style.transform = 'scale(1)';
        bg.style.opacity = '0';
        bg.style.filter = 'none';
        try {
            const btn = bg.contentDocument && bg.contentDocument.getElementById('surprise');
            if (btn) btn.click();
        } catch (err) {}
    } else if (STATE.mode === 'FOCUS') {
        bg.style.transform = 'scale(1.08)';
        bg.style.opacity = '0.55';
        bg.style.filter = 'blur(1px)';
    } else {
        bg.style.transform = 'scale(1)';
        bg.style.opacity = '1';
        bg.style.filter = 'none';
    }
}

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.1); // 切回标签页时 dt 会很大，钳一下防止粒子瞬移

    updateDemo(dt, pickRandomPhoto);
    syncTreeBg();
    updateScatter(STATE.mode, dt);
    updateRotation(dt);

    // 必须在 updateParticles 之前刷新：FOCUS 模式要把世界坐标换算回 mainGroup
    // 的局部坐标，而 matrixWorld 默认要等到 render() 才更新 —— 那样用的就是上一帧
    // 的朝向，被选中的照片在树旋转时会跟着飘而不是钉在镜头前。
    mainGroup.updateMatrixWorld(true);

    updateParticles(dt, STATE.mode, STATE.focusTarget);
    updateSnow(dt);
    updateStar();

    controls.update();
    renderer.render(scene, camera);
}

/** 手势散开时由手的位置驱动旋转，否则缓慢自转。 */
function updateRotation(dt) {
    if (STATE.mode === 'SCATTER' && STATE.hand.detected) {
        const targetY = STATE.hand.x * Math.PI * 0.9;
        const targetX = STATE.hand.y * Math.PI * 0.25;
        STATE.rotation.y += (targetY - STATE.rotation.y) * 3.0 * dt;
        STATE.rotation.x += (targetX - STATE.rotation.x) * 3.0 * dt;
    } else if (!STATE.userControllingCamera) {
        const spin = STATE.mode === 'TREE' ? 0.3 : 0.1;
        STATE.rotation.y += spin * dt;
        if (STATE.mode === 'TREE') {
            STATE.rotation.x += (0 - STATE.rotation.x) * 2.0 * dt;
        }
    }

    mainGroup.rotation.y = STATE.rotation.y;
    mainGroup.rotation.x = STATE.rotation.x;
}

boot();
