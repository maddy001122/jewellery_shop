import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Bluetooth, Keyboard, AlertCircle, CheckCircle2, Usb } from 'lucide-react';
import { Modal } from './Modal.jsx';
import { Button } from './Button.jsx';
import { Badge } from './Badge.jsx';

export function BarcodeScannerModal({ initialMode = 'camera', btEnabled, onToggleBt, onDetected, onClose }) {
  const [mode, setMode] = useState(initialMode); // 'camera' | 'bluetooth'
  const scannerRef = useRef(null);
  const regionId = 'jwl-barcode-reader';
  const [camError, setCamError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [active, setActive] = useState(true);

  const [btDeviceName, setBtDeviceName] = useState('');
  const [btStatus, setBtStatus] = useState('');
  const [serialStatus, setSerialStatus] = useState('');

  useEffect(() => {
    if (mode !== 'camera') return;
    let mounted = true;
    setCamError('');
    setActive(true);
    const html5Qr = new Html5Qrcode(regionId);
    scannerRef.current = html5Qr;

    html5Qr
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 140 } },
        (decodedText) => {
          if (!mounted) return;
          const code = decodedText?.trim();
          if (code) {
            setActive(false);
            html5Qr
              .stop()
              .catch(() => {})
              .finally(() => {
                onDetected(code);
              });
          }
        },
        () => {}
      )
      .catch((err) => {
        if (!mounted) return;
        setActive(false);
        setCamError(
          typeof err === 'string'
            ? err
            : err?.message || 'Camera unavailable or permission denied. Switch to Bluetooth / USB Scanner tab.'
        );
      });

    return () => {
      mounted = false;
      if (html5Qr.isScanning) {
        html5Qr.stop().catch(() => {});
      }
    };
  }, [mode, onDetected]);

  const connectBleScanner = async () => {
    if (!navigator.bluetooth) {
      setBtStatus('Web Bluetooth API is unavailable in this browser. Standard Bluetooth HID scanners work automatically without pairing here.');
      return;
    }
    try {
      setBtStatus('Searching for Bluetooth barcode scanners…');
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['00001812-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb', 'generic_access'],
      });
      setBtDeviceName(device.name || device.id);
      if (device.gatt) {
        const server = await device.gatt.connect();
        // Try standard BLE UART/FFE0 notify characteristic if exposed by BLE SPP scanners
        try {
          const svc = await server.getPrimaryService('0000ffe0-0000-1000-8000-00805f9b34fb');
          const chr = await svc.getCharacteristic('0000ffe1-0000-1000-8000-00805f9b34fb');
          await chr.startNotifications();
          let chunkBuf = '';
          chr.addEventListener('characteristicvaluechanged', (ev) => {
            const text = new TextDecoder().decode(ev.target.value);
            chunkBuf += text;
            if (chunkBuf.includes('\n') || chunkBuf.includes('\r')) {
              const code = chunkBuf.trim();
              chunkBuf = '';
              if (code) onDetected(code);
            }
          });
        } catch {
          // Device connected at GATT level or uses OS HID keyboard profile
        }
      }
      setBtStatus(`Connected to ${device.name || 'Bluetooth Scanner'} — ready to scan!`);
    } catch (err) {
      if (err?.name === 'NotFoundError') {
        setBtStatus('Pairing cancelled. If your Bluetooth scanner is already paired in Windows Bluetooth settings (HID mode), just scan directly!');
      } else {
        setBtStatus(err?.message || 'Could not pair BLE scanner.');
      }
    }
  };

  const connectSerialScanner = async () => {
    if (!('serial' in navigator)) {
      setSerialStatus('Web Serial API is not supported in this browser.');
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 9600 });
      setSerialStatus('Serial/Bluetooth COM scanner connected — listening…');
      const reader = port.readable.getReader();
      let buf = '';
      (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += new TextDecoder().decode(value);
            if (buf.includes('\n') || buf.includes('\r')) {
              const code = buf.trim();
              buf = '';
              if (code) onDetected(code);
            }
          }
        } catch {
          // Port closed
        }
      })();
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        setSerialStatus(err?.message || 'Could not open serial scanner port.');
      }
    }
  };

  const submitManual = (e) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (code) onDetected(code);
  };

  return (
    <Modal
      title="Barcode & Bluetooth Scanner"
      subtitle="Connect a Bluetooth / USB barcode gun or scan with your camera"
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex gap-2 rounded-xl border border-border bg-surface-alt p-1">
          <Button
            size="sm"
            variant={mode === 'bluetooth' ? 'primary' : 'ghost'}
            className="flex-1"
            icon={<Bluetooth size={14} />}
            onClick={() => setMode('bluetooth')}
          >
            Bluetooth / USB Gun
          </Button>
          <Button
            size="sm"
            variant={mode === 'camera' ? 'primary' : 'ghost'}
            className="flex-1"
            icon={<Camera size={14} />}
            onClick={() => setMode('camera')}
          >
            Camera QR / Barcode
          </Button>
        </div>

        {mode === 'camera' ? (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-xl border border-border bg-black/90">
              <div id={regionId} className="min-h-[220px] w-full" />
            </div>
            {active && !camError && (
              <div className="flex items-center justify-center gap-2 text-xs text-ink-soft">
                <Camera size={14} className="text-gold-dark" />
                <span>Camera active — point at piece barcode or QR tag</span>
              </div>
            )}
            {camError && (
              <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-ink">
                <AlertCircle size={15} className="mt-0.5 shrink-0 text-warning" />
                <span>{camError}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-gold/30 bg-surface-alt/70 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <Bluetooth size={15} className="text-gold-dark" />
                  <span>Background Bluetooth HID Listener</span>
                </div>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={!!btEnabled} onChange={(e) => onToggleBt?.(e.target.checked)} />
                  <Badge variant={btEnabled ? 'success' : 'neutral'}>{btEnabled ? 'Active' : 'Paused'}</Badge>
                </label>
              </div>
              <p className="mt-1.5 text-ink-soft">
                Most Bluetooth & USB scanners act as HID keyboards. When paired to Windows, simply point & scan anywhere on the Billing screen — the piece adds automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button size="sm" variant="outline" icon={<Bluetooth size={14} />} onClick={connectBleScanner}>
                {btDeviceName ? `Paired: ${btDeviceName}` : 'Pair BLE GATT Scanner'}
              </Button>
              <Button size="sm" variant="secondary" icon={<Usb size={14} />} onClick={connectSerialScanner}>
                Connect Serial / COM Port
              </Button>
            </div>

            {btStatus && (
              <div className="flex items-start gap-2 rounded-xl border border-info/30 bg-info/10 p-2.5 text-xs text-ink">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-info" />
                <span>{btStatus}</span>
              </div>
            )}
            {serialStatus && (
              <div className="flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 p-2.5 text-xs text-ink">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-success" />
                <span>{serialStatus}</span>
              </div>
            )}
          </div>
        )}

        <form onSubmit={submitManual} className="border-t border-border pt-3">
          <label className="form-label flex items-center gap-1.5">
            <Keyboard size={13} /> Direct Scan / Test Input
          </label>
          <div className="flex gap-2">
            <input
              autoFocus
              data-scanner-input="true"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Scan barcode here or type barcode / HUID…"
              className="form-input flex-1 font-mono"
            />
            <Button type="submit">Add Piece</Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
