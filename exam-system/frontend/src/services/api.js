import axios from 'axios';

const API = axios.create({
  baseURL: process.env.REACT_APP_API_URL || '/api',
});

API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

API.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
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
};

// Users (Admin)
export const userAPI = {
  getAll: () => API.get('/users'),
  getStats: () => API.get('/users/stats'),
  update: (id, data) => API.put(`/users/${id}`, data),
  delete: (id) => API.delete(`/users/${id}`),
};

export default API;
