import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { api, uploadImage } from '../lib/api'
import { useStore } from '../lib/store'
import { fmtPts } from '../lib/points'
import { canonicalCollege } from '../lib/colleges'
import { FloatField } from '../components/FloatField'
import type { Post, User } from '../lib/types'
import { COVERS, coverBg, isPhotoCover } from '../lib/covers'
import { compressImage } from '../lib/image'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { PostViewer } from '../components/PostViewer'
import { ImageZoom } from '../components/ImageZoom'
import { PhotoSourceSheet } from '../components/PhotoSourceSheet'
import { AvatarCropper } from '../components/AvatarCropper'
import { SLOTS } from '../components/PostTimer'
import { Fire, StreakSaveRow } from '../components/Streak'
import { GroupPic, NotifBell } from '../components/Groups'
import { PREVIEW_GRUPOS } from '../lib/preview'
import { openGroups, useMyGroup, usePendingGroup } from '../lib/groups'
import { IconBack, IconCamera, IconImage, IconLogout, IconPencil, IconPlus } from '../components/Icons'

export function Profile({ username, asOverlay }: { username: string; asOverlay?: boolean }) {
  const group = useMyGroup()
  const pendingGroup = usePendingGroup()
  const { session, refreshKey, openProfile, logout, updateUser, toast, tab, setPostFile, ask, canPost, bump } = useStore()
  const [postSheet, setPostSheet] = useState(false)
  const [collegeOpen, setCollegeOpen] = useState(false)
  const [collegeDraft, setCollegeDraft] = useState('')
  const [collegeBusy, setCollegeBusy] = useState(false)
  const saveCollege = async () => {
    const c = canonicalCollege(collegeDraft)
    if (c.length < 2) return toast('Coloca o nome da faculdade', 'gelada')
    setCollegeBusy(true)
    try { await save({ college: c }); bump(); setCollegeOpen(false); toast('Faculdade atualizada 🎓', 'quente') }
    catch (e) { toast((e as Error).message, 'gelada') }
    finally { setCollegeBusy(false) }
  }
  const [data, setData] = useState<{ user: User; posts: Post[] } | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Post | null>(null)
  const [sheet, setSheet] = useState(false)
  const [raw, setRaw] = useState<File | null>(null)
  const [coverPicker, setCoverPicker] = useState(false)
  const [busy, setBusy] = useState(false)
  const [coverBusy, setCoverBusy] = useState(false)
  const coverRef = useRef<HTMLInputElement>(null)
  const mine = session?.user.username === username
  const visible = asOverlay || tab === 'profile'

  useEffect(() => {
    api.profile(session?.token ?? null, username).then((d) => { setData(d); setError('') }).catch((e) => setError((e as Error).message))
  }, [username, refreshKey, session?.token, visible])

  const save = async (p: { avatar_url?: string; cover?: string; college?: string }) => {
    if (!session) return
    const u = await api.updateProfile(session.token, p)
    updateUser(u)
    setData((d) => (d ? { ...d, user: u } : d))
  }

  const onCropped = async (blob: Blob) => {
    setRaw(null)
    setBusy(true)
    try {
      await save({ avatar_url: await uploadImage(blob, 'avatars') })
      toast('Foto de perfil atualizada 📸', 'quente')
    } catch (e) {
      toast((e as Error).message, 'gelada')
    } finally {
      setBusy(false)
    }
  }

  const onCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setCoverBusy(true)
    try {
      await save({ cover: await uploadImage(await compressImage(f, 1280, 0.82), 'covers') })
      toast('Fundo atualizado 🖼️', 'quente')
      setCoverPicker(false)
    } catch (err) {
      toast((err as Error).message, 'gelada')
    } finally {
      setCoverBusy(false)
    }
  }

  const u = data?.user
  // Preview: tocar na foto de perfil de outra pessoa abre em tela cheia com zoom
  const [zoom, setZoom] = useState(false)
  const canZoom = PREVIEW_GRUPOS && !mine && !!u?.avatar_url

  // Notificação de comentário: abre a foto e desce até os comentários
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!mine || asOverlay) return
    const on = (e: Event) => {
      const id = (e as CustomEvent).detail as string
      const p = data?.posts.find((x) => x.id === id)
      if (p) { setFocus(true); setOpen(p) } else toast('Essa foto não existe mais', 'info')
    }
    window.addEventListener('br:open-my-post', on)
    return () => window.removeEventListener('br:open-my-post', on)
  }, [mine, asOverlay, data, toast])

  // Tocar no menu de baixo fecha a foto aberta
  useEffect(() => {
    const close = () => setOpen(null)
    window.addEventListener('br:nav', close)
    return () => window.removeEventListener('br:nav', close)
  }, [])

  return (
    <div className="screen screen--scroll profile">
      <div className="profile__cover" style={{ background: coverBg(u?.cover) }}>
        {asOverlay && (
          <button className="icon-btn icon-btn--glass profile__back" onClick={() => openProfile(null)} aria-label="Voltar"><IconBack /></button>
        )}
        {mine && !asOverlay && (
          <div className="profile__tools">
            <NotifBell active={tab === 'profile'} />
            <button className="icon-btn icon-btn--glass" onClick={() => setCoverPicker(true)} aria-label="Trocar fundo"><IconImage size={19} /></button>
            <button className="icon-btn icon-btn--glass" onClick={async () => { if (await ask({ title: 'Sair da conta?', ok: 'Sair', danger: true })) logout() }} aria-label="Sair"><IconLogout size={19} /></button>
          </div>
        )}
      </div>

      {error && !u && <p className="profile__none">{error}</p>}
      {!u && !error && <Spinner />}

      {u && (
        <>
          <div className="profile__top">
            <div className="profile__avatar">
              {canZoom ? (
                <button className="profile__zoom" onClick={() => setZoom(true)} aria-label="Ver foto"><Avatar url={u.avatar_url} name={u.username} size={92} ring /></button>
              ) : <Avatar url={u.avatar_url} name={u.username} size={92} ring />}
              {mine && (
                <button className="profile__cam" onClick={() => setSheet(true)} aria-label="Trocar foto">
                  {busy ? <span className="dots dots--sm"><i /><i /><i /></span> : <IconCamera size={15} />}
                </button>
              )}
            </div>
            <div className="profile__stats">
              {[
                { label: 'fotos', value: u.posts },
                { label: 'no ponto', value: u.quentes, cls: 'txt-quente' },
                { label: 'xoxas', value: u.geladas, cls: 'txt-gelada' },
              ].map((s) => (
                <div key={s.label} className="pstat">
                  <strong className={s.cls}>{s.value}</strong>
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className={`profile__id ${PREVIEW_GRUPOS ? 'is-pv' : ''}`}>
            <h2>@{u.username} <Fire n={u.streak} /></h2>
            {PREVIEW_GRUPOS ? (mine && !asOverlay && (
              <button className="profile__group" onClick={openGroups}>
                {group ? <><GroupPic g={group} className="profile__gpic" /> {group.name}</> : pendingGroup ? (pendingGroup.accepted ? <>✅ {pendingGroup.name} <small>Aceito! Vê no sino</small></> : <>⏳ {pendingGroup.name} <small>Esperando aceitar</small></>) : <>👥 Entrar num grupo</>}
              </button>
            )) : mine && !asOverlay ? (
              <button className="profile__college profile__college--edit" onClick={() => { setCollegeDraft(u.college ?? ''); setCollegeOpen(true) }}>
                🎓 {u.college || 'Adicionar faculdade'} <IconPencil size={13} />
              </button>
            ) : u.college && <p className="profile__college">🎓 {u.college}</p>}
            {PREVIEW_GRUPOS && mine && !asOverlay ? null : <span className="profile__rank">🏆 {u.rank}º no ranking · {fmtPts(u.points)} pts</span>}
            {mine && !asOverlay && <StreakSaveRow />}
            {mine && !asOverlay && (
              <motion.button className="profile__post" onClick={async () => { if (await canPost()) setPostSheet(true) }} whileTap={{ scale: 0.9 }} aria-label="Postar foto">
                <IconPlus size={28} />
              </motion.button>
            )}
          </div>

          {mine && !asOverlay && (
            <details className="hours">
              <summary>🕒 Horários de postar</summary>
              <ul>
                {SLOTS.map((s) => <li key={s.label}><span>{s.icon} {s.label}</span><span>{s.range}</span></li>)}
              </ul>
              <p>1 foto por horário · horário de Brasília</p>
            </details>
          )}

          <h3 className="profile__section">Fotos com bebida</h3>
          {data.posts.length === 0 ? (
            <p className="profile__none">{mine ? 'Você ainda não postou nada. Toca no + aí em cima pra postar sua cerveja.' : 'Esse rato ainda não postou nada.'}</p>
          ) : (
            <div className="grid">
              {data.posts.map((p) => (
                <button key={p.id} className="grid__item" onClick={() => { setFocus(false); setOpen(p) }}>
                  <img src={p.image_url} alt="" loading="lazy" />
                  {p.quentes > 0 && <span className="grid__badge">👍 {p.quentes}</span>}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <AnimatePresence>{zoom && u?.avatar_url && <ImageZoom key="z" src={u.avatar_url} onClose={() => setZoom(false)} />}
        {open && <PostViewer key={open.id} post={open} focusComments={focus} onClose={() => { setOpen(null); setFocus(false) }} />}</AnimatePresence>
      <PhotoSourceSheet open={sheet} onClose={() => setSheet(false)} onFile={setRaw} selfie />
      <AnimatePresence>
        {collegeOpen && (
          <motion.div className="sheet-backdrop" onClick={() => setCollegeOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="sheet" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
              <span className="sheet__grip" />
              <h3 className="sheet__title">Sua faculdade</h3>
              <form onSubmit={(e) => { e.preventDefault(); saveCollege() }}>
                <FloatField label="Faculdade" value={collegeDraft} onChange={setCollegeDraft} maxLength={60} autoCapitalize="words" autoComplete="off" autoFocus />
                <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 12 }} disabled={collegeBusy}>
                  {collegeBusy ? <span className="dots"><i /><i /><i /></span> : 'Salvar'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {mine && !asOverlay && <PhotoSourceSheet open={postSheet} onClose={() => setPostSheet(false)} onFile={setPostFile} cameraOnly />}
      <AnimatePresence>{raw && <AvatarCropper file={raw} onCancel={() => setRaw(null)} onDone={onCropped} />}</AnimatePresence>
      <AnimatePresence>
        {coverPicker && u && (
          <motion.div className="sheet-backdrop" onClick={() => setCoverPicker(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="sheet" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
              <span className="sheet__grip" />
              <h3 className="sheet__title">Fundo do perfil</h3>
              <input ref={coverRef} type="file" accept="image/*" hidden onChange={onCoverFile} />
              <div className="swatches">
                <button className={`swatch swatch--photo ${isPhotoCover(u.cover) ? 'is-on' : ''}`} onClick={() => coverRef.current?.click()} aria-label="Foto da galeria"
                  style={isPhotoCover(u.cover) ? { background: coverBg(u.cover) } : undefined}>
                  {coverBusy ? <span className="dots dots--sm"><i /><i /><i /></span> : <IconImage size={20} />}
                </button>
                {Object.keys(COVERS).map((id) => (
                  <button key={id} className={`swatch ${u.cover === id ? 'is-on' : ''}`} style={{ background: COVERS[id] }} aria-label={id}
                    onClick={() => save({ cover: id }).catch((e) => toast((e as Error).message, 'gelada'))} />
                ))}
              </div>
              <button className="sheet__cancel" onClick={() => setCoverPicker(false)}>Pronto</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
