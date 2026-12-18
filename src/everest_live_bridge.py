import json
import math
import os
import re
import shutil
import subprocess
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "engine_model" / "physika" / "everest_component_dynamics.phyk"
ACTIVE_MODEL = ROOT / "outputs" / "everest_active_scenario.phyk"
STATE_FILE = ROOT / "outputs" / "everest_scenario_state.json"
TRANSPORT_TEMPLATE = ROOT / "engine_model" / "physika" / "everest_normalized_transport_network.phyk"
ACTIVE_TRANSPORT_MODEL = ROOT / "outputs" / "everest_active_transport_network.phyk"
THERMAL_TEMPLATE = ROOT / "engine_model" / "physika" / "everest_normalized_thermal_response.phyk"
ACTIVE_THERMAL_MODEL = ROOT / "outputs" / "everest_active_thermal_response.phyk"

HOST = "0.0.0.0"
PORT = int(os.environ.get("PORT", "8765"))
FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "").rstrip("/")

DEFAULT_INPUTS = {
    "lox_preburner_input": 1.0,
    "lox_turbomachinery_input": 1.0,
    "lox_connection_input": 1.0,
    "methane_preburner_input": 1.0,
    "methane_turbomachinery_input": 1.0,
    "methane_connection_input": 1.0,
    "main_chamber_input": 1.0,
}

INPUT_LOCK = threading.RLock()

NUMBER_PATTERN = re.compile(
    r"^\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)\s+∈\s+ℝ\s*$"
)

OUTPUT_NAMES = [
    "lox_preburner",
    "lox_turbomachinery",
    "lox_connection",
    "lox_path_connectivity",
    "methane_preburner",
    "methane_turbomachinery",
    "methane_connection",
    "methane_path_connectivity",
    "powerhead_connectivity",
    "main_chamber",
    "nozzle",
    "architecture_completeness",
]


def load_saved_inputs():
    if STATE_FILE.exists():
        try:
            saved = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            inputs = saved.get("inputs", {})
            return validate_inputs(inputs, DEFAULT_INPUTS.copy())
        except Exception as exc:
            print(f"[Bridge] Could not load saved scenario: {exc}")

    return DEFAULT_INPUTS.copy()


def validate_inputs(values, base=None):
    result = dict(base or DEFAULT_INPUTS)

    if not isinstance(values, dict):
        raise ValueError("Inputs must be a JSON object.")

    unknown = set(values) - set(DEFAULT_INPUTS)
    if unknown:
        raise ValueError(f"Unknown inputs: {sorted(unknown)}")

    for key, raw_value in values.items():
        try:
            value = float(raw_value)
        except (TypeError, ValueError):
            raise ValueError(f"{key} must be numeric.")

        if not math.isfinite(value) or not 0.0 <= value <= 1.0:
            raise ValueError(f"{key} must be between 0.0 and 1.0.")

        result[key] = value

    return result


def create_active_model(inputs):
    if not TEMPLATE.exists():
        raise FileNotFoundError(f"Physika template not found: {TEMPLATE}")

    source = TEMPLATE.read_text(encoding="utf-8-sig")

    for key, value in inputs.items():
        pattern = re.compile(
            rf"(?m)^({re.escape(key)}:\s*ℝ\s*=\s*)"
            rf"[-+]?(?:\d+(?:\.\d*)?|\.\d+)"
            rf"(\s*)$"
        )

        source, count = pattern.subn(
            lambda match: match.group(1) + f"{value:.6f}" + match.group(2),
            source
        )

        if count != 1:
            raise RuntimeError(
                f"Expected exactly one declaration for {key}, found {count}."
            )

    ACTIVE_MODEL.parent.mkdir(parents=True, exist_ok=True)
    ACTIVE_MODEL.write_text(source, encoding="utf-8")



def create_active_transport_model(inputs):
    source = TRANSPORT_TEMPLATE.read_text(encoding="utf-8")
    lines = source.splitlines(keepends=True)

    input_mapping = {
        "lox_preburner_availability": "lox_preburner_input",
        "lox_turbomachinery_availability": "lox_turbomachinery_input",
        "lox_connection_availability": "lox_connection_input",
        "methane_preburner_availability": "methane_preburner_input",
        "methane_turbomachinery_availability": "methane_turbomachinery_input",
        "methane_connection_availability": "methane_connection_input",
    }

    for model_key, input_key in input_mapping.items():
        matches = []

        for index, line in enumerate(lines):
            content = line.rstrip("\r\n")
            tokens = content.split()

            if (
                len(tokens) != 5
                or tokens[0] != model_key
                or tokens[1] != ":"
                or tokens[3] != "="
            ):
                continue

            try:
                float(tokens[4])
            except ValueError:
                continue

            left, separator, right = content.partition("=")
            if separator:
                matches.append((index, left, right, content))

        if len(matches) != 1:
            raise RuntimeError(
                f"Expected exactly one declaration for {model_key}, "
                f"found {len(matches)}."
            )

        index, left, right, content = matches[0]

        try:
            value = float(inputs[input_key])
        except (ValueError, TypeError, KeyError) as exc:
            raise RuntimeError(
                f"Invalid input value for {input_key}."
            ) from exc

        if not 0.0 <= value <= 1.0:
            raise ValueError(f"{input_key} must be between 0.0 and 1.0.")

        trailing = right[len(right.rstrip(" \t")):]
        newline = lines[index][len(content):]
        lines[index] = left + "= " + f"{value:.6f}" + trailing + newline

    ACTIVE_TRANSPORT_MODEL.parent.mkdir(parents=True, exist_ok=True)
    ACTIVE_TRANSPORT_MODEL.write_bytes("".join(lines).encode("utf-8"))


def execute_transport_physika(inputs, executable, env):
    create_active_transport_model(inputs)

    result = subprocess.run(
        [executable, str(ACTIVE_TRANSPORT_MODEL)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=60
    )

    if result.returncode != 0:
        raise RuntimeError(
            "Transport Physika execution failed:\n"
            f"{result.stdout}\n{result.stderr}"
        )

    values = []

    for line in result.stdout.splitlines():
        match = NUMBER_PATTERN.match(line)
        if match:
            values.append(float(match.group(1)))

    if len(values) != 15:
        raise RuntimeError(
            f"Expected 15 transport outputs, received {len(values)}.\n"
            f"Output:\n{result.stdout}"
        )

    return {
        "units": "dimensionless",
        "model": ACTIVE_TRANSPORT_MODEL.name,
        "lox": {
            "normalized_transport_index": values[0],
            "node_potentials": [values[1], values[2]],
            "segment_transport": [values[3], values[4], values[5]],
            "continuity_residual_sq": values[6]
        },
        "methane": {
            "normalized_transport_index": values[7],
            "node_potentials": [values[8], values[9]],
            "segment_transport": [values[10], values[11], values[12]],
            "continuity_residual_sq": values[13]
        },
        "overall_transport_index": values[14]
    }


def execute_thermal_physika(component_values, transport, executable, env):
    if len(component_values) != 12:
        raise RuntimeError("Thermal model received an invalid component output vector.")

    if not transport or "lox" not in transport or "methane" not in transport:
        raise RuntimeError("Thermal model requires both transport paths.")

    chamber_current = float(component_values[9])
    nozzle_current = float(component_values[10])

    lox_index = float(transport["lox"]["normalized_transport_index"])
    methane_index = float(transport["methane"]["normalized_transport_index"])
    overall_index = float(transport["overall_transport_index"])

    thermal_inputs = {
        "chamber_state_current": chamber_current,
        "chamber_state_target": overall_index,
        "nozzle_state_current": nozzle_current,
        "nozzle_state_target": (lox_index + methane_index) / 2.0,
    }

    for key, value in thermal_inputs.items():
        if not math.isfinite(value) or not 0.0 <= value <= 1.0:
            raise ValueError(
                f"Thermal input {key} must be finite and between 0.0 and 1.0."
            )

    source = THERMAL_TEMPLATE.read_text(encoding="utf-8")
    lines = source.splitlines(keepends=True)

    for model_key, value in thermal_inputs.items():
        matches = []

        for index, line in enumerate(lines):
            content = line.rstrip("\r\n")
            tokens = content.split()

            if (
                len(tokens) != 5
                or tokens[0] != model_key
                or tokens[1] != ":"
                or tokens[3] != "="
            ):
                continue

            try:
                float(tokens[4])
            except ValueError:
                continue

            matches.append((index, content))

        if len(matches) != 1:
            raise RuntimeError(
                f"Expected exactly one thermal declaration for {model_key}, "
                f"found {len(matches)}."
            )

        index, content = matches[0]
        left, separator, right = content.partition("=")

        if not separator:
            raise RuntimeError(f"Invalid thermal declaration: {model_key}")

        trailing = right[len(right.rstrip(" \t")):]
        newline = lines[index][len(content):]

        lines[index] = (
            left + "= " + f"{value:.17g}" + trailing + newline
        )

    ACTIVE_THERMAL_MODEL.parent.mkdir(parents=True, exist_ok=True)
    ACTIVE_THERMAL_MODEL.write_bytes("".join(lines).encode("utf-8"))

    result = subprocess.run(
        [executable, str(ACTIVE_THERMAL_MODEL)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=60,
    )

    if result.returncode != 0:
        raise RuntimeError(
            f"Thermal Physika execution failed:\n"
            f"{result.stdout}\n{result.stderr}"
        )

    values = []

    for line in result.stdout.splitlines():
        match = NUMBER_PATTERN.match(line)
        if match:
            values.append(float(match.group(1)))

    if len(values) != 8:
        raise RuntimeError(
            f"Expected 8 thermal outputs, received {len(values)}.\n"
            f"Output:\n{result.stdout}"
        )

    return {
        "units": "dimensionless",
        "model": ACTIVE_THERMAL_MODEL.name,
        "interpretation": (
            "Normalized state-response surrogate; not physical temperature "
            "or heat-transfer prediction."
        ),
        "coupling": {
            "chamber_current_source": "component_dynamics.main_chamber",
            "chamber_target_source": "transport.overall_transport_index",
            "nozzle_current_source": "component_dynamics.nozzle",
            "nozzle_target_source": (
                "mean of LOX and methane normalized transport indices"
            ),
        },
        "inputs": thermal_inputs,
        "chamber": {
            "state_next": values[0],
            "remaining_headroom": values[1],
            "response_gap_sq": values[2],
        },
        "nozzle": {
            "state_next": values[3],
            "remaining_headroom": values[4],
            "response_gap_sq": values[5],
        },
        "overall_thermal_state_index": values[6],
        "overall_response_gap_sq": values[7],
    }


def execute_physika(inputs):
    executable = shutil.which("physika")

    if executable is None:
        raise RuntimeError("Physika CLI not found. Activate the project .venv.")

    create_active_model(inputs)

    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"

    result = subprocess.run(
        [executable, str(ACTIVE_MODEL)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=60
    )

    if result.returncode != 0:
        raise RuntimeError(
            f"Physika execution failed:\n{result.stdout}\n{result.stderr}"
        )

    values = []

    for line in result.stdout.splitlines():
        match = NUMBER_PATTERN.match(line)
        if match:
            values.append(float(match.group(1)))

    if len(values) != 12:
        raise RuntimeError(
            f"Expected 12 Physika outputs, received {len(values)}.\n"
            f"Output:\n{result.stdout}"
        )

    transport = execute_transport_physika(inputs, executable, env)
    thermal = execute_thermal_physika(values, transport, executable, env)

    components = {}

    component_mapping = {
        "lox_preburner": values[0],
        "lox_turbomachinery": values[1],
        "lox_chamber_connection": values[2],
        "methane_preburner": values[4],
        "methane_turbomachinery": values[5],
        "methane_chamber_connection": values[6],
        "main_chamber": values[9],
        "nozzle": values[10],
        "architecture_complete": values[11],
    }

    for key, value in component_mapping.items():
        components[key] = {
            "value": value,
            "present": value > 0.001
        }

    calculated = {
        "lox_connectivity": values[3],
        "methane_connectivity": values[7],
        "powerhead_connectivity": values[8],
        "overall_connectivity": values[11],
    }

    return {
        "connected": True,
        "source": "Physika runtime",
        "model": ACTIVE_MODEL.name,
        "template": TEMPLATE.name,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "inputs": inputs,
        "components": components,
        "calculated": calculated,
        "transport": transport,
        "thermal": thermal,
    }


def save_state(inputs, state):
    STATE_FILE.write_text(
        json.dumps({"inputs": inputs, "state": state}, indent=2),
        encoding="utf-8"
    )


class Handler(BaseHTTPRequestHandler):

    def end_headers(self):
        origin = self.headers.get("Origin", "").rstrip("/")
        allowed_origins = {FRONTEND_ORIGIN, "http://127.0.0.1:5173", "http://localhost:5173"}
        if origin and (not FRONTEND_ORIGIN or origin in allowed_origins):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        origin = self.headers.get("Origin", "").rstrip("/")
        allowed_origins = {FRONTEND_ORIGIN, "http://127.0.0.1:5173", "http://localhost:5173"}
        if FRONTEND_ORIGIN and origin not in allowed_origins:
            self.send_json(403, {"error": "Origin not allowed"})
            return
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def send_json(self, status, payload):
        body = json.dumps(payload, indent=2).encode("utf-8")

        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            print("[HTTP] Client disconnected before receiving response.")

    def do_GET(self):
        global CURRENT_STATE

        if self.path == "/health":
            self.send_json(200, {"status": "bridge_online"})
            return

        if self.path != "/api/state":
            self.send_json(404, {"error": "Endpoint not found"})
            return

        with INPUT_LOCK:
            self.send_json(200, CURRENT_STATE)

    def do_POST(self):
        global CURRENT_INPUTS, CURRENT_STATE

        if self.path != "/api/scenario":
            self.send_json(404, {"error": "Endpoint not found"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))

            if length <= 0 or length > 8192:
                raise ValueError("Invalid request body size.")

            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            incoming = payload.get("inputs", payload)

            with INPUT_LOCK:
                new_inputs = validate_inputs(incoming, CURRENT_INPUTS)

                # Physika executes the newly parameterized .phyk model.
                new_state = execute_physika(new_inputs)

                save_state(new_inputs, new_state)

                CURRENT_INPUTS = new_inputs
                CURRENT_STATE = new_state

            print(
                "[Physika] Scenario executed | "
                f"LOX={new_state['calculated']['lox_connectivity']:.3f} | "
                f"Methane={new_state['calculated']['methane_connectivity']:.3f} | "
                f"Overall={new_state['calculated']['overall_connectivity']:.3f}"
            )

            self.send_json(200, new_state)

        except (ValueError, json.JSONDecodeError) as exc:
            self.send_json(400, {"connected": False, "error": str(exc)})

        except Exception as exc:
            print(f"[Physika ERROR] {exc}")
            self.send_json(503, {"connected": False, "error": str(exc)})

    def log_message(self, fmt, *args):
        print("[HTTP]", fmt % args)


CURRENT_INPUTS = load_saved_inputs()
CURRENT_STATE = execute_physika(CURRENT_INPUTS)


if __name__ == "__main__":
    print("=" * 55)
    print("EVEREST PHYSIKA SCENARIO SERVER")
    print("=" * 55)
    print(f"Template: {TEMPLATE}")
    print(f"Active model: {ACTIVE_MODEL}")
    print(f"API: http://{HOST}:{PORT}/api/state")
    print(f"Scenario POST: http://{HOST}:{PORT}/api/scenario")
    print("Press Ctrl+C to stop.")

    server = ThreadingHTTPServer((HOST, PORT), Handler)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Physika bridge...")
    finally:
        server.server_close()
