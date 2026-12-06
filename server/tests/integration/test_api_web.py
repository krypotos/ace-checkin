"""
Integration tests for endpoints added for the web client:
login/session auth, member search, voiding records and the today panel.
"""

from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.auth import SESSION_COOKIE_NAME
from app.config import settings
from app.models import EntryLog, Member, PaymentLog

API_KEY = "test-api-key"
PASSWORD = "front-desk-password"


@pytest.fixture
def auth_enabled(monkeypatch):
    """Enable both API key and web password authentication."""
    monkeypatch.setattr(settings, "api_key", API_KEY)
    monkeypatch.setattr(settings, "web_password", PASSWORD)
    monkeypatch.setattr(settings, "session_secret", "test-session-secret")


@pytest.fixture
def greek_members(test_session: Session) -> list[Member]:
    members = [
        Member(name="Γιώργος Παπαδόπουλος"),
        Member(name="Γιώργος Νικολάου"),
        Member(name="Μαρία Παπαδοπούλου"),
        Member(name="Νίκος Γεωργίου"),
    ]
    test_session.add_all(members)
    test_session.commit()
    for m in members:
        test_session.refresh(m)
    return members


class TestAuth:
    def test_dev_mode_needs_no_auth(self, client: TestClient):
        assert client.get("/api/members").status_code == 200
        assert client.get("/api/auth/me").json() == {"authenticated": True}

    def test_requires_auth_when_configured(self, client: TestClient, auth_enabled):
        response = client.get("/api/members")
        assert response.status_code == 401

    def test_api_key_still_works(self, client: TestClient, auth_enabled):
        response = client.get("/api/members", headers={"X-API-Key": API_KEY})
        assert response.status_code == 200

    def test_wrong_api_key_rejected(self, client: TestClient, auth_enabled):
        response = client.get("/api/members", headers={"X-API-Key": "nope"})
        assert response.status_code == 401

    def test_login_wrong_password(self, client: TestClient, auth_enabled):
        response = client.post("/api/auth/login", json={"password": "wrong"})
        assert response.status_code == 401
        assert SESSION_COOKIE_NAME not in response.cookies

    def test_login_sets_session_cookie(self, client: TestClient, auth_enabled):
        response = client.post("/api/auth/login", json={"password": PASSWORD})
        assert response.status_code == 200
        set_cookie = response.headers["set-cookie"].lower()
        assert "httponly" in set_cookie
        assert "samesite=strict" in set_cookie

        assert client.get("/api/auth/me").json() == {"authenticated": True}
        assert client.get("/api/members").status_code == 200

    def test_logout_clears_session(self, client: TestClient, auth_enabled):
        client.post("/api/auth/login", json={"password": PASSWORD})
        client.post("/api/auth/logout")
        assert client.get("/api/auth/me").json() == {"authenticated": False}
        assert client.get("/api/members").status_code == 401

    def test_tampered_cookie_rejected(self, client: TestClient, auth_enabled):
        far_future = int((datetime.utcnow() + timedelta(days=365)).timestamp())
        client.cookies.set(SESSION_COOKIE_NAME, f"{far_future}.deadbeef", path="/api")
        assert client.get("/api/members").status_code == 401

    def test_cookie_invalid_after_secret_rotation(
        self, client: TestClient, auth_enabled, monkeypatch
    ):
        client.post("/api/auth/login", json={"password": PASSWORD})
        monkeypatch.setattr(settings, "session_secret", "rotated-secret")
        assert client.get("/api/members").status_code == 401

    def test_login_unavailable_without_session_secret(
        self, client: TestClient, auth_enabled, monkeypatch
    ):
        monkeypatch.setattr(settings, "session_secret", "")
        response = client.post("/api/auth/login", json={"password": PASSWORD})
        assert response.status_code == 503


class TestMemberSearch:
    def test_search_ignores_accents_and_case(self, client: TestClient, greek_members):
        response = client.get("/api/members", params={"q": "γιωργοσ"})
        names = [m["name"] for m in response.json()]
        assert sorted(names) == ["Γιώργος Νικολάου", "Γιώργος Παπαδόπουλος"]

    def test_search_all_words_must_match(self, client: TestClient, greek_members):
        response = client.get("/api/members", params={"q": "ΓΙΏΡΓΟΣ παπα"})
        assert [m["name"] for m in response.json()] == ["Γιώργος Παπαδόπουλος"]

    def test_search_partial_word(self, client: TestClient, greek_members):
        response = client.get("/api/members", params={"q": "παπαδοπ"})
        names = [m["name"] for m in response.json()]
        assert names == ["Γιώργος Παπαδόπουλος", "Μαρία Παπαδοπούλου"]

    def test_search_by_id(self, client: TestClient, greek_members):
        target = greek_members[2]
        response = client.get("/api/members", params={"q": str(target.id)})
        assert [m["id"] for m in response.json()] == [target.id]

    def test_search_no_match(self, client: TestClient, greek_members):
        assert client.get("/api/members", params={"q": "ζζζ"}).json() == []

    def test_search_wildcards_are_literal(self, client: TestClient, greek_members):
        assert client.get("/api/members", params={"q": "%"}).json() == []

    def test_created_member_is_searchable(self, client: TestClient):
        client.post("/api/members", json={"name": "Ελένη Βασιλείου"})
        response = client.get("/api/members", params={"q": "ελενη"})
        assert [m["name"] for m in response.json()] == ["Ελένη Βασιλείου"]

    def test_name_search_not_exposed(self, client: TestClient, greek_members):
        member = client.get("/api/members").json()[0]
        assert "name_search" not in member


class TestVoid:
    def test_void_entry(self, client: TestClient, sample_entry: EntryLog):
        response = client.post(f"/api/entry/{sample_entry.id}/void")
        assert response.status_code == 200
        assert response.json()["voided_at"] is not None

        history = client.get(f"/api/entries/{sample_entry.member_id}").json()
        assert history["entries"] == []

    def test_void_entry_twice_conflicts(self, client: TestClient, sample_entry: EntryLog):
        client.post(f"/api/entry/{sample_entry.id}/void")
        assert client.post(f"/api/entry/{sample_entry.id}/void").status_code == 409

    def test_void_entry_not_found(self, client: TestClient):
        assert client.post("/api/entry/99999/void").status_code == 404

    def test_void_payment_excluded_from_totals(
        self, client: TestClient, sample_member: Member, sample_payment: PaymentLog
    ):
        client.post("/api/payment", json={"member_id": sample_member.id, "amount": 10})
        client.post(f"/api/payment/{sample_payment.id}/void")

        payments = client.get(f"/api/payments/{sample_member.id}").json()
        assert payments["total_payments"] == 1
        assert payments["total_amount"] == 10.0

        summary = client.get(f"/api/member/{sample_member.id}/summary").json()
        assert summary["stats"]["total_payments"] == 1
        assert summary["stats"]["total_amount_paid"] == 10.0

    def test_void_payment_twice_conflicts(self, client: TestClient, sample_payment: PaymentLog):
        client.post(f"/api/payment/{sample_payment.id}/void")
        assert client.post(f"/api/payment/{sample_payment.id}/void").status_code == 409

    def test_void_payment_not_found(self, client: TestClient):
        assert client.post("/api/payment/99999/void").status_code == 404


class TestToday:
    def test_today_empty(self, client: TestClient):
        data = client.get("/api/today").json()
        assert data["entries"] == []
        assert data["payments"] == []
        assert Decimal(data["total_amount"]) == Decimal("0")

    def test_today_lists_entries_and_payments(
        self, client: TestClient, test_session: Session, sample_member: Member
    ):
        client.post("/api/entry", json={"member_id": sample_member.id})
        client.post("/api/payment", json={"member_id": sample_member.id, "amount": 15})
        client.post("/api/payment", json={"member_id": sample_member.id, "amount": 7.5})

        # Old records must not show up
        test_session.add(
            EntryLog(member_id=sample_member.id, timestamp=datetime.utcnow() - timedelta(days=2))
        )
        test_session.add(
            PaymentLog(
                member_id=sample_member.id,
                amount=Decimal("99"),
                timestamp=datetime.utcnow() - timedelta(days=2),
            )
        )
        test_session.commit()

        data = client.get("/api/today").json()
        assert len(data["entries"]) == 1
        assert data["entries"][0]["member_name"] == sample_member.name
        assert [Decimal(p["amount"]) for p in data["payments"]] == [
            Decimal("7.50"),
            Decimal("15.00"),
        ]
        assert Decimal(data["total_amount"]) == Decimal("22.50")

    def test_today_excludes_voided(self, client: TestClient, sample_member: Member):
        entry = client.post("/api/entry", json={"member_id": sample_member.id}).json()
        payment = client.post(
            "/api/payment", json={"member_id": sample_member.id, "amount": 20}
        ).json()
        client.post(f"/api/entry/{entry['id']}/void")
        client.post(f"/api/payment/{payment['id']}/void")

        data = client.get("/api/today").json()
        assert data["entries"] == []
        assert data["payments"] == []
        assert Decimal(data["total_amount"]) == Decimal("0")
