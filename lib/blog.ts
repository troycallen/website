import fs from 'fs'
import path from 'path'
import { marked } from 'marked'

export const BLOG_DIR = path.join(process.cwd(), 'content', 'blog')

export interface BlogPostMeta {
  slug: string
  title: string
  date: string
  draft: boolean
  readingTime: string
}

export interface BlogPost extends BlogPostMeta {
  content: string
  html: string
}

marked.setOptions({
  gfm: true,
  breaks: false,
})

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function estimateReadingTime(markdown: string): string {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length
  const minutes = Math.max(1, Math.round(words / 200))
  return `${minutes} min read`
}

export function parseFrontmatter(raw: string): {
  data: Record<string, string | boolean>
  content: string
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) {
    return { data: {}, content: raw }
  }

  const data: Record<string, string | boolean> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':')
    if (idx === -1) continue
    const key = line.slice(0, idx).trim()
    let value = line.slice(idx + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (value === 'true') {
      data[key] = true
    } else if (value === 'false') {
      data[key] = false
    } else {
      data[key] = value
    }
  }

  return { data, content: match[2] }
}

export function renderMarkdown(markdown: string): string {
  return marked.parse(markdown, { async: false }) as string
}

export function getAllPosts(includeDrafts = false): BlogPostMeta[] {
  if (!fs.existsSync(BLOG_DIR)) {
    return []
  }

  const files = fs.readdirSync(BLOG_DIR).filter((file) => file.endsWith('.md'))
  const posts: BlogPostMeta[] = []

  for (const file of files) {
    const slug = file.replace(/\.md$/, '')
    const raw = fs.readFileSync(path.join(BLOG_DIR, file), 'utf8')
    const { data, content } = parseFrontmatter(raw)
    const draft = data.draft === true

    if (draft && !includeDrafts) {
      continue
    }

    posts.push({
      slug,
      title: typeof data.title === 'string' && data.title ? data.title : slug,
      date: typeof data.date === 'string' && data.date ? data.date : '',
      draft,
      readingTime: estimateReadingTime(content),
    })
  }

  return posts.sort((a, b) => b.date.localeCompare(a.date))
}

export function getPostBySlug(slug: string, includeDrafts = false): BlogPost | null {
  const safe = sanitizeSlug(slug)
  if (!safe || safe !== slug) {
    return null
  }

  const filePath = path.join(BLOG_DIR, `${safe}.md`)
  if (!fs.existsSync(filePath)) {
    return null
  }

  const raw = fs.readFileSync(filePath, 'utf8')
  const { data, content } = parseFrontmatter(raw)
  const draft = data.draft === true

  if (draft && !includeDrafts) {
    return null
  }

  return {
    slug: safe,
    title: typeof data.title === 'string' && data.title ? data.title : safe,
    date: typeof data.date === 'string' && data.date ? data.date : '',
    draft,
    readingTime: estimateReadingTime(content),
    content,
    html: renderMarkdown(content),
  }
}
