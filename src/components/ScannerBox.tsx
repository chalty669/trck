import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Image as ImageIcon,
  Keyboard,
  RefreshCw,
  SwitchCamera,
} from 'lucide-react';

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

type CamStatus = 'idle' | 'starting' | 'running' | 'denied' | 'insecure' | 'error';

interface NativeBarcodeResult {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<NativeBarcodeResult[]>;
}

interface NativeBarcodeDetectorCtor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

async function decodeImageFile(
  file: File,
  mode: ScanMode,
  tempMountId: string
): Promise<string | null> {
  // 1. Try native BarcodeDetector first when supported (fast & accurate for UPC-A / Code128 on mobile)
  const DetectorCtor = (
    window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor }
  ).BarcodeDetector;
  if (DetectorCtor && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const detector = new DetectorCtor({
          formats:
            mode === 'barcode'
              ? ['upc_a', 'upc_e', 'code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'qr_code']
              : ['qr_code', 'code_128', 'code_39', 'ean_13', 'upc_a', 'upc_e'],
        });
        const results = await detector.detect(bitmap);
        const found = results.find((r) => r.rawValue && r.rawValue.trim());
        if (found?.rawValue) {
          return found.rawValue.trim();
        }
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall through to html5-qrcode decoder
    }
  }

  // 2. Fallback to html5-qrcode file decoder
  const host = document.getElementById(tempMountId);
  if (!host) return null;
  host.innerHTML = '';

  const formats = mode === 'barcode' ? BARCODE_FORMATS : QR_FORMATS;
  const decoder = new Html5Qrcode(tempMountId, {
    formatsToSupport: formats,
    experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    verbose: false,
  });

  try {
    const decoded = await decoder.scanFile(file, false);
    return decoded ? decoded.trim() : null;
  } catch {
    return null;
  } finally {
    try {
      decoder.clear();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export const ScannerBox: React.FC<ScannerBoxProps> = ({
  mode,
  active,
  onScan,
  manualPlaceholder = 'Type or paste code...',
  hint,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const mountId = `scanner-region-${reactId}`;
  const fileDecoderId = `scanner-file-${reactId}`;

  const [status, setStatus] = useState<CamStatus>('idle');
  const [errorTitle, setErrorTitle] = useState<string>('Camera Permission Required');
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [retryToken, setRetryToken] = useState(0);
  const [showManual, setShowManual] = useState(false);
  const [manualValue, setManualValue] = useState('');
  const [decodingPhoto, setDecodingPhoto] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<string>('');

  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const instanceRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      setPhotoFeedback('');

      // Check secure context first (local file:// on mobile blocks live getUserMedia)
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        await new Promise((r) => setTimeout(r, 150));
        if (cancelled) return;
        setStatus('insecure');
        setErrorTitle('Live Video Unavailable Here');
        setErrorDetail(
          'Mobile browsers block live video on local file:// or non-HTTPS pages. Tap "Snap Photo to Scan" below to scan with your phone camera directly.'
        );
        return;
      }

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
              fps: 20,
              qrbox: (viewW: number, viewH: number) => ({
                width: Math.max(180, Math.floor(viewW * 0.88)),
                height: Math.max(76, Math.floor(Math.min(viewW, viewH) * 0.34)),
              }),
              aspectRatio: 1.6,
            }
          : {
              fps: 15,
              qrbox: (viewW: number, viewH: number) => {
                const side = Math.max(150, Math.floor(Math.min(viewW, viewH) * 0.7));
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

      // Build ordered list of start attempts WITHOUT doing a separate getUserMedia probe
      // (a separate probe locks camera hardware on many Android/iOS browsers)
      const tryStart = async (cameraConfig: string | MediaTrackConstraints) => {
        await scanner.start(cameraConfig, config, handleDecoded, () => {});
        // Ensure iOS Safari plays inline video smoothly
        const videoEl = host.querySelector('video');
        if (videoEl) {
          videoEl.setAttribute('playsinline', 'true');
          videoEl.setAttribute('muted', 'true');
          videoEl.muted = true;
        }
      };

      let started = false;
      let lastError: unknown = null;

      // Attempt 1: Preferred facingMode
      try {
        await tryStart({ facingMode });
        started = true;
      } catch (err) {
        lastError = err;
      }

      // Attempt 2: Fallback to opposite facingMode (helps single-camera devices / OverconstrainedError)
      if (!started && !cancelled) {
        const errStr = String(lastError || '');
        const isHardPermissionDeny =
          errStr.includes('NotAllowedError') ||
          errStr.includes('PermissionDeniedError') ||
          errStr.toLowerCase().includes('permission');

        if (!isHardPermissionDeny) {
          try {
            const altFacing = facingMode === 'environment' ? 'user' : 'environment';
            await tryStart({ facingMode: altFacing });
            started = true;
          } catch (err2) {
            lastError = err2;
          }
        }
      }

      // Attempt 3: Enumerate cameras explicitly by deviceId (helps some Android WebViews)
      if (!started && !cancelled) {
        const errStr = String(lastError || '');
        const isHardPermissionDeny =
          errStr.includes('NotAllowedError') ||
          errStr.includes('PermissionDeniedError') ||
          errStr.toLowerCase().includes('permission');

        if (!isHardPermissionDeny) {
          try {
            const cameras = await Html5Qrcode.getCameras();
            if (cameras && cameras.length > 0) {
              const preferred =
                facingMode === 'environment'
                  ? cameras.find((c) => /back|rear|environment/i.test(c.label)) ||
                    cameras[cameras.length - 1]
                  : cameras.find((c) => /front|user/i.test(c.label)) || cameras[0];
              await tryStart(preferred.id);
              started = true;
            }
          } catch (err3) {
            lastError = err3;
          }
        }
      }

      if (cancelled) {
        await safeStop(scanner);
        return;
      }

      if (started) {
        setStatus('running');
        return;
      }

      // Give brief visual feedback when retrying so button tap never looks frozen
      await new Promise((r) => setTimeout(r, 220));
      if (cancelled) return;

      // Check browser permission state to give accurate instructions
      let permState: string | null = null;
      try {
        if (navigator.permissions?.query) {
          const perm = await navigator.permissions.query({
            name: 'camera' as PermissionName,
          });
          permState = perm.state;
        }
      } catch {
        // Safari does not always support permissions.query('camera')
      }

      const rawErr =
        lastError instanceof Error
          ? `${lastError.name}: ${lastError.message}`
          : String(lastError || '');
      const lower = rawErr.toLowerCase();

      if (
        permState === 'denied' ||
        lower.includes('notallowederror') ||
        lower.includes('permission')
      ) {
        setStatus('denied');
        setErrorTitle('Camera Access Blocked');
        setErrorDetail(
          'Your mobile browser blocked live video access (or it is blocked inside an embedded viewer). Allow Camera in your browser site settings and reload, OR tap "Snap Photo to Scan" below right now.'
        );
      } else if (lower.includes('notfounderror') || lower.includes('no camera')) {
        setStatus('error');
        setErrorTitle('No Camera Detected');
        setErrorDetail(
          'No live camera stream was found. Use "Snap Photo to Scan" or enter the code manually below.'
        );
      } else {
        setStatus('error');
        setErrorTitle('Could Not Start Live Camera');
        setErrorDetail(
          'Close other apps using the camera and tap Retry, or use "Snap Photo to Scan" below.'
        );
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

  const handlePhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodingPhoto(true);
    setPhotoFeedback('');
    try {
      const result = await decodeImageFile(file, mode, fileDecoderId);
      if (result) {
        onScanRef.current(result);
      } else {
        setPhotoFeedback(
          mode === 'barcode'
            ? 'No barcode found in that photo. Hold the phone closer and horizontal, then snap again.'
            : 'No QR code found in that photo. Center the sticker clearly and snap again.'
        );
      }
    } finally {
      setDecodingPhoto(false);
    }
  };

  if (!active) return null;

  return (
    <div className="space-y-2.5">
      {/* Hidden host for photo-based QR/barcode decoding */}
      <div id={fileDecoderId} className="hidden" aria-hidden="true" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoPicked}
        className="sr-only"
      />

      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-950">
        {/* Live video mount — never place React children inside this div */}
        <div
          id={mountId}
          className={`scanner-mount min-h-[220px] ${status === 'running' ? 'block' : 'hidden'}`}
        />

        {status === 'starting' && (
          <div className="min-h-[220px] flex flex-col items-center justify-center gap-3 p-6 text-slate-200">
            <div className="w-10 h-10 rounded-full border-2 border-blue-400 border-t-transparent animate-spin" />
            <p className="text-sm font-medium">Starting camera…</p>
            <p className="text-xs text-slate-400 text-center max-w-xs">
              Tap Allow if your browser asks for camera permission.
            </p>
          </div>
        )}

        {(status === 'denied' || status === 'insecure' || status === 'error') && (
          <div className="min-h-[230px] flex flex-col items-center justify-center gap-3.5 p-6 text-center bg-slate-900 text-slate-100">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <CameraOff className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-sm">
              <p className="text-sm font-bold">{errorTitle}</p>
              <p className="text-xs text-slate-300 leading-relaxed">{errorDetail}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 w-full">
              <button
                type="button"
                disabled={decodingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark transition-colors min-h-[44px] cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                {decodingPhoto ? 'Reading Photo…' : 'Snap Photo to Scan'}
              </button>

              {status !== 'insecure' && (
                <button
                  type="button"
                  onClick={() => setRetryToken((t) => t + 1)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 text-slate-100 text-xs font-semibold hover:bg-slate-700 transition-colors min-h-[44px] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Live Video
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowManual(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700 transition-colors min-h-[44px] cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
                Type Code
              </button>
            </div>
          </div>
        )}

        {status === 'running' && (
          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Snap a sharp photo to scan"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/75 backdrop-blur-sm text-white text-xs font-medium hover:bg-slate-900 transition-colors min-h-[36px] cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Photo
            </button>
            <button
              type="button"
              onClick={() =>
                setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
              }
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

      {photoFeedback && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
          {photoFeedback}
        </div>
      )}

      {/* Scanner toolbar + hint */}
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
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={decodingPhoto}
            onClick={() => fileInputRef.current?.click()}
            className="text-slate-700 font-semibold hover:text-brand whitespace-nowrap cursor-pointer py-1"
          >
            {decodingPhoto ? 'Reading…' : 'Snap photo'}
          </button>
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="text-brand font-semibold hover:underline whitespace-nowrap cursor-pointer py-1"
          >
            {showManual ? 'Hide typing' : 'Type code'}
          </button>
        </div>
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
