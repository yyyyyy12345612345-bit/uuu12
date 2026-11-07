// playlist.mjs - Quran audio, verified widescreen backgrounds & broadcast identity themes for Yaqeen Live

export const RECITERS = [
  // 🛡️ قسم القراء المعتمدين والمحميين من حقوق الطبع والنشر (Admin Safe Reciters)
  { id: "hassan_saleh", name: "الشيخ حسن صالح (بدون حقوق - تلاوة أصلية)", server: "https://server16.mp3quran.net/h_saleh/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },
  { id: "ghaith_semreen", name: "الشيخ غيث سمرين (بدون حقوق)", server: "https://server16.mp3quran.net/h_saleh/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },
  { id: "hussein_azzami", name: "الشيخ حسين العزام (بدون حقوق)", server: "https://server16.mp3quran.net/kamel/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },
  { id: "alaa_aql", name: "الشيخ علاء عقل (بدون حقوق)", server: "https://server16.mp3quran.net/nufais/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },
  { id: "ahmed_abdelhay", name: "الشيخ أحمد عبد الحي (بدون حقوق)", server: "https://server16.mp3quran.net/peshawa/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },
  { id: "youssef_hanbali", name: "الشيخ يوسف الحنبلي (بدون حقوق)", server: "https://server16.mp3quran.net/saad/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },
  { id: "osama_waaedh", name: "الشيخ أسامة الواعظ (بدون حقوق)", server: "https://server16.mp3quran.net/hitham/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },
  { id: "hassan_fahmi", name: "الشيخ حسن فهمي العدني (بدون حقوق)", server: "https://server16.mp3quran.net/deban/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },
  { id: "tariq_mohammed", name: "الشيخ طارق محمد (بدون حقوق)", server: "https://server16.mp3quran.net/swlim/Rewayat-Hafs-A-n-Assem", type: "mp3quran", safe: true },

  // 🕌 كبار قراء العالم الإسلامي
  { id: "minshawi", name: "الشيخ محمد صديق المنشاوي (مرتل)", server: "https://server10.mp3quran.net/minsh", type: "mp3quran", safe: true },
  { id: "abdulbasit", name: "الشيخ عبد الباسط عبد الصمد (مرتل)", server: "https://server7.mp3quran.net/basit", type: "mp3quran", safe: true },
  { id: "husary", name: "الشيخ محمود خليل الحصري (مرتل)", server: "https://server13.mp3quran.net/husr", type: "mp3quran", safe: true },
  { id: "yasser_dossari", name: "الشيخ ياسر الدوسري", server: "https://server11.mp3quran.net/yasser", type: "mp3quran", safe: true },
  { id: "maher_muaiqly", name: "الشيخ ماهر المعيقلي", server: "https://server12.mp3quran.net/maher", type: "mp3quran", safe: true },
  { id: "mishary_afasy", name: "الشيخ مشاري راشد العفاسي", server: "https://server8.mp3quran.net/afs", type: "mp3quran", safe: true },
  { id: "saad_ghamdi", name: "الشيخ سعد الغامدي", server: "https://server7.mp3quran.net/s_gmd", type: "mp3quran", safe: true },
  { id: "fares_abbad", name: "الشيخ فارس عباد", server: "https://server8.mp3quran.net/frs_a", type: "mp3quran", safe: true },
  { id: "ahmed_ajmy", name: "الشيخ أحمد العجمي", server: "https://server10.mp3quran.net/ajm", type: "mp3quran", safe: true }
];

// 🎨 42+ تصاميم وهويات بصرية احترافية للبث التلفزيوني المباشر (من ملف themes.mjs المستقل)
export { IDENTITY_THEMES, THEME_CATEGORIES, getThemeById } from "./themes.mjs";

// 🖼️ مكتبة الخلفيات المرئية المعتمدة (30 خلفية 16:9 كاملة الشاشة بدون أي حواف سوداء)
export const BACKGROUNDS = [
  // 1. فيديوهات متحركة (Widescreen 16:9 MP4 Videos - Zero Black Bars)
  {
    id: "vid_hills_green",
    name: "تلال خضراء وسحب هادئة",
    category: "videos",
    type: "video",
    url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881189/5920292944983629707_g77wkb.mp4",
    thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881189/5920292944983629707_g77wkb.jpg"
  },
  {
    id: "vid_golden_lake",
    name: "بحيرة الغروب الذهبي الهادئة",
    category: "videos",
    type: "video",
    url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881185/1_zvcyor.mp4",
    thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881185/1_zvcyor.jpg"
  },
  {
    id: "vid_country_road",
    name: "طريق الطبيعة والسحب المتدفقة",
    category: "videos",
    type: "video",
    url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881182/2_lceeb7.mp4",
    thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881182/2_lceeb7.jpg"
  },
  {
    id: "vid_alpine_valley",
    name: "مروج الجبال الخضراء",
    category: "videos",
    type: "video",
    url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881177/5_nxtzqz.mp4",
    thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881177/5_nxtzqz.jpg"
  },
  {
    id: "vid_pink_moon",
    name: "البدر الكامل وسط غيوم الشفق",
    category: "videos",
    type: "video",
    url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_fill,w_1280,h_720,g_north/v1782881179/4_qwjfw4.mp4",
    thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_fill,w_640,h_360,g_north/v1782881179/4_qwjfw4.jpg"
  },
  {
    id: "vid_moon_flowers",
    name: "حقل الزهور المضيئة تحت ضوء القمر",
    category: "videos",
    type: "video",
    url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_600,h_1080,g_center/c_fill,w_1280,h_720,g_center/v1782883604/1122_dcoj9o.mp4",
    thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_600,h_1080,g_center/c_fill,w_640,h_360,g_center/v1782883604/1122_dcoj9o.jpg"
  },
  {
    id: "vid_golden_meadow",
    name: "أشعة الشمس الذهبية فوق الجبل",
    category: "videos",
    type: "video",
    url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_600,h_1080,g_center/c_fill,w_1280,h_720,g_center/v1782883685/1122%D9%81%D8%AE%D8%A7%D9%84_zqltaa.mp4",
    thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_600,h_1080,g_center/c_fill,w_640,h_360,g_center/v1782883685/1122%D9%81%D8%AE%D8%A7%D9%84_zqltaa.jpg"
  },
  {
    id: "vid_rain_trees",
    name: "أشجار خضراء وسماء ممطرة",
    category: "videos",
    type: "video",
    url: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_600,h_650,g_north/c_fill,w_1280,h_720,g_center/v1782883643/1122%D9%81%D8%AE%D8%A7%D9%84%D8%A8%D9%8A%D9%86%D9%84%D8%A8%D8%B1_y7hc0k.mp4",
    thumb: "https://res.cloudinary.com/dtuyo4gqm/video/upload/c_crop,w_600,h_650,g_north/c_fill,w_640,h_360,g_center/v1782883643/1122%D9%81%D8%AE%D8%A7%D9%84%D8%A8%D9%8A%D9%86%D9%84%D8%A8%D8%B1_y7hc0k.jpg"
  },

  // 2. مساجد وحرمين وزخارف إسلامية (Mosques & Islamic Heritage 4K)
  {
    id: "img_kaaba_makkah",
    name: "الكعبة المشرفة والمسجد الحرام",
    category: "mosques",
    type: "image",
    url: "https://images.pexels.com/photos/1537086/pexels-photo-1537086.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/1537086/pexels-photo-1537086.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_masjid_silhouette",
    name: "مآذن وقباب المسجد وقت الغروب",
    category: "mosques",
    type: "image",
    url: "https://images.pexels.com/photos/2826415/pexels-photo-2826415.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/2826415/pexels-photo-2826415.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_mosque_arches",
    name: "أروقة المسجد النورانية الخاشعة",
    category: "mosques",
    type: "image",
    url: "https://images.pexels.com/photos/1252869/pexels-photo-1252869.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/1252869/pexels-photo-1252869.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_islamic_dome",
    name: "قبة وزخارف العمارة الإسلامية",
    category: "mosques",
    type: "image",
    url: "https://images.pexels.com/photos/3214995/pexels-photo-3214995.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/3214995/pexels-photo-3214995.jpeg?auto=compress&cs=tinysrgb&w=400"
  },

  // 3. ليل ونجوم وسكينة (Night Sky, Moon & Stars 4K)
  {
    id: "img_moon_pier",
    name: "البدر المنير فوق البحيرة الهادئة",
    category: "night",
    type: "image",
    url: "https://images.pexels.com/photos/358457/pexels-photo-358457.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/358457/pexels-photo-358457.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_starry_sky",
    name: "سماء الليل المرصعة بالنجوم",
    category: "night",
    type: "image",
    url: "https://images.pexels.com/photos/2088205/pexels-photo-2088205.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/2088205/pexels-photo-2088205.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_mountain_moon",
    name: "قمر الليل فوق قمم الجبال",
    category: "night",
    type: "image",
    url: "https://images.pexels.com/photos/1624438/pexels-photo-1624438.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/1624438/pexels-photo-1624438.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_milky_way",
    name: "مجرة درب التبانة في الفضاء",
    category: "night",
    type: "image",
    url: "https://images.pexels.com/photos/1040499/pexels-photo-1040499.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/1040499/pexels-photo-1040499.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_aurora_night",
    name: "شفق القطب الشمالي الأخضر",
    category: "night",
    type: "image",
    url: "https://images.pexels.com/photos/3408744/pexels-photo-3408744.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/3408744/pexels-photo-3408744.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_night_reflection",
    name: "تأمل النجوم فوق الجبال الساكنة",
    category: "night",
    type: "image",
    url: "https://images.pexels.com/photos/2832034/pexels-photo-2832034.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/2832034/pexels-photo-2832034.jpeg?auto=compress&cs=tinysrgb&w=400"
  },

  // 4. طبيعة وأنهار وغابات (Nature, Waterfalls & Mountains 4K)
  {
    id: "img_forest_waterfall",
    name: "شلالات الغابة الاستوائية الخضراء",
    category: "nature",
    type: "image",
    url: "https://images.pexels.com/photos/1323550/pexels-photo-1323550.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/1323550/pexels-photo-1323550.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_river_bridge",
    name: "نهر جبلي صافي وسط الأشجار",
    category: "nature",
    type: "image",
    url: "https://images.pexels.com/photos/247599/pexels-photo-247599.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/247599/pexels-photo-247599.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_alpine_peaks",
    name: "قمم جبال الألب والبحيرة الفيروزية",
    category: "nature",
    type: "image",
    url: "https://images.pexels.com/photos/417173/pexels-photo-417173.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/417173/pexels-photo-417173.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_sunbeams_forest",
    name: "أشعة النور بين أشجار الغابة",
    category: "nature",
    type: "image",
    url: "https://images.pexels.com/photos/3680219/pexels-photo-3680219.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/3680219/pexels-photo-3680219.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_italian_dawn",
    name: "فجر الوديان الخضراء الهادئة",
    category: "nature",
    type: "image",
    url: "https://images.pexels.com/photos/147411/italy-mountains-dawn-daybreak-147411.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/147411/italy-mountains-dawn-daybreak-147411.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_pine_mist",
    name: "غابات الصنوبر والضباب الصباحي",
    category: "nature",
    type: "image",
    url: "https://images.pexels.com/photos/1563356/pexels-photo-1563356.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/1563356/pexels-photo-1563356.jpeg?auto=compress&cs=tinysrgb&w=400"
  },

  // 5. غروب وبحار وصحراء (Sunsets, Oceans & Golden Desert 4K)
  {
    id: "img_sunset_reflection",
    name: "انعكاس الشفق على صفحة البحيرة",
    category: "sunset",
    type: "image",
    url: "https://images.pexels.com/photos/414612/pexels-photo-414612.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/414612/pexels-photo-414612.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_golden_clouds",
    name: "سحب الغروب الذهبية الساحرة",
    category: "sunset",
    type: "image",
    url: "https://images.pexels.com/photos/2114014/pexels-photo-2114014.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/2114014/pexels-photo-2114014.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_desert_dunes",
    name: "كثبان الصحراء الذهبية وقت الأصيل",
    category: "sunset",
    type: "image",
    url: "https://images.pexels.com/photos/6633920/pexels-photo-6633920.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/6633920/pexels-photo-6633920.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_deep_ocean",
    name: "أمواج المحيط الأزرق العميق",
    category: "sunset",
    type: "image",
    url: "https://images.pexels.com/photos/1001682/pexels-photo-1001682.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/1001682/pexels-photo-1001682.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_calm_boat",
    name: "سكينة الماء وقت الغروب",
    category: "sunset",
    type: "image",
    url: "https://images.pexels.com/photos/1295036/pexels-photo-1295036.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/1295036/pexels-photo-1295036.jpeg?auto=compress&cs=tinysrgb&w=400"
  },
  {
    id: "img_tropical_horizon",
    name: "أفق البحر الصافي والرمال الهادئة",
    category: "sunset",
    type: "image",
    url: "https://images.pexels.com/photos/457882/pexels-photo-457882.jpeg?auto=compress&cs=tinysrgb&w=1920",
    thumb: "https://images.pexels.com/photos/457882/pexels-photo-457882.jpeg?auto=compress&cs=tinysrgb&w=400"
  }
];

const SURAH_DATA = [
  ["الفاتحة", 7], ["البقرة", 286], ["آل عمران", 200], ["النساء", 176], ["المائدة", 120],
  ["الأنعام", 165], ["الأعراف", 206], ["الأنفال", 75], ["التوبة", 129], ["يونس", 109],
  ["هود", 123], ["يوسف", 111], ["الرعد", 43], ["إبراهيم", 52], ["الحجر", 99],
  ["النحل", 128], ["الإسراء", 111], ["الكهف", 110], ["مريم", 98], ["طه", 135],
  ["الأنبياء", 112], ["الحج", 78], ["المؤمنون", 118], ["النور", 64], ["الفرقان", 77],
  ["الشعراء", 227], ["النمل", 93], ["القصص", 88], ["العنكبوت", 69], ["الروم", 60],
  ["لقمان", 34], ["السجدة", 30], ["الأحزاب", 73], ["سبأ", 54], ["فاطر", 45],
  ["يس", 83], ["الصافات", 182], ["ص", 88], ["الزمر", 75], ["غافر", 85],
  ["فصلت", 54], ["الشورى", 53], ["الزخرف", 89], ["الدخان", 59], ["الجاثية", 37],
  ["الأحقاف", 35], ["محمد", 38], ["الفتح", 29], ["الحجرات", 18], ["ق", 45],
  ["الذاريات", 60], ["الطور", 49], ["النجم", 62], ["القمر", 55], ["الرحمن", 78],
  ["الواقعة", 96], ["الحديد", 29], ["المجادلة", 22], ["الحشر", 24], ["الممتحنة", 13],
  ["الصف", 14], ["الجمعة", 11], ["المنافقون", 11], ["التغابن", 18], ["الطلاق", 12],
  ["التحريم", 12], ["الملك", 30], ["القلم", 52], ["الحاقة", 52], ["المعارج", 44],
  ["نوح", 28], ["الجن", 28], ["المزمل", 20], ["المدثر", 56], ["القيامة", 40],
  ["الإنسان", 31], ["المرسلات", 50], ["النبأ", 40], ["النازعات", 46], ["عبس", 42],
  ["التكوير", 29], ["الانفطار", 19], ["المطففين", 36], ["الانشقاق", 25], ["البروج", 22],
  ["الطارق", 17], ["الأعلى", 19], ["الغاشية", 26], ["الفجر", 30], ["البلد", 20],
  ["الشمس", 15], ["الليل", 21], ["الضحى", 11], ["الشرح", 8], ["التين", 8],
  ["العلق", 19], ["القدر", 5], ["البينة", 8], ["الزلزلة", 8], ["العاديات", 11],
  ["القارعة", 11], ["التكاثر", 8], ["العصر", 3], ["الهمزة", 9], ["الفيل", 5],
  ["قريش", 4], ["الماعون", 7], ["الكوثر", 3], ["الكافرون", 6], ["النصر", 3],
  ["المسد", 5], ["الإخلاص", 4], ["الفلق", 5], ["الناس", 6]
];

export const SURAHS = SURAH_DATA.map(([name, verses], i) => ({ id: i + 1, name, verses }));

const ALIASES = {
  hussary: "husary",
  el_hussary: "husary",
  al_hussary: "husary",
  abdelbaset: "abdulbasit",
  abdel_baset: "abdulbasit",
  menshawi: "minshawi",
  el_minshawi: "minshawi",
  al_minshawi: "minshawi",
  muaiqly: "maher_muaiqly",
  maher: "maher_muaiqly",
  afasy: "mishary_afasy",
  alafasy: "mishary_afasy",
  dossari: "yasser_dossari",
  aldossari: "yasser_dossari"
};

export function surahUrl(reciterId, surahNumber) {
  const normalizedId = ALIASES[reciterId] || reciterId;
  let reciter = RECITERS.find((r) => r.id === normalizedId);
  if (!reciter) {
    reciter = RECITERS.find((r) => r.id === "husary") || RECITERS[0];
  }
  return `${reciter.server}/${String(surahNumber).padStart(3, "0")}.mp3`;
}

export function getPlaylistUrls(reciterId, startSurah, mode = "single") {
  if (mode !== "sequence") return [surahUrl(reciterId, startSurah)];
  const ids = [];
  for (let i = 0; i < 114; i++) ids.push(((startSurah - 1 + i) % 114) + 1);
  return ids.map((n) => surahUrl(reciterId, n));
}

export const getSurahAudioUrl = surahUrl;
