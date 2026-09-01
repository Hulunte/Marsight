import os

os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"

import warnings

warnings.filterwarnings("ignore")

import cv2
import numpy as np
from flask import Flask, Response, render_template, jsonify
import tensorflow.lite as tflite
import threading
import time
from collections import deque, Counter
import platform
import socket

# =========================
# CONFIGURACIÓN
# =========================

CONF_THRESHOLD = 0.55
MARGIN_THRESHOLD = 0.08

labels = ["Corn Saludable", "Corn espora", "Corn plaga"]

# =========================
# CARGAR MODELO
# =========================

interpreter = tflite.Interpreter(model_path="model.tflite")
interpreter.allocate_tensors()

input_details = interpreter.get_input_details()
output_details = interpreter.get_output_details()

height = input_details[0]["shape"][1]
width = input_details[0]["shape"][2]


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
frame_count = 0
lock = threading.Lock()

# 🔥 buffer para suavizado
prediction_buffer = deque(maxlen=5)

current_result = {"label": "Inicializando...", "confidence": 0, "color": "white"}

# =========================
# CAMARAS
# =========================


def list_cameras(max_index=5):
    global cap, current_camera_index

    # Si ya existe una cámara activa, no abrimos otros dispositivos
    # mientras el sistema está transmitiendo.
    if cap is not None and cap.isOpened():
        return [
            {"index": current_camera_index, "name": f"Camera {current_camera_index}"}
        ]

    cams = []
    system = platform.system()

    for i in range(max_index):
        if system == "Windows":
            cap_test = cv2.VideoCapture(i, cv2.CAP_MSMF)
        else:
            cap_test = cv2.VideoCapture(i)

        if not cap_test.isOpened():
            cap_test.release()
            continue

        success, frame = cap_test.read()

        if success and frame is not None:
            cams.append({"index": i, "name": f"Camera {i}"})

        cap_test.release()

    return cams


def open_camera(index):
    system = platform.system()

    if system == "Windows":
        camera = cv2.VideoCapture(index, cv2.CAP_DSHOW)
    else:
        camera = cv2.VideoCapture(index)

    if not camera.isOpened():
        print(f"No se pudo abrir cámara {index}")
        camera.release()
        return None

    camera.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

    # Esperamos una imagen real, no solamente isOpened().
    for attempt in range(20):
        success, frame = camera.read()

        if success and frame is not None:
            real_width = int(camera.get(cv2.CAP_PROP_FRAME_WIDTH))
            real_height = int(camera.get(cv2.CAP_PROP_FRAME_HEIGHT))

            print(
                f"Cámara {index} iniciada correctamente: " f"{real_width}x{real_height}"
            )

            return camera

        time.sleep(0.1)

    print(f"La cámara {index} se abrió, " "pero no entregó imágenes")

    camera.release()
    return None


# =========================
# LOOP DE CÁMARA (THREAD)
# =========================


def camera_loop():
    global cap, latest_frame, current_result, camera_changed, frame_count

    cap = open_camera(current_camera_index)
    read_failures = 0

    while True:

        if camera_changed:
            print("Cambiando cámara en thread...")

            if cap is not None:
                cap.release()

            cap = open_camera(current_camera_index)
            read_failures = 0
            camera_changed = False

        if cap is None:
            time.sleep(1)
            continue

        success, frame = cap.read()

        if not success or frame is None:
            read_failures += 1

            print(f"Error leyendo cámara " f"({read_failures}/10)")

            if read_failures >= 10:
                print("Reiniciando conexión con la cámara...")

                if cap is not None:
                    cap.release()

                time.sleep(1)

                cap = open_camera(current_camera_index)
                read_failures = 0
            else:
                time.sleep(0.1)

            continue

        read_failures = 0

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
        frame_count += 1

        if frame_count % 100 == 0:
            print(f"Frames procesados: {frame_count}")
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
                frame = None
            else:
                frame = latest_frame.copy()

        if frame is None:
            time.sleep(0.02)
            continue

        ret, buffer = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
        if not ret:
            print("No se pudo codificar el frame como JPEG")
            time.sleep(0.05)
            continue

        frame_bytes = buffer.tobytes()

        yield (
            b"--frame\r\n"
            b"Content-Type: image/jpeg\r\n"
            b"Cache-Control: no-cache\r\n"
            b"Pragma: no-cache\r\n\r\n" + frame_bytes + b"\r\n"
        )
        time.sleep(0.04)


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


@app.route("/status")
def status():
    camera_ready = cap is not None and cap.isOpened()
    model_ready = interpreter is not None

    return jsonify(
        {
            "status": "online",
            "server": True,
            "camera": camera_ready,
            "model": model_ready,
            "version": "1.0.0",
        }
    )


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


def obtener_ip_local():
    conexion = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

    try:
        conexion.connect(("8.8.8.8", 80))
        ip_local = conexion.getsockname()[0]
    except OSError:
        ip_local = "127.0.0.1"
    finally:
        conexion.close()

    return ip_local


# =========================
# RUN
# =========================

if __name__ == "__main__":
    ip_local = obtener_ip_local()

    print("========================================")
    print("         MARSIGHT SERVER")
    print("========================================")
    print("En esta computadora:")
    print("http://127.0.0.1:5000")
    print()
    print("Desde la tablet y otros dispositivos:")
    print(f"http://{ip_local}:5000")
    print("========================================")

    threading.Thread(target=camera_loop, daemon=True).start()

    app.run(host="0.0.0.0", port=5000, threaded=True, debug=False, use_reloader=False)
