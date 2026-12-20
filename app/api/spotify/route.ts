import { NextResponse } from 'next/server'
import { Redis } from '@upstash/redis'

export const dynamic = 'force-dynamic'

const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token'
const SPOTIFY_NOW_PLAYING_URL = 'https://api.spotify.com/v1/me/player/currently-playing'
const TOKEN_CACHE_KEY = 'spotify_access_token'
const REFRESH_TOKEN_CACHE_KEY = 'spotify_refresh_token'

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=45',
}

interface TokenCache {
  access_token: string
  expires_at: number
}

// Initialize Redis
const redis = Redis.fromEnv()

// Fallback in-memory cache for local development
let localTokenCache: TokenCache | null = null
let localRefreshToken: string | null = null

async function getFromCache(): Promise<TokenCache | null> {
  try {
    const cached = await redis.get<TokenCache>(TOKEN_CACHE_KEY)
    if (cached) {
      return cached
    }
  } catch (error) {
    console.warn('Redis unavailable, using local cache:', error instanceof Error ? error.message : error)
    if (localTokenCache) {
      return localTokenCache
    }
  }
  return null
}

async function setToCache(tokenData: TokenCache): Promise<void> {
  try {
    await redis.set(TOKEN_CACHE_KEY, tokenData, { ex: 3600 })
  } catch (error) {
    console.warn('Redis unavailable, using local cache:', error instanceof Error ? error.message : error)
    localTokenCache = tokenData
  }
}

async function getRefreshToken(): Promise<{ token: string; source: 'redis' | 'local' | 'env' }> {
  try {
    const cached = await redis.get<string>(REFRESH_TOKEN_CACHE_KEY)
    if (cached) {
      return { token: cached, source: 'redis' }
    }
  } catch (error) {
    console.warn('Redis unavailable for refresh token:', error instanceof Error ? error.message : error)
    if (localRefreshToken) {
      return { token: localRefreshToken, source: 'local' }
    }
  }

  const envToken = process.env.SPOTIFY_REFRESH_TOKEN
  if (!envToken) {
    throw new Error('No refresh token available')
  }
  return { token: envToken, source: 'env' }
}

async function setRefreshToken(refreshToken: string): Promise<void> {
  try {
    await redis.set(REFRESH_TOKEN_CACHE_KEY, refreshToken)
  } catch (error) {
    console.warn('Redis unavailable, storing refresh token locally:', error instanceof Error ? error.message : error)
    localRefreshToken = refreshToken
  }
}

async function clearRefreshToken(): Promise<void> {
  try {
    await redis.del(REFRESH_TOKEN_CACHE_KEY)
  } catch {
    // Ignore Redis errors
  }
  localRefreshToken = null
}

async function clearCache(): Promise<void> {
  try {
    await redis.del(TOKEN_CACHE_KEY)
  } catch {
    // Ignore Redis errors
  }
  localTokenCache = null
}

async function requestRefreshedToken(clientId: string, clientSecret: string, refreshToken: string) {
  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
    cache: 'no-store',
  })

  const data = await response.json()
  return { ok: response.ok, data }
}

async function getAccessToken(): Promise<{ access_token: string }> {
  const clientId = process.env.SPOTIFY_CLIENT_ID
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    throw new Error('Missing Spotify environment variables')
  }

  // Check if we have a valid cached token (with 5 minute buffer)
  const cachedToken = await getFromCache()
  if (cachedToken?.access_token && Date.now() < cachedToken.expires_at - 300000) {
    return { access_token: cachedToken.access_token }
  }

  let { token: refreshToken, source } = await getRefreshToken()
  let result = await requestRefreshedToken(clientId, clientSecret, refreshToken)

  // If a cached refresh token is revoked/invalid, clear it and try the env var fallback once
  if (!result.ok && result.data?.error === 'invalid_grant' && source !== 'env') {
    await clearRefreshToken()
    const envToken = process.env.SPOTIFY_REFRESH_TOKEN
    if (envToken && envToken !== refreshToken) {
      refreshToken = envToken
      source = 'env'
      result = await requestRefreshedToken(clientId, clientSecret, refreshToken)
    }
  }

  if (!result.ok || !result.data?.access_token) {
    await clearCache()
    throw new Error(`Token refresh failed: ${JSON.stringify(result.data)}`)
  }

  const { data } = result

  // If Spotify returned a new refresh token, store it
  if (data.refresh_token && data.refresh_token !== refreshToken) {
    await setRefreshToken(data.refresh_token)
  }

  // Cache the new access token
  const tokenToCache: TokenCache = {
    access_token: data.access_token,
    expires_at: Date.now() + data.expires_in * 1000,
  }

  await setToCache(tokenToCache)

  return { access_token: data.access_token }
}

async function getNowPlaying() {
  const { access_token } = await getAccessToken()

  const response = await fetch(SPOTIFY_NOW_PLAYING_URL, {
    headers: {
      Authorization: `Bearer ${access_token}`,
    },
    cache: 'no-store',
  })

  if (response.status === 204) {
    return null
  }

  if (response.status === 401) {
    await clearCache()

    // Retry once with fresh token
    const newTokenData = await getAccessToken()
    const retryResponse = await fetch(SPOTIFY_NOW_PLAYING_URL, {
      headers: {
        Authorization: `Bearer ${newTokenData.access_token}`,
      },
      cache: 'no-store',
    })

    if (retryResponse.status === 204 || !retryResponse.ok) {
      return null
    }

    return await retryResponse.json()
  }

  if (!response.ok) {
    return null
  }

  return await response.json()
}

export async function GET() {
  try {
    const response = await getNowPlaying()

    if (!response || !response.item) {
      return NextResponse.json({ isPlaying: false }, { headers: CACHE_HEADERS })
    }

    // Handle both music tracks and podcast episodes safely
    const item = response.item
    const artist = Array.isArray(item.artists)
      ? item.artists.map((a: { name: string }) => a.name).join(', ')
      : item.show?.name ?? ''
    const album = item.album?.name ?? item.show?.name ?? ''
    const albumImageUrl = item.album?.images?.[0]?.url ?? item.images?.[0]?.url
    const songUrl = item.external_urls?.spotify

    const song = {
      isPlaying: Boolean(response.is_playing),
      title: item.name,
      artist,
      album,
      albumImageUrl,
      songUrl,
    }

    return NextResponse.json(song, { headers: CACHE_HEADERS })
  } catch (error) {
    console.error('Error fetching Spotify data:', error)
    return NextResponse.json({ isPlaying: false }, { status: 500 })
  }
}