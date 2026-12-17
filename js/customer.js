import { setCustomMusic } from './music.js';
/**
 * 客户定制信息：每单只改 customer.json，其余代码不动。
 * 字段：title 标题 / names 名字 / message 祝福语 /
 *       theme 主题（midnight-gold 午夜金 | evergreen 常青绿 | velvet 酒红 | rose 玫瑰粉）/
 *       passcode 4 位口令（空字符串 = 不启用）/ since 相识日期 YYYY-MM-DD（空 = 不显示天数）
 * 照片放 images/ 并列进 images/manifest.json。
 */
import { CONFIG } from './config.js';

export const THEMES = {
    'midnight-gold': { bg: 0x050d1a, fog: 0x050d1a, champagneGold: 0xffd966, deepGreen: 0x0a3d24, accentRed: 0xb22222 },
    'evergreen':     { bg: 0x04120c, fog: 0x04120c, champagneGold: 0xf2c14e, deepGreen: 0x0a3d24, accentRed: 0xb22222 },
    'velvet':        { bg: 0x160509, fog: 0x160509, champagneGold: 0xffc98a, deepGreen: 0x2a0a12, accentRed: 0xd43d5a },
    'rose':          { bg: 0x0d0612, fog: 0x0d0612, champagneGold: 0xffc2d4, deepGreen: 0x2a1230, accentRed: 0xff5c8a },
};

export async function applyCustomer() {
    let data = null;
    try {
        const res = await fetch('./customer.json', { cache: 'no-cache' });
        if (res.ok) data = await res.json();
    } catch {
        // 读不到就用默认文案与主题，不影响树本身
    }
    if (!data) return;

    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
    const names = typeof data.names === 'string' ? data.names.trim() : '';
    const message = typeof data.message === 'string' ? data.message.trim() : '';

    if (title) {
        document.getElementById('main-title').textContent = title;
        document.title = `${title} · 3D 手势圣诞树`;
    }
    document.getElementById('customer-names').textContent = names;
    document.getElementById('customer-message').textContent = message;

    const theme = THEMES[data.theme];
    if (theme) {
        document.body.dataset.theme = data.theme;
        Object.assign(CONFIG.colors, theme);
        document.body.style.backgroundColor = `#${theme.bg.toString(16).padStart(6, '0')}`;
    }

    if (data.letter && (data.letter.body || data.letter.to)) {
        document.getElementById('letter-btn').hidden = false;
        document.getElementById('letter-to').textContent = data.letter.to || '';
        document.getElementById('letter-body').textContent = data.letter.body || '';
        document.getElementById('letter-from').textContent = data.letter.from || '';
    }
    if (data.music) setCustomMusic(data.music);
    if (data.envelope) { document.getElementById('envelope-layer').hidden = false; document.body.classList.add('intro-wait'); }
    if (data.question && data.question.text) {
        document.getElementById('question-text').textContent = data.question.text;
        document.getElementById('question-layer').dataset.yesText = data.question.yesText || '太好了 ❤';
        document.getElementById('question-layer').dataset.pending = '1';
    }

    const messages = Array.isArray(data.messages)
        ? data.messages.filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim())
        : [];
    if (messages.length) initWall(messages);

    const since = typeof data.since === 'string' ? data.since.trim() : '';
    if (since) initDaysCounter(since);

    const passcode = typeof data.passcode === 'string' ? data.passcode.trim() : '';
    if (passcode) initPasscode(passcode);
}

/**
 * 口令层：给收礼人一点仪式感。注意这不是真加密——照片文件仍在站点里，
 * 懂技术的人能绕过；交付时别向客户承诺「绝对保密」。
 */
function initPasscode(passcode) {
    const layer = document.getElementById('passcode-layer');
    const input = document.getElementById('passcode-input');
    const error = document.getElementById('passcode-error');
    if (!layer || sessionStorage.getItem('tree:unlocked') === '1') return;

    layer.hidden = false;
    const submit = () => {
        if (input.value.trim() === passcode) {
            sessionStorage.setItem('tree:unlocked', '1');
            layer.hidden = true;
        } else {
            error.textContent = '口令不对，再想想 🎄';
            input.value = '';
            input.focus();
        }
    };
    document.getElementById('passcode-submit').addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
}

/** 相识天数 + 实时时钟：朋友/情侣单的情感钩子，每秒刷新。 */
function initDaysCounter(since) {
    const el = document.getElementById('customer-days');
    const start = new Date(`${since}T00:00:00`);
    if (!el || Number.isNaN(start.getTime())) return;

    const render = () => {
        const now = new Date();
        const days = Math.floor((now - start) / 86400000) + 1;
        const pad = (n) => String(n).padStart(2, '0');
        const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
        el.textContent = days > 0 ? `相识的第 ${days} 天 · ${clock}` : '';
    };
    render();
    setInterval(render, 1000);
}

/** 留言墙：customer.json 的 messages 数组，每条一张小卡片。 */
function initWall(messages) {
    const btn = document.getElementById('wall-btn');
    const layer = document.getElementById('wall-layer');
    const box = document.getElementById('wall-messages');
    if (!btn || !layer || !box) return;
    box.replaceChildren(...messages.map((m) => {
        const card = document.createElement('p');
        card.className = 'wall-card';
        card.textContent = m;
        return card;
    }));
    btn.hidden = false;
    btn.addEventListener('click', () => { layer.hidden = false; });
    document.getElementById('wall-close').addEventListener('click', () => { layer.hidden = true; });
}
