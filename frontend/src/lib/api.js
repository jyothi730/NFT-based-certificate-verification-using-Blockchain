import axios from 'axios'
import useAuth from '../state/useAuth.js'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000',
})

api.interceptors.request.use((config)=>{
  const { token } = useAuth.getState()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export const AuthApi = {
  async login(email,password){
    const { data } = await api.post('/api/auth/login',{ email,password })
    return data
  },
  async signup(name, email, password, role, organization){
    const { data } = await api.post('/api/auth/signup',{ name, email, password, role, organization })
    return data
  },
  async me(){
    const { data } = await api.get('/api/auth/me')
    return data
  }
}

export const CertApi = {
  async issue(payload){
    const { data } = await api.post('/api/cert/issue', payload)
    return data
  },
  async verifyById(certificateId){
    const { data } = await api.get(`/api/cert/verify/by-id/${certificateId}`)
    return data
  },
  async verifyByTokenId(tokenId){
    const { data } = await api.get(`/api/cert/verify/by-token-id/${tokenId}`)
    return data
  },
  async verifyByToken(token){
    const { data } = await api.get(`/api/cert/verify`, { params: { token } })
    return data
  },
  async verifyQr(qrData){
    const { data } = await api.post('/api/cert/verify/qr', { qrData })
    return data
  },
  async getContractInfo(){
    const { data } = await api.get('/api/cert/contract/info')
    return data
  }
}

export default api
