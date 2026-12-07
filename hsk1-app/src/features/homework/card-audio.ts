import type { AudioRequest, AudioService, AudioStatus } from '../../services/audio/index.ts';

type Paint = (state: AudioStatus, issue?: string | null) => void;

/** A form uses one shared player. Only the card that started its current request
 * may display or pause it, even when different questions use the same clip. */
export function createHomeworkCardAudio(getAudio: () => Promise<AudioService | undefined>, signal: AbortSignal) {
  type Owner = { id: string; token: symbol; paint: Paint; unsubscribe?: () => void; audio?: AudioService };
  let current: Owner | undefined;
  function release(stop: boolean) {
    const owner = current;
    if (!owner) return;
    current = undefined;
    owner.unsubscribe?.();
    if (stop && owner.audio?.snapshot().request?.owner === owner.token) owner.audio.stop();
    if (!signal.aborted) owner.paint('idle');
  }
  signal.addEventListener('abort', () => release(true), { once: true });
  return {
    async play(id: string, request: AudioRequest, paint: Paint) {
      if (signal.aborted) return;
      release(true);
      const owner: Owner = { id, token: Symbol(id), paint };
      current = owner;
      paint('loading');
      try {
        const audio = await getAudio();
        if (current !== owner || signal.aborted) return;
        if (!audio) { paint('error'); return; }
        owner.audio = audio;
        owner.unsubscribe = audio.subscribe(() => {
          if (current !== owner || signal.aborted) return;
          const state = audio.snapshot();
          if (state.request?.owner !== owner.token) { release(false); return; }
          paint(state.status, state.issue);
        });
        const result = await audio.play({ ...request, owner: owner.token }, { signal });
        if (current === owner && !signal.aborted && !result.ok && result.code !== 'cancelled') paint('error', result.issue);
      } catch { if (current === owner && !signal.aborted) paint('error'); }
    },
    pause(id: string) {
      const audio = current?.audio;
      if (!signal.aborted && current?.id === id && audio && audio.snapshot().request?.owner === current.token) audio.pause();
    },
    stop() { release(true); },
  };
}
