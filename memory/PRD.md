# ParkPulse — Smart Parking Management App

## Original Problem Statement
Modern Smart Parking Management App for colleges/offices. Users view real-time availability, book slots, see red/green/yellow status, get auto-cancellation if late, enter vehicle/user details, view history, navigate to nearest slot. Priority slots for visitors, faculty/staff, disabled, EVs. Clean dashboard, booking screen, live map, profile/security, and admin panel. Professional blue-and-white UI.

## Architecture
- Frontend: Expo SDK 54 (React Native), expo-router file-based routing
  - `app/index.tsx` — user app (Home, Map, Bookings, History, Profile tabs)
  - `app/admin.tsx` — SEPARATE gated Admin Dashboard route (passcode `PARK-ADMIN`)
  - `src/api.ts`, `src/types.ts`
- Backend: FastAPI + Motor (async), all routes prefixed `/api`
- DB: MongoDB (slots, bookings, zones)

## User Personas
- Student/Faculty/Visitor/EV driver — finds & books a nearby slot, checks in, views history.
- Campus admin/operator — manages zones/slots, monitors occupancy, views all reservations.

## Core Requirements (static)
- Real-time availability with status colors (available/soon/reserved/occupied)
- Booking with vehicle + user details and auto-expiry deadline
- Priority categories: Standard, Faculty, EV, Accessible, Visitor
- Live parking map, history, profile
- Separate admin dashboard for authorized admins only (demo passcode gate)

## Implemented (grows over time)
- 2026-08: MVP — user Dashboard, Live Map, Booking sheet, History, Profile; backend dashboard/slots/bookings lifecycle; blue-and-white UI (DONE)
- 2026-08: Separated Admin Dashboard into gated `/admin` route (passcode PARK-ADMIN). Overview stats (total/available/occupied/booked + active/checked-in/expired), Slots management (add/delete/update status), Reservations list, Zones management (add/list). Regular user navigation untouched. Backend: /admin/login, /admin/reservations, /admin/zones (GET/POST), /admin/slots (POST/DELETE), enhanced /admin/stats. Verified via testing_agent (10/10 backend, full frontend) (DONE)

## Prioritized Backlog
- P1: Connect live sensor data to slot status updates
- P1: Wire "nearest available slot" navigation (native map directions)
- P2: Push reminders before booking deadline
- P2: Silence RN shadow* deprecation (web-only) / migrate to boxShadow

## Next Tasks
- Live sensor simulation feed
- Navigation to nearest slot
