import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getAllPosts, getPostBySlug } from "@/lib/blog"

export function generateStaticParams() {
  const isDev = process.env.NODE_ENV === "development"
  return getAllPosts(isDev).map((post) => ({ slug: post.slug }))
}

export function generateMetadata({
  params,
}: {
  params: { slug: string }
}): Metadata {
  const isDev = process.env.NODE_ENV === "development"
  const post = getPostBySlug(params.slug, isDev)
  if (!post) {
    return { title: "Not Found | Troy Allen" }
  }
  return {
    title: `${post.title} | Troy Allen`,
  }
}

export default function BlogPostPage({
  params,
}: {
  params: { slug: string }
}) {
  const isDev = process.env.NODE_ENV === "development"
  const post = getPostBySlug(params.slug, isDev)

  if (!post) {
    notFound()
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <article className="mono-doc">
        <div className="mb-6 text-sm">
          <Link href="/" className="mono-muted hover:text-foreground">
            &larr; home
          </Link>
        </div>

        <header className="mb-8 pb-4 border-b border-border">
          <h1 className="mono-title">
            {post.title}
            {post.draft && (
              <span className="ml-2 text-xs font-normal mono-muted">[draft]</span>
            )}
          </h1>
          <div className="text-xs mono-muted mt-1">
            {post.date && <time>{post.date}</time>}
            {post.date && " · "}
            <span>{post.readingTime}</span>
          </div>
        </header>

        <div
          className="mono-markdown"
          dangerouslySetInnerHTML={{ __html: post.html }}
        />

        <footer className="mono-footer flex items-center justify-between">
          <Link href="/" className="hover:text-foreground">
            &larr; back to troycallen.com
          </Link>
          <span>Troy Allen 2026</span>
        </footer>
      </article>
    </main>
  )
}
