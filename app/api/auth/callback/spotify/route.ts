import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const error = searchParams.get('error')
  const state = searchParams.get('state')

  // Only allow in development, or in production when a matching SPOTIFY_AUTH_SECRET is provided
  const authSecret = process.env.SPOTIFY_AUTH_SECRET
  const isDev = process.env.NODE_ENV === 'development'
  if (!isDev && (!authSecret || state !== authSecret)) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  }

  if (error) {
    return NextResponse.json({ error: `Spotify auth error: ${error}` }, { status: 400 })
  }

  if (!code) {
    return NextResponse.json({ error: 'No authorization code received' }, { status: 400 })
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET
  const redirectUri = `${request.nextUrl.origin}/api/auth/callback/spotify`

  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: 'Missing Spotify credentials' }, { status: 500 })
  }

  try {
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }),
      cache: 'no-store',
    })

    const data = await response.json()

    if (!response.ok || data.error) {
      return NextResponse.json({ error: data.error || 'Token exchange failed' }, { status: 400 })
    }

    // Store the refresh token in Redis and clear any stale access token
    let storedInRedis = false
    let redisError: string | undefined
    try {
      const { Redis } = await import('@upstash/redis')
      const redis = Redis.fromEnv()
      await redis.set('spotify_refresh_token', data.refresh_token)
      await redis.del('spotify_access_token')
      storedInRedis = true
    } catch (err) {
      redisError = err instanceof Error ? err.message : String(err)
      console.error('Could not store refresh token in Redis:', redisError)
    }

    return NextResponse.json({
      message: storedInRedis
        ? 'Success! Refresh token stored in Redis. Copy it to SPOTIFY_REFRESH_TOKEN as backup:'
        : 'Token received, but failed to store in Redis. Copy it to SPOTIFY_REFRESH_TOKEN manually:',
      storedInRedis,
      ...(redisError ? { redisError } : {}),
      refresh_token: data.refresh_token,
      expires_in: data.expires_in,
    })
  } catch {
    return NextResponse.json({ error: 'Failed to exchange code for token' }, { status: 500 })
  }
}