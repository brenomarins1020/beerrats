export type User = {
  id: string
  username: string
  college: string
  avatar_url: string | null
  created_at: string
  posts: number
  geladas: number
  quentes: number
  chopps: number
  rank: number
}

export type Author = Pick<User, 'id' | 'username' | 'college' | 'avatar_url'>

export type Post = {
  id: string
  image_url: string
  caption: string | null
  created_at: string
  author: Author
  geladas: number
  quentes: number
  my_vote: 'gelada' | 'quente' | null
}

export type College = { college: string; chopps: number; members: number; posts: number }

export type Session = { token: string; user: User }
