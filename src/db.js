import { supabase } from './supabase.js'

// ── Auth ──────────────────────────────────────────────────────
export const auth = {
  signInGoogle: () =>
    supabase?.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    }),
  signOut:     () => supabase?.auth.signOut(),
  getSession:  () => supabase?.auth.getSession(),
  onAuthChange:(cb) => supabase?.auth.onAuthStateChange(cb),
}

// ── Notes ─────────────────────────────────────────────────────
export const notes = {
  /** Returns existing note or null — the cache check */
  async get(userId, subject, classLevel, chapter) {
    const { data } = await supabase
      .from('notes')
      .select('*')
      .eq('user_id',     userId)
      .eq('subject',     subject)
      .eq('class_level', classLevel)
      .eq('chapter',     chapter)
      .maybeSingle()
    return data
  },

  /** Upsert — safe to call even if row already exists */
  async save(userId, subject, classLevel, chapter, style, content) {
    const { data } = await supabase
      .from('notes')
      .upsert(
        { user_id: userId, subject, class_level: classLevel, chapter, style, content },
        { onConflict: 'user_id,subject,class_level,chapter' }
      )
      .select()
      .single()
    return data
  },

  async getById(id) {
    const { data } = await supabase.from('notes').select('*').eq('id', id).maybeSingle()
    return data
  },
}

// ── Doubt sessions ────────────────────────────────────────────
export const doubts = {
  async create(userId, subject, classLevel, chapter) {
    const { data } = await supabase
      .from('doubt_sessions')
      .insert({ user_id: userId, subject, class_level: classLevel, chapter, messages: [] })
      .select()
      .single()
    return data
  },

  async update(id, messages) {
    await supabase
      .from('doubt_sessions')
      .update({ messages, updated_at: new Date().toISOString() })
      .eq('id', id)
  },

  async getById(id) {
    const { data } = await supabase.from('doubt_sessions').select('*').eq('id', id).maybeSingle()
    return data
  },
}

// ── Posts ─────────────────────────────────────────────────────
export const posts = {
  async list(limit = 40) {
    const { data } = await supabase
      .from('posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit)
    return data || []
  },

  async create(payload) {
    const { data } = await supabase.from('posts').insert(payload).select().single()
    return data
  },

  async toggleLike(postId) {
    const { data } = await supabase.rpc('toggle_like', { p_post_id: postId })
    return data
  },

  async getLikedByUser(userId) {
    const { data } = await supabase
      .from('post_likes')
      .select('post_id')
      .eq('user_id', userId)
    return new Set((data || []).map(r => r.post_id))
  },
}

// ── Comments ──────────────────────────────────────────────────
export const comments = {
  async list(postId) {
    const { data } = await supabase
      .from('comments')
      .select('*')
      .eq('post_id', postId)
      .order('created_at', { ascending: true })
    return data || []
  },

  async add(postId, userId, authorName, body, isAi = false) {
    const { data } = await supabase
      .from('comments')
      .insert({ post_id: postId, user_id: userId, author_name: authorName, body, is_ai: isAi })
      .select()
      .single()
    return data
  },
}

// ── Storage ───────────────────────────────────────────────────
export const storage = {
  async uploadImage(userId, file) {
    const ext  = file.name.split('.').pop() || 'jpg'
    const path = `${userId}/${Date.now()}.${ext}`
    const { error } = await supabase.storage
      .from('post-images')
      .upload(path, file, { contentType: file.type })
    if (error) throw error
    const { data } = supabase.storage.from('post-images').getPublicUrl(path)
    return data.publicUrl
  },
}

// ── Activity log ──────────────────────────────────────────────
export const activity = {
  async log(userId, type, subject, classLevel, chapter, refId) {
    await supabase.from('activity_log').insert({
      user_id: userId, type, subject,
      class_level: classLevel, chapter, ref_id: refId,
    })
  },

  async getHistory(userId, limit = 80) {
    const { data } = await supabase
      .from('activity_log')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit)
    return data || []
  },
}
