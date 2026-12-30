// Phone camera & webcam barcode scanner modal.
// Uses native BarcodeDetector when supported (fast hardware decoding on Android/Chrome),
// and falls back to @zxing/browser (iOS Safari, Firefox, desktop) plus manual/USB input.
"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./BarcodeScannerModal.module.css";

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 1040;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // Ignore audio permission issues
  }
}

export default function BarcodeScannerModal({
  title = "Scan medicine barcode",
  hint = "Point your phone camera at the strip or box barcode (EAN-13 / UPC / QR).",
  onDetected,
  onClose,
}) {
  const videoRef = useRef(null);
  const trackRef = useRef(null);
  const handledRef = useRef(false);

  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [status, setStatus] = useState("Starting camera…");
  const [cameraError, setCameraError] = useState("");
  const [manualCode, setManualCode] = useState("");

  function emitCode(rawValue) {
    const code = String(rawValue ?? "").trim();
    if (!code || handledRef.current) return;
    handledRef.current = true;
    playBeep();
    onDetected(code);
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    let stream = null;
    let rafId = null;
    let zxingControls = null;

    async function startScanner() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Camera access requires HTTPS (or localhost). Enter or scan the barcode manually below."
        );
        setStatus("");
        return;
      }

      try {
        // Prefer the rear camera on phones unless a specific camera was chosen
        const constraints = {
          audio: false,
          video: selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId } }
            : { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        };

        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        await videoEl.play();

        const track = stream.getVideoTracks()[0];
        trackRef.current = track;
        const caps = track?.getCapabilities?.();
        setTorchSupported(Boolean(caps?.torch));

        // Populate camera switcher list once permission is granted
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === "videoinput");
        if (active) setCameras(videoInputs);

        // 1. Native BarcodeDetector (Chrome / Edge / Android)
        if ("BarcodeDetector" in window) {
          setStatus("Camera ready — hold barcode inside the frame.");
          const detector = new window.BarcodeDetector({
            formats: [
              "ean_13",
              "ean_8",
              "upc_a",
              "upc_e",
              "code_128",
              "code_39",
              "itf",
              "qr_code",
              "data_matrix",
            ],
          });

          const tick = async () => {
            if (!active || handledRef.current) return;
            try {
              if (videoEl.readyState >= 2) {
                const found = await detector.detect(videoEl);
                if (found.length > 0 && found[0].rawValue) {
                  emitCode(found[0].rawValue);
                  return;
                }
              }
            } catch {
              // Ignore frame decode errors and continue scanning
            }
            rafId = window.requestAnimationFrame(tick);
          };
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        // 2. Fallback to ZXing for iOS Safari / Firefox
        setStatus("Camera ready (ZXing) — hold barcode steady inside the frame.");
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (!active) return;

        // Stop initial preview stream so ZXing owns the video element cleanly
        stream.getTracks().forEach((t) => t.stop());
        stream = null;

        const reader = new BrowserMultiFormatReader();
        zxingControls = await reader.decodeFromVideoDevice(
          selectedDeviceId || undefined,
          videoEl,
          (result) => {
            if (result && active) {
              emitCode(result.getText());
            }
          }
        );
      } catch (err) {
        if (!active) return;
        setStatus("");
        setCameraError(
          err?.name === "NotAllowedError"
            ? "Camera permission denied. Allow camera access or enter the barcode manually below."
            : err?.message || "Unable to start camera. Enter the barcode manually below."
        );
      }
    }

    startScanner();

    return () => {
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (zxingControls?.stop) zxingControls.stop();
      if (stream) stream.getTracks().forEach((t) => t.stop());
      trackRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDeviceId]);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      // Ignore unsupported torch constraint
    }
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    emitCode(manualCode);
  }

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.dialog}>
        <div className={styles.header}>
          <h2>{title}</h2>
          <button type="button" className={styles.closeBtn} onClick={onClose}>
            Close
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.viewport}>
            <video ref={videoRef} className={styles.video} playsInline muted />
            <div className={styles.reticle}>
              <div className={styles.scanLine} />
            </div>
          </div>

          <div className={styles.controls}>
            {cameras.length > 1 && (
              <select
                className={styles.camSelect}
                value={selectedDeviceId}
                onChange={(e) => {
                  handledRef.current = false;
                  setSelectedDeviceId(e.target.value);
                }}
                aria-label="Choose camera"
              >
                <option value="">Auto (Rear camera)</option>
                {cameras.map((cam, idx) => (
                  <option key={cam.deviceId || idx} value={cam.deviceId}>
                    {cam.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
            {torchSupported && (
              <button type="button" className={styles.torchBtn} onClick={toggleTorch}>
                {torchOn ? "Flashlight Off" : "Flashlight On"}
              </button>
            )}
          </div>

          {status && <p className={styles.status}>{status}</p>}
          {!cameraError && <p className={styles.status}>{hint}</p>}
          {cameraError && <div className={styles.errorBox}>{cameraError}</div>}

          <form className={styles.manualForm} onSubmit={handleManualSubmit}>
            <input
              type="text"
              className={styles.manualInput}
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Or type / USB-scan barcode (e.g. 8901148201019)"
              aria-label="Manual barcode entry"
            />
            <button type="submit" className={styles.submitBtn}>
              Use code
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
