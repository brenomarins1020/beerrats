export type User = {
  id: string
  username: string
  college: string
  avatar_url: string | null
  cover: string
  created_at: string
  posts: number
  quentes: number
  geladas: number
  points: number
  rank: number
  streak?: number
  max_streak?: number
  group?: GroupRef | null
  groups?: GroupRef[]
}

export type Author = Pick<User, 'id' | 'username' | 'college' | 'avatar_url' | 'streak'>

export type Post = {
  id: string
  image_url: string
  caption: string | null
  created_at: string
  author: Author
  quentes: number
  geladas: number
  my_vote: 'quente' | 'gelada' | null
  group?: string | null // nome do grupo quando a foto é "só pro grupo"
  group_id?: string | null
  public?: boolean // também está no Geral
  groups?: string[] // grupos (que eu conheço) onde a foto foi postada
}

export type Session = { token: string; user: User }

export type Comment = { id: string; body: string; created_at: string; author: Pick<User, 'id' | 'username' | 'avatar_url'> }

export type PostComment = Omit<Comment, 'author'> & {
  likes?: number
  liked?: boolean
  author: Comment['author'] & { college?: string | null; quentes?: number }
}

export type StreakStatus = { streak: number; max_streak: number; lost: number; can_save: boolean; next_save_at: string | null }

// Comentário que alguém deixou numa foto minha (notificação no sininho)
export type CommentOnMe = Comment & { post_id: string; image_url: string }

// ===== Grupos =====
export type GroupRef = { id: string; name: string; photo_url: string | null }
export type Group = GroupRef & { owner: string; mine: boolean; members: number; pending?: boolean; member?: boolean }
export type GroupMember = { username: string; avatar_url: string | null; points: number; owner: boolean; me: boolean }
export type MyGroupItem = Group & { list: GroupMember[] }
export type MyGroup = { groups: MyGroupItem[]; pendings: Group[] }
export type GroupNotif = { id: string; kind: 'request' | 'sent'; at: string; status: 'pending' | 'accepted' | 'declined' | 'withdrawn'; user: string; avatar_url: string | null; group: Group }
export type GroupRank = GroupRef & { members: number; points: number; posts: number; rank: number }
