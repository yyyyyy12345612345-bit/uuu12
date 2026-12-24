"use client";

import React from "react";
import {
  AbsoluteFill,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
  Video,
  Audio,
  Sequence,
  Easing,
  staticFile,
  random
} from "remotion";

const isVideoUrl = (url?: string) => {
  if (!url) return false;
  const videoExtensions = /\.(mp4|webm|mov|ogg|m4v|3gp|flv|avi)(\?.*|#.*)?$/i;
  return videoExtensions.test(url) || url.includes("pexels.com/video") || url.includes("vimeo.com/external") || url.includes("videos.pexels.com");
};

function resolveMedia(src?: string): string {
  if (!src) return "";
  if (src.startsWith("http://") || src.startsWith("https://") || src.startsWith("//") || src.startsWith("file://")) {
    return src;
  }
  return staticFile(src);
}

// ── فلاتر الخلفية السينمائية (24 فلتر) ──
const FILTER_MAP: Record<string, string> = {
  none: "none",
  vintage: "sepia(0.5) contrast(1.1) brightness(0.9)",
  cool: "saturate(0.8) hue-rotate(20deg) brightness(1.05)",
  warm: "saturate(1.3) hue-rotate(-10deg) brightness(1.05)",
  bw: "grayscale(1) contrast(1.2)",
  dramatic: "contrast(1.4) brightness(0.7) saturate(1.2)",
  blur: "blur(20px) brightness(0.8)",
  invert: "invert(1) hue-rotate(180deg)",
  midnight: "brightness(0.5) contrast(1.3) saturate(0.7) hue-rotate(20deg)",
  oceanic: "hue-rotate(30deg) brightness(1.05) saturate(1.2) contrast(1.1)",
  sepia: "sepia(1) contrast(0.9) brightness(1.1)",
  saturated: "saturate(2.2) contrast(1.15)",
  cinematic: "contrast(1.25) brightness(0.85) saturate(1.1) sepia(0.15)",
  golden: "sepia(0.35) contrast(1.15) brightness(1.05) saturate(1.3) hue-rotate(-5deg)",
  teal_orange: "contrast(1.2) saturate(1.25) hue-rotate(-15deg) sepia(0.1) brightness(0.9)",
  noir: "grayscale(1) contrast(1.7) brightness(0.75)",
  dreamy: "saturate(0.95) brightness(1.15) contrast(0.9) blur(1.5px)",
  neon: "saturate(2) hue-rotate(60deg) brightness(1.25) contrast(1.1)",
  pastel: "saturate(0.65) brightness(1.2) contrast(0.95)",
  lut_autumn: "sepia(0.2) saturate(1.45) hue-rotate(-20deg) contrast(1.15) brightness(0.95)",
  lut_forest: "hue-rotate(50deg) saturate(1.25) contrast(1.2) brightness(0.85)",
  high_contrast: "contrast(1.5) saturate(1.35) brightness(1.1)",
  faded: "contrast(0.8) brightness(1.15) saturate(0.65)",
  vignette: "brightness(0.95) contrast(1.05)",
  cross_process: "contrast(1.35) saturate(1.15) hue-rotate(10deg) sepia(0.12)"
};

const FONT_IMPORTS: Record<string, string> = {
  "Amiri": "Amiri:wght@400;700",
  "Noto Naskh Arabic": "Noto+Naskh+Arabic:wght@400;500;600;700",
  "Scheherazade New": "Scheherazade+New:wght@400;500;600;700",
  "Lateef": "Lateef:wght@200;300;400;500;600;700;800",
  "Cairo": "Cairo:wght@200;300;400;500;600;700;800;900",
  "Tajawal": "Tajawal:wght@200;300;400;500;700;800;900",
  "Reem Kufi": "Reem+Kufi:wght@400;700",
  "Lalezar": "Lalezar",
  "El Messiri": "El+Messiri:wght@500;700",
  "Almarai": "Almarai:wght@400;700",
  "Aref Ruqaa": "Aref+Ruqaa",
  "Alexandria": "Alexandria:wght@400;700",
};

interface Verse {
  id: number;
  text: string;
  translation: string;
  audio: string;
  durationInFrames?: number;
  startFrame?: number;
}

interface MainVideoProps {
  surahName: string;
  verses: Verse[];
  backgroundUrl: string;
  textColor: string;
  fontSize: number;
  fontWeight?: string | number;
  fontFamily?: string;
  filter?: string;
  overlay?: string;
  animation?: string;
  textPosition?: "top" | "center" | "bottom";
  textVerticalOffset?: number;
  userPlan?: string;
  ayahDecoration?: string;
  videoTemplate?: string;
  showDetoxTitle?: boolean;
  detoxTitleText?: string;
  showDetoxTimer?: boolean;
  showDetoxProgressBar?: boolean;
  showTiktokUI?: boolean;
  tiktokLikes?: string;
  tiktokComments?: string;
  tiktokBookmarks?: string;
  tiktokShares?: string;
  tiktokAccountName?: string;
  tiktokCaption?: string;
  tiktokSearchQuery?: string;
  showVerseText?: boolean;
}

export const MainVideo: React.FC<MainVideoProps> = ({
  surahName,
  verses = [],
  backgroundUrl,
  textColor = "#ffffff",
  fontSize = 60,
  fontWeight = 700,
  fontFamily = "Amiri",
  filter = "none",
  overlay = "none",
  animation = "fade",
  textPosition = "center",
  textVerticalOffset = 0,
  userPlan = "free",
  ayahDecoration = "bracket1",
  videoTemplate = "default",
  showDetoxTitle = true,
  detoxTitleText = "علاج التعفن الدماغي",
  showDetoxTimer = true,
  showDetoxProgressBar = true,
  showVerseText = false,
}) => {
  const { durationInFrames, fps } = useVideoConfig();
  const safeFps = fps || 30;
  const frame = useCurrentFrame();
  const resolvedBg = resolveMedia(backgroundUrl);
  const cssFilter = FILTER_MAP[filter] || "none";
  const fontImport = FONT_IMPORTS[fontFamily] || FONT_IMPORTS["Amiri"];

  // Detox Timer calculation
  const totalSeconds = durationInFrames / safeFps;
  const elapsedSeconds = frame / safeFps;
  const remainingSeconds = Math.max(0, Math.ceil(totalSeconds - elapsedSeconds));
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const formattedTimer = `${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
  const progressRatio = Math.min(1, Math.max(0, elapsedSeconds / (totalSeconds || 1)));

  return (
    <AbsoluteFill style={{ backgroundColor: backgroundUrl ? 'black' : 'transparent' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=${fontImport}&display=swap');
        @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&family=Rubik:wght@700;800;900&family=Inter:wght@800;900&family=IBM+Plex+Sans+Arabic:wght@700;800&display=swap');
      `}</style>

      <AbsoluteFill style={{ backgroundColor: backgroundUrl ? 'black' : 'transparent' }} />

      {/* ── الخلفية المفلترة ── */}
      {resolvedBg && (
        <AbsoluteFill style={{ filter: cssFilter }}>
          {isVideoUrl(backgroundUrl) ? (
            <Video
              src={resolvedBg}
              style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.9 }}
              muted loop crossOrigin="anonymous"
            />
          ) : (
            <AbsoluteFill style={{
              backgroundImage: `url(${resolvedBg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              opacity: 0.9,
            }} />
          )}
        </AbsoluteFill>
      )}

      {/* Vignette Filter overlay */}
      {filter === "vignette" && (
        <AbsoluteFill style={{
          pointerEvents: 'none',
          boxShadow: 'inset 0 0 160px rgba(0,0,0,0.85)',
          zIndex: 5
        }} />
      )}

      {/* ── تأثير Overlays (12 تأثير احترافي — حتمي 100% مبني على frame) ── */}
      {overlay === "dust" && (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          {[...Array(30)].map((_, i) => {
            const leftPct = random(`dust-left-${i}`) * 100;
            const size = random(`dust-size-${i}`) * 6 + 2;
            const period = (random(`dust-dur-${i}`) * 10 + 10) * safeFps;
            const delayFrames = random(`dust-delay-${i}`) * period;
            const p = ((frame + delayFrames) % period) / period;
            const ty = -1000 * p;
            const tx = 100 * p;
            const scale = 1 - 0.5 * p;
            const opacity = Math.sin(p * Math.PI) * 0.5;
            return (
              <div key={i} style={{
                position: 'absolute',
                bottom: '-20px',
                left: `${leftPct}%`,
                width: `${size}px`,
                height: `${size}px`,
                background: 'white',
                borderRadius: '50%',
                filter: 'blur(1px)',
                transform: `translateY(${ty}px) translateX(${tx}px) scale(${scale})`,
                opacity,
              }} />
            );
          })}
        </AbsoluteFill>
      )}

      {overlay === "rays" && (() => {
        const period = 15 * safeFps;
        const p = (frame % period) / period;
        const wave = (1 - Math.cos(p * Math.PI * 2)) / 2;
        const rot = -20 + wave * 5;
        const tx = -10 + wave * 10;
        const opacity = 0.2 + wave * 0.2;
        return (
          <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
            <div style={{
              position: 'absolute',
              top: '-50%',
              left: '-10%',
              width: '200%',
              height: '200%',
              background: 'repeating-linear-gradient(90deg, transparent, transparent 5%, rgba(255,255,255,0.05) 10%, transparent 15%)',
              filter: 'blur(40px)',
              transform: `rotate(${rot}deg) translateX(${tx}%)`,
              opacity,
            }} />
          </AbsoluteFill>
        );
      })()}

      {overlay === "bokeh" && (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          {[...Array(12)].map((_, i) => {
            const topPct = random(`bokeh-top-${i}`) * 100;
            const leftPct = random(`bokeh-left-${i}`) * 100;
            const size = random(`bokeh-size-${i}`) * 200 + 100;
            const period = (random(`bokeh-dur-${i}`) * 20 + 20) * safeFps;
            const delayFrames = random(`bokeh-delay-${i}`) * period;
            const p = ((frame + delayFrames) % period) / period;
            const angle = p * Math.PI * 2;
            const tx = Math.sin(angle) * 50;
            const ty = -Math.sin(angle) * 50;
            const opacity = 0.3 + ((1 - Math.cos(angle)) / 2) * 0.3;
            return (
              <div key={i} style={{
                position: 'absolute',
                top: `${topPct}%`,
                left: `${leftPct}%`,
                width: `${size}px`,
                height: `${size}px`,
                background: `radial-gradient(circle, rgba(255,255,255,0.1) 0%, transparent 70%)`,
                borderRadius: '50%',
                transform: `translate(${tx}px, ${ty}px)`,
                opacity,
              }} />
            );
          })}
        </AbsoluteFill>
      )}

      {overlay === "rain" && (
        <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
          {[...Array(60)].map((_, i) => {
            const topPct = random(`rain-top-${i}`) * -20;
            const leftPct = random(`rain-left-${i}`) * 120;
            const height = random(`rain-h-${i}`) * 40 + 30;
            const period = (random(`rain-dur-${i}`) * 0.8 + 0.8) * safeFps;
            const delayFrames = random(`rain-delay-${i}`) * period;
            const p = ((frame + delayFrames) % period) / period;
            const ty = -100 + p * 1300;
            const tx = -100 * p;
            return (
              <div key={i} style={{
                position: 'absolute',
                top: `${topPct}%`,
                left: `${leftPct}%`,
                width: '1px',
                height: `${height}px`,
                background: 'rgba(174,194,224,0.4)',
                opacity: 0.6,
                transform: `translate(${tx}px, ${ty}px) rotate(15deg)`,
              }} />
            );
          })}
        </AbsoluteFill>
      )}

      {overlay === "snow" && (
        <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
          {[...Array(50)].map((_, i) => {
            const leftPct = random(`snow-left-${i}`) * 100;
            const size = random(`snow-size-${i}`) * 6 + 2;
            const period = (random(`snow-dur-${i}`) * 8 + 8) * safeFps;
            const delayFrames = random(`snow-delay-${i}`) * period;
            const p = ((frame + delayFrames) % period) / period;
            const ty = -20 + p * 1120;
            const tx = 80 * p + Math.sin(p * Math.PI * 2) * 20;
            const rot = p * 360;
            const opacity = p < 0.1 ? (p / 0.1) * 0.8 : p > 0.9 ? ((1 - p) / 0.1) * 0.8 : 0.8;
            return (
              <div key={i} style={{
                position: 'absolute',
                top: '-20px',
                left: `${leftPct}%`,
                width: `${size}px`,
                height: `${size}px`,
                background: 'white',
                borderRadius: '50%',
                boxShadow: '0 0 5px white',
                transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg)`,
                opacity,
              }} />
            );
          })}
        </AbsoluteFill>
      )}

      {overlay === "fireflies" && (
        <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
          {[...Array(25)].map((_, i) => {
            const bottomPct = random(`ff-bot-${i}`) * 100;
            const leftPct = random(`ff-left-${i}`) * 100;
            const size = random(`ff-size-${i}`) * 5 + 3;
            const period = (random(`ff-dur-${i}`) * 12 + 10) * safeFps;
            const delayFrames = random(`ff-delay-${i}`) * period;
            const p = ((frame + delayFrames) % period) / period;
            const wave = Math.sin(p * Math.PI);
            const tx = Math.sin(p * Math.PI * 2) * 80 - p * 40;
            const ty = -150 * p;
            const scale = 0.8 + wave * 0.4;
            const opacity = 0.2 + wave * 0.7;
            return (
              <div key={i} style={{
                position: 'absolute',
                bottom: `${bottomPct}%`,
                left: `${leftPct}%`,
                width: `${size}px`,
                height: `${size}px`,
                background: '#D4AF37',
                borderRadius: '50%',
                boxShadow: '0 0 15px #D4AF37, 0 0 30px #FFD700',
                transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
                opacity,
              }} />
            );
          })}
        </AbsoluteFill>
      )}

      {overlay === "smoke" && (
        <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
          {[...Array(8)].map((_, i) => {
            const leftPct = random(`smoke-left-${i}`) * 100;
            const size = random(`smoke-size-${i}`) * 300 + 200;
            const period = (random(`smoke-dur-${i}`) * 20 + 20) * safeFps;
            const delayFrames = random(`smoke-delay-${i}`) * period;
            const p = ((frame + delayFrames) % period) / period;
            const ty = 200 - 1400 * p;
            const tx = 200 * p;
            const scale = 1 + 2 * p;
            const rot = 90 * p;
            const blurPx = 20 + 40 * p;
            const opacity = p < 0.3 ? (p / 0.3) * 0.25 : ((1 - p) / 0.7) * 0.25;
            return (
              <div key={i} style={{
                position: 'absolute',
                bottom: '-150px',
                left: `${leftPct}%`,
                width: `${size}px`,
                height: `${size}px`,
                background: 'radial-gradient(circle, rgba(255,255,255,0.06) 0%, transparent 70%)',
                borderRadius: '50%',
                transform: `translate(${tx}px, ${ty}px) scale(${scale}) rotate(${rot}deg)`,
                filter: `blur(${blurPx}px)`,
                opacity,
              }} />
            );
          })}
        </AbsoluteFill>
      )}

      {overlay === "sparkle" && (
        <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
          {[...Array(20)].map((_, i) => {
            const topPct = random(`spark-top-${i}`) * 90;
            const leftPct = random(`spark-left-${i}`) * 90;
            const period = (random(`spark-dur-${i}`) * 3 + 2) * safeFps;
            const delayFrames = random(`spark-delay-${i}`) * period;
            const p = ((frame + delayFrames) % period) / period;
            const wave = Math.sin(p * Math.PI);
            const scale = wave * 1.2;
            const rot = wave * 45;
            const opacity = wave * 0.9;
            return (
              <div key={i} style={{
                position: 'absolute',
                top: `${topPct}%`,
                left: `${leftPct}%`,
                width: '12px',
                height: '12px',
                background: '#FFD700',
                clipPath: 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
                boxShadow: '0 0 10px #FFD700',
                transform: `scale(${scale}) rotate(${rot}deg)`,
                opacity,
              }} />
            );
          })}
        </AbsoluteFill>
      )}

      {overlay === "film_grain" && (() => {
        const step = Math.floor(frame / Math.max(1, Math.round(safeFps / 15)));
        const gx = (random(`grain-x-${step}`) - 0.5) * 4;
        const gy = (random(`grain-y-${step}`) - 0.5) * 4;
        return (
          <AbsoluteFill style={{ 
            pointerEvents: 'none', 
            overflow: 'hidden',
            opacity: 0.12,
            mixBlendMode: 'overlay'
          }}>
            <div style={{
              position: 'absolute',
              top: '-50%',
              left: '-50%',
              width: '200%',
              height: '200%',
              backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
              transform: `translate(${gx}%, ${gy}%)`,
            }} />
          </AbsoluteFill>
        );
      })()}

      {overlay === "light_leak" && (() => {
        const period = 12 * safeFps;
        const p = (frame % period) / period;
        const wave = (1 - Math.cos(p * Math.PI * 2)) / 2;
        const shift = -10 + wave * 20;
        const scale = 1 + wave * 0.3;
        const opacity = 0.15 + wave * 0.3;
        return (
          <AbsoluteFill style={{ 
            pointerEvents: 'none', 
            overflow: 'hidden',
            mixBlendMode: 'screen'
          }}>
            <div style={{
              position: 'absolute',
              top: '-20%',
              left: '-20%',
              width: '140%',
              height: '140%',
              background: 'radial-gradient(circle at 10% 20%, rgba(255, 99, 71, 0.4) 0%, rgba(255, 165, 0, 0.2) 40%, transparent 70%)',
              filter: 'blur(60px)',
              transform: `translate(${shift}%, ${shift}%) scale(${scale})`,
              opacity,
            }} />
          </AbsoluteFill>
        );
      })()}

      {overlay === "aurora" && (() => {
        const period = 15 * safeFps;
        const p = (frame % period) / period;
        const wave = (1 - Math.cos(p * Math.PI * 2)) / 2;
        const skew = -5 + wave * 10;
        const ty = -wave * 20;
        const hue = wave * 45;
        return (
          <AbsoluteFill style={{ 
            pointerEvents: 'none', 
            overflow: 'hidden',
            mixBlendMode: 'color-dodge',
            opacity: 0.5
          }}>
            <div style={{
              position: 'absolute',
              top: '-10%',
              left: '-10%',
              width: '120%',
              height: '60%',
              background: 'linear-gradient(90deg, rgba(0,255,136,0.3) 0%, rgba(0,136,255,0.3) 50%, rgba(200,0,255,0.3) 100%)',
              filter: `blur(80px) hue-rotate(${hue}deg)`,
              transformOrigin: 'top center',
              transform: `skewY(${skew}deg) translateY(${ty}px)`,
            }} />
          </AbsoluteFill>
        );
      })()}

      <AbsoluteFill style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.95), transparent, rgba(0,0,0,0.6))' }} />

      {/* ── Audio Tracks (Sequences) ── */}
      <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {verses.map((verse, index) => {
          const startFrame = verse.startFrame ?? Math.floor(index * (durationInFrames / (verses.length || 1)));
          const actualDuration = verse.durationInFrames ?? Math.floor(durationInFrames / (verses.length || 1));
          const resolvedAudio = resolveMedia(verse.audio);

          return (
            <Sequence key={`audio-${verse.id}-${index}`} from={startFrame} durationInFrames={actualDuration}>
              {resolvedAudio && <Audio src={resolvedAudio} />}
            </Sequence>
          );
        })}
      </AbsoluteFill>

      {/* ── Brainrot Detox Template ── */}
      {videoTemplate === "brainrot_detox" ? (
        <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px', boxSizing: 'border-box', overflow: 'hidden' }}>
          {/* Center Title & Huge Timer */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            zIndex: 30
          }}>
            {showDetoxTitle && (
              <h2 style={{
                color: '#ffffff',
                fontSize: '26px',
                fontFamily: '"Rubik", "IBM Plex Sans Arabic", "Tajawal", sans-serif',
                fontWeight: 800,
                margin: '0 0 12px 0',
                textShadow: '0 2px 14px rgba(0,0,0,0.95)',
                letterSpacing: '0px'
              }}>
                {detoxTitleText || "علاج التعفن الدماغي"}
              </h2>
            )}

            {showDetoxTimer && (
              <div style={{
                color: '#ffffff',
                fontSize: '155px',
                fontFamily: "'Montserrat', 'Inter', 'Poppins', sans-serif",
                fontWeight: 900,
                lineHeight: 0.92,
                letterSpacing: '-2px',
                textShadow: '0 6px 30px rgba(0,0,0,0.98)'
              }}>
                {formattedTimer}
              </div>
            )}

            {showDetoxProgressBar && (
              <div style={{
                width: '240px',
                height: '3.5px',
                backgroundColor: 'rgba(255,255,255,0.25)',
                borderRadius: '2px',
                marginTop: '14px',
                overflow: 'hidden',
                boxShadow: '0 2px 10px rgba(0,0,0,0.5)'
              }}>
                <div style={{
                  width: `${progressRatio * 100}%`,
                  height: '100%',
                  backgroundColor: '#ffffff',
                  boxShadow: '0 0 10px rgba(255,255,255,0.9)'
                }} />
              </div>
            )}

            {/* Optional Current Verse Text */}
            {showVerseText && (
              <div style={{ marginTop: '30px', maxWidth: '80%' }}>
                {verses.map((verse, index) => {
                  const startFrame = verse.startFrame ?? Math.floor(index * (durationInFrames / (verses.length || 1)));
                  const actualDuration = verse.durationInFrames ?? Math.floor(durationInFrames / (verses.length || 1));
                  const isCurrent = frame >= startFrame && frame < (startFrame + actualDuration);
                  if (!isCurrent) return null;
                  return (
                    <p key={verse.id} style={{
                      color: '#ffffff',
                      fontSize: '32px',
                      fontWeight: 700,
                      fontFamily: `"${fontFamily}", serif`,
                      lineHeight: 1.8,
                      margin: 0,
                      textShadow: '0 4px 20px rgba(0,0,0,0.95)'
                    }}>
                      {verse.text}
                    </p>
                  );
                })}
              </div>
            )}
          </div>
        </AbsoluteFill>
      ) : (
        /* ── Default Quran Video Template ── */
        <>
          {/* Audio Visualizer (Waves) */}
          <AbsoluteFill style={{ 
            justifyContent: 'flex-end', 
            alignItems: 'center', 
            paddingBottom: '80px',
            pointerEvents: 'none' 
          }}>
             <AudioVisualizer color={textColor} />
          </AbsoluteFill>

          <AbsoluteFill>
            {verses.map((verse, index) => {
              const startFrame = verse.startFrame ?? Math.floor(index * (durationInFrames / (verses.length || 1)));
              const actualDuration = verse.durationInFrames ?? Math.floor(durationInFrames / (verses.length || 1));

              return (
                <Sequence key={`${verse.id}-${index}`} from={startFrame} durationInFrames={actualDuration}>
                  <VerseComponent
                    verse={verse}
                    surahName={surahName}
                    textColor={textColor}
                    fontSize={fontSize}
                    fontWeight={fontWeight}
                    fontFamily={fontFamily}
                    animation={animation}
                    textPosition={textPosition}
                    textVerticalOffset={textVerticalOffset}
                    totalVerseFrames={actualDuration}
                    ayahDecoration={ayahDecoration}
                  />
                </Sequence>
              );
            })}
          </AbsoluteFill>

          {/* Static Surah Name Badge at the top */}
          {surahName && (
            <AbsoluteFill style={{
              justifyContent: 'flex-start',
              alignItems: 'center',
              paddingTop: '80px',
              pointerEvents: 'none',
              zIndex: 50
            }}>
              <div style={{
                padding: '10px 30px',
                borderRadius: '25px',
                backgroundColor: 'rgba(0,0,0,0.45)',
                border: '1px solid rgba(255,255,255,0.15)',
                color: '#FFD700',
                fontSize: '32px',
                fontWeight: 800,
                textShadow: '0 0 20px rgba(255,215,0,0.4)',
                fontFamily: `"${fontFamily}", serif`,
                letterSpacing: '2px',
                boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
              }}>
                سورة {surahName}
              </div>
            </AbsoluteFill>
          )}
        </>
      )}


    </AbsoluteFill>
  );
};

const VerseComponent = ({ verse, surahName, textColor, fontSize, fontWeight, fontFamily, animation, textPosition, textVerticalOffset, totalVerseFrames, ayahDecoration }: {
  verse: Verse, surahName: string, textColor: string, fontSize: number, fontWeight: any,
  fontFamily: string, animation: string, textPosition: string, textVerticalOffset: number, totalVerseFrames: number, ayahDecoration: string
}) => {
  const frame = useCurrentFrame();

  const fadeIn = Math.min(15, Math.floor(totalVerseFrames * 0.15));
  const fadeOut = Math.min(10, Math.floor(totalVerseFrames * 0.1));

  const lineOpacity = interpolate(
    frame,
    [0, fadeIn, totalVerseFrames - fadeOut, totalVerseFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  // Zoom/Scale effect
  const baseScale = interpolate(frame, [0, totalVerseFrames], [1, 1.03], { easing: Easing.out(Easing.quad) });

  // Entrance animation
  let animationStyles: React.CSSProperties = {};
  const entranceY = interpolate(frame, [0, fadeIn], [40, 0], {
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad)
  });

  if (animation === "scale") {
    const s = interpolate(frame, [0, fadeIn], [0.85, 1], { extrapolateRight: 'clamp' });
    animationStyles.transform = `scale(${baseScale * s}) translateY(${textVerticalOffset}px)`;
  } else if (animation === "slide") {
    animationStyles.transform = `scale(${baseScale}) translateY(${entranceY + textVerticalOffset}px)`;
  } else if (animation === "blur") {
    const blur = interpolate(frame, [0, fadeIn], [20, 0], { extrapolateRight: 'clamp' });
    animationStyles.filter = `blur(${blur}px)`;
    animationStyles.transform = `scale(${baseScale}) translateY(${textVerticalOffset}px)`;
  } else if (animation === "zoom") {
    const zoom = interpolate(frame, [0, fadeIn], [1.5, 1], { easing: Easing.out(Easing.exp), extrapolateRight: 'clamp' });
    animationStyles.transform = `scale(${baseScale * zoom}) translateY(${textVerticalOffset}px)`;
  } else if (animation === "flip") {
    const rotateX = interpolate(frame, [0, fadeIn], [60, 0], { easing: Easing.out(Easing.quad), extrapolateRight: 'clamp' });
    animationStyles.transform = `perspective(1000px) scale(${baseScale}) rotateX(${rotateX}deg) translateY(${textVerticalOffset}px)`;
  } else if (animation === "bounce") {
    const bounce = interpolate(frame, [0, fadeIn], [150, 0], { easing: Easing.out(Easing.bounce), extrapolateRight: 'clamp' });
    animationStyles.transform = `scale(${baseScale}) translateY(${bounce + textVerticalOffset}px)`;
  } else if (animation === "glitch") {
    const trigX = random(`glitch-tx-${verse.id}-${frame}`);
    const trigY = random(`glitch-ty-${verse.id}-${frame}`);
    const trigH = random(`glitch-th-${verse.id}-${frame}`);
    const jitterX = trigX > 0.92 ? (random(`glitch-dx-${verse.id}-${frame}`) - 0.5) * 16 : 0;
    const jitterY = trigY > 0.92 ? (random(`glitch-dy-${verse.id}-${frame}`) - 0.5) * 16 : 0;
    animationStyles.transform = `scale(${baseScale}) translate(${jitterX}px, ${jitterY + textVerticalOffset}px)`;
    if (trigH > 0.94) {
      animationStyles.filter = `hue-rotate(${random(`glitch-hue-${verse.id}-${frame}`) * 360}deg) saturate(3)`;
    }
  } else if (animation === "elastic") {
    const t = frame / fadeIn;
    const elasticScale = 1 - Math.cos(t * Math.PI * 2.5) * Math.exp(-t * 2.5);
    const s = frame < fadeIn ? Math.max(0, elasticScale) : 1;
    animationStyles.transform = `scale(${baseScale * s}) translateY(${textVerticalOffset}px)`;
  } else if (animation === "swing") {
    const rot = Math.sin(frame / 8) * 8;
    animationStyles.transform = `scale(${baseScale}) rotate(${rot}deg) translateY(${textVerticalOffset}px)`;
  } else if (animation === "spiral") {
    const rot = interpolate(frame, [0, fadeIn], [360, 0], { easing: Easing.out(Easing.quad), extrapolateRight: 'clamp' });
    const s = interpolate(frame, [0, fadeIn], [0.1, 1], { extrapolateRight: 'clamp' });
    animationStyles.transform = `scale(${baseScale * s}) rotate(${rot}deg) translateY(${textVerticalOffset}px)`;
  } else if (animation === "cinematic") {
    const track = interpolate(frame, [0, totalVerseFrames], [1, 10], { extrapolateRight: 'clamp' });
    animationStyles.letterSpacing = `${track}px`;
    animationStyles.transform = `scale(${baseScale}) translateY(${textVerticalOffset}px)`;
  } else if (animation === "rotate") {
    const rot = interpolate(frame, [0, fadeIn], [-180, 0], { easing: Easing.out(Easing.back(1.2)), extrapolateRight: 'clamp' });
    animationStyles.transform = `scale(${baseScale}) rotate(${rot}deg) translateY(${textVerticalOffset}px)`;
  } else {
    animationStyles.transform = `scale(${baseScale}) translateY(${entranceY + textVerticalOffset}px)`;
  }

  const showTranslation = !!verse.translation;

  const justifyMap: Record<string, string> = { top: "flex-start", center: "center", bottom: "flex-end" };
  const paddingMap: Record<string, string> = {
    top: "260px 40px 100px 40px",
    center: "160px 40px 40px 40px",
    bottom: "100px 40px 60px 40px"
  };

  const renderTextContent = () => {
    if (animation === "wave") {
      return (
        <span style={{ display: 'inline-block' }}>
          {(verse.text || "").split("").map((char, charIdx) => {
            const charOffset = Math.sin((frame / 6) + (charIdx * 0.4)) * 12;
            return (
              <span key={charIdx} style={{
                display: 'inline-block',
                transform: `translateY(${charOffset}px)`,
                whiteSpace: char === " " ? "pre" : "normal"
              }}>
                {char}
              </span>
            );
          })}
        </span>
      );
    }

    if (animation === "typewriter") {
      const charIndex = Math.floor(interpolate(frame, [0, Math.min(totalVerseFrames - 10, 45)], [0, (verse.text || "").length], { extrapolateRight: 'clamp' }));
      return (verse.text || "").slice(0, charIndex);
    }

    if (animation === "split") {
      return (
        <span style={{ display: 'inline-flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
          {(verse.text || "").split(" ").map((word, wordIdx) => {
            const dir = wordIdx % 2 === 0 ? -60 : 60;
            const x = interpolate(frame, [0, fadeIn], [dir, 0], { easing: Easing.out(Easing.quad), extrapolateRight: 'clamp' });
            return (
              <span key={wordIdx} style={{
                display: 'inline-block',
                transform: `translateX(${x}px)`,
              }}>
                {word}
              </span>
            );
          })}
        </span>
      );
    }

    return verse.text;
  };

  return (
    <div style={{
      position: 'relative',
      width: '100%',
      height: '100%',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: justifyMap[textPosition] || 'center',
      gap: '30px',
      opacity: lineOpacity,
      ...animationStyles,
      padding: paddingMap[textPosition] || '40px',
      textAlign: 'center',
      overflow: 'hidden'
    }}>

      <p style={{
        color: textColor, fontSize: `${fontSize * 1.5}px`, fontFamily: `"${fontFamily}", serif`,
        direction: 'rtl', textAlign: 'center', width: '100%', lineHeight: 2.4,
        textShadow: '0 20px 50px rgba(0,0,0,1)', margin: 0,
        fontWeight: fontWeight || 700
      }}>
        {renderTextContent()}
      </p>

      <div style={{
        width: '200px', height: '4px',
        background: 'linear-gradient(to right, transparent, #FFD700, #FFD700, transparent)',
        opacity: 0.6, boxShadow: '0 0 20px rgba(255,215,0,0.3)'
      }} />

      {showTranslation && (
        <p style={{
          color: 'rgba(255,255,255,0.9)', fontSize: '38px', fontWeight: 500,
          textAlign: 'center', width: '100%', lineHeight: 1.8,
          textShadow: '0 10px 30px rgba(0,0,0,0.8)', fontStyle: 'italic',
          fontFamily: `"${fontFamily}", serif`
        }}>
          {verse.translation}
        </p>
      )}

      {/* Verse Number (Bottom) */}
      <div style={{
        position: 'absolute',
        bottom: '180px',
        left: 0,
        right: 0,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none'
      }}>
        <span style={{
          color: '#FFD700',
          fontSize: '45px',
          fontWeight: 'bold',
          fontFamily: `"${fontFamily}", serif`,
          textShadow: '0 4px 15px rgba(0,0,0,0.8)'
        }}>
          {(() => {
            const dec = ayahDecoration || "bracket1";
            if (dec === "none") return `${verse.id}`;
            if (dec === "bracket1") return `﴿ ${verse.id} ﴾`;
            if (dec === "bracket2") return `﴾ ${verse.id} ﴿`;
            if (dec === "star") return `✧ ${verse.id} ✧`;
            if (dec === "diamond") return `✥ ${verse.id} ✥`;
            if (dec === "ornament") return `۞ ${verse.id} ۞`;
            return `﴿ ${verse.id} ﴾`;
          })()}
        </span>
      </div>
    </div>
  );
};

const AudioVisualizer = ({ color }: { color: string }) => {
  const frame = useCurrentFrame();
  const bars = 40;
  
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '100px' }}>
      {[...Array(bars)].map((_, i) => {
        const wave1 = Math.sin(frame / 5 + i / 3);
        const wave2 = Math.sin(frame / 10 - i / 5);
        const combined = (wave1 + wave2 + 2) / 4;
        
        const height = interpolate(combined, [0, 1], [10, 80]);
        const opacity = interpolate(combined, [0, 1], [0.3, 0.8]);
        
        return (
          <div key={i} style={{
            width: '8px',
            height: `${height}px`,
            backgroundColor: color,
            borderRadius: '4px',
            opacity,
            boxShadow: `0 0 15px ${color}40`,
          }} />
        );
      })}
    </div>
  );
};
