"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, MapPin, Square, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslations } from "@/components/translation-provider";

export type PaoGpsCapture = { latitude: number; longitude: number; accuracy: number; capturedAt: string };

export function PaoCaptureEvidence({
  photos,
  onPhotosChange,
  video,
  onVideoChange,
  duration,
  onDurationChange,
  gps,
  onGpsChange,
  showPhotos = true,
  showGps = true,
}: {
  photos: File[];
  onPhotosChange: (files: File[]) => void;
  video: File | null;
  onVideoChange: (file: File | null) => void;
  duration: number;
  onDurationChange: (seconds: number) => void;
  gps: PaoGpsCapture | null;
  onGpsChange: (location: PaoGpsCapture) => void;
  showPhotos?: boolean;
  showGps?: boolean;
}) {
  const t = useTranslations();
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [recording, setRecording] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [photoError, setPhotoError] = useState("");

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000)), 250);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(() => () => {
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const onPhotoSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    const combined = [...photos, ...files].slice(0, 5);
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const stale = combined.some((file) => file.lastModified < cutoff || file.lastModified > Date.now() + 5 * 60 * 1000);
    if (files.length + photos.length > 5) setPhotoError(t("dashboard.pao.properties.evidence.photoLimit"));
    else if (stale) setPhotoError(t("dashboard.pao.properties.evidence.photoRecent"));
    else setPhotoError("");
    onPhotosChange(stale ? photos : combined);
    event.target.value = "";
  };

  const captureLocation = () => {
    if (!navigator.geolocation) return setPhotoError(t("dashboard.pao.properties.evidence.gpsUnsupported"));
    setGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onGpsChange({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, capturedAt: new Date().toISOString() });
        setGettingLocation(false);
      },
      (error) => {
        setPhotoError(t("dashboard.pao.properties.evidence.gpsPermission"));
        setGettingLocation(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  };

  useEffect(() => {
    if (showGps) captureLocation();
    // Capture the property coordinates as soon as the form is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showGps]);

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        setPhotoError(t("dashboard.pao.properties.evidence.cameraUnsupported"));
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = stream;
      const mimeType = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 1_500_000 } : { videoBitsPerSecond: 1_500_000 });
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const seconds = Math.round((Date.now() - startedAtRef.current) / 1000);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
        const extension = blob.type.includes("mp4") ? "mp4" : "webm";
        onVideoChange(new File([blob], `pao-live-${Date.now()}.${extension}`, { type: blob.type, lastModified: Date.now() }));
        onDurationChange(seconds);
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setRecording(false);
      };
      startedAtRef.current = Date.now();
      setElapsed(0);
      setRecording(true);
      recorder.start(500);
      stopTimerRef.current = setTimeout(() => recorder.stop(), 45_000);
    } catch (error: any) {
      setPhotoError(t("dashboard.pao.properties.evidence.cameraError"));
    }
  };

  const stopRecording = () => {
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Camera className="h-5 w-5" />{t("dashboard.pao.properties.evidence.title")}</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        {showPhotos ? (
          <div className="space-y-2">
            <label htmlFor="pao-photos" className="text-sm font-medium">{t("dashboard.pao.properties.evidence.photos")}</label>
            <input id="pao-photos" type="file" accept="image/*" capture="environment" multiple onChange={onPhotoSelection} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-purple-50 file:px-4 file:py-2 file:font-medium file:text-plp-purple" />
            <p className="text-xs text-gray-500">{t("dashboard.pao.properties.evidence.photoCount", { count: photos.length })}</p>
          </div>
        ) : null}
        {showGps ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={captureLocation} disabled={gettingLocation}>
              <MapPin className="mr-2 h-4 w-4" />{gettingLocation ? t("dashboard.pao.properties.evidence.capturingGps") : gps ? t("dashboard.pao.properties.evidence.refreshGps") : t("dashboard.pao.properties.evidence.captureGps")}
            </Button>
            {gps && <span className="text-xs text-emerald-700">{t("dashboard.pao.properties.evidence.gpsAccuracy", { accuracy: Math.round(gps.accuracy) })}</span>}
          </div>
        ) : null}
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("dashboard.pao.properties.evidence.video")}</p>
          <div className="flex flex-wrap items-center gap-3">
            {!recording ? (
              <Button type="button" variant="outline" onClick={startRecording}><Video className="mr-2 h-4 w-4" />{t("dashboard.pao.properties.evidence.record")}</Button>
            ) : (
              <Button type="button" variant="destructive" onClick={stopRecording}><Square className="mr-2 h-4 w-4" />{t("dashboard.pao.properties.evidence.stop", { seconds: elapsed })}</Button>
            )}
            {video && <span className={`text-xs ${duration >= 10 && duration <= 45 ? "text-emerald-700" : "text-red-700"}`}>{duration >= 10 && duration <= 45 ? t("dashboard.pao.properties.evidence.videoReady", { seconds: duration }) : t("dashboard.pao.properties.evidence.videoDurationError", { seconds: duration })}</span>}
          </div>
        </div>
        {photoError && <p role="alert" className="text-sm text-red-600">{photoError}</p>}
      </CardContent>
    </Card>
  );
}
