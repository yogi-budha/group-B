import base64
import os
import time
from threading import Lock

import cv2
import numpy as np
from flask import Flask, jsonify, request

app = Flask(__name__)
state_lock = Lock()
frame_states = {}

SERVICE_PORT = int(os.environ.get('SECONDARY_CAMERA_SERVICE_PORT', 5010))


def decode_frame(frame_data):
    if not isinstance(frame_data, str):
        raise ValueError('Invalid frame payload')

    raw = frame_data.split(',')[1] if frame_data.startswith('data:image') else frame_data
    decoded = base64.b64decode(raw)
    arr = np.frombuffer(decoded, dtype=np.uint8)
    mat = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if mat is None:
        raise ValueError('Unable to decode image frame')

    max_dim = 640
    height, width = mat.shape[:2]
    scale = max(height, width) / max_dim
    if scale > 1:
        mat = cv2.resize(mat, (int(width / scale), int(height / scale)), interpolation=cv2.INTER_AREA)
    return mat


def to_gray(mat):
    return cv2.GaussianBlur(cv2.cvtColor(mat, cv2.COLOR_BGR2GRAY), (5, 5), 1.5)


def get_skin_mask(mat):
    hsv = cv2.cvtColor(mat, cv2.COLOR_BGR2HSV)
    lower1 = np.array([0, 30, 60], dtype=np.uint8)
    upper1 = np.array([20, 150, 255], dtype=np.uint8)
    lower2 = np.array([160, 30, 60], dtype=np.uint8)
    upper2 = np.array([179, 150, 255], dtype=np.uint8)
    mask1 = cv2.inRange(hsv, lower1, upper1)
    mask2 = cv2.inRange(hsv, lower2, upper2)
    mask = cv2.bitwise_or(mask1, mask2)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    return cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)


def detect_hidden_paper(mat):
    hsv = cv2.cvtColor(mat, cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, np.array([0, 0, 180], dtype=np.uint8), np.array([180, 50, 255], dtype=np.uint8))
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (7, 7))
    opened = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    contours, _ = cv2.findContours(opened, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    height, width = mat.shape[:2]
    area_limit = height * width
    for cnt in contours:
        x, y, w, h = cv2.boundingRect(cnt)
        area = cv2.contourArea(cnt)
        aspect = w / max(h, 1)
        if area > area_limit * 0.02 and area < area_limit * 0.4 and 0.5 < aspect < 1.8 and y > height * 0.15:
            return True
    return False


def detect_side_face(mat):
    skin_mask = get_skin_mask(mat)
    contours, _ = cv2.findContours(skin_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    height, width = mat.shape[:2]
    candidates = [cnt for cnt in contours if cv2.contourArea(cnt) > height * width * 0.01]
    if not candidates:
        return False
    biggest = max(candidates, key=cv2.contourArea)
    x, y, w, h = cv2.boundingRect(biggest)
    x_center = x + w / 2
    return w < h * 1.0 and (x_center < width * 0.25 or x_center > width * 0.75)


def detect_motion(prev_gray, current_gray):
    if prev_gray is None or current_gray is None:
        return 0
    diff = cv2.absdiff(current_gray, prev_gray)
    _, thresh = cv2.threshold(diff, 25, 255, cv2.THRESH_BINARY)
    return int(np.count_nonzero(thresh))


def detect_unauthorized_object(mat, prev_gray):
    gray = cv2.cvtColor(mat, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (5, 5), 1.5)
    edges = cv2.Canny(gray, 50, 150)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    height, width = mat.shape[:2]
    area_limit = height * width
    valid = []
    for cnt in contours:
        x, y, w, h = cv2.boundingRect(cnt)
        area = cv2.contourArea(cnt)
        aspect = w / max(h, 1)
        if area > area_limit * 0.04 and area < area_limit * 0.35 and 0.4 < aspect < 3.0 and y > height * 0.1:
            valid.append(cnt)
    if not valid:
        return False
    if prev_gray is None:
        return True
    motion_score = detect_motion(prev_gray, gray)
    return motion_score > area_limit * 0.02


def build_event(event_type, details, confidence, camera_source):
    return {
        'event_type': event_type,
        'details': details,
        'confidence': confidence,
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%S.%fZ', time.gmtime()),
        'camera_source': camera_source,
    }


def analyze_frame(exam_id, student_id, frame_data, camera_source='phone'):
    mat = decode_frame(frame_data)
    gray = to_gray(mat)
    key = f'{exam_id}:{student_id}'
    with state_lock:
        state = frame_states.setdefault(key, {'prev_gray': None, 'motion_frames': 0, 'last_seen': {}})

    events = []

    def push(event_type, details, confidence=0.75):
        now = int(time.time() * 1000)
        if state['last_seen'].get(event_type, 0) + 7000 > now:
            return
        state['last_seen'][event_type] = now
        events.append(build_event(event_type, details, confidence, camera_source))

    if detect_hidden_paper(mat):
        push('hidden_paper', 'Paper-like object detected in side camera', 0.87)

    motion_score = detect_motion(state['prev_gray'], gray)
    if motion_score > mat.shape[0] * mat.shape[1] * 0.03:
        state['motion_frames'] += 1
    else:
        state['motion_frames'] = 0
    if state['motion_frames'] >= 2:
        push('hand_movement', 'Rapid hand or side movement detected', min(0.95, motion_score / (mat.shape[0] * mat.shape[1] * 0.05)))

    if detect_side_face(mat):
        push('side_face', 'Side-facing posture detected on secondary camera', 0.78)

    if detect_unauthorized_object(mat, state['prev_gray']):
        push('unauthorized_object', 'Possible unauthorized object detected in side camera', 0.82)

    state['prev_gray'] = gray
    frame_states[key] = state
    return events


@app.route('/analyze', methods=['POST'])
def analyze_route():
    body = request.get_json(force=True)
    exam_id = body.get('examId') or body.get('exam_id')
    student_id = body.get('studentId') or body.get('student_id')
    frame_data = body.get('frame') or body.get('image') or body.get('snapshot')
    camera_source = body.get('camera_source') or body.get('cameraSource') or body.get('source') or 'phone'

    if not exam_id or not student_id:
        return jsonify({'message': 'Missing examId or studentId'}), 400
    if not frame_data:
        return jsonify({'message': 'Missing frame image data'}), 400

    try:
        events = analyze_frame(exam_id, student_id, frame_data, camera_source)
        return jsonify({'events': events})
    except Exception as exc:
        return jsonify({'message': str(exc)}), 500


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=SERVICE_PORT)
