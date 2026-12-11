import { RefreshCw, Video } from 'lucide-react';
import mpegts from 'mpegts.js';
import { useEffect, useRef, useState } from 'react';
import { api, getAuthToken } from '@/api';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

interface Props {
  printerId: string;
  printerName: string;
  protocol: 'mjpeg' | 'flv' | 'webrtc' | 'none';
  available: boolean;
}

/**
 * Multi-protocol Live Camera Player consuming the authenticated Backend proxy
 * (`/api/printers/:id/camera-stream?token=...`):
 * - Elegoo CC1 / CC2 (`mjpeg`): native low-latency `<img>` stream
 * - Anycubic Kobra X (`flv`): `mpegts.js` low-latency HTTP-FLV `<video>` player
 */
export function CameraPlayer({ printerId, printerName, protocol, available }: Props) {
  const { bi } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [streamError, setStreamError] = useState<string | null>(null);

  const token = getAuthToken();
  const proxyUrl = token
    ? `/api/printers/${encodeURIComponent(printerId)}/camera-stream?token=${encodeURIComponent(token)}&r=${retryKey}`
    : null;

  // Explicitly release MJPEG HTTP/1.1 connection on unmount so browser connection pool never starves
  useEffect(() => {
    return () => {
      if (imgRef.current) {
        imgRef.current.src = '';
      }
    };
  }, []);

  useEffect(() => {
    setStreamError(null);
    if (!available || protocol !== 'flv' || !proxyUrl || !videoRef.current) return;

    if (!mpegts.isSupported()) {
      setStreamError(
        bi('Trình duyệt không hỗ trợ phát HTTP-FLV MSE.', 'Browser does not support HTTP-FLV MSE playback.'),
      );
      return;
    }

    const player = mpegts.createPlayer(
      {
        type: 'flv',
        isLive: true,
        url: proxyUrl,
        hasAudio: false,
      },
      {
        enableWorker: false,
        enableStashBuffer: false,
        liveBufferLatencyChasing: true,
        autoCleanupSourceBuffer: true,
      },
    );

    player.attachMediaElement(videoRef.current);
    player.load();
    void player.play()?.catch(() => {
      /* autoplay policy handled by muted attribute */
    });

    player.on(mpegts.Events.ERROR, (_type: unknown, detail: unknown) => {
      setStreamError(
        bi(`Luồng FLV không khả dụng (${String(detail)})`, `FLV stream unavailable (${String(detail)})`),
      );
    });

    return () => {
      try {
        player.pause();
        player.unload();
        player.detachMediaElement();
        player.destroy();
      } catch {
        /* ignore cleanup errors */
      }
    };
  }, [available, protocol, proxyUrl]);

  // WebRTC / WHEP low-latency playback via MediaMTX (e.g. Bambu X1C / H2D / P2S RTSPS bridge)
  useEffect(() => {
    if (!available || protocol !== 'webrtc' || !videoRef.current) return;
    let cancelled = false;
    let pc: RTCPeerConnection | null = null;
    setStreamError(null);

    void (async () => {
      try {
        const info = await api.getPrinterCameraInfo(printerId);
        if (cancelled) return;
        if (!info.webrtcUrl) {
          setStreamError(
            bi(
              'MediaMTX WebRTC chưa được cấu hình cho luồng RTSPS máy này.',
              'MediaMTX WebRTC bridge is not configured for this RTSPS camera.',
            ),
          );
          return;
        }
        const whepUrl = `${info.webrtcUrl.replace(/\/$/, '')}/whep`;
        pc = new RTCPeerConnection({ iceServers: [] });
        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.ontrack = (ev) => {
          if (videoRef.current && ev.streams[0]) {
            videoRef.current.srcObject = ev.streams[0];
            void videoRef.current.play().catch(() => {});
          }
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        const res = await fetch(whepUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/sdp' },
          body: offer.sdp,
        });
        if (!res.ok) throw new Error(`WHEP HTTP ${res.status}`);
        const answerSdp = await res.text();
        if (!cancelled && pc) {
          await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
        }
      } catch (err) {
        if (!cancelled) {
          setStreamError(
            bi(
              `Không thể kết nối luồng WebRTC (${(err as Error).message})`,
              `WebRTC stream error (${(err as Error).message})`,
            ),
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      if (pc) {
        try {
          pc.close();
        } catch {
          /* ignore */
        }
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [available, protocol, printerId, retryKey]);

  if (!available || !proxyUrl || protocol === 'none') {
    return (
      <div className="flex flex-col items-center gap-2 text-muted-foreground">
        <Video className="h-8 w-8 opacity-40" />
        <span>{bi('Không có tín hiệu camera trực tiếp', 'No live camera signal')}</span>
      </div>
    );
  }

  if (streamError) {
    return (
      <div className="flex flex-col items-center gap-2.5 px-4 text-center text-muted-foreground">
        <Video className="h-8 w-8 opacity-40" />
        <span className="text-xs">{streamError}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setStreamError(null);
            setRetryKey((k) => k + 1);
          }}
        >
          <RefreshCw className="h-3.5 w-3.5" /> {bi('Thử kết nối lại', 'Retry Stream')}
        </Button>
      </div>
    );
  }

  if (protocol === 'mjpeg') {
    return (
      <img
        ref={imgRef}
        key={retryKey}
        src={proxyUrl}
        alt={`${printerName} live camera`}
        decoding="async"
        className="h-full w-full object-contain"
        onError={() =>
          setStreamError(
            bi(
              'Không thể kết nối luồng camera MJPEG trên máy in',
              'MJPEG camera stream unreachable on printer',
            ),
          )
        }
      />
    );
  }

  if (protocol === 'flv' || protocol === 'webrtc') {
    return <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-contain" />;
  }

  return (
    <div className="flex flex-col items-center gap-2 text-muted-foreground">
      <Video className="h-8 w-8 opacity-40" />
      <span>Camera protocol ({String(protocol).toUpperCase()})</span>
    </div>
  );
}
