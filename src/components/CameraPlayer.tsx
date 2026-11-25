import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Video } from 'lucide-react';
import mpegts from 'mpegts.js';
import { getAuthToken } from '@/api';
import { Button } from '@/components/ui/button';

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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [streamError, setStreamError] = useState<string | null>(null);

  const token = getAuthToken();
  const proxyUrl = token
    ? `/api/printers/${encodeURIComponent(printerId)}/camera-stream?token=${encodeURIComponent(token)}&r=${retryKey}`
    : null;

  useEffect(() => {
    setStreamError(null);
    if (!available || protocol !== 'flv' || !proxyUrl || !videoRef.current) return;

    if (!mpegts.isSupported()) {
      setStreamError('Browser does not support HTTP-FLV MSE playback.');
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
      setStreamError(`FLV stream unavailable (${String(detail)})`);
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

  if (!available || !proxyUrl || protocol === 'none') {
    return (
      <div className="flex flex-col items-center gap-2 text-muted-foreground">
        <Video className="h-8 w-8 opacity-40" />
        <span>No live camera signal</span>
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
          <RefreshCw className="h-3.5 w-3.5" /> Retry Stream
        </Button>
      </div>
    );
  }

  if (protocol === 'mjpeg') {
    return (
      <img
        key={retryKey}
        src={proxyUrl}
        alt={`${printerName} live camera`}
        className="h-full w-full object-contain"
        onError={() => setStreamError('MJPEG camera stream unreachable on printer')}
      />
    );
  }

  if (protocol === 'flv') {
    return (
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className="h-full w-full object-contain"
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 text-muted-foreground">
      <Video className="h-8 w-8 opacity-40" />
      <span>Camera protocol ({protocol.toUpperCase()})</span>
    </div>
  );
}
