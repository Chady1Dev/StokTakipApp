import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export type ScannerEngine = 'native' | 'zxing' | null;

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface UseBarcodeScannerOptions {
  enabled: boolean;
  onDetect: (code: string) => void;
  viewfinderRef?: RefObject<HTMLElement | null>;
  paddingRatio?: number;
}

export interface UseBarcodeScannerResult {
  videoRef: RefObject<HTMLVideoElement | null>;
  isStarting: boolean;
  cameraError: string | null;
  engine: ScannerEngine;
  torchSupported: boolean;
  torchOn: boolean;
  toggleTorch: () => Promise<void>;
  restartCamera: () => void;
}

interface DetectedBarcodeItem {
  rawValue?: string;
  format?: string;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<DetectedBarcodeItem[]>;
}

/**
 * CSS `object-cover` kullanan video öğesi içindeki vizör dikdörtgenini ham video
 * piksel koordinatlarına çevirir ve her kenarı `paddingRatio` oranında (+%20) genişletir.
 */
export function computeScanCropRect(
  videoWidth: number,
  videoHeight: number,
  videoRect: RectLike | null,
  frameRect: RectLike | null,
  paddingRatio = 0.2
): CropRect {
  const safeW = Math.max(1, Math.floor(videoWidth));
  const safeH = Math.max(1, Math.floor(videoHeight));
  const safePadding = Math.max(0, paddingRatio);

  let rawSx: number;
  let rawSy: number;
  let rawSw: number;
  let rawSh: number;

  if (
    videoRect &&
    frameRect &&
    videoRect.width > 0 &&
    videoRect.height > 0 &&
    frameRect.width > 0 &&
    frameRect.height > 0
  ) {
    const scale = Math.max(videoRect.width / safeW, videoRect.height / safeH);
    const renderedW = safeW * scale;
    const renderedH = safeH * scale;
    const offsetX = (renderedW - videoRect.width) / 2;
    const offsetY = (renderedH - videoRect.height) / 2;

    rawSx = (frameRect.left - videoRect.left + offsetX) / scale;
    rawSy = (frameRect.top - videoRect.top + offsetY) / scale;
    rawSw = frameRect.width / scale;
    rawSh = frameRect.height / scale;
  } else {
    rawSw = safeW * 0.72;
    rawSh = safeH * 0.38;
    rawSx = (safeW - rawSw) / 2;
    rawSy = (safeH - rawSh) / 2;
  }

  const padW = rawSw * (safePadding / 2);
  const padH = rawSh * (safePadding / 2);

  const left = Math.max(0, Math.floor(rawSx - padW));
  const top = Math.max(0, Math.floor(rawSy - padH));
  const right = Math.min(safeW, Math.ceil(rawSx + rawSw + padW));
  const bottom = Math.min(safeH, Math.ceil(rawSy + rawSh + padH));

  return {
    sx: left,
    sy: top,
    sw: Math.max(1, right - left),
    sh: Math.max(1, bottom - top),
  };
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

type WindowWithBarcodeDetector = Window & {
  BarcodeDetector?: BarcodeDetectorConstructor;
};

interface TorchTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

const SCAN_COOLDOWN_MS = 1800;
const NATIVE_FORMATS = ['ean_13', 'ean_8', 'code_128', 'upc_a', 'qr_code'];

function mapCameraErrorMessage(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return "Tarayıcı kamera erişimi için güvenli HTTPS bağlantısı gerektirir. Yerel ağdan HTTP ile açtıysanız HTTPS kullanın veya aşağıdaki manuel barkod / Test Kutusu butonlarını deneyin.";
  }

  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return "Kamera izni reddedildi. Tarayıcı adres çubuğundan kamera izni verip 'Kamerayı Tekrar Dene' butonuna dokunun ya da alttan manuel barkod girin.";
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'Cihazda kullanılabilir kamera bulunamadı. Manuel barkod girişi veya Test Kutusu seçeneklerini kullanabilirsiniz.';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'Kamera şu anda başka bir uygulama tarafından kullanılıyor olabilir. Diğer uygulamaları kapatıp tekrar deneyin.';
      case 'SecurityError':
        return 'Güvenli bağlantı (HTTPS) olmadan kamera başlatılamıyor. Mobilde HTTPS üzerinden açın veya manuel barkod girişini kullanın.';
      case 'OverconstrainedError':
        return 'Arka kamera çözünürlüğü desteklenmedi. Tekrar deneyin veya manuel giriş kullanın.';
      default:
        break;
    }
  }

  return 'Kamera başlatılamadı. Kamera iznini ve HTTPS bağlantısını kontrol edin ya da aşağıdan manuel barkod girişi yapın.';
}

async function createNativeDetector(): Promise<BarcodeDetectorLike | null> {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
    return null;
  }

  const win = window as WindowWithBarcodeDetector;
  const DetectorCtor = win.BarcodeDetector;
  if (!DetectorCtor) {
    return null;
  }

  try {
    if (typeof DetectorCtor.getSupportedFormats === 'function') {
      const supported = await DetectorCtor.getSupportedFormats();
      const filtered = NATIVE_FORMATS.filter((fmt) => supported.includes(fmt));
      if (filtered.length > 0) {
        return new DetectorCtor({ formats: filtered });
      }
      return new DetectorCtor();
    }
    return new DetectorCtor({ formats: NATIVE_FORMATS });
  } catch {
    try {
      return new DetectorCtor();
    } catch {
      return null;
    }
  }
}

export function useBarcodeScanner({
  enabled,
  onDetect,
  viewfinderRef,
  paddingRatio = 0.2,
}: UseBarcodeScannerOptions): UseBarcodeScannerResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onDetectRef = useRef(onDetect);
  onDetectRef.current = onDetect;
  const viewfinderRefProp = useRef(viewfinderRef);
  viewfinderRefProp.current = viewfinderRef;
  const paddingRatioRef = useRef(paddingRatio);
  paddingRatioRef.current = paddingRatio;

  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastDetectedAtRef = useRef<Map<string, number>>(new Map());
  const torchOnRef = useRef(false);

  const [isStarting, setIsStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [engine, setEngine] = useState<ScannerEngine>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [restartTick, setRestartTick] = useState(0);

  torchOnRef.current = torchOn;

  const cleanupResources = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // ZXing durdurma sırasında flaş sıfırlama hatası yoksayılır.
      }
      controlsRef.current = null;
    }

    const activeTrack = trackRef.current;
    if (activeTrack && torchOnRef.current) {
      try {
        void activeTrack
          .applyConstraints({
            advanced: [{ torch: false } as TorchConstraintSet],
          })
          .catch(() => undefined);
      } catch {
        // Yoksay.
      }
    }
    trackRef.current = null;

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Yoksay.
        }
      }
      streamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // Yoksay.
      }
    }

    setTorchSupported(false);
    setTorchOn(false);
    setEngine(null);
  }, []);

  const emitDetection = useCallback((rawCode: string) => {
    const code = rawCode.trim();
    if (!code) {
      return;
    }

    const now = Date.now();
    const map = lastDetectedAtRef.current;
    const prevTime = map.get(code);

    if (prevTime !== undefined && now - prevTime < SCAN_COOLDOWN_MS) {
      return;
    }

    for (const [key, ts] of map.entries()) {
      if (now - ts >= SCAN_COOLDOWN_MS * 3) {
        map.delete(key);
      }
    }

    map.set(code, now);
    onDetectRef.current(code);
  }, []);

  useEffect(() => {
    if (!enabled) {
      cleanupResources();
      setIsStarting(false);
      setCameraError(null);
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      cleanupResources();
      setIsStarting(true);
      setCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        const message =
          typeof window !== 'undefined' && !window.isSecureContext
            ? 'Mobil tarayıcıda kamera açmak için HTTPS bağlantısı gereklidir. Yerel ağ (HTTP) testlerinde aşağıdaki manuel giriş veya Test Kutusu butonlarını kullanabilirsiniz.'
            : "Bu tarayıcı veya cihaz kamera API'sini desteklemiyor. Aşağıdaki manuel barkod girişi veya Test Kutusu seçeneklerini kullanabilirsiniz.";
        if (!cancelled) {
          setCameraError(message);
          setIsStarting(false);
        }
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (err) {
        if (!cancelled) {
          setCameraError(mapCameraErrorMessage(err));
          setIsStarting(false);
        }
        return;
      }

      if (cancelled) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }

      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0] ?? null;
      trackRef.current = videoTrack;

      try {
        const capabilities = videoTrack?.getCapabilities?.() as
          | TorchTrackCapabilities
          | undefined;
        setTorchSupported(Boolean(capabilities?.torch));
      } catch {
        setTorchSupported(false);
      }

      const video = videoRef.current;
      if (!video) {
        cleanupResources();
        if (!cancelled) {
          setIsStarting(false);
        }
        return;
      }

      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      video.muted = true;

      try {
        await video.play();
      } catch {
        // Bazı tarayıcılarda playsInline autoplay hemen oynatır veya canplay ile başlar.
      }

      if (cancelled) {
        cleanupResources();
        return;
      }

      const drawCroppedFrame = (): HTMLCanvasElement | null => {
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
          return null;
        }
        const videoRect = video.getBoundingClientRect();
        const frameEl = viewfinderRefProp.current?.current ?? null;
        const frameRect = frameEl ? frameEl.getBoundingClientRect() : null;
        const crop = computeScanCropRect(
          video.videoWidth,
          video.videoHeight,
          videoRect,
          frameRect,
          paddingRatioRef.current
        );

        let canvas = cropCanvasRef.current;
        if (!canvas && typeof document !== 'undefined') {
          canvas = document.createElement('canvas');
          cropCanvasRef.current = canvas;
        }
        if (!canvas) {
          return null;
        }

        if (canvas.width !== crop.sw || canvas.height !== crop.sh) {
          canvas.width = crop.sw;
          canvas.height = crop.sh;
        }

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          return null;
        }
        ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.sw, crop.sh);
        return canvas;
      };

      const startZxingFallback = async () => {
        if (cancelled) {
          return;
        }
        try {
          const hints = new Map<DecodeHintType, unknown>();
          hints.set(DecodeHintType.POSSIBLE_FORMATS, [
            BarcodeFormat.EAN_13,
            BarcodeFormat.EAN_8,
            BarcodeFormat.CODE_128,
            BarcodeFormat.UPC_A,
            BarcodeFormat.QR_CODE,
          ]);
          hints.set(DecodeHintType.TRY_HARDER, true);

          const reader = new BrowserMultiFormatReader(hints);
          setEngine('zxing');
          setIsStarting(false);

          let lastFrameCheck = 0;
          const zxingLoop = (timestamp: number) => {
            if (cancelled) {
              return;
            }
            rafIdRef.current = window.requestAnimationFrame(zxingLoop);

            if (timestamp - lastFrameCheck < 120) {
              return;
            }
            lastFrameCheck = timestamp;

            const cropCanvas = drawCroppedFrame();
            if (!cropCanvas) {
              return;
            }

            try {
              const result = reader.decodeFromCanvas(cropCanvas);
              const text = result.getText()?.trim();
              if (text) {
                emitDetection(text);
              }
            } catch {
              // Vizör alanında henüz barkod yok (NotFoundException normaldir).
            }
          };

          rafIdRef.current = window.requestAnimationFrame(zxingLoop);
        } catch (err) {
          cleanupResources();
          if (!cancelled) {
            setCameraError(mapCameraErrorMessage(err));
            setIsStarting(false);
          }
        }
      };

      const nativeDetector = await createNativeDetector();
      if (cancelled) {
        cleanupResources();
        return;
      }

      if (nativeDetector) {
        setEngine('native');
        setIsStarting(false);

        let isDetecting = false;
        let lastFrameCheck = 0;
        let fallbackTriggered = false;

        const scanLoop = (timestamp: number) => {
          if (cancelled || fallbackTriggered) {
            return;
          }
          rafIdRef.current = window.requestAnimationFrame(scanLoop);

          if (isDetecting || timestamp - lastFrameCheck < 90) {
            return;
          }
          const cropCanvas = drawCroppedFrame();
          if (!cropCanvas) {
            return;
          }

          isDetecting = true;
          lastFrameCheck = timestamp;

          nativeDetector
            .detect(cropCanvas)
            .then((detected) => {
              if (cancelled || !Array.isArray(detected) || detected.length === 0) {
                return;
              }
              for (const item of detected) {
                const raw = item.rawValue?.trim();
                if (raw) {
                  emitDetection(raw);
                  break;
                }
              }
            })
            .catch((err: unknown) => {
              if (
                !cancelled &&
                !fallbackTriggered &&
                err instanceof DOMException &&
                err.name === 'NotSupportedError'
              ) {
                fallbackTriggered = true;
                if (rafIdRef.current !== null) {
                  window.cancelAnimationFrame(rafIdRef.current);
                  rafIdRef.current = null;
                }
                void startZxingFallback();
              }
            })
            .finally(() => {
              isDetecting = false;
            });
        };

        rafIdRef.current = window.requestAnimationFrame(scanLoop);
        return;
      }

      await startZxingFallback();
    };

    void startScanner();

    return () => {
      cancelled = true;
      cleanupResources();
    };
  }, [enabled, restartTick, cleanupResources, emitDetection]);

  const toggleTorch = useCallback(async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) {
      return;
    }

    const next = !torchOnRef.current;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as TorchConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Cihaz flaş kısıtlamasını desteklemiyor olabilir.
    }
  }, [torchSupported]);

  const restartCamera = useCallback(() => {
    setRestartTick((prev) => prev + 1);
  }, []);

  return {
    videoRef,
    isStarting,
    cameraError,
    engine,
    torchSupported,
    torchOn,
    toggleTorch,
    restartCamera,
  };
}
