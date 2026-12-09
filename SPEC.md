# 2D Modular Rocket Builder & Orbital Physics Sandbox — Technical Specification

## 1. Coordinate Systems & Scales

### 1.1 World Coordinate System (Flight Mode)
- **Origin:** `(0, 0)` at the center of the planet.
- **Units:** Meters (`m`), Y-up (`+Y` is North/Up at the launchpad, `+X` is East/Right).
- **Launchpad Position:** `(0, R_PLANET)` = `(0, 60000)` m.
- **Heading / Attitude Angle (`angle`):**
  - `angle = 0` rad: Rocket nose points along `+Y` (straight up at the launchpad).
  - `angle > 0` rad: Clockwise rotation (pitching East / right toward `+X`).
  - `angle < 0` rad: Counter-clockwise rotation (pitching West / left toward `-X`).
  - Forward unit vector: `forward = (sin(angle), cos(angle))`
  - Right unit vector: `right = (cos(angle), -sin(angle))`
- **Screen Mapping:**
  - World `(wx, wy)` maps to canvas `(sx, sy)` via:
    - `sx = canvasWidth / 2 + (wx - camX) * zoom`
    - `sy = canvasHeight / 2 - (wy - camY) * zoom`

### 1.2 VAB & Ship-Local Coordinate System
- **Scale:** `PX_PER_METER = 10` (1 meter = 10 pixels at `1x` VAB scale).
- **Snap Grid:** `GRID_SIZE = 20` px (`2.0 m`).
- **Symmetry Axis:** Vertical center line at `x_local = 0`.
- **Local Axes:** `+Y_local` points toward the rocket nose; `+X_local` points right.

---

## 2. Planet & Atmospheric Physics Constants

| Constant | Symbol | Value | Description |
| :--- | :--- | :--- | :--- |
| Planet Radius | `R_PLANET` | `60,000 m` | Surface radius from `(0, 0)` |
| Surface Gravity | `G0` | `9.81 m/s²` | Gravitational acceleration at `r = R_PLANET` |
| Gravitational Parameter | `MU` | `3.5316 × 10¹⁰ m³/s²` | `G0 * R_PLANET²` |
| Atmosphere Height | `ATMO_HEIGHT` | `7,000 m` | Altitude above which air density is `0` |
| Atmosphere Scale Height | `SCALE_HEIGHT` | `1,200 m` | Exponential density falloff scale |
| Sea-Level Air Density | `RHO_0` | `1.225 kg/m³` | Air density at `altitude = 0` |
| Reference Drag Coeff | `CD_DEFAULT` | `0.25` | Aerodynamic drag coefficient |

### 2.1 Gravity
Inverse-square gravitational acceleration toward `(0, 0)`:
$$r = \sqrt{x^2 + y^2}, \quad \vec{g} = -\frac{\mu}{r^3} (x, y)$$

### 2.2 Atmospheric Density & Drag
For `h = r - R_PLANET`:
- If `0 <= h < ATMO_HEIGHT`: $\rho(h) = \rho_0 \cdot e^{-h / H_{\text{scale}}}$
- If `h >= ATMO_HEIGHT`: $\rho(h) = 0$
- Aerodynamic drag force opposes surface-relative velocity $\vec{v}$:
  $$\vec{F}_{\text{drag}} = -\frac{1}{2} \rho(h) \|\vec{v}\| \vec{v} \cdot C_d \cdot A_{\text{eff}}$$
  where $A_{\text{eff}}$ is the effective cross-sectional width in meters.

### 2.3 Orbital Elements & Trajectory Prediction
- Specific orbital energy: $\varepsilon = \frac{v^2}{2} - \frac{\mu}{r}$
- Specific angular momentum (2D scalar): $h_z = x v_y - y v_x$
- Eccentricity vector: $\vec{e} = \frac{1}{\mu}\left((v^2 - \frac{\mu}{r})\vec{r} - (\vec{r}\cdot\vec{v})\vec{v}\right)$, $e = \|\vec{e}\|$
- Semi-major axis: $a = -\frac{\mu}{2\varepsilon}$ (for $\varepsilon < 0$)
- Apoapsis altitude: $Ap = a(1 + e) - R_{\text{PLANET}}$
- Periapsis altitude: $Pe = a(1 - e) - R_{\text{PLANET}}$
- Real-time trajectory preview uses 4th-order Runge-Kutta (`RK4`) numerical integration of gravity (and atmospheric drag when inside atmosphere) to draw predicted path, `Ap` marker, `Pe` marker, and surface impact (`CRASH`) marker.

---

## 3. Modular Part Catalog

All dimensions are in VAB pixels (`10 px = 1 m`). Masses are in metric tons (`1 t = 1,000 kg`) internally stored in `kg`.

| ID | Name | Size (px) | Dry Mass (kg) | Fuel (kg) | Thrust (N) | Isp (s) | Gimbal (°) | Torque (N·m) | Attach |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `capsule` | Command Capsule | `40 × 40` | `800` | `0` | `0` | `0` | `0` | `12,000` | Bottom |
| `tank_sm` | Small Fuel Tank | `40 × 40` | `400` | `2,000` | `0` | `0` | `0` | `0` | Top, Bottom, Sides |
| `tank_lg` | Large Fuel Tank | `40 × 80` | `800` | `5,200` | `0` | `0` | `0` | `0` | Top, Bottom, Sides |
| `engine_liq` | Liquid Rocket Engine | `40 × 40` | `600` | `0` | `140,000` | `150` | `6°` | `0` | Top |
| `srb` | Solid Rocket Booster | `20 × 60` | `500` | `2,000` | `110,000` | `120` | `0°` | `0` | Radial / Top |
| `decoupler` | Stack Decoupler | `40 × 20` | `200` | `0` | `0` | `0` | `0` | `0` | Top, Bottom |

### 3.1 Preset Two-Stage Orbit Rocket
From top to bottom:
1. `capsule` (Root)
2. `tank_sm`
3. `engine_liq` (Stage 2)
4. `decoupler` (Stage 2)
5. `tank_lg`
6. `engine_liq` (Stage 1)

- **Liftoff Wet Mass:** `10,600 kg` (`10.6 t`)
- **Stage 1 Sea-Level TWR:** `140,000 / (10,600 × 9.81) ≈ 1.35`
- **Stage 1 Δv:** `150 × 9.81 × ln(10.6 / 5.4) ≈ 992 m/s` (Burn time `~54.7 s`)
- **Stage 2 Δv:** `150 × 9.81 × ln(3.8 / 1.8) ≈ 1,099 m/s` (Burn time `~21.0 s`)
- **Total Δv:** `~2,091 m/s` (Circular orbit at `10 km` requires `~710 m/s` + gravity/drag losses `~300 m/s`).

---

## 4. Rigid-Body Dynamics & Fuel Flow

- **Dynamic Center of Mass (CoM):**
  Recomputed every physics step from all attached parts' current mass (`dryMass + currentFuel`) and local offsets `(lx, ly)`.
- **Moment of Inertia ($I$):**
  Computed dynamically around the current CoM using parallel-axis theorem:
  $$I = \sum_i \left( \frac{1}{12} m_i (w_i^2 + h_i^2) + m_i d_i^2 \right)$$
- **Thrust & Gimbal Torque:**
  - Active liquid engines scale thrust by `throttle` (`0.0 – 1.0`).
  - Active SRBs fire at `1.0` thrust until their internal solid fuel reaches `0` (cannot be throttled down).
  - Fuel flow for liquid engines pulls from connected fuel tanks in the same stage (above/connected without crossing an un-fired decoupler), draining evenly or bottom-up.
  - Gimbal angle $\delta \in [-\delta_{\max}, +\delta_{\max}]$ deflects thrust vector, producing both linear force and torque $\tau = (\vec{r}_{\text{part}} - \vec{r}_{\text{CoM}}) \times \vec{F}_{\text{thrust}}$.
- **Reaction Wheels:**
  - Command Capsule applies direct rotational torque `±12,000 N·m` when `A/D` are pressed, plus light SAS angular damping when no rotation key is held (optional/toggleable, enabled by default for smooth control).

---

## 5. State Transitions

- **`VAB` Mode:**
  - Edit parts on 20px snap grid, assign stages in Staging Stack, inspect live Mass / TWR / Δv.
  - Action `LAUNCH` validates presence of a Command Capsule and transitions to `FLIGHT` (`PRE_LAUNCH`).
- **`FLIGHT` Mode:**
  - `PRE_LAUNCH`: Rocket rests on launchpad at `(0, R_PLANET)`.
  - `IN_FLIGHT`: Active propulsion/ballistic flight.
    - `Spacebar` activates next stage (ignites engines/SRBs in that stage and fires any decouplers in that stage, splitting disconnected assemblies into independent debris).
    - Time Warp (`1x`, `5x`, `20x`, `100x`) allowed only when `altitude >= ATMO_HEIGHT` and `throttle == 0` and no SRBs are actively burning.
  - `LANDED` / `CRASHED`:
    - Surface collision when `r - R_PLANET <= bottomExtent`: if impact speed `< 12 m/s`, vessel lands safely; if `>= 12 m/s`, vessel crashes (explosion particles + mission summary).
  - Action `REVERT TO VAB` restores `VAB` mode with the saved rocket design.
