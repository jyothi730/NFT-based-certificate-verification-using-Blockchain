import { useEffect, useState } from 'react'
import { CertApi } from '../lib/api.js'
import { Scanner } from '@yudiel/react-qr-scanner'

export default function VerifyPage(){
  const [certificateId,setCertificateId]=useState('')
  const [tokenId,setTokenId]=useState('')
  const [verifyMode,setVerifyMode]=useState('certId') // certId, tokenId
  const [verifying,setVerifying]=useState(false)
  const [result,setResult]=useState(null)
  const [error,setError]=useState('')
  const [showScanner,setShowScanner]=useState(false)

  async function verifyById(){
    setVerifying(true); setError(''); setResult(null)
    try{
      const res = await CertApi.verifyById(certificateId.trim())
      setResult(res)
    }catch(err){
      setError(err.response?.data?.message || 'Verification failed')
    }finally{
      setVerifying(false)
    }
  }

  async function verifyByTokenId(){
    setVerifying(true); setError(''); setResult(null)
    try{
      const res = await CertApi.verifyByTokenId(tokenId.trim())
      setResult(res)
    }catch(err){
      setError(err.response?.data?.message || 'Verification failed')
    }finally{
      setVerifying(false)
    }
  }

  async function onScan(data){
    if(!data) return
    try{
      if(typeof data==='string'){
        try{
          const url = new URL(data)
          const token = url.searchParams.get('token')
          const urlTokenId = url.searchParams.get('tokenId')

          if(urlTokenId){
            const res = await CertApi.verifyByTokenId(urlTokenId)
            setResult(res)
            setShowScanner(false)
            return
          }

          if(token){
            const res = await CertApi.verifyByToken(token)
            setResult(res)
            setShowScanner(false)
            return
          }
        }catch{ /* not a URL, fall through */ }
      }
      const payload = typeof data==='string'?data:JSON.stringify(data)
      const res = await CertApi.verifyQr(payload)
      setResult(res)
      setShowScanner(false)
    }catch(err){
      setError('Invalid QR or verification failed')
    }
  }

  useEffect(()=>{
    const params = new URLSearchParams(window.location.search)
    const token = params.get('token')
    const certId = params.get('cert')
    const urlTokenId = params.get('tokenId')

    if(urlTokenId){
      setTokenId(urlTokenId)
      setVerifyMode('tokenId')
      ;(async()=>{
        setVerifying(true); setError(''); setResult(null)
        try{ const res = await CertApi.verifyByTokenId(urlTokenId); setResult(res) }
        catch(err){ setError('Verification failed') }
        finally{ setVerifying(false) }
      })()
    } else if(token){
      ;(async()=>{
        setVerifying(true); setError(''); setResult(null)
        try{ const res = await CertApi.verifyByToken(token); setResult(res) }
        catch(err){ setError('Verification failed') }
        finally{ setVerifying(false) }
      })()
    } else if(certId){
      setCertificateId(certId)
      ;(async()=>{
        setVerifying(true); setError(''); setResult(null)
        try{ const res = await CertApi.verifyById(certId); setResult(res) }
        catch(err){ setError('Verification failed') }
        finally{ setVerifying(false) }
      })()
    }
  },[])

  return (
    <div style={{maxWidth:720, margin:'0 auto'}}>
      <h1 className="title">Certificate Verification</h1>
      <p className="subtitle">Verify NFT certificates using Token ID or Certificate ID</p>

      <div className="grid two">
        <div className="card">
          <div style={{display:'flex',gap:8,marginBottom:16}}>
            <button
              onClick={()=>setVerifyMode('tokenId')}
              style={{
                padding:'8px 16px',
                border:'1px solid #d1d5db',
                borderRadius:'6px',
                background: verifyMode==='tokenId' ? '#8b5cf6' : 'white',
                color: verifyMode==='tokenId' ? 'white' : '#374151',
                cursor:'pointer'
              }}
            >
              Token ID
            </button>
            <button
              onClick={()=>setVerifyMode('certId')}
              style={{
                padding:'8px 16px',
                border:'1px solid #d1d5db',
                borderRadius:'6px',
                background: verifyMode==='certId' ? '#3b82f6' : 'white',
                color: verifyMode==='certId' ? 'white' : '#374151',
                cursor:'pointer'
              }}
            >
              Certificate ID
            </button>
          </div>

          {verifyMode === 'tokenId' ? (
            <div className="field" style={{display:'flex',gap:12,alignItems:'center'}}>
              <input
                type="number"
                placeholder="Enter NFT Token ID (e.g., 1)"
                value={tokenId}
                onChange={e=>setTokenId(e.target.value)}
                style={{flex:1}}
              />
              <button className="btn" onClick={verifyByTokenId} disabled={verifying || !tokenId}>
                {verifying?'Verifying...':'Verify'}
              </button>
            </div>
          ) : (
            <div className="field" style={{display:'flex',gap:12,alignItems:'center'}}>
              <input
                placeholder="e.g., CERT-12345678"
                value={certificateId}
                onChange={e=>setCertificateId(e.target.value)}
                style={{flex:1}}
              />
              <button className="btn" onClick={verifyById} disabled={verifying || !certificateId}>
                {verifying?'Verifying...':'Verify'}
              </button>
            </div>
          )}

          <div style={{margin:'12px 0',textAlign:'center',color:'#6b7280'}}>or</div>

          <div className="card" style={{background:'#eff6ff'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <div style={{fontWeight:700,marginBottom:4}}>QR Code Scanning</div>
                <div style={{color:'#6b7280'}}>Scan certificate QR codes</div>
              </div>
              <button className="btn secondary" onClick={()=>setShowScanner(v=>!v)}>
                {showScanner?'Close Scanner':'Open Camera'}
              </button>
            </div>
            {showScanner && (
              <div style={{marginTop:12}}>
                <Scanner onDecode={onScan} onError={()=>{}} style={{width:'100%'}}/>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <h3>Verification Result</h3>
          {!result && <p style={{color:'#6b7280'}}>Enter a Token ID, Certificate ID, or scan a QR code to verify.</p>}
          {error && <div className="badge status invalid" style={{marginBottom:12}}>{error}</div>}
          {result && (
            <div>
              <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:12,flexWrap:'wrap'}}>
                <span className={`badge status ${result.isValid?'valid':'invalid'}`} style={{fontSize:'16px',padding:'8px 16px'}}>
                  {result.isValid?'VALID':'INVALID'}
                </span>
                {result.tokenId && (
                  <span className="badge" style={{backgroundColor:'#8b5cf6',color:'white'}}>
                    NFT #{result.tokenId}
                  </span>
                )}
              </div>

              {result.tokenId && (
                <div style={{marginBottom:16,padding:12,backgroundColor:'#f5f3ff',borderRadius:8,border:'1px solid #8b5cf6'}}>
                  <div style={{fontSize:'12px',color:'#6b7280'}}>NFT Token ID</div>
                  <div style={{fontSize:'20px',fontWeight:'bold',color:'#4c1d95'}}>{result.tokenId}</div>
                  {result.contractAddress && (
                    <div style={{marginTop:4,fontSize:'11px',color:'#6b7280'}}>
                      Contract: {result.contractAddress}
                    </div>
                  )}
                </div>
              )}

              <div style={{marginBottom:8}}><b>Certificate ID:</b> {result.certificate?.certificateId || '—'}</div>
              <div style={{marginBottom:8}}><b>Recipient:</b> {result.certificate?.recipientName || result.nftData?.holderName || '—'}</div>
              <div style={{marginBottom:8}}><b>Course:</b> {result.certificate?.courseName || result.nftData?.courseName || '—'}</div>
              <div style={{marginBottom:8}}><b>Issued On:</b> {result.certificate ? new Date(result.certificate.issuedOn).toDateString() : result.nftData?.validFrom ? new Date(result.nftData.validFrom * 1000).toDateString() : '—'}</div>

              {result.nftData && (
                <div style={{marginTop:12,padding:12,backgroundColor:'#f0f9ff',borderRadius:8,border:'1px solid #0ea5e9'}}>
                  <h4 style={{margin:'0 0 8px 0',color:'#0c4a6e'}}>On-Chain Data</h4>
                  <div style={{fontSize:'12px'}}>
                    <div><b>Owner:</b> {result.nftData.owner?.slice(0,10)}...{result.nftData.owner?.slice(-8)}</div>
                    <div><b>IPFS Hash:</b> {result.nftData.ipfsHash || '—'}</div>
                    <div><b>Revoked:</b> {result.nftData.revoked ? 'Yes' : 'No'}</div>
                    {result.nftData.validUntil > 0 && (
                      <div><b>Valid Until:</b> {new Date(result.nftData.validUntil * 1000).toDateString()}</div>
                    )}
                  </div>
                </div>
              )}

              {result.certificate?.ipfsHash && (
                <div style={{marginTop:8}}><b>IPFS:</b> {result.certificate.ipfsHash}</div>
              )}

              {result.onChainOnly && (
                <div style={{marginTop:12,padding:8,backgroundColor:'#fef3c7',borderRadius:4,fontSize:'12px',color:'#92400e'}}>
                  This certificate exists on blockchain but not in our database.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
