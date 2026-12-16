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
  group?: string // preview de grupos: rótulo "só pro grupo"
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
