<div align="center">

# EVEREST FFSC · 3D Engine Digital Twin

**A Physika-powered, interactive Three.js visualization of a conceptual LOX/methane rocket-engine architecture.**



[Open the interactive demo](https://rocket-digital-twin-ruby.vercel.app/) · [Backend health](https://everest-physika-api.onrender.com/health) · [Repository](https://github.com/gotnochill815-web/rocket-engine)

</div>

> **Scope and accuracy:** This is an educational digital-twin prototype, not a validated rocket-engine simulator. The Three.js geometry is conceptual and not to scale. Physika calculates normalized component-response values, dimensionless transport-network indices, and dimensionless thermal-state response indicators. It does **not** calculate actual propellant mass flow, pressure, combustion, physical temperature, heat transfer, thrust, CFD, FEA, or flight/operational limits. The model is not EVEREST CAD data and must not be used for engineering decisions.

---

## Preview

### Interactive application

The browser interface combines the 3D engine scene with Physika scenario controls. Adjust the seven normalized inputs, execute a scenario, and inspect the returned component and network indicators.

![EVEREST dashboard with interactive Three.js model and Physika scenario controls](docs/images/everest-dashboard-overview.jpg)

### 3D engine architecture

The model presents two conceptual propellant paths: LOX (blue/cyan) and methane (amber). Both paths pass through their represented preburner and turbomachinery assemblies, connect to the common main chamber, and continue to the nozzle.

![Conceptual EVEREST 3D assembly showing the LOX and methane paths](docs/images/everest-3d-assembly.jpg)

**Live application:** [rocket-digital-twin-ruby.vercel.app](https://rocket-digital-twin-ruby.vercel.app/)

---

## What this project does

- Renders a conceptual engine assembly in the browser using **Three.js** and **OrbitControls**.
- Represents separate LOX and methane paths, their component assemblies, a shared main chamber, and a nozzle.
- Uses **Physika `.phyk` programs** as the calculation layer.
- Provides seven normalized component-availability inputs from `0.00` to `1.00`.
- Sends scenarios to a Python API, which executes the Physika programs and returns structured JSON.
- Updates component appearance, connectivity readouts, transport markers, and normalized thermal-response indicators from the returned state.
- Includes a regression test runner for selected Physika model cases.

## Architecture

```mermaid
flowchart TD
    UI[Browser UI<br/>Vite + Three.js]
    CONTROLS[Seven scenario inputs<br/>0.00 to 1.00]
    API[Python HTTP bridge<br/>GET state / POST scenario]
    COMPONENTS[Physika component dynamics<br/>.phyk]
    TRANSPORT[Physika normalized transport network<br/>.phyk]
    THERMAL[Physika normalized thermal response<br/>.phyk]
    STATE[JSON state response]
    VIS[3D component states<br/>transport markers / thermal indicators]

    UI --> CONTROLS
    CONTROLS -->|POST /api/scenario| API
    API --> COMPONENTS
    API --> TRANSPORT
    API --> THERMAL
    COMPONENTS --> STATE
    TRANSPORT --> STATE
    THERMAL --> STATE
    STATE -->|GET /api/state| UI
    UI --> VIS
```

### Main technologies

| Layer | Technology | Role |
|---|---|---|
| Physics/model layer | [Physika](https://github.com/deepforestsci/physika) | Executes the `.phyk` component, transport, and response models. |
| API bridge | Python standard-library HTTP server | Validates scenario inputs, runs Physika, and returns JSON state. |
| 3D frontend | [Three.js](https://threejs.org/) | Builds and animates the browser-based engine visualization. |
| Frontend tooling | [Vite](https://vite.dev/) + npm | Runs the development server and builds the frontend. |
| Backend deployment | Docker + [Render](https://render.com/) | Packages and hosts the Physika API. |
| Frontend deployment | [Vercel](https://vercel.com/) | Hosts the Vite frontend. |

## Physika model topology

The implemented conceptual topology is:

```text
LOX:      preburner -> turbomachinery -> chamber connection --+
                                                               +-> main chamber -> nozzle
Methane:  preburner -> turbomachinery -> chamber connection --+
```

Each propellant path is represented as three serial segments in the normalized transport model. The two paths share the main chamber and downstream nozzle in the architecture representation.

### Model files

| File | Purpose |
|---|---|
| `engine_model/physika/everest_component_dynamics.phyk` | First-order normalized component-state response and component/path connectivity. |
| `engine_model/physika/everest_normalized_transport_network.phyk` | Three-segment normalized series-network calculations for LOX and methane, including node potentials, segment values, and continuity residuals. |
| `engine_model/physika/everest_normalized_thermal_response.phyk` | Coupled, dimensionless chamber and nozzle state-response indicators. |
| `engine_model/physika/everest_component_hierarchy.phyk` | Component-hierarchy representation used by related experiments. |
| `engine_model/physika/everest_integrated_twin.phyk` | Integrated architecture model used by regression cases. |

### What the calculations mean

**Component response**

The component model advances a normalized state using a first-order update:

\[
 x_{k+1} = x_k + \alpha(x_{target} - x_k)
\]

The current component-dynamics model uses an illustrative response fraction of `0.1` over 20 iterations. The resulting values are normalized model states, not measured component performance.

**Normalized transport network**

Each LOX/methane path has three serial segments. The model forms segment resistance from availability, calculates a normalized path transport index, and reports intermediate node potentials, segment transport values, and a continuity residual. The outputs are **dimensionless indices**, not kg/s or physical flow rates.

**Normalized thermal response**

The chamber and nozzle models use first-order response updates. Their outputs are dimensionless state indicators and response gaps, not temperatures, heat flux, wall temperatures, or cooling predictions.

---

## Use the live visualization

1. Open the [live EVEREST application](https://rocket-digital-twin-ruby.vercel.app/).
2. **Explore the 3D model:** drag to orbit, scroll to zoom, and right-drag to pan.
3. **Inspect a component:** select an engine assembly in the 3D scene to view its component identity and Physika state.
4. **Pause/resume marker animation:** use **Pause flow animation** in the visualization controls.
5. **Reset the camera:** use **Reset camera** to return to the initial view.
6. **Change a scenario:** adjust any of the seven sliders in the Physika experiment controls.
7. Press **Run in Physika**. Slider changes are drafts until this button is pressed; the backend then executes the `.phyk` models.
8. Use **Load current Physika inputs** to reload the current scenario from the API.
9. Use **Reset inputs to 1.00** to set all seven sliders to `1.00`; press **Run in Physika** to execute that reset scenario.

### Scenario inputs

Every input is clamped to the range `0.00`–`1.00` and the UI slider step is `0.05`.

| Input key | UI label |
|---|---|
| `lox_preburner_input` | LOX preburner |
| `lox_turbomachinery_input` | LOX turbomachinery |
| `lox_connection_input` | LOX chamber connection |
| `methane_preburner_input` | Methane preburner |
| `methane_turbomachinery_input` | Methane turbomachinery |
| `methane_connection_input` | Methane chamber connection |
| `main_chamber_input` | Main chamber |

The frontend reads `/api/state` periodically to refresh the displayed state. This read is a cached-state fetch; it does **not** re-execute Physika. A new calculation is triggered by the **Run in Physika** action, which sends a `POST` request to `/api/scenario`.

---

## Run locally on Windows / PowerShell

There are two local processes: the Physika API and the Vite frontend. Start them in **separate PowerShell terminals**.

### Prerequisites

- Git
- Node.js and npm compatible with the Vite version in `visualization/package-lock.json`
- Docker Desktop **or** a Python environment where the Physika CLI is installed and available on `PATH`

### Option A: Run the backend with Docker (recommended for a fresh clone)

From the repository root:

```powershell
docker build -t everest-physika-api .

docker run --rm --name everest-physika-api `
  -p 8765:10000 `
  -e PORT=10000 `
  -e FRONTEND_ORIGIN=http://localhost:5173 `
  everest-physika-api
```

The Dockerfile installs the CPU runtime and installs Physika from its upstream repository. The bridge listens on the container port `10000`; the command maps it to `http://127.0.0.1:8765` on your machine.

Open a **second PowerShell terminal** and check the API:

```powershell
Invoke-RestMethod http://127.0.0.1:8765/health
Invoke-RestMethod http://127.0.0.1:8765/api/state | ConvertTo-Json -Depth 12
```

The first startup executes the Physika models to create the initial state, so allow that initialization to finish before starting the frontend.

### Option B: Run the backend from an existing Physika Python environment

If Physika is already installed and the `physika` command is available in the active environment, run this from the repository root:

```powershell
# Activate the environment that contains the Physika CLI first.
python src/everest_live_bridge.py
```

The default local API address is `http://127.0.0.1:8765`. You can override the port with the `PORT` environment variable.

### Start the Three.js frontend

In a separate terminal, from the repository root:

```powershell
cd visualization
npm ci
$env:VITE_API_BASE_URL = "http://127.0.0.1:8765"
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`.

**Important:** Set `VITE_API_BASE_URL` before `npm run dev`. The development build reads this variable to find the local Python API. The production build uses the deployed Render API URL configured in `visualization/src/main.js`.

### Build the frontend for production

From `visualization/`:

```powershell
npm ci
npm run build
```

Vite writes the production bundle to `visualization/dist/`.

---

## API reference

The Python bridge exposes these endpoints:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Health check. |
| `GET` | `/api/state` | Returns the current cached inputs, component values, connectivity, transport, and thermal-response indicators. |
| `POST` | `/api/scenario` | Validates the submitted inputs, executes the Physika models, saves the new state, and returns the result. |

Example health check:

```powershell
Invoke-RestMethod https://everest-physika-api.onrender.com/health
```

Example state inspection:

```powershell
Invoke-RestMethod https://everest-physika-api.onrender.com/api/state |
  ConvertTo-Json -Depth 12
```

Example local scenario request:

```powershell
$body = @{
  inputs = @{
    lox_preburner_input = 1.0
    lox_turbomachinery_input = 1.0
    lox_connection_input = 1.0
    methane_preburner_input = 1.0
    methane_turbomachinery_input = 1.0
    methane_connection_input = 1.0
    main_chamber_input = 1.0
  }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod `
  -Method Post `
  -Uri "http://127.0.0.1:8765/api/scenario" `
  -ContentType "application/json" `
  -Body $body
```

The API accepts each scenario input only in the inclusive range `0.0`–`1.0`.

---

## Run the regression tests

Run from the repository root in an environment where the Physika CLI is available:

```powershell
powershell -ExecutionPolicy Bypass -File .\tests\run_physika_regression.ps1
```

The script executes selected positive and negative Physika cases and compares their ordered numerical outputs against expected values using a configured tolerance.

---

## Deployment

The repository includes the backend deployment files:

- `Dockerfile` builds the Python/Physika backend image.
- `render.yaml` defines the Render web service and `/health` health-check route.

The current deployed services are:

- **Frontend (Vercel):** [https://rocket-digital-twin-ruby.vercel.app/](https://rocket-digital-twin-ruby.vercel.app/)
- **Backend (Render):** [https://everest-physika-api.onrender.com](https://everest-physika-api.onrender.com)

For a Vercel deployment from this monorepo, set the project Root Directory to `visualization`, use `npm run build`, and set the output directory to `dist`. For the Render backend, use the repository's root `Dockerfile` and configure `FRONTEND_ORIGIN` to the exact deployed frontend origin.

---

## Repository layout

```text
rocket-engine/
├── engine_model/
│   └── physika/                 # Physika .phyk model programs
├── experiments/                 # Model validation and negative tests
├── src/
│   ├── everest_live_bridge.py   # Physika HTTP API
│   └── everest_dashboard.py     # Static Physika monitor dashboard generator
├── tests/
│   └── run_physika_regression.ps1
├── visualization/
│   ├── index.html
│   ├── package.json
│   └── src/
│       ├── main.js               # Three.js scene + API integration
│       └── style.css
├── docs/
│   └── images/                   # README screenshots
├── Dockerfile
├── render.yaml
└── README.md
```

## Acknowledgements

- [Physika](https://github.com/deepforestsci/physika) for the physical-programming language and runtime used by the model layer.
- [Three.js](https://threejs.org/) for browser-based 3D rendering.
- [Vite](https://vite.dev/) for frontend development and production builds.

## Disclaimer

This repository is an independent educational prototype. It is not an official EVEREST engineering model and is not affiliated with any engine manufacturer. The architecture illustration is conceptual, not to scale, and not suitable for design, testing, certification, or operational use. All displayed model metrics must be interpreted according to the normalized and dimensionless definitions above.
