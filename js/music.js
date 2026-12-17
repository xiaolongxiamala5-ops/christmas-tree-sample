/**
 * 八音盒音乐：WebAudio 现场合成公版圣诞旋律，不带音频文件、没有版权问题。
 * 浏览器不允许自动播放，所以只能由用户点按钮启动。
 */
const SONGS = [
    // Jingle Bells（公版）
    { tempo: 0.34, notes: 'E4 E4 E4|E4 E4 E4|E4 G4 C4 D4|E4|F4 F4 F4 F4|F4 E4 E4 E4|E4 D4 D4 E4|D4|G4' },
    // Silent Night（公版）
    { tempo: 0.52, notes: 'G4 A4 G4 E4|G4 A4 G4 E4|D5 D5 B4|C5 C5 G4|A4 A4 C5 B4 A4|G4 A4 G4 E4' },
];
const FREQ = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33 };

let ctx = null;
let timer = null;
let playing = false;

function playNote(freq, time, dur) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    // 八音盒感：起音快、衰减长，再叠一个弱泛音
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.22, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur * 2.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(time);
    osc.stop(time + dur * 2.2 + 0.05);

    const overtone = ctx.createOscillator();
    const og = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.value = freq * 3;
    og.gain.setValueAtTime(0.0001, time);
    og.gain.exponentialRampToValueAtTime(0.05, time + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    overtone.connect(og).connect(ctx.destination);
    overtone.start(time);
    overtone.stop(time + dur + 0.05);
}

function scheduleSong(index) {
    if (!playing) return;
    const song = SONGS[index % SONGS.length];
    const bars = song.notes.split('|');
    let t = ctx.currentTime + 0.1;
    for (const bar of bars) {
        for (const name of bar.trim().split(/\s+/)) {
            if (FREQ[name]) playNote(FREQ[name], t, song.tempo);
            t += song.tempo;
        }
        t += song.tempo * 0.6; // 小节间留呼吸
    }
    const totalMs = (t - ctx.currentTime) * 1000 + 800;
    timer = setTimeout(() => scheduleSong(index + 1), totalMs);
}

/** @returns {Promise<boolean>} 是否正在播放 */
let customAudio=null;
export function setCustomMusic(src){ if(src) customAudio=new Audio(src); }
export async function toggleMusic() {
    if(customAudio){ if(customAudio.paused){customAudio.loop=true;await customAudio.play();return true;} customAudio.pause();return false; }
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume();

    playing = !playing;
    if (playing) {
        scheduleSong(0);
    } else {
        clearTimeout(timer);
        await ctx.suspend();
    }
    return playing;
}
