function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}

function findAudio(bubble: HTMLElement, allowDocumentFallback = false): HTMLAudioElement | null {
  const local =
    bubble.querySelector('audio') ??
    bubble.closest('.message-in, .message-out, [data-testid="msg-container"]')?.querySelector('audio') ??
    null;
  if (local?.src || local?.currentSrc) return local;
  if (!allowDocumentFallback) return local;

  const allAudios = [...document.querySelectorAll<HTMLAudioElement>('audio')].filter(
    (el) => Boolean(el.currentSrc || el.src),
  );
  if (!allAudios.length) return local;
  // 优先正在播放的音频，其次取最新挂载的 blob 音频
  return (
    allAudios.find((el) => !el.paused) ??
    allAudios.findLast((el) => (el.currentSrc || el.src).startsWith('blob:')) ??
    allAudios[allAudios.length - 1] ??
    local
  );
}

function findPlayButton(bubble: HTMLElement): HTMLElement | null {
  const direct =
    bubble.querySelector<HTMLElement>('[data-testid="audio-play"], [data-testid="ptt-play-button"]');
  if (direct) return direct;

  const buttons = [...bubble.querySelectorAll<HTMLElement>('button, [role="button"]')].filter(
    (btn) => !btn.closest('.wamofa-toolbar'),
  );
  const byLabel = buttons.find((btn) =>
    /play|播放|voice|语音|audio|音频/i.test(btn.getAttribute('aria-label') ?? ''),
  );
  if (byLabel) return byLabel;

  return (
    buttons.find((btn) => {
      const iconText = btn.querySelector('svg title')?.textContent ?? '';
      return /play/i.test(iconText);
    }) ?? null
  );
}

export async function captureVoiceAudio(
  bubble: HTMLElement,
): Promise<{ mime: string; dataBase64: string } | null> {
  let audio = findAudio(bubble, false);
  if (!audio?.src && !audio?.currentSrc) {
    findPlayButton(bubble)?.click();

    // 轮询等待音频加载，最多 3 秒
    for (let i = 0; i < 10; i++) {
      await sleep(300);
      audio = findAudio(bubble, true);
      if (audio?.src || audio?.currentSrc) break;
    }
    audio?.pause();
  }

  const src = audio?.currentSrc || audio?.src;
  if (!src) return null;

  try {
    const res = await fetch(src);
    const blob = await res.blob();
    if (blob.size < 32) return null;
    return {
      mime: blob.type || 'audio/ogg',
      dataBase64: await blobToBase64(blob),
    };
  } catch {
    return null;
  }
}
