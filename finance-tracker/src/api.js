import axios from 'axios'

const api = axios.create({ baseURL: '/api', timeout: 180000 })

export const parseStatement = (formData, onProgress) =>
  api.post('/parse', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: e => onProgress && onProgress(Math.round((e.loaded * 100) / e.total)),
  }).then(r => r.data)

export const getStatements = () => api.get('/statements').then(r => r.data)

export const getStatement = (id) => api.get(`/statements/${id}`).then(r => r.data)

export const deleteStatement = (id) => api.delete(`/statements/${id}`).then(r => r.data)

export const recategorize = (statementId, transactionId, category) =>
  api.post('/recategorize', { statementId, transactionId, category }).then(r => r.data)

export const getInsights = (payload) => api.post('/insights', payload).then(r => r.data)

export const checkHealth = () => api.get('/health').then(r => r.data)
