import axios from 'axios';

const API = axios.create({
  baseURL: process.env.REACT_APP_API_URL || '/api',
});

API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  
  // Log all requests
  if (config.url?.includes('exam-sessions')) {
    console.log('[API_REQUEST]', config.method.toUpperCase(), config.url);
    console.log('[API_REQUEST] Headers:', { Authorization: token ? 'Bearer ***' : 'None' });
    console.log('[API_REQUEST] Body:', config.data);
  }
  
  return config;
});

API.interceptors.response.use(
  (res) => {
    // Log successful responses
    if (res.config.url?.includes('exam-sessions')) {
      console.log('[API_RESPONSE] Status:', res.status, res.statusText);
      console.log('[API_RESPONSE] Data:', res.data);
    }
    return res;
  },
  (err) => {
    // Log error responses
    if (err.config?.url?.includes('exam-sessions')) {
      console.error('[API_ERROR] Status:', err.response?.status, err.response?.statusText);
      console.error('[API_ERROR] Error code:', err.response?.data?.code);
      console.error('[API_ERROR] Message:', err.response?.data?.message);
      console.error('[API_ERROR] Full response:', err.response?.data);
    }
    
    // Handle different error scenarios
    if (err.response?.status === 401) {
      console.error('[API_ERROR] Authentication failed - clearing session');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    
    return Promise.reject(err);
  }
);

// Auth
export const authAPI = {
  register: (data) => API.post('/auth/register', data),
  login: (data) => API.post('/auth/login', data),
  getMe: () => API.get('/auth/me'),
};

// Exams
export const examAPI = {
  getAll: () => API.get('/exams'),
  getById: (id) => API.get(`/exams/${id}`),
  getWithQuestions: (id) => API.get(`/exams/${id}/questions`),
  getDashboard: (id) => API.get(`/exams/${id}/dashboard`),
  getActiveStudents: (id) => API.get(`/exams/${id}/active-students`),
  create: (data) => API.post('/exams', data),
  update: (id, data) => API.put(`/exams/${id}`, data),
  delete: (id) => API.delete(`/exams/${id}`),
};

// Questions
export const questionAPI = {
  add: (data) => API.post('/questions', data),
  addBulk: (data) => API.post('/questions/bulk', data),
  update: (id, data) => API.put(`/questions/${id}`, data),
  delete: (id) => API.delete(`/questions/${id}`),
};

// Results
export const resultAPI = {
  submit: (data) => API.post('/results/submit', data),
  getMine: () => API.get('/results/mine'),
  getById: (id) => API.get(`/results/${id}`),
  getForExam: (examId) => API.get(`/results/exam/${examId}`),
  getAll: () => API.get('/results'),
};

// Violations
export const violationAPI = {
  log: (data) => API.post('/violations', data),
  getForExam: (examId) => API.get(`/violations/exam/${examId}`),
  getAll: () => API.get('/violations'),
};

// Proctoring (real-time AI detection)
export const proctoringAPI = {
  log: (data) => API.post('/proctoring/violation', data),
  sendSecondaryCameraFrame: (data) => API.post('/proctoring/secondary-camera', data),
};

// Events
export const eventAPI = {
  log: (data) => API.post('/events', data),
  getByExam: (examId) => API.get(`/events/exam/${examId}`),
  getByStudent: (studentId) => API.get(`/events/student/${studentId}`),
  getSuspicious: () => API.get('/events/suspicious/all'),
  getStats: (params) => API.get('/events/stats/all', { params }),
  getById: (id) => API.get(`/events/${id}`),
  update: (id, data) => API.put(`/events/${id}`, data),
  delete: (id) => API.delete(`/events/${id}`),
};

// Evidence
export const evidenceAPI = {
  create: (data) => API.post('/evidence', data),
  getByViolation: (violationId) => API.get(`/evidence/violation/${violationId}`),
  getByExam: (examId) => API.get(`/evidence/exam/${examId}`),
  getByStudent: (studentId) => API.get(`/evidence/student/${studentId}`),
  getStats: (params) => API.get('/evidence/stats/all', { params }),
  getById: (id) => API.get(`/evidence/${id}`),
  download: (id) => API.get(`/evidence/${id}/download`),
  verify: (id, data) => API.post(`/evidence/${id}/verify`, data),
  archive: (id) => API.post(`/evidence/${id}/archive`),
  softDelete: (id) => API.post(`/evidence/${id}/soft-delete`),
  delete: (id) => API.delete(`/evidence/${id}`),
};

// Warnings
export const warningAPI = {
  create: (data) => API.post('/warnings', data),
  getByStudent: (studentId) => API.get(`/warnings/student/${studentId}`),
  getByExam: (examId) => API.get(`/warnings/exam/${examId}`),
  getStats: (params) => API.get('/warnings/stats/all', { params }),
  getById: (id) => API.get(`/warnings/${id}`),
  acknowledge: (id, data) => API.post(`/warnings/${id}/acknowledge`, data),
  update: (id, data) => API.put(`/warnings/${id}`, data),
  delete: (id) => API.delete(`/warnings/${id}`),
};

// Exam Sessions
export const examSessionAPI = {
  create: (data) => API.post('/exam-sessions', data),
  getByStudent: (studentId) => API.get(`/exam-sessions/student/${studentId}`),
  getByExam: (examId) => API.get(`/exam-sessions/exam/${examId}`),
  getPendingReviews: () => API.get('/exam-sessions/pending/reviews'),
  getStats: (params) => API.get('/exam-sessions/stats/all', { params }),
  getById: (id) => API.get(`/exam-sessions/${id}`),
  // ✅ NEW: General update method for session fields (camera status, URLs, etc)
  updateSession: (id, data) => API.put(`/exam-sessions/${id}`, data),
  updateStatus: (id, data) => API.put(`/exam-sessions/${id}/status`, data),
  updateViolations: (id, data) => API.put(`/exam-sessions/${id}/violations`, data),
  flag: (id, data) => API.post(`/exam-sessions/${id}/flag`, data),
  review: (id, data) => API.post(`/exam-sessions/${id}/review`, data),
  delete: (id) => API.delete(`/exam-sessions/${id}`),
};

// Camera Logs
export const cameraLogAPI = {
  log: (data) => API.post('/camera-logs', data),
  getBySession: (sessionId) => API.get(`/camera-logs/session/${sessionId}`),
  getByExam: (examId) => API.get(`/camera-logs/exam/${examId}`),
  getByStudent: (studentId) => API.get(`/camera-logs/student/${studentId}`),
  getErrors: () => API.get('/camera-logs/errors/all'),
  getQualityStats: (params) => API.get('/camera-logs/stats/quality', { params }),
  getById: (id) => API.get(`/camera-logs/${id}`),
  update: (id, data) => API.put(`/camera-logs/${id}`, data),
  delete: (id) => API.delete(`/camera-logs/${id}`),
};

// Students
export const studentAPI = {
  create: (data) => API.post('/students', data),
  getAll: (params) => API.get('/students', { params }),
  getByUserId: (userId) => API.get(`/students/user/${userId}`),
  getById: (id) => API.get(`/students/${id}`),
  getStats: (id) => API.get(`/students/${id}/stats`),
  update: (id, data) => API.put(`/students/${id}`, data),
  addDevice: (id, data) => API.post(`/students/${id}/device`, data),
  delete: (id) => API.delete(`/students/${id}`),
};

// Users (Admin)
export const userAPI = {
  getAll: () => API.get('/users'),
  getStats: () => API.get('/users/stats'),
  update: (id, data) => API.put(`/users/${id}`, data),
  delete: (id) => API.delete(`/users/${id}`),
};

export default API;
