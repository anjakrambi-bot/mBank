import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import api from '../../services/api'

export const fetchTransactions = createAsyncThunk(
  'transactions/fetchAll',
  async ({ accountId, type, skip = 0, limit = 20 } = {}, { rejectWithValue }) => {
    try {
      const params = new URLSearchParams()
      if (accountId) params.set('account_id', accountId)
      if (type) params.set('type', type)
      params.set('skip', skip)
      params.set('limit', limit)
      const { data } = await api.get(`/api/transactions?${params}`)
      return { ...data, skip }
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to load transactions')
    }
  }
)

export const fetchTransaction = createAsyncThunk(
  'transactions/fetchOne',
  async (id, { rejectWithValue }) => {
    try {
      const { data } = await api.get(`/api/transactions/${id}`)
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to load transaction')
    }
  }
)

export const depositThunk = createAsyncThunk(
  'transactions/deposit',
  async ({ accountId, amount, description }, { rejectWithValue }) => {
    try {
      const { data } = await api.post('/api/transactions/deposit', {
        account_id: accountId,
        amount,
        description: description || null,
      })
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Deposit failed')
    }
  }
)

export const withdrawThunk = createAsyncThunk(
  'transactions/withdraw',
  async ({ accountId, amount, description }, { rejectWithValue }) => {
    try {
      const { data } = await api.post('/api/transactions/withdraw', {
        account_id: accountId,
        amount,
        description: description || null,
      })
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Withdrawal failed')
    }
  }
)

export const transferThunk = createAsyncThunk(
  'transactions/transfer',
  async ({ fromAccountId, toAccountNumber, amount, description }, { rejectWithValue }) => {
    try {
      const { data } = await api.post('/api/transactions/transfer', {
        from_account_id: fromAccountId,
        to_account_number: toAccountNumber,
        amount,
        description: description || null,
      })
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Transfer failed')
    }
  }
)

const transactionsSlice = createSlice({
  name: 'transactions',
  initialState: {
    list: [],
    total: 0,
    skip: 0,
    limit: 20,
    status: 'idle',       // idle | loading | success | error
    current: null,
    currentStatus: 'idle',
    error: null,
  },
  reducers: {
    clearCurrent(state) {
      state.current = null
      state.currentStatus = 'idle'
      state.error = null
    },
    resetTransactions(state) {
      state.list = []
      state.total = 0
      state.skip = 0
      state.status = 'idle'
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTransactions.pending, (state) => {
        state.status = 'loading'
        state.error = null
      })
      .addCase(fetchTransactions.fulfilled, (state, { payload }) => {
        state.status = 'success'
        state.list = payload.transactions
        state.total = payload.total
        state.skip = payload.skip
        state.limit = payload.limit
      })
      .addCase(fetchTransactions.rejected, (state, { payload }) => {
        state.status = 'error'
        state.error = payload
      })

    builder
      .addCase(fetchTransaction.pending, (state) => {
        state.currentStatus = 'loading'
        state.error = null
      })
      .addCase(fetchTransaction.fulfilled, (state, { payload }) => {
        state.currentStatus = 'success'
        state.current = payload
      })
      .addCase(fetchTransaction.rejected, (state, { payload }) => {
        state.currentStatus = 'error'
        state.error = payload
      })
  },
})

export const { clearCurrent, resetTransactions } = transactionsSlice.actions
export default transactionsSlice.reducer
