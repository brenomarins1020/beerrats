import { useState } from 'react'
import { Camera } from './Camera'

// Teste da câmera sem postar nada: beerrats.vercel.app/?preview=camera
export const isCamTest = () => new URLSearchParams(location.search).get('preview') === 'camera'

export function CamTest() {
  const [open, setOpen] = useState(true)
  const [shot, setShot] = useState<string | null>(null)
  return (
    <div className="camtest">
      <p className="camtest__t">Teste da câmera 📸</p>
      <p className="camtest__s">Nada aqui é postado.</p>
      {shot && <img className="camtest__img" src={shot} alt="" />}
      <button className="btn btn--primary" onClick={() => setOpen(true)}>Abrir câmera</button>
      <a className="camtest__back" href="/">Voltar pro app</a>
      <Camera open={open} facing="environment" onClose={() => setOpen(false)} onNative={() => {}}
        onCapture={(f) => { if (shot) URL.revokeObjectURL(shot); setShot(URL.createObjectURL(f)) }} />
    </div>
  )
}
