import os

os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"

import warnings

warnings.filterwarnings("ignore")

import cv2
import numpy as np
from flask import Flask, Response, render_template, jsonify
from tflite_runtime.interpreter import Interpreter
import threading
import time
from collections import deque, Counter
import platform
from typing import Optional

# =========================
# CONFIGURACIÓN
# =========================

CONF_THRESHOLD = 0.55
MARGIN_THRESHOLD = 0.08

labels = ["Corn Saludable", "Corn espora", "Corn plaga"]

# =========================
# CARGAR MODELO
# =========================

interpreter = Interpreter(model_path="model.tflite")
interpreter.allocate_tensors()

input_details = interpreter.get_input_details()
output_details = interpreter.get_output_details()

height = input_details[0]["shape"][1]
width = input_details[0]["shape"][2]


class StepperController:
    def __init__(self):
        self.min_pos = -2048
        self.max_pos = 2048
        self.step = 32
        self.step_delay = 0.0015
        self.current_pos = 0
        self._lock = threading.Lock()
        self.backend_name = "mock"
        self._backend = None

        self._in1 = int(os.getenv("STEPPER_IN1", "3"))
        self._in2 = int(os.getenv("STEPPER_IN2", "5"))
        self._in3 = int(os.getenv("STEPPER_IN3", "6"))
        self._in4 = int(os.getenv("STEPPER_IN4", "9"))
        self._pins = [self._in1, self._in2, self._in3, self._in4]

        self._sequence = [
            (1, 0, 0, 0),
            (1, 1, 0, 0),
            (0, 1, 0, 0),
            (0, 1, 1, 0),
            (0, 0, 1, 0),
            (0, 0, 1, 1),
            (0, 0, 0, 1),
            (1, 0, 0, 1),
        ]
        self._seq_index = 0

        self._init_backend()
        self._safe_release()

    def _init_backend(self):
        backend = self._try_periphery_gpio()
        if backend is not None:
            self._backend = backend
            self.backend_name = "periphery-gpio"
            return

        backend = self._try_gpiod_gpio()
        if backend is not None:
            self._backend = backend
            self.backend_name = "gpiod"
            return

        backend = self._try_sysfs_gpio()
        if backend is not None:
            self._backend = backend
            self.backend_name = "sysfs-gpio"
            return

        self._backend = MockGpioBackend()
        self.backend_name = "mock"

    def _try_periphery_gpio(self):
        try:
            from periphery import GPIO  # type: ignore

            return PeripheryGpioBackend(GPIO, self._pins)
        except Exception:
            return None

    def _try_gpiod_gpio(self):
        try:
            import gpiod  # type: ignore

            return GpiodBackend(gpiod, self._pins)
        except Exception:
            return None

    def _try_sysfs_gpio(self):
        try:
            return SysfsGpioBackend(self._pins)
        except Exception:
            return None

    def _safe_release(self):
        try:
            self._backend.write((0, 0, 0, 0))
        except Exception as e:
            print("Stepper init warning:", e)

    def _step_once(self, direction: int):
        self._seq_index = (self._seq_index + direction) % len(self._sequence)
        self._backend.write(self._sequence[self._seq_index])
        time.sleep(self.step_delay)

    def _move_to(self, target: int):
        target = max(self.min_pos, min(self.max_pos, target))

        with self._lock:
            while self.current_pos != target:
                if self.current_pos < target:
                    self._step_once(1)
                    self.current_pos += 1
                else:
                    self._step_once(-1)
                    self.current_pos -= 1

            self._backend.write((0, 0, 0, 0))

    def move(self, delta: int):
        self._move_to(self.current_pos + delta)

    def up(self):
        self.move(-self.step)

    def down(self):
        self.move(self.step)

    def left(self):
        self.move(-self.step)

    def right(self):
        self.move(self.step)

    def center(self):
        self._move_to(0)

    def status(self):
        return {
            "x": int(self.current_pos),
            "y": 0,
            "min": self.min_pos,
            "max": self.max_pos,
            "backend": self.backend_name,
            "online": self.backend_name != "mock",
            "pins": self._pins,
        }


class MockGpioBackend:
    def write(self, states):
        _ = states


class PeripheryGpioBackend:
    def __init__(self, gpio_cls, pins):
        self._lines = [gpio_cls(pin, "out") for pin in pins]

    def write(self, states):
        for line, state in zip(self._lines, states):
            line.write(bool(state))


class GpiodBackend:
    def __init__(self, gpiod_module, pins):
        chip_name = os.getenv("STEPPER_GPIOD_CHIP", "gpiochip0")
        self._chip = gpiod_module.Chip(chip_name)
        self._lines = [self._chip.get_line(pin) for pin in pins]
        for idx, line in enumerate(self._lines):
            line.request(
                consumer=f"marsight-stepper-{idx}", type=gpiod_module.LINE_REQ_DIR_OUT
            )

    def write(self, states):
        for line, state in zip(self._lines, states):
            line.set_value(1 if state else 0)


class SysfsGpioBackend:
    def __init__(self, pins):
        self.paths = [self._export_pin(pin) for pin in pins]

    @staticmethod
    def _write(path: str, value: str):
        with open(path, "w", encoding="utf-8") as f:
            f.write(value)

    def _export_pin(self, pin: int):
        gpio_path = f"/sys/class/gpio/gpio{pin}"
        if not os.path.exists(gpio_path):
            with open("/sys/class/gpio/export", "w", encoding="utf-8") as f:
                f.write(str(pin))
        timeout = time.time() + 1.0
        while not os.path.exists(gpio_path):
            if time.time() > timeout:
                raise RuntimeError(f"GPIO pin unavailable: {pin}")
            time.sleep(0.02)
        self._write(f"{gpio_path}/direction", "out")
        return gpio_path

    def write(self, states):
        for gpio_path, state in zip(self.paths, states):
            self._write(f"{gpio_path}/value", "1" if state else "0")


class SG90Controller:
    def __init__(self):
        self.min_angle = 10
        self.max_angle = 170
        self.step = 6
        self.current_angle = 90
        self._pin = int(os.getenv("SG90_PIN", "10"))
        self._lock = threading.Lock()
        self.backend_name = "mock"
        self._backend = None

        self._init_backend()
        self._apply_angle(self.current_angle)

    def _init_backend(self):
        backend = self._try_periphery_gpio()
        if backend is not None:
            self._backend = backend
            self.backend_name = "periphery-gpio"
            return

        backend = self._try_gpiod_gpio()
        if backend is not None:
            self._backend = backend
            self.backend_name = "gpiod-software-pwm"
            return

        backend = self._try_sysfs_gpio()
        if backend is not None:
            self._backend = backend
            self.backend_name = "sysfs-gpio"
            return

        self._backend = SinglePinMockBackend()
        self.backend_name = "mock"

    def _try_periphery_gpio(self):
        try:
            from periphery import GPIO  # type: ignore

            return SinglePinPeripheryBackend(GPIO, self._pin)
        except Exception:
            return None

    def _try_gpiod_gpio(self):
        try:
            import gpiod  # type: ignore

            return SinglePinGpiodBackend(gpiod, self._pin)
        except Exception:
            return None

    def _try_sysfs_gpio(self):
        try:
            return SinglePinSysfsBackend(self._pin)
        except Exception:
            return None

    @staticmethod
    def _angle_to_pulse(angle: int):
        bounded = max(0, min(180, angle))
        return 0.0005 + (bounded / 180.0) * 0.002

    def _apply_angle(self, angle: int):
        pulse = self._angle_to_pulse(angle)
        self._backend.send_pulse_train(pulse, period=0.02, cycles=12)

    def _move_to(self, target: int):
        target = max(self.min_angle, min(self.max_angle, target))

        with self._lock:
            while self.current_angle != target:
                if self.current_angle < target:
                    self.current_angle = min(self.current_angle + 1, target)
                else:
                    self.current_angle = max(self.current_angle - 1, target)
                self._apply_angle(self.current_angle)

    def move(self, delta: int):
        self._move_to(self.current_angle + delta)

    def up(self):
        self.move(-self.step)

    def down(self):
        self.move(self.step)

    def left(self):
        self.move(-self.step)

    def right(self):
        self.move(self.step)

    def center(self):
        self._move_to(90)

    def status(self):
        return {
            "x": int(self.current_angle),
            "y": 0,
            "min": self.min_angle,
            "max": self.max_angle,
            "backend": self.backend_name,
            "online": self.backend_name != "mock",
            "pins": [self._pin],
        }


class SinglePinMockBackend:
    def write(self, state: int):
        _ = state

    def send_pulse_train(self, pulse: float, period: float, cycles: int):
        _ = (pulse, period, cycles)


class SinglePinPeripheryBackend:
    def __init__(self, gpio_cls, pin: int):
        self._line = gpio_cls(pin, "out")

    def write(self, state: int):
        self._line.write(bool(state))

    def send_pulse_train(self, pulse: float, period: float, cycles: int):
        for _ in range(cycles):
            self.write(1)
            time.sleep(pulse)
            self.write(0)
            rest = max(0.0, period - pulse)
            time.sleep(rest)


class SinglePinGpiodBackend:
    def __init__(self, gpiod_module, pin: int):
        chip_name = os.getenv("SG90_GPIOD_CHIP", "gpiochip1")

        self._chip = gpiod_module.Chip(chip_name)
        self._line = self._chip.get_line(pin)

        self._line.request(
            consumer="marsight-sg90",
            type=gpiod_module.LINE_REQ_DIR_OUT,
            default_vals=[0],
        )

        self._running = True
        self._pulse_width = 0.0015
        self._period = 0.02

        # Hilo PWM software
        self._thread = threading.Thread(target=self._pwm_loop, daemon=True)
        self._thread.start()

        time.sleep(0.5)

        self.send_pulse_train(0.0015, 0.02, 50)

    def _pwm_loop(self):
        while self._running:
            try:
                self._line.set_value(1)
                time.sleep(self._pulse_width)

                self._line.set_value(0)
                time.sleep(max(0.0, self._period - self._pulse_width))

            except Exception as e:
                print("PWM loop error:", e)
                time.sleep(0.05)

    def write(self, state: int):
        try:
            self._line.set_value(1 if state else 0)
        except Exception:
            pass

    def send_pulse_train(self, pulse: float, period: float, cycles: int):
        # Actualiza PWM continuo
        self._pulse_width = pulse
        self._period = period

    def cleanup(self):
        self._running = False

        try:
            self._line.set_value(0)
        except Exception:
            pass


class SinglePinSysfsBackend:
    def __init__(self, pin: int):
        self.path = self._export_pin(pin)

    @staticmethod
    def _write(path: str, value: str):
        with open(path, "w", encoding="utf-8") as f:
            f.write(value)

    def _export_pin(self, pin: int):
        gpio_path = f"/sys/class/gpio/gpio{pin}"
        if not os.path.exists(gpio_path):
            with open("/sys/class/gpio/export", "w", encoding="utf-8") as f:
                f.write(str(pin))
        timeout = time.time() + 1.0
        while not os.path.exists(gpio_path):
            if time.time() > timeout:
                raise RuntimeError(f"GPIO pin unavailable: {pin}")
            time.sleep(0.02)
        self._write(f"{gpio_path}/direction", "out")
        return gpio_path

    def write(self, state: int):
        self._write(f"{self.path}/value", "1" if state else "0")

    def send_pulse_train(self, pulse: float, period: float, cycles: int):
        for _ in range(cycles):
            self.write(1)
            time.sleep(pulse)
            self.write(0)
            rest = max(0.0, period - pulse)
            time.sleep(rest)


servo_controller: Optional[StepperController] = None
try:
    servo_controller = StepperController()
    print("Stepper backend:", servo_controller.backend_name)
except Exception as servo_error:
    print("Stepper disabled:", servo_error)

sg90_controller: Optional[SG90Controller] = None
try:
    sg90_controller = SG90Controller()
    print("SG90 backend:", sg90_controller.backend_name)
except Exception as sg90_error:
    print("SG90 disabled:", sg90_error)


def preprocess_for_model(frame):
    img = cv2.resize(frame, (width, height))
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)

    input_dtype = input_details[0]["dtype"]

    if input_dtype == np.float32:
        img = img.astype(np.float32) / 255.0
    else:
        scale, zero_point = input_details[0]["quantization"]
        if scale and scale > 0:
            img = (img / scale + zero_point).astype(input_dtype)
        else:
            img = img.astype(input_dtype)

    return np.expand_dims(img, axis=0)


def postprocess_output(raw_output):
    output = raw_output.astype(np.float32)

    out_detail = output_details[0]
    out_dtype = out_detail["dtype"]
    out_scale, out_zero_point = out_detail["quantization"]

    if out_dtype in (np.uint8, np.int8) and out_scale and out_scale > 0:
        output = (output - out_zero_point) * out_scale

    total = float(np.sum(output))
    if total < 0.99 or total > 1.01:
        shifted = output - np.max(output)
        exp_output = np.exp(shifted)
        output = exp_output / np.sum(exp_output)

    return output


# =========================
# VARIABLES GLOBALES
# =========================

current_camera_index = 0
camera_changed = False

cap = None
latest_frame = None
lock = threading.Lock()

# 🔥 buffer para suavizado
prediction_buffer = deque(maxlen=5)

current_result = {"label": "Inicializando...", "confidence": 0, "color": "white"}

# =========================
# CAMARAS
# =========================


def list_cameras(max_index=5):

    cams = []

    system = platform.system()

    for i in range(max_index):

        if system == "Windows":
            cap_test = cv2.VideoCapture(i, cv2.CAP_DSHOW)
        else:
            cap_test = cv2.VideoCapture(i)

        if cap_test.isOpened():
            cams.append({"index": i, "name": f"Camera {i}"})
            cap_test.release()

    return cams


def open_camera(index):

    system = platform.system()

    if system == "Windows":
        cap = cv2.VideoCapture(index, cv2.CAP_DSHOW)
    else:
        cap = cv2.VideoCapture(index)

    if not cap.isOpened():
        print(f"No se pudo abrir cámara {index}")
        return None

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

    for _ in range(5):
        cap.read()

    return cap


# =========================
# LOOP DE CÁMARA (THREAD)
# =========================


def camera_loop():
    global cap, latest_frame, current_result, camera_changed

    cap = open_camera(current_camera_index)

    while True:

        if camera_changed:
            print("Cambiando cámara en thread...")
            cap.release()
            cap = open_camera(current_camera_index)
            camera_changed = False

        if cap is None:
            time.sleep(1)
            continue

        success, frame = cap.read()

        if not success or frame is None:
            print("Error leyendo cámara")
            time.sleep(0.1)
            continue

        try:
            # =========================
            # PREPROCESAMIENTO
            # =========================

            img = preprocess_for_model(frame)

            # =========================
            # INFERENCIA
            # =========================

            interpreter.set_tensor(input_details[0]["index"], img)
            interpreter.invoke()

            raw_output = interpreter.get_tensor(output_details[0]["index"])[0]
            output = postprocess_output(raw_output)

            # =========================
            # PROCESAMIENTO
            # =========================

            class_id = int(np.argmax(output))

            sorted_probs = sorted(output, reverse=True)
            best = float(sorted_probs[0])
            second = float(sorted_probs[1])

            confidence = best
            margin = best - second

            if confidence < CONF_THRESHOLD or margin < MARGIN_THRESHOLD:
                label = "Neutro"
                color = "white"
            else:
                label = labels[class_id]
                color = ["lime", "orange", "red"][class_id]

            # =========================
            # 🔥 SUAVIZADO (ANTI-FLICKER)
            # =========================

            prediction_buffer.append((label, confidence, color))

            labels_only = [p[0] for p in prediction_buffer]
            most_common_label = Counter(labels_only).most_common(1)[0][0]

            filtered = [p for p in prediction_buffer if p[0] == most_common_label]

            avg_conf = sum(p[1] for p in filtered) / len(filtered)
            color_final = filtered[-1][2]

            current_result = {
                "label": most_common_label,
                "confidence": round(avg_conf * 100, 1),
                "color": color_final,
            }

        except Exception as e:
            print("Error:", e)

        # guardar frame global
        with lock:
            latest_frame = frame.copy()

        time.sleep(0.01)


# =========================
# FLASK
# =========================

app = Flask(__name__)

# =========================
# STREAM
# =========================


def gen_frames():
    global latest_frame

    while True:
        with lock:
            if latest_frame is None:
                continue
            frame = latest_frame.copy()

        ret, buffer = cv2.imencode(".jpg", frame)

        if not ret:
            continue

        frame_bytes = buffer.tobytes()

        yield (
            b"--frame\r\n" b"Content-Type: image/jpeg\r\n\r\n" + frame_bytes + b"\r\n"
        )


# =========================
# RUTAS
# =========================


@app.route("/")
def index():
    return render_template("main.html")


@app.route("/video")
def video():
    return Response(gen_frames(), mimetype="multipart/x-mixed-replace; boundary=frame")


@app.route("/result")
def result():
    return jsonify(current_result)


@app.route("/cameras")
def cameras():
    return jsonify(list_cameras())


@app.route("/set_camera/<int:index>")
def set_camera(index):
    global current_camera_index, camera_changed

    print("Cambiando a cámara:", index)

    current_camera_index = index
    camera_changed = True

    return jsonify({"status": "ok"})


def servo_response(action: str):
    if servo_controller is None:
        return jsonify({"status": "error", "message": "Servo unavailable"}), 503

    try:
        if action == "up":
            servo_controller.up()
        elif action == "down":
            servo_controller.down()
        elif action == "left":
            servo_controller.left()
        elif action == "right":
            servo_controller.right()
        elif action == "center":
            servo_controller.center()
        else:
            return jsonify({"status": "error", "message": "Unknown action"}), 400

        return jsonify(
            {"status": "ok", "action": action, "position": servo_controller.status()}
        )
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route("/servo/up")
def servo_up():
    return servo_response("up")


@app.route("/servo/down")
def servo_down():
    return servo_response("down")


@app.route("/servo/left")
def servo_left():
    return servo_response("left")


@app.route("/servo/right")
def servo_right():
    return servo_response("right")


@app.route("/servo/center")
def servo_center():
    return servo_response("center")


@app.route("/servo/status")
def servo_status():
    if servo_controller is None:
        return (
            jsonify(
                {"status": "error", "message": "Servo unavailable", "position": None}
            ),
            503,
        )
    return jsonify({"status": "ok", "position": servo_controller.status()})


def sg90_response(action: str):
    if sg90_controller is None:
        return jsonify({"status": "error", "message": "SG90 unavailable"}), 503

    try:
        if action == "up":
            sg90_controller.up()
        elif action == "down":
            sg90_controller.down()
        elif action == "left":
            sg90_controller.left()
        elif action == "right":
            sg90_controller.right()
        elif action == "center":
            sg90_controller.center()
        else:
            return jsonify({"status": "error", "message": "Unknown action"}), 400

        return jsonify(
            {"status": "ok", "action": action, "position": sg90_controller.status()}
        )
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route("/sg90/up")
def sg90_up():
    return sg90_response("up")


@app.route("/sg90/down")
def sg90_down():
    return sg90_response("down")


@app.route("/sg90/left")
def sg90_left():
    return sg90_response("left")


@app.route("/sg90/right")
def sg90_right():
    return sg90_response("right")


@app.route("/sg90/center")
def sg90_center():
    return sg90_response("center")


@app.route("/sg90/status")
def sg90_status():
    if sg90_controller is None:
        return (
            jsonify(
                {"status": "error", "message": "SG90 unavailable", "position": None}
            ),
            503,
        )
    return jsonify({"status": "ok", "position": sg90_controller.status()})


# =========================
# RUN
# =========================

if __name__ == "__main__":
    print("Servidor iniciado")

    threading.Thread(target=camera_loop, daemon=True).start()

    try:
        app.run(host="0.0.0.0", port=5000, threaded=True)
    finally:
        try:
            if sg90_controller and hasattr(sg90_controller._backend, "cleanup"):
                sg90_controller._backend.cleanup()
        except Exception:
            pass
