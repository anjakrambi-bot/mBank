import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import api from '../../services/api'

export const fetchCards = createAsyncThunk(
  'cards/fetchAll',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get('/api/cards')
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to load cards')
    }
  }
)

export const fetchCard = createAsyncThunk(
  'cards/fetchOne',
  async (cardId, { rejectWithValue }) => {
    try {
      const { data } = await api.get(`/api/cards/${cardId}`)
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to load card')
    }
  }
)

export const issueCard = createAsyncThunk(
  'cards/issue',
  async ({ accountId, brand }, { rejectWithValue }) => {
    try {
      const { data } = await api.post(`/api/accounts/${accountId}/cards`, { brand })
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to issue card')
    }
  }
)

export const freezeCard = createAsyncThunk(
  'cards/freeze',
  async (cardId, { rejectWithValue }) => {
    try {
      const { data } = await api.post(`/api/cards/${cardId}/freeze`)
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to freeze card')
    }
  }
)

export const unfreezeCard = createAsyncThunk(
  'cards/unfreeze',
  async (cardId, { rejectWithValue }) => {
    try {
      const { data } = await api.post(`/api/cards/${cardId}/unfreeze`)
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to unfreeze card')
    }
  }
)

export const cancelCard = createAsyncThunk(
  'cards/cancel',
  async (cardId, { rejectWithValue }) => {
    try {
      const { data } = await api.post(`/api/cards/${cardId}/cancel`)
      return data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail ?? 'Failed to cancel card')
    }
  }
)

function upsertCard(list, card) {
  const idx = list.findIndex((c) => c.id === card.id)
  if (idx >= 0) {
    list[idx] = card
  } else {
    list.unshift(card)
  }
}

const cardsSlice = createSlice({
  name: 'cards',
  initialState: {
    list: [],
    current: null,
    status: 'idle',       // idle | loading | success | error
    currentStatus: 'idle',
    actionError: null,
    error: null,
  },
  reducers: {
    clearCurrent(state) {
      state.current = null
      state.currentStatus = 'idle'
      state.error = null
    },
    clearActionError(state) {
      state.actionError = null
    },
    resetCards(state) {
      state.list = []
      state.status = 'idle'
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCards.pending, (state) => {
        state.status = 'loading'
        state.error = null
      })
      .addCase(fetchCards.fulfilled, (state, { payload }) => {
        state.status = 'success'
        state.list = payload.cards
      })
      .addCase(fetchCards.rejected, (state, { payload }) => {
        state.status = 'error'
        state.error = payload
      })

    builder
      .addCase(fetchCard.pending, (state) => {
        state.currentStatus = 'loading'
        state.error = null
      })
      .addCase(fetchCard.fulfilled, (state, { payload }) => {
        state.currentStatus = 'success'
        state.current = payload
      })
      .addCase(fetchCard.rejected, (state, { payload }) => {
        state.currentStatus = 'error'
        state.error = payload
      })

    builder.addCase(issueCard.fulfilled, (state, { payload }) => {
      state.list.unshift(payload)
      state.actionError = null
    })
    builder.addCase(issueCard.rejected, (state, { payload }) => {
      state.actionError = payload
    })

    for (const thunk of [freezeCard, unfreezeCard, cancelCard]) {
      builder
        .addCase(thunk.fulfilled, (state, { payload }) => {
          upsertCard(state.list, payload)
          if (state.current?.id === payload.id) state.current = payload
          state.actionError = null
        })
        .addCase(thunk.rejected, (state, { payload }) => {
          state.actionError = payload
        })
    }
  },
})

export const { clearCurrent, clearActionError, resetCards } = cardsSlice.actions
export default cardsSlice.reducer
