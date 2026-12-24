import crypto from "crypto";
import { API_KEY } from "../config.js";

export function requireApiKey(req, res, next) {
  if (!API_KEY) return next(); // مفتاح مش مفعّل -> السيرفر مفتوح (بيئة تطوير فقط)
  const provided = typeof req.headers["x-api-key"] === "string" ? req.headers["x-api-key"] : "";
  if (!provided) return res.status(401).json({ error: "مفتاح API مفقود أو غير صحيح" });
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(API_KEY).digest();
  if (crypto.timingSafeEqual(a, b)) return next();
  return res.status(401).json({ error: "مفتاح API مفقود أو غير صحيح" });
}
