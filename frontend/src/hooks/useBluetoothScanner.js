import { useEffect, useRef } from 'react';

/** Play a short POS scanner confirmation beep via Web Audio API (no external audio file needed). */
export function playScanBeep(success = true) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = success ? 1320 : 340;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (success ? 0.11 : 0.22));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.12 : 0.23));
    setTimeout(() => ctx.close().catch(() => {}), 300);
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

/**
 * Global Bluetooth / USB HID barcode scanner listener.
 * Hardware scanners type characters rapidly (< 55ms between keystrokes) and end with Enter.
 */
export function useBluetoothScanner({ enabled = true, onScan }) {
  const bufferRef = useRef('');
  const lastTimeRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e) => {
      // Skip if modifier keys are held
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      // If user is typing inside an input that isn't marked as scanner-aware, ignore normal slow typing
      const now = Date.now();
      const delta = now - lastTimeRef.current;

      if (e.key === 'Enter') {
        const code = bufferRef.current.trim();
        bufferRef.current = '';
        if (code.length >= 4 && delta < 120) {
          // Rapid burst ended with Enter -> barcode scan!
          if (!isInput || target.dataset.scannerInput === 'true') {
            e.preventDefault();
            onScanRef.current?.(code);
          }
        }
        return;
      }

      if (e.key.length === 1) {
        if (delta > 65) {
          bufferRef.current = '';
        }
        bufferRef.current += e.key;
        lastTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
