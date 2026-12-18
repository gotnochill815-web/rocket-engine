<div align="center">

# EVEREST FFSC · Physika-Powered 3D Digital Twin

**An educational, interactive model of a conceptual LOX/methane rocket-engine architecture, using Physika for calculations and Three.js for browser-based visualization.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?logo=vercel)](https://rocket-digital-twin-ruby.vercel.app/)
[![Backend](https://img.shields.io/badge/API-Render-46E3B7?logo=render)](https://everest-physika-api.onrender.com/health)
[![3D](https://img.shields.io/badge/3D-Three.js-black?logo=threedotjs)](https://threejs.org/)
[![Model](https://img.shields.io/badge/Model-Physika-blue)](https://github.com/deepforestsci/physika)

[Open the interactive demo](https://rocket-digital-twin-ruby.vercel.app/) · [View the source code](https://github.com/gotnochill815-web/rocket-engine) · [Check API health](https://everest-physika-api.onrender.com/health)

</div>

> **Scope and accuracy:** This is an educational digital-twin prototype and a normalized architecture model. It is **not** a validated propulsion-performance simulator, engineering drawing, or flight-ready design. The 3D geometry is conceptual and not to scale. Physika currently calculates normalized component states, architecture connectivity, dimensionless series-network transport indicators, and dimensionless chamber/nozzle state-response indicators. It does not calculate real propellant mass flow, pressure, combustion, temperature, heat transfer, thrust, or structural loads.

---

## Preview

### Interactive application

The browser interface combines the Three.js engine scene, component inspection, flow-marker animation, and seven Physika scenario inputs.

![EVEREST dashboard overview with the interactive Three.js model and scenario controls](docs/everest-dashboard-overview.jpg)

### 3D engine architecture

The conceptual assembly shows two represented propellant paths: LOX (cyan) and methane (amber). Each path contains a preburner, turbomachinery, and chamber connection. Both connect to a common main chamber followed by a nozzle.

![Conceptual EVEREST 3D assembly showing the LOX and methane paths](docs/everest-3d-assembly.jpg)

**Live application:** [rocket-digital-twin-ruby.vercel.app](https://rocket-digital-twin-ruby.vercel.app/)

---

## 1. What this project does

- Represents a conceptual full-flow staged-combustion (FFSC) architecture with LOX and methane paths.
- Uses **Physika `.phyk` programs** as the calculation layer.
- Models component response and connectivity for preburners, turbomachinery, connections, the main chamber, and nozzle.
- Calculates a dimensionless three-segment series transport network independently for the LOX and methane paths.
- Calculates coupled, dimensionless response indicators for the chamber and nozzle.
- Exposes seven normalized inputs through the browser UI.
- Runs the Physika programs through a Python HTTP bridge and returns structured JSON.
- Updates the Three.js scene, component status, transport markers, and response indicators from the API state.
- Includes standalone Physika experiments and a PowerShell regression runner.

## 2. System architecture

```mermaid
flowchart TD
    UI[Browser UI<br/>Vite + Three.js]
    INPUTS[Seven normalized scenario inputs]
    API[Python HTTP bridge]
    COMPONENT[Component dynamics<br/>everest_component_dynamics.phyk]
    TRANSPORT[Normalized transport network<br/>everest_normalized_transport_network.phyk]
    THERMAL[Normalized thermal response<br/>everest_normalized_thermal_response.phyk]
    STATE[Combined JSON state]
    SCENE[3D component states<br/>flow markers / response indicators]

    UI --> INPUTS
    INPUTS -->|POST /api/scenario| API
    API --> COMPONENT
    API --> TRANSPORT
    API --> THERMAL
    COMPONENT --> STATE
    TRANSPORT --> STATE
    THERMAL --> STATE
    STATE -->|GET /api/state| UI
    UI --> SCENE
```

### Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Model/calculation layer | [Physika](https://github.com/deepforestsci/physika) | Executes the `.phyk` programs and returns numerical outputs. |
| API bridge | Python standard library (`http.server`, `subprocess`) | Validates inputs, runs Physika models, combines outputs, and serves JSON. |
| 3D frontend | [Three.js](https://threejs.org/) + OrbitControls | Renders and animates the conceptual engine in the browser. |
| Frontend tooling | [Vite](https://vite.dev/) + npm | Local development and production build. |
| Backend packaging/hosting | Docker + [Render](https://render.com/) | Builds and hosts the Physika API. |
| Frontend hosting | [Vercel](https://vercel.com/) | Hosts the browser application. |

### Implemented topology

```text
LOX path:
  LOX preburner -> LOX turbomachinery -> LOX chamber connection --+
                                                                  +-> Main chamber -> Nozzle
Methane path:                                                     |
  Methane preburner -> Methane turbomachinery -> Methane connection+
```

The normalized transport model treats each propellant path as three serial segments. These are mathematical network segments associated with the represented preburner, turbomachinery, and chamber-connection availabilities. They are **not** a detailed internal plumbing or CFD mesh.

---

## 3. What the Physika models calculate

The active backend executes three `.phyk` programs for each submitted scenario:

1. `everest_component_dynamics.phyk`
2. `everest_normalized_transport_network.phyk`
3. `everest_normalized_thermal_response.phyk`

The Python bridge parameterizes the model templates, runs the Physika CLI, parses the numerical outputs, and combines them into one API response.

### 3.1 Component dynamics and architecture connectivity

**File:** `engine_model/physika/everest_component_dynamics.phyk`

Each dynamic component uses a first-order normalized state update:

```math
x_{k+1}=x_k+\alpha\left(x_{target}-x_k\right)
```


For the current component model:

- Initial state: $x_0=0$
- Target state: $x_{target}=1$
- Response fraction: $\alpha=0.1$
- Iterations: 20

For a fully available component, this gives:

```math
x_{20}=1-(1-0.1)^{20}\approx0.878423
```


The component state is multiplied by its installed/availability input. The model uses these component classes:

- `LOXPreburner`
- `LOXTurbomachinery`
- `MethanePreburner`
- `MethaneTurbomachinery`
- `CombustionChamber`
- `ConceptualNozzle`

The propellant path connectivity is calculated as:

```math
C_{LOX}=S_{LOX\ preburner}\,S_{LOX\ turbomachinery}\,A_{LOX\ connection}
```


```math
C_{CH_4}=S_{CH_4\ preburner}\,S_{CH_4\ turbomachinery}\,A_{CH_4\ connection}
```


The combined powerhead and architecture indicators are:

```math
C_{powerhead}=C_{LOX}\,C_{CH_4}
```


```math
C_{architecture}=C_{powerhead}\,S_{chamber}\,S_{nozzle}
```


These are **normalized architecture/connectivity indicators**. They are not component efficiencies, probabilities of successful operation, thrust fractions, or health predictions.

### 3.2 Normalized three-segment transport network

**File:** `engine_model/physika/everest_normalized_transport_network.phyk`

The LOX and methane paths are each represented by three serial segments. For segment availability $a_i$, the model calculates a regularized resistance:

```math
R_i=\frac{1}{a_i+\varepsilon}
```


The raw series-network transport quantity is:

```math
F=\frac{B}{R_1+R_2+R_3}
```


where $B$ is the normalized boundary potential and $\varepsilon$ is the numerical regularization term (`0.000001`). The path transport index is normalized as:

```math
T=\frac{3F}{1+\varepsilon}
```


The model also calculates:

- Two intermediate node potentials for each path.
- Transport through each of the three segments.
- A squared continuity residual:

```math
E=(F_1-F_2)^2+(F_2-F_3)^2
```


- An overall index combining both paths:

```math
T_{overall}=T_{LOX}\,T_{CH_4}
```


All these outputs are **dimensionless**. They are not kg/s, pressure, velocity, or measured propellant flow. The moving markers in the 3D viewer visualize these indices; they are not a time-resolved fluid simulation.

### 3.3 Normalized chamber and nozzle response

**File:** `engine_model/physika/everest_normalized_thermal_response.phyk`

This model is a first-order response surrogate, not a thermodynamics or heat-transfer solver. It calculates:

```math
s_{next}=s_{current}+\beta(s_{target}-s_{current})
```


The current response fractions are:

| State | Response fraction |
|---|---:|
| Chamber | 0.25 |
| Nozzle | 0.20 |

The Python bridge couples the response targets to the transport model:

- Chamber target = overall normalized transport index.
- Nozzle target = mean of the LOX and methane normalized transport indices.

It reports next normalized state, remaining headroom, squared response gap, an overall average state index, and an overall average response-gap indicator.

It does **not** calculate physical temperature, heat flux, combustion temperature, wall temperature, material properties, cooling performance, or engine limits.

### 3.4 Example baseline outputs

The following is an example API snapshot for the baseline case with all seven scenario inputs set to `1.0`. These values are model outputs, not reference engine performance data.

| Output | Example value | Meaning |
|---|---:|---|
| LOX preburner state | 0.8784 | Normalized component response |
| LOX turbomachinery state | 0.8784 | Normalized component response |
| Methane preburner state | 0.8784 | Normalized component response |
| Methane turbomachinery state | 0.8784 | Normalized component response |
| Main chamber state | 0.8784 | Normalized component response |
| Nozzle state | 0.8784 | Normalized component response |
| LOX connectivity | 0.7716 | Product of LOX component/connection states |
| Methane connectivity | 0.7716 | Product of methane component/connection states |
| Powerhead connectivity | 0.5954 | Product of both path connectivity indicators |
| Architecture completeness | 0.4594 | Combined normalized architecture indicator |
| LOX transport index | 1.0000 | Dimensionless network index |
| Methane transport index | 1.0000 | Dimensionless network index |
| Overall transport index | 1.0000 | Product of both path indices |
| Chamber next state | 0.9088 | Normalized response surrogate |
| Nozzle next state | 0.9027 | Normalized response surrogate |
| Overall thermal-state index | 0.9058 | Mean normalized response indicator |

The example values above are rounded for display. The API returns higher-precision values and a generation timestamp.

---

## 4. Scenario inputs and interaction

The browser provides seven inputs. Each slider ranges from `0.00` to `1.00` with a step of `0.05`.

| API input key | UI label | Model meaning |
|---|---|---|
| `lox_preburner_input` | LOX preburner | LOX preburner availability/input |
| `lox_turbomachinery_input` | LOX turbomachinery | LOX turbomachinery availability/input |
| `lox_connection_input` | LOX chamber connection | LOX path connection availability |
| `methane_preburner_input` | Methane preburner | Methane preburner availability/input |
| `methane_turbomachinery_input` | Methane turbomachinery | Methane turbomachinery availability/input |
| `methane_connection_input` | Methane chamber connection | Methane path connection availability |
| `main_chamber_input` | Main chamber | Main chamber availability/input |

The nozzle response exists in the component model, but there is no nozzle slider in the current seven-input browser control set. Its installed value is set in the `.phyk` template.

### Use the live visualization

1. Open the [live EVEREST application](https://rocket-digital-twin-ruby.vercel.app/).
2. **Orbit:** drag with the left mouse button.
3. **Zoom:** scroll the mouse wheel.
4. **Pan:** right-drag.
5. **Inspect:** select an engine assembly to view its component identity and state where supported by the UI.
6. **Flow markers:** use **Pause flow animation** to pause/resume the visual transport markers.
7. **Camera:** use **Reset camera** to restore the initial camera position.
8. **Change a scenario:** adjust one or more of the seven Physika sliders.
9. Press **Run in Physika**. Slider edits are draft values until this button is pressed.
10. Use **Load current Physika inputs** to reload the scenario currently held by the API.
11. Use **Reset inputs to 1.00** to set all sliders to `1.00`; press **Run in Physika** to execute that scenario.

**Important:** The frontend periodically requests `GET /api/state` to refresh the displayed state. This reads the cached state and does not rerun the models. Pressing **Run in Physika** sends `POST /api/scenario`, which executes the Physika programs.

---

## 5. API reference

The Python bridge exposes:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Health check; returns `{"status":"bridge_online"}` when running. |
| `GET` | `/api/state` | Returns the currently cached scenario, components, connectivity, transport, and response indicators. |
| `POST` | `/api/scenario` | Validates the seven inputs, executes the Physika models, saves the result, and returns the new state. |

### Check the deployed API

```powershell
Invoke-RestMethod https://everest-physika-api.onrender.com/health

Invoke-RestMethod https://everest-physika-api.onrender.com/api/state |
  ConvertTo-Json -Depth 12
```

### Submit a scenario to a local API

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

Inputs must be finite numeric values in the inclusive range `0.0`–`1.0`. Unknown input keys are rejected.

---

## 6. Run locally on Windows / PowerShell

The local application uses two processes: the Python/Physika backend and the Vite frontend. Start them in **separate PowerShell terminals**.

### Prerequisites

- Git
- Docker Desktop **or** a Python environment with the Physika CLI installed and available on `PATH`
- Node.js and npm compatible with the Vite version declared in `visualization/package-lock.json`

### 6.1 Clone the repository

```powershell
git clone https://github.com/gotnochill815-web/rocket-engine.git
cd rocket-engine
```

### 6.2 Start the backend with Docker (recommended for a fresh setup)

From the repository root:

```powershell
docker build -t everest-physika-api .

docker run --rm --name everest-physika-api `
  -p 8765:10000 `
  -e PORT=10000 `
  -e FRONTEND_ORIGIN=http://localhost:5173 `
  everest-physika-api
```

The container listens on port `10000`; the command exposes it locally at `http://127.0.0.1:8765`.

In another PowerShell terminal, check that it is ready:

```powershell
Invoke-RestMethod http://127.0.0.1:8765/health
Invoke-RestMethod http://127.0.0.1:8765/api/state | ConvertTo-Json -Depth 12
```

The backend executes the initial scenario during startup. Wait for its initialization to finish before starting the frontend.

### 6.3 Alternative: start the backend from an existing Physika environment

If the `physika` CLI is already installed and available in the active Python environment, run this from the repository root:

```powershell
# Activate the Python environment that contains the Physika CLI first.
python src/everest_live_bridge.py
```

The backend defaults to port `8765`. To change it, set `PORT` before launching the process.

### 6.4 Start the Three.js frontend

Open a separate PowerShell terminal:

```powershell
cd rocket-engine\visualization
npm ci
$env:VITE_API_BASE_URL = "http://127.0.0.1:8765"
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`.

Set `VITE_API_BASE_URL` **before** starting Vite. The development frontend uses this variable to locate the local backend. The production frontend uses the deployed Render API URL defined in `visualization/src/main.js`.

### 6.5 Build the frontend

From `visualization/`:

```powershell
npm ci
npm run build
```

Vite writes the production bundle to `visualization/dist/`.

---

## 7. Run the regression tests

The regression runner is `tests/run_physika_regression.ps1`. It invokes selected `.phyk` cases, extracts numerical outputs, and compares them to expected values using a configured tolerance.

Run it from the repository root in an environment where the Physika CLI is available:

```powershell
powershell -ExecutionPolicy Bypass -File .\tests\run_physika_regression.ps1
```

The runner currently includes checks for complete/incomplete architecture, transition accuracy, and healthy/incomplete component monitoring. Additional standalone experiment files are available under `experiments/`.

---

## 8. Complete project file guide

### 8.1 Backend and deployment files

| File | Purpose |
|---|---|
| `src/everest_live_bridge.py` | Main Python API. Validates inputs, writes active `.phyk` files under `outputs/`, runs the component, transport, and thermal Physika programs, combines their outputs, and serves `/health`, `/api/state`, and `/api/scenario`. |
| `src/everest_dashboard.py` | Runs the healthy and incomplete monitor `.phyk` examples and generates a static HTML status dashboard under `outputs/`. |
| `Dockerfile` | Builds the backend image, installs CPU PyTorch and Physika from its upstream repository, and launches the bridge. |
| `render.yaml` | Render web-service declaration and health-check configuration. |
| `.dockerignore` | Excludes unnecessary local files from the Docker build context. |
| `.gitignore` | Excludes virtual environments, secrets, generated outputs, caches, and frontend build/dependency folders. |

### 8.2 Main Physika model files

All active model programs are in `engine_model/physika/`.

| File | What it represents |
|---|---|
| `everest_component_dynamics.phyk` | **Active component model.** First-order normalized state updates, component states, LOX/methane path connectivity, powerhead connectivity, and architecture completeness. |
| `everest_normalized_transport_network.phyk` | **Active transport model.** Three serial availability/resistance segments per path, node potentials, segment transport values, continuity residuals, and the combined transport index. |
| `everest_normalized_thermal_response.phyk` | **Active response model.** Coupled chamber/nozzle normalized state updates, headroom, response gaps, and combined response indicators. |
| `everest_component_hierarchy.phyk` | Component-class and subsystem hierarchy representation; qualitative topology/connectivity model. |
| `everest_engine.phyk` | Top-level LOX/methane path and shared chamber architecture-presence model. |
| `everest_ffsc_architecture.phyk` | Compact FFSC architecture-presence check using the two paths and common chamber. |
| `everest_integrated_twin.phyk` | Earlier integrated topology plus generic first-order status-filter demonstration; not the active three-model API pipeline. |
| `everest_monitor_snapshot.phyk` | Architecture monitor snapshot and generic status-filter example used by monitoring tests/dashboard. |
| `everest_public_reference.phyk` | Stores public reference values represented in Physika, including the announced reference thrust and throttle range. |
| `everest_quantitative_reference.phyk` | Illustrative linear scaling of reference thrust by selected throttle, with a range-validity indicator. It is not a measured thrust model. |
| `everest_throttle_reference.phyk` | Simple reference-thrust/throttle calculation; the scaling is illustrative. |
| `everest_throttle_validation.phyk` | Checks whether a selected throttle command is within the stated 0.50–1.10 range. It validates a command; it does not simulate engine performance. |
| `everest_throttle_invalid_test.phyk` | Negative/invalid-throttle test case. |
| `everest_scenario_template.phyk` | Parameterized seven-input architecture/connectivity template used by scenario-oriented experiments. |
| `everest_visualization_state.phyk` | Emits component-level qualitative state values for a visualization-oriented architecture representation. |

### 8.3 Experiments and validation files

The `.phyk` files in `experiments/` are standalone model experiments, checks, or negative cases. They are not all part of the live API request path.

| Path / files | Purpose indicated by the experiment set |
|---|---|
| `experiments/component_hierarchy_validation/chamber_input.phyk` | Chamber-input hierarchy validation case. |
| `experiments/component_hierarchy_validation/lox_connection_input.phyk` | LOX connection input validation case. |
| `experiments/component_hierarchy_validation/lox_preburner_input.phyk` | LOX preburner input validation case. |
| `experiments/component_hierarchy_validation/lox_turbomachinery_input.phyk` | LOX turbomachinery input validation case. |
| `experiments/component_hierarchy_validation/methane_connection_input.phyk` | Methane connection input validation case. |
| `experiments/component_hierarchy_validation/methane_preburner_input.phyk` | Methane preburner input validation case. |
| `experiments/component_hierarchy_validation/methane_turbomachinery_input.phyk` | Methane turbomachinery input validation case. |
| `experiments/component_hierarchy_validation/nozzle_input.phyk` | Nozzle input hierarchy validation case. |
| `experiments/component_parser_tests/test_nested_method.phyk` | Nested method/parser test. |
| `experiments/component_parser_tests/test_repeated_methods.phyk` | Repeated method/parser test. |
| `experiments/everest_bad_function_dimension.phyk` | Invalid function-dimension/type behavior test. |
| `experiments/everest_convergence_study.phyk` | Numerical convergence study. |
| `experiments/everest_dynamic_response_demo.phyk` | Dynamic-response demonstration. |
| `experiments/everest_dynamic_response_refined.phyk` | Refined dynamic-response experiment. |
| `experiments/everest_integrated_negative_test.phyk` | Negative/incomplete integrated-architecture case. |
| `experiments/everest_invalid_throttle_test.phyk` | Invalid throttle input test. |
| `experiments/everest_missing_chamber_test.phyk` | Missing-chamber architecture case. |
| `experiments/everest_monitor_negative_test.phyk` | Incomplete/negative monitoring case. |
| `experiments/everest_numerical_accuracy.phyk` | Numerical accuracy experiment. |
| `experiments/everest_numerical_verification.phyk` | Numerical verification case. |
| `experiments/everest_numerical_verification_tight.phyk` | Tighter-tolerance numerical verification case. |
| `experiments/everest_reusable_euler.phyk` | Euler integration / reusable response experiment. |
| `experiments/everest_status_transition_test.phyk` | Status-transition behavior test. |
| `experiments/everest_thermal_baseline_test.phyk` | Baseline normalized thermal-response case. |
| `experiments/everest_thermal_slow_response_test.phyk` | Slower normalized response experiment. |
| `experiments/everest_throttle_boundary_0_50.phyk` | Lower stated throttle-boundary case (0.50). |
| `experiments/everest_throttle_boundary_1_10.phyk` | Upper stated throttle-boundary case (1.10). |
| `experiments/everest_topology_negative_test.phyk` | Negative topology/connectivity case. |
| `experiments/everest_transition_accuracy_negative_test.phyk` | Negative transition-accuracy case. |
| `experiments/everest_transition_accuracy_test.phyk` | Transition-accuracy case. |
| `experiments/everest_transport_failure_test.phyk` | Transport-network failure case. |
| `experiments/everest_transport_partial_test.phyk` | Partial transport availability case. |
| `experiments/phase1_gradient_check.phyk` | Phase 1 gradient/autodifferentiation check. |
| `experiments/phase1_invalid_units.phyk` | Phase 1 invalid-unit check. |
| `experiments/phase1_units_check.phyk` | Phase 1 dimensional/unit consistency check. |
| `experiments/phase2_dynamic_state.phyk` | Phase 2 dynamic-state experiment. |
| `experiments/physika_class_check.phyk` | Physika class/type behavior check. |
| `experiments/physika_modular_response_class.phyk` | Modular response-class experiment. |
| `experiments/physika_stateful_response_class.phyk` | Stateful response-class experiment. |

### 8.4 Frontend files

| File | Purpose |
|---|---|
| `visualization/index.html` | Main browser page, 3D viewport, sidebar, controls, and explanatory text. |
| `visualization/src/main.js` | Three.js scene and engine geometry, orbit controls, component selection/status, marker animation, thermal indicators, API polling, and seven-input scenario controls. |
| `visualization/src/style.css` | Application layout, styling, cards, responsive behavior, and control appearance. |
| `visualization/package.json` | Frontend package metadata and `dev` / `build` scripts; dependencies include Three.js and Vite. |
| `visualization/package-lock.json` | Locked npm dependency versions. |
| `visualization/vite.config.js` | Vite configuration. |
| `visualization/vercel.json` | Vercel frontend deployment configuration. |
| `visualization/.gitignore` | Frontend-specific ignore rules. |
| `visualization/public/favicon.svg` | Browser favicon. |
| `visualization/public/icons.svg` | SVG icon sprite. |
| `visualization/src/assets/hero.png` | Existing frontend image asset. |
| `visualization/src/assets/javascript.svg` | Existing Vite starter asset. |
| `visualization/src/assets/vite.svg` | Existing Vite starter asset. |
| `visualization/src/counter.js` | Vite starter/demo module; not part of the core EVEREST model pipeline. |

### 8.5 Documentation, screenshots, and tests

| File | Purpose |
|---|---|
| `docs/everest-dashboard-overview.jpg` | README screenshot of the application/dashboard. |
| `docs/everest-3d-assembly.jpg` | README screenshot of the conceptual 3D engine assembly. |
| `docs/astrobase_everest_source.html` | Saved copy of the public reference article used during architecture research. |
| `docs/everest_reference.md` | Reference-document placeholder currently present in the repository. |
| `tests/run_physika_regression.ps1` | PowerShell regression runner for selected Physika cases. |

---

## 9. Deployment

The deployed application consists of two services:

| Service | URL | Role |
|---|---|---|
| Frontend (Vercel) | [rocket-digital-twin-ruby.vercel.app](https://rocket-digital-twin-ruby.vercel.app/) | Browser UI and Three.js visualization. |
| Backend (Render) | [everest-physika-api.onrender.com](https://everest-physika-api.onrender.com) | Python bridge and Physika execution. |

### Vercel configuration

For a deployment from this repository:

- Root Directory: `visualization`
- Build command: `npm run build`
- Output directory: `dist`

The production API URL is configured in `visualization/src/main.js` and points to the Render backend.

### Render configuration

The repository includes a root `Dockerfile` and `render.yaml`. The Render service uses the Dockerfile and health-check path `/health`. Set `FRONTEND_ORIGIN` to the exact Vercel origin, for example:

```text
https://rocket-digital-twin-ruby.vercel.app
```

---

## 10. Important model limitations

The current model is a **coupled normalized architecture prototype**. It demonstrates how changes to component-availability inputs propagate through component-state, path-connectivity, normalized transport, and normalized response calculations.

It does not currently solve:

- Real LOX or methane mass-flow rates.
- Fluid pressure, pressure drop in physical units, density, velocity, or compressible-flow behavior.
- Injector atomization, combustion chemistry, mixture ratio, or combustion stability.
- Chamber/nozzle gas temperatures or heat-transfer rates.
- Regenerative-cooling performance or wall-temperature fields.
- Turbine/pump thermodynamics, shaft power, rotor dynamics, or cavitation.
- Nozzle expansion, thrust, specific impulse, or launch/flight performance.
- CFD, FEA, fatigue, stress, or structural qualification.

The 3D model is an explanatory visualization of the represented topology. Its geometry is conceptual, not an EVEREST CAD model. Animated flow markers are visual indicators driven by normalized network outputs; they are not simulated fluid particles.

A future physics upgrade would require dimensioned geometry, propellant and material properties, boundary conditions, appropriate physical equations/solvers, and validation against trusted reference or test data. Those capabilities should not be implied by the current outputs.

---

## 11. Project status and remaining work

This checklist separates capabilities that are implemented in the current repository from work that would be needed to evolve the educational prototype into a physically based engineering simulation. A checked item means the corresponding software/model feature exists in this repository; it does **not** mean the model has been validated for real-engine design or operation.

### Implemented in the current prototype

- [x] Physika component-response model for the represented LOX and methane preburners, turbomachinery, chamber, and conceptual nozzle.
- [x] Normalized LOX and methane path-connectivity calculations.
- [x] Combined powerhead-connectivity and architecture-completeness indicators.
- [x] Three-segment normalized transport-network model for each propellant path.
- [x] Intermediate node-potential, segment-transport, and continuity-residual outputs.
- [x] Coupled dimensionless chamber/nozzle response surrogate.
- [x] Python bridge that validates seven inputs, executes the three active `.phyk` models, and returns a combined JSON state.
- [x] `GET /health`, `GET /api/state`, and `POST /api/scenario` API endpoints.
- [x] Three.js conceptual 3D engine visualization with orbit, zoom, pan, component inspection, and flow-marker animation.
- [x] Seven browser scenario sliders and an explicit **Run in Physika** action.
- [x] Render backend and Vercel frontend deployment configuration.
- [x] Standalone Physika experiments and a PowerShell regression-test runner.
- [x] README documentation of the equations, active model files, experiments, setup, and API.

### Remaining work for a higher-fidelity physical model

The items below are **not implemented in the active three-model API pipeline**. They require new physical assumptions, inputs, model code, and verification before they can be represented as calculated engine performance.

- [ ] Define a physical-model requirements document: intended operating envelope, fidelity level, input/output quantities, assumptions, and validation targets.
- [ ] Obtain dimensioned, authoritative geometry or clearly specified reference geometry for the engine components and flow passages.
- [ ] Define LOX and methane inlet conditions and use appropriate thermophysical-property data over the intended operating range.
- [ ] Replace the dimensionless availability network with a physically dimensioned flow/pressure network using consistent units, boundary conditions, and mass-conservation equations.
- [ ] Add pressure-drop and compressible-flow relationships where applicable, with documented regimes and assumptions.
- [ ] Add pump/turbine models with defensible performance maps or explicitly documented surrogate data; include shaft-power coupling only when the required inputs are available.
- [ ] Add a combustion/chamber model with specified propellant conditions, mixture assumptions, energy balance, and suitable chemistry/property sources.
- [ ] Add a nozzle model for compressible expansion and calculate thrust and specific impulse only when chamber conditions, gas properties, and nozzle geometry are defined.
- [ ] Add a physical thermal model for gas-to-wall heat transfer and cooling passages, with material properties and boundary conditions.
- [ ] Validate each physical submodel against trusted reference calculations, published data, or test data; document error metrics and uncertainty.
- [ ] Add coupled-system verification across component, flow, combustion, thermal, and nozzle models.
- [ ] Add sensitivity and uncertainty analysis for important inputs and model assumptions.
- [ ] Expand automated tests to cover API scenarios, model coupling, edge cases, units, and numerical convergence.
- [ ] Add reproducible scenario files and machine-readable result exports for comparisons between model versions.
- [ ] Decide whether a higher-fidelity CFD/FEA workflow is needed; integrate specialist solvers only when geometry, boundary conditions, and validation data are available.

### Visualization and product improvements

These are visualization/product tasks, not new physics calculations:

- [ ] Add plots for component response, path connectivity, normalized segment transport, and chamber/nozzle response history.
- [ ] Add a scenario comparison view (baseline versus modified inputs) with exportable results.
- [ ] Show units, normalization, source model, and scenario timestamp beside every displayed metric.
- [ ] Add a clear distinction in the UI between calculated Physika outputs and illustrative 3D animation/geometry.
- [ ] Add automated frontend build checks and an end-to-end API/frontend smoke test to the deployment workflow.

**Completion rule:** Do not check off a physical-model item merely because a visual element has been added. Check it only after the governing equations, required inputs, units, implementation, tests, and validation evidence are documented.

---

## Acknowledgements

- [Physika](https://github.com/deepforestsci/physika) for the physical-programming language/runtime used for the model layer.
- [Three.js](https://threejs.org/) for browser-based 3D rendering.
- [Vite](https://vite.dev/) for frontend development and production builds.
- [Render](https://render.com/) and [Vercel](https://vercel.com/) for deployment hosting.

## Disclaimer

This is an independent educational prototype. It is not an official EVEREST engineering model and is not affiliated with an engine manufacturer. The visualized architecture is conceptual, not to scale, and is not suitable for design, fabrication, testing, certification, or operation. Publicly reported reference values are identified as such; illustrative model outputs and assumptions are not measured engine data.
