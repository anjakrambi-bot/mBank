import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchMe, setReady } from '../../store/slices/authSlice'

export default function AuthProvider({ children }) {
  const dispatch = useDispatch()
  const accessToken = useSelector((s) => s.auth.accessToken)

  useEffect(() => {
    if (accessToken) {
      dispatch(fetchMe()).finally(() => {
        // fetchMe reducers already call setReady; this is a safety net
      })
    } else {
      dispatch(setReady())
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return children
}
