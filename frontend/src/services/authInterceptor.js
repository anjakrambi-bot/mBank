import api from './api'
import { store } from '../store'
import { clearAuth, setTokens } from '../store/slices/authSlice'

let isRefreshing = false
let waitQueue = []

function flushQueue(error, tokens = null) {
  waitQueue.forEach(({ resolve, reject }) => (error ? reject(error) : resolve(tokens)))
  waitQueue = []
}

// Attach access token to every outgoing request
api.interceptors.request.use((config) => {
  const { accessToken } = store.getState().auth
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

// On 401: try to refresh once, then retry the failed request
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config

    if (error.response?.status !== 401 || original._retry) {
      return Promise.reject(error)
    }

    // Logout endpoint itself returns 401 — don't loop
    if (original.url?.includes('/api/auth/logout')) {
      return Promise.reject(error)
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        waitQueue.push({ resolve, reject })
      }).then((tokens) => {
        original.headers.Authorization = `Bearer ${tokens.accessToken}`
        return api(original)
      })
    }

    original._retry = true
    isRefreshing = true

    const { refreshToken } = store.getState().auth
    if (!refreshToken) {
      store.dispatch(clearAuth())
      isRefreshing = false
      return Promise.reject(error)
    }

    try {
      const { data } = await api.post('/api/auth/refresh', {
        refresh_token: refreshToken,
      })
      const tokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
      }
      store.dispatch(setTokens(tokens))
      flushQueue(null, tokens)
      original.headers.Authorization = `Bearer ${tokens.accessToken}`
      return api(original)
    } catch (refreshError) {
      flushQueue(refreshError)
      store.dispatch(clearAuth())
      window.location.replace('/login')
      return Promise.reject(refreshError)
    } finally {
      isRefreshing = false
    }
  }
)
