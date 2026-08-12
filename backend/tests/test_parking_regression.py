import os
import uuid
import requests

# Backend URL from env; support both EXPO_BACKEND_URL and EXPO_PUBLIC_BACKEND_URL
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ["EXPO_PUBLIC_BACKEND_URL"]).rstrip("/")


# --- Core dashboard / slots regression -----------------------------------
def test_dashboard_slots_and_admin_stats():
    dashboard = requests.get(f"{BASE_URL}/api/dashboard", timeout=15)
    assert dashboard.status_code == 200
    data = dashboard.json()
    assert data["total"] > 0 and "zones" in data and "available" in data

    slots = requests.get(f"{BASE_URL}/api/slots", timeout=15)
    assert slots.status_code == 200 and len(slots.json()) > 0

    admin = requests.get(f"{BASE_URL}/api/admin/stats", timeout=15)
    assert admin.status_code == 200
    stats = admin.json()
    for key in ("total_slots", "available_slots", "occupied_slots", "booked_slots",
                "soon_slots", "active_reservations", "completed_bookings",
                "expired_bookings", "zones", "recent_bookings"):
        assert key in stats, f"Missing admin stats field: {key}"


# --- Booking lifecycle regression ----------------------------------------
def test_booking_checkin_and_cancel_lifecycle():
    slots = requests.get(f"{BASE_URL}/api/slots", timeout=15).json()
    slot = next(item for item in slots if item["status"] == "available")
    payload = {
        "slot_id": slot["id"], "user_name": "TEST_Regression", "phone": "5550001111",
        "vehicle_number": f"TEST{uuid.uuid4().hex[:5]}", "access_type": "Student",
        "arrival_deadline_minutes": 15,
    }
    created = requests.post(f"{BASE_URL}/api/bookings", json=payload, timeout=15)
    assert created.status_code == 200 and created.json()["status"] == "active"
    booking_id = created.json()["id"]

    checked = requests.post(f"{BASE_URL}/api/bookings/{booking_id}/arrive", timeout=15)
    assert checked.status_code == 200 and checked.json()["status"] == "arrived"

    cancelled = requests.delete(f"{BASE_URL}/api/bookings/{booking_id}", timeout=15)
    assert cancelled.status_code == 200


def test_simulation_and_admin_slot_patch():
    slots = requests.get(f"{BASE_URL}/api/slots", timeout=15).json()
    slot = next(item for item in slots if item["status"] in {"available", "soon", "occupied"})
    simulated = requests.post(f"{BASE_URL}/api/slots/simulate", timeout=15)
    assert simulated.status_code == 200 and "updated" in simulated.json()
    updated = requests.patch(f"{BASE_URL}/api/admin/slots/{slot['id']}",
                             json={"status": "available"}, timeout=15)
    assert updated.status_code == 200 and updated.json()["status"] == "available"


# --- Admin gate -----------------------------------------------------------
def test_admin_login_wrong_passcode_401():
    resp = requests.post(f"{BASE_URL}/api/admin/login", json={"passcode": "wrong-pass"}, timeout=15)
    assert resp.status_code == 401


def test_admin_login_correct_passcode_200():
    resp = requests.post(f"{BASE_URL}/api/admin/login", json={"passcode": "PARK-ADMIN"}, timeout=15)
    assert resp.status_code == 200
    body = resp.json()
    assert body.get("authorized") is True and body.get("role") == "admin"


def test_admin_login_case_and_whitespace_tolerant():
    # backend uses .strip().upper() so a lower/mixed case with whitespace should also succeed
    resp = requests.post(f"{BASE_URL}/api/admin/login", json={"passcode": "  park-admin  "}, timeout=15)
    assert resp.status_code == 200


# --- Admin reservations / zones / slot management ------------------------
def test_admin_reservations_list():
    resp = requests.get(f"{BASE_URL}/api/admin/reservations", timeout=15)
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


def test_admin_zones_list():
    resp = requests.get(f"{BASE_URL}/api/admin/zones", timeout=15)
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list) and len(data) >= 1
    assert all("name" in z and "short_name" in z for z in data)


def test_admin_create_zone_persistence():
    suffix = uuid.uuid4().hex[:6]
    payload = {"name": f"TEST_Zone_{suffix}", "short_name": f"T{suffix[:3]}",
               "levels": 2, "total_slots": 30}
    resp = requests.post(f"{BASE_URL}/api/admin/zones", json=payload, timeout=15)
    assert resp.status_code == 200
    body = resp.json()
    assert body["name"] == payload["name"] and body["total_slots"] == 30 and body["levels"] == 2

    zones = requests.get(f"{BASE_URL}/api/admin/zones", timeout=15).json()
    assert any(z["name"] == payload["name"] for z in zones), "Created zone not persisted"


def test_admin_create_and_delete_slot_flow():
    suffix = uuid.uuid4().hex[:4].upper()
    payload = {"label": f"T{suffix}", "zone": "North Garage", "floor": "L1",
               "category": "Standard", "distance_m": 90}
    created = requests.post(f"{BASE_URL}/api/admin/slots", json=payload, timeout=15)
    assert created.status_code == 200
    slot = created.json()
    slot_id = slot["id"]
    assert slot["status"] == "available" and slot["label"] == payload["label"]

    # PATCH the new slot to occupied
    patched = requests.patch(f"{BASE_URL}/api/admin/slots/{slot_id}",
                             json={"status": "occupied"}, timeout=15)
    assert patched.status_code == 200 and patched.json()["status"] == "occupied"

    # Reject invalid status
    bad = requests.patch(f"{BASE_URL}/api/admin/slots/{slot_id}",
                         json={"status": "banana"}, timeout=15)
    assert bad.status_code == 400

    # DELETE removes it
    removed = requests.delete(f"{BASE_URL}/api/admin/slots/{slot_id}", timeout=15)
    assert removed.status_code == 200

    # Second delete -> 404
    again = requests.delete(f"{BASE_URL}/api/admin/slots/{slot_id}", timeout=15)
    assert again.status_code == 404
