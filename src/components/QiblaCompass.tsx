"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MapPin, Info, Locate, ArrowUp, Loader2, Compass, CheckCircle2 } from "lucide-react";

interface QiblaCompassProps {
  qiblaAngle: number | null;
  distance: number | null;
  onRequestLocation: () => void;
  isLoading: boolean;
  error: string | null;
}

const KaabaIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 64 64" fill="currentColor" className={className}>
    {/* Kaaba Cube Outline */}
    <path d="M32 8 L54 18 L54 44 L32 54 L10 44 L10 18 Z" fill="#18181b" stroke="#d4a253" strokeWidth="2.5" strokeLinejoin="round" />
    {/* Side shading for 3D look */}
    <path d="M32 8 L32 54 L10 44 L10 18 Z" fill="#09090b" opacity="0.65" />
    {/* Kiswah Gold Band (Hizam) */}
    <path d="M10 24 L32 14 L54 24 L54 27 L32 17 L10 27 Z" fill="#d4a253" />
    {/* Kaaba Door */}
    <path d="M36 29 L46 34 L46 47 L36 42 Z" fill="#d4a253" opacity="0.95" />
  </svg>
);

export function QiblaCompass({ qiblaAngle, distance, onRequestLocation, isLoading, error }: QiblaCompassProps) {
  const [deviceHeading, setDeviceHeading] = useState<number>(0);
  const [continuousQiblaAngle, setContinuousQiblaAngle] = useState<number>(0);
  const [isSupported, setIsSupported] = useState<boolean>(true);
  const [locationName, setLocationName] = useState<string>("جاري تحديد الموقع...");
  const [distanceText, setDistanceText] = useState<string>("");
  const [requiresPermission, setRequiresPermission] = useState<boolean>(false);
  const [lastAligned, setLastAligned] = useState<boolean>(false);

  const rawHeadingRef = useRef<number>(0);
  const accumulatedHeadingRef = useRef<number>(0);
  const accumulatedQiblaRef = useRef<number>(0);
  const lastHeadingTimeRef = useRef<number>(0);

  // Compass listener callback using shortest-delta accumulation (eliminates 360° wrap-around spin)
  const handleOrientation = useCallback((e: any) => {
    let heading: number | null = null;
    if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
      heading = ((e.webkitCompassHeading % 360) + 360) % 360;
    } else if (typeof e.alpha === "number" && !Number.isNaN(e.alpha)) {
      heading = ((360 - e.alpha) % 360 + 360) % 360;
    }
    if (heading !== null) {
      const now = Date.now();
      const prevRaw = rawHeadingRef.current;
      const delta = ((heading - prevRaw + 540) % 360) - 180;
      if (now - lastHeadingTimeRef.current > 40 || Math.abs(delta) > 1.5) {
        lastHeadingTimeRef.current = now;
        rawHeadingRef.current = heading;
        accumulatedHeadingRef.current += delta;
        setDeviceHeading(accumulatedHeadingRef.current);
      }
    }
  }, []);

  // Handle device orientation for real-time compass
  useEffect(() => {
    if (typeof window !== "undefined") {
      if (typeof DeviceOrientationEvent !== "undefined") {
        const DeviceOrientationEventAny = DeviceOrientationEvent as any;
        if (typeof DeviceOrientationEventAny.requestPermission === "function") {
          setRequiresPermission(true);
        }
      }

      const hasAbsolute = "ondeviceorientationabsolute" in window;
      const hasDeviceOrientation = typeof DeviceOrientationEvent !== "undefined" && "DeviceOrientationEvent" in window;

      if (hasAbsolute) {
        const win = window as any;
        win.addEventListener("deviceorientationabsolute", handleOrientation, true);
      } else if (hasDeviceOrientation) {
        window.addEventListener("deviceorientation", handleOrientation as any, true);
      } else {
        setIsSupported(false);
      }
    }

    return () => {
      if (typeof window !== "undefined") {
        const win = window as any;
        win.removeEventListener("deviceorientationabsolute", handleOrientation, true);
        window.removeEventListener("deviceorientation", handleOrientation as any, true);
      }
    };
  }, [handleOrientation]);

  // Request iOS Sensor Permissions
  const requestSensorPermission = async () => {
    if (typeof window !== "undefined" && typeof DeviceOrientationEvent !== "undefined") {
      const DeviceOrientationEventAny = DeviceOrientationEvent as any;
      if (typeof DeviceOrientationEventAny.requestPermission === "function") {
        try {
          const response = await DeviceOrientationEventAny.requestPermission();
          if (response === "granted") {
            setRequiresPermission(false);
            const hasAbsolute = "ondeviceorientationabsolute" in window;
            if (hasAbsolute) {
              const win = window as any;
              win.addEventListener("deviceorientationabsolute", handleOrientation, true);
            } else {
              window.addEventListener("deviceorientation", handleOrientation as any, true);
            }
          } else {
            alert("تم رفض صلاحية مستشعر الاتجاه.");
          }
        } catch (err) {
          console.error("Error requesting device orientation permission:", err);
        }
      }
    }
  };

  // Real Distance & Location Name
  useEffect(() => {
    if (qiblaAngle !== null && distance !== null) {
      setDistanceText(distance.toLocaleString("ar-EG") + " كم");
      setLocationName("مكة المكرمة، السعودية");
    }
  }, [qiblaAngle, distance]);

  const handleActivate = async () => {
    if (requiresPermission) {
      await requestSensorPermission();
    }
    onRequestLocation();
  };

  const normalizedHeading = ((deviceHeading % 360) + 360) % 360;
  const relativeQiblaAngle = qiblaAngle !== null ? (qiblaAngle - normalizedHeading + 360) % 360 : 0;
  const isAligned = qiblaAngle !== null && (Math.abs(relativeQiblaAngle) < 6 || Math.abs(relativeQiblaAngle - 360) < 6);

  // Shortest-delta continuous angle for Qibla indicator so it never spins 358° across 0°/360°
  useEffect(() => {
    const prevMod = ((accumulatedQiblaRef.current % 360) + 360) % 360;
    const delta = ((relativeQiblaAngle - prevMod + 540) % 360) - 180;
    accumulatedQiblaRef.current += delta;
    setContinuousQiblaAngle(accumulatedQiblaRef.current);
  }, [relativeQiblaAngle]);

  // Vibration on Alignment
  useEffect(() => {
    if (isAligned && !lastAligned) {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(100);
        } catch (_) { }
      }
    }
    setLastAligned(isAligned);
  }, [isAligned, lastAligned]);

  const LABEL = "text-[10px] font-black text-accent uppercase tracking-widest";

  return (
    <div className="w-full flex flex-col items-center gap-7 animate-premium-in font-arabic">
      {/* Top Status Card */}
      <div className="sanctuary-panel w-full max-w-md p-5 relative overflow-hidden">
        <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-accent/12 flex items-center justify-center text-accent border border-accent/30 shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="flex flex-col text-right">
              <span className={LABEL}>وجهة القبلة</span>
              <span className="text-sm font-black text-foreground">
                {qiblaAngle !== null ? locationName : "غير محدد بعد"}
              </span>
            </div>
          </div>

          {qiblaAngle !== null && (
            <div className="text-left bg-secondary/70 border border-border rounded-2xl px-3.5 py-2 shrink-0">
              <span className={LABEL}>المسافة للكعبة</span>
              <p className="text-sm font-black text-primary mt-0.5">{distanceText}</p>
            </div>
          )}
        </div>
      </div>

      {/* Main Compass Sanctuary Medallion */}
      <div className="sanctuary-panel p-6 sm:p-8 flex flex-col items-center justify-center relative overflow-hidden w-full max-w-md">
        <div className="sanctuary-canopy-glow absolute inset-0 pointer-events-none opacity-65" />

        {/* Alignment Status Pill */}
        {qiblaAngle !== null && (
          <div
            className={`relative z-10 mb-6 inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs font-black transition-all duration-300 ${
              isAligned
                ? "bg-primary text-primary-foreground border-primary shadow-md"
                : "sanctuary-pill text-muted-foreground"
            }`}
          >
            {isAligned ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>أنت متجه نحو القبلة تماماً</span>
              </>
            ) : (
              <>
                <Compass className="w-3.5 h-3.5 text-accent" />
                <span>أدر الجهاز حتى تتطابق الكعبة مع السهم</span>
              </>
            )}
          </div>
        )}

        {/* Compass Dial Area */}
        <div
          className={`relative w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center rounded-full bg-background/90 border-2 transition-colors duration-500 shadow-inner ${
            isAligned ? "border-primary shadow-[0_0_40px_hsl(var(--primary)/0.25)]" : "border-accent/35"
          }`}
        >
          {/* Decorative Architectural Rings */}
          <div className="absolute inset-2 border border-border/80 rounded-full pointer-events-none" />
          <div className="absolute inset-6 border border-accent/25 rounded-full pointer-events-none" />
          <div className="absolute inset-14 border border-dashed border-border rounded-full pointer-events-none" />
          <div className="absolute inset-24 border border-primary/15 rounded-full pointer-events-none" />

          {/* Serene Emerald Glow when aligned */}
          <AnimatePresence>
            {isAligned && (
              <motion.div
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1.05 }}
                exit={{ opacity: 0, scale: 0.85 }}
                className="absolute inset-10 bg-primary/15 rounded-full blur-[32px] pointer-events-none"
              />
            )}
          </AnimatePresence>

          {/* Compass Dial (Rotates with device) */}
          <motion.div
            className="absolute inset-0"
            animate={{ rotate: -deviceHeading }}
            transition={{ type: "spring", stiffness: 55, damping: 18 }}
          >
            {/* Degree Marks */}
            {[...Array(72)].map((_, i) => (
              <div
                key={i}
                className="absolute top-1.5 bottom-1/2 left-1/2 w-[1.5px] origin-bottom"
                style={{ transform: `translateX(-50%) rotate(${i * 5}deg)` }}
              >
                <div
                  className={`w-full rounded-full ${
                    i % 18 === 0
                      ? "h-3.5 bg-accent"
                      : i % 6 === 0
                        ? "h-2 bg-foreground/45"
                        : "h-1 bg-foreground/15"
                  }`}
                />
              </div>
            ))}

            {/* Cardinals in Arabic (ش = شمال, ق = شرق, ج = جنوب, غ = غرب) */}
            {["ش", "ق", "ج", "غ"].map((d, i) => (
              <div
                key={d}
                className={`absolute inset-0 flex items-start justify-center text-xs font-black pt-6 ${
                  i === 0 ? "text-accent" : "text-muted-foreground"
                }`}
                style={{ transform: `rotate(${i * 90}deg)` }}
              >
                <span style={{ transform: `rotate(${-i * 90}deg)` }}>{d}</span>
              </div>
            ))}
          </motion.div>

          {/* Qibla Indicator (Kaaba and Target Indicator) */}
          <motion.div
            className="absolute inset-0 z-30"
            animate={{ rotate: continuousQiblaAngle }}
            transition={{ type: "spring", stiffness: 45, damping: 15 }}
          >
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-5 flex flex-col items-center">
              {/* 3D Kaaba Icon with dynamic alignment states */}
              <div
                className={`p-2.5 rounded-full transition-all duration-500 shadow-lg relative border-2 ${
                  isAligned
                    ? "bg-primary border-accent scale-110 shadow-[0_8px_24px_hsl(var(--primary)/0.4)]"
                    : "bg-card border-accent/55"
                }`}
              >
                <KaabaIcon className="w-9 h-9" />
                {isAligned && (
                  <span className="absolute -inset-1.5 rounded-full border-2 border-primary animate-ping opacity-60" />
                )}
              </div>

              {/* Direction Pointer arrow */}
              <div className={`mt-2 flex flex-col items-center transition-all ${isAligned ? "scale-105" : "opacity-90"}`}>
                <ArrowUp
                  className={`w-5 h-5 ${
                    isAligned ? "text-primary animate-bounce" : "text-accent"
                  }`}
                />
                <div
                  className={`mt-1 px-3 py-1 rounded-full text-[10px] font-black tracking-wide border transition-all ${
                    isAligned
                      ? "bg-primary text-primary-foreground border-primary shadow-md"
                      : "bg-card/95 border-accent/40 text-foreground shadow-sm"
                  }`}
                >
                  {isAligned ? "القبلة هنا" : "اتجاه القبلة"}
                </div>
              </div>
            </div>
          </motion.div>

          {/* Center Pivot Point */}
          <div className="relative w-12 h-12 rounded-full bg-card border-2 border-accent/40 shadow-md flex items-center justify-center z-40">
            <div
              className={`w-3 h-3 rounded-full transition-all duration-500 ${
                isAligned
                  ? "bg-primary shadow-[0_0_14px_hsl(var(--primary)/0.85)] scale-110"
                  : "bg-accent/70"
              }`}
            />
          </div>
        </div>

        {/* Angle Readout & Actions */}
        <div className="relative z-10 flex flex-col items-center gap-4 mt-7 w-full">
          <div className="flex flex-col items-center">
            <span
              className={`text-5xl font-black tracking-tighter tabular-nums transition-colors ${
                isAligned ? "text-primary" : "text-foreground"
              }`}
              style={{ direction: "ltr" }}
            >
              {qiblaAngle !== null ? Math.round(relativeQiblaAngle) : "--"}°
            </span>
            <span className="text-[11px] font-black text-muted-foreground tracking-[0.2em] mt-1">
              زاوية الانحراف عن القبلة
            </span>
          </div>

          {!isSupported && (
            <p className="text-[11px] font-bold text-muted-foreground text-center">
              هذا المتصفح لا يدعم مستشعر البوصلة الحية — يُعرض اتجاه القبلة الثابت من الشمال.
            </p>
          )}

          {requiresPermission && qiblaAngle !== null && (
            <button
              type="button"
              onClick={requestSensorPermission}
              className="flex items-center gap-2 bg-accent/12 border border-accent/35 px-5 py-2.5 rounded-2xl text-accent font-black text-xs hover:bg-accent/20 transition-all"
            >
              <Compass className="w-4 h-4 animate-spin" style={{ animationDuration: "6s" }} />
              <span>تفعيل مستشعر البوصلة (iOS)</span>
            </button>
          )}

          {qiblaAngle === null ? (
            <button
              type="button"
              onClick={handleActivate}
              disabled={isLoading}
              className="sanctuary-btn-primary px-8 py-3.5 rounded-2xl font-black text-sm flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
            >
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Locate className="w-5 h-5" />}
              <span>تحديد الاتجاه والموقع</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleActivate}
              disabled={isLoading}
              className="sanctuary-pill px-5 py-2 text-xs font-black hover:border-primary/40 flex items-center gap-2 transition-all disabled:opacity-50"
            >
              {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> : <Locate className="w-3.5 h-3.5 text-primary" />}
              <span>إعادة تحديث الموقع</span>
            </button>
          )}
        </div>
      </div>

      {/* Required verification message from responsible source */}
      <div className="sanctuary-panel w-full max-w-md p-4 text-right flex items-start gap-3 border-accent/35 bg-accent/[0.06]">
        <Info className="w-5 h-5 text-accent shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-xs font-black text-accent">تنبيه هام للتحقق من الاتجاه:</p>
          <p className="text-[11px] text-muted-foreground leading-relaxed font-bold">
            البوصلة الإلكترونية للهواتف قد تتأثر بالمجالات المغناطيسية أو المعادن المحيطة. للحصول على أقصى دقة، يُرجى دائماً التحقق من اتجاه القبلة من مصدر موثوق ومسؤول (أقرب مسجد لديك).
          </p>
        </div>
      </div>

      {error && (
        <div className="w-full max-w-md bg-destructive/10 border border-destructive/30 text-destructive px-5 py-3 rounded-2xl text-xs font-black text-center animate-shake">
          {error}
        </div>
      )}
    </div>
  );
}
