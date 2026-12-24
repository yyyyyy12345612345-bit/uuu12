import { db, auth, initFirebase } from "./firebase";
import { 
  doc, 
  updateDoc, 
  increment, 
  getDoc, 
  setDoc,
  serverTimestamp,
  FirestoreError
} from "firebase/firestore";
import { checkAndAwardBadges } from "./badges";

/**
 * Returns local calendar date string "YYYY-MM-DD" in the user's local timezone.
 * Used consistently across daily limits, stats/{date}, and streak tracking.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a "YYYY-MM-DD" date key into a UTC midnight timestamp (ms)
 * so day differences are exact integers and immune to DST shifts.
 */
function parseDateKeyUtcMidnight(dateStr: string): number | null {
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (match) {
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const legacyDate = new Date(trimmed);
  if (!isNaN(legacyDate.getTime())) {
    return Date.UTC(legacyDate.getFullYear(), legacyDate.getMonth(), legacyDate.getDate());
  }
  return null;
}

function findLatestTimerKey(prefix: string): string | undefined {
  let latestKey: string | undefined;
  let latestStart = -1;
  for (const [key, startedAt] of Object.entries(activeTimers)) {
    if (key.startsWith(prefix) && startedAt >= latestStart) {
      latestStart = startedAt;
      latestKey = key;
    }
  }
  return latestKey;
}

function clearTimersWithPrefix(prefix: string): void {
  for (const key of Object.keys(activeTimers)) {
    if (key.startsWith(prefix)) {
      delete activeTimers[key];
    }
  }
}

/**
 * نتيجة عملية تحديث النقاط
 */
export interface PointUpdateResult {
  success: boolean;
  message?: string;
  error?: Error;
}

/**
 * حدود النقاط اليومية لكل نوع نشاط
 */
const DAILY_LIMITS: Record<string, number> = {
  quran: 100,
  athkar: 200,
  listen: 200,
  video: 100,
  bonus: 1000,
  istighfar: 1000,
  salawat: 1000
};

// Internal state to track active timers
let activeTimers: Record<string, number> = {};
let lastAwardedAt: Record<string, number> = {};

/**
 * إضافة نقاط للمستخدم مع التحقق من الحدود اليومية
 * @param type - نوع النشاط (quran, athkar, listen, video, bonus)
 * @param amount - عدد النقاط المراد إضافتها
 * @returns نتيجة العملية
 */
export async function addPoints(type: string, amount: number = 1): Promise<PointUpdateResult> {
  await initFirebase();
  const user = auth?.currentUser;
  if (!user) return { success: false, message: "يجب تسجيل الدخول لتجميع النقاط" };
  
  const pointsToAdd = Math.max(0, Number(amount));
  
  if (isNaN(pointsToAdd) || pointsToAdd <= 0) {
    console.warn("[Points] Invalid points amount:", amount);
    return { success: false, message: "قيمة النقاط غير صالحة" };
  }

  // --- Anti-Spam Cooldown ---
  const now = Date.now();
  if (lastAwardedAt[type] && now - lastAwardedAt[type] < 1000) {
    console.warn(`[Points] Cooldown active for ${type}`);
    return { success: false, message: "انتظر قليلاً قبل المحاولة مرة أخرى" };
  }
  // --------------------------

  const todayKey = getLocalDateKey();

  // --- Daily Limit Logic ---
  let finalPointsToAdd = pointsToAdd;
  if (typeof localStorage !== "undefined") {
    try {
      const limitDateKey = "points_limit_date";
      const earnedTodayKey = `points_earned_today_${type}`;
      
      const savedDate = localStorage.getItem(limitDateKey);
      if (savedDate !== todayKey) {
        localStorage.setItem(limitDateKey, todayKey);
        Object.keys(DAILY_LIMITS).forEach(k => localStorage.setItem(`points_earned_today_${k}`, "0"));
      }

      const currentEarned = parseFloat(localStorage.getItem(earnedTodayKey) || "0") || 0;
      const limit = DAILY_LIMITS[type] || 100;

      if (currentEarned >= limit) {
        console.warn(`[Points] Daily limit reached for ${type}`);
        return { success: false, message: "لقد وصلت للحد الأقصى للنقاط لهذا النشاط اليوم" };
      }

      finalPointsToAdd = Math.round(Math.min(pointsToAdd, limit - currentEarned) * 100) / 100;
      const updatedEarned = Math.round((currentEarned + finalPointsToAdd) * 100) / 100;
      localStorage.setItem(earnedTodayKey, updatedEarned.toString());
      lastAwardedAt[type] = now;
    } catch (error) {
      console.error("[Points] Daily limit calculation error:", error);
      return { success: false, message: "خطأ في حساب الحدود اليومية" };
    }
  } else {
    lastAwardedAt[type] = now;
  }
  // --------------------------

  console.log(`[Points] Adding ${finalPointsToAdd} for ${type}`);

  // 1. Instant Local Update
  if (typeof localStorage !== "undefined") {
    try {
      const localKey = "cached_total_points";
      const current = parseFloat(localStorage.getItem(localKey) || "0") || 0;
      const updatedTotal = Math.round((current + finalPointsToAdd) * 100) / 100;
      localStorage.setItem(localKey, updatedTotal.toString());
    } catch (error) {
      console.error("[Points] Local storage update error:", error);
    }
  }

  // 2. Persistent Firestore Update
  if (user && db) {
    try {
      const userRef = doc(db, "users", user.uid);
      const dailyRef = doc(db, "users", user.uid, "stats", todayKey);

      const fieldMap: Record<string, string> = {
        quran: "quranPoints",
        athkar: "athkarPoints",
        listen: "listenPoints",
        video: "videoPoints",
        istighfar: "istighfarPoints",
        salawat: "salawatPoints"
      };

      const updateData: Record<string, any> = {
        totalPoints: increment(finalPointsToAdd),
        lastActive: serverTimestamp()
      };

      if (fieldMap[type]) {
        updateData[fieldMap[type]] = increment(finalPointsToAdd);
      }

      if (type === "quran") {
        const ayahsIncrement = Math.max(1, Math.round(finalPointsToAdd));
        updateData.readAyahs = increment(ayahsIncrement);
      } else if (type === "listen") {
        updateData.audioSeconds = increment(finalPointsToAdd * 30);
      }

      // --- Streak Calculation ---
      try {
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const userData = userSnap.data();
          const lastActiveDate = userData.lastActiveDate || "";
          const streak = userData.streak || 0;
          
          if (lastActiveDate !== todayKey) {
            const todayUtc = parseDateKeyUtcMidnight(todayKey);
            const lastUtc = lastActiveDate ? parseDateKeyUtcMidnight(lastActiveDate) : null;

            if (todayUtc !== null && lastUtc !== null) {
              const diffDays = Math.round((todayUtc - lastUtc) / (1000 * 60 * 60 * 24));
              if (diffDays === 1) {
                updateData.streak = streak + 1;
                updateData.lastActiveDate = todayKey;
              } else if (diffDays > 1) {
                updateData.streak = 1;
                updateData.lastActiveDate = todayKey;
              }
              // diffDays <= 0 (same day or clock moved backwards): keep existing streak & lastActiveDate unchanged
            } else {
              updateData.streak = 1;
              updateData.lastActiveDate = todayKey;
            }
          }
        }
      } catch (e) {
        console.error("[Points] Streak calculation error:", e);
      }
      // --------------------------

      await updateDoc(userRef, updateData);
      
      await setDoc(dailyRef, {
        points: increment(finalPointsToAdd),
        lastUpdate: serverTimestamp()
      }, { merge: true });

      // Async check for badges
      checkAndAwardBadges(user.uid).catch(console.error);

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent('pointsUpdated', { 
          detail: { type, amount: finalPointsToAdd } 
        }));
      }

      return { success: true };
    } catch (err) {
      const firestoreError = err as FirestoreError;
      console.error("[Points] Firestore update error:", firestoreError);
      
      if (firestoreError.code === 'permission-denied') {
        return { 
          success: false, 
          message: "لا يوجد صلاحية لتحديث النقاط",
          error: firestoreError
        };
      }
      
      if (firestoreError.code === 'unavailable') {
        return { 
          success: false, 
          message: "خدمة Firebase غير متاحة حالياً، سيتم المحاولة لاحقاً",
          error: firestoreError
        };
      }

      return { 
        success: false, 
        message: "حدث خطأ أثناء حفظ النقاط",
        error: firestoreError instanceof Error ? firestoreError : new Error(String(err))
      };
    }
  }

  return { success: true, message: "Local update successful" };
}

/**
 * بدء مؤقت لحساب وقت النشاط
 * @param id - معرف المؤقت الفريد
 */
export function startTimer(id: string): void {
  try {
    activeTimers[id] = Date.now();
    console.log(`[Points] Timer started for: ${id}`);
  } catch (error) {
    console.error("[Points] Failed to start timer:", error);
  }
}

/**
 * إنهاء المؤقت ومنح النقاط بناءً على الوقت المنقضي
 * @param id - معرف المؤقت
 * @param minSeconds - الحد الأدنى بالثواني
 * @param type - نوع النشاط
 * @param amount - عدد النقاط
 * @returns نتيجة العملية
 */
export async function endTimer(
  id: string, 
  minSeconds: number, 
  type: string, 
  amount: number
): Promise<PointUpdateResult> {
  try {
    const startTime = activeTimers[id];
    if (!startTime) {
      console.warn(`[Points] Timer not found: ${id}`);
      return { success: false, message: "المؤقت غير موجود" };
    }

    // Consume the timer immediately so short/failed/concurrent timers never leak
    delete activeTimers[id];

    const elapsed = (Date.now() - startTime) / 1000;
    
    const lastAwarded = lastAwardedAt[id] || 0;
    if (Date.now() - lastAwarded < 5000) {
      console.warn(`[Points] Double award prevention for ${id}`);
      return { success: false, message: "تم منح النقاط مسبقاً" };
    }

    if (elapsed >= minSeconds) {
      const result = await addPoints(type, amount);
      if (result.success) {
        lastAwardedAt[id] = Date.now();
      }
      return result;
    }

    return { 
      success: false, 
      message: `لم يتم استيفاء الحد الأدنى للوقت (${minSeconds} ثانية)` 
    };
  } catch (error) {
    console.error(`[Points] Error ending timer ${id}:`, error);
    return { 
      success: false, 
      message: "خطأ في إنهاء المؤقت",
      error: error instanceof Error ? error : new Error(String(error))
    };
  }
}

/* ─── Standard Legacy Wrappers ─── */

/**
 * بدء مؤقت قراءة صفحة
 * @param pageId - رقم الصفحة
 */
export const startPageTimer = (pageId: string): void => startTimer(`page_${pageId}`);

/**
 * إنهاء مؤقت قراءة صفحة ومنح النقاط
 * @param amount - عدد النقاط
 * @param pageId - معرف الصفحة الاختياري
 * @returns نتيجة العملية
 */
export const endPageTimer = async (amount: number, pageId?: string): Promise<PointUpdateResult> => {
  try {
    const activePageKey = pageId ? `page_${pageId}` : findLatestTimerKey("page_");
    if (activePageKey && activeTimers[activePageKey]) {
      const resPromise = endTimer(activePageKey, 10, "quran", amount);
      clearTimersWithPrefix("page_");
      return await resPromise;
    }
    clearTimersWithPrefix("page_");
    return { success: false, message: "لا يوجد مؤقت نشط للصفحة" };
  } catch (error) {
    console.error("[Points] endPageTimer error:", error);
    return { success: false, message: "خطأ في إنهاء مؤقت الصفحة" };
  }
};

/**
 * بدء مؤقت قراءة آية
 * @param ayahId - معرف الآية
 */
export const startAyahTimer = (ayahId: string): void => startTimer(`ayah_${ayahId}`);

/**
 * إنهاء مؤقت قراءة آية ومنح النقاط
 * @param amount - عدد النقاط
 * @param ayahId - معرف الآية الاختياري
 * @returns نتيجة العملية
 */
export const endAyahTimer = async (amount: number, ayahId?: string): Promise<PointUpdateResult> => {
  try {
    const activeAyahKey = ayahId ? `ayah_${ayahId}` : findLatestTimerKey("ayah_");
    if (activeAyahKey && activeTimers[activeAyahKey]) {
      const resPromise = endTimer(activeAyahKey, 2, "quran", amount);
      clearTimersWithPrefix("ayah_");
      return await resPromise;
    }
    clearTimersWithPrefix("ayah_");
    return { success: false, message: "لا يوجد مؤقت نشط للآية" };
  } catch (error) {
    console.error("[Points] endAyahTimer error:", error);
    return { success: false, message: "خطأ في إنهاء مؤقت الآية" };
  }
};

/**
 * بدء مؤقت ذكر
 * @param thikrId - معرف الذكر
 */
export const startThikrTimer = (thikrId: string): void => startTimer(`thikr_${thikrId}`);

/**
 * إنهاء مؤقت ذكر ومنح النقاط
 * @param amount - عدد النقاط
 * @param thikrId - معرف الذكر الاختياري
 * @returns نتيجة العملية
 */
export const endThikrTimer = async (amount: number, thikrId?: string): Promise<PointUpdateResult> => {
  try {
    const activeThikrKey = thikrId ? `thikr_${thikrId}` : findLatestTimerKey("thikr_");
    if (activeThikrKey && activeTimers[activeThikrKey]) {
      const resPromise = endTimer(activeThikrKey, 2, "athkar", amount);
      clearTimersWithPrefix("thikr_");
      return await resPromise;
    }
    clearTimersWithPrefix("thikr_");
    return { success: false, message: "لا يوجد مؤقت نشط للذكر" };
  } catch (error) {
    console.error("[Points] endThikrTimer error:", error);
    return { success: false, message: "خطأ في إنهاء مؤقت الذكر" };
  }
};

/**
 * إضافة نقاط التسبيح الإلكتروني
 * @param amount - عدد النقاط (الافتراضي: 3)
 * @returns نتيجة العملية
 */
export const addSebhaPoints = async (amount: number = 3): Promise<PointUpdateResult> => {
  try {
    return await addPoints("athkar", amount);
  } catch (error) {
    console.error("[Points] addSebhaPoints error:", error);
    return { success: false, message: "خطأ في إضافة نقاط التسبيح" };
  }
};

/**
 * إضافة نقاط الاستغفار
 * @param amount - عدد النقاط (الافتراضي: 1)
 * @returns نتيجة العملية
 */
export const addIstighfarPoints = async (amount: number = 1): Promise<PointUpdateResult> => {
  try {
    return await addPoints("istighfar", amount);
  } catch (error) {
    console.error("[Points] addIstighfarPoints error:", error);
    return { success: false, message: "خطأ في إضافة نقاط الاستغفار" };
  }
};

/**
 * إضافة نقاط الصلاة على النبي
 * @param amount - عدد النقاط (الافتراضي: 1)
 * @returns نتيجة العملية
 */
export const addSalawatPoints = async (amount: number = 1): Promise<PointUpdateResult> => {
  try {
    return await addPoints("salawat", amount);
  } catch (error) {
    console.error("[Points] addSalawatPoints error:", error);
    return { success: false, message: "خطأ في إضافة نقاط الصلاة على النبي" };
  }
};

/**
 * المطالبة بنقاط المهمة
 * @param questId - معرف المهمة
 * @param amount - عدد النقاط
 * @returns نتيجة العملية
 */
export async function claimQuestPoints(questId: string, amount: number): Promise<PointUpdateResult> {
  await initFirebase();
  const user = auth?.currentUser;
  if (!user || !db) {
    return { success: false, message: "يجب تسجيل الدخول أولاً" };
  }
  
  try {
    const questRef = doc(db, "users", user.uid, "completed_quests", questId);
    const snap = await getDoc(questRef);
    
    if (snap.exists()) {
      return { success: false, message: "تم الاستلام مسبقاً" };
    }
    
    const res = await addPoints("bonus", amount);
    if (res.success) {
      await setDoc(questRef, { 
        completedAt: serverTimestamp(), 
        points: amount 
      });
    }
    return res;
  } catch (error) {
    console.error("[Points] claimQuestPoints error:", error);
    return { 
      success: false, 
      message: "خطأ في المطالبة بنقاط المهمة",
      error: error instanceof Error ? error : new Error(String(error))
    };
  }
}

/**
 * المطالبة بنقاط إكمال سورة (مرة واحدة فقط لكل سورة)
 * @param surahId - رقم السورة
 * @param amount - عدد النقاط (الافتراضي: 10)
 * @returns نتيجة العملية
 */
export async function claimSurahCompletionPoints(
  surahId: number, 
  amount: number = 10
): Promise<PointUpdateResult> {
  await initFirebase();
  const user = auth?.currentUser;
  if (!user || !db) {
    return { success: false, message: "يجب تسجيل الدخول أولاً" };
  }

  try {
    const completionRef = doc(db, "users", user.uid, "completed_surahs", surahId.toString());
    const snap = await getDoc(completionRef);
    
    if (snap.exists()) {
      console.log(`[Points] Surah ${surahId} already claimed.`);
      return { success: false, message: "تم الحصول على نقاط هذه السورة مسبقاً" };
    }

    const res = await addPoints("listen", amount);
    if (res.success) {
      await setDoc(completionRef, {
        surahId,
        completedAt: serverTimestamp(),
        points: amount
      });
      await updateDoc(doc(db, "users", user.uid), {
        completedSurahsCount: increment(1)
      });
      checkAndAwardBadges(user.uid).catch(console.error);
    }
    return res;
  } catch (error) {
    console.error("[Points] claimSurahCompletionPoints error:", error);
    return { 
      success: false, 
      message: "خطأ في منح نقاط إكمال السورة",
      error: error instanceof Error ? error : new Error(String(error))
    };
  }
}

/**
 * زيادة عداد رندر الفيديوهات
 * @returns نتيجة العملية
 */
export async function incrementVideoRenderCount(): Promise<PointUpdateResult> {
  await initFirebase();
  const user = auth?.currentUser;
  if (!user || !db) {
    return { success: false, message: "يجب تسجيل الدخول أولاً" };
  }
  
  try {
    await updateDoc(doc(db, "users", user.uid), {
      videoRendersCount: increment(1),
      lastRenderedAt: serverTimestamp()
    });
    
    // Async check for badges
    checkAndAwardBadges(user.uid).catch(console.error);
    
    return { success: true };
  } catch (error) {
    console.error("[Points] incrementVideoRenderCount error:", error);
    return { 
      success: false, 
      message: "خطأ في تحديث عداد الفيديوهات",
      error: error instanceof Error ? error : new Error(String(error))
    };
  }
}