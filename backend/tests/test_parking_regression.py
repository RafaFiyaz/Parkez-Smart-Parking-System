import os
import uuid
import requests

BASE_URL = os.environ["EXPO_BACKEND_URL"].rstrip("/")


def test_dashboard_slots_and_admin():
    dashboard = requests.get(f"{BASE_URL}/api/dashboard", timeout=15)
    assert dashboard.status_code == 200
    data = dashboard.json()
    assert data["total"] > 0 and "zones" in data
    slots = requests.get(f"{BASE_URL}/api/slots", timeout=15)
    assert slots.status_code == 200 and len(slots.json()) > 0
    admin = requests.get(f"{BASE_URL}/api/admin/stats", timeout=15)
    assert admin.status_code == 200 and "recent_bookings" in admin.json()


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


def test_simulation_and_admin_update():
    slots = requests.get(f"{BASE_URL}/api/slots", timeout=15).json()
    slot = next(item for item in slots if item["status"] in {"available", "soon", "occupied"})
    simulated = requests.post(f"{BASE_URL}/api/slots/simulate", timeout=15)
    assert simulated.status_code == 200 and "updated" in simulated.json()
    updated = requests.patch(f"{BASE_URL}/api/admin/slots/{slot['id']}", json={"status": "available"}, timeout=15)
    assert updated.status_code == 200 and updated.json()["status"] == "available"