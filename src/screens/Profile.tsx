import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { api, uploadImage } from '../lib/api'
import { squareCrop } from '../lib/image'
import { useStore } from '../lib/store'
import type { Post, User } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { CountUp } from '../components/CountUp'
import { Spinner } from '../components/BeerLoader'
import { PostViewer } from '../components/PostViewer'
import { IconBack, IconCamera, IconLogout } from '../components/Icons'

export function Profile({ username, asOverlay }: { username: string; asOverlay?: boolean }) {
  const { session, refreshKey, openProfile, logout, updateUser, toast, bump } = useStore()
  const [data, setData] = useState<{ user: User; posts: Post[] } | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Post | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const mine = session?.user.username.toLowerCase() === username.toLowerCase()

  useEffect(() => {
    setError('')
    api.profile(session?.token ?? null, username).then(setData).catch((e) => setError((e as Error).message))
  }, [username, refreshKey, session?.token])

  const changeAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f || !session) return
    setUploading(true)
    try {
      const url = await uploadImage(await squareCrop(f), 'avatars')
      const u = await api.updateProfile(session.token, url)
      updateUser(u)
      bump()
      toast('Foto de perfil atualizada 📸', 'gelada')
    } catch (err) {
      toast((err as Error).message, 'quente')
    } finally {
      setUploading(false)
    }
  }

  const u = data?.user

  return (
    <div className="screen screen--scroll profile">
      <div className="profile__cover">
        {asOverlay && (
          <motion.button className="icon-btn icon-btn--glass profile__back" onClick={() => openProfile(null)} whileTap={{ scale: 0.9 }} aria-label="Voltar">
            <IconBack />
          </motion.button>
        )}
        {mine && !asOverlay && (
          <motion.button className="icon-btn icon-btn--glass profile__logout" onClick={() => confirm('Sair da conta?') && logout()} whileTap={{ scale: 0.9 }} aria-label="Sair">
            <IconLogout size={20} />
          </motion.button>
        )}
      </div>

      {error && <p className="profile__error">{error}</p>}
      {!u && !error && <Spinner />}

      {u && (
        <>
          <div className="profile__id">
            <motion.div className="profile__avatar" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
              <Avatar url={u.avatar_url} name={u.username} size={104} ring />
              {mine && (
                <button className="profile__cam" onClick={() => fileRef.current?.click()} aria-label="Trocar foto">
                  {uploading ? <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}>🍺</motion.span> : <IconCamera size={16} />}
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={changeAvatar} />
            </motion.div>
            <motion.h2 initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }}>@{u.username}</motion.h2>
            <motion.p className="profile__college" initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 }}>🎓 {u.college}</motion.p>
            <motion.span className="profile__rank" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 400, damping: 15 }}>
              #{u.rank} no ranking geral
            </motion.span>
          </div>

          <div className="profile__stats">
            {[
              { label: 'chopps', value: u.chopps, big: true },
              { label: 'fotos', value: u.posts },
              { label: 'geladas', value: u.geladas },
              { label: 'quentes', value: u.quentes },
            ].map((s, i) => (
              <motion.div key={s.label} className={`pstat ${s.big ? 'pstat--big' : ''}`} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 + i * 0.06 }}>
                <strong><CountUp value={s.value} /></strong>
                <span>{s.label}</span>
              </motion.div>
            ))}
          </div>

          <h3 className="profile__section">🍺 Fotos com bebida</h3>
          {data.posts.length === 0 ? (
            <p className="profile__none">{mine ? 'Você ainda não postou nada. Toca no + e solta o primeiro chopp!' : 'Esse rato ainda não postou nada.'}</p>
          ) : (
            <div className="grid">
              {data.posts.map((p, i) => (
                <motion.button key={p.id} className="grid__item" onClick={() => setOpen(p)} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25 + Math.min(i, 12) * 0.03 }} whileTap={{ scale: 0.95 }}>
                  <img src={p.image_url} alt="" loading="lazy" />
                  {p.geladas > 0 && <span className="grid__badge">🧊 {p.geladas}</span>}
                </motion.button>
              ))}
            </div>
          )}
        </>
      )}

      <AnimatePresence>{open && <PostViewer post={open} onClose={() => setOpen(null)} />}</AnimatePresence>
    </div>
  )
}
