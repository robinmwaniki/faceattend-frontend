import { useEffect, useRef, useState } from "react";

type CameraState = "idle" | "requesting" | "ready" | "denied" | "unavailable" | "error";

interface CameraCapturePanelProps {
  disabled?: boolean;
}

function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

export function CameraCapturePanel({ disabled = false }: CameraCapturePanelProps) {
  const [state, setState] = useState<CameraState>("idle");
  const [message, setMessage] = useState("Camera access starts only after an operator selects Start camera.");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const requestGenerationRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestGenerationRef.current += 1;
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!disabled) return;
    requestGenerationRef.current += 1;
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState("idle");
    setMessage("Camera access is disabled for this kiosk session.");
  }, [disabled]);

  function stopCamera() {
    requestGenerationRef.current += 1;
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState("idle");
    setMessage("Camera stopped. No image was captured or uploaded.");
  }

  async function startCamera() {
    if (disabled || state === "requesting" || state === "ready") return;

    const requestGeneration = ++requestGenerationRef.current;
    const getUserMedia = navigator.mediaDevices?.getUserMedia;
    if (!getUserMedia) {
      setState("unavailable");
      setMessage("This browser does not support camera access. Use the approved manual attendance fallback and contact HR.");
      return;
    }

    setState("requesting");
    setMessage("Waiting for camera permission…");

    try {
      const stream = await getUserMedia.call(navigator.mediaDevices, {
        audio: false,
        video: { facingMode: "user" },
      });

      if (!mountedRef.current || requestGeneration !== requestGenerationRef.current || disabled) {
        stopStream(stream);
        return;
      }

      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) {
        stopStream(stream);
        setState("unavailable");
        setMessage("No video camera track is available. Check the kiosk camera or use the approved manual attendance fallback.");
        return;
      }

      videoTrack.addEventListener("ended", () => {
        stopStream(stream);
        if (streamRef.current === stream) {
          streamRef.current = null;
          if (videoRef.current) videoRef.current.srcObject = null;
          setState("unavailable");
          setMessage("The camera disconnected. Attendance is unavailable; use the approved manual fallback and contact HR.");
        }
      }, { once: true });

      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setState("ready");
      setMessage("Camera preview is active on this kiosk. No image is captured, stored, or transmitted.");
    } catch (error) {
      if (!mountedRef.current || requestGeneration !== requestGenerationRef.current || disabled) return;
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setState("denied");
        setMessage("Camera permission was denied. Allow camera access in the browser or use the approved manual attendance fallback.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setState("unavailable");
        setMessage("No camera was found. Check the kiosk camera connection or use the approved manual attendance fallback.");
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        setState("unavailable");
        setMessage("The camera is busy or unavailable. Close other apps using it, then try again or use the approved manual attendance fallback.");
      } else {
        setState("error");
        setMessage("The camera could not be started. Try again or use the approved manual attendance fallback.");
      }
    }
  }

  return (
    <section className="camera-panel" aria-labelledby="camera-panel-title" aria-busy={state === "requesting"}>
      <div className="camera-panel__heading">
        <div>
          <p className="eyebrow">KIOSK CAMERA</p>
          <h2 id="camera-panel-title">Camera readiness</h2>
        </div>
        <span className={`camera-panel__state camera-panel__state--${state}`} role="status" aria-live="polite">
          {state === "ready" ? "Preview active" : state === "requesting" ? "Requesting access" : state === "idle" ? "Not started" : state === "denied" ? "Permission denied" : state === "unavailable" ? "Unavailable" : "Camera error"}
        </span>
      </div>
      <p className="camera-panel__message">{message}</p>
      {state === "ready" && (
        <video ref={videoRef} className="camera-panel__preview" autoPlay muted playsInline aria-label="Live kiosk camera preview" />
      )}
      <div className="camera-panel__actions">
        <button type="button" onClick={startCamera} disabled={disabled || state === "requesting" || state === "ready"}>
          {state === "requesting" ? "Requesting…" : "Start camera"}
        </button>
        <button type="button" className="admin-button--secondary" onClick={stopCamera} disabled={state !== "ready" && state !== "requesting"}>
          Stop camera
        </button>
      </div>
      <p className="camera-panel__privacy">Camera access is user-initiated. This preview does not take photographs, perform recognition, or send media to a server.</p>
    </section>
  );
}
