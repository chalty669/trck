import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, CameraOff, Keyboard, RefreshCw, SwitchCamera } from 'lucide-react';

export type ScanMode = 'qr' | 'barcode';

interface ScannerBoxProps {
  mode: ScanMode;
  active: boolean;
  onScan: (code: string) => void;
  manualPlaceholder?: string;
  hint?: string;
}

const QR_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
];

const BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

type CamStatus = 'idle' | 'starting' | 'running' | 'denied' | 'error';

export const ScannerBox: React.FC<ScannerBoxProps> = ({
  mode,
  active,
  onScan,
  manualPlaceholder = 'Type or paste code...',
  hint,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const mountId = `scanner-region-${reactId}`;

  const [status, setStatus] = useState<CamStatus>('idle');
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [retryToken, setRetryToken] = useState(0);
  const [showManual, setShowManual] = useState(false);
  const [manualValue, setManualValue] = useState('');

  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const instanceRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (!active) {
      setStatus('idle');
      return;
    }

    let cancelled = false;
    let localScanner: Html5Qrcode | null = null;

    const safeStop = async (scanner: Html5Qrcode | null) => {
      if (!scanner) return;
      try {
        if (scanner.isScanning) {
          await scanner.stop();
        }
      } catch {
        // Ignore stop transition errors
      }
      try {
        scanner.clear();
      } catch {
        // Ignore clear errors
      }
    };

    const startCamera = async () => {
      setStatus('starting');
      setErrorDetail('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setStatus('error');
          setErrorDetail('Camera access requires HTTPS or localhost in this browser.');
        }
        return;
      }

      // Request explicit permission first so the browser displays a clear prompt
      try {
        const probe = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
        probe.getTracks().forEach((track) => track.stop());
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('denied');
          setErrorDetail('Camera permission was denied. Allow camera access in your browser settings and tap Retry.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatus('error');
          setErrorDetail('No camera was detected on this device. You can type the code manually below.');
        } else {
          setStatus('error');
          setErrorDetail('Could not access the camera. Make sure no other app is using it, or enter the code manually.');
        }
        return;
      }

      if (cancelled) return;

      const host = document.getElementById(mountId);
      if (!host) return;
      host.innerHTML = '';

      const formats = mode === 'barcode' ? BARCODE_FORMATS : QR_FORMATS;
      const scanner = new Html5Qrcode(mountId, {
        formatsToSupport: formats,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false,
      });

      localScanner = scanner;
      instanceRef.current = scanner;

      const config =
        mode === 'barcode'
          ? {
              fps: 24,
              qrbox: (viewW: number, viewH: number) => ({
                width: Math.max(200, Math.floor(viewW * 0.88)),
                height: Math.max(84, Math.floor(Math.min(viewW, viewH) * 0.34)),
              }),
              aspectRatio: 1.65,
            }
          : {
              fps: 16,
              qrbox: (viewW: number, viewH: number) => {
                const side = Math.max(160, Math.floor(Math.min(viewW, viewH) * 0.7));
                return { width: side, height: side };
              },
              aspectRatio: 1.45,
            };

      const handleDecoded = (decodedText: string) => {
        if (cancelled) return;
        const trimmed = decodedText.trim();
        if (trimmed) {
          onScanRef.current(trimmed);
        }
      };

      try {
        await scanner.start({ facingMode }, config, handleDecoded, () => {});
        if (!cancelled) {
          setStatus('running');
        } else {
          await safeStop(scanner);
        }
      } catch {
        // Fallback to opposite facing mode (useful on laptops / tablets with one camera)
        if (cancelled) return;
        const fallbackFacing = facingMode === 'environment' ? 'user' : 'environment';
        try {
          await scanner.start({ facingMode: fallbackFacing }, config, handleDecoded, () => {});
          if (!cancelled) {
            setStatus('running');
          } else {
            await safeStop(scanner);
          }
        } catch {
          if (!cancelled) {
            setStatus('error');
            setErrorDetail('Unable to start the video stream. Try Retry or enter the code manually.');
          }
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      const toStop = localScanner || instanceRef.current;
      instanceRef.current = null;
      void safeStop(toStop);
    };
  }, [active, mode, facingMode, retryToken, mountId]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualValue.trim();
    if (!cleaned) return;
    onScan(cleaned);
    setManualValue('');
  };

  if (!active) return null;

  return (
    <div className="space-y-2.5">
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-950">
        {/* Camera video mount — never place React children inside this div */}
        <div
          id={mountId}
          className={`scanner-mount min-h-[220px] ${status === 'running' ? 'block' : 'hidden'}`}
        />

        {status === 'starting' && (
          <div className="min-h-[220px] flex flex-col items-center justify-center gap-3 p-6 text-slate-200">
            <div className="w-10 h-10 rounded-full border-2 border-blue-400 border-t-transparent animate-spin" />
            <p className="text-sm font-medium">Requesting camera access…</p>
            <p className="text-xs text-slate-400 text-center max-w-xs">
              Approve the browser camera prompt when asked.
            </p>
          </div>
        )}

        {(status === 'denied' || status === 'error') && (
          <div className="min-h-[220px] flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-900 text-slate-100">
            <div className="w-11 h-11 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center">
              <CameraOff className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-xs">
              <p className="text-sm font-semibold">
                {status === 'denied' ? 'Camera Permission Required' : 'Camera Unavailable'}
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">{errorDetail}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand-dark transition-colors min-h-[40px] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Camera
              </button>
              <button
                type="button"
                onClick={() => setShowManual(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 text-slate-100 text-xs font-semibold hover:bg-slate-700 transition-colors min-h-[40px] cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
                Enter Manually
              </button>
            </div>
          </div>
        )}

        {status === 'running' && (
          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              title="Switch camera"
              aria-label="Switch camera"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/75 backdrop-blur-sm text-white text-xs font-medium hover:bg-slate-900 transition-colors min-h-[36px] cursor-pointer"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
              Flip
            </button>
          </div>
        )}
      </div>

      {/* Scanner toolbar + optional hint */}
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5 truncate">
          <Camera className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span className="truncate">
            {hint ||
              (mode === 'barcode'
                ? 'Hold badge barcode horizontally inside the wide frame.'
                : 'Center the QR code inside the scan window.')}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setShowManual((v) => !v)}
          className="text-brand font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer py-1"
        >
          {showManual ? 'Hide manual entry' : 'Type code'}
        </button>
      </div>

      {showManual && (
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <input
            type="text"
            value={manualValue}
            onChange={(e) => setManualValue(e.target.value)}
            placeholder={manualPlaceholder}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-brand focus:ring-2 focus:ring-blue-100"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Submit
          </button>
        </form>
      )}
    </div>
  );
};
