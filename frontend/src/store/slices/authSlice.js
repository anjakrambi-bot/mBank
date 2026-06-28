import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import api from '../../services/api'

const ACCESS_KEY = 'mbank_access'
const REFRESH_KEY = 'mbank_refresh'

function saveTokens(access, refresh) {
  localStorage.setItem(ACCESS_KEY, access)
  localStorage.setItem(REFRESH_KEY, refresh)
}

function clearTokens() {
  localStorage.removeItem(ACCESS_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

export const fetchMe = createAsyncThunk(
  'auth/fetchMe',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get('/api/auth/me')
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Session expired')
    }
  }
)

export const loginThunk = createAsyncThunk(
  'auth/login',
  async ({ email, password }, { rejectWithValue }) => {
    try {
      const { data } = await api.post('/api/auth/login', { email, password })
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Invalid credentials')
    }
  }
)

export const registerThunk = createAsyncThunk(
  'auth/register',
  async ({ full_name, email, password }, { rejectWithValue }) => {
    try {
      const { data } = await api.post('/api/auth/register', { full_name, email, password })
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Registration failed')
    }
  }
)

export const logoutThunk = createAsyncThunk(
  'auth/logout',
  async (_, { getState }) => {
    const { refreshToken } = getState().auth
    if (refreshToken) {
      try {
        await api.post('/api/auth/logout', { refresh_token: refreshToken })
      } catch {
        // best-effort — tokens cleared regardless
      }
    }
  }
)

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    accessToken: localStorage.getItem(ACCESS_KEY) || null,
    refreshToken: localStorage.getItem(REFRESH_KEY) || null,
    isReady: false,
    isLoading: false,
    error: null,
  },
  reducers: {
    setTokens(state, { payload }) {
      state.accessToken = payload.accessToken
      state.refreshToken = payload.refreshToken
      saveTokens(payload.accessToken, payload.refreshToken)
    },
    setReady(state) {
      state.isReady = true
    },
    clearAuth(state) {
      state.user = null
      state.accessToken = null
      state.refreshToken = null
      state.isReady = true
      state.isLoading = false
      state.error = null
      clearTokens()
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMe.fulfilled, (state, { payload }) => {
        state.user = payload
        state.isReady = true
        state.error = null
      })
      .addCase(fetchMe.rejected, (state) => {
        state.user = null
        state.accessToken = null
        state.refreshToken = null
        state.isReady = true
        clearTokens()
      })

    builder
      .addCase(loginThunk.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(loginThunk.fulfilled, (state, { payload }) => {
        state.accessToken = payload.access_token
        state.refreshToken = payload.refresh_token
        state.isLoading = false
        saveTokens(payload.access_token, payload.refresh_token)
      })
      .addCase(loginThunk.rejected, (state, { payload }) => {
        state.isLoading = false
        state.error = typeof payload === 'string' ? payload : 'Login failed'
      })

    builder
      .addCase(registerThunk.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(registerThunk.fulfilled, (state, { payload }) => {
        state.accessToken = payload.access_token
        state.refreshToken = payload.refresh_token
        state.isLoading = false
        saveTokens(payload.access_token, payload.refresh_token)
      })
      .addCase(registerThunk.rejected, (state, { payload }) => {
        state.isLoading = false
        state.error = typeof payload === 'string' ? payload : 'Registration failed'
      })

    builder
      .addCase(logoutThunk.pending, (state) => {
        state.isLoading = true
      })
      .addCase(logoutThunk.fulfilled, (state) => {
        state.user = null
        state.accessToken = null
        state.refreshToken = null
        state.isLoading = false
        clearTokens()
      })
  },
})

export const { setTokens, setReady, clearAuth } = authSlice.actions
export default authSlice.reducer
