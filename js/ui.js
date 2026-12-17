/**
 * 界面：加载遮罩、上传按钮、首次引导、保存图片、快捷键、状态条。
 */
import { STATE } from './config.js';
import { saveImage } from './capture.js';
import { isDemoMode } from './demo.js';
import { particleSystem } from './particle.js';
import { toggleMusic } from './music.js';

const SEEN_KEY = 'grand-luxury-tree:onboarded';

let statusEl = null;
let debugEl = null;
let onboardingEl = null;

export function initUI() {
    statusEl = document.getElementById('status-info');
    debugEl = document.getElementById('debug-info');
    onboardingEl = document.getElementById('onboarding');

    document.getElementById('save-btn').addEventListener('click', onSave);
    document.getElementById('menu-btn')?.addEventListener('click', () => document.getElementById('controls-wrapper')?.classList.toggle('folded'));
    document.getElementById('theme-btn').addEventListener('click', cycleTheme);
    document.getElementById('music-btn').addEventListener('click', async (e) => {
        e.currentTarget.textContent = (await toggleMusic()) ? '♪ 音乐开' : '♪ 音乐';
    });
    document.getElementById('mode-tree').addEventListener('click', () => setMode('TREE'));
    document.getElementById('mode-scatter').addEventListener('click', () => setMode('SCATTER'));
    document.getElementById('mode-focus').addEventListener('click', focusNextPhoto);
    document.getElementById('help-btn').addEventListener('click', () => toggleOnboarding(true));
    document.getElementById('onboarding-close').addEventListener('click', () => toggleOnboarding(false));

    window.addEventListener('keydown', onKeyDown);

    if (!isDemoMode() && !hasSeenOnboarding()) toggleOnboarding(true);
    // 手势模型有 17MB，改为用户点「开启手势」才加载，省流量也少弹权限
    let gestureOn = false;
    document.getElementById('gesture-btn').addEventListener('click', (e) => {
        gestureOn = !gestureOn;
        e.currentTarget.textContent = gestureOn ? '✋ 关闭手势' : '✋ 开启手势';
        window.dispatchEvent(new Event(gestureOn ? 'tree:start-gestures' : 'tree:stop-gestures'));
    });
}

/* ---------- 触屏兜底按钮 ---------- */

function setMode(mode) {
    STATE.mode = mode;
    STATE.focusTarget = null;
    setStatus(mode === 'TREE' ? '聚成树' : '散开 · 星云');
}

let focusIndex = -1;
/** 每点一次「看照片」轮换下一张，而不是随机，避免连点同一张。 */
function focusNextPhoto() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO');
    if (!photos.length) {
        setStatus('照片还在加载…');
        return;
    }
    focusIndex = (focusIndex + 1) % photos.length;
    STATE.mode = 'FOCUS';
    STATE.focusTarget = photos[focusIndex].mesh;
    setStatus(`看照片 ${focusIndex + 1} / ${photos.length}`);
}

/* ---------- 首次引导 ---------- */

function hasSeenOnboarding() {
    // 隐私模式下 localStorage 会直接抛异常，读不到就当没看过，无伤大雅
    try {
        return localStorage.getItem(SEEN_KEY) === '1';
    } catch {
        return false;
    }
}

function toggleOnboarding(show) {
    if (!onboardingEl) return;
    onboardingEl.hidden = !show;

    if (show) return;
    try {
        localStorage.setItem(SEEN_KEY, '1');
    } catch {
        // 存不下就算了，下次再弹一遍也不是什么大问题
    }
}

/* ---------- 保存图片 ---------- */

async function onSave(e) {
    const btn = e.currentTarget;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Saving…';

    try {
        const ok = await saveImage();
        btn.textContent = ok ? '已保存' : '保存失败';
    } catch (err) {
        console.error('[tree] 保存图片失败', err);
        btn.textContent = '保存失败';
    }

    setTimeout(() => {
        btn.textContent = label;
        btn.disabled = false;
    }, 1600);
}

/* ---------- 快捷键 ---------- */

function onKeyDown(e) {
    // 在输入框里打字时不触发快捷键
    if (e.target instanceof HTMLInputElement) return;
    // 放过一切组合键：Cmd/Ctrl+S 是「保存网页」，不该把树炸开；
    // Cmd+H 是 macOS 的隐藏窗口，Ctrl+D 是加书签，都不该被我们截胡。
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // 演示模式接管了形态切换，按键掺和进来只会打架
    if (isDemoMode()) return;

    if (e.key === 'Escape') {
        toggleOnboarding(false);
        return;
    }

    switch (e.key.toLowerCase()) {
        case 'h':
            // 隐藏全部 UI，方便截图 / 录屏当壁纸
            document.body.classList.toggle('ui-hidden-all');
            break;
        case 'd':
            // 手势调试数值默认藏起来，需要调阈值时按 D 打开
            document.body.classList.toggle('debug-visible');
            break;
        case 't':
            STATE.mode = 'TREE';
            STATE.focusTarget = null;
            break;
        case 's':
            STATE.mode = 'SCATTER';
            STATE.focusTarget = null;
            break;
    }
}

/* ---------- 状态显示 ---------- */

/** 面向用户的一行提示。 */
export function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
}

/** 手势原始数值，只有按过 D 才可见。 */
export function setDebug(text) {
    if (debugEl) debugEl.textContent = text;
}

export function hideLoader() {
    const loader = document.getElementById('loader');
    if (!loader) return;
    loader.style.opacity = '0';
    setTimeout(() => loader.remove(), 800);
}

/* ---------- 主题色切换（客户自己点着玩） ---------- */
const THEME_ORDER = [
    ['midnight-gold', '午夜金'],
    ['evergreen', '常青绿'],
    ['velvet', '酒红'],
    ['rose', '玫瑰粉'],
];
async function cycleTheme(e) {
    const current = document.body.dataset.theme || 'midnight-gold';
    const idx = THEME_ORDER.findIndex(([key]) => key === current);
    const [key, label] = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    const [{ THEMES }, { setTreeTheme }, { setFrameColor }, { scene }] = await Promise.all([
        import('./customer.js'), import('./tree.js'), import('./photos.js'), import('./scene.js'),
    ]);
    const colors = THEMES[key];
    setFrameColor(colors.champagneGold);
    const sceneMap = { 'midnight-gold': 1, 'evergreen': 2, 'velvet': 0, 'rose': 5 };
    try {
        const bg = document.getElementById('tree-bg');
        const tile = bg && bg.contentDocument && bg.contentDocument.querySelector(`[data-scene="${sceneMap[key]}"]`);
        if (tile) tile.click();
    } catch (err) {}
    document.body.style.backgroundColor = `#${colors.bg.toString(16).padStart(6, '0')}`;
    document.body.dataset.theme = key;
    e.currentTarget.textContent = `🎨 ${label}`;
    setStatus(`主题：${label}`);
}

/* ---------- 加价项：信 / 信封 / 提问 ---------- */
document.getElementById('letter-btn')?.addEventListener('click', () => {
    document.getElementById('letter-layer').hidden = false;
});
let introPlayed=false;
function playIntroParticles(){
    if(introPlayed) return; introPlayed=true; document.body.classList.add('intro-wait');
    const c=document.getElementById('intro-particles'); if(!c) return;
    c.hidden=false; c.width=innerWidth; c.height=innerHeight;
    const ctx=c.getContext('2d'); const cx=innerWidth/2, baseY=innerHeight*0.84, topY=innerHeight*0.18;
    const maxHalf=0.34*Math.min(innerWidth,540);
    const pts=[];
    for(let i=0;i<1600;i++){
        const t=Math.random(); const arm=i%3;
        pts.push({t,arm,jit:(Math.random()-0.5)*0.35,r:0.7+Math.random()*1.6});
    }
    const start=performance.now(), DUR=4200;
    (function anim(now){
        const p=Math.min((now-start)/DUR,1);
        ctx.clearRect(0,0,c.width,c.height);
        const reveal=Math.min(p*1.15,1);
        for(const q of pts){
            if(q.t>reveal) continue;
            const y=baseY-(baseY-topY)*q.t;
            const half=maxHalf*(1-q.t*0.94);
            const ang=q.t*Math.PI*2*4.5+q.arm*(Math.PI*2/3)+q.jit+p*0.6;
            const x=cx+Math.cos(ang)*half;
            const depth=0.45+0.55*(Math.sin(ang)*0.5+0.5);
            ctx.globalAlpha=depth*(p>0.88?1-(p-0.88)/0.12:1);
            ctx.fillStyle='#ffe3a3'; ctx.shadowColor='#ffcf7a'; ctx.shadowBlur=7;
            ctx.beginPath(); ctx.arc(x,y,q.r*depth+0.4,0,7); ctx.fill();
        }
        ctx.shadowBlur=0;
        if(p<1) requestAnimationFrame(anim);
        else { c.hidden=true; document.body.classList.remove('intro-wait'); }
    })(start);
}
document.getElementById('letter-close')?.addEventListener('click', () => {
    document.getElementById('letter-layer').hidden = true; playIntroParticles();
});
function maybeShowQuestion() {
    const q = document.getElementById('question-layer');
    if (q?.dataset.pending) { q.hidden = false; delete q.dataset.pending; }
}
document.getElementById('letter-x')?.addEventListener('click', () => {
    document.getElementById('letter-layer').hidden = true; playIntroParticles();
});
document.getElementById('envelope-open')?.addEventListener('click', () => {
    document.body.classList.add('intro-wait'); document.querySelector('.envelope-card')?.classList.add('opening');
    setTimeout(() => {
        document.getElementById('envelope-layer').hidden = true;
        document.getElementById('letter-layer').hidden = false;
    }, 1150);
    maybeShowQuestion();
});
document.getElementById('onboarding-close')?.addEventListener('click', () => {
    if (document.getElementById('envelope-layer')?.hidden) maybeShowQuestion();
});
document.getElementById('question-yes')?.addEventListener('click', (e) => {
    document.getElementById('question-result').textContent =
        document.getElementById('question-layer').dataset.yesText || '太好了 ❤';
    e.currentTarget.disabled = true;
    setTimeout(() => { document.getElementById('question-layer').hidden = true; }, 1800);
});
document.getElementById('question-no')?.addEventListener('click', (e) => {
    e.currentTarget.textContent = '再想想嘛 🥺';
});
