import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useAuth from '../state/useAuth.js'
import useWallet from '../state/useWallet.js'
import { CertApi, AuthApi } from '../lib/api.js'

export default function DashboardPage(){

  const { token, user, setAuth } = useAuth()

  // remove unused variables
  const { isConnected, address } = useWallet()

  const navigate = useNavigate()

  const [form, setForm] = useState({
    certificateId: '',
    recipientName: '',
    recipientEmail: '',
    recipientWalletAddress: '',
    courseName: '',
    issuedOn: new Date().toISOString().slice(0,10),
    validUntil: '',
  })

  const [submitting,setSubmitting]=useState(false)
  const [result,setResult]=useState(null)
  const [error,setError]=useState('')
  const [activeTab, setActiveTab] = useState('issue')

  useEffect(()=>{
    if(!token){
      navigate('/login')
      return
    }

    if(user && user.role === 'ADMIN'){
      navigate('/admin')
    }

  },[token,user,navigate])


  useEffect(()=>{

    async function fetchMe(){

      if(token && !user){
        try{

          const res = await AuthApi.me()

          setAuth({
            token,
            user:{
              id: res.user.sub,
              role: res.user.role,
              email: res.user.email,
              name: res.user.email.split('@')[0]
            }
          })

        }catch(err){
          console.error("Failed to fetch user",err)
        }
      }

    }

    fetchMe()

  },[token,user,setAuth])


  function updateField(e){

    const { name, value } = e.target

    setForm(prev => ({
      ...prev,
      [name]: value
    }))

  }


  async function onSubmit(e){

    e.preventDefault()

    setSubmitting(true)
    setError('')
    setResult(null)

    try{

      const payload = {

        certificateId: form.certificateId.trim(),
        recipientName: form.recipientName.trim(),
        recipientEmail: form.recipientEmail.trim() || undefined,
        recipientWalletAddress: form.recipientWalletAddress.trim() || undefined,
        courseName: form.courseName.trim(),
        issuedOn: form.issuedOn,
        validUntil: form.validUntil || undefined,

      }

      console.log('Issuing certificate with wallet:', payload.recipientWalletAddress)

      const res = await CertApi.issue(payload)

      setResult(res)

    }catch(err){

      setError(err?.response?.data?.message || 'Failed to issue certificate')

    }finally{

      setSubmitting(false)

    }

  }


  return (

    <div>

      <h1 className="title">Issuer Dashboard</h1>
      <p className="subtitle">Issue and manage blockchain NFT certificates</p>


      <div style={{ display:'flex', gap:'8px', marginBottom:'24px' }}>

        <button
          onClick={()=>setActiveTab('issue')}
          style={{
            padding:'8px 16px',
            border:'1px solid #d1d5db',
            borderRadius:'6px',
            background: activeTab==='issue' ? '#3b82f6' : 'white',
            color: activeTab==='issue' ? 'white' : '#374151',
            cursor:'pointer'
          }}
        >
          Issue Certificate
        </button>

        <button
          onClick={()=>setActiveTab('certificates')}
          style={{
            padding:'8px 16px',
            border:'1px solid #d1d5db',
            borderRadius:'6px',
            background: activeTab==='certificates' ? '#3b82f6' : 'white',
            color: activeTab==='certificates' ? 'white' : '#374151',
            cursor:'pointer'
          }}
        >
          View Certificates
        </button>

      </div>



      {activeTab === 'issue' && (

        <div className="grid two">

          <div className="card">

            <h3>Issue New NFT Certificate</h3>

            <div style={{
              padding:'12px',
              marginBottom:'16px',
              borderRadius:'8px',
              backgroundColor: isConnected ? '#f0f9ff' : '#fef3c7',
              border:`1px solid ${isConnected ? '#0ea5e9' : '#f59e0b'}`
            }}>

              <div style={{ display:'flex', alignItems:'center', gap:'8px' }}>

                <div style={{
                  width:'8px',
                  height:'8px',
                  borderRadius:'50%',
                  backgroundColor: isConnected ? '#10b981' : '#f59e0b'
                }} />

                <span style={{ fontWeight:'500', color: isConnected ? '#0c4a6e' : '#92400e' }}>
                  {isConnected && address
                    ? `Connected to ${address.slice(0,6)}...${address.slice(-4)}`
                    : 'MetaMask not connected'}
                </span>

              </div>

            </div>



            <form onSubmit={onSubmit}>

              <div className="field">
                <label>Student Name</label>
                <input name="recipientName" value={form.recipientName} onChange={updateField} required />
              </div>

              <div className="field">
                <label>Course</label>
                <input name="courseName" value={form.courseName} onChange={updateField} required />
              </div>

              <div className="field">
                <label>Date of Issue</label>
                <input type="date" name="issuedOn" value={form.issuedOn} onChange={updateField} required />
              </div>

              <div className="field">
                <label>Valid Until</label>
                <input type="date" name="validUntil" value={form.validUntil} onChange={updateField} />
              </div>

              <div className="field">
                <label>Certificate ID</label>
                <input name="certificateId" value={form.certificateId} onChange={updateField} required />
              </div>

              <div className="field">
                <label>Recipient Email</label>
                <input name="recipientEmail" type="email" value={form.recipientEmail} onChange={updateField} />
              </div>

              <div className="field">
                <label>Recipient Wallet Address</label>
                <input name="recipientWalletAddress" value={form.recipientWalletAddress} onChange={updateField} />
              </div>


              {error && (
                <div className="badge status invalid" style={{marginBottom:12}}>
                  {error}
                </div>
              )}

              <button className="btn" disabled={submitting}>
                {submitting ? 'Minting NFT...' : 'Issue Certificate as NFT'}
              </button>

            </form>

          </div>



          <div className="card">

            <h3>Result</h3>

            {!result && (
              <p style={{color:'#6b7280'}}>
                Issue a certificate to see NFT details and QR code here.
              </p>
            )}

            {result && (

              <div>

                {result.qr && (
                  <img
                    src={result.qr}
                    alt="Certificate QR"
                    style={{
                      width:200,
                      height:200,
                      background:'#fff',
                      padding:8,
                      borderRadius:12
                    }}
                  />
                )}

                <div style={{marginTop:12}}>
                  <b>Verify URL:</b>{' '}
                  <a href={result.verifyUrl} target="_blank" rel="noreferrer">Open</a>
                </div>

                <div><b>IPFS Hash:</b> {result.ipfsHash}</div>
                <div><b>Token ID:</b> {result.tokenId}</div>

              </div>

            )}

          </div>

        </div>

      )}



      {activeTab === 'certificates' && (

        <div>

          <button
            onClick={()=>navigate('/issuer-certificates')}
            className="btn"
          >
            View All Certificates
          </button>

        </div>

      )}

    </div>

  )

}