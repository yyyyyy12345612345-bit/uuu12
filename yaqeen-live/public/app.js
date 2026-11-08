// app.js — Yaqeen Live Studio Client Controller (100% Connected & Keys Restored)
const API_BASE = "";

// Admin token support: sends x-admin-token on /api/live/* and asks for it on 401
(function () {
  const KEY = "yaqeen_admin_token";
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (u, o = {}, retried = false) {
    const t = localStorage.getItem(KEY);
    const isLive = String(u).includes("/api/live/");
    const opts = t && isLive ? { ...o, headers: { ...(o.headers || {}), "x-admin-token": t } } : o;
    const r = await origFetch(u, opts);
    if (r.status === 401 && isLive && !retried) {
      const n = window.prompt("🔐 أدخل كلمة سر لوحة التحكم:");
      if (n) {
        localStorage.setItem(KEY, n.trim());
        return window.fetch(u, o, true);
      }
    }
    return r;
  };
  const OrigES = window.EventSource;
  window.EventSource = function (url, cfg) {
    const t = localStorage.getItem(KEY);
    const full = t ? url + (url.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(t) : url;
    return new OrigES(full, cfg);
  };
})();

// Default Restored Credentials
const DEFAULT_YT_URL = "rtmps://a.rtmps.youtube.com/live2";
const DEFAULT_YT_KEY = "pqby-wwgw-580q-71p4-4fsy";
const DEFAULT_KICK_URL = "rtmps://fa723fc1b171.global-contribute.live-video.net/app";
const DEFAULT_KICK_KEY = "sk_us-west-2_TWSRR9NxRuk1_CjaubpnSEKkiZ5LvYJ2nVDDDyCVUrS";

// DOM Elements
const uiThemeToggleBtn = document.getElementById("uiThemeToggleBtn");
const uiThemeIcon = document.getElementById("uiThemeIcon");
const uiThemeLabel = document.getElementById("uiThemeLabel");
const copyDisplayLinkBtn = document.getElementById("copyDisplayLinkBtn");

const reciterSelect = document.getElementById("reciterSelect");
const surahSelect = document.getElementById("surahSelect");
const surahSearchInput = document.getElementById("surahSearchInput");
const modeSelect = document.getElementById("modeSelect");
const qualitySelect = document.getElementById("qualitySelect");
const bgPresetSelect = document.getElementById("bgPresetSelect");
const customBgBox = document.getElementById("customBgBox");
const customBgInput = document.getElementById("customBgInput");
const applyCustomBgBtn = document.getElementById("applyCustomBgBtn");
const bgCategoryTabs = document.getElementById("bgCategoryTabs");
const bgGalleryGrid = document.getElementById("bgGalleryGrid");

const captionEnable = document.getElementById("captionEnable");
const tickerEnable = document.getElementById("tickerEnable");
const brandEnable = document.getElementById("brandEnable");
const autoSyncCaptionCheck = document.getElementById("autoSyncCaptionCheck");
const syncActiveTvItemCheck = document.getElementById("syncActiveTvItemCheck");
const quickApplyIdentityBtn = document.getElementById("quickApplyIdentityBtn");

const captionStyleSelect = document.getElementById("captionStyleSelect");
const identityThemesGrid = document.getElementById("identityThemesGrid");
const captionTitleInput = document.getElementById("captionTitleInput");
const captionSubInput = document.getElementById("captionSubInput");
const audioPreview = document.getElementById("audioPreview");

// Monitor Elements
const monitorScreen = document.getElementById("monitorScreen");
const previewVideo = document.getElementById("previewVideo");
const previewImage = document.getElementById("previewImage");
const monitorBrandHeader = document.getElementById("monitorBrandHeader");
const monitorMeccaClock = document.getElementById("monitorMeccaClock");
const monitorUpNextPill = document.getElementById("monitorUpNextPill");
const monitorUpNextText = document.getElementById("monitorUpNextText");
const monitorTickerBar = document.getElementById("monitorTickerBar");
const monitorProgressBar = document.getElementById("monitorProgressBar");

const previewBannerOverlay = document.getElementById("previewBannerOverlay");
const previewBannerTitle = document.getElementById("previewBannerTitle");
const previewBannerSub = document.getElementById("previewBannerSub");
const hudResolution = document.getElementById("hudResolution");

// Test Simulation Elements
const toggleTestBtn = document.getElementById("toggleTestBtn");
const quickTestBtn = document.getElementById("quickTestBtn");
const testBtnIcon = document.getElementById("testBtnIcon");
const testBtnText = document.getElementById("testBtnText");
const previewBadge = document.getElementById("previewBadge");
const previewAudioSync = document.getElementById("previewAudioSync");
const audioVisualizer = document.getElementById("audioVisualizer");
const previewMuteBtn = document.getElementById("previewMuteBtn");
const previewVolume = document.getElementById("previewVolume");
const previewAudioTime = document.getElementById("previewAudioTime");

// Platform Elements
const ytEnable = document.getElementById("ytEnable");
const ytUrl = document.getElementById("ytUrl");
const ytKey = document.getElementById("ytKey");

const kickEnable = document.getElementById("kickEnable");
const kickUrl = document.getElementById("kickUrl");
const kickKey = document.getElementById("kickKey");

const ttEnable = document.getElementById("ttEnable");
const ttUrl = document.getElementById("ttUrl");
const ttKey = document.getElementById("ttKey");

// Action Buttons & Metrics
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const updateLiveBtn = document.getElementById("updateLiveBtn");
const saveKeysBtn = document.getElementById("saveKeysBtn");
const clearLogsBtn = document.getElementById("clearLogsBtn");
const copyLogsBtn = document.getElementById("copyLogsBtn");
const terminalBody = document.getElementById("terminalBody");

const ytLiveTitle = document.getElementById("ytLiveTitle");
const ytLiveDesc = document.getElementById("ytLiveDesc");
const copyTitleBtn = document.getElementById("copyTitleBtn");
const copyDescBtn = document.getElementById("copyDescBtn");
const diagnosticBanner = document.getElementById("diagnosticBanner");
const diagnosticTitle = document.getElementById("diagnosticTitle");
const diagnosticDesc = document.getElementById("diagnosticDesc");

const liveBadge = document.getElementById("liveBadge");
const liveStatusText = document.getElementById("liveStatusText");
const metricUptime = document.getElementById("metricUptime");
const metricBitrate = document.getElementById("metricBitrate");
const metricFps = document.getElementById("metricFps");
const metricPlatforms = document.getElementById("metricPlatforms");

// TV Channel Schedule Elements
const tvChannelSection = document.getElementById("tvChannelSection");
const tvProgramList = document.getElementById("tvProgramList");
const addTvItemBtn = document.getElementById("addTvItemBtn");
const addTvItemDirectBtn = document.getElementById("addTvItemDirectBtn");
const addFullMushafBtn = document.getElementById("addFullMushafBtn");
const addTopRecitersBtn = document.getElementById("addTopRecitersBtn");
const addPeaceSurahsBtn = document.getElementById("addPeaceSurahsBtn");
const clearTvScheduleBtn = document.getElementById("clearTvScheduleBtn");
const tvItemCountBadge = document.getElementById("tvItemCountBadge");

// Smart Daily Grid Buttons
const presetMorningBtn = document.getElementById("presetMorningBtn");
const presetSunsetBtn = document.getElementById("presetSunsetBtn");
const presetNightBtn = document.getElementById("presetNightBtn");
const topMeccaClock = document.getElementById("topMeccaClock");

// Studio State
let recitersList = [];
let surahsList = [];
let backgroundsList = [];
let themesList = [];

let activeBgCategory = "all";
let currentSelectedBgUrl = "";
let currentSelectedTheme = "royal_mushaf";
let isTestMode = false;
let isCaptionManuallyEdited = false;
let currentStatus = "idle";
let activeTvIndex = 0;

// Built-in Fallback Themes
const FALLBACK_THEMES = [
  { id: "royal_mushaf", name: "👑 المصحف الملكي المذهب", badge: "كلاسيكي", primary: "#f59e0b", secondary: "#fde047", bg: "#081022" },
  { id: "andalusian_arch", name: "🕌 المحراب الأندلسي الزمردي", badge: "أندلسي", primary: "#10b981", secondary: "#fde047", bg: "#04241b" },
  { id: "golden_cartouche", name: "🕋 كسوة الكعبة المشرفة", badge: "ملكي", primary: "#eab308", secondary: "#fef9c3", bg: "#090d18" },
  { id: "haramain_pearl", name: "🤍 لؤلؤة الحرمين الشريفين", badge: "الحرمين", primary: "#10b981", secondary: "#fbbf24", bg: "#041e19" },
  { id: "al_aqsa_turquoise", name: "💎 قبة الصخرة الفيروزية", badge: "فيروزي", primary: "#06b6d4", secondary: "#fde047", bg: "#061e2e" },
  { id: "laylat_alqadr", name: "🌙 سكينة ليلة القدر", badge: "ليلي", primary: "#818cf8", secondary: "#fde047", bg: "#0f0c29" },
  { id: "modern_glass", name: "✨ القناة الفضائية الحديثة", badge: "عصري", primary: "#38bdf8", secondary: "#fbbf24", bg: "#0f172a" },
  { id: "sapphire_night", name: "💠 ياقوت الليل", badge: "أزرق", primary: "#60a5fa", secondary: "#e0f2fe", bg: "#0a1633" },
  { id: "emerald_garden", name: "🌿 روضة الزمرد", badge: "أخضر", primary: "#34d399", secondary: "#fef3c7", bg: "#07281a" },
  { id: "rose_dawn", name: "🌸 فجر الورد", badge: "وردي", primary: "#fb7185", secondary: "#fde68a", bg: "#2a0f1c" },
  { id: "sapphire_night", name: "💠 ياقوت الليل", badge: "أزرق", primary: "#60a5fa", secondary: "#e0f2fe", bg: "#0a1633" },
  { id: "emerald_garden", name: "🌿 روضة الزمرد", badge: "أخضر", primary: "#34d399", secondary: "#fef3c7", bg: "#07281a" },
  { id: "rose_dawn", name: "🌸 فجر الورد", badge: "وردي", primary: "#fb7185", secondary: "#fde68a", bg: "#2a0f1c" },
  { id: "minimal_cinema", name: "🎬 السينمائي الهادئ", badge: "سينمائي", primary: "#e2e8f0", secondary: "#fbbf24", bg: "#090d16" }
];

// Built-in Fallback Backgrounds (100% 16:9 Widescreen)
const FALLBACK_BACKGROUNDS = [
  { id: "vid_1", category: "videos", type: "video", name: "🌌 سماء الليل والقمر والزهور", url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_600,h_1080,g_center/c_fill,w_1280,h_720,g_center/v1782883604/1122_dcoj9o.mp4", thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_600,h_1080,g_center/c_fill,w_640,h_360,g_center,so_1/v1782883604/1122_dcoj9o.jpg" },
  { id: "vid_2", category: "videos", type: "video", name: "🌊 جسر خشبي وبحيرة القمر", url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_1520,h_855,g_center/c_fill,w_1280,h_720,g_center/v1782883685/1122%D9%81%D8%AE%D8%A7%D9%84_zqltaa.mp4", thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_1520,h_855,g_center/c_fill,w_640,h_360,g_center,so_1/v1782883685/1122%D9%81%D8%AE%D8%A7%D9%84_zqltaa.jpg" },
  { id: "vid_3", category: "videos", type: "video", name: "🪐 فضاء عميق ومجرة كونية", url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881189/5920292944983629707_g77wkb.mp4", thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_fill,w_640,h_360,so_1/v1782881189/5920292944983629707_g77wkb.jpg" },
  { id: "vid_4", category: "videos", type: "video", name: "🌊 أمواج المحيط الهادئة", url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782883643/1122%D9%81%D8%AE%D8%A7%D9%84%D8%A8%D9%8A%D9%86%D9%84%D8%A8%D8%B1_y7hc0k.mp4", thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_fill,w_640,h_360,so_1/v1782883643/1122%D9%81%D8%AE%D8%A7%D9%84%D8%A8%D9%8A%D9%86%D9%84%D8%A8%D8%B1_y7hc0k.jpg" },
  { id: "vid_5", category: "videos", type: "video", name: "🌲 نهر جارٍ وسط الغابات", url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782883479/00_vhysba.mp4", thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_fill,w_640,h_360,so_1/v1782883479/00_vhysba.jpg" },
  { id: "vid_6", category: "videos", type: "video", name: "🌅 شروق شمس ذهبي على الغابات", url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881179/4_qwjfw4.mp4", thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_fill,w_640,h_360,so_1/v1782881179/4_qwjfw4.jpg" },
  { id: "vid_7", category: "videos", type: "video", name: "🌇 غروب شمس دافئ على الشاطئ", url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782883496/1122%D9%81%D8%AE_a8dz7p.mp4", thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_fill,w_640,h_360,so_1/v1782883496/1122%D9%81%D8%AE_a8dz7p.jpg" }
];

// Default TV Schedule
let tvSchedule = [
  { reciterId: "hassan_saleh", surahId: 55, title: "سورة الرحمن", reciterName: "الشيخ حسن صالح", backgroundUrl: FALLBACK_BACKGROUNDS[0].url },
  { reciterId: "minshawi", surahId: 36, title: "سورة يس", reciterName: "الشيخ محمد صديق المنشاوي", backgroundUrl: FALLBACK_BACKGROUNDS[1].url },
  { reciterId: "yasser_dossari", surahId: 67, title: "سورة الملك", reciterName: "الشيخ ياسر الدوسري", backgroundUrl: FALLBACK_BACKGROUNDS[2].url },
  { reciterId: "abdulbasit", surahId: 56, title: "سورة الواقعة", reciterName: "الشيخ عبد الباسط عبد الصمد", backgroundUrl: FALLBACK_BACKGROUNDS[3].url },
  { reciterId: "maher_muaiqly", surahId: 19, title: "سورة مريم", reciterName: "الشيخ ماهر المعيقلي", backgroundUrl: FALLBACK_BACKGROUNDS[4].url },
  { reciterId: "mishary_afasy", surahId: 18, title: "سورة الكهف", reciterName: "الشيخ مشاري راشد العفاسي", backgroundUrl: FALLBACK_BACKGROUNDS[5].url }
];

// 33 Authentic Prophetic Hadiths, Adhkar & Duas for Continuous Ticker
const NAFHAT_TICKER_ITEMS = [
  { type: "hadith", icon: "✨", text: "قال رسول الله ﷺ: «خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ» (رواه البخاري)" },
  { type: "hadith", icon: "📖", text: "قال رسول الله ﷺ: «اقْرَؤُوا القُرْآنَ فإنَّه يَأْتي يَومَ القِيامَةِ شَفِيعًا لأَصْحابِهِ» (رواه مسلم)" },
  { type: "hadith", icon: "👑", text: "قال رسول الله ﷺ: «يُقَالُ لِصَاحِبِ الْقُرْآنِ: اقْرَأْ وَارْتَقِ وَرَتِّلْ كَمَا كُنْتَ تُرَتِّلُ فِي الدُّنْيَا، فَإِنَّ مَنْزِلَتَكَ عِنْدَ آخِرِ آيَةٍ تَقْرَؤُهَا»" },
  { type: "hadith", icon: "🕊️", text: "قال رسول الله ﷺ: «مَا اجْتَمَعَ قَوْمٌ فِي بَيْتٍ مِنْ بُيُوتِ اللَّهِ يَتْلُونَ كِتَابَ اللَّهِ وَيَتَدَارَسُونَهُ بَيْنَهُمْ، إِلَّا نَزَلَتْ عَلَيْهِمُ السَّكِينَةُ، وَغَشِيَتْهُمُ الرَّحْمَةُ»" },
  { type: "hadith", icon: "🌟", text: "قال رسول الله ﷺ: «الْمَاهِرُ بِالْقُرْآنِ مَعَ السَّفَرَةِ الْكِرَامِ الْبَرَرَةِ، وَالَّذِي يَقْرَأُ الْقُرْآنَ وَيَتَتَعْتَعُ فِيهِ وَهُوَ عَلَيْهِ شَاقٌّ لَهُ أَجْرَانِ»" },
  { type: "hadith", icon: "💎", text: "قال رسول الله ﷺ: «مَنْ قَرَأَ حَرْفًا مِنْ كِتَابِ اللَّهِ فَلَهُ بِهِ حَسَنَةٌ، وَالحَسَنَةُ بِعَشْرِ أَمْثَالِهَا»" },
  { type: "hadith", icon: "🛡️", text: "قال رسول الله ﷺ: «سُورَةُ تَبَارَكَ هِيَ الْمَانِعَةُ مِنْ عَذَابِ الْقَبْرِ»" },
  { type: "hadith", icon: "🌙", text: "قال رسول الله ﷺ: «مَنْ قَرَأَ آيَةَ الْكُرْسِيِّ دُبُرَ كُلِّ صَلَاةٍ مَكْتُوبَةٍ لَمْ يَمْنَعْهُ مِنْ دُخُولِ الْجَنَّةِ إِلَّا أَنْ يَمُوتَ»" },
  { type: "dhikr", icon: "🌿", text: "«سُبْحَانَ اللَّهِ وَبِحَمْدِهِ ، سُبْحَانَ اللَّهِ الْعَظِيمِ» — كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن" },
  { type: "dhikr", icon: "🗝️", text: "«لا حَوْلَ وَلا قُوَّةَ إِلا بِاللَّهِ» — كنز عظيم من كنوز الجنة" },
  { type: "dhikr", icon: "🌸", text: "«أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لا إِلَهَ إِلا هُوَ الْحَيُّ الْقَيُّومُ وَأَتُوبُ إِلَيْهِ»" },
  { type: "dhikr", icon: "🤍", text: "«لا إِلَهَ إِلا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ» — دعوة ذي النون" },
  { type: "dhikr", icon: "🌴", text: "«سُبْحَانَ اللَّهِ ، وَالْحَمْدُ لِلَّهِ ، وَلا إِلَهَ إِلا اللَّهُ ، وَاللَّهُ أَكْبَرُ» — أحبّ الكلام إلى الله" },
  { type: "dhikr", icon: "🕊️", text: "«رَضِيتُ بِاللَّهِ رَبًّا، وَبِالإِسْلامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا وَرَسُولاً»" },
  { type: "dhikr", icon: "✨", text: "«حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ» — أمان الخائفين وسكينة المتوكلين" },
  { type: "salawat", icon: "💚", text: "«اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ وَعَلَى آلِهِ وَصَحْبِهِ أَجْمَعِينَ»" },
  { type: "salawat", icon: "🕋", text: "قال رسول الله ﷺ: «مَنْ صَلَّى عَلَيَّ صَلَاةً وَاحِدَةً صَلَّى اللَّهُ عَلَيْهِ بِهَا عَشْرًا»" },
  { type: "quran_dua", icon: "🤲", text: "﴿رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ﴾" },
  { type: "quran_dua", icon: "🤲", text: "﴿رَبِّ اشْرَحْ لِي صَدْرِي • وَيَسِّرْ لِي أَمْرِي • وَاحْلُلْ عُقْدَةً مِّن لِّسَانِي • يَفْقَهُوا قَوْلِي﴾" },
  { type: "quran_dua", icon: "🤲", text: "﴿رَبَّنَا لا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِنْ لَدُنْكَ رَحْمَةً إِنَّكَ أَنْتَ الْوَهَّابُ﴾" },
  { type: "dua", icon: "📜", text: "«اللَّهُمَّ اجْعَلِ الْقُرْآنَ الْعَظِيمَ رَبِيعَ قُلُوبِنَا، وَنُورَ صُدُورِنَا، وَجَلَاءَ أَحْزَانِنَا، وَذَهَابَ هُمُومِنَا وَغُمُومِنَا»" },
  { type: "brand", icon: "🌐", text: "منصة يقين القرآنية | yaqeenalquran.online — تلاوات خاشعة وبث قرآني مباشر 24/7 دون انقطاع" }
];

// -------------------------------------------------------------
// 1. Initialization
// -------------------------------------------------------------
async function init() {
  initUiTheme();
  initMeccaClock();
  initStudioTicker();
  loadSavedKeys();

  try {
    const res = await fetch(`${API_BASE}/api/live/data`);
    const data = await res.json();
    recitersList = data.reciters || [];
    surahsList = data.surahs || [];
    backgroundsList = Array.isArray(data.backgrounds) && data.backgrounds.length > 0 ? data.backgrounds : FALLBACK_BACKGROUNDS;
    themesList = Array.isArray(data.themes) && data.themes.length > 0 ? data.themes : FALLBACK_THEMES;

    populateReciters();
    populateSurahs();
    populateBackgroundSelect();
    renderBackgroundGallery();
    renderIdentityThemesGrid();

    // Restore saved selections
    const savedReciter = localStorage.getItem("yaqeen_live_reciter");
    if (savedReciter && recitersList.some((r) => r.id === savedReciter)) {
      reciterSelect.value = savedReciter;
    }

    const savedSurah = localStorage.getItem("yaqeen_live_surah") || "55";
    if (surahsList.some((s) => String(s.id) === String(savedSurah))) {
      surahSelect.value = savedSurah;
    }

    const savedMode = localStorage.getItem("yaqeen_live_mode") || "tv_channel";
    if (modeSelect) modeSelect.value = savedMode;

    const savedQuality = localStorage.getItem("yaqeen_live_quality") || "720";
    if (qualitySelect) qualitySelect.value = savedQuality;

    const savedTheme = localStorage.getItem("yaqeen_live_caption_style") || localStorage.getItem("yaqeen_live_theme") || "royal_mushaf";
    selectIdentityTheme(savedTheme, false);

    let savedBg = localStorage.getItem("yaqeen_live_bg") || backgroundsList[0]?.url || "";
    if (savedBg.includes("/v1782883604/1122_dcoj9o.mp4") && !savedBg.includes("c_crop")) {
      savedBg = FALLBACK_BACKGROUNDS[0].url;
    }
    selectBackgroundUrl(savedBg, false);

    updateAudioPreview(false);
    renderTvSchedule();
    syncMonitorLayers();
  } catch (err) {
    appendLog(`❌ خطأ في تحميل بيانات الاستوديو: ${err.message}`, "red");
  }

  setupEventListeners();
  connectSSE();
}

function initUiTheme() {
  const savedUiTheme = localStorage.getItem("yaqeen_studio_ui_theme") || "light";
  if (savedUiTheme === "dark") {
    document.body.classList.add("dark-theme");
    if (uiThemeIcon) uiThemeIcon.textContent = "☀️";
    if (uiThemeLabel) uiThemeLabel.textContent = "المظهر الفاتح";
  }
  if (uiThemeToggleBtn) {
    uiThemeToggleBtn.addEventListener("click", () => {
      const isDark = document.body.classList.toggle("dark-theme");
      localStorage.setItem("yaqeen_studio_ui_theme", isDark ? "dark" : "light");
      if (uiThemeIcon) uiThemeIcon.textContent = isDark ? "☀️" : "🌙";
      if (uiThemeLabel) uiThemeLabel.textContent = isDark ? "المظهر الفاتح" : "المظهر الداكن";
    });
  }
}

function initMeccaClock() {
  const studioEgyptClock = document.getElementById("studioEgyptClock");
  const tick = () => {
    const now = new Date();
    let formatted;
    try {
      formatted = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Riyadh",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).format(now);
    } catch {
      const m = new Date(now.getTime() + 3 * 3600 * 1000);
      formatted = [m.getUTCHours(), m.getUTCMinutes(), m.getUTCSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
    }
    if (topMeccaClock) topMeccaClock.textContent = formatted;
    if (monitorMeccaClock) monitorMeccaClock.textContent = formatted;

    if (studioEgyptClock) {
      try {
        studioEgyptClock.textContent = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Africa/Cairo",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).format(now);
      } catch {
        const egyptTime = new Date(now.getTime() + (now.getTimezoneOffset() + 120) * 60000);
        const eh = String(egyptTime.getHours()).padStart(2, "0");
        const em = String(egyptTime.getMinutes()).padStart(2, "0");
        const es = String(egyptTime.getSeconds()).padStart(2, "0");
        studioEgyptClock.textContent = `${eh}:${em}:${es}`;
      }
    }
  };
  tick();
  setInterval(tick, 1000);
}

function initStudioTicker() {
  const chunk1 = document.getElementById("studioTickerChunk1");
  const chunk2 = document.getElementById("studioTickerChunk2");
  const track = document.getElementById("studioTickerTrack");
  if (!chunk1 || !chunk2) return;

  const render = (items) => {
    const html = items.map((item) => `
    <span class="ticker-item ${item.type}">
      <span class="ticker-icon">${item.icon}</span>
      <span>${item.text}</span>
    </span>
    <span class="ticker-divider">✦</span>
  `).join("");

    // Duplicate twice inside each chunk so even ultra-wide screens are 100% filled at all times
    chunk1.innerHTML = html + html;
    chunk2.innerHTML = html + html;

    if (track) {
      requestAnimationFrame(() => {
        const width = chunk1.scrollWidth || chunk1.offsetWidth;
        const duration = Math.max(Math.round(width / 28), 640);
        track.style.animationDuration = `${duration}s`;
      });
    }
  };

  render(NAFHAT_TICKER_ITEMS);

  // الأحاديث الحقيقية من السيرفر (hadith-data.json المجلوب من hadeethenc.com) بدل القائمة الثابتة
  fetch(`${API_BASE}/api/live/ticker`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && Array.isArray(data.items) && data.items.length > 5) render(data.items);
    })
    .catch(() => {});
}

// -------------------------------------------------------------
// 2. Reciters & Surahs Population
// -------------------------------------------------------------
function populateReciters() {
  reciterSelect.innerHTML = "";
  recitersList.forEach((r) => {
    const opt = document.createElement("option");
    opt.value = r.id;
    opt.textContent = `${r.safe ? "✅ " : "⚠️ "}${r.name}`;
    reciterSelect.appendChild(opt);
  });
}

function populateSurahs(filterText = "") {
  const currentVal = surahSelect.value;
  surahSelect.innerHTML = "";
  const q = filterText.trim();

  const filtered = surahsList.filter((s) => {
    if (!q) return true;
    return s.name.includes(q) || String(s.id) === q;
  });

  filtered.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = `${s.id}. سورة ${s.name} (${s.verses} آية)`;
    surahSelect.appendChild(opt);
  });

  if (currentVal && [...surahSelect.options].some((o) => o.value === String(currentVal))) {
    surahSelect.value = currentVal;
  }
}

// -------------------------------------------------------------
// 3. Identity Themes Grid & Selection (42+ Broadcast Designs)
// -------------------------------------------------------------
let activeThemeCategory = "all";
let themeSearchQuery = "";

const THEME_CAT_LABELS = {
  yaqeen: "🔥 هوية يقين الرسمية (مطابقة للوجو)",
  royal: "👑 المصاحف الملكية والتراثية",
  mosques: "🕌 الحرمين والمساجد التاريخية",
  night: "🌙 الليالي النورانية والسكينة",
  nature: "🌿 الطبيعة والروضة والفجر",
  broadcast: "📺 القنوات الفضائية والاستوديو",
  gems: "💎 الجواهر والزخارف الهندسية"
};

function populateThemeSelect() {
  if (!captionStyleSelect) return;
  captionStyleSelect.innerHTML = "";

  const countBadge = document.getElementById("themesCountBadge");
  if (countBadge) countBadge.textContent = String(themesList.length);

  Object.entries(THEME_CAT_LABELS).forEach(([catKey, label]) => {
    const items = themesList.filter((t) => t.category === catKey);
    if (!items.length) return;
    const group = document.createElement("optgroup");
    group.label = `${label} (${items.length})`;
    items.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.id;
      opt.textContent = `${t.name} — [${t.badge || ""}]`;
      group.appendChild(opt);
    });
    captionStyleSelect.appendChild(group);
  });

  const uncategorized = themesList.filter((t) => !t.category || !THEME_CAT_LABELS[t.category]);
  uncategorized.forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.name;
    captionStyleSelect.appendChild(opt);
  });
}

function renderIdentityThemesGrid() {
  if (!identityThemesGrid) return;
  populateThemeSelect();
  identityThemesGrid.innerHTML = "";

  const q = themeSearchQuery.trim().toLowerCase();
  const filtered = themesList.filter((theme) => {
    const catOk = activeThemeCategory === "all" || theme.category === activeThemeCategory;
    if (!catOk) return false;
    if (!q) return true;
    return (
      (theme.name && theme.name.toLowerCase().includes(q)) ||
      (theme.badge && theme.badge.toLowerCase().includes(q)) ||
      (theme.desc && theme.desc.toLowerCase().includes(q)) ||
      theme.id.toLowerCase().includes(q)
    );
  });

  filtered.forEach((theme) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = `theme-card-btn ${theme.id === currentSelectedTheme ? "active" : ""}`;
    card.dataset.themeId = theme.id;
    card.title = theme.desc || theme.name;

    const bgGrad = theme.bg1 && theme.bg3
      ? `linear-gradient(135deg, ${theme.bg1}, ${theme.bg2 || theme.bg1}, ${theme.bg3})`
      : `linear-gradient(135deg, ${theme.bg}, #020617)`;

    card.innerHTML = `
      <div class="theme-swatch-bar" style="background: ${bgGrad}; border: 1.8px solid ${theme.primary}; border-radius: 8px; position: relative;">
        <span class="theme-swatch-dot" style="background: ${theme.secondary}; box-shadow: 0 0 6px ${theme.primary};"></span>
        ${theme.badge ? `<span style="font-size:9px;padding:1px 5px;border-radius:6px;background:rgba(0,0,0,0.55);color:${theme.secondary};border:1px solid ${theme.primary}66;">${theme.badge}</span>` : ""}
      </div>
      <div class="theme-card-title">${theme.name}</div>
    `;

    card.addEventListener("click", () => {
      selectIdentityTheme(theme.id, true);
    });

    identityThemesGrid.appendChild(card);
  });
}

function selectIdentityTheme(themeId, autoPushIfLive = false) {
  currentSelectedTheme = themeId || "yaqeen_signature";
  const theme = themesList.find((t) => t.id === currentSelectedTheme) || themesList[0] || FALLBACK_THEMES[0];
  if (captionStyleSelect) captionStyleSelect.value = currentSelectedTheme;

  if (previewBannerOverlay && theme) {
    previewBannerOverlay.className = `preview-banner-overlay style-${currentSelectedTheme}`;
    const bgGrad = theme.bg1 && theme.bg3
      ? `linear-gradient(135deg, ${theme.bg1}f2, ${theme.bg2 || theme.bg1}f7, ${theme.bg3}fc)`
      : theme.bg;
    previewBannerOverlay.style.background = bgGrad;
    previewBannerOverlay.style.borderColor = theme.primary;
    previewBannerOverlay.style.borderRadius = `${theme.radius || 22}px`;
    previewBannerOverlay.style.boxShadow = `0 12px 32px rgba(0, 0, 0, 0.78), 0 0 24px ${theme.primary}33`;

    const innerFrame = previewBannerOverlay.querySelector(".banner-inner-frame");
    if (innerFrame) {
      innerFrame.style.borderColor = `${theme.secondary}77`;
      innerFrame.style.borderStyle = theme.frame === "yaqeen_box" || theme.frame === "double_gold" ? "solid" : "dashed";
      innerFrame.style.borderRadius = `${Math.max(8, (theme.radius || 22) - 5)}px`;
    }

    if (previewBannerCrescent) {
      previewBannerCrescent.style.background = theme.bg1 || "#081022";
      previewBannerCrescent.style.borderColor = theme.primary;
      if (theme.medallion === "logo") {
        previewBannerCrescent.innerHTML = `<img src="./logo.png" alt="يقين" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
      } else if (theme.medallion === "mosque") {
        previewBannerCrescent.textContent = "🕌";
      } else if (theme.medallion === "rub_el_hizb") {
        previewBannerCrescent.textContent = "۞";
      } else if (theme.medallion === "crown") {
        previewBannerCrescent.textContent = "👑";
      } else if (theme.medallion === "diamond") {
        previewBannerCrescent.textContent = "💎";
      } else if (theme.medallion === "lamp") {
        previewBannerCrescent.textContent = "🏮";
      } else {
        previewBannerCrescent.textContent = "🌙";
      }
    }

    if (previewBannerSub) {
      previewBannerSub.style.color = theme.secondary;
    }
    if (monitorProgressBar) {
      monitorProgressBar.style.background = `linear-gradient(90deg, ${theme.primary}, ${theme.secondary})`;
    }
    previewBannerOverlay.querySelectorAll(".ornament-line").forEach((ln) => {
      ln.style.background = `linear-gradient(90deg, transparent, ${theme.primary}, transparent)`;
    });
    const motif = previewBannerOverlay.querySelector(".ornament-motif");
    if (motif) {
      motif.style.color = theme.secondary;
      motif.textContent = theme.divider === "dots" ? "•••" : theme.divider === "rub_el_hizb" ? "۞" : "◈";
    }

    const brandBadge = document.getElementById("monitorBrandBadge");
    if (brandBadge) {
      brandBadge.style.background = `${theme.bg1 || "#081020"}e8`;
      brandBadge.style.borderColor = `${theme.primary}bb`;
    }
    const brandDomain = document.getElementById("monitorBrandDomain");
    if (brandDomain) {
      brandDomain.style.color = theme.secondary;
    }

    if (captionEnable && !captionEnable.checked) {
      previewBannerOverlay.classList.add("hidden");
    }
  }

  if (identityThemesGrid) {
    identityThemesGrid.querySelectorAll(".theme-card-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themeId === currentSelectedTheme);
    });
  }

  localStorage.setItem("yaqeen_live_theme", currentSelectedTheme);
  localStorage.setItem("yaqeen_live_caption_style", currentSelectedTheme);

  if (autoPushIfLive && currentStatus === "live") {
    hotSwapLiveStream();
  }
}

// -------------------------------------------------------------
// 4. Backgrounds Gallery & Selection
// -------------------------------------------------------------
function populateBackgroundSelect() {
  if (!bgPresetSelect) return;
  bgPresetSelect.innerHTML = "";

  const categories = {
    videos: "🎬 فيديوهات متحركة (16:9 بدون حواف سوداء)",
    mosques: "🕋 المساجد والحرمين الشريفين",
    night: "🌌 الليل والنجوم والسكينة",
    nature: "🌲 طبيعة وأنهار وجبال",
    sunset: "🌅 غروب وشفق هادئ"
  };

  Object.entries(categories).forEach(([catKey, label]) => {
    const items = backgroundsList.filter((b) => b.category === catKey);
    if (items.length === 0) return;
    const group = document.createElement("optgroup");
    group.label = label;
    items.forEach((b) => {
      const opt = document.createElement("option");
      opt.value = b.url;
      opt.textContent = b.name;
      group.appendChild(opt);
    });
    bgPresetSelect.appendChild(group);
  });

  const customGroup = document.createElement("optgroup");
  customGroup.label = "🔗 رابط مخصص";
  const customOpt = document.createElement("option");
  customOpt.value = "custom";
  customOpt.textContent = "🔗 رابط فيديو MP4 أو صورة خارجية...";
  customGroup.appendChild(customOpt);
  bgPresetSelect.appendChild(customGroup);
}

function renderBackgroundGallery() {
  if (!bgGalleryGrid) return;
  bgGalleryGrid.innerHTML = "";

  if (activeBgCategory === "custom") {
    if (customBgBox) customBgBox.classList.remove("hidden");
  } else {
    if (customBgBox) customBgBox.classList.add("hidden");
  }

  const filtered = backgroundsList.filter((b) => {
    if (activeBgCategory === "all" || activeBgCategory === "custom") return true;
    return b.category === activeBgCategory;
  });

  filtered.forEach((bg) => {
    const card = document.createElement("div");
    card.className = `bg-thumb-card ${bg.url === currentSelectedBgUrl ? "active" : ""}`;
    card.dataset.url = bg.url;

    const thumbSrc = bg.thumb || bg.url;
    const isVid = bg.type === "video" || /\.(mp4|webm|mov)(\?.*)?$/i.test(bg.url);

    card.innerHTML = `
      <img src="${thumbSrc}" alt="${bg.name}" loading="lazy">
      <span class="bg-thumb-badge">${isVid ? "🎬 فيديو" : "🖼️ صورة"}</span>
      <div class="bg-thumb-label">${bg.name}</div>
    `;

    card.addEventListener("click", () => {
      selectBackgroundUrl(bg.url, true);
    });

    bgGalleryGrid.appendChild(card);
  });
}

function selectBackgroundUrl(url, syncTvItem = true) {
  if (!url) return;
  if (url.includes("/v1782883604/1122_dcoj9o.mp4") && !url.includes("c_crop")) {
    url = FALLBACK_BACKGROUNDS[0].url;
  }

  currentSelectedBgUrl = url;

  if (bgPresetSelect) {
    const exists = [...bgPresetSelect.options].some((o) => o.value === url);
    if (exists) {
      bgPresetSelect.value = url;
    } else {
      bgPresetSelect.value = "custom";
      if (customBgInput) customBgInput.value = url;
      if (customBgBox) customBgBox.classList.remove("hidden");
    }
  }

  if (bgGalleryGrid) {
    bgGalleryGrid.querySelectorAll(".bg-thumb-card").forEach((c) => {
      c.classList.toggle("active", c.dataset.url === url);
    });
  }

  localStorage.setItem("yaqeen_live_bg", url);
  updateBackgroundPreview(url);

  // Connected Behavior: Update active TV schedule item's background automatically!
  if (syncTvItem && syncActiveTvItemCheck && syncActiveTvItemCheck.checked && tvSchedule[activeTvIndex]) {
    tvSchedule[activeTvIndex].backgroundUrl = url;
    renderTvSchedule();
  }
}

function getSelectedBackgroundUrl() {
  if (bgPresetSelect && bgPresetSelect.value === "custom" && customBgInput && customBgInput.value.trim()) {
    return customBgInput.value.trim();
  }
  return currentSelectedBgUrl || (bgPresetSelect ? bgPresetSelect.value : "") || FALLBACK_BACKGROUNDS[0].url;
}

function updateBackgroundPreview(overrideUrl = null) {
  let url = overrideUrl || getSelectedBackgroundUrl();
  if (!url) return;

  if (url.includes("/v1782883604/1122_dcoj9o.mp4") && !url.includes("c_crop")) {
    url = FALLBACK_BACKGROUNDS[0].url;
  }

  const isVideo = /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url);
  if (isVideo) {
    if (previewVideo.src !== url) {
      previewVideo.src = url;
      previewVideo.load();
    }
    previewVideo.classList.remove("hidden");
    previewImage.classList.add("hidden");
    previewVideo.play().catch(() => {});
  } else {
    previewImage.src = url;
    previewImage.classList.remove("hidden");
    previewVideo.classList.add("hidden");
    previewVideo.pause();
  }
}

// -------------------------------------------------------------
// 5. Audio Resolution & Connected Reciter/Surah Sync
// -------------------------------------------------------------
function resolveReciterAudioUrl(reciterId, surahId) {
  const padded = String(surahId || 1).padStart(3, "0");
  const reciter = recitersList.find((r) => r.id === reciterId);
  if (reciter && reciter.server) {
    return `${reciter.server}/${padded}.mp3`;
  }
  return `https://server16.mp3quran.net/h_saleh/Rewayat-Hafs-A-n-Assem/${padded}.mp3`;
}

function updateAudioPreview(syncTvItem = true) {
  const rId = reciterSelect.value;
  const sId = parseInt(surahSelect.value, 10) || 1;
  const reciter = recitersList.find((r) => r.id === rId);
  const surah = surahsList.find((s) => s.id === sId);

  if (!reciter || !surah) return;

  const url = resolveReciterAudioUrl(rId, sId);
  audioPreview.src = url;

  const cleanReciterName = reciter.name.replace(/\s*\([^)]*\)/g, "").trim();
  const sTitle = `سورة ${surah.name}`;
  const rSub = `بصوت القارئ ${cleanReciterName}`;

  if (!isCaptionManuallyEdited || (autoSyncCaptionCheck && autoSyncCaptionCheck.checked)) {
    if (captionTitleInput) captionTitleInput.value = sTitle;
    if (captionSubInput) captionSubInput.value = rSub;
    if (previewBannerTitle) previewBannerTitle.textContent = sTitle;
    if (previewBannerSub) previewBannerSub.textContent = rSub;
  }

  localStorage.setItem("yaqeen_live_reciter", rId);
  localStorage.setItem("yaqeen_live_surah", String(sId));
  localStorage.setItem("yaqeen_live_mode", modeSelect.value);

  // Connected Behavior: Update active TV schedule item automatically when user changes Reciter or Surah!
  if (syncTvItem && syncActiveTvItemCheck && syncActiveTvItemCheck.checked && tvSchedule[activeTvIndex]) {
    tvSchedule[activeTvIndex].reciterId = rId;
    tvSchedule[activeTvIndex].surahId = sId;
    tvSchedule[activeTvIndex].title = sTitle;
    tvSchedule[activeTvIndex].reciterName = cleanReciterName;
    renderTvSchedule();
  }

  updateYoutubeSeoBox(surah.name, cleanReciterName, surah.verses);

  if (isTestMode && previewAudioSync) {
    previewAudioSync.src = url;
    previewAudioSync.play().catch(() => {});
  }
}

function updateYoutubeSeoBox(surahName, reciterName, versesCount = "") {
  if (!ytLiveTitle || !ytLiveDesc) return;
  ytLiveTitle.value = `بث مباشر للقرآن الكريم 🕊️ | سورة ${surahName} بصوت ${reciterName} | تلاوة خاشعة تريح القلوب ✨`;
  ytLiveDesc.value = `📖 بث مباشر مستمر (24/7) لتلاوة عطرة ومباركة من القرآن الكريم\n🎙️ القارئ: ${reciterName}\n📜 السورة: سورة ${surahName}${versesCount ? ` (${versesCount} آية)` : ""}\n🌐 منصة يقين القرآن: https://yaqeenalquran.online\n🟩 تابع البث المباشر أيضاً على Kick: https://kick.com/yaqeenalquran\n▶️ قناتنا على يوتيوب: https://www.youtube.com/@yaqeenalquran1\n\nاللهم اجعل القرآن العظيم ربيع قلوبنا ونور صدورنا وجلاء أحزاننا وذهاب همومنا.\n\n#قرآن #بث_مباشر #تلاوة_خاشعة #سورة_${surahName.replace(/\s+/g, "_")} #القرآن_الكريم #Yaqeen #Kick`;
  localStorage.setItem("yaqeen_live_yt_title", ytLiveTitle.value);
  localStorage.setItem("yaqeen_live_yt_desc", ytLiveDesc.value);
}

// -------------------------------------------------------------
// 6. Interactive TV Channel Schedule (100% Connected to Picker & Monitor)
// -------------------------------------------------------------
function getThumbForBgUrl(url) {
  if (!url) return FALLBACK_BACKGROUNDS[0].thumb;
  const found = backgroundsList.find((b) => b.url === url);
  if (found && found.thumb) return found.thumb;
  if (url.endsWith(".mp4")) return url.replace(/\.mp4$/i, ".jpg");
  return url;
}

function renderTvSchedule() {
  if (!tvProgramList) return;
  tvProgramList.innerHTML = "";
  if (tvItemCountBadge) tvItemCountBadge.textContent = `${tvSchedule.length} فقرات`;

  localStorage.setItem("yaqeen_live_tv_schedule", JSON.stringify(tvSchedule));
  updateMonitorUpNextPill();

  if (tvSchedule.length === 0) {
    tvProgramList.innerHTML = `<div style="text-align:center; color:#64748b; font-size:12px; padding:16px;">الجدول فارغ حالياً. اختر قارئاً وسورة ثم اضغط "➕ إضافة" أو اختر قالباً جاهزاً.</div>`;
    return;
  }

  const videoBgs = backgroundsList.filter((b) => b.type === "video").map((b) => b.url);
  const pool = videoBgs.length > 0 ? videoBgs : FALLBACK_BACKGROUNDS.map((b) => b.url);

  tvSchedule.forEach((item, index) => {
    let assignedBg = item.backgroundUrl || pool[index % pool.length];
    if (assignedBg.includes("/v1782883604/1122_dcoj9o.mp4") && !assignedBg.includes("c_crop")) {
      assignedBg = FALLBACK_BACKGROUNDS[0].url;
      item.backgroundUrl = assignedBg;
    }
    const thumbUrl = getThumbForBgUrl(assignedBg);
    const isPlaying = index === activeTvIndex;

    const row = document.createElement("div");
    row.className = `tv-schedule-item ${isPlaying ? "active-playing" : ""}`;
    row.innerHTML = `
      <div class="tv-item-left" onclick="playTvScheduleItemNow(${index})">
        <span class="tv-item-index">${index + 1}</span>
        <img class="tv-item-thumb" src="${thumbUrl}" alt="خلفية">
        <div class="tv-item-meta">
          <span class="tv-item-surah">${isPlaying ? "🟢 " : ""}${item.title}</span>
          <span class="tv-item-reciter">🎙️ ${item.reciterName}</span>
        </div>
      </div>
      <div class="tv-item-actions">
        <button type="button" class="tv-mini-btn play" onclick="playTvScheduleItemNow(${index})" title="معاينة وتحديد هذه الفقرة الآن">▶</button>
        <button type="button" class="tv-mini-btn" onclick="assignCurrentBgToTvItem(${index})" title="تعيين الخلفية المختارة حالياً لهذه الفقرة">🖼️</button>
        <button type="button" class="tv-mini-btn" onclick="moveTvScheduleItem(${index}, -1)" title="تحريك لأعلى">▲</button>
        <button type="button" class="tv-mini-btn" onclick="moveTvScheduleItem(${index}, 1)" title="تحريك لأسفل">▼</button>
        <button type="button" class="tv-mini-btn del" onclick="removeTvScheduleItem(${index})" title="حذف الفقرة">🗑️</button>
      </div>
    `;
    tvProgramList.appendChild(row);
  });
}

window.playTvScheduleItemNow = function(index) {
  if (index < 0 || index >= tvSchedule.length) return;
  activeTvIndex = index;
  const item = tvSchedule[index];

  if (surahSearchInput && surahSearchInput.value) {
    surahSearchInput.value = "";
    populateSurahs("");
  }

  if (reciterSelect && [...reciterSelect.options].some((o) => o.value === item.reciterId)) {
    reciterSelect.value = item.reciterId;
  }
  if (surahSelect && [...surahSelect.options].some((o) => o.value === String(item.surahId))) {
    surahSelect.value = String(item.surahId);
  }

  const videoBgs = backgroundsList.filter((b) => b.type === "video").map((b) => b.url);
  const pool = videoBgs.length > 0 ? videoBgs : FALLBACK_BACKGROUNDS.map((b) => b.url);
  const bgUrl = item.backgroundUrl || pool[index % pool.length];

  selectBackgroundUrl(bgUrl, false);
  updateAudioPreview(false);
  renderTvSchedule();

  if (previewBannerTitle) previewBannerTitle.textContent = item.title;
  if (previewBannerSub) previewBannerSub.textContent = `بصوت القارئ ${item.reciterName}`;
  if (captionTitleInput) captionTitleInput.value = item.title;
  if (captionSubInput) captionSubInput.value = `بصوت القارئ ${item.reciterName}`;

  appendLog(`▶️ تم اختيار الفقرة #${index + 1}: ${item.title} (${item.reciterName}) وتحديث الشاشة والخلفية`, "emerald");
};

window.assignCurrentBgToTvItem = function(index) {
  if (index < 0 || index >= tvSchedule.length) return;
  tvSchedule[index].backgroundUrl = getSelectedBackgroundUrl();
  renderTvSchedule();
  appendLog(`🖼️ تم ربط الخلفية الحالية بالفقرة #${index + 1} (${tvSchedule[index].title})`, "gold");
};

window.moveTvScheduleItem = function(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= tvSchedule.length) return;
  const temp = tvSchedule[index];
  tvSchedule[index] = tvSchedule[target];
  tvSchedule[target] = temp;
  if (activeTvIndex === index) activeTvIndex = target;
  renderTvSchedule();
};

window.removeTvScheduleItem = function(index) {
  if (tvSchedule.length <= 1) {
    alert("يجب أن يحتوي جدول القناة على فقرة واحدة على الأقل!");
    return;
  }
  tvSchedule.splice(index, 1);
  if (activeTvIndex >= tvSchedule.length) activeTvIndex = Math.max(0, tvSchedule.length - 1);
  renderTvSchedule();
};

function updateMonitorUpNextPill() {
  if (!monitorUpNextPill || !monitorUpNextText) return;
  const mode = modeSelect ? modeSelect.value : "tv_channel";
  if (mode === "tv_channel" && tvSchedule.length > 1) {
    const nextIdx = (activeTvIndex + 1) % tvSchedule.length;
    const nextItem = tvSchedule[nextIdx];
    monitorUpNextText.textContent = `${nextItem.title} (${nextItem.reciterName})`;
    monitorUpNextPill.classList.remove("hidden");
  } else if (mode === "sequence") {
    const sId = parseInt(surahSelect.value, 10) || 1;
    const nextSurah = surahsList.find((s) => s.id === (sId % 114) + 1);
    if (nextSurah) {
      monitorUpNextText.textContent = `سورة ${nextSurah.name}`;
      monitorUpNextPill.classList.remove("hidden");
    }
  } else {
    monitorUpNextPill.classList.add("hidden");
  }
}

function syncMonitorLayers() {
  const showCap = captionEnable ? captionEnable.checked : true;
  const showTick = tickerEnable ? tickerEnable.checked : true;
  const showBrd = brandEnable ? brandEnable.checked : true;

  if (previewBannerOverlay) previewBannerOverlay.classList.toggle("hidden", !showCap);
  if (monitorTickerBar) monitorTickerBar.classList.toggle("hidden", !showTick);
  if (monitorBrandHeader) monitorBrandHeader.classList.toggle("hidden", !showBrd);
}

// -------------------------------------------------------------
// 7. Live Simulation Preview (Browser Audio + Video + Banner + Ticker)
// -------------------------------------------------------------
function startTestSimulation() {
  if (!previewAudioSync) return;
  const url = audioPreview.src;
  if (!url) {
    appendLog("⚠️ يرجى اختيار قارئ وسورة أولاً لبدء المعاينة.", "red");
    return;
  }

  isTestMode = true;
  previewAudioSync.src = url;
  previewAudioSync.volume = parseFloat(previewVolume?.value || 0.85);
  previewAudioSync.play().then(() => {
    if (toggleTestBtn) toggleTestBtn.classList.add("active");
    if (testBtnIcon) testBtnIcon.textContent = "⏹️";
    if (testBtnText) testBtnText.textContent = "إيقاف المعاينة الحية";
    if (previewBadge) {
      previewBadge.textContent = "🟢 المعاينة الحية نشطة (صوت + صورة)";
      previewBadge.classList.add("active");
    }
    if (audioVisualizer) audioVisualizer.classList.add("active");
    appendLog("🎧 تم تشغيل المعاينة الحية بالصوت والصورة والهوية الكاملة داخل الاستوديو.", "emerald");
  }).catch((err) => {
    isTestMode = false;
    appendLog(`⚠️ تعذر تشغيل الصوت: ${err.message}`, "red");
  });
}

function stopTestSimulation() {
  isTestMode = false;
  if (previewAudioSync) {
    previewAudioSync.pause();
    previewAudioSync.currentTime = 0;
  }
  if (toggleTestBtn) toggleTestBtn.classList.remove("active");
  if (testBtnIcon) testBtnIcon.textContent = "🧪";
  if (testBtnText) testBtnText.textContent = "بدء اختبار البث بالصوت والصورة (معاينة حية)";
  if (previewBadge) {
    previewBadge.textContent = "⚪ المعاينة الصوتية متوقفة";
    previewBadge.classList.remove("active");
  }
  if (audioVisualizer) audioVisualizer.classList.remove("active");
}

function formatSeconds(sec) {
  if (!sec || isNaN(sec)) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// -------------------------------------------------------------
// 8. Event Listeners Setup
// -------------------------------------------------------------
function setupEventListeners() {
  reciterSelect.addEventListener("change", () => {
    isCaptionManuallyEdited = false;
    updateAudioPreview(true);
    saveKeysToStorage();
  });

  surahSelect.addEventListener("change", () => {
    isCaptionManuallyEdited = false;
    updateAudioPreview(true);
    updateMonitorUpNextPill();
    saveKeysToStorage();
  });

  if (surahSearchInput) {
    surahSearchInput.addEventListener("input", (e) => {
      populateSurahs(e.target.value);
    });
  }

  if (modeSelect) {
    modeSelect.addEventListener("change", () => {
      localStorage.setItem("yaqeen_live_mode", modeSelect.value);
      updateMonitorUpNextPill();
      saveKeysToStorage();
    });
  }

  if (bgCategoryTabs) {
    bgCategoryTabs.querySelectorAll(".bg-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        bgCategoryTabs.querySelectorAll(".bg-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        activeBgCategory = tab.dataset.cat || "all";
        renderBackgroundGallery();
      });
    });
  }

  if (bgPresetSelect) {
    bgPresetSelect.addEventListener("change", () => {
      if (bgPresetSelect.value === "custom") {
        if (customBgBox) customBgBox.classList.remove("hidden");
      } else {
        if (customBgBox) customBgBox.classList.add("hidden");
        selectBackgroundUrl(bgPresetSelect.value, true);
      }
    });
  }

  if (applyCustomBgBtn && customBgInput) {
    applyCustomBgBtn.addEventListener("click", () => {
      const val = customBgInput.value.trim();
      if (val) selectBackgroundUrl(val, true);
    });
  }

  if (captionStyleSelect) {
    captionStyleSelect.addEventListener("change", () => {
      selectIdentityTheme(captionStyleSelect.value, true);
    });
  }

  const themeCategoryTabs = document.getElementById("themeCategoryTabs");
  if (themeCategoryTabs) {
    themeCategoryTabs.querySelectorAll(".bg-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        themeCategoryTabs.querySelectorAll(".bg-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        activeThemeCategory = tab.dataset.tcat || "all";
        renderIdentityThemesGrid();
      });
    });
  }

  const themeSearchInput = document.getElementById("themeSearchInput");
  if (themeSearchInput) {
    themeSearchInput.addEventListener("input", (e) => {
      themeSearchQuery = e.target.value || "";
      renderIdentityThemesGrid();
    });
  }

  if (captionTitleInput) {
    captionTitleInput.addEventListener("input", () => {
      isCaptionManuallyEdited = true;
      if (autoSyncCaptionCheck) autoSyncCaptionCheck.checked = false;
      const val = captionTitleInput.value.trim() || "القرآن الكريم";
      if (previewBannerTitle) previewBannerTitle.textContent = val;
      localStorage.setItem("yaqeen_live_caption_title", val);
    });
  }

  if (captionSubInput) {
    captionSubInput.addEventListener("input", () => {
      isCaptionManuallyEdited = true;
      if (autoSyncCaptionCheck) autoSyncCaptionCheck.checked = false;
      const val = captionSubInput.value.trim() || "تلاوة خاشعة";
      if (previewBannerSub) previewBannerSub.textContent = val;
      localStorage.setItem("yaqeen_live_caption_sub", val);
    });
  }

  if (autoSyncCaptionCheck) {
    autoSyncCaptionCheck.addEventListener("change", () => {
      if (autoSyncCaptionCheck.checked) {
        isCaptionManuallyEdited = false;
        updateAudioPreview(false);
      }
    });
  }

  [captionEnable, tickerEnable, brandEnable].forEach((el) => {
    if (!el) return;
    el.addEventListener("change", () => {
      syncMonitorLayers();
      if (currentStatus === "live") hotSwapLiveStream();
    });
  });

  if (quickApplyIdentityBtn) {
    quickApplyIdentityBtn.addEventListener("click", () => {
      syncMonitorLayers();
      if (currentStatus === "live") {
        hotSwapLiveStream();
      } else {
        appendLog("✨ تم حفظ وتطبيق التعديلات على شاشة المعاينة وشاشة العرض النقية.", "emerald");
      }
    });
  }

  if (copyDisplayLinkBtn) {
    copyDisplayLinkBtn.addEventListener("click", () => {
      const displayUrl = new URL("./display.html", window.location.href).href;
      navigator.clipboard.writeText(displayUrl);
      const orig = copyDisplayLinkBtn.innerHTML;
      copyDisplayLinkBtn.innerHTML = "✅ تم نسخ رابط شاشة العرض!";
      setTimeout(() => { copyDisplayLinkBtn.innerHTML = orig; }, 1800);
    });
  }

  document.querySelectorAll(".radio-card").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll(".radio-card").forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      const radio = card.querySelector("input");
      if (radio) radio.checked = true;

      const isPortrait = card.dataset.layout === "9:16";
      if (monitorScreen) {
        monitorScreen.classList.toggle("aspect-9-16", isPortrait);
        monitorScreen.classList.toggle("aspect-16-9", !isPortrait);
      }
      updateResolutionHud();
      saveKeysToStorage();
    });
  });

  if (qualitySelect) {
    qualitySelect.addEventListener("change", () => {
      localStorage.setItem("yaqeen_live_quality", qualitySelect.value);
      updateResolutionHud();
    });
  }

  const toggleSim = () => {
    if (isTestMode) stopTestSimulation();
    else startTestSimulation();
  };
  if (toggleTestBtn) toggleTestBtn.addEventListener("click", toggleSim);
  if (quickTestBtn) quickTestBtn.addEventListener("click", toggleSim);

  if (previewAudioSync) {
    previewAudioSync.addEventListener("timeupdate", () => {
      const cur = previewAudioSync.currentTime || 0;
      const dur = previewAudioSync.duration || 0;
      if (previewAudioTime) {
        previewAudioTime.textContent = `${formatSeconds(cur)} / ${formatSeconds(dur)}`;
      }
      if (monitorProgressBar && dur > 0) {
        const pct = Math.min(100, Math.max(4, (cur / dur) * 100));
        monitorProgressBar.style.width = `${pct}%`;
      }
    });

    previewAudioSync.addEventListener("ended", () => {
      if (modeSelect.value === "tv_channel" && tvSchedule.length > 0) {
        const nextIdx = (activeTvIndex + 1) % tvSchedule.length;
        window.playTvScheduleItemNow(nextIdx);
      } else if (modeSelect.value === "sequence") {
        // الانتقال التلقائي للسورة التالية المتاحة للقارئ المختار + تغيير الخلفية
        const opts = [...surahSelect.options].map((o) => parseInt(o.value, 10)).filter((v) => !isNaN(v));
        const curSid = parseInt(surahSelect.value, 10) || 1;
        const pos = opts.indexOf(curSid);
        const nextSid = opts.length > 0 ? opts[(pos + 1) % opts.length] : ((curSid % 114) + 1);
        surahSelect.value = String(nextSid);
        isCaptionManuallyEdited = false;

        // تدوير الخلفية تلقائياً مع كل سورة
        const bgRotateVal = document.getElementById("bgRotateSelect")?.value || "surah";
        if (bgRotateVal !== "off" && backgroundsList.length > 1) {
          const curBgIdx = backgroundsList.findIndex((b) => b.url === currentSelectedBgUrl);
          const nextBg = backgroundsList[(curBgIdx + 1) % backgroundsList.length];
          if (nextBg) selectBackgroundUrl(nextBg.url, false);
        }

        updateAudioPreview(false);
        updateMonitorUpNextPill();
      } else if (modeSelect.value === "loop") {
        previewAudioSync.currentTime = 0;
        previewAudioSync.play().catch(() => {});
      } else {
        stopTestSimulation();
      }
    });
  }

  if (previewMuteBtn && previewAudioSync) {
    previewMuteBtn.addEventListener("click", () => {
      previewAudioSync.muted = !previewAudioSync.muted;
      previewMuteBtn.textContent = previewAudioSync.muted ? "🔇" : "🔊";
    });
  }

  if (previewVolume && previewAudioSync) {
    previewVolume.addEventListener("input", (e) => {
      previewAudioSync.volume = parseFloat(e.target.value);
    });
  }

  // TV Schedule Add Actions
  const addCurrentSelectionToTv = () => {
    const rId = reciterSelect.value;
    const sId = parseInt(surahSelect.value, 10) || 1;
    const reciter = recitersList.find((r) => r.id === rId);
    const surah = surahsList.find((s) => s.id === sId);
    if (!reciter || !surah) return;

    const cleanName = reciter.name.replace(/\s*\([^)]*\)/g, "").trim();
    const bgUrl = getSelectedBackgroundUrl();

    tvSchedule.push({
      reciterId: rId,
      surahId: sId,
      title: `سورة ${surah.name}`,
      reciterName: cleanName,
      backgroundUrl: bgUrl
    });
    activeTvIndex = tvSchedule.length - 1;
    renderTvSchedule();
    appendLog(`➕ تمت إضافة (سورة ${surah.name} - ${cleanName}) مع الخلفية المختارة إلى جدول القناة.`, "emerald");
  };

  if (addTvItemBtn) addTvItemBtn.addEventListener("click", addCurrentSelectionToTv);
  if (addTvItemDirectBtn) addTvItemDirectBtn.addEventListener("click", addCurrentSelectionToTv);

  const getVideoBgPool = () => {
    const v = backgroundsList.filter((b) => b.type === "video").map((b) => b.url);
    return v.length > 0 ? v : FALLBACK_BACKGROUNDS.map((b) => b.url);
  };

  if (addFullMushafBtn) {
    addFullMushafBtn.addEventListener("click", () => {
      const rId = reciterSelect.value;
      const reciter = recitersList.find((r) => r.id === rId);
      if (!reciter) return;
      const cleanName = reciter.name.replace(/\s*\([^)]*\)/g, "").trim();
      const pool = getVideoBgPool();

      tvSchedule = surahsList.map((s, idx) => ({
        reciterId: rId,
        surahId: s.id,
        title: `سورة ${s.name}`,
        reciterName: cleanName,
        backgroundUrl: pool[idx % pool.length]
      }));
      activeTvIndex = 0;
      window.playTvScheduleItemNow(0);
      appendLog(`📖 تم إدراج المصحف كاملاً (114 سورة) للقارئ ${cleanName} مع توزيع الخلفيات تلقائياً.`, "emerald");
    });
  }

  if (addTopRecitersBtn) {
    addTopRecitersBtn.addEventListener("click", () => {
      const pool = getVideoBgPool();
      tvSchedule = [
        { reciterId: "hassan_saleh", surahId: 55, title: "سورة الرحمن", reciterName: "الشيخ حسن صالح", backgroundUrl: pool[0 % pool.length] },
        { reciterId: "minshawi", surahId: 36, title: "سورة يس", reciterName: "الشيخ محمد صديق المنشاوي", backgroundUrl: pool[1 % pool.length] },
        { reciterId: "yasser_dossari", surahId: 67, title: "سورة الملك", reciterName: "الشيخ ياسر الدوسري", backgroundUrl: pool[2 % pool.length] },
        { reciterId: "abdulbasit", surahId: 56, title: "سورة الواقعة", reciterName: "الشيخ عبد الباسط عبد الصمد", backgroundUrl: pool[3 % pool.length] },
        { reciterId: "maher_muaiqly", surahId: 19, title: "سورة مريم", reciterName: "الشيخ ماهر المعيقلي", backgroundUrl: pool[4 % pool.length] },
        { reciterId: "mishary_afasy", surahId: 18, title: "سورة الكهف", reciterName: "الشيخ مشاري راشد العفاسي", backgroundUrl: pool[5 % pool.length] },
        { reciterId: "husary", surahId: 12, title: "سورة يوسف", reciterName: "الشيخ محمود خليل الحصري", backgroundUrl: pool[6 % pool.length] },
        { reciterId: "sudais", surahId: 2, title: "سورة البقرة", reciterName: "الشيخ عبد الرحمن السديس", backgroundUrl: pool[7 % pool.length] },
        { reciterId: "islam_sobhi", surahId: 31, title: "سورة لقمان", reciterName: "القارئ إسلام صبحي", backgroundUrl: pool[8 % pool.length] },
        { reciterId: "hazza_balushi", surahId: 50, title: "سورة ق", reciterName: "القارئ هزاع البلوشي", backgroundUrl: pool[9 % pool.length] }
      ];
      activeTvIndex = 0;
      window.playTvScheduleItemNow(0);
      appendLog("⭐ تم تحميل جدول نخبة كبار القراء (10 فقرات) وتحديث الشاشة.", "emerald");
    });
  }

  if (addPeaceSurahsBtn) {
    addPeaceSurahsBtn.addEventListener("click", () => {
      const pool = getVideoBgPool();
      tvSchedule = [
        { reciterId: "islam_sobhi", surahId: 55, title: "سورة الرحمن", reciterName: "القارئ إسلام صبحي", backgroundUrl: pool[0 % pool.length] },
        { reciterId: "hazza_balushi", surahId: 67, title: "سورة الملك", reciterName: "القارئ هزاع البلوشي", backgroundUrl: pool[1 % pool.length] },
        { reciterId: "hassan_saleh", surahId: 36, title: "سورة يس", reciterName: "الشيخ حسن صالح", backgroundUrl: pool[2 % pool.length] },
        { reciterId: "maher_muaiqly", surahId: 56, title: "سورة الواقعة", reciterName: "الشيخ ماهر المعيقلي", backgroundUrl: pool[3 % pool.length] },
        { reciterId: "nasser_qatami", surahId: 19, title: "سورة مريم", reciterName: "الشيخ ناصر القطامي", backgroundUrl: pool[4 % pool.length] },
        { reciterId: "yasser_dossari", surahId: 12, title: "سورة يوسف", reciterName: "الشيخ ياسر الدوسري", backgroundUrl: pool[5 % pool.length] }
      ];
      activeTvIndex = 0;
      window.playTvScheduleItemNow(0);
      appendLog("🕊️ تم تحميل جدول سور السكينة والشفاء وتحديث الشاشة.", "emerald");
    });
  }

  if (clearTvScheduleBtn) {
    clearTvScheduleBtn.addEventListener("click", () => {
      if (!confirm("هل تريد مسح جميع فقرات الجدول؟")) return;
      tvSchedule = [];
      activeTvIndex = 0;
      renderTvSchedule();
    });
  }

  const applyTimePreset = (label, items, themeId) => {
    tvSchedule = items;
    activeTvIndex = 0;
    modeSelect.value = "tv_channel";
    selectIdentityTheme(themeId, false);
    window.playTvScheduleItemNow(0);
    appendLog(`🕒 تم تفعيل قالب (${label}) وتحديث السور والخلفية والهوية البصرية.`, "gold");
  };

  if (presetMorningBtn) {
    presetMorningBtn.addEventListener("click", () => {
      const pool = getVideoBgPool();
      applyTimePreset("الفجر والصباح", [
        { reciterId: "minshawi", surahId: 36, title: "سورة يس", reciterName: "الشيخ محمد صديق المنشاوي", backgroundUrl: pool[5 % pool.length] },
        { reciterId: "abdulbasit", surahId: 55, title: "سورة الرحمن", reciterName: "الشيخ عبد الباسط عبد الصمد", backgroundUrl: pool[4 % pool.length] },
        { reciterId: "maher_muaiqly", surahId: 56, title: "سورة الواقعة", reciterName: "الشيخ ماهر المعيقلي", backgroundUrl: pool[0 % pool.length] }
      ], "haramain_pearl");
    });
  }

  if (presetSunsetBtn) {
    presetSunsetBtn.addEventListener("click", () => {
      const pool = getVideoBgPool();
      applyTimePreset("الغروب والسكينة", [
        { reciterId: "hassan_saleh", surahId: 18, title: "سورة الكهف", reciterName: "الشيخ حسن صالح", backgroundUrl: pool[6 % pool.length] },
        { reciterId: "islam_sobhi", surahId: 19, title: "سورة مريم", reciterName: "القارئ إسلام صبحي", backgroundUrl: pool[3 % pool.length] }
      ], "andalusian_arch");
    });
  }

  if (presetNightBtn) {
    presetNightBtn.addEventListener("click", () => {
      const pool = getVideoBgPool();
      applyTimePreset("قيام الليل والهدوء", [
        { reciterId: "yasser_dossari", surahId: 67, title: "سورة الملك", reciterName: "الشيخ ياسر الدوسري", backgroundUrl: pool[0 % pool.length] },
        { reciterId: "nasser_qatami", surahId: 2, title: "سورة البقرة", reciterName: "الشيخ ناصر القطامي", backgroundUrl: pool[2 % pool.length] }
      ], "laylat_alqadr");
    });
  }

  // Master Stream Controls
  startBtn.addEventListener("click", startLiveStream);
  stopBtn.addEventListener("click", stopLiveStream);
  if (updateLiveBtn) updateLiveBtn.addEventListener("click", hotSwapLiveStream);

  saveKeysBtn.addEventListener("click", () => {
    saveKeysToStorage();
    appendLog("💾 تم حفظ جميع مفاتيح وروابط البث محلياً بنجاح.", "emerald");
  });

  // Auto-save keys on every input/change
  [ytEnable, ytUrl, ytKey, kickEnable, kickUrl, kickKey, ttEnable, ttUrl, ttKey].forEach((el) => {
    if (!el) return;
    el.addEventListener("input", saveKeysToStorage);
    el.addEventListener("change", saveKeysToStorage);
  });

  clearLogsBtn.addEventListener("click", () => {
    terminalBody.innerHTML = "";
    if (diagnosticBanner) diagnosticBanner.classList.add("hidden");
  });

  if (copyLogsBtn) {
    copyLogsBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(terminalBody.innerText || "");
      const orig = copyLogsBtn.textContent;
      copyLogsBtn.textContent = "✅ تم النسخ!";
      setTimeout(() => { copyLogsBtn.textContent = orig; }, 1500);
    });
  }

  if (copyTitleBtn) {
    copyTitleBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(ytLiveTitle.value || "");
      const orig = copyTitleBtn.textContent;
      copyTitleBtn.textContent = "✅ تم النسخ!";
      setTimeout(() => { copyTitleBtn.textContent = orig; }, 1500);
    });
  }

  if (copyDescBtn) {
    copyDescBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(ytLiveDesc.value || "");
      const orig = copyDescBtn.textContent;
      copyDescBtn.textContent = "✅ تم النسخ!";
      setTimeout(() => { copyDescBtn.textContent = orig; }, 1500);
    });
  }
}

function updateResolutionHud() {
  const layout = document.querySelector('input[name="layout"]:checked')?.value || "16:9";
  const quality = qualitySelect ? qualitySelect.value : "720";
  const res =
    layout === "9:16"
      ? quality === "1080" ? "1080x1920" : "720x1280"
      : quality === "1080" ? "1920x1080" : "1280x720";
  if (hudResolution) hudResolution.textContent = `${res} • 25 FPS`;
}

// -------------------------------------------------------------
// 9. Cloud Broadcast API Calls (Start, Stop, Hot-Swap)
// -------------------------------------------------------------
function buildBroadcastPayload() {
  const layout = document.querySelector('input[name="layout"]:checked')?.value || "16:9";
  const quality = qualitySelect ? qualitySelect.value : "720";
  const mode = modeSelect ? modeSelect.value : "tv_channel";
  const bgUrl = getSelectedBackgroundUrl();

  let cleanKickUrl = kickUrl.value.trim().replace(/\/+$/, "");
  if (cleanKickUrl && (cleanKickUrl.includes("live-video.net") || cleanKickUrl.includes("kick.com")) && !cleanKickUrl.endsWith("/app")) {
    cleanKickUrl += "/app";
    kickUrl.value = cleanKickUrl;
  }

  // If in TV channel mode and activeTvIndex > 0, rotate tvSchedule so the currently selected item plays first!
  let orderedTvSchedule = null;
  if (mode === "tv_channel" && tvSchedule.length > 0) {
    orderedTvSchedule = [
      ...tvSchedule.slice(activeTvIndex),
      ...tvSchedule.slice(0, activeTvIndex)
    ];
  }

  const payload = {
    reciterId: reciterSelect.value,
    surahId: parseInt(surahSelect.value, 10) || 1,
    mode,
    quality,
    layout,
    backgroundUrl: bgUrl,
    bgRotate: document.getElementById("bgRotateSelect")?.value || "surah",
    tvSchedule: orderedTvSchedule,
    showCaption: captionEnable ? captionEnable.checked : true,
    showTicker: tickerEnable ? tickerEnable.checked : true,
    showBrand: brandEnable ? brandEnable.checked : true,
    customCaption: isCaptionManuallyEdited && !(autoSyncCaptionCheck && autoSyncCaptionCheck.checked),
    captionStyle: currentSelectedTheme || "royal_mushaf",
    captionTitle: captionTitleInput ? captionTitleInput.value.trim() : "",
    captionSub: captionSubInput ? captionSubInput.value.trim() : ""
  };

  let activeCount = 0;
  if (ytEnable.checked && ytKey.value.trim()) {
    payload.youtubeUrl = ytUrl.value.trim() || DEFAULT_YT_URL;
    payload.youtubeKey = ytKey.value.trim();
    activeCount++;
  }
  if (kickEnable.checked && kickKey.value.trim()) {
    payload.kickUrl = cleanKickUrl || DEFAULT_KICK_URL;
    payload.kickKey = kickKey.value.trim();
    activeCount++;
  }
  if (ttEnable.checked && ttKey.value.trim()) {
    payload.tiktokUrl = ttUrl.value.trim();
    payload.tiktokKey = ttKey.value.trim();
    activeCount++;
  }

  return { payload, activeCount };
}

async function startLiveStream() {
  saveKeysToStorage();
  const { payload, activeCount } = buildBroadcastPayload();

  if (activeCount === 0) {
    appendLog("⚠️ يرجى تفعيل منصة واحدة على الأقل وإدخال مفتاح البث (Stream Key)!", "red");
    return;
  }

  startBtn.disabled = true;
  appendLog("📡 جاري إرسال أمر بدء البث بالهوية التلفزيونية الكاملة إلى السيرفر السحابي...", "gold");

  try {
    const res = await fetch(`${API_BASE}/api/live/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "فشل إطلاق البث");
    }
    appendLog(`✅ ${data.message}`, "emerald");
    if (metricPlatforms) metricPlatforms.textContent = `${activeCount} منصات`;
  } catch (err) {
    appendLog(`❌ خطأ: ${err.message}`, "red");
  } finally {
    startBtn.disabled = false;
  }
}

async function hotSwapLiveStream() {
  saveKeysToStorage();
  const { payload, activeCount } = buildBroadcastPayload();
  if (activeCount === 0) {
    appendLog("⚠️ لا يوجد مفتاح بث مفعل لتحديث البث!", "red");
    return;
  }

  if (updateLiveBtn) updateLiveBtn.disabled = true;
  appendLog("⚡ جاري تطبيق التعديلات الجديدة على البث المباشر فوراً...", "gold");

  try {
    const res = await fetch(`${API_BASE}/api/live/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "تعذر تحديث البث");
    }
    appendLog(`✅ ${data.message}`, "emerald");
  } catch (err) {
    appendLog(`❌ خطأ التحديث: ${err.message}`, "red");
  } finally {
    if (updateLiveBtn) updateLiveBtn.disabled = false;
  }
}

async function stopLiveStream() {
  stopBtn.disabled = true;
  try {
    const res = await fetch(`${API_BASE}/api/live/stop`, { method: "POST" });
    const data = await res.json();
    appendLog(`🛑 ${data.message}`, "gold");
  } catch (err) {
    appendLog(`❌ خطأ أثناء الإيقاف: ${err.message}`, "red");
  } finally {
    stopBtn.disabled = false;
  }
}

// -------------------------------------------------------------
// 10. Real-Time SSE & Diagnostics
// -------------------------------------------------------------
function connectSSE() {
  const es = new EventSource(`${API_BASE}/api/live/events`);

  es.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === "init" || msg.type === "status") {
        const d = msg.data;
        updateStatusUI(d.status);
        if (d.stats) updateMetricsUI(d.stats);
        if (d.logs && msg.type === "init") {
          terminalBody.innerHTML = "";
          d.logs.forEach((l) => appendLog(l));
        }
        if (d.config) {
          const t = d.config.targets || {};
          const count = [t.youtube, t.kick, t.tiktok].filter(Boolean).length;
          if (metricPlatforms) metricPlatforms.textContent = `${count} منصات`;
          if (d.config.surah && previewBannerTitle) previewBannerTitle.textContent = d.config.surah;
          if (d.config.reciter && previewBannerSub) previewBannerSub.textContent = `بصوت القارئ ${d.config.reciter}`;
          if ((d.status === "live" || d.status === "starting") && !isTestMode) {
            if (d.config.upNext && monitorUpNextText && monitorUpNextPill) {
              monitorUpNextText.textContent = d.config.upNext;
              monitorUpNextPill.classList.remove("hidden");
            }
            if (typeof d.config.progressPercent === "number" && d.config.progressPercent > 0 && monitorProgressBar) {
              monitorProgressBar.style.width = `${Math.min(100, Math.max(4, d.config.progressPercent))}%`;
            }
            if (typeof d.config.elapsedSec === "number" && previewAudioTime) {
              const dur = d.config.durationSec || 0;
              previewAudioTime.textContent = `${formatSeconds(d.config.elapsedSec)} / ${formatSeconds(dur)}`;
            }
            if (d.config.backgroundUrl && d.config.backgroundUrl !== currentSelectedBgUrl) {
              selectBackgroundUrl(d.config.backgroundUrl, false);
            }
          }
        }
      } else if (msg.type === "stats") {
        updateMetricsUI(msg.data);
      } else if (msg.type === "log") {
        appendLog(msg.message || msg.data);
      } else if (msg.type === "error") {
        appendLog(`❌ ${msg.message}`, "red");
      }
    } catch (_) {}
  };
}

function updateStatusUI(status) {
  currentStatus = status;
  liveBadge.className = `live-pill ${status}`;

  const labels = {
    idle: "متوقف (جاهز للبث)",
    starting: "جاري الاتصال بالسيرفر...",
    live: "🔴 بث مباشر نشط 24/7",
    reconnecting: "🔄 جاري استعادة الاتصال...",
    error: "توقف بسبب خطأ"
  };
  liveStatusText.textContent = labels[status] || status;

  if (status === "live" || status === "starting" || status === "reconnecting") {
    startBtn.classList.add("hidden");
    stopBtn.classList.remove("hidden");
    if (updateLiveBtn) updateLiveBtn.classList.remove("hidden");
    if (audioVisualizer) audioVisualizer.classList.add("active");
  } else {
    startBtn.classList.remove("hidden");
    stopBtn.classList.add("hidden");
    if (updateLiveBtn) updateLiveBtn.classList.add("hidden");
    if (!isTestMode && audioVisualizer) audioVisualizer.classList.remove("active");
  }
}

function updateMetricsUI(stats) {
  if (stats.time) metricUptime.textContent = stats.time;
  if (stats.bitrate) metricBitrate.textContent = stats.bitrate;
  if (stats.fps !== undefined) metricFps.textContent = `${stats.fps} FPS`;
}

function appendLog(text, color = "") {
  if (!terminalBody || !text) return;
  const div = document.createElement("div");
  div.className = "log-line";

  if (color === "emerald" || text.includes("✅") || text.includes("🚀")) div.classList.add("text-emerald");
  else if (color === "gold" || text.includes("⚠️") || text.includes("🔄") || text.includes("⚡")) div.classList.add("text-gold");
  else if (color === "red" || text.includes("❌")) div.classList.add("text-red");
  else if (text.includes("[FFmpeg]")) div.classList.add("text-blue");

  div.textContent = text;
  terminalBody.appendChild(div);
  terminalBody.scrollTop = terminalBody.scrollHeight;
  analyzeLogForDiagnostics(text);
}

function analyzeLogForDiagnostics(text) {
  if (!diagnosticBanner || !diagnosticTitle || !diagnosticDesc) return;
  if (text.includes("تم إطلاق البث") || text.includes("تم تحديث")) {
    diagnosticBanner.classList.add("hidden");
    return;
  }
  if (text.includes("Input/output error") || text.includes("Connection refused") || text.includes("RTMP_Connect")) {
    diagnosticBanner.classList.remove("hidden");
    diagnosticTitle.textContent = "🔑 تنبيه اتصال RTMP:";
    diagnosticDesc.textContent = "تأكد من صحة مفتاح البث (Stream Key) وتفعيل البث المباشر في لوحة تحكم المنصة.";
  }
}

// -------------------------------------------------------------
// 11. Complete Key & Settings Persistence (Reads both Legacy & New Storage + Defaults)
// -------------------------------------------------------------
function saveKeysToStorage() {
  // Save to legacy individual keys
  localStorage.setItem("yaqeen_live_yt_url", ytUrl.value.trim());
  localStorage.setItem("yaqeen_live_yt_key", ytKey.value.trim());
  localStorage.setItem("yaqeen_live_yt_enable", String(ytEnable.checked));

  localStorage.setItem("yaqeen_live_kick_url", kickUrl.value.trim());
  localStorage.setItem("yaqeen_live_kick_key", kickKey.value.trim());
  localStorage.setItem("yaqeen_live_kick_enable", String(kickEnable.checked));

  localStorage.setItem("yaqeen_live_tt_url", ttUrl.value.trim());
  localStorage.setItem("yaqeen_live_tt_key", ttKey.value.trim());
  localStorage.setItem("yaqeen_live_tt_enable", String(ttEnable.checked));

  // Also save combined JSON
  const data = {
    ytEnable: ytEnable.checked,
    ytUrl: ytUrl.value.trim(),
    ytKey: ytKey.value.trim(),
    kickEnable: kickEnable.checked,
    kickUrl: kickUrl.value.trim(),
    kickKey: kickKey.value.trim(),
    ttEnable: ttEnable.checked,
    ttUrl: ttUrl.value.trim(),
    ttKey: ttKey.value.trim()
  };
  localStorage.setItem("yaqeen_live_keys", JSON.stringify(data));
}

function loadSavedKeys() {
  try {
    let jsonKeys = {};
    const raw = localStorage.getItem("yaqeen_live_keys");
    if (raw) {
      try { jsonKeys = JSON.parse(raw) || {}; } catch (_) {}
    }

    // Restore YouTube URL & Key (with fallback to restored user key)
    ytUrl.value = localStorage.getItem("yaqeen_live_yt_url") || jsonKeys.ytUrl || DEFAULT_YT_URL;
    ytKey.value = localStorage.getItem("yaqeen_live_yt_key") || jsonKeys.ytKey || DEFAULT_YT_KEY;
    const savedYtEn = localStorage.getItem("yaqeen_live_yt_enable");
    ytEnable.checked = savedYtEn !== null ? savedYtEn === "true" : (jsonKeys.ytEnable !== undefined ? jsonKeys.ytEnable : true);

    // Restore Kick URL & Key (with fallback to restored user Kick URL & Key)
    kickUrl.value = localStorage.getItem("yaqeen_live_kick_url") || jsonKeys.kickUrl || DEFAULT_KICK_URL;
    kickKey.value = localStorage.getItem("yaqeen_live_kick_key") || jsonKeys.kickKey || DEFAULT_KICK_KEY;
    const savedKickEn = localStorage.getItem("yaqeen_live_kick_enable");
    kickEnable.checked = savedKickEn !== null ? savedKickEn === "true" : (jsonKeys.kickEnable !== undefined ? jsonKeys.kickEnable : true);

    // Restore TikTok URL & Key
    ttUrl.value = localStorage.getItem("yaqeen_live_tt_url") || jsonKeys.ttUrl || "";
    ttKey.value = localStorage.getItem("yaqeen_live_tt_key") || jsonKeys.ttKey || "";
    const savedTtEn = localStorage.getItem("yaqeen_live_tt_enable");
    ttEnable.checked = savedTtEn !== null ? savedTtEn === "true" : Boolean(jsonKeys.ttEnable);

    // Restore TV Schedule
    const savedTv = localStorage.getItem("yaqeen_live_tv_schedule");
    if (savedTv) {
      const parsed = JSON.parse(savedTv);
      if (Array.isArray(parsed) && parsed.length > 0) tvSchedule = parsed;
    }
  } catch (_) {}
}

window.toggleKeyVisibility = function(inputId) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.type = el.type === "password" ? "text" : "password";
};

window.copyInputValue = function(inputId, btnEl) {
  const el = document.getElementById(inputId);
  if (!el) return;
  navigator.clipboard.writeText(el.value || "");
  if (btnEl) {
    const orig = btnEl.textContent;
    btnEl.textContent = "✅";
    setTimeout(() => { btnEl.textContent = orig; }, 1200);
  }
};

init();
