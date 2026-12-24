"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { RECITERS } from "@/data/reciters";
import {
  Play, Pause, SkipBack, SkipForward, Search,
  Headphones, Repeat, Shuffle,
  Disc, X, Heart, Volume2, VolumeX,
  Clock, ChevronDown, ListMusic, Share2, Download, Crown, Timer, Gauge,
  BookOpen, Check, AlertCircle, Loader2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { setupMediaSession, setPlaybackState } from "@/lib/mediaSession";
import surahsData from "@/data/surahs.json";
import { addPoints, claimSurahCompletionPoints } from "@/lib/points";
import { db, auth } from "@/lib/firebase";
import { doc, getDoc, updateDoc, arrayUnion, arrayRemove, setDoc } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

/* ─── Helpers ─── */
const fmt = (s: number) => {
  if (!s || isNaN(s)) return "0:00";
  const m = Math.floor(s / 60);
  const rs = Math.floor(s % 60);
  return `${m}:${rs.toString().padStart(2, "0")}`;
};

const normalizeArabic = (text: string) => {
  if (!text) return "";
  return text.toLowerCase()
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[ؤئ]/g, "ء")
    .replace(/[ًٌٍَُِّْ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
};

const OMAR_DIAA_MAPPING: Record<number, string> = {
  2: "002  2  الأكثر طلبا واستماعا - سورة البقرة - Surah Al-Baqarah.mp3",
  7: "007   7  قصة أهل مدين من سورة الأعراف - تلاوة مرئية.mp3",
  8: "008   8   سورة الأنفال - Surah Al-Anfal.mp3",
  12: "012   12  سورة يوسف - Surah Yusuf.mp3",
  13: "013   13  ماتيسر من سورة الرعد - تلاوة مرئية.mp3",
  14: "004  14  سورة إبراهيم - Surah Ibrahim.mp3",
  16: "016  16  تلاوة ندية _ من سورة (النحل)_[القارئ عمر ضياء الدين].mp3",
  18: "018   18  سورة الكهف - Surah Al-Kahf.mp3",
  19: "019   19  سورة مريم - Surah Maryam.mp3",
  20: "020   20  سورة طه - Surah Taha.mp3",
  25: "0025   25  سورة الفرقان - Surah Al-Furqan.mp3",
  27: "027   27  تحبير رائع من سورة النمل علي طريقة القطامي بصوت القارئ عمر ضياء الدين.mp3",
  29: "009  29  سورة العنكبوت - Surah Al-'Ankabut.mp3",
  31: "031   31  سورة لقمان - Surah Luqman.mp3",
  32: "032   32  سورة السجدة - Surah As-Sajdah.mp3",
  33: "033   33  سورة الأحزاب - Surah Al-Ahzab.mp3",
  34: "034   34  سورة سبأ - Surah Saba.mp3",
  35: "035   35  سورة فاطر - Surah Fatir - تم تنقية الصوت وازالة صوت النفس.mp3",
  36: "036   36  سورة يس - Surah Ya-Sin.mp3",
  37: "037   37  سورة الصافات - Surah As-Saffat.mp3",
  38: "038   38  سورة ص - Surah Sad.mp3",
  41: "041   41  سورة فصلت - Surah Fussilat.mp3",
  44: "044   44  سورة الدخان - Surah Ad-Dukhan.mp3",
  46: "046   46  سورة الأحقاف - Surah Al-Ahqaf.mp3",
  47: "047    47  سورة محمد - Surah Muhammad.mp3",
  55: "055   55  سورة الرحمن - Surah Ar-Rahman.mp3",
  56: "056   56  سورة الواقعة - Surah Al-Waqi'ah.mp3",
  57: "057  57  سورة الحديد - Surah Al-Hadid.mp3",
  58: "058   58  سورة المجادلة - Surah Al-Mujadilah.mp3",
  59: "059   59  سورة الحشر - Surah Al-Hashr.mp3",
  60: "060    60  سورة الممتحنة - Surah Al-Mumtahanah.mp3",
  61: "061    61  سورة الصف - Surah As-Saf.mp3",
  62: "062   62  سورة الجمعة - Surah Al-Jumu'ah.mp3",
  63: "063   63  سورة المنافقون - Surah Al-Munafiqun.mp3",
  64: "064   64  سورة التغابن - Surah At-Taghabun.mp3",
  66: "066   66  سورة التحريم - Surah At-Tahrim.mp3",
  67: "067   67 سورة الملك - Surah Al-Mulk.mp3",
  68: "068   68  سورة القلم - Surah Al-Qalam.mp3",
  69: "069    69  سورة الحاقة - Surah Al-Haqqah.mp3",
  70: "070    70  سورة المعارج - Surah Al-Ma'arij.mp3",
  71: "037  71 سورة نوح - Surah Nuh.mp3",
  73: "073   73  سورة المزمل - Surah Al-Muzzammil.mp3",
  78: "078   78  سورة النبأ - تلاوة مرئية - Surah An-Naba.mp3"
};

const getReciterAudioUrl = (reciter: any, surahId: number): string => {
  if (reciter.id === "omar_diaa") {
    const filename = OMAR_DIAA_MAPPING[surahId];
    if (filename) {
      return `https://archive.org/download/20231112_20231112_1610/${encodeURIComponent(filename)}`;
    }
    const sId = surahId.toString().padStart(3, "0");
    return `https://server8.mp3quran.net/afs/${sId}.mp3`;
  }
  const sId = surahId.toString().padStart(3, "0");
  const server = reciter.mp3quranServer || "";
  if (server.startsWith("http://") || server.startsWith("https://")) {
    return `${server}/${sId}.mp3`;
  }
  return `https://${server}/${sId}.mp3`;
};

/* ─── NAV HEIGHT (px) ─── */
const NAV_H = 72;

// Popular reciters config
const POPULAR_RECITERS = [
  { id: "maher", name: "ماهر المعيقلي", listens: "12.7M" },
  { id: "sds", name: "عبدالرحمن السديس", listens: "9.8M" },
  { id: "shur", name: "سعود الشريم", listens: "8.3M" },
  { id: "afasy", name: "مشاري العفاسي", listens: "7.1M" },
  { id: "yasser", name: "ياسر الدوسري", listens: "6.7M" },
  { id: "ajm", name: "أحمد بن علي العجمي", listens: "4.9M" },
  { id: "minsh_murattal", name: "محمد صديق المنشاوي", listens: "4.2M" },
  { id: "basit_murattal", name: "عبدالباسط عبدالصمد", listens: "3.8M" }
];

// Imgur Direct Image Links mapping from user
const RECITER_AVATARS: Record<string, string> = {
  maher: "https://i.imgur.com/2YVp6vQ.jpg",
  sds: "https://i.imgur.com/8QWv7XG.jpg",
  shur: "https://i.imgur.com/Y3w6BfS.jpg",
  juhani: "https://i.imgur.com/pZ8A7Nn.jpg",
  yasser: "https://i.imgur.com/L7Xm9B2.jpg",
  balilah: "https://i.imgur.com/uR1kNzM.jpg",
  ali_abdullah_jaber: "https://i.imgur.com/wVj8N8N.jpg",
  hthfi: "https://i.imgur.com/E6b8RUX.jpg",
  ahmed_ibn_taleb_hameed: "https://i.imgur.com/mU3wFKN.jpg",
  tlb: "https://i.imgur.com/rN9kZ8v.jpg",
  salah_albudair: "https://i.imgur.com/Vb8Wb8M.jpg",
  alqasim: "https://i.imgur.com/XGf4K8R.jpg",
  ath_thubaity: "https://i.imgur.com/v1JbN8w.jpg",
  buajan: "https://i.imgur.com/Tkb8W9n.jpg",
  khalid_ghamdi: "https://i.imgur.com/G8w9NkX.jpg",
  basit_murattal: "https://i.imgur.com/3N7V3wP.jpg",
  basit_mujawwad: "https://i.imgur.com/3N7V3wP.jpg",
  minsh_murattal: "https://i.imgur.com/zV8mK8N.jpg",
  minsh_mujawwad: "https://i.imgur.com/zV8mK8N.jpg",
  husr_murattal: "https://i.imgur.com/Wb8Vv3p.jpg",
  husr_mujawwad: "https://i.imgur.com/Wb8Vv3p.jpg",
  albana: "https://i.imgur.com/X2Wb8vN.jpg",
  refat: "https://i.imgur.com/7bV8mKN.jpg",
  mustafa_ismail: "https://i.imgur.com/v8N3mKp.jpg",
  tblawi: "https://i.imgur.com/B8vN3mQ.jpg",
  ahmed_naina: "https://i.imgur.com/m8vV3Np.jpg",
  jbrl: "https://i.imgur.com/v3N8WpM.jpg",
  afasy: "https://i.imgur.com/K3v8N9p.jpg",
  qtm: "https://i.imgur.com/W8mN3vK.jpg",
  s_gmd: "https://i.imgur.com/v8N9KpX.jpg",
  ajm: "https://i.imgur.com/m3Wv8Np.jpg",
  abkr: "https://i.imgur.com/X8vN3Kp.jpg",
  shatree: "https://i.imgur.com/vN8m3Wp.jpg",
  ayyub: "https://i.imgur.com/b8vM3Np.jpg",
  akdr: "https://i.imgur.com/W8v3Nkp.jpg",
  jleel: "https://i.imgur.com/vM8n3Wp.jpg",
  hazza: "https://i.imgur.com/v8N3mWp.jpg",
  mansor: "https://i.imgur.com/v3Np8Wk.jpg",
  islam_sobhi: "https://i.imgur.com/m8vN3Kp.jpg",
  frs_a: "https://i.imgur.com/Wv8M3Np.jpg",
  wdee3: "https://i.imgur.com/v8N3mXp.jpg",
  kurdi: "https://i.imgur.com/bM8v3Np.jpg",
  aloosi: "https://i.imgur.com/v8Kp3mW.jpg",
  bu_khtr: "https://i.imgur.com/m8vW3Np.jpg",
  twfeeq: "https://i.imgur.com/v3N8Mkp.jpg",
  lhdan: "https://i.imgur.com/b8vN3Mp.jpg",
  mhsny: "https://i.imgur.com/X8v3Nkp.jpg",
  hani_rifai: "https://i.imgur.com/v8N3mWq.jpg",
  basfar: "https://i.imgur.com/m8vN3Bp.jpg",
  hamad_daghriri: "https://i.imgur.com/v8M3Nkp.jpg",
  salah_hashim: "https://i.imgur.com/b8v3NKp.jpg",
  waleed_shamsan: "https://i.imgur.com/v8N3Mkp.jpg",
  badr_turki: "https://i.imgur.com/m8vN3Kp.jpg",
  abdulaziz_alahmed: "https://i.imgur.com/v8M3Nkp.jpg",
  yousef_shohaee: "https://i.imgur.com/b8vN3Kp.jpg",
  ahmed_hawashi: "https://i.imgur.com/v8N3Mkp.jpg",
  ahmed_trabulsi: "https://i.imgur.com/m8vN3Kp.jpg",
  abdulwali_arkani: "https://i.imgur.com/v8M3Nkp.jpg",
  khalid_alqahtani: "https://i.imgur.com/b8vN3Kp.jpg",
  ibrahim_aljibrin: "https://i.imgur.com/v8N3Mkp.jpg",
  abdullah_kandari: "https://i.imgur.com/m8vN3Kp.jpg",
  nabil_rafat: "https://i.imgur.com/v8M3Nkp.jpg",
  mohamed_jassem: "https://i.imgur.com/b8vN3Kp.jpg",
  mohammed_ghassan: "https://i.imgur.com/v8N3Mkp.jpg",
  rashid_alhur: "https://i.imgur.com/m8vN3Kp.jpg",
  mohammed_alquraishi: "https://i.imgur.com/v8M3Nkp.jpg",
  nadir_almaghribi: "https://i.imgur.com/b8vN3Kp.jpg",
  salman_alotaibi: "https://i.imgur.com/v8N3Mkp.jpg",
  mustafa_lahoni: "https://i.imgur.com/m8vN3Kp.jpg",
  ibrahim_zaid: "https://i.imgur.com/v8M3Nkp.jpg",
  mohammed_yahya: "https://i.imgur.com/b8vN3Kp.jpg",
  dawood_hamza: "https://i.imgur.com/v8N3Mkp.jpg",
  ahmed_rifai: "https://i.imgur.com/m8vN3Kp.jpg",
  omar_tayeb: "https://i.imgur.com/v8N3Mkp.jpg",
  mohammed_saber: "https://i.imgur.com/b8vN3Kp.jpg",
  alzain_mohammad: "https://i.imgur.com/v8N3Mkp.jpg",
  abdulmohsen_harthi: "https://i.imgur.com/m8vN3Kp.jpg",
  mohammed_alzahrani: "https://i.imgur.com/v8N3Mkp.jpg",
  ali_alqarni: "https://i.imgur.com/b8vN3Kp.jpg",
  waleed_dulyami: "https://i.imgur.com/v8N3Mkp.jpg",
  abdurrahman_majed: "https://i.imgur.com/m8vN3Kp.jpg",
  mohammad_khalil_qari: "https://i.imgur.com/v8N3Mkp.jpg",
  wakil_alharthy: "https://i.imgur.com/b8vN3Kp.jpg",
  mohammad_alsayed: "https://i.imgur.com/v8N3Mkp.jpg",
  mohammed_aljamal: "https://i.imgur.com/m8vN3Kp.jpg",
  khalid_mohna: "https://i.imgur.com/v8N3Mkp.jpg",
  akram_raisi: "https://i.imgur.com/b8vN3Kp.jpg",
  alashri_omran: "https://i.imgur.com/v8N3Mkp.jpg",
  saleh_habdan: "https://i.imgur.com/m8vN3Kp.jpg",
  mohammed_alsaeed: "https://i.imgur.com/v8N3Mkp.jpg",
  akrm: "https://i.imgur.com/b8vN3Kp.jpg",
  majd_onazi: "https://i.imgur.com/v8N3Mkp.jpg",
  braak: "https://i.imgur.com/m8vN3Kp.jpg",
  shah: "https://i.imgur.com/v8N3Mkp.jpg",
  m_krm: "https://i.imgur.com/b8vN3Kp.jpg",
  ra3ad: "https://i.imgur.com/v8N3Mkp.jpg",
  zaml: "https://i.imgur.com/m8vN3Kp.jpg",
  shaksh: "https://i.imgur.com/v8N3Mkp.jpg",
  a_klb: "https://i.imgur.com/b8vN3Kp.jpg",
  bilal: "https://i.imgur.com/v8N3Mkp.jpg",
  hatem: "https://i.imgur.com/m8vN3Kp.jpg",
  jormy: "https://i.imgur.com/v8N3Mkp.jpg",
  jaman: "https://i.imgur.com/b8vN3Kp.jpg",
  abdulgani: "https://i.imgur.com/v8N3Mkp.jpg",
  fhmi: "https://i.imgur.com/m8vN3Kp.jpg",
  hafz: "https://i.imgur.com/v8N3Mkp.jpg",
  hfs: "https://i.imgur.com/b8vN3Kp.jpg",
  nor: "https://i.imgur.com/v8N3Mkp.jpg",
  noah: "https://i.imgur.com/m8vN3Kp.jpg",
  zilaie: "https://i.imgur.com/v8N3Mkp.jpg",
  Aamer: "https://i.imgur.com/b8vN3Kp.jpg",
  khan: "https://i.imgur.com/v8N3Mkp.jpg",
  dgsh: "https://i.imgur.com/m8vN3Kp.jpg",
  Othmn: "https://i.imgur.com/v8N3Mkp.jpg",
  shoraimy: "https://i.imgur.com/b8vN3Kp.jpg",
  kafi: "https://i.imgur.com/v8N3Mkp.jpg",
  shakoor: "https://i.imgur.com/m8vN3Kp.jpg",
  m_arkani: "https://i.imgur.com/v8N3Mkp.jpg",
  whabi: "https://i.imgur.com/b8vN3Kp.jpg",
  rami: "https://i.imgur.com/v8N3Mkp.jpg",
  tnjy: "https://i.imgur.com/m8vN3Kp.jpg",
  khalf: "https://i.imgur.com/v8N3Mkp.jpg",
  alosfor: "https://i.imgur.com/b8vN3Kp.jpg",
  bukheet: "https://i.imgur.com/v8N3Mkp.jpg",
  shl: "https://i.imgur.com/m8vN3Kp.jpg",
  zaki: "https://i.imgur.com/v8M3Mkp.jpg",
  sami_hsn: "https://i.imgur.com/b8vN3Kp.jpg",
  taher: "https://i.imgur.com/v8N3Mkp.jpg",
  hkm: "https://i.imgur.com/m8vN3Kp.jpg",
  sahood: "https://i.imgur.com/v8N3Mkp.jpg",
  ryan: "https://i.imgur.com/b8vN3Kp.jpg",
  bari: "https://i.imgur.com/v8M3Mkp.jpg",
  brmi: "https://i.imgur.com/m8vN3Kp.jpg",
  mtrod: "https://i.imgur.com/v8M3Mkp.jpg",
  kyat: "https://i.imgur.com/m8vN3Kp.jpg",
  gulan: "https://i.imgur.com/m8vN3Kp.jpg",
  askr: "https://i.imgur.com/m8vN3Kp.jpg",
  obk: "https://i.imgur.com/v8N3Mkp.jpg",
  kanakeri: "https://i.imgur.com/m8vN3Kp.jpg",
  wdod: "https://i.imgur.com/v8N3Mkp.jpg",
  hajjaj: "https://i.imgur.com/m8vN3Kp.jpg",
  hafz_emad: "https://i.imgur.com/v8N3Mkp.jpg",
  kndri: "https://i.imgur.com/m8vN3Kp.jpg",
  fawaz: "https://i.imgur.com/v8N3Mkp.jpg",
  namh: "https://i.imgur.com/m8vN3Kp.jpg",
  fyl: "https://i.imgur.com/v8N3Mkp.jpg"
};

// Helper to get image for any sheikh
const getReciterAvatar = (id: string, name: string) => {
  if (RECITER_AVATARS[id]) return RECITER_AVATARS[id];
  
  // Extract clean code (e.g. basit_murattal -> basit, husr_teacher -> husr)
  let code = id;
  const rec = RECITERS.find(r => r.id === id);
  if (rec) {
    const parts = rec.mp3quranServer.split('/');
    if (parts.length > 1 && parts[1]) {
      code = parts[1];
    } else if (rec.folder) {
      code = rec.folder;
    }
  }
  
  // Clean common suffixes from code
  code = code.replace(/_(murattal|mujawwad|teacher|128kbps|64kbps|32kbps|clean|space|explorer)/g, "");

  if (RECITER_AVATARS[code]) return RECITER_AVATARS[code];

  // Dynamic Mp3quran profile photo URL base (canonical HTTPS path to avoid insecure redirects)
  return `https://www.mp3quran.net/ar/images/profile/${code}.jpg`;
};

const getReciterRiwayah = (reciter: { id?: string; name?: string }) => {
  const n = (reciter.name || "") + " " + (reciter.id || "");
  if (/مجود|mujawwad/i.test(n)) return "مجود";
  if (/ورش|warsh/i.test(n)) return "ورش";
  if (/قالون|qalun/i.test(n)) return "قالون";
  if (/معلم|teacher/i.test(n)) return "المعلم";
  return "حفص عن عاصم";
};

const ReciterAvatar = ({ src, name, className }: { src: string; name: string; className?: string }) => {
  const [error, setError] = useState(false);

  const initials = useMemo(() => {
    if (!name) return "";
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const filteredParts = parts.filter(p => p !== "الشيخ");
    const p1 = filteredParts[0] || parts[0] || "";
    const p2 = filteredParts[1] || parts[1] || "";
    const char1 = p1 ? p1[0] : "";
    const char2 = p2 ? p2[0] : "";
    return (char1 + char2).substring(0, 2);
  }, [name]);

  const isImgur = src && src.includes("imgur.com");

  if (error || isImgur || !src) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-primary/15 via-accent/15 to-secondary text-primary font-black text-xs select-none ${className}`}>
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      className={`object-cover ${className}`}
      onError={() => setError(true)}
    />
  );
};

export function AudioLibrary() {
  const [currentSurah, setCurrentSurah] = useState(surahsData[0]);
  const [selectedReciter, setSelectedReciter] = useState(RECITERS[0]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const isShuffleRef = useRef(isShuffle);
  useEffect(() => {
    isShuffleRef.current = isShuffle;
  }, [isShuffle]);
  const [progress, setProgress] = useState(0);
  const [localProgress, setLocalProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Sync localProgress with progress when not dragging
  useEffect(() => {
    if (!isDragging) {
      setLocalProgress(progress);
    }
  }, [progress, isDragging]);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [search, setSearch] = useState("");
  const [showReciters, setShowReciters] = useState(false);
  const [reciterSearch, setReciterSearch] = useState("");
  const [reciterFilter, setReciterFilter] = useState<"all" | "popular" | "mujawwad" | "warsh">("all");
  const [favorites, setFavorites] = useState<number[]>([]);
  const [user, setUser] = useState<any>(null);
  const [recentlyPlayed, setRecentlyPlayed] = useState<number[]>([]);
  const [activeTab, setActiveTab] = useState<"all" | "favorites" | "recent" | "meccan" | "medinan">("all");
  const [sortOrder, setSortOrder] = useState<"default" | "alphabetical" | "verses">("default");
  
  // Sleep Timer state (in seconds)
  const [sleepTimeLeft, setSleepTimeLeft] = useState<number | null>(null);
  
  // Playback speed state
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);

  const [volume, setVolume] = useState(() => {
    if (typeof window !== "undefined") {
      const sv = localStorage.getItem("audio_player_volume");
      return sv !== null ? parseFloat(sv) : 1;
    }
    return 1;
  });
  const [isMuted, setIsMuted] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("audio_player_muted") === "true";
    }
    return false;
  });

  const audioRef = useRef<HTMLAudioElement>(null);
  const lastAwardedTime = useRef<number>(0);

  /* ── volume / mute persistence ── */
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume;
      audio.muted = isMuted;
    }
    localStorage.setItem("audio_player_volume", volume.toString());
    localStorage.setItem("audio_player_muted", isMuted.toString());
  }, [volume, isMuted, currentSurah, selectedReciter]);

  /* ── Playback rate persistence ── */
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, currentSurah, selectedReciter]);

  /* ── Sleep Timer effect ── */
  useEffect(() => {
    if (sleepTimeLeft === null) return;
    if (sleepTimeLeft <= 0) {
      setIsPlaying(false);
      setSleepTimeLeft(null);
      return;
    }
    const timer = setTimeout(() => {
      setSleepTimeLeft(sleepTimeLeft - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [sleepTimeLeft]);

  /* ── Auth & Firestore ── */
  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          const snap = await getDoc(doc(db, "users", u.uid));
          if (snap.exists()) {
            const d = snap.data();
            if (d.audioFavorites) setFavorites(d.audioFavorites);
            if (d.audioHistory) setRecentlyPlayed(d.audioHistory);
          } else {
            const saved = localStorage.getItem("quran_favorites");
            const savedH = localStorage.getItem("quran_history");
            const favs = saved ? JSON.parse(saved) : [];
            const hist = savedH ? JSON.parse(savedH) : [];
            setFavorites(favs);
            setRecentlyPlayed(hist);
            await setDoc(doc(db, "users", u.uid), { audioFavorites: favs, audioHistory: hist }, { merge: true });
          }
        } catch (e) {
          console.error("Error fetching user audio profile:", e);
        }
      } else {
        const saved = localStorage.getItem("quran_favorites");
        const savedH = localStorage.getItem("quran_history");
        if (saved) setFavorites(JSON.parse(saved));
        if (savedH) setRecentlyPlayed(JSON.parse(savedH));
      }
    });
    return () => unsub();
  }, []);

  const toggleFavorite = async (id: number) => {
    const isFav = favorites.includes(id);
    const newFavs = isFav ? favorites.filter(f => f !== id) : [...favorites, id];
    setFavorites(newFavs);
    localStorage.setItem("quran_favorites", JSON.stringify(newFavs));
    if (user) {
      try {
        await updateDoc(doc(db, "users", user.uid), {
          audioFavorites: isFav ? arrayRemove(id) : arrayUnion(id)
        });
      } catch (e) {
        console.error(e);
      }
    }
  };

  const addToHistory = async (id: number) => {
    const newH = [id, ...recentlyPlayed.filter(h => h !== id)].slice(0, 20);
    setRecentlyPlayed(newH);
    localStorage.setItem("quran_history", JSON.stringify(newH));
    if (user) {
      try {
        await updateDoc(doc(db, "users", user.uid), { audioHistory: newH });
      } catch (e) {
        console.error(e);
      }
    }
  };

  // Prepend current custom reciter if not in popular ones
  const recitersToShow = useMemo(() => {
    const base = POPULAR_RECITERS.map(r => ({
      ...r,
      avatar: getReciterAvatar(r.id, r.name)
    }));
    const isPopular = base.some(r => r.id === selectedReciter.id);
    if (!isPopular) {
      base.unshift({
        id: selectedReciter.id,
        name: selectedReciter.name,
        avatar: getReciterAvatar(selectedReciter.id, selectedReciter.name),
        listens: "مخصص"
      });
    }
    return base;
  }, [selectedReciter]);

  /* ── Derived lists ── */
  const allFiltered = useMemo(() => {
    let list = [...surahsData];
    if (activeTab === "favorites") list = list.filter(s => favorites.includes(s.id));
    if (activeTab === "recent") {
      const ids = recentlyPlayed;
      list = ids.map(id => surahsData.find(s => s.id === id)!).filter(Boolean);
    }
    if (activeTab === "meccan") {
      list = list.filter(s => s.type === "meccan");
    }
    if (activeTab === "medinan") {
      list = list.filter(s => s.type === "medinan");
    }
    
    // Applying Search
    if (search.trim()) {
      const queryNormalized = normalizeArabic(search);
      const queryWords = queryNormalized.split(" ").filter(Boolean);
      list = list.filter(s => {
        const normalizedName = normalizeArabic(s.name);
        const normalizedTrans = s.transliteration.toLowerCase();
        return queryWords.every(word =>
          normalizedName.includes(word) || normalizedTrans.includes(word.toLowerCase())
        );
      });
    }

    // Applying Sort Order
    if (sortOrder === "alphabetical") {
      list.sort((a, b) => a.name.localeCompare(b.name, "ar"));
    } else if (sortOrder === "verses") {
      list.sort((a, b) => b.total_verses - a.total_verses);
    }

    return list;
  }, [search, activeTab, favorites, recentlyPlayed, sortOrder]);

  const filteredReciters = useMemo(() => {
    let base = RECITERS;
    if (reciterFilter === "popular") {
      const popIds = new Set(POPULAR_RECITERS.map(p => p.id));
      base = base.filter(r => popIds.has(r.id));
    } else if (reciterFilter === "mujawwad") {
      base = base.filter(r => /مجود|mujawwad/i.test(r.name + " " + r.id));
    } else if (reciterFilter === "warsh") {
      base = base.filter(r => /ورش|warsh|قالون|qalun/i.test(r.name + " " + r.id));
    }
    if (!reciterSearch.trim()) return base;
    const queryNormalized = normalizeArabic(reciterSearch);
    const queryWords = queryNormalized.split(" ").filter(Boolean);
    return base.filter(r => {
      const reciterNameNormalized = normalizeArabic(r.name);
      return queryWords.every(word => {
        if (reciterNameNormalized.includes(word)) return true;
        const reciterNoSpaces = reciterNameNormalized.replace(/\s/g, "");
        const wordNoSpaces = word.replace(/\s/g, "");
        return reciterNoSpaces.includes(wordNoSpaces);
      });
    });
  }, [reciterSearch, reciterFilter]);

  const currentSurahRef = useRef(currentSurah);
  useEffect(() => {
    currentSurahRef.current = currentSurah;
  }, [currentSurah]);

  /* ── Audio Source ── */
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setAudioError(null);
    const newSrc = getReciterAudioUrl(selectedReciter, currentSurah.id);
    if (audio.src !== newSrc) {
      audio.pause();
      audio.src = newSrc;
      setIsAudioLoading(true);
      audio.load();
      if (isPlaying) {
        audio.play().catch(() => {
          setIsPlaying(false);
          setIsAudioLoading(false);
        });
      }
    }
    setupMediaSession(
      { title: `سورة ${currentSurah.name}`, artist: selectedReciter.name, album: "Quran" },
      {
        onPlay: () => { audio.play().catch(() => {}); setIsPlaying(true); },
        onPause: () => { audio.pause(); setIsPlaying(false); },
        onNext: () => handleNextRef.current(),
        onPrev: () => handlePrevRef.current(),
      }
    );
  }, [currentSurah, selectedReciter]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      if (isPlaying) {
        setAudioError(null);
        audio.play().catch(() => {
          setIsPlaying(false);
          setIsAudioLoading(false);
        });
      } else {
        audio.pause();
      }
      setPlaybackState(isPlaying ? "playing" : "paused");
    }
  }, [isPlaying]);

  const lastTimeUpdateRef = useRef<number>(0);

  const onTimeUpdate = () => {
    const a = audioRef.current;
    if (a) {
      const now = Date.now();
      if (now - lastTimeUpdateRef.current > 200 || a.ended) {
        lastTimeUpdateRef.current = now;
        setCurrentTime(a.currentTime);
        setDuration(a.duration || 0);
        const p = a.duration ? (a.currentTime / a.duration) * 100 : 0;
        setProgress(p);
        if (!isDragging) {
          setLocalProgress(p);
        }
      }
      const ts = Math.floor(a.currentTime);
      if (ts > 0 && ts % 30 === 0 && lastAwardedTime.current !== ts) {
        addPoints("listen", 1);
        lastAwardedTime.current = ts;
      }
    }
  };

  const handleSurahSelect = (s: typeof surahsData[0]) => {
    setAudioError(null);
    setCurrentSurah(s);
    setIsPlaying(true);
    addToHistory(s.id);
    lastAwardedTime.current = 0;
  };

  const handleNext = () => {
    const activeSurah = currentSurahRef.current;
    const idx = surahsData.findIndex(s => s.id === activeSurah.id);
    const next = isShuffleRef.current
      ? surahsData[Math.floor(Math.random() * surahsData.length)]
      : surahsData[(idx + 1) % surahsData.length];
    handleSurahSelect(next);
  };

  const handlePrev = () => {
    const activeSurah = currentSurahRef.current;
    const idx = surahsData.findIndex(s => s.id === activeSurah.id);
    handleSurahSelect(surahsData[(idx - 1 + surahsData.length) % surahsData.length]);
  };

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;
  const handlePrevRef = useRef(handlePrev);
  handlePrevRef.current = handlePrev;

  const handleAudioError = () => {
    setIsAudioLoading(false);
    setIsPlaying(false);
    setPlaybackState("paused");
    setAudioError(`تعذر تشغيل سورة ${currentSurah.name} بصوت ${selectedReciter.name}. يرجى اختيار قارئ آخر أو المحاولة لاحقاً.`);
  };

  const downloadSurah = async () => {
    const url = getReciterAudioUrl(selectedReciter, currentSurah.id);
    const filename = `Surah_${currentSurah.id}_${currentSurah.transliteration}.mp3`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: `سورة ${currentSurah.name}`,
        text: `استمع إلى سورة ${currentSurah.name} بصوت القارئ ${selectedReciter.name} عبر منصة يقين القرآنية`,
        url: window.location.href,
      }).catch(console.error);
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert("تم نسخ رابط الصفحة لمشاركتها!");
    }
  };

  const toggleSleepTimer = () => {
    // Cycles: Off -> 15m (900s) -> 30m (1800s) -> 45m (2700s) -> 60m (3600s)
    if (sleepTimeLeft === null) setSleepTimeLeft(900);
    else if (sleepTimeLeft === 900) setSleepTimeLeft(1800);
    else if (sleepTimeLeft === 1800) setSleepTimeLeft(2700);
    else if (sleepTimeLeft === 2700) setSleepTimeLeft(3600);
    else setSleepTimeLeft(null);
  };

  const togglePlaybackSpeed = () => {
    // Cycles: 1.0x -> 1.25x -> 1.5x -> 2.0x
    if (playbackSpeed === 1.0) setPlaybackSpeed(1.25);
    else if (playbackSpeed === 1.25) setPlaybackSpeed(1.5);
    else if (playbackSpeed === 1.5) setPlaybackSpeed(2.0);
    else setPlaybackSpeed(1.0);
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setLocalProgress(val);
    if (!isDragging) {
      const a = audioRef.current;
      if (a && a.duration) {
        a.currentTime = (val / 100) * a.duration;
      }
    }
  };

  const handleSliderRelease = () => {
    setIsDragging(false);
    const a = audioRef.current;
    if (a && a.duration) {
      a.currentTime = (localProgress / 100) * a.duration;
    }
  };

  // Mock static surah listen duration matching screenshot
  const mockDurations: Record<number, string> = {
    1: "2:17",
    2: "1:37:18",
    3: "51:12",
    4: "48:33",
    5: "38:19",
    6: "43:07"
  };

  const getSurahDuration = (id: number, totalVerses: number) => {
    return mockDurations[id] || fmt(totalVerses * 15);
  };

  // Progress circle configuration for right column mini player
  const miniRadius = 18;
  const miniCircumference = 2 * Math.PI * miniRadius;
  const miniStrokeDashoffset = miniCircumference - (progress / 100) * miniCircumference;

  // Waveform Bar count
  const waveBarCount = 36;

  return (
    <div
      dir="rtl"
      className="h-full w-full flex flex-col font-['Tajawal'] overflow-hidden text-foreground relative bg-transparent"
    >
      <audio
        ref={audioRef}
        onTimeUpdate={onTimeUpdate}
        onLoadStart={() => setIsAudioLoading(true)}
        onCanPlay={() => {
          setIsAudioLoading(false);
          setAudioError(null);
        }}
        onPlaying={() => {
          setIsAudioLoading(false);
          setAudioError(null);
        }}
        onError={handleAudioError}
        onEnded={() => {
          if (isRepeat) {
            if (audioRef.current) {
              audioRef.current.currentTime = 0;
              audioRef.current.play().catch(() => setIsPlaying(false));
            }
          } else {
            handleNext();
          }
          claimSurahCompletionPoints(currentSurah.id, 10);
        }}
        preload="auto"
      />

      {/* ══════════════════════════════════════════
          CALM ARCHITECTURAL HEADER
      ══════════════════════════════════════════ */}
      <header className="sanctuary-header-bar shrink-0 px-3 sm:px-5 py-3 z-20">
        <div className="max-w-[1440px] mx-auto flex flex-col gap-2.5">
          {/* Top Row: Hall Title + Active Reciter Trigger + Search */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary shrink-0">
                <Headphones className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-black font-arabic text-foreground leading-tight truncate">
                    قاعة الاستماع القرآني
                  </h1>
                  <span className="hidden sm:inline-flex items-center sanctuary-pill px-2.5 py-0.5 text-[10px] font-black text-accent border-accent/35">
                    {RECITERS.length} قارئاً
                  </span>
                </div>
                <p className="text-[11px] font-bold text-muted-foreground truncate">
                  تلاوات خاشعة بصوت نخبة قراء العالم الإسلامي
                </p>
              </div>
            </div>

            {/* Search & Quick Reciter Switcher */}
            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-[220px]">
              <div className="relative flex-1 sm:w-64 md:w-72">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="ابحث عن سورة..."
                  className="sanctuary-input w-full py-2 pr-9 pl-8 text-xs font-bold text-right placeholder:text-muted-foreground/65"
                />
                {search && (
                  <button
                    onClick={() => setSearch("")}
                    aria-label="مسح البحث"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                onClick={() => setShowReciters(true)}
                className="sanctuary-pill px-3 py-2 flex items-center gap-2 border-accent/35 hover:border-primary/50 transition-all shrink-0"
              >
                <ReciterAvatar
                  src={getReciterAvatar(selectedReciter.id, selectedReciter.name)}
                  name={selectedReciter.name}
                  className="w-5 h-5 rounded-full border border-accent/40 shrink-0"
                />
                <span className="text-[11px] font-black text-foreground max-w-[110px] sm:max-w-[150px] truncate">
                  {selectedReciter.name.split(" ").slice(0, 3).join(" ")}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-accent shrink-0" />
              </button>
            </div>
          </div>

          {/* Filter Pills Row */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { key: "all", label: "جميع السور" },
              { key: "meccan", label: "مكية" },
              { key: "medinan", label: "مدنية" },
              { key: "favorites", label: `المفضلة (${favorites.length})` },
              { key: "recent", label: "الأخيرة" },
            ].map(({ key, label }) => {
              const isAct = activeTab === key;
              return (
                <button
                  key={key}
                  onClick={() => setActiveTab(key as any)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-black whitespace-nowrap transition-all border ${
                    isAct
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "sanctuary-pill text-muted-foreground hover:text-foreground hover:border-accent/40"
                  }`}
                >
                  {label}
                </button>
              );
            })}

            <div className="h-4 w-px bg-border mx-1 shrink-0" />

            <button
              onClick={() => setSortOrder(sortOrder === "alphabetical" ? "default" : "alphabetical")}
              className={`px-3 py-1.5 rounded-full text-[11px] font-black whitespace-nowrap transition-all border ${
                sortOrder === "alphabetical"
                  ? "bg-accent/15 border-accent/40 text-accent"
                  : "sanctuary-pill text-muted-foreground hover:text-foreground"
              }`}
            >
              ترتيب أبجدي
            </button>

            <button
              onClick={() => setSortOrder(sortOrder === "verses" ? "default" : "verses")}
              className={`px-3 py-1.5 rounded-full text-[11px] font-black whitespace-nowrap transition-all border ${
                sortOrder === "verses"
                  ? "bg-accent/15 border-accent/40 text-accent"
                  : "sanctuary-pill text-muted-foreground hover:text-foreground"
              }`}
            >
              الأطول آيات
            </button>

            <button
              onClick={() => window.dispatchEvent(new CustomEvent("open_subscription_modal"))}
              className="mr-auto px-3 py-1.5 rounded-full text-[11px] font-black whitespace-nowrap bg-accent/12 border border-accent/35 text-accent hover:bg-accent/20 transition-all shrink-0 flex items-center gap-1.5"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>ادعم يقين</span>
            </button>
          </div>
        </div>
      </header>

      {/* ══════════════════════════════════════════
          MAIN LISTENING HALL WORKSPACE
      ══════════════════════════════════════════ */}
      <div className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-3 sm:gap-4 p-2.5 sm:p-4 pb-2 overflow-hidden">

        {/* ── RECITERS SANCTUARY PANEL (DESKTOP SIDEBAR) ── */}
        <aside className="hidden lg:flex flex-col sanctuary-panel p-3.5 h-full min-h-0 overflow-hidden gap-3">
          <div className="flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-black font-arabic text-foreground">نخبة القراء</h2>
            </div>
            <span className="sanctuary-pill px-2.5 py-0.5 text-[10px] font-black text-accent border-accent/35 tabular-nums">
              {filteredReciters.length}
            </span>
          </div>

          <div className="sanctuary-gold-hairline shrink-0" />

          {/* Reciter Search */}
          <div className="relative shrink-0">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={reciterSearch}
              onChange={e => setReciterSearch(e.target.value)}
              placeholder="ابحث عن قارئ بالاسم..."
              className="sanctuary-input w-full py-2 pr-9 pl-8 text-xs font-bold text-right placeholder:text-muted-foreground/65"
            />
            {reciterSearch && (
              <button
                onClick={() => setReciterSearch("")}
                aria-label="مسح بحث القارئ"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Riwayah & Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {[
              { id: "all", label: "الكل" },
              { id: "popular", label: "الأشهر" },
              { id: "mujawwad", label: "مجود" },
              { id: "warsh", label: "ورش وقالون" },
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setReciterFilter(f.id as any)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-black whitespace-nowrap transition-all border ${
                  reciterFilter === f.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "sanctuary-pill text-muted-foreground hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Scrollable Reciters Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2 pr-0.5">
            {filteredReciters.map((rec) => {
              const isActive = selectedReciter.id === rec.id;
              const popular = POPULAR_RECITERS.find(p => p.id === rec.id);
              const riwayah = getReciterRiwayah(rec);
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedReciter(rec)}
                  className={`group w-full text-right rounded-2xl p-2.5 flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                    isActive
                      ? "sanctuary-card border-accent/55 bg-primary/[0.06]"
                      : "bg-background/60 hover:bg-secondary/70 border border-border/70 hover:border-accent/40"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ReciterAvatar
                      src={getReciterAvatar(rec.id, rec.name)}
                      name={rec.name}
                      className={`w-10 h-10 rounded-xl border shrink-0 transition-transform ${
                        isActive
                          ? "border-primary ring-2 ring-accent/35 scale-105"
                          : "border-border group-hover:border-accent/45"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className={`text-xs font-black truncate transition-colors ${isActive ? "text-primary" : "text-foreground"}`}>
                        {rec.name.split(" ").slice(0, 3).join(" ")}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-accent/12 text-accent border border-accent/25">
                          {riwayah}
                        </span>
                        {popular && (
                          <span className="text-[9px] font-bold text-muted-foreground tabular-nums">
                            {popular.listens}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      isActive
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-secondary text-muted-foreground group-hover:bg-primary/15 group-hover:text-primary"
                    }`}
                  >
                    {isActive && isPlaying ? (
                      <Pause className="w-3 h-3 fill-current" />
                    ) : (
                      <Play className="w-3 h-3 fill-current translate-x-[0.5px]" />
                    )}
                  </span>
                </button>
              );
            })}

            {filteredReciters.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
                <Search className="w-6 h-6 text-muted-foreground/40" />
                <p className="text-xs font-bold text-muted-foreground">لا يوجد قراء بهذا الاسم</p>
              </div>
            )}
          </div>
        </aside>

        {/* ── CENTER STAGE: FEATURED RECITERS STRIP (MOBILE) + SURAH HALL ── */}
        <div className="flex flex-col gap-3 min-h-0 min-w-0 overflow-hidden">

          {/* Mobile/Tablet Quick Reciters Cards Strip */}
          <div className="lg:hidden shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {recitersToShow.map((rec) => {
              const isActive = selectedReciter.id === rec.id;
              const fullRec = RECITERS.find(r => r.id === rec.id) || selectedReciter;
              return (
                <button
                  key={rec.id}
                  onClick={() => setSelectedReciter(fullRec)}
                  className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-2xl transition-all border ${
                    isActive
                      ? "sanctuary-card border-accent/55 bg-primary/[0.08]"
                      : "bg-card border-border hover:border-accent/40"
                  }`}
                >
                  <ReciterAvatar
                    src={rec.avatar}
                    name={rec.name}
                    className={`w-8 h-8 rounded-full border shrink-0 ${
                      isActive ? "border-primary" : "border-border"
                    }`}
                  />
                  <div className="text-right">
                    <p className={`text-[11px] font-black whitespace-nowrap ${isActive ? "text-primary" : "text-foreground"}`}>
                      {rec.name.split(" ").slice(0, 2).join(" ")}
                    </p>
                    <p className="text-[9px] font-bold text-accent">{getReciterRiwayah(fullRec)}</p>
                  </div>
                </button>
              );
            })}

            <button
              onClick={() => setShowReciters(true)}
              className="shrink-0 px-3.5 py-2.5 rounded-2xl bg-secondary border border-accent/35 text-xs font-black text-foreground hover:border-primary/50 transition-all whitespace-nowrap"
            >
              كل القراء ({RECITERS.length})
            </button>
          </div>

          {/* Clean Numbered Surah Table */}
          <div className="sanctuary-panel flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Table Column Header */}
            <div className="flex items-center px-4 py-2.5 bg-secondary/45 border-b border-border text-[10px] font-black text-muted-foreground tracking-wider shrink-0">
              <div className="w-10 text-center">#</div>
              <div className="flex-1 text-right pr-2">السورة المباركة</div>
              <div className="hidden sm:block w-20 text-center">النزول</div>
              <div className="hidden sm:block w-16 text-center">الآيات</div>
              <div className="hidden md:block w-24 text-center">المدة</div>
              <div className="w-16 text-center">إجراء</div>
            </div>

            {/* Scrollable Surah Rows */}
            <div className="divide-y divide-border/70 overflow-y-auto flex-1 no-scrollbar">
              {allFiltered.map((surah) => {
                const isCurrent = surah.id === currentSurah.id;
                const isFav = favorites.includes(surah.id);
                const isMeccan = surah.type === "meccan";
                return (
                  <div
                    key={surah.id}
                    onClick={() => handleSurahSelect(surah)}
                    className={`group flex items-center px-4 py-2.5 cursor-pointer transition-all duration-200 ${
                      isCurrent
                        ? "bg-primary/[0.08] border-r-[3px] border-r-primary"
                        : "hover:bg-secondary/45 border-r-[3px] border-r-transparent"
                    }`}
                  >
                    {/* Number Medallion / Equalizer */}
                    <div className="w-10 flex items-center justify-center shrink-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all border ${
                          isCurrent
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-secondary/80 text-muted-foreground border-border/70 group-hover:border-accent/45 group-hover:text-foreground"
                        }`}
                      >
                        {isCurrent && isPlaying ? (
                          <div className="flex items-end justify-center gap-[2px] h-3">
                            <div className="w-[2.5px] rounded-sm bg-primary-foreground animate-music-bar" style={{ animationDelay: "0ms" }} />
                            <div className="w-[2.5px] rounded-sm bg-primary-foreground animate-music-bar" style={{ animationDelay: "150ms" }} />
                            <div className="w-[2.5px] rounded-sm bg-primary-foreground animate-music-bar" style={{ animationDelay: "300ms" }} />
                          </div>
                        ) : (
                          <span className="text-[11px] font-black tabular-nums">{surah.id}</span>
                        )}
                      </div>
                    </div>

                    {/* Surah Name & Meta */}
                    <div className="flex-1 text-right min-w-0 px-3">
                      <div className="flex items-center gap-2">
                        <p className={`text-sm font-black font-arabic leading-snug truncate ${isCurrent ? "text-primary" : "text-foreground"}`}>
                          سورة {surah.name}
                        </p>
                        {isCurrent && (
                          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black bg-accent/15 text-accent border border-accent/35">
                            {isPlaying ? "قيد التشغيل" : "متوقفة مؤقتاً"}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-muted-foreground font-bold">
                        <span className="truncate">{surah.transliteration}</span>
                        <span className="sm:hidden">•</span>
                        <span className="sm:hidden">{isMeccan ? "مكية" : "مدنية"}</span>
                        <span className="sm:hidden">•</span>
                        <span className="sm:hidden">{surah.total_verses} آية</span>
                      </div>
                    </div>

                    {/* Revelation Type Pill */}
                    <div className="hidden sm:flex w-20 justify-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                          isMeccan
                            ? "bg-accent/10 text-accent border-accent/30"
                            : "bg-primary/10 text-primary border-primary/25"
                        }`}
                      >
                        {isMeccan ? "مكية" : "مدنية"}
                      </span>
                    </div>

                    {/* Verses Count */}
                    <div className="hidden sm:block w-16 text-center font-bold text-xs text-muted-foreground tabular-nums">
                      {surah.total_verses}
                    </div>

                    {/* Duration */}
                    <div className="hidden md:block w-24 text-center font-bold text-xs text-muted-foreground tabular-nums">
                      {getSurahDuration(surah.id, surah.total_verses)}
                    </div>

                    {/* Favorite Action */}
                    <div className="w-16 flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        aria-label="إضافة للمفضلة"
                        onClick={e => {
                          e.stopPropagation();
                          toggleFavorite(surah.id);
                        }}
                        className={`p-2 rounded-full transition-all ${
                          isFav
                            ? "text-accent bg-accent/12"
                            : "text-muted-foreground/50 hover:text-accent hover:bg-secondary"
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? "fill-current" : ""}`} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {allFiltered.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-secondary border border-border flex items-center justify-center text-muted-foreground">
                    <Search className="w-5 h-5" />
                  </div>
                  <p className="text-xs text-muted-foreground font-bold">لا توجد سور مطابقة لبحثك</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════
          ELEVATED FLOATING SANCTUARY AUDIO PLAYER BAR
      ══════════════════════════════════════════ */}
      <div className="shrink-0 w-full max-w-[1440px] mx-auto px-2.5 sm:px-4 pb-2.5 sm:pb-3.5 pt-1 z-30">
        {audioError && (
          <div className="mb-2 px-3.5 py-2 rounded-2xl bg-destructive/12 border border-destructive/30 text-destructive text-xs font-bold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">{audioError}</span>
            </div>
            <button
              type="button"
              onClick={() => setAudioError(null)}
              aria-label="إغلاق التنبيه"
              className="p-1 rounded-lg hover:bg-destructive/15 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="sanctuary-surface border-accent/35 rounded-2xl sm:rounded-3xl p-3 sm:px-5 sm:py-3.5 flex flex-col gap-2.5 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 sanctuary-gold-hairline pointer-events-none" />

          {/* Warm Oud-Gold Progress Seek Bar */}
          <div className="flex items-center gap-2.5 w-full">
            <span className="text-[10px] font-black text-muted-foreground tabular-nums shrink-0 w-9 text-right">
              {fmt(currentTime)}
            </span>

            <div className="relative flex-1 h-4 flex items-center group/slider">
              {/* Subtle Decorative Waveform on Large Screens */}
              <div className="hidden xl:flex items-center justify-between gap-[2px] w-full h-3.5 opacity-25 pointer-events-none absolute inset-0" dir="ltr">
                {Array.from({ length: waveBarCount }).map((_, i) => {
                  const isActiveBar = (i / waveBarCount) * 100 <= localProgress;
                  const height = 4 + Math.abs(Math.sin(i * 0.55)) * 8;
                  return (
                    <div
                      key={i}
                      className={`w-[2px] rounded-full transition-colors ${isActiveBar ? "bg-accent" : "bg-muted-foreground/35"}`}
                      style={{ height: `${height}px` }}
                    />
                  );
                })}
              </div>

              {/* Base Track */}
              <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden relative border border-border/60">
                {/* Warm Gold Fill */}
                <div
                  className="absolute inset-y-0 right-0 bg-gradient-to-l from-accent via-accent to-primary rounded-full transition-[width] duration-75"
                  style={{ width: `${localProgress}%` }}
                />
              </div>

              {/* Thumb */}
              <div
                className="absolute w-3.5 h-3.5 rounded-full bg-card border-2 border-accent shadow-md transition-transform scale-100 sm:scale-90 group-hover/slider:scale-110 pointer-events-none"
                style={{ right: `calc(${localProgress}% - 7px)` }}
              />

              {/* Native Range Input */}
              <input
                type="range"
                min="0"
                max="100"
                step="0.1"
                value={localProgress}
                onChange={handleSliderChange}
                onMouseDown={() => setIsDragging(true)}
                onTouchStart={() => setIsDragging(true)}
                onMouseUp={handleSliderRelease}
                onTouchEnd={handleSliderRelease}
                aria-label="تقدم التلاوة"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
            </div>

            <span className="text-[10px] font-black text-muted-foreground tabular-nums shrink-0 w-9 text-left">
              {fmt(duration)}
            </span>
          </div>

          {/* Controls & Track Meta Row */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-2.5 md:gap-4">
            {/* Active Track & Reciter Info */}
            <div className="flex items-center justify-between md:justify-start gap-3 w-full md:w-auto md:min-w-[230px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-accent/35 bg-secondary shrink-0">
                  <img
                    src="/quran_3d_hero.png"
                    alt="Quran"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src = "/logo/logo.png";
                    }}
                  />
                  <div className="absolute inset-0 bg-primary/25 flex items-center justify-center">
                    <Disc className={`w-4 h-4 text-primary-foreground ${isPlaying ? "animate-spin-slow" : ""}`} />
                  </div>
                </div>
                <div className="text-right min-w-0">
                  <h2 className="text-sm font-black font-arabic text-foreground leading-tight truncate">
                    سورة {currentSurah.name}
                  </h2>
                  <button
                    onClick={() => setShowReciters(true)}
                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:text-primary transition-colors max-w-[180px] truncate"
                  >
                    <span className="truncate">{selectedReciter.name}</span>
                    <ChevronDown className="w-3 h-3 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Compact Mobile Play Cluster */}
              <div className="flex md:hidden items-center gap-1 shrink-0">
                <button
                  onClick={handlePrev}
                  aria-label="السورة السابقة"
                  className="p-2 text-muted-foreground hover:text-foreground rounded-full transition-colors"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  aria-label={isPlaying ? "إيقاف مؤقت" : "تشغيل"}
                  className="sanctuary-btn-primary w-10 h-10 rounded-full flex items-center justify-center active:scale-95 transition-transform"
                >
                  {isPlaying && isAudioLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current translate-x-[0.5px]" />
                  )}
                </button>
                <button
                  onClick={handleNext}
                  aria-label="السورة التالية"
                  className="p-2 text-muted-foreground hover:text-foreground rounded-full transition-colors"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>
              </div>
            </div>

            {/* Desktop Center Playback Controls */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <button
                onClick={() => setIsShuffle(!isShuffle)}
                title="تشغيل عشوائي"
                className={`p-2 rounded-full transition-all ${
                  isShuffle
                    ? "bg-accent/15 text-accent border border-accent/35"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                onClick={handlePrev}
                title="السورة السابقة"
                className="p-2 text-foreground/80 hover:text-primary hover:bg-secondary rounded-full transition-all"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              <button
                onClick={() => setIsPlaying(!isPlaying)}
                aria-label={isPlaying ? "إيقاف مؤقت" : "تشغيل"}
                className="sanctuary-btn-primary w-11 h-11 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all"
              >
                {isPlaying && isAudioLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                )}
              </button>

              <button
                onClick={handleNext}
                title="السورة التالية"
                className="p-2 text-foreground/80 hover:text-primary hover:bg-secondary rounded-full transition-all"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                onClick={() => setIsRepeat(!isRepeat)}
                title="تكرار السورة"
                className={`p-2 rounded-full transition-all ${
                  isRepeat
                    ? "bg-accent/15 text-accent border border-accent/35"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                <Repeat className="w-4 h-4" />
              </button>
            </div>

            {/* Utility Controls & Volume */}
            <div className="w-full md:w-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar justify-start md:justify-end">
              {/* Mobile Shuffle & Repeat */}
              <button
                onClick={() => setIsShuffle(!isShuffle)}
                className={`md:hidden px-2.5 py-1.5 rounded-xl text-[10px] font-black border shrink-0 flex items-center gap-1 ${
                  isShuffle
                    ? "bg-accent/15 border-accent/35 text-accent"
                    : "sanctuary-pill text-muted-foreground"
                }`}
              >
                <Shuffle className="w-3 h-3" />
                <span>عشوائي</span>
              </button>

              <button
                onClick={() => setIsRepeat(!isRepeat)}
                className={`md:hidden px-2.5 py-1.5 rounded-xl text-[10px] font-black border shrink-0 flex items-center gap-1 ${
                  isRepeat
                    ? "bg-accent/15 border-accent/35 text-accent"
                    : "sanctuary-pill text-muted-foreground"
                }`}
              >
                <Repeat className="w-3 h-3" />
                <span>تكرار</span>
              </button>

              <button
                onClick={togglePlaybackSpeed}
                title="سرعة التلاوة"
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black border shrink-0 flex items-center gap-1 transition-all ${
                  playbackSpeed !== 1.0
                    ? "bg-accent/15 border-accent/35 text-accent"
                    : "sanctuary-pill text-muted-foreground hover:text-foreground"
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span className="tabular-nums">{playbackSpeed.toFixed(2)}x</span>
              </button>

              <button
                onClick={toggleSleepTimer}
                title="مؤقت النوم"
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black border shrink-0 flex items-center gap-1 transition-all ${
                  sleepTimeLeft !== null
                    ? "bg-accent/15 border-accent/35 text-accent"
                    : "sanctuary-pill text-muted-foreground hover:text-foreground"
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                <span className="tabular-nums">{sleepTimeLeft !== null ? fmt(sleepTimeLeft) : "مؤقت"}</span>
              </button>

              <button
                onClick={() => toggleFavorite(currentSurah.id)}
                title="المفضلة"
                className={`p-2 rounded-xl border shrink-0 transition-all ${
                  favorites.includes(currentSurah.id)
                    ? "bg-accent/15 border-accent/35 text-accent"
                    : "sanctuary-pill text-muted-foreground hover:text-foreground"
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${favorites.includes(currentSurah.id) ? "fill-current" : ""}`} />
              </button>

              <button
                onClick={downloadSurah}
                title="تحميل MP3"
                className="p-2 rounded-xl sanctuary-pill text-muted-foreground hover:text-primary hover:border-primary/40 shrink-0 transition-all"
              >
                <Download className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={handleShare}
                title="مشاركة"
                className="p-2 rounded-xl sanctuary-pill text-muted-foreground hover:text-primary hover:border-primary/40 shrink-0 transition-all"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>

              {/* Volume Control */}
              <div className="hidden sm:flex items-center gap-1.5 pr-1.5 border-r border-border shrink-0 w-28">
                <button
                  onClick={() => setIsMuted(!isMuted)}
                  aria-label={isMuted ? "إلغاء كتم الصوت" : "كتم الصوت"}
                  className="text-muted-foreground hover:text-foreground p-1 shrink-0"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-destructive" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    setVolume(parseFloat(e.target.value));
                    if (isMuted) setIsMuted(false);
                  }}
                  aria-label="مستوى الصوت"
                  className="w-full h-1 bg-secondary rounded-full cursor-pointer accent-primary"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════
          SANCTUARY RECITER PICKER MODAL (197 RECITERS)
      ══════════════════════════════════════════ */}
      <AnimatePresence>
        {showReciters && (
          <div className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowReciters(false)}
              className="absolute inset-0 bg-foreground/35 dark:bg-black/75 backdrop-blur-md"
            />
            <motion.div
              initial={{ y: "100%", opacity: 0.7 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0.7 }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="relative w-full max-w-2xl sanctuary-modal rounded-b-none sm:rounded-[1.75rem] overflow-hidden flex flex-col"
              style={{ maxHeight: "82dvh" }}
            >
              {/* Mobile Handle Bar */}
              <div className="flex sm:hidden justify-center pt-3 pb-1 shrink-0">
                <div className="w-10 h-1 bg-border rounded-full" />
              </div>

              {/* Modal Header */}
              <div className="px-5 py-3.5 flex items-center justify-between shrink-0 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary">
                    <Headphones className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-foreground font-arabic">
                      اختر القارئ
                    </h3>
                    <p className="text-[10px] font-bold text-muted-foreground">
                      {filteredReciters.length} من {RECITERS.length} قارئ متاح
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowReciters(false)}
                  aria-label="إغلاق"
                  className="p-2 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search & Riwayah Filter inside Modal */}
              <div className="px-5 py-3 shrink-0 border-b border-border space-y-2.5 bg-secondary/25">
                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    value={reciterSearch}
                    onChange={e => setReciterSearch(e.target.value)}
                    placeholder="ابحث عن قارئ من بين 197 قارئاً..."
                    className="sanctuary-input w-full py-2.5 pr-10 pl-9 text-xs font-bold text-right placeholder:text-muted-foreground/65"
                  />
                  {reciterSearch && (
                    <button
                      onClick={() => setReciterSearch("")}
                      aria-label="مسح البحث"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {[
                    { id: "all", label: `الكل (${RECITERS.length})` },
                    { id: "popular", label: "الأكثر استماعاً" },
                    { id: "mujawwad", label: "المصحف المجود" },
                    { id: "warsh", label: "ورش وقالون" },
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setReciterFilter(f.id as any)}
                      className={`px-3 py-1 rounded-full text-[11px] font-black whitespace-nowrap transition-all border ${
                        reciterFilter === f.id
                          ? "bg-primary text-primary-foreground border-primary"
                          : "sanctuary-pill text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Reciters Grid */}
              <div className="flex-1 overflow-y-auto no-scrollbar p-4">
                {filteredReciters.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
                    <Search className="w-8 h-8 text-muted-foreground/40" />
                    <p className="text-xs text-muted-foreground font-bold">لا يوجد قراء بهذا الاسم</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {filteredReciters.map(rec => {
                      const isSel = selectedReciter.id === rec.id;
                      const riwayah = getReciterRiwayah(rec);
                      return (
                        <button
                          key={rec.id}
                          onClick={() => {
                            setSelectedReciter(rec);
                            setShowReciters(false);
                          }}
                          className={`w-full flex items-center gap-3 p-3 rounded-2xl transition-all text-right ${
                            isSel
                              ? "sanctuary-card border-accent/55 bg-primary/[0.08]"
                              : "bg-background/70 border border-border hover:border-accent/40 hover:bg-secondary/60"
                          }`}
                        >
                          <ReciterAvatar
                            src={getReciterAvatar(rec.id, rec.name)}
                            name={rec.name}
                            className={`w-10 h-10 rounded-xl border shrink-0 ${
                              isSel ? "border-primary" : "border-border"
                            }`}
                          />
                          <div className="flex-1 min-w-0">
                            <p className={`text-xs font-black truncate ${isSel ? "text-primary" : "text-foreground"}`}>
                              {rec.name}
                            </p>
                            <span className="inline-block mt-1 text-[9px] font-black px-2 py-0.5 rounded-md bg-accent/12 text-accent border border-accent/25">
                              {riwayah}
                            </span>
                          </div>
                          {isSel && (
                            <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
