import { headers } from 'next/headers'

export const dynamic = 'force-dynamic'

export default function SpotifyAuth({
  searchParams,
}: {
  searchParams: { secret?: string }
}) {
  const isDev = process.env.NODE_ENV === 'development'
  const authSecret = process.env.SPOTIFY_AUTH_SECRET
  const providedSecret = searchParams.secret

  const isAllowed = isDev || (Boolean(authSecret) && providedSecret === authSecret)

  if (!isAllowed) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Not available</div>
      </div>
    )
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID
  if (!clientId) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Missing SPOTIFY_CLIENT_ID</div>
      </div>
    )
  }

  const hdrs = headers()
  const host = hdrs.get('x-forwarded-host') || hdrs.get('host') || 'troycallen.com'
  const proto = hdrs.get('x-forwarded-proto') || (isDev ? 'http' : 'https')
  const redirectUri = `${proto}://${host}/api/auth/callback/spotify`

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: 'user-read-currently-playing user-read-playback-state',
    redirect_uri: redirectUri,
    ...(providedSecret ? { state: providedSecret } : {}),
  })

  const authUrl = `https://accounts.spotify.com/authorize?${params.toString()}`

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
      <div className="max-w-2xl mx-auto px-8 py-16 text-center">
        <h1 className="text-4xl font-bold mb-8">Spotify Re-Authentication</h1>
        <p className="text-muted-foreground mb-8">
          Click below to generate a fresh Spotify refresh token and store it in Redis.
        </p>

        <a
          href={authUrl}
          className="inline-block bg-foreground text-background hover:bg-muted-foreground px-6 py-3 rounded-lg font-medium transition-colors no-underline"
        >
          Re-authenticate with Spotify
        </a>
      </div>
    </div>
  )
}