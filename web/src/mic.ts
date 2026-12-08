// The microphone check before a date: asks for the mic, shows a live level, and releases it again
// so speech recognition can have it.
import { useCallback, useEffect, useRef, useState } from "react";

export type MicState = "checking" | "ok" | "denied";

export function useMicCheck(enabled: boolean) {
  const [mic, setMic] = useState<MicState>("checking");
  const [level, setLevel] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const raf = useRef<number | null>(null);

  /** Stop the meter and release the microphone, so speech recognition can have it. */
  const stopMeter = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void ctx.current?.close().catch(() => {});
    ctx.current = null;
  }, []);

  /** Each check gets a number. A check that finishes after a newer one started, or after this screen closed, is stale. */
  const token = useRef(0);

  const checkMic = useCallback(async () => {
    const mine = ++token.current;
    stopMeter();
    setMic("checking");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mine !== token.current) {
        // Stale (StrictMode's second run, Back before the prompt resolved): release the mic right away.
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      const ac = new AudioContext();
      ctx.current = ac;
      const an = ac.createAnalyser();
      an.fftSize = 512;
      ac.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        if (mine !== token.current) return;
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
        raf.current = requestAnimationFrame(tick);
      };
      tick();
      setMic("ok");
    } catch {
      if (mine === token.current) setMic("denied");
    }
  }, [stopMeter]);

  useEffect(() => {
    if (enabled) void checkMic();
    return () => {
      token.current++; // invalidates any check still waiting for the permission prompt
      stopMeter();
    };
  }, [enabled, checkMic, stopMeter]);

  return { mic, level, checkMic, stopMeter };
}
