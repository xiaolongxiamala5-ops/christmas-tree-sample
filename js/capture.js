/**
 * 把当前画面导出成一张可以直接发出去的图片。
 *
 * 用户把自己的照片挂上树之后，最自然的下一步就是截图分享 —— 与其让他们
 * 用系统截图拍到一堆按钮，不如直接给一张干净的、带标题的成品图。
 */
import { composer, renderer } from './scene.js';

// 导出图标题跟随 customer.json；水印保留原项目署名（MIT 协议要求保留版权声明）
const WATERMARK = 'based on github.com/Timo8848/gesture-Christmas_tree-3d_with_photo (MIT)';

/**
 * @returns {Promise<boolean>} 是否成功触发保存
 */
export async function saveImage() {
    const gl = renderer.domElement;
    const preOpened = isIOS() ? window.open('', '_blank') : null;

    // WebGL 默认会在合成后清空绘制缓冲，所以必须在同一个任务里先重绘再取像素
    composer.render();

    const canvas = document.createElement('canvas');
    canvas.width = gl.width;
    canvas.height = gl.height;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(gl, 0, 0);
    drawTitle(ctx, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) { preOpened?.close(); return false; }

    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `christmas-tree-${stamp}.png`;

    // iOS 优先走系统分享面板，可直接「存储图像」到相册
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
        preOpened?.close();
        try {
            await navigator.share({ files: [file] });
            return true;
        } catch (err) {
            if (err?.name === 'AbortError') return true; // 用户自己取消，不算失败
        }
    }

    const url = URL.createObjectURL(blob);
    let opened;
    if (preOpened) {
        preOpened.document.write(`<title>长按保存</title><img src="${url}" style="width:100%">`);
        preOpened.document.close();
        opened = true;
    } else {
        opened = isIOS() ? window.open(url, '_blank') : clickDownload(url, filename);
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return Boolean(opened);
}

function clickDownload(url, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    return true;
}

function isIOS() {
    // iPadOS 13 起 userAgent 伪装成 Mac，得靠触摸点数量再确认一次
    const ua = navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function drawTitle(ctx, width, height) {
    const scale = width / 1600;

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(252, 238, 167, 0.5)';
    ctx.shadowBlur = 40 * scale;

    const size = Math.round(52 * scale);
    ctx.font = `400 ${size}px Cinzel, "Times New Roman", serif`;
    ctx.letterSpacing = `${Math.round(6 * scale)}px`;

    const gradient = ctx.createLinearGradient(0, 60 * scale, 0, 60 * scale + size);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(1, '#eebb66');
    ctx.fillStyle = gradient;
    const title = document.getElementById('main-title')?.textContent || 'Merry Christmas';
    ctx.fillText(title, width / 2, (60 + 52) * scale);

    const names = document.getElementById('customer-names')?.textContent || '';
    if (names) {
        ctx.font = `400 ${Math.round(30 * scale)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = 'rgba(252, 238, 167, 0.9)';
        ctx.fillText(names, width / 2, (60 + 52 + 52) * scale);
    }

    ctx.shadowBlur = 0;
    ctx.letterSpacing = '0px';
    ctx.font = `400 ${Math.round(14 * scale)}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.textAlign = 'right';
    ctx.fillText(WATERMARK, width - 28 * scale, height - 24 * scale);
}
