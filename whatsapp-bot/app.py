import os
import re
import hmac
import hashlib
import asyncio
from typing import Optional
from fastapi import FastAPI, BackgroundTasks, Depends, Header, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from whatsapp_bot import send_whatsapp_otp, generate_qr_only

app = FastAPI()

_DEFAULT_ORIGINS = "https://yaqeenalquran.online,https://yaqeen-app.vercel.app,http://localhost:3000"
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get("WHATSAPP_BOT_CORS_ORIGINS", _DEFAULT_ORIGINS).split(",")
    if o.strip() and o.strip() != "*"
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "x-api-key", "Authorization"],
)

PHONE_RE = re.compile(r"^\d{7,15}$")
_qr_task: Optional[asyncio.Task] = None


def verify_api_key(
    x_api_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
) -> None:
    expected = os.environ.get("WHATSAPP_BOT_API_KEY", "").strip()
    if not expected:
        raise HTTPException(status_code=503, detail="WHATSAPP_BOT_API_KEY is not configured")

    bearer = ""
    if authorization and authorization.startswith("Bearer "):
        bearer = authorization[7:].strip()
    provided = (x_api_key or "").strip() or bearer
    if not provided:
        raise HTTPException(status_code=401, detail="Unauthorized")

    expected_hash = hashlib.sha256(expected.encode("utf-8")).digest()
    provided_hash = hashlib.sha256(provided.encode("utf-8")).digest()
    if not hmac.compare_digest(provided_hash, expected_hash):
        raise HTTPException(status_code=401, detail="Unauthorized")


class SendWhatsAppPayload(BaseModel):
    phone_number: str
    otp_code: str
    reason: str = "التحقق من الحساب"


@app.get("/", response_class=HTMLResponse)
def home():
    return "<h3>🚀 سيرفر واتساب القرآن الكريم (وضع الساعي) يعمل بنجاح</h3>"


@app.post("/send-otp", dependencies=[Depends(verify_api_key)])
def request_otp(payload: SendWhatsAppPayload, background_tasks: BackgroundTasks):
    phone = payload.phone_number.strip()
    if not PHONE_RE.fullmatch(phone):
        raise HTTPException(status_code=400, detail="Invalid phone_number: must be 7 to 15 digits only")
    if not payload.otp_code.strip():
        raise HTTPException(status_code=400, detail="otp_code is required")

    background_tasks.add_task(
        send_whatsapp_otp,
        phone,
        payload.otp_code.strip(),
        payload.reason,
    )
    return {"status": "dispatched_to_bot", "message": "تم تمرير الكود للبوت للإرسال"}


@app.get("/show-qr", dependencies=[Depends(verify_api_key)])
def show_qr():
    if os.path.exists("qr_code.png"):
        return FileResponse("qr_code.png")
    return HTMLResponse("<h3>لا يوجد QR حالياً. أرسل طلب POST /generate-qr لتوليد QR جديد.</h3>", status_code=404)


@app.post("/generate-qr", dependencies=[Depends(verify_api_key)])
async def trigger_qr():
    """Generate a fresh QR code and keep the browser session open while awaiting scan."""
    global _qr_task
    if _qr_task and not _qr_task.done():
        _qr_task.cancel()
    if os.path.exists("qr_code.png"):
        os.remove("qr_code.png")
    _qr_task = asyncio.create_task(generate_qr_only())
    return {"status": "generating_qr", "message": "جاري توليد QR، افتح /show-qr بعد 20 ثانية"}
