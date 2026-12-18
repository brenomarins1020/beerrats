import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { MAX_GROUPS, cancelRequest, createGroup, refreshGroup, useMyGroups, usePendingGroups } from '../lib/groups'
import { GroupPic, GroupPicker, PhotoInput, shareGroup } from './Groups'
import { IconX } from './Icons'

const ease = [0.25, 1, 0.5, 1] as const

// Menu dos grupos (abre pelo seletor no meio da aba): escolher grupo, compartilhar, criar, entrar
export function GroupsMenu({ open, selected, onPick, onClose }: { open: boolean; selected: string | null; onPick: (id: string | null) => void; onClose: () => void }) {
  const { session } = useStore()
  const groups = useMyGroups()
  const pendings = usePendingGroups()
  const [view, setView] = useState<'list' | 'create' | 'join'>('list')
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }) }, [view])
  useEffect(() => {
    if (!open || !session) return
    setView('list')
    void refreshGroup()
  }, [open, session])
  const canMore = groups.length < MAX_GROUPS
  const pick = (id: string | null) => { buzz(8); onPick(id); onClose() }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="sheet-backdrop gmenu" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div ref={scroller} className="sheet gmenu__sheet" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 40 }}>
            <span className="sheet__grip" />
            <button className="icon-btn gmenu__x" onClick={onClose} aria-label="Fechar"><IconX size={20} /></button>
            {view === 'list' ? (
              <motion.div key="list" className="gmenu__list" initial={false} animate={{ opacity: 1 }}>
                {groups.length > 1 && (
                  <button className={`gmenu__row ${selected === null ? 'is-sel' : ''}`} onClick={() => pick(null)}>
                    <span className="gmenu__pic">👥</span><span className="gmenu__name">Todos os meus grupos</span>{selected === null && <i>✓</i>}
                  </button>
                )}
                {groups.map((g) => (
                  <button key={g.id} className={`gmenu__row ${selected === g.id || (groups.length === 1) ? 'is-sel' : ''}`} onClick={() => pick(g.id)}>
                    <GroupPic g={g} className="gmenu__pic" /><span className="gmenu__name">{g.name}</span>{(selected === g.id || groups.length === 1) && <i>✓</i>}
                  </button>
                ))}
                {pendings.map((p) => (
                  <div key={p.id} className="gmenu__row is-pending">
                    <GroupPic g={p} className="gmenu__pic" /><span className="gmenu__name">{p.name} <small>· esperando aceitar</small></span>
                    <button onClick={() => { buzz(8); void cancelRequest(p.id) }}>Cancelar</button>
                  </div>
                ))}
                {canMore ? (
                  <>
                    <button className="gmenu__row gmenu__act" onClick={() => { buzz(8); setView('create') }}><span>+ Criar grupo</span></button>
                    <button className="gmenu__row gmenu__act" onClick={() => { buzz(8); setView('join') }}><span>Entrar em um grupo</span></button>
                  </>
                ) : <p className="gp__hint gtab__max">Você está em {MAX_GROUPS} grupos, o máximo 🍻</p>}
              </motion.div>
            ) : view === 'create' ? (
              <motion.div key="create" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease }}>
                <button className="gtab__back" onClick={() => setView('list')}>‹ Voltar</button>
                <NewGroup onMade={(id) => { onPick(id); onClose() }} />
              </motion.div>
            ) : (
              <motion.div key="join" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease }}>
                <button className="gtab__back" onClick={() => setView('list')}>‹ Voltar</button>
                <GroupPicker start="join" onDone={() => setView('list')} onSkip={() => setView('list')} skipLabel="Voltar" />
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Criar um grupo seu: foto + nome
function NewGroup({ onMade }: { onMade: (id: string) => void }) {
  const { toast } = useStore()
  const groups = useMyGroups()
  const [name, setName] = useState('')
  const [photo, setPhoto] = useState<string | undefined>()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const create = async () => {
    if (name.trim().length < 3) return setErr('O nome precisa de pelo menos 3 letras')
    setBusy(true); setErr('')
    try {
      const g = await createGroup(name.trim(), photo)
      buzz([10, 30, 10])
      onMade(g.id)
      toast(`Grupo ${g.name} criado! Chama a galera 🍻`, 'quente')
      setTimeout(() => void shareGroup(g), 500)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="gtab__card">
      <h3>{groups.length ? 'Criar outro grupo' : 'Criar seu grupo'}</h3>
      <p>Você vira o dono: aceita quem entra e muda a foto.</p>
      <div className="gp__make">
        <PhotoInput className={`gp__make-pic ${photo ? 'has-photo' : ''}`} onPick={setPhoto}>
          {photo ? <img src={photo} alt="" draggable={false} /> : <><span>📷</span><small>Foto</small></>}
        </PhotoInput>
        <input className="gp__input" placeholder="Nome do grupo" value={name} maxLength={24} onChange={(e) => { setName(e.target.value); setErr('') }} />
      </div>
      {err && <p className="auth__error">{err}</p>}
      <motion.button className="btn btn--green btn--block" whileTap={{ scale: 0.97 }} onClick={create} disabled={busy}>
        {busy ? <span className="dots"><i /><i /><i /></span> : 'Criar grupo'}
      </motion.button>
    </div>
  )
}
