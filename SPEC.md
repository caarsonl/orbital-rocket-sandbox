# 2D Modular Rocket Builder & Orbital Physics Sandbox — Technical Specification (v2.0)

## 1. Coordinate Systems & Scales
- **World Origin:** `(0, 0)` at Earth center. Units in meters (`m`), `+Y` Up at launchpad, `+X` East.
- **Scale:** `PX_PER_METER = 10` (`1 m = 10 px` at 1× VAB scale). Snap grid = `20 px` (`2.0 m`).
- **Attitude (`angle`):** `0 rad` = `+Y` (up), `+angle` = clockwise (East).
- **Fixed Timestep:** `FIXED_DT = 1/60 s` accumulated from frame delta so physics runs identically on 60Hz, 120Hz ProMotion iPad/iPhone, and 30Hz displays.

## 2. Celestial Bodies & Atmospheric Constants
| Body | Radius | Surface Gravity | Gravitational Param (`μ`) | Orbit Radius | Atmosphere |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Earth** | `60,000 m` | `9.81 m/s²` | `3.5316 × 10¹⁰ m³/s²` | `0 m` (Center) | `7,000 m` (`H = 1,200 m`, `ρ₀ = 1.225 kg/m³`) |
| **Luna (Moon)** | `14,000 m` | `2.20 m/s²` | `4.312 × 10⁸ m³/s²` | `220,000 m` (`v ≈ 400.7 m/s`, `SOI = 46,000 m`) | None (Vacuum) |

- **2-Body Gravity:** Every vessel and RK4 trajectory point integrates gravitational acceleration from both Earth and Luna simultaneously.
- **SOI Switching:** Telemetry (`Alt`, `Vel`, `Ap`, `Pe`, `Navball`, `Circ Δv`) automatically references Luna when within `46,000 m` of Luna's center, otherwise Earth.

## 3. Modular Part Catalog (23 Parts across 5 Categories)
- **Command:** Command Capsule (`40×40`), Satellite Probe Core (`20×20`)
- **Fuel:** Micro Tank (`20×40`, `900 kg`), Small Tank (`40×40`, `2,200 kg`), Large Tank (`40×80`, `5,600 kg`), Jumbo Heavy Tank (`60×100`, `14,000 kg`)
- **Propulsion:** Titan Heavy Lifter (`420 kN`, `Isp 145s`), Valiant Sustainer (`150 kN`, `Isp 155s`), Apollo Vacuum (`75 kN`, `Isp 230s`), Spark Micro (`28 kN`, `Isp 210s`), Radial SRB (`120 kN`, `Isp 125s`), Heavy SRB (`230 kN`, `Isp 130s`), RCS Thruster Block (`22 kN·m` torque + cold-gas puffs)
- **Structural:** Stack Decoupler M (`40×20`), Heavy Decoupler L (`60×20`), Radial Decoupler (`20×20`), 60→40 Tank Adapter (`60×20`), Solar Array (`40×20`), Docking Port (`40×20`)
- **Aero & Landing:** Aero Nosecone (`40×40`), Booster Nosecone (`20×20`), Stabilizer Fin (`20×40`), Parachute (`40×20`), Heatshield (`40×20`), Landing Leg (`20×40`)

## 4. Controls, SAS Autopilot & Mobile UX
- **Desktop Keys:** `W/S` or `Shift/Ctrl` (Throttle), `Z/X` (100% / 0%), `A/D` (Pitch), `Space` (Stage), `T` (Cycle SAS), `M` (Map), `,/.` (Time Warp `1x–500x`), `G` (Landing Legs), `P` (Parachutes), `V` (Debug Vectors), `+/-` (Zoom).
- **Phone & iPad:** Pinch-to-zoom & pan in VAB and Flight, vertical thumb throttle slider, holdable Pitch L/R buttons, SAS mode pills (`OFF`, `HOLD`, `PRO`, `RET`, `UP`), collapsible drawers, tap-to-select part toolbar, `100dvh` + `safe-area-inset` layout.
- **Re-Launchable Landings:** Safe touchdown (`< 12 m/s`, or `< 20 m/s` with deployed landing legs) enters `LANDED` state on Earth or Luna and can throttle up to take off again.
