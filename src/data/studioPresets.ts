export interface StudioSolidColor {
  id: string;
  label: string;
  color: string;
}

export interface StudioGradient {
  id: string;
  label: string;
  style: string;
}

export interface StudioFilter {
  id: string;
  label: string;
  cssFilter: string;
  swatchTint: string;
}

export interface StudioOverlay {
  id: string;
  label: string;
  accent: string;
}

export interface StudioAnimation {
  id: string;
  label: string;
  tag: string;
}

export interface StudioFont {
  id: string;
  label: string;
  category: "مصحفي" | "نسخ" | "كوفي" | "عصري";
}

export interface StudioTemplate {
  id: "default" | "minshawi_player" | "dossary_player" | "basit_player" | "youssef_player" | "brainrot_detox";
  label: string;
  shortLabel: string;
  desc: string;
  tag: string;
  img: string;
  isPlayer: boolean;
}

export const STUDIO_SOLID_COLORS: StudioSolidColor[] = [
  { id: "color:#000000", label: "أسود", color: "#000000" },
  { id: "color:#0c0d10", label: "فحمي", color: "#0c0d10" },
  { id: "color:#ffffff", label: "أبيض", color: "#ffffff" },
  { id: "color:#000080", label: "كحلي", color: "#000080" },
  { id: "color:#800020", label: "خمري", color: "#800020" },
  { id: "color:#228B22", label: "غابة", color: "#228B22" },
  { id: "color:#800080", label: "بنفسجي", color: "#800080" },
];

export const STUDIO_GRADIENTS: StudioGradient[] = [
  { id: "gradient:linear-gradient(to bottom, #111111, #000000)", label: "داكن", style: "linear-gradient(to bottom, #111111, #000000)" },
  { id: "gradient:linear-gradient(to bottom, #020024, #090979, #00d4ff)", label: "تلاشي ليلي", style: "linear-gradient(to bottom, #020024, #090979, #00d4ff)" },
  { id: "gradient:linear-gradient(to bottom, #ff7e5f, #feb47b)", label: "غروب", style: "linear-gradient(to bottom, #ff7e5f, #feb47b)" },
  { id: "gradient:linear-gradient(to bottom, #2b5876, #4e4376)", label: "محيط", style: "linear-gradient(to bottom, #2b5876, #4e4376)" },
  { id: "gradient:linear-gradient(to bottom, #bf953f, #fcf6ba, #b38728, #fcf6ba, #aa771c)", label: "ذهبي", style: "linear-gradient(to bottom, #bf953f, #fcf6ba, #b38728, #fcf6ba, #aa771c)" },
  { id: "gradient:linear-gradient(to bottom, #f3904f, #3b4371)", label: "فجر", style: "linear-gradient(to bottom, #f3904f, #3b4371)" },
  { id: "gradient:linear-gradient(to bottom, #ffd89b, #19547b)", label: "غسق", style: "linear-gradient(to bottom, #ffd89b, #19547b)" },
  { id: "gradient:linear-gradient(to bottom, #0575e6, #00f260)", label: "زمردي", style: "linear-gradient(to bottom, #0575e6, #00f260)" },
  { id: "gradient:linear-gradient(to bottom, #f857a6, #ff5858)", label: "وردي", style: "linear-gradient(to bottom, #f857a6, #ff5858)" },
  { id: "gradient:linear-gradient(to bottom, #757f9a, #d7dde8)", label: "رمادي", style: "linear-gradient(to bottom, #757f9a, #d7dde8)" },
  { id: "gradient:linear-gradient(to bottom, #0f2027, #203a43, #2c5364)", label: "منتصف الليل", style: "linear-gradient(to bottom, #0f2027, #203a43, #2c5364)" },
  { id: "gradient:linear-gradient(to bottom, #ffe259, #ffa751)", label: "رملي", style: "linear-gradient(to bottom, #ffe259, #ffa751)" },
  { id: "gradient:linear-gradient(to bottom, #11998e, #38ef7d)", label: "شفق", style: "linear-gradient(to bottom, #11998e, #38ef7d)" },
  { id: "gradient:linear-gradient(to bottom, #f12711, #f5af19)", label: "جمر", style: "linear-gradient(to bottom, #f12711, #f5af19)" },
  { id: "gradient:linear-gradient(to bottom, #3a7bd5, #3a6073)", label: "ضباب", style: "linear-gradient(to bottom, #3a7bd5, #3a6073)" },
  { id: "gradient:linear-gradient(to bottom, #5B6346, #323624)", label: "زيتوني", style: "linear-gradient(to bottom, #5B6346, #323624)" },
  { id: "gradient:linear-gradient(to bottom, #4e54c8, #8f94fb)", label: "برقوقي", style: "linear-gradient(to bottom, #4e54c8, #8f94fb)" },
  { id: "gradient:linear-gradient(to bottom, #b87333, #5c3a21)", label: "نحاسي", style: "linear-gradient(to bottom, #b87333, #5c3a21)" },
  { id: "gradient:linear-gradient(to bottom, #e0eafc, #cfdef3)", label: "جليدي", style: "linear-gradient(to bottom, #e0eafc, #cfdef3)" },
  { id: "gradient:linear-gradient(to bottom, #9CAF88, #556B2F)", label: "ساج", style: "linear-gradient(to bottom, #9CAF88, #556B2F)" },
  { id: "gradient:linear-gradient(to bottom, #00c6ff, #0072ff)", label: "أفق", style: "linear-gradient(to bottom, #00c6ff, #0072ff)" },
];

export const STUDIO_FILTERS: StudioFilter[] = [
  { id: "none", label: "أصلي", cssFilter: "none", swatchTint: "linear-gradient(135deg, #1b2a24, #3d5247)" },
  { id: "cinematic", label: "سينمائي", cssFilter: "contrast(1.18) saturate(0.92) brightness(0.92)", swatchTint: "linear-gradient(135deg, #101d22, #38515c)" },
  { id: "golden", label: "ذهبي", cssFilter: "sepia(0.35) saturate(1.4) brightness(1.04)", swatchTint: "linear-gradient(135deg, #5a3c11, #c9973b)" },
  { id: "warm", label: "دافئ", cssFilter: "sepia(0.25) saturate(1.25) brightness(1.03)", swatchTint: "linear-gradient(135deg, #5e2c15, #c9723c)" },
  { id: "cool", label: "بارد", cssFilter: "hue-rotate(15deg) saturate(1.1) brightness(0.96)", swatchTint: "linear-gradient(135deg, #132a3d, #3a6c8e)" },
  { id: "dramatic", label: "درامي", cssFilter: "contrast(1.4) brightness(0.84) saturate(0.85)", swatchTint: "linear-gradient(135deg, #0d0e11, #32363d)" },
  { id: "vintage", label: "كلاسيكي", cssFilter: "sepia(0.5) contrast(1.08) brightness(0.95)", swatchTint: "linear-gradient(135deg, #4b3827, #9c7e5e)" },
  { id: "bw", label: "أبيض وأسود", cssFilter: "grayscale(1) contrast(1.15)", swatchTint: "linear-gradient(135deg, #181818, #787878)" },
  { id: "noir", label: "نوار", cssFilter: "grayscale(1) contrast(1.5) brightness(0.82)", swatchTint: "linear-gradient(135deg, #050505, #424242)" },
  { id: "midnight", label: "ليل", cssFilter: "brightness(0.72) contrast(1.25) hue-rotate(-15deg)", swatchTint: "linear-gradient(135deg, #091224, #1f3354)" },
  { id: "oceanic", label: "محيط", cssFilter: "hue-rotate(30deg) saturate(1.25) contrast(1.05)", swatchTint: "linear-gradient(135deg, #0e3847, #2b7b8c)" },
  { id: "teal_orange", label: "هوليوود", cssFilter: "contrast(1.2) saturate(1.3) hue-rotate(-8deg)", swatchTint: "linear-gradient(135deg, #0f4c5c, #d97736)" },
  { id: "sepia", label: "عتيق", cssFilter: "sepia(0.8) brightness(0.92)", swatchTint: "linear-gradient(135deg, #3e2b18, #8c6b43)" },
  { id: "lut_forest", label: "غابة", cssFilter: "hue-rotate(18deg) saturate(1.15) contrast(1.1) brightness(0.9)", swatchTint: "linear-gradient(135deg, #123322, #2f6b47)" },
  { id: "lut_autumn", label: "خريف", cssFilter: "sepia(0.4) saturate(1.4) hue-rotate(-12deg)", swatchTint: "linear-gradient(135deg, #5c2712, #b85d27)" },
  { id: "dreamy", label: "حالم", cssFilter: "brightness(1.08) contrast(0.92) saturate(1.15)", swatchTint: "linear-gradient(135deg, #3b4b5c, #8fa3b0)" },
  { id: "pastel", label: "باستيل", cssFilter: "brightness(1.1) contrast(0.86) saturate(0.82)", swatchTint: "linear-gradient(135deg, #6b7b72, #b8c2ba)" },
  { id: "saturated", label: "مشبع", cssFilter: "saturate(1.65) contrast(1.05)", swatchTint: "linear-gradient(135deg, #0e6b4f, #d4a253)" },
  { id: "high_contrast", label: "تباين عالٍ", cssFilter: "contrast(1.55) saturate(1.1)", swatchTint: "linear-gradient(135deg, #080b0a, #21b07c)" },
  { id: "faded", label: "باهت", cssFilter: "contrast(0.82) brightness(1.08) saturate(0.75)", swatchTint: "linear-gradient(135deg, #4b524e, #9ca39f)" },
  { id: "vignette", label: "تظليل حواف", cssFilter: "contrast(1.15) brightness(0.9)", swatchTint: "radial-gradient(circle, #384a41 20%, #090c0a 95%)" },
  { id: "blur", label: "ضبابي ناعم", cssFilter: "blur(2px) brightness(0.92)", swatchTint: "linear-gradient(135deg, #273832, #607870)" },
  { id: "cross_process", label: "كيمياء فيلم", cssFilter: "contrast(1.25) saturate(1.2) hue-rotate(25deg)", swatchTint: "linear-gradient(135deg, #1b4242, #7a6c34)" },
  { id: "neon", label: "ليلي مشرق", cssFilter: "contrast(1.3) saturate(1.6) brightness(0.96)", swatchTint: "linear-gradient(135deg, #0e3847, #1fb887)" },
];

export const STUDIO_OVERLAYS: StudioOverlay[] = [
  { id: "none", label: "بدون", accent: "#64748b" },
  { id: "rays", label: "أشعة نور", accent: "#d4a253" },
  { id: "dust", label: "ذرات غبار", accent: "#c2b280" },
  { id: "bokeh", label: "بوكيه دافئ", accent: "#e5b769" },
  { id: "fireflies", label: "يراعات مضيئة", accent: "#21b07c" },
  { id: "snow", label: "تساقط ثلج", accent: "#cbd5e1" },
  { id: "rain", label: "هطول مطر", accent: "#60a5fa" },
  { id: "smoke", label: "ضباب بخور", accent: "#94a3b8" },
  { id: "sparkle", label: "وميض ناعم", accent: "#f59e0b" },
  { id: "film_grain", label: "حبيبات فيلم", accent: "#78716c" },
  { id: "light_leak", label: "تسريب ضوئي", accent: "#ea580c" },
  { id: "aurora", label: "شفق سماوي", accent: "#10b981" },
];

export const STUDIO_ANIMATIONS: StudioAnimation[] = [
  { id: "fade", label: "تلاشي ناعم", tag: "كلاسيكي" },
  { id: "slide", label: "انزلاق صاعد", tag: "سلس" },
  { id: "cinematic", label: "دخول سينمائي", tag: "احترافي" },
  { id: "scale", label: "تكبير متدرج", tag: "هادئ" },
  { id: "blur", label: "تركيز ضبابي", tag: "فني" },
  { id: "zoom", label: "زووم عميق", tag: "درامي" },
  { id: "wave", label: "موجة حية", tag: "انسيابي" },
  { id: "typewriter", label: "كتابة متتابعة", tag: "تحريري" },
  { id: "flip", label: "قلب ثلاثي", tag: "حركي" },
  { id: "bounce", label: "ارتداد مرن", tag: "حيوي" },
  { id: "elastic", label: "شد مرن", tag: "حديث" },
  { id: "swing", label: "تأرجح لطيف", tag: "ناعم" },
  { id: "spiral", label: "دخول لولبي", tag: "إبداعي" },
  { id: "split", label: "انكشاف شطري", tag: "هندسي" },
  { id: "rotate", label: "استدارة خفيفة", tag: "إبداعي" },
  { id: "glitch", label: "وميض رقمي", tag: "جريء" },
];

export const STUDIO_FONTS: StudioFont[] = [
  { id: "Uthman Taha Naskh", label: "عثمان طه (المصحف)", category: "مصحفي" },
  { id: "Scheherazade New", label: "شهرزاد قرآني", category: "مصحفي" },
  { id: "Amiri", label: "أميري فاخر", category: "مصحفي" },
  { id: "Lateef", label: "لطيف مغربي", category: "مصحفي" },
  { id: "Noto Naskh Arabic", label: "نوتو نسخ", category: "نسخ" },
  { id: "Harmattan", label: "هرمتان إسلامي", category: "نسخ" },
  { id: "Katibeh", label: "كتيبة عربي", category: "نسخ" },
  { id: "Aref Ruqaa", label: "عارف رقعة", category: "نسخ" },
  { id: "Noto Kufi Arabic", label: "نوتو كوفي", category: "كوفي" },
  { id: "Reem Kufi", label: "ريم كوفي", category: "كوفي" },
  { id: "Cairo", label: "القاهرة", category: "عصري" },
  { id: "Tajawal", label: "تجوال", category: "عصري" },
  { id: "El Messiri", label: "المسيري", category: "عصري" },
  { id: "Changa", label: "تشانغا", category: "عصري" },
  { id: "Mada", label: "مدى", category: "عصري" },
  { id: "Lalezar", label: "لاليزار", category: "عصري" },
];

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: "default",
    label: "التصميم الكلاسيكي",
    shortLabel: "كلاسيكي",
    desc: "آيات قرآنية وترجمة مع تحكم كامل بالفلاتر والخلفيات",
    tag: "حر كامل",
    img: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=320&h=200&q=80",
    isPlayer: false,
  },
  {
    id: "brainrot_detox",
    label: "علاج التعفن الدماغي",
    shortLabel: "التعفن الدماغي",
    desc: "عدّاد تنازلي بارز وشريط هدوء للاستشفاء القرآني",
    tag: "الأكثر انتشاراً",
    img: "https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=320&h=200&q=80",
    isPlayer: false,
  },
  {
    id: "minshawi_player",
    label: "مشغّل المنشاوي",
    shortLabel: "المنشاوي",
    desc: "إطار بث صوتي فاخر بإخراج الشيخ المنشاوي",
    tag: "قالب مشغّل",
    img: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782848606/%D9%85%D9%86%D8%B4%D8%A7%D9%88%D9%8A_filgf2.jpg",
    isPlayer: true,
  },
  {
    id: "dossary_player",
    label: "مشغّل الدوسري",
    shortLabel: "الدوسري",
    desc: "إطار سينمائي مخصص لتلاوات الشيخ ياسر الدوسري",
    tag: "قالب مشغّل",
    img: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782863138/Sheikh_Yasser_Al_Dosari_qm0gsf.jpg",
    isPlayer: true,
  },
  {
    id: "basit_player",
    label: "مشغّل عبد الباسط",
    shortLabel: "عبد الباسط",
    desc: "تصميم مشغّل كلاسيكي مخصص للشيخ عبد الباسط",
    tag: "قالب مشغّل",
    img: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782848606/%D9%85%D9%86%D8%B4%D8%A7%D9%88%D9%8A_filgf2.jpg",
    isPlayer: true,
  },
  {
    id: "youssef_player",
    label: "مشغّل يوسف الفاخر",
    shortLabel: "تصميم يوسف",
    desc: "بطاقة مخطوطة عربية فاخرة بتباين عالٍ",
    tag: "حصري",
    img: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1783004228/Untitled_design_zawi7h.png",
    isPlayer: true,
  },
];

export const STUDIO_TEXT_COLORS = [
  "#ffffff", "#F5F5DC", "#FFFDD0", "#FFD700", "#D4AF37", "#E6C77A", "#C0C0C0",
  "#21B07C", "#00FFC2", "#00E5FF", "#3B82F6", "#F43F5E", "#FB923C", "#22C55E",
  "#1E293B", "#F8FAFC", "#E2E8F0", "#94A3B8", "#64748B", "#475569", "#0F172A",
];

export const STUDIO_AYAH_DECORATIONS = [
  { id: "none", label: "بدون", preview: "١" },
  { id: "bracket1", label: "أقواس قرآنية", preview: "﴿ ١ ﴾" },
  { id: "bracket2", label: "أقواس معكوسة", preview: "﴾ ١ ﴿" },
  { id: "star", label: "نجوم", preview: "✧ ١ ✧" },
  { id: "diamond", label: "ماسة", preview: "✥ ١ ✥" },
  { id: "ornament", label: "زخرفة مصحفية", preview: "۞ ١ ۞" },
] as const;

export const STUDIO_BG_CATEGORIES = ["الكل", "مساجد", "بحار", "جبال", "غابات", "الثلج", "غروب", "سماء"];

export const STUDIO_CATEGORY_MAP: Record<string, string[]> = {
  "الكل": [],
  "مساجد": ["islamic", "مساجد", "مسجد", "مكة", "كعبة", "mosque", "islam", "prayer"],
  "بحار": ["sea", "بحر", "محيط", "شاطئ", "ماء", "ocean", "water", "beach", "waves"],
  "جبال": ["mountain", "جبال", "جبل", "صخور", "rocks", "peaks"],
  "غابات": ["forest", "غابة", "أشجار", "شجر", "نبات", "أخضر", "nature", "طبيعة", "jungle"],
  "الثلج": ["arctic", "ثلج", "جليد", "شتاء", "قطب", "snow", "ice", "winter", "cold", "تلج"],
  "غروب": ["sunset", "غروب", "شمس", "أفق", "sun", "dawn", "dusk"],
  "سماء": ["sky", "سماء", "نجوم", "ليل", "سحب", "غيوم", "clouds", "stars", "night", "سما"],
};

export function normalizeArabicSearch(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[ًٌٍَُِّْـ]/g, "");
}

export function getTemplateStateUpdates(
  templateId: StudioTemplate["id"],
  currentBgUrl: string
): Record<string, any> {
  if (templateId === "brainrot_detox") {
    return {
      videoTemplate: "brainrot_detox",
      textColor: "#ffffff",
      fontFamily: "Amiri",
      filter: "none",
      overlay: "none",
      showVisualizer: false,
      backgroundUrl: currentBgUrl || "/mushaf-bg.jpg.png",
    };
  }
  if (templateId === "minshawi_player") {
    return {
      videoTemplate: "minshawi_player",
      textColor: "#FFD700",
      fontFamily: "Amiri",
      filter: "none",
      overlay: "none",
      backgroundUrl: currentBgUrl || "",
    };
  }
  if (templateId === "dossary_player") {
    return {
      videoTemplate: "dossary_player",
      textColor: "#ffffff",
      fontFamily: "Noto Naskh Arabic",
      filter: "none",
      overlay: "none",
      backgroundUrl: currentBgUrl || "",
    };
  }
  if (templateId === "basit_player") {
    return {
      videoTemplate: "basit_player",
      textColor: "#ffffff",
      fontFamily: "Noto Naskh Arabic",
      filter: "none",
      overlay: "none",
      backgroundUrl: currentBgUrl || "",
    };
  }
  if (templateId === "youssef_player") {
    return {
      videoTemplate: "youssef_player",
      textColor: "#1a0f00",
      fontFamily: "Amiri",
      filter: "none",
      overlay: "none",
      backgroundUrl: currentBgUrl || "",
    };
  }
  return {
    videoTemplate: "default",
    fontFamily: "Amiri",
    backgroundUrl: currentBgUrl || "/mushaf-bg.jpg.png",
  };
}
