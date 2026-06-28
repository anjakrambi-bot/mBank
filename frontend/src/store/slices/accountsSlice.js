import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import api from '../../services/api'

export const fetchAccounts = createAsyncThunk(
  'accounts/fetchAll',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get('/api/accounts')
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to load accounts')
    }
  }
)

export const fetchAccount = createAsyncThunk(
  'accounts/fetchOne',
  async (id, { rejectWithValue }) => {
    try {
      const { data } = await api.get(`/api/accounts/${id}`)
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to load account')
    }
  }
)

export const openAccount = createAsyncThunk(
  'accounts/open',
  async (type, { rejectWithValue }) => {
    try {
      const { data } = await api.post('/api/accounts', { type })
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to open account')
    }
  }
)

const accountsSlice = createSlice({
  name: 'accounts',
  initialState: {
    list: [],
    totalBalance: null,
    current: null,
    status: 'idle',       // idle | loading | success | error
    currentStatus: 'idle',
    error: null,
  },
  reducers: {
    clearCurrent(state) {
      state.current = null
      state.currentStatus = 'idle'
      state.error = null
    },
    resetAccounts(state) {
      state.list = []
      state.totalBalance = null
      state.status = 'idle'
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAccounts.pending, (state) => {
        state.status = 'loading'
        state.error = null
      })
      .addCase(fetchAccounts.fulfilled, (state, { payload }) => {
        state.status = 'success'
        state.list = payload.accounts
        state.totalBalance = payload.total_balance
      })
      .addCase(fetchAccounts.rejected, (state, { payload }) => {
        state.status = 'error'
        state.error = payload
      })

    builder
      .addCase(fetchAccount.pending, (state) => {
        state.currentStatus = 'loading'
        state.error = null
      })
      .addCase(fetchAccount.fulfilled, (state, { payload }) => {
        state.currentStatus = 'success'
        state.current = payload
      })
      .addCase(fetchAccount.rejected, (state, { payload }) => {
        state.currentStatus = 'error'
        state.error = payload
      })

    builder.addCase(openAccount.fulfilled, (state, { payload }) => {
      state.list.unshift(payload)
    })
  },
})

export const { clearCurrent, resetAccounts } = accountsSlice.actions
export default accountsSlice.reducer
