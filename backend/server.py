from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import logging
import secrets as pysecrets
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import bcrypt
import jwt as pyjwt
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, status
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict


# ------------------------------------------------------------
# Setup
# ------------------------------------------------------------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"
ACCESS_TTL_MIN = 60 * 12  # 12 hours
REFRESH_TTL_DAYS = 7

app = FastAPI(title="Performans Değerlendirme Sistemi")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("performans")


# ------------------------------------------------------------
# Helpers
# ------------------------------------------------------------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TTL_MIN),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "type": "refresh",
        "exp": datetime.now(timezone.utc) + timedelta(days=REFRESH_TTL_DAYS),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none",
                        max_age=ACCESS_TTL_MIN * 60, path="/")
    response.set_cookie("refresh_token", refresh, httponly=True, secure=True, samesite="none",
                        max_age=REFRESH_TTL_DAYS * 86400, path="/")


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Yetkilendirme yok")
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Geçersiz token tipi")
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token süresi doldu")
    except pyjwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Geçersiz token")
    user = await db.users.find_one({"id": payload["sub"]}, {"password_hash": 0, "_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Kullanıcı bulunamadı")
    return user


def require_ik(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "IK":
        raise HTTPException(status_code=403, detail="Bu işlem için İK yetkisi gerekli")
    return user


# ------------------------------------------------------------
# Models
# ------------------------------------------------------------
class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    new_password: str


class UserOut(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    email: EmailStr
    name: str
    role: Literal["IK", "YONETICI"]


class UserCreateIn(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: Literal["IK", "YONETICI"] = "YONETICI"


class UserUpdateIn(BaseModel):
    name: Optional[str] = None
    password: Optional[str] = None
    role: Optional[Literal["IK", "YONETICI"]] = None


class DepartmentIn(BaseModel):
    name: str


class CollarIn(BaseModel):
    name: str


class PersonnelIn(BaseModel):
    sicil_no: str
    ad_soyad: str
    mudurluk: str
    yaka: str
    yonetici_email: Optional[str] = ""


class PersonnelBulkIn(BaseModel):
    rows: List[PersonnelIn]


class CriterionItem(BaseModel):
    name: str
    weight: float  # percent 0-100


class CriteriaSetIn(BaseModel):
    yaka: str
    type: Literal["yonetici", "ik"]
    criteria: List[CriterionItem]
    year: int


class ScoreItem(BaseModel):
    name: str
    weight: float
    score: float  # 1-5


class EvaluationIn(BaseModel):
    personel_id: str
    year: int
    type: Literal["yonetici", "ik"]
    scores: List[ScoreItem]
    comment: str = ""


class SettingsIn(BaseModel):
    yonetici_weight: float
    ik_weight: float
    active_year: int
    low_performance_threshold: float = 60.0


# ------------------------------------------------------------
# Auth endpoints
# ------------------------------------------------------------
@api.post("/auth/login")
async def login(payload: LoginIn, response: Response):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="E-posta veya şifre hatalı")
    access = create_access_token(user["id"], user["email"], user["role"])
    refresh = create_refresh_token(user["id"])
    set_auth_cookies(response, access, refresh)
    return {
        "id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"],
        "access_token": access,
    }


@api.post("/auth/logout")
async def logout(response: Response, _: dict = Depends(get_current_user)):
    clear_auth_cookies(response)
    return {"ok": True}


@api.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(get_current_user)):
    return UserOut(**user)


@api.post("/auth/forgot-password")
async def forgot_password(payload: ForgotIn):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    # Always return success (no user enumeration). Log token if user exists.
    if user:
        token = pysecrets.token_urlsafe(32)
        await db.password_reset_tokens.insert_one({
            "token": token,
            "user_id": user["id"],
            "expires_at": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
            "used": False,
            "created_at": now_iso(),
        })
        logger.info("PASSWORD RESET TOKEN for %s => %s", email, token)
        return {"ok": True, "reset_token": token}  # dev mode: return token
    return {"ok": True}


@api.post("/auth/reset-password")
async def reset_password(payload: ResetIn):
    doc = await db.password_reset_tokens.find_one({"token": payload.token, "used": False})
    if not doc:
        raise HTTPException(status_code=400, detail="Geçersiz veya kullanılmış token")
    if datetime.fromisoformat(doc["expires_at"]) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Token süresi doldu")
    hashed = hash_password(payload.new_password)
    await db.users.update_one({"id": doc["user_id"]}, {"$set": {"password_hash": hashed}})
    await db.password_reset_tokens.update_one({"_id": doc["_id"]}, {"$set": {"used": True}})
    return {"ok": True}


# ------------------------------------------------------------
# Users management (IK only)
# ------------------------------------------------------------
@api.get("/users")
async def list_users(_: dict = Depends(require_ik)):
    users = await db.users.find({}, {"password_hash": 0, "_id": 0}).to_list(5000)
    return users


@api.post("/users")
async def create_user(payload: UserCreateIn, _: dict = Depends(require_ik)):
    email = payload.email.lower().strip()
    exists = await db.users.find_one({"email": email})
    if exists:
        raise HTTPException(status_code=400, detail="Bu e-posta zaten kayıtlı")
    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "password_hash": hash_password(payload.password),
        "name": payload.name,
        "role": payload.role,
        "created_at": now_iso(),
    }
    await db.users.insert_one(user)
    return {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"]}


@api.patch("/users/{user_id}")
async def update_user(user_id: str, payload: UserUpdateIn, _: dict = Depends(require_ik)):
    updates = {}
    if payload.name is not None: updates["name"] = payload.name
    if payload.role is not None: updates["role"] = payload.role
    if payload.password: updates["password_hash"] = hash_password(payload.password)
    if not updates:
        return {"ok": True}
    res = await db.users.update_one({"id": user_id}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    return {"ok": True}


@api.delete("/users/{user_id}")
async def delete_user(user_id: str, current: dict = Depends(require_ik)):
    if current["id"] == user_id:
        raise HTTPException(status_code=400, detail="Kendi hesabınızı silemezsiniz")
    await db.users.delete_one({"id": user_id})
    return {"ok": True}


# ------------------------------------------------------------
# Departments & Collars
# ------------------------------------------------------------
@api.get("/departments")
async def list_departments(_: dict = Depends(get_current_user)):
    return await db.departments.find({}, {"_id": 0}).sort("name", 1).to_list(1000)


@api.post("/departments")
async def create_department(payload: DepartmentIn, _: dict = Depends(require_ik)):
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="İsim boş olamaz")
    existing = await db.departments.find_one({"name": name})
    if existing:
        raise HTTPException(status_code=400, detail="Bu müdürlük zaten var")
    doc = {"id": str(uuid.uuid4()), "name": name, "created_at": now_iso()}
    await db.departments.insert_one(doc)
    return {"id": doc["id"], "name": doc["name"], "created_at": doc["created_at"]}


@api.delete("/departments/{dep_id}")
async def delete_department(dep_id: str, _: dict = Depends(require_ik)):
    await db.departments.delete_one({"id": dep_id})
    return {"ok": True}


@api.get("/collars")
async def list_collars(_: dict = Depends(get_current_user)):
    return await db.collars.find({}, {"_id": 0}).sort("name", 1).to_list(100)


@api.post("/collars")
async def create_collar(payload: CollarIn, _: dict = Depends(require_ik)):
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="İsim boş olamaz")
    if await db.collars.find_one({"name": name}):
        raise HTTPException(status_code=400, detail="Bu yaka zaten var")
    doc = {"id": str(uuid.uuid4()), "name": name, "created_at": now_iso()}
    await db.collars.insert_one(doc)
    return {"id": doc["id"], "name": doc["name"], "created_at": doc["created_at"]}


@api.delete("/collars/{col_id}")
async def delete_collar(col_id: str, _: dict = Depends(require_ik)):
    await db.collars.delete_one({"id": col_id})
    return {"ok": True}


# ------------------------------------------------------------
# Settings
# ------------------------------------------------------------
async def get_settings_doc() -> dict:
    s = await db.settings.find_one({"id": "singleton"}, {"_id": 0})
    if not s:
        default = {
            "id": "singleton",
            "yonetici_weight": 0.70,
            "ik_weight": 0.30,
            "active_year": datetime.now().year,
            "low_performance_threshold": 60.0,
        }
        await db.settings.insert_one(dict(default))
        return default
    return s


@api.get("/settings")
async def get_settings(_: dict = Depends(get_current_user)):
    return await get_settings_doc()


@api.put("/settings")
async def put_settings(payload: SettingsIn, _: dict = Depends(require_ik)):
    total = payload.yonetici_weight + payload.ik_weight
    if abs(total - 1.0) > 0.001:
        raise HTTPException(status_code=400, detail="Yönetici + İK ağırlığı toplamı 1.0 olmalı")
    await db.settings.update_one(
        {"id": "singleton"},
        {"$set": {
            "yonetici_weight": payload.yonetici_weight,
            "ik_weight": payload.ik_weight,
            "active_year": payload.active_year,
            "low_performance_threshold": payload.low_performance_threshold,
        }},
        upsert=True,
    )
    return await get_settings_doc()


# ------------------------------------------------------------
# Personnel
# ------------------------------------------------------------
@api.get("/personnel")
async def list_personnel(
    q: Optional[str] = None,
    mudurluk: Optional[str] = None,
    yaka: Optional[str] = None,
    user: dict = Depends(get_current_user),
):
    query: dict = {}
    if q:
        query["$or"] = [
            {"sicil_no": {"$regex": q, "$options": "i"}},
            {"ad_soyad": {"$regex": q, "$options": "i"}},
        ]
    if mudurluk:
        query["mudurluk"] = mudurluk
    if yaka:
        query["yaka"] = yaka
    if user["role"] == "YONETICI":
        query["yonetici_email"] = user["email"]
    rows = await db.personnel.find(query, {"_id": 0}).sort("ad_soyad", 1).to_list(3500)
    return rows


@api.get("/personnel/{personel_id}")
async def get_personnel(personel_id: str, user: dict = Depends(get_current_user)):
    p = await db.personnel.find_one({"id": personel_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Personel bulunamadı")
    if user["role"] == "YONETICI" and p.get("yonetici_email") != user["email"]:
        raise HTTPException(status_code=403, detail="Bu personele erişim yok")
    return p


@api.post("/personnel")
async def create_personnel(payload: PersonnelIn, _: dict = Depends(require_ik)):
    if await db.personnel.find_one({"sicil_no": payload.sicil_no}):
        raise HTTPException(status_code=400, detail=f"Sicil No {payload.sicil_no} zaten var")
    doc = payload.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["yonetici_email"] = (doc.get("yonetici_email") or "").lower().strip()
    doc["created_at"] = now_iso()
    await db.personnel.insert_one(dict(doc))
    return {k: v for k, v in doc.items() if k != "_id"}


@api.patch("/personnel/{personel_id}")
async def update_personnel(personel_id: str, payload: PersonnelIn, _: dict = Depends(require_ik)):
    updates = payload.model_dump()
    updates["yonetici_email"] = (updates.get("yonetici_email") or "").lower().strip()
    res = await db.personnel.update_one({"id": personel_id}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Personel bulunamadı")
    return {"ok": True}


@api.delete("/personnel/{personel_id}")
async def delete_personnel(personel_id: str, _: dict = Depends(require_ik)):
    await db.personnel.delete_one({"id": personel_id})
    return {"ok": True}


@api.post("/personnel/bulk")
async def bulk_upsert_personnel(payload: PersonnelBulkIn, _: dict = Depends(require_ik)):
    inserted = 0
    updated = 0
    errors = []
    for i, row in enumerate(payload.rows):
        try:
            existing = await db.personnel.find_one({"sicil_no": row.sicil_no})
            data = row.model_dump()
            data["yonetici_email"] = (data.get("yonetici_email") or "").lower().strip()
            if existing:
                await db.personnel.update_one({"sicil_no": row.sicil_no}, {"$set": data})
                updated += 1
            else:
                data["id"] = str(uuid.uuid4())
                data["created_at"] = now_iso()
                await db.personnel.insert_one(data)
                inserted += 1
        except Exception as e:
            errors.append({"row": i, "error": str(e)})
    return {"inserted": inserted, "updated": updated, "errors": errors}


# ------------------------------------------------------------
# Criteria
# ------------------------------------------------------------
@api.get("/criteria")
async def list_criteria(
    type: Optional[Literal["yonetici", "ik"]] = None,
    yaka: Optional[str] = None,
    year: Optional[int] = None,
    _: dict = Depends(get_current_user),
):
    query: dict = {}
    if type: query["type"] = type
    if yaka: query["yaka"] = yaka
    if year: query["year"] = year
    return await db.criteria.find(query, {"_id": 0}).to_list(500)


@api.put("/criteria")
async def upsert_criteria(payload: CriteriaSetIn, _: dict = Depends(require_ik)):
    total = sum(c.weight for c in payload.criteria)
    # Warn but do not block (Excel behavior). We store even if != 100.
    doc = payload.model_dump()
    doc["updated_at"] = now_iso()
    key = {"yaka": payload.yaka, "type": payload.type, "year": payload.year}
    existing = await db.criteria.find_one(key)
    if existing:
        await db.criteria.update_one(key, {"$set": doc})
    else:
        doc["id"] = str(uuid.uuid4())
        doc["created_at"] = now_iso()
        await db.criteria.insert_one(doc)
    return {"ok": True, "total_weight": total}


# ------------------------------------------------------------
# Evaluations
# ------------------------------------------------------------
def calc_weighted_score(scores: List[dict]) -> float:
    """Score is 1-5, weight is % (0-100). Result normalized to 0-100 scale."""
    if not scores: return 0.0
    total_w = sum(s["weight"] for s in scores)
    if total_w <= 0: return 0.0
    # Convert 1-5 to 0-100: score * 20
    weighted = sum((s["score"] * 20) * (s["weight"] / total_w) for s in scores)
    return round(weighted, 2)


@api.post("/evaluations")
async def upsert_evaluation(payload: EvaluationIn, user: dict = Depends(get_current_user)):
    # Role check
    if payload.type == "yonetici" and user["role"] not in ("YONETICI", "IK"):
        raise HTTPException(status_code=403, detail="Yetki yok")
    if payload.type == "ik" and user["role"] != "IK":
        raise HTTPException(status_code=403, detail="Sadece İK doldurabilir")

    personel = await db.personnel.find_one({"id": payload.personel_id}, {"_id": 0})
    if not personel:
        raise HTTPException(status_code=404, detail="Personel bulunamadı")

    if payload.type == "yonetici" and user["role"] == "YONETICI":
        if personel.get("yonetici_email") != user["email"]:
            raise HTTPException(status_code=403, detail="Bu personel sizin ekibinizde değil")

    scores_data = [s.model_dump() for s in payload.scores]
    weighted = calc_weighted_score(scores_data)

    key = {"personel_id": payload.personel_id, "year": payload.year, "type": payload.type}
    existing = await db.evaluations.find_one(key)
    doc = {
        **key,
        "scores": scores_data,
        "comment": payload.comment,
        "weighted_score": weighted,
        "evaluator_email": user["email"],
        "evaluator_name": user["name"],
        "updated_at": now_iso(),
    }
    if existing:
        await db.evaluations.update_one(key, {"$set": doc})
    else:
        doc["id"] = str(uuid.uuid4())
        doc["created_at"] = now_iso()
        await db.evaluations.insert_one(doc)
    return {"ok": True, "weighted_score": weighted}


@api.get("/evaluations")
async def list_evaluations(
    personel_id: Optional[str] = None,
    year: Optional[int] = None,
    type: Optional[Literal["yonetici", "ik"]] = None,
    user: dict = Depends(get_current_user),
):
    query: dict = {}
    if personel_id: query["personel_id"] = personel_id
    if year: query["year"] = year
    if type: query["type"] = type
    evals = await db.evaluations.find(query, {"_id": 0}).to_list(10000)
    return evals


@api.get("/personnel/{personel_id}/card")
async def performance_card(personel_id: str, year: Optional[int] = None, user: dict = Depends(get_current_user)):
    personel = await db.personnel.find_one({"id": personel_id}, {"_id": 0})
    if not personel:
        raise HTTPException(status_code=404, detail="Personel bulunamadı")
    if user["role"] == "YONETICI" and personel.get("yonetici_email") != user["email"]:
        raise HTTPException(status_code=403, detail="Erişim yok")
    settings = await get_settings_doc()
    y = year or settings["active_year"]
    yonetici_eval = await db.evaluations.find_one(
        {"personel_id": personel_id, "year": y, "type": "yonetici"}, {"_id": 0}
    )
    ik_eval = await db.evaluations.find_one(
        {"personel_id": personel_id, "year": y, "type": "ik"}, {"_id": 0}
    )
    final = None
    if yonetici_eval and ik_eval:
        final = round(
            yonetici_eval["weighted_score"] * settings["yonetici_weight"] +
            ik_eval["weighted_score"] * settings["ik_weight"], 2)
    return {
        "personel": personel,
        "year": y,
        "settings": settings,
        "yonetici_eval": yonetici_eval,
        "ik_eval": ik_eval,
        "final_score": final,
    }


@api.get("/personnel/{personel_id}/yearly")
async def yearly_comparison(personel_id: str, user: dict = Depends(get_current_user)):
    personel = await db.personnel.find_one({"id": personel_id}, {"_id": 0})
    if not personel:
        raise HTTPException(status_code=404, detail="Personel bulunamadı")
    if user["role"] == "YONETICI" and personel.get("yonetici_email") != user["email"]:
        raise HTTPException(status_code=403, detail="Erişim yok")
    settings = await get_settings_doc()
    evals = await db.evaluations.find({"personel_id": personel_id}, {"_id": 0}).to_list(1000)
    by_year: dict = {}
    for e in evals:
        by_year.setdefault(e["year"], {})[e["type"]] = e
    result = []
    for y, pair in sorted(by_year.items()):
        yn = pair.get("yonetici")
        ik = pair.get("ik")
        final = None
        if yn and ik:
            final = round(
                yn["weighted_score"] * settings["yonetici_weight"] +
                ik["weighted_score"] * settings["ik_weight"], 2)
        result.append({
            "year": y,
            "yonetici_score": yn["weighted_score"] if yn else None,
            "ik_score": ik["weighted_score"] if ik else None,
            "final_score": final,
        })
    return {"personel": personel, "history": result}


# ------------------------------------------------------------
# Dashboard
# ------------------------------------------------------------
@api.get("/dashboard")
async def dashboard(year: Optional[int] = None, _: dict = Depends(require_ik)):
    settings = await get_settings_doc()
    y = year or settings["active_year"]

    personnel = await db.personnel.find({}, {"_id": 0}).to_list(3500)
    evals = await db.evaluations.find({"year": y}, {"_id": 0}).to_list(20000)

    # Build final scores per personel
    by_personel: dict = {}
    for e in evals:
        by_personel.setdefault(e["personel_id"], {})[e["type"]] = e

    dep_scores: dict = {}
    yaka_scores: dict = {}
    low_perf = []
    yonetici_done = 0
    ik_done = 0
    both_done = 0
    finals = []

    for p in personnel:
        pair = by_personel.get(p["id"], {})
        if pair.get("yonetici"): yonetici_done += 1
        if pair.get("ik"): ik_done += 1
        if pair.get("yonetici") and pair.get("ik"):
            both_done += 1
            f = round(pair["yonetici"]["weighted_score"] * settings["yonetici_weight"] +
                      pair["ik"]["weighted_score"] * settings["ik_weight"], 2)
            finals.append({"personel_id": p["id"], "ad_soyad": p["ad_soyad"], "sicil_no": p["sicil_no"],
                           "mudurluk": p["mudurluk"], "yaka": p["yaka"], "final": f})
            dep_scores.setdefault(p["mudurluk"], []).append(f)
            yaka_scores.setdefault(p["yaka"], []).append(f)
            if f < settings["low_performance_threshold"]:
                low_perf.append({"sicil_no": p["sicil_no"], "ad_soyad": p["ad_soyad"],
                                 "mudurluk": p["mudurluk"], "yaka": p["yaka"], "final": f})

    dep_avg = [{"mudurluk": k, "avg": round(sum(v)/len(v), 2), "count": len(v)} for k, v in dep_scores.items()]
    yaka_avg = [{"yaka": k, "avg": round(sum(v)/len(v), 2), "count": len(v)} for k, v in yaka_scores.items()]

    total = len(personnel) or 1
    return {
        "year": y,
        "total_personnel": len(personnel),
        "yonetici_done": yonetici_done,
        "ik_done": ik_done,
        "both_done": both_done,
        "yonetici_completion": round(yonetici_done / total * 100, 1),
        "ik_completion": round(ik_done / total * 100, 1),
        "both_completion": round(both_done / total * 100, 1),
        "dep_avg": sorted(dep_avg, key=lambda x: -x["avg"]),
        "yaka_avg": sorted(yaka_avg, key=lambda x: -x["avg"]),
        "low_performance": sorted(low_perf, key=lambda x: x["final"]),
        "finals": finals,
        "threshold": settings["low_performance_threshold"],
    }


# ------------------------------------------------------------
# Health
# ------------------------------------------------------------
@api.get("/")
async def root():
    return {"service": "Performans Değerlendirme Sistemi", "status": "ok"}


# ------------------------------------------------------------
# Seeding
# ------------------------------------------------------------
DEFAULT_COLLARS = ["Beyaz Yaka", "Mavi Yaka", "Gri Yaka", "Memur", "Yönetici"]

DEFAULT_MANAGER_CRITERIA = {
    "Beyaz Yaka": [
        {"name": "İş Kalitesi", "weight": 25},
        {"name": "Verimlilik ve İş Bitirme", "weight": 25},
        {"name": "Ekip Çalışması", "weight": 20},
        {"name": "İnisiyatif Alma", "weight": 15},
        {"name": "İletişim Becerisi", "weight": 15},
    ],
    "Mavi Yaka": [
        {"name": "İş Güvenliği Kurallarına Uyum", "weight": 25},
        {"name": "İş Kalitesi", "weight": 25},
        {"name": "Verimlilik", "weight": 25},
        {"name": "Ekip Çalışması", "weight": 15},
        {"name": "Ekipman Kullanımı", "weight": 10},
    ],
    "Gri Yaka": [
        {"name": "İş Kalitesi", "weight": 30},
        {"name": "Verimlilik", "weight": 25},
        {"name": "Ekip Çalışması", "weight": 20},
        {"name": "Sorumluluk Bilinci", "weight": 15},
        {"name": "İletişim", "weight": 10},
    ],
    "Memur": [
        {"name": "İş Bilgisi", "weight": 25},
        {"name": "İş Kalitesi", "weight": 25},
        {"name": "Zaman Yönetimi", "weight": 20},
        {"name": "İletişim", "weight": 15},
        {"name": "Kurumsal Değerlere Bağlılık", "weight": 15},
    ],
    "Yönetici": [
        {"name": "Stratejik Düşünme", "weight": 25},
        {"name": "Liderlik", "weight": 25},
        {"name": "Karar Verme", "weight": 20},
        {"name": "Ekip Yönetimi", "weight": 20},
        {"name": "Sonuç Odaklılık", "weight": 10},
    ],
}

DEFAULT_HR_CRITERIA_BASE = [
    {"name": "Devamsızlık", "weight": 30},
    {"name": "Disiplin", "weight": 30},
    {"name": "Eğitim Katılımı", "weight": 20},
    {"name": "Kurum Kültürüne Uyum", "weight": 20},
]

SAMPLE_DEPARTMENTS = ["Üretim Müdürlüğü", "İnsan Kaynakları Müdürlüğü"]

SAMPLE_PERSONNEL = [
    {"sicil_no": "1001", "ad_soyad": "Ahmet Yıldız", "mudurluk": "Üretim Müdürlüğü", "yaka": "Mavi Yaka", "yonetici_email": "yonetici@sirket.com"},
    {"sicil_no": "1002", "ad_soyad": "Elif Kaya", "mudurluk": "Üretim Müdürlüğü", "yaka": "Beyaz Yaka", "yonetici_email": "yonetici@sirket.com"},
    {"sicil_no": "1003", "ad_soyad": "Mustafa Aydın", "mudurluk": "Üretim Müdürlüğü", "yaka": "Gri Yaka", "yonetici_email": "yonetici@sirket.com"},
    {"sicil_no": "1004", "ad_soyad": "Zeynep Şahin", "mudurluk": "Üretim Müdürlüğü", "yaka": "Memur", "yonetici_email": "yonetici@sirket.com"},
    {"sicil_no": "2001", "ad_soyad": "Fatma Demir", "mudurluk": "İnsan Kaynakları Müdürlüğü", "yaka": "Beyaz Yaka", "yonetici_email": "yonetici@sirket.com"},
    {"sicil_no": "2002", "ad_soyad": "Ali Çelik", "mudurluk": "İnsan Kaynakları Müdürlüğü", "yaka": "Memur", "yonetici_email": "yonetici@sirket.com"},
    {"sicil_no": "2003", "ad_soyad": "Hüseyin Öztürk", "mudurluk": "İnsan Kaynakları Müdürlüğü", "yaka": "Yönetici", "yonetici_email": ""},
    {"sicil_no": "2004", "ad_soyad": "Merve Aslan", "mudurluk": "İnsan Kaynakları Müdürlüğü", "yaka": "Beyaz Yaka", "yonetici_email": "yonetici@sirket.com"},
]


async def seed_admin():
    email = os.environ["ADMIN_EMAIL"].lower().strip()
    password = os.environ["ADMIN_PASSWORD"]
    name = os.environ.get("ADMIN_NAME", "İK Yöneticisi")
    existing = await db.users.find_one({"email": email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": email,
            "password_hash": hash_password(password),
            "name": name,
            "role": "IK",
            "created_at": now_iso(),
        })
        logger.info("Admin (İK) seeded: %s", email)
    else:
        # keep password in sync with .env for dev seeding
        if not verify_password(password, existing["password_hash"]):
            await db.users.update_one(
                {"email": email},
                {"$set": {"password_hash": hash_password(password), "name": name, "role": "IK"}},
            )


async def seed_sample_manager():
    email = "yonetici@sirket.com"
    existing = await db.users.find_one({"email": email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": email,
            "password_hash": hash_password("Yonetici12345!"),
            "name": "Mehmet Demir",
            "role": "YONETICI",
            "created_at": now_iso(),
        })
        logger.info("Sample manager seeded: %s", email)


async def seed_defaults():
    # Collars
    for c in DEFAULT_COLLARS:
        if not await db.collars.find_one({"name": c}):
            await db.collars.insert_one({"id": str(uuid.uuid4()), "name": c, "created_at": now_iso()})
    # Departments
    for d in SAMPLE_DEPARTMENTS:
        if not await db.departments.find_one({"name": d}):
            await db.departments.insert_one({"id": str(uuid.uuid4()), "name": d, "created_at": now_iso()})
    # Settings
    await get_settings_doc()
    # Personnel
    if await db.personnel.count_documents({}) == 0:
        for p in SAMPLE_PERSONNEL:
            await db.personnel.insert_one({**p, "id": str(uuid.uuid4()), "created_at": now_iso()})
    # Criteria for current year (both types)
    year = (await get_settings_doc())["active_year"]
    for yaka, items in DEFAULT_MANAGER_CRITERIA.items():
        key = {"yaka": yaka, "type": "yonetici", "year": year}
        if not await db.criteria.find_one(key):
            await db.criteria.insert_one({
                **key, "id": str(uuid.uuid4()), "criteria": items,
                "created_at": now_iso(),
            })
    for yaka in DEFAULT_MANAGER_CRITERIA.keys():
        key = {"yaka": yaka, "type": "ik", "year": year}
        if not await db.criteria.find_one(key):
            await db.criteria.insert_one({
                **key, "id": str(uuid.uuid4()), "criteria": list(DEFAULT_HR_CRITERIA_BASE),
                "created_at": now_iso(),
            })


@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.personnel.create_index("sicil_no", unique=True)
    await db.criteria.create_index([("yaka", 1), ("type", 1), ("year", 1)], unique=True)
    await db.evaluations.create_index([("personel_id", 1), ("year", 1), ("type", 1)], unique=True)
    await seed_admin()
    await seed_sample_manager()
    await seed_defaults()
    logger.info("Startup complete")


@app.on_event("shutdown")
async def on_shutdown():
    client.close()


# Include router
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
