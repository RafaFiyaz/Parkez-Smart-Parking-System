from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# Define Models
class StatusCheck(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class StatusCheckCreate(BaseModel):
    client_name: str


class Slot(BaseModel):
    id: str
    label: str
    zone: str
    floor: str
    status: str
    category: str
    distance_m: int
    coordinates: dict
    updated_at: str


class BookingCreate(BaseModel):
    slot_id: str
    user_name: str
    phone: str
    vehicle_number: str
    vehicle_type: str = "Car"
    access_type: str = "Student"
    arrival_deadline_minutes: int = Field(default=15, ge=5, le=120)


class Booking(BaseModel):
    id: str
    slot_id: str
    slot_label: str
    zone: str
    user_name: str
    phone: str
    vehicle_number: str
    vehicle_type: str
    access_type: str
    status: str
    booked_at: str
    arrival_deadline: str
    arrived_at: Optional[str] = None


class SlotUpdate(BaseModel):
    status: str


class SlotCreate(BaseModel):
    label: str
    zone: str
    floor: str = "L1"
    category: str = "Standard"
    distance_m: int = 100


class ZoneCreate(BaseModel):
    name: str
    short_name: str
    levels: int = 1
    total_slots: int = 20


class AdminLogin(BaseModel):
    passcode: str


ADMIN_PASSCODE = os.environ.get("ADMIN_PASSCODE", "PARK-ADMIN")


ZONES = [
    {"id": "north", "name": "North Garage", "short_name": "North", "levels": 3, "total_slots": 60},
    {"id": "east", "name": "East Wing", "short_name": "East", "levels": 2, "total_slots": 42},
    {"id": "visitor", "name": "Visitor Plaza", "short_name": "Visitor", "levels": 1, "total_slots": 18},
]


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat()


def slot_seed() -> list[dict]:
    categories = ["Standard", "Faculty", "EV", "Accessible", "Visitor"]
    seeded = []
    for index in range(1, 25):
        zone = "North Garage" if index <= 12 else "East Wing"
        zone_key = "north" if index <= 12 else "east"
        category = categories[index % len(categories)]
        seeded.append({
            "id": f"{zone_key}-{index:02d}",
            "label": f"{zone_key[:1].upper()}{index:02d}",
            "zone": zone,
            "floor": "L1" if index <= 8 else "L2",
            "status": "occupied" if index in (2, 5, 10, 15, 20, 22) else ("soon" if index in (4, 13, 18) else "available"),
            "category": category,
            "distance_m": 80 + ((index * 37) % 260),
            "coordinates": {"x": (index - 1) % 6, "y": (index - 1) // 6},
            "updated_at": iso_now(),
        })
    seeded.extend([
        {"id": "visitor-01", "label": "V01", "zone": "Visitor Plaza", "floor": "G", "status": "available", "category": "Visitor", "distance_m": 120, "coordinates": {"x": 0, "y": 0}, "updated_at": iso_now()},
        {"id": "visitor-02", "label": "V02", "zone": "Visitor Plaza", "floor": "G", "status": "available", "category": "Accessible", "distance_m": 145, "coordinates": {"x": 1, "y": 0}, "updated_at": iso_now()},
        {"id": "visitor-03", "label": "V03", "zone": "Visitor Plaza", "floor": "G", "status": "soon", "category": "EV", "distance_m": 170, "coordinates": {"x": 2, "y": 0}, "updated_at": iso_now()},
        {"id": "visitor-04", "label": "V04", "zone": "Visitor Plaza", "floor": "G", "status": "occupied", "category": "Visitor", "distance_m": 200, "coordinates": {"x": 3, "y": 0}, "updated_at": iso_now()},
    ])
    return seeded


async def expire_overdue_bookings() -> None:
    now = utc_now().isoformat()
    await db.bookings.update_many(
        {"status": "active", "arrival_deadline": {"$lt": now}},
        {"$set": {"status": "expired"}},
    )
    expired = await db.bookings.find({"status": "expired"}, {"_id": 0, "slot_id": 1}).to_list(1000)
    if expired:
        await db.slots.update_many(
            {"id": {"$in": [item["slot_id"] for item in expired]}},
            {"$set": {"status": "available", "updated_at": now}},
        )


async def seed_data() -> None:
    if await db.slots.count_documents({}) == 0:
        await db.slots.insert_many(slot_seed())
    if await db.zones.count_documents({}) == 0:
        await db.zones.insert_many(ZONES)

# Add your routes to the router instead of directly to app
@api_router.get("/")
async def root():
    return {"message": "ParkPulse API", "status": "ready"}


@api_router.get("/dashboard")
async def get_dashboard():
    await seed_data()
    await expire_overdue_bookings()
    slots = await db.slots.find({}, {"_id": 0}).to_list(1000)
    bookings = await db.bookings.find({"status": "active"}, {"_id": 0}).to_list(1000)
    total = len(slots)
    available = len([slot for slot in slots if slot["status"] == "available"])
    occupied = len([slot for slot in slots if slot["status"] == "occupied"])
    soon = len([slot for slot in slots if slot["status"] == "soon"])
    return {
        "total": total,
        "available": available,
        "occupied": occupied,
        "soon": soon,
        "occupancy_percent": round((occupied / total) * 100) if total else 0,
        "active_bookings": len(bookings),
        "zones": ZONES,
        "updated_at": iso_now(),
    }


@api_router.get("/slots", response_model=List[Slot])
async def get_slots(zone: Optional[str] = None, category: Optional[str] = None):
    await seed_data()
    await expire_overdue_bookings()
    query = {}
    if zone and zone != "All":
        query["zone"] = zone
    if category and category != "All":
        query["category"] = category
    rows = await db.slots.find(query, {"_id": 0}).to_list(1000)
    return [Slot(**row) for row in rows]


@api_router.post("/slots/simulate")
async def simulate_slots():
    await seed_data()
    available = await db.slots.find({"status": {"$in": ["available", "soon", "occupied"]}}, {"_id": 0}).sort("updated_at", 1).to_list(1000)
    if not available:
        return {"updated": 0}
    now = iso_now()
    cursor = available[0]
    cycle = {"available": "soon", "soon": "occupied", "occupied": "available"}
    next_status = cycle.get(cursor["status"], "available")
    await db.slots.update_one({"id": cursor["id"]}, {"$set": {"status": next_status, "updated_at": now}})
    return {"updated": 1, "slot_id": cursor["id"], "status": next_status, "updated_at": now}


@api_router.get("/bookings", response_model=List[Booking])
async def get_bookings():
    await seed_data()
    await expire_overdue_bookings()
    rows = await db.bookings.find({}, {"_id": 0}).sort("booked_at", -1).to_list(1000)
    return [Booking(**row) for row in rows]


@api_router.post("/bookings", response_model=Booking)
async def create_booking(input: BookingCreate):
    await seed_data()
    slot = await db.slots.find_one({"id": input.slot_id}, {"_id": 0})
    if not slot:
        raise HTTPException(status_code=404, detail="Parking slot not found")
    if slot["status"] != "available":
        raise HTTPException(status_code=409, detail="This slot is no longer available")
    booked_at = utc_now()
    booking = {
        "id": str(uuid.uuid4()),
        "slot_id": slot["id"],
        "slot_label": slot["label"],
        "zone": slot["zone"],
        "user_name": input.user_name,
        "phone": input.phone,
        "vehicle_number": input.vehicle_number.upper(),
        "vehicle_type": input.vehicle_type,
        "access_type": input.access_type,
        "status": "active",
        "booked_at": booked_at.isoformat(),
        "arrival_deadline": (booked_at + timedelta(minutes=input.arrival_deadline_minutes)).isoformat(),
        "arrived_at": None,
    }
    await db.bookings.insert_one(booking.copy())
    await db.slots.update_one({"id": slot["id"]}, {"$set": {"status": "reserved", "updated_at": iso_now()}})
    return Booking(**booking)


@api_router.post("/bookings/{booking_id}/arrive", response_model=Booking)
async def arrive_booking(booking_id: str):
    await seed_data()
    row = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not row:
        raise HTTPException(status_code=404, detail="Booking not found")
    if row["status"] != "active":
        raise HTTPException(status_code=409, detail="Only active bookings can be checked in")
    await db.bookings.update_one({"id": booking_id}, {"$set": {"status": "arrived", "arrived_at": iso_now()}})
    updated = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    return Booking(**updated)


@api_router.delete("/bookings/{booking_id}")
async def cancel_booking(booking_id: str):
    row = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not row:
        raise HTTPException(status_code=404, detail="Booking not found")
    await db.bookings.update_one({"id": booking_id}, {"$set": {"status": "cancelled"}})
    await db.slots.update_one({"id": row["slot_id"]}, {"$set": {"status": "available", "updated_at": iso_now()}})
    return {"message": "Booking cancelled"}


@api_router.get("/admin/stats")
async def get_admin_stats():
    await seed_data()
    await expire_overdue_bookings()
    slots = await db.slots.find({}, {"_id": 0}).to_list(1000)
    bookings = await db.bookings.find({}, {"_id": 0}).to_list(1000)
    zone_docs = await db.zones.find({}, {"_id": 0}).to_list(1000)
    return {
        "total_slots": len(slots),
        "available_slots": len([slot for slot in slots if slot["status"] == "available"]),
        "occupied_slots": len([slot for slot in slots if slot["status"] == "occupied"]),
        "booked_slots": len([slot for slot in slots if slot["status"] == "reserved"]),
        "soon_slots": len([slot for slot in slots if slot["status"] == "soon"]),
        "active_reservations": len([booking for booking in bookings if booking["status"] == "active"]),
        "completed_bookings": len([booking for booking in bookings if booking["status"] == "arrived"]),
        "expired_bookings": len([booking for booking in bookings if booking["status"] == "expired"]),
        "zones": zone_docs or ZONES,
        "recent_bookings": bookings[-5:][::-1],
    }


@api_router.patch("/admin/slots/{slot_id}", response_model=Slot)
async def update_slot(slot_id: str, input: SlotUpdate):
    if input.status not in {"available", "occupied", "soon", "reserved"}:
        raise HTTPException(status_code=400, detail="Invalid slot status")
    await db.slots.update_one({"id": slot_id}, {"$set": {"status": input.status, "updated_at": iso_now()}})
    updated = await db.slots.find_one({"id": slot_id}, {"_id": 0})
    if not updated:
        raise HTTPException(status_code=404, detail="Parking slot not found")
    return Slot(**updated)


@api_router.post("/admin/login")
async def admin_login(input: AdminLogin):
    if input.passcode.strip().upper() != ADMIN_PASSCODE.upper():
        raise HTTPException(status_code=401, detail="Invalid admin passcode")
    return {"authorized": True, "role": "admin"}


@api_router.get("/admin/reservations", response_model=List[Booking])
async def get_all_reservations():
    await seed_data()
    await expire_overdue_bookings()
    rows = await db.bookings.find({}, {"_id": 0}).sort("booked_at", -1).to_list(1000)
    return [Booking(**row) for row in rows]


@api_router.get("/admin/zones")
async def get_zones():
    await seed_data()
    rows = await db.zones.find({}, {"_id": 0}).to_list(1000)
    return rows or ZONES


@api_router.post("/admin/zones")
async def create_zone(input: ZoneCreate):
    zone = {
        "id": str(uuid.uuid4())[:8],
        "name": input.name,
        "short_name": input.short_name,
        "levels": input.levels,
        "total_slots": input.total_slots,
    }
    await db.zones.insert_one(zone.copy())
    return zone


@api_router.post("/admin/slots", response_model=Slot)
async def create_slot(input: SlotCreate):
    slot = {
        "id": str(uuid.uuid4())[:8],
        "label": input.label,
        "zone": input.zone,
        "floor": input.floor,
        "status": "available",
        "category": input.category,
        "distance_m": input.distance_m,
        "coordinates": {"x": 0, "y": 0},
        "updated_at": iso_now(),
    }
    await db.slots.insert_one(slot.copy())
    return Slot(**slot)


@api_router.delete("/admin/slots/{slot_id}")
async def delete_slot(slot_id: str):
    result = await db.slots.delete_one({"id": slot_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Parking slot not found")
    return {"message": "Slot removed"}

@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_dict = input.dict()
    status_obj = StatusCheck(**status_dict)
    _ = await db.status_checks.insert_one(status_obj.dict())
    return status_obj

@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    status_checks = await db.status_checks.find({}, {"_id": 0}).to_list(1000)
    return [StatusCheck(**status_check) for status_check in status_checks]

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_seed_data():
    await seed_data()

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
