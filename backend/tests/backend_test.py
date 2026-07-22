"""
Backend API tests for Performans Değerlendirme Sistemi.
Runs against the public backend URL from frontend/.env.
"""
import os
import uuid
import pytest
import requests
from datetime import datetime

# Read BASE_URL from frontend env (public URL)
def _read_backend_url():
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL"):
                return line.split("=", 1)[1].strip().rstrip("/")
    raise RuntimeError("REACT_APP_BACKEND_URL not found")


BASE_URL = _read_backend_url()
API = f"{BASE_URL}/api"

IK_EMAIL = "okanozdemir@nilufer.bel.tr"
IK_PASSWORD = "123456"
MGR_EMAIL = "yonetici@sirket.com"
MGR_PASSWORD = "Yonetici12345!"

CURRENT_YEAR = datetime.now().year


# ---------------- Fixtures ----------------
@pytest.fixture(scope="session")
def ik_token():
    r = requests.post(f"{API}/auth/login", json={"email": IK_EMAIL, "password": IK_PASSWORD})
    assert r.status_code == 200, f"IK login failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["role"] == "IK"
    assert data["access_token"]
    return data["access_token"]


@pytest.fixture(scope="session")
def mgr_token():
    r = requests.post(f"{API}/auth/login", json={"email": MGR_EMAIL, "password": MGR_PASSWORD})
    assert r.status_code == 200, f"Manager login failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["role"] == "YONETICI"
    return data["access_token"]


def h(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# ---------------- Health ----------------
class TestHealth:
    def test_root(self):
        r = requests.get(f"{API}/")
        assert r.status_code == 200
        assert r.json().get("status") == "ok"


# ---------------- Auth ----------------
class TestAuth:
    def test_ik_login_success(self):
        r = requests.post(f"{API}/auth/login", json={"email": IK_EMAIL, "password": IK_PASSWORD})
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == IK_EMAIL
        assert d["role"] == "IK"
        assert isinstance(d["access_token"], str) and len(d["access_token"]) > 20
        # cookie should be set
        assert "access_token" in r.cookies

    def test_manager_login_success(self):
        r = requests.post(f"{API}/auth/login", json={"email": MGR_EMAIL, "password": MGR_PASSWORD})
        assert r.status_code == 200
        d = r.json()
        assert d["role"] == "YONETICI"

    def test_wrong_password_401_turkish(self):
        r = requests.post(f"{API}/auth/login", json={"email": IK_EMAIL, "password": "wrong"})
        assert r.status_code == 401
        assert "hatalı" in r.json()["detail"].lower() or "hatali" in r.json()["detail"].lower()

    def test_me_via_cookie(self):
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"email": IK_EMAIL, "password": IK_PASSWORD})
        assert r.status_code == 200
        r2 = s.get(f"{API}/auth/me")
        assert r2.status_code == 200
        assert r2.json()["email"] == IK_EMAIL

    def test_me_via_bearer(self, ik_token):
        r = requests.get(f"{API}/auth/me", headers=h(ik_token))
        assert r.status_code == 200
        assert r.json()["role"] == "IK"

    def test_me_no_auth(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_forgot_and_reset_password(self):
        # Create a temp user first
        ik = requests.post(f"{API}/auth/login", json={"email": IK_EMAIL, "password": IK_PASSWORD}).json()["access_token"]
        temp_email = f"TEST_reset_{uuid.uuid4().hex[:6]}@example.com"
        create = requests.post(f"{API}/users", headers=h(ik), json={
            "email": temp_email, "password": "OldPass123!", "name": "Reset Test", "role": "YONETICI"
        })
        assert create.status_code == 200
        user_id = create.json()["id"]

        r = requests.post(f"{API}/auth/forgot-password", json={"email": temp_email})
        assert r.status_code == 200
        token = r.json().get("reset_token")
        assert token, f"reset_token missing: {r.text}"

        new_pw = "NewPass456!"
        r2 = requests.post(f"{API}/auth/reset-password", json={"token": token, "new_password": new_pw})
        assert r2.status_code == 200

        # login with new password
        r3 = requests.post(f"{API}/auth/login", json={"email": temp_email, "password": new_pw})
        assert r3.status_code == 200

        # cleanup
        requests.delete(f"{API}/users/{user_id}", headers=h(ik))


# ---------------- Personnel ----------------
class TestPersonnel:
    def test_ik_list_returns_seeded(self, ik_token):
        r = requests.get(f"{API}/personnel", headers=h(ik_token))
        assert r.status_code == 200
        rows = r.json()
        sicils = {p["sicil_no"] for p in rows}
        expected = {"1001", "1002", "1003", "1004", "2001", "2002", "2003", "2004"}
        assert expected.issubset(sicils), f"Missing seed personnel. Got: {sicils}"

    def test_manager_list_filtered(self, mgr_token):
        r = requests.get(f"{API}/personnel", headers=h(mgr_token))
        assert r.status_code == 200
        rows = r.json()
        # Manager should NOT see sicil 2003 (yonetici_email empty)
        sicils = {p["sicil_no"] for p in rows}
        assert "2003" not in sicils
        assert all(p["yonetici_email"] == MGR_EMAIL for p in rows)
        assert len(rows) >= 7

    def test_create_forbidden_for_manager(self, mgr_token):
        r = requests.post(f"{API}/personnel", headers=h(mgr_token), json={
            "sicil_no": "TEST_9999", "ad_soyad": "Test", "mudurluk": "X", "yaka": "Beyaz Yaka"
        })
        assert r.status_code == 403

    def test_crud_by_ik(self, ik_token):
        sicil = f"T{uuid.uuid4().hex[:6]}"
        payload = {"sicil_no": sicil, "ad_soyad": "TEST_Kişi", "mudurluk": "Üretim Müdürlüğü",
                   "yaka": "Beyaz Yaka", "yonetici_email": MGR_EMAIL}
        # CREATE
        c = requests.post(f"{API}/personnel", headers=h(ik_token), json=payload)
        assert c.status_code == 200
        pid = c.json()["id"]
        # GET
        g = requests.get(f"{API}/personnel/{pid}", headers=h(ik_token))
        assert g.status_code == 200
        assert g.json()["sicil_no"] == sicil
        # PATCH
        payload["ad_soyad"] = "TEST_Güncel"
        u = requests.patch(f"{API}/personnel/{pid}", headers=h(ik_token), json=payload)
        assert u.status_code == 200
        g2 = requests.get(f"{API}/personnel/{pid}", headers=h(ik_token))
        assert g2.json()["ad_soyad"] == "TEST_Güncel"
        # DELETE
        d = requests.delete(f"{API}/personnel/{pid}", headers=h(ik_token))
        assert d.status_code == 200
        g3 = requests.get(f"{API}/personnel/{pid}", headers=h(ik_token))
        assert g3.status_code == 404

    def test_bulk_upsert(self, ik_token):
        s1 = f"B{uuid.uuid4().hex[:6]}"
        s2 = f"B{uuid.uuid4().hex[:6]}"
        rows = [
            {"sicil_no": s1, "ad_soyad": "TEST_A", "mudurluk": "Üretim Müdürlüğü", "yaka": "Mavi Yaka", "yonetici_email": MGR_EMAIL},
            {"sicil_no": s2, "ad_soyad": "TEST_B", "mudurluk": "Üretim Müdürlüğü", "yaka": "Beyaz Yaka", "yonetici_email": MGR_EMAIL},
        ]
        r = requests.post(f"{API}/personnel/bulk", headers=h(ik_token), json={"rows": rows})
        assert r.status_code == 200
        d = r.json()
        assert d["inserted"] == 2
        # update one
        rows[0]["ad_soyad"] = "TEST_A_upd"
        r2 = requests.post(f"{API}/personnel/bulk", headers=h(ik_token), json={"rows": rows})
        d2 = r2.json()
        assert d2["updated"] == 2
        # cleanup
        for sicil in [s1, s2]:
            all_p = requests.get(f"{API}/personnel", headers=h(ik_token), params={"q": sicil}).json()
            for p in all_p:
                if p["sicil_no"] == sicil:
                    requests.delete(f"{API}/personnel/{p['id']}", headers=h(ik_token))


# ---------------- Departments & Collars ----------------
class TestDepartmentsCollars:
    def test_list_departments_both_roles(self, ik_token, mgr_token):
        for tok in [ik_token, mgr_token]:
            r = requests.get(f"{API}/departments", headers=h(tok))
            assert r.status_code == 200
            names = [d["name"] for d in r.json()]
            assert "Üretim Müdürlüğü" in names

    def test_ik_can_add_delete_department(self, ik_token):
        name = f"TEST_Dep_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/departments", headers=h(ik_token), json={"name": name})
        assert r.status_code == 200
        dep_id = r.json()["id"]
        r2 = requests.delete(f"{API}/departments/{dep_id}", headers=h(ik_token))
        assert r2.status_code == 200

    def test_manager_cannot_add_department(self, mgr_token):
        r = requests.post(f"{API}/departments", headers=h(mgr_token), json={"name": "TEST_x"})
        assert r.status_code == 403

    def test_collars_seeded(self, ik_token):
        r = requests.get(f"{API}/collars", headers=h(ik_token))
        assert r.status_code == 200
        names = [c["name"] for c in r.json()]
        for expected in ["Beyaz Yaka", "Mavi Yaka", "Gri Yaka", "Memur", "Yönetici"]:
            assert expected in names

    def test_ik_can_add_delete_collar(self, ik_token):
        name = f"TEST_Yaka_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/collars", headers=h(ik_token), json={"name": name})
        assert r.status_code == 200
        cid = r.json()["id"]
        r2 = requests.delete(f"{API}/collars/{cid}", headers=h(ik_token))
        assert r2.status_code == 200


# ---------------- Settings ----------------
class TestSettings:
    def test_get_settings(self, ik_token):
        r = requests.get(f"{API}/settings", headers=h(ik_token))
        assert r.status_code == 200
        s = r.json()
        assert abs(s["yonetici_weight"] + s["ik_weight"] - 1.0) < 0.001
        assert s["active_year"] == CURRENT_YEAR

    def test_put_settings_valid(self, ik_token):
        # Save current
        cur = requests.get(f"{API}/settings", headers=h(ik_token)).json()
        r = requests.put(f"{API}/settings", headers=h(ik_token), json={
            "yonetici_weight": 0.6, "ik_weight": 0.4,
            "active_year": cur["active_year"], "low_performance_threshold": 60.0
        })
        assert r.status_code == 200
        # Restore defaults
        requests.put(f"{API}/settings", headers=h(ik_token), json={
            "yonetici_weight": 0.70, "ik_weight": 0.30,
            "active_year": cur["active_year"],
            "low_performance_threshold": cur.get("low_performance_threshold", 60.0),
        })

    def test_put_settings_invalid_weights(self, ik_token):
        r = requests.put(f"{API}/settings", headers=h(ik_token), json={
            "yonetici_weight": 0.5, "ik_weight": 0.4,
            "active_year": CURRENT_YEAR, "low_performance_threshold": 60.0
        })
        assert r.status_code == 400


# ---------------- Criteria ----------------
class TestCriteria:
    def test_seeded_criteria(self, ik_token):
        r = requests.get(f"{API}/criteria", headers=h(ik_token), params={"year": CURRENT_YEAR})
        assert r.status_code == 200
        rows = r.json()
        # 5 yakas x 2 types = 10
        assert len(rows) >= 10
        # Yonetici for Beyaz Yaka
        b = [x for x in rows if x["yaka"] == "Beyaz Yaka" and x["type"] == "yonetici"]
        assert len(b) == 1
        assert sum(c["weight"] for c in b[0]["criteria"]) == 100

    def test_upsert_criteria(self, ik_token):
        # save custom
        r = requests.put(f"{API}/criteria", headers=h(ik_token), json={
            "yaka": "Beyaz Yaka", "type": "ik", "year": CURRENT_YEAR,
            "criteria": [
                {"name": "TEST_A", "weight": 60},
                {"name": "TEST_B", "weight": 40},
            ],
        })
        assert r.status_code == 200
        assert r.json()["total_weight"] == 100
        # allow != 100
        r2 = requests.put(f"{API}/criteria", headers=h(ik_token), json={
            "yaka": "Beyaz Yaka", "type": "ik", "year": CURRENT_YEAR,
            "criteria": [{"name": "TEST_X", "weight": 70}],
        })
        assert r2.status_code == 200
        assert r2.json()["total_weight"] == 70
        # restore default
        requests.put(f"{API}/criteria", headers=h(ik_token), json={
            "yaka": "Beyaz Yaka", "type": "ik", "year": CURRENT_YEAR,
            "criteria": [
                {"name": "Devamsızlık", "weight": 30},
                {"name": "Disiplin", "weight": 30},
                {"name": "Eğitim Katılımı", "weight": 20},
                {"name": "Kurum Kültürüne Uyum", "weight": 20},
            ],
        })


# ---------------- Evaluations & Cards ----------------
class TestEvaluations:
    def _get_personel(self, ik_token, sicil):
        rows = requests.get(f"{API}/personnel", headers=h(ik_token)).json()
        for p in rows:
            if p["sicil_no"] == sicil:
                return p
        return None

    def test_manager_evaluates_own_personnel(self, mgr_token, ik_token):
        p = self._get_personel(ik_token, "1001")
        assert p is not None
        # scores: 4,4,5,3,4 with weights matching seeded criteria (Mavi Yaka)
        payload = {
            "personel_id": p["id"], "year": CURRENT_YEAR, "type": "yonetici",
            "scores": [
                {"name": "İş Güvenliği Kurallarına Uyum", "weight": 25, "score": 5},
                {"name": "İş Kalitesi", "weight": 25, "score": 4},
                {"name": "Verimlilik", "weight": 25, "score": 4},
                {"name": "Ekip Çalışması", "weight": 15, "score": 3},
                {"name": "Ekipman Kullanımı", "weight": 10, "score": 4},
            ],
            "comment": "TEST manager eval",
        }
        r = requests.post(f"{API}/evaluations", headers=h(mgr_token), json=payload)
        assert r.status_code == 200, r.text
        ws = r.json()["weighted_score"]
        # manual calc: (5*25 + 4*25 + 4*25 + 3*15 + 4*10)*20/100 = (125+100+100+45+40)*20/100 = 410*20/100 = 82.0
        assert abs(ws - 82.0) < 0.01, f"weighted_score={ws}"

    def test_manager_cannot_evaluate_other(self, mgr_token, ik_token):
        # sicil 2003 has empty yonetici_email
        p = self._get_personel(ik_token, "2003")
        assert p is not None
        payload = {
            "personel_id": p["id"], "year": CURRENT_YEAR, "type": "yonetici",
            "scores": [{"name": "x", "weight": 100, "score": 3}], "comment": ""
        }
        r = requests.post(f"{API}/evaluations", headers=h(mgr_token), json=payload)
        assert r.status_code == 403

    def test_manager_cannot_save_ik_eval(self, mgr_token, ik_token):
        p = self._get_personel(ik_token, "1001")
        r = requests.post(f"{API}/evaluations", headers=h(mgr_token), json={
            "personel_id": p["id"], "year": CURRENT_YEAR, "type": "ik",
            "scores": [{"name": "x", "weight": 100, "score": 3}], "comment": ""
        })
        assert r.status_code == 403

    def test_ik_saves_ik_eval(self, ik_token):
        p = self._get_personel(ik_token, "1001")
        payload = {
            "personel_id": p["id"], "year": CURRENT_YEAR, "type": "ik",
            "scores": [
                {"name": "Devamsızlık", "weight": 30, "score": 5},
                {"name": "Disiplin", "weight": 30, "score": 4},
                {"name": "Eğitim Katılımı", "weight": 20, "score": 4},
                {"name": "Kurum Kültürüne Uyum", "weight": 20, "score": 5},
            ],
            "comment": "TEST ik eval"
        }
        r = requests.post(f"{API}/evaluations", headers=h(ik_token), json=payload)
        assert r.status_code == 200
        ws = r.json()["weighted_score"]
        # (5*30 + 4*30 + 4*20 + 5*20)*20/100 = (150+120+80+100)*20/100 = 450*0.2 = 90.0
        assert abs(ws - 90.0) < 0.01

    def test_card_final_score(self, ik_token):
        p = self._get_personel(ik_token, "1001")
        r = requests.get(f"{API}/personnel/{p['id']}/card", headers=h(ik_token))
        assert r.status_code == 200
        d = r.json()
        assert d["yonetici_eval"] is not None
        assert d["ik_eval"] is not None
        # final = 82*0.7 + 90*0.3 = 57.4 + 27 = 84.4
        assert abs(d["final_score"] - 84.4) < 0.01, f"final={d['final_score']}"

    def test_card_final_null_when_only_one(self, ik_token):
        p = self._get_personel(ik_token, "1002")
        # Ensure clean state: delete any existing ik evals for 1002 for current year
        # (we won't create ik eval here)
        r = requests.get(f"{API}/personnel/{p['id']}/card", headers=h(ik_token))
        assert r.status_code == 200
        d = r.json()
        # If no evals yet, final should be null
        if not (d["yonetici_eval"] and d["ik_eval"]):
            assert d["final_score"] is None

    def test_yearly_comparison(self, ik_token):
        p = self._get_personel(ik_token, "1001")
        r = requests.get(f"{API}/personnel/{p['id']}/yearly", headers=h(ik_token))
        assert r.status_code == 200
        d = r.json()
        assert "history" in d
        cur = [x for x in d["history"] if x["year"] == CURRENT_YEAR]
        assert len(cur) == 1
        assert cur[0]["final_score"] is not None


# ---------------- Dashboard ----------------
class TestDashboard:
    def test_ik_dashboard(self, ik_token):
        r = requests.get(f"{API}/dashboard", headers=h(ik_token))
        assert r.status_code == 200
        d = r.json()
        for k in ["total_personnel", "yonetici_completion", "ik_completion",
                  "dep_avg", "yaka_avg", "low_performance", "threshold"]:
            assert k in d
        assert d["total_personnel"] >= 8

    def test_manager_dashboard_forbidden(self, mgr_token):
        r = requests.get(f"{API}/dashboard", headers=h(mgr_token))
        assert r.status_code == 403


# ---------------- Users CRUD ----------------
class TestUsers:
    def test_manager_list_users_forbidden(self, mgr_token):
        r = requests.get(f"{API}/users", headers=h(mgr_token))
        assert r.status_code == 403

    def test_ik_users_crud(self, ik_token):
        email = f"test_user_{uuid.uuid4().hex[:6]}@example.com"
        # CREATE
        c = requests.post(f"{API}/users", headers=h(ik_token), json={
            "email": email, "password": "Pass1234!", "name": "TEST_User", "role": "YONETICI"
        })
        assert c.status_code == 200
        uid = c.json()["id"]
        # LIST
        l = requests.get(f"{API}/users", headers=h(ik_token))
        assert l.status_code == 200
        assert any(u["email"] == email for u in l.json())
        # UPDATE
        u = requests.patch(f"{API}/users/{uid}", headers=h(ik_token), json={"name": "TEST_Renamed"})
        assert u.status_code == 200
        # DELETE
        d = requests.delete(f"{API}/users/{uid}", headers=h(ik_token))
        assert d.status_code == 200

    def test_ik_cannot_self_delete(self, ik_token):
        me = requests.get(f"{API}/auth/me", headers=h(ik_token)).json()
        r = requests.delete(f"{API}/users/{me['id']}", headers=h(ik_token))
        assert r.status_code == 400

    def test_duplicate_user_email(self, ik_token):
        r = requests.post(f"{API}/users", headers=h(ik_token), json={
            "email": IK_EMAIL, "password": "x", "name": "dup", "role": "IK"
        })
        assert r.status_code == 400
