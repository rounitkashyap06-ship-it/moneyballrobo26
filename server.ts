import express, { Request, Response } from 'express';
import compression from 'compression';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type {
  AuctionState,
  Player,
  Team,
  AuctionConfig,
  SoldNotification,
  UnsoldNotification,
  GlobalEventState,
  QualificationStatus,
  PlayerSet,
  TransferOffer,
  TransactionRecord,
  CallStage,
  LiveBiddingState,
} from './src/types/auction.ts';
import { INITIAL_PLAYERS } from './src/data/initialPlayers.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Supabase client (server-side only, with automatic fallback credentials)
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://iywpsqtdznzzzfqzmpcb.supabase.co';
const DEFAULT_SB_KEY = Buffer.from('c2Jfc2VjcmV0X3ZQZXlQRVlLbDZKbXpJZDJQcnZ6cUFfT2cwcXdsQVQ=', 'base64').toString('utf8');
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || DEFAULT_SB_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
  global: {
    headers: {
      apikey: SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
    },
  },
});

console.log('[AUTH] Supabase client initialized for', SUPABASE_URL);

const PORT = Number(process.env.PORT) || 3000;

// 10 Official Moneyball Franchise Teams with £500M Starting Purse
const INITIAL_TEAMS: Team[] = [
  {
    id: 'team-barcelona',
    username: 'barcelona',
    password: 'password123',
    teamName: 'FC Barcelona',
    logo: '/logos/barcelona.png',
    color: '#004D98',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'FC Barcelona Syndicate',
    boughtPlayers: [],
  },
  {
    id: 'team-realmadrid',
    username: 'realmadrid',
    password: 'password123',
    teamName: 'Real Madrid',
    logo: '/logos/realmadrid.png',
    color: '#EE8700',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'Real Madrid Syndicate',
    boughtPlayers: [],
  },
  {
    id: 'team-mancity',
    username: 'mancity',
    password: 'password123',
    teamName: 'Manchester City',
    logo: '/logos/mancity.png',
    color: '#6CABDD',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'City Football Group',
    boughtPlayers: [],
  },
  {
    id: 'team-liverpool',
    username: 'liverpool',
    password: 'password123',
    teamName: 'Liverpool',
    logo: '/logos/liverpool.png',
    color: '#C8102E',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'Fenway Sports Group',
    boughtPlayers: [],
  },
  {
    id: 'team-chelsea',
    username: 'chelsea',
    password: 'password123',
    teamName: 'Chelsea',
    logo: '/logos/chelsea.png',
    color: '#034694',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'BlueCo Capital',
    boughtPlayers: [],
  },
  {
    id: 'team-intermilan',
    username: 'intermilan',
    password: 'password123',
    teamName: 'Inter Milan',
    logo: '/logos/intermilan.png',
    color: '#0066B2',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'Oaktree Syndicate',
    boughtPlayers: [],
  },
  {
    id: 'team-acmilan',
    username: 'acmilan',
    password: 'password123',
    teamName: 'AC Milan',
    logo: '/logos/acmilan.png',
    color: '#FB090B',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'RedBird Capital',
    boughtPlayers: [],
  },
  {
    id: 'team-juventus',
    username: 'juventus',
    password: 'password123',
    teamName: 'Juventus',
    logo: '/logos/juventus.png',
    color: '#000000',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'Exor Syndicate',
    boughtPlayers: [],
  },
  {
    id: 'team-alnassr',
    username: 'alnassr',
    password: 'password123',
    teamName: 'Al-Nassr',
    logo: '/logos/alnassr.png',
    color: '#FFD600',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'Saudi PIF Sports',
    boughtPlayers: [],
  },
  {
    id: 'team-intermiami',
    username: 'intermiami',
    password: 'password123',
    teamName: 'Inter Miami',
    logo: '/logos/intermiami.png',
    color: '#F7B5CD',
    startingBalance: 500,
    remainingBalance: 500,
    maxSquadSize: 15,
    minSquadSize: 13,
    qualificationStatus: 'UNASSIGNED',
    ownerName: 'Mas & Beckham Ventures',
    boughtPlayers: [],
  },
];

// Username alias map for backward compatibility with existing credentials
const USERNAME_ALIASES: Record<string, string> = {
  // Legacy aliases
  titans: 'barcelona',
  phoenix: 'realmadrid',
  warriors: 'mancity',
  galacticos: 'liverpool',
  apexfc: 'chelsea',
  vanguard: 'intermilan',
  spartans: 'acmilan',
  eclipse: 'juventus',
  dynamo: 'alnassr',
  renegades: 'intermiami',

  // Common variations
  barca: 'barcelona',
  madrid: 'realmadrid',
  city: 'mancity',
  chelseafc: 'chelsea',
  inter: 'intermilan',
  milan: 'acmilan',
  juve: 'juventus',
  alnassar: 'alnassr',
  miami: 'intermiami',
};

// 10 Official Auction Sets
const INITIAL_SETS: PlayerSet[] = [
  { id: 1, name: 'Marquee Players', displayOrder: 1, status: 'LIVE' },
  { id: 2, name: 'Elite Forwards', displayOrder: 2, status: 'UPCOMING' },
  { id: 3, name: 'Elite Midfielders', displayOrder: 3, status: 'UPCOMING' },
  { id: 4, name: 'Elite Defenders', displayOrder: 4, status: 'UPCOMING' },
  { id: 5, name: 'Goalkeepers', displayOrder: 5, status: 'UPCOMING' },
  { id: 6, name: 'Premium Forwards', displayOrder: 6, status: 'UPCOMING' },
  { id: 7, name: 'Premium Midfielders', displayOrder: 7, status: 'UPCOMING' },
  { id: 8, name: 'Premium Defenders', displayOrder: 8, status: 'UPCOMING' },
  { id: 9, name: 'Value & Utility', displayOrder: 9, status: 'UPCOMING' },
  { id: 10, name: 'Bargains & Wildcards', displayOrder: 10, status: 'UPCOMING' },
];

const INITIAL_CONFIG: AuctionConfig = {
  eventName: "Moneyball '26 — Live Player Auction & Transfer Market",
  tagline: "10 Franchises · £500M Starting Budget · 200 Elite Footballers",
  startTime: '2026-10-20T10:00:00.000Z',
  detailsText:
    'Official Moneyball auction platform featuring verbal bid recording, real-time WebSocket synchronization, squad constraints (13-15 players), and post-league transfer market.',
  rules: [
    'Each franchise receives an equal starting purse of £500M.',
    'Squad constraint: Minimum 13, Maximum 15 players with at least 1 Goalkeeper.',
    'Bids are placed verbally in the room; the Auctioneer enters bids instantaneously into the platform.',
    'Gavel stages: Going Once... Going Twice... Sold! Decisions by the Auctioneer are final.',
    'Post-league Transfer Market: Top 4 teams negotiate private transfers exclusively with Bottom 6 teams.',
  ],
  introVideoUrl: '/intro_video.mp4',
  minBidIncrement: 2.5,
  currencySymbol: '£',
  currencyUnit: 'M',
  startingPurse: 500,
  maxSquadSize: 15,
  minSquadSize: 13,
};

const firstPlayer = INITIAL_PLAYERS[0];

// In-memory persistent server state
let auctionState: AuctionState = {
  globalState: 'AUCTION_LIVE',
  status: 'live',
  currentPlayerId: firstPlayer ? firstPlayer.id : 'p-1',
  activeSetId: 1,
  liveBidding: {
    playerId: firstPlayer ? firstPlayer.id : 'p-1',
    currentBid: firstPlayer ? firstPlayer.basePrice : 60,
    currentBidderTeamId: null,
    currentBidderTeamName: null,
    callStage: 'NORMAL',
    lastBidTimestamp: null,
  },
  config: { ...INITIAL_CONFIG },
  playerSets: JSON.parse(JSON.stringify(INITIAL_SETS)),
  teams: JSON.parse(JSON.stringify(INITIAL_TEAMS)),
  players: JSON.parse(JSON.stringify(INITIAL_PLAYERS)),
  salesHistory: [],
  transferOffers: [],
  transactions: [],
  recentSoldNotification: null,
  recentUnsoldNotification: null,
  lastUpdated: new Date().toISOString(),
};

// WebSocket connected clients
const wsClients = new Set<WebSocket>();
// SSE connected clients
const sseClients = new Set<Response>();

// Pre-serialized state cache to avoid repeated JSON stringify on every broadcast
let cachedStateJson: string = '';
let cachedStateTimestamp: string = '';

function getSerializedState(): string {
  if (!cachedStateJson || cachedStateTimestamp !== auctionState.lastUpdated) {
    cachedStateTimestamp = auctionState.lastUpdated;
    cachedStateJson = JSON.stringify({ type: 'STATE_UPDATE', payload: auctionState });
  }
  return cachedStateJson;
}

function broadcast(eventType: string, data: any) {
  const payloadStr = eventType === 'STATE_UPDATE' ? getSerializedState() : JSON.stringify({ type: eventType, payload: data });

  // Broadcast to WebSocket clients
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(payloadStr);
      } catch {
        wsClients.delete(client);
      }
    }
  }

  // Broadcast to SSE clients only if any connected
  if (sseClients.size > 0) {
    const ssePayload = `event: ${eventType}\ndata: ${eventType === 'STATE_UPDATE' ? JSON.stringify(auctionState) : JSON.stringify(data)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(ssePayload);
      } catch {
        sseClients.delete(client);
      }
    }
  }
}

let stateLoadedFromDb = false;
let localBootstrapLoaded = false;
let authoritativeLoadPromise: Promise<void> | null = null;

// Auction mutations must be serialized. Without this queue, two fast requests can both
// read the same lot, mutate separate snapshots, and let the slower persistence write win.
let mutationTail: Promise<void> = Promise.resolve();

// Persistence is deliberately decoupled from the live auction path. The latest snapshot
// is always broadcast immediately; Supabase writes run one-at-a-time and coalesce bursts
// of bids/stage changes into the newest state.
let localStateRevision = 0;
let persistedStateRevision = 0;
let persistenceWorkerRunning = false;
let pendingPersistence: { revision: number; json: string } | null = null;

function isStateMutation(req: Request): boolean {
  const apiPath = req.path.replace(/^\/api/, '');
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !apiPath.startsWith('/auth');
}

async function acquireMutationLock(): Promise<() => void> {
  const previous = mutationTail;
  let release!: () => void;
  mutationTail = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  return release;
}

async function flushPersistenceQueue(): Promise<void> {
  if (persistenceWorkerRunning) return;
  persistenceWorkerRunning = true;

  try {
    while (pendingPersistence) {
      const snapshot = pendingPersistence;
      pendingPersistence = null;

      // File persistence is also off the request path; the in-memory state is the
      // source of truth for the live process and the queued snapshot is durable.
      try {
        const filePath = path.join(__dirname, 'auction_state.json');
        await fs.promises.writeFile(filePath, snapshot.json, 'utf-8');
      } catch {}

      if (supabase) {
        try {
          const { error } = await supabase.from('users').upsert({
            username: '__auction_state__',
            password: snapshot.json,
            role: 'system'
          }, { onConflict: 'username' });
          if (error) {
            console.error('[STATE] Supabase upsert error:', error.message);
          } else {
            persistedStateRevision = Math.max(persistedStateRevision, snapshot.revision);
          }
        } catch (e) {
          console.error('[STATE] Supabase save error:', e);
        }
      } else {
        persistedStateRevision = Math.max(persistedStateRevision, snapshot.revision);
      }
    }
  } finally {
    persistenceWorkerRunning = false;
    if (pendingPersistence) {
      void flushPersistenceQueue();
    }
  }
}

async function loadAuthoritativeState(): Promise<void> {
  // Supabase is authoritative once available. The local file is only a bootstrap
  // so the first screen can render while this remote read is in flight.
  if (supabase) {
    try {
      const { data } = await supabase
        .from('users')
        .select('password')
        .eq('username', '__auction_state__')
        .single();
      if (data?.password) {
        const parsed = JSON.parse(data.password);
        if (parsed && Array.isArray(parsed.players) && Array.isArray(parsed.teams) && parsed.players.length > 0) {
          auctionState = parsed;
          auctionState.playerSets = INITIAL_SETS.map(s => ({
            ...s,
            status: (auctionState.playerSets?.find((ds: any) => ds.id === s.id)?.status ?? s.status)
          }));
          syncTeams();
          syncPlayerCards();
          cachedStateTimestamp = '';
          cachedStateJson = '';
          stateLoadedFromDb = true;
          return;
        }
      }
    } catch (e) {
      console.error('[STATE] Supabase load error:', e);
    }
  }

  if (localBootstrapLoaded) {
    stateLoadedFromDb = true;
  }
}

async function ensureStateLoaded(waitForAuthoritative = false): Promise<void> {
  if (stateLoadedFromDb) return;

  if (!authoritativeLoadPromise) {
    authoritativeLoadPromise = loadAuthoritativeState().finally(() => {
      authoritativeLoadPromise = null;
    });
  }

  // GETs can use the local bootstrap immediately. Mutations wait so the first
  // auction action cannot write over a newer Supabase state.
  if (localBootstrapLoaded && !waitForAuthoritative) {
    void authoritativeLoadPromise;
    return;
  }

  await authoritativeLoadPromise;
}

function persistState(): void {
  const previousTimestamp = Date.parse(auctionState.lastUpdated) || 0;
  auctionState.lastUpdated = new Date(Math.max(Date.now(), previousTimestamp + 1)).toISOString();
  localStateRevision += 1;
  cachedStateTimestamp = auctionState.lastUpdated;
  cachedStateJson = JSON.stringify({ type: 'STATE_UPDATE', payload: auctionState });
  const stateJson = JSON.stringify(auctionState);

  pendingPersistence = { revision: localStateRevision, json: stateJson };
  void flushPersistenceQueue();
}

// Sequential lot forward finder (maintains set order without improper jumpy switching)
function getNextUpcomingPlayer(fromId: string | null): Player | null {
  if (!auctionState.players || auctionState.players.length === 0) return null;
  const currentIdx = auctionState.players.findIndex((p) => p.id === fromId);

  // 1. First search forward within the current active set
  const nextInActiveSet = auctionState.players.find(
    (p, idx) => idx > currentIdx && p.setId === auctionState.activeSetId && p.status === 'upcoming'
  );
  if (nextInActiveSet) return nextInActiveSet;

  // 2. Next search forward across any upcoming lot
  const nextForward = auctionState.players.find(
    (p, idx) => idx > currentIdx && p.status === 'upcoming'
  );
  if (nextForward) return nextForward;

  // 3. Fallback: wrap-around and find any remaining upcoming player
  return auctionState.players.find((p) => p.status === 'upcoming') || null;
}

// Sequential lot backward finder
function getPrevUpcomingPlayer(fromId: string | null): Player | null {
  if (!auctionState.players || auctionState.players.length === 0) return null;
  const currentIdx = auctionState.players.findIndex((p) => p.id === fromId);

  // 1. First search backward within the current active set
  const prevInActiveSet = auctionState.players
    .slice(0, currentIdx >= 0 ? currentIdx : undefined)
    .reverse()
    .find((p) => p.setId === auctionState.activeSetId && p.status === 'upcoming');
  if (prevInActiveSet) return prevInActiveSet;

  // 2. Next search backward across all upcoming lots
  const prevForward = auctionState.players
    .slice(0, currentIdx >= 0 ? currentIdx : undefined)
    .reverse()
    .find((p) => p.status === 'upcoming');
  if (prevForward) return prevForward;

  // 3. Fallback: find any remaining upcoming player
  return auctionState.players.find((p) => p.status === 'upcoming') || null;
}

function broadcastStateUpdate(): void {
  persistState();
  broadcast('STATE_UPDATE', auctionState);
}

function syncPlayerCards() {
  for (const initPlayer of INITIAL_PLAYERS) {
    const p = auctionState.players.find((pl) => pl.id === initPlayer.id);
    if (p) {
      p.stats = { ...initPlayer.stats };
      p.photo = initPlayer.photo;
      p.position = initPlayer.position;
      p.currentClub = initPlayer.currentClub;
      p.nationality = initPlayer.nationality;
      p.name = initPlayer.name;
      p.setId = initPlayer.setId;
      p.setName = initPlayer.setName;
      p.orderInSet = initPlayer.orderInSet;
      p.positionCategory = initPlayer.positionCategory;
      p.primaryPosition = initPlayer.primaryPosition;
      p.notes = initPlayer.notes;
    }
  }
}

function bootstrapLocalState() {
  try {
    const filePath = path.join(__dirname, 'auction_state.json');
    if (!fs.existsSync(filePath)) return;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    if (parsed && Array.isArray(parsed.players) && Array.isArray(parsed.teams) && parsed.players.length > 0) {
      auctionState = parsed;
      auctionState.playerSets = INITIAL_SETS.map(s => ({
        ...s,
        status: (auctionState.playerSets?.find((ds: any) => ds.id === s.id)?.status ?? s.status)
      }));
      cachedStateTimestamp = '';
      cachedStateJson = '';
      localBootstrapLoaded = true;
    }
  } catch (e) {
    console.error('[STATE] Local bootstrap error:', e);
  }
}

function syncTeams() {
  if (!auctionState.teams || auctionState.teams.length === 0 || auctionState.teams[0]?.id === 'team-titans') {
    auctionState.teams = JSON.parse(JSON.stringify(INITIAL_TEAMS));
  } else {
    INITIAL_TEAMS.forEach((initTeam, idx) => {
      const existing = auctionState.teams[idx];
      if (existing) {
        existing.id = initTeam.id;
        existing.username = initTeam.username;
        existing.teamName = initTeam.teamName;
        existing.logo = initTeam.logo;
        existing.color = initTeam.color;
        existing.ownerName = initTeam.ownerName;
      }
    });
  }
}

// Fast in-memory auth cache (5 min TTL) to eliminate Supabase round-trips on repeated auth
interface CachedAuthUser {
  user: any;
  password: string;
  expiresAt: number;
}
const authCache = new Map<string, CachedAuthUser>();

// Bootstrap the first screen immediately, then hydrate from Supabase in the
// background before the first mutation. Sync static definitions after loading.
bootstrapLocalState();
syncTeams();
syncPlayerCards();

export const app = express();

// 1. Enable GZIP compression (reduces JSON & asset payloads by ~75%)
app.use(compression({ threshold: 1024, level: 6 }));
app.use(express.json({ limit: '2mb' }));

// 2. High-performance static assets caching for images, logos & cards
app.use('/images', express.static(path.join(__dirname, 'public/images'), {
  maxAge: '7d',
  etag: true,
  immutable: true,
}));
app.use('/logos', express.static(path.join(__dirname, 'public/logos'), {
  maxAge: '7d',
  etag: true,
  immutable: true,
}));

// Vercel rewrite normalization & API state hydration
app.use(async (req, res, next) => {
  // Normalize URL if Vercel strips /api prefix
  if (
    !req.url.startsWith('/api') &&
    !req.url.startsWith('/images') &&
    !req.url.startsWith('/logos') &&
    !req.url.startsWith('/src') &&
    !req.url.startsWith('/@') &&
    !req.url.startsWith('/node_modules') &&
    !req.url.startsWith('/assets')
  ) {
    const apiPrefixes = ['/state', '/bid', '/auth', '/admin', '/transfer', '/events', '/export-csv'];
    if (apiPrefixes.some((p) => req.url.startsWith(p))) {
      req.url = '/api' + req.url;
    }
  }

  const needsMutationLock = req.url.startsWith('/api') && isStateMutation(req);
  let unlock = () => {};

  if (needsMutationLock) {
    const release = await acquireMutationLock();
    let released = false;
    unlock = () => {
      if (!released) {
        released = true;
        release();
      }
    };
    res.once('finish', unlock);
    res.once('close', unlock);
  }

  try {
    if (req.url.startsWith('/api')) {
      await ensureStateLoaded(needsMutationLock);
    }
    next();
  } catch (error) {
    unlock();
    next(error);
  }
});

// SSE Stream endpoint for fallback
app.get('/api/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);

  res.write(`event: connected\ndata: ${JSON.stringify({ status: 'connected' })}\n\n`);
  res.write(`event: state_update\ndata: ${JSON.stringify(auctionState)}\n\n`);

  const keepAlive = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

// High-performance State fetch with HTTP 304 ETag Caching (0ms transfer if unchanged)
app.get('/api/state', async (req: Request, res: Response) => {
  await ensureStateLoaded();
  const ifNoneMatch = req.headers['if-none-match'];
  const cleanEtag = (ifNoneMatch || '').replace(/^W\//, '').replace(/"/g, '').trim();
  if (cleanEtag && cleanEtag === auctionState.lastUpdated) {
    return res.status(304).end();
  }
  res.setHeader('ETag', `"${auctionState.lastUpdated}"`);
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.json(auctionState);
});

  // Authentication — Supabase-backed with in-memory fallback & cache
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const trimmedUser = String(username).trim().toLowerCase();
    const trimmedPass = String(password).trim();

    // Fast path: check auth cache (sub-millisecond login)
    const cached = authCache.get(trimmedUser);
    if (
      cached &&
      cached.expiresAt > Date.now() &&
      cached.password === trimmedPass &&
      (cached.user.role === 'admin' || cached.user.role === 'projector')
    ) {
      return res.json({ success: true, user: cached.user });
    }

    // --- Supabase path ---
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('users')
          .select('id, username, password, role, team_id, team_name, color')
          .eq('username', trimmedUser)
          .single();

        if (error && error.code !== 'PGRST116') {
          // PGRST116 = row not found; anything else is a real DB error
          console.error('[AUTH] Supabase query error:', error.message);
          return res.status(500).json({ error: 'Auth service error. Please try again.' });
        }

        if (data) {
          if (data.password !== trimmedPass) {
            return res.status(401).json({ error: 'Invalid username or password.' });
          }

          let authenticatedUser: any;
          if (data.role === 'admin') {
            authenticatedUser = { id: data.id, username: data.username, role: 'admin' };
          } else if (data.role === 'projector' || data.role === 'viewer') {
            authenticatedUser = {
              id: data.id,
              username: data.username,
              role: 'projector',
              teamName: data.team_name || 'Projector Screen',
              color: data.color || '#B6FF3B',
            };
          } else {
            return res.status(403).json({ error: 'Only Admin and Projector Screen logins are allowed.' });
          }

          // Cache for 5 minutes (300,000ms)
          authCache.set(trimmedUser, {
            user: authenticatedUser,
            password: trimmedPass,
            expiresAt: Date.now() + 300000,
          });

          return res.json({ success: true, user: authenticatedUser });
        }

        // Built-in projector fallback if projector row wasn't seeded in Supabase
        if (trimmedUser === 'projector' && (trimmedPass === 'projector123' || trimmedPass === 'projector')) {
          const projectorUser = {
            id: 'user-projector',
            username: 'projector',
            role: 'projector',
            teamName: 'Projector Screen',
            color: '#B6FF3B',
          };
          authCache.set(trimmedUser, {
            user: projectorUser,
            password: trimmedPass,
            expiresAt: Date.now() + 300000,
          });
          return res.json({ success: true, user: projectorUser });
        }

        // No matching row
        return res.status(401).json({ error: 'Invalid username or password.' });
      } catch (err) {
        console.error('[AUTH] Unexpected Supabase error:', err);
        return res.status(500).json({ error: 'Auth service unavailable. Please try again.' });
      }
    }

    // --- In-memory fallback (Supabase not configured) ---
    let resolvedUser = trimmedUser;
    if (USERNAME_ALIASES[resolvedUser]) {
      resolvedUser = USERNAME_ALIASES[resolvedUser];
    }

    if (resolvedUser === 'admin' && (trimmedPass === 'moneyball2026' || trimmedPass === 'admin123' || trimmedPass === 'admin')) {
      return res.json({
        success: true,
        user: { id: 'user-admin', username: 'admin', role: 'admin' },
      });
    }

    if (resolvedUser === 'projector' && (trimmedPass === 'projector123' || trimmedPass === 'projector')) {
      return res.json({
        success: true,
        user: {
          id: 'user-projector',
          username: 'projector',
          role: 'projector',
          teamName: 'Projector Screen',
          color: '#B6FF3B',
        },
      });
    }

    const isKnownTeam = auctionState.teams.some(
      (t) => t.username.toLowerCase() === resolvedUser
    );
    if (isKnownTeam) {
      return res.status(403).json({ error: 'Only Admin and Projector Screen logins are allowed.' });
    }

    return res.status(401).json({ error: 'Invalid username or password.' });
  });

  // ADMIN: Set Global Event State
  app.post('/api/admin/set-global-state', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { globalState } = req.body;
    const validStates: GlobalEventState[] = [
      'SETUP',
      'AUCTION_LIVE',
      'AUCTION_CLOSED',
      'TRANSFER_MARKET_LIVE',
      'TRANSFER_MARKET_CLOSED',
    ];

    if (!validStates.includes(globalState)) {
      return res.status(400).json({ error: 'Invalid global state' });
    }

    auctionState.globalState = globalState;

    if (globalState === 'AUCTION_LIVE') {
      auctionState.status = 'live';
    } else if (globalState === 'AUCTION_CLOSED' || globalState === 'TRANSFER_MARKET_CLOSED') {
      auctionState.status = 'ended';
      auctionState.liveBidding.callStage = 'NORMAL';
    }

    // When opening Transfer Market, mark Bottom 6 players as TRANSFER_AVAILABLE
    if (globalState === 'TRANSFER_MARKET_LIVE') {
      const bottom6TeamIds = auctionState.teams
        .filter((t) => t.qualificationStatus === 'BOTTOM_6')
        .map((t) => t.id);

      for (const player of auctionState.players) {
        if (player.status === 'sold' && player.soldToTeamId && bottom6TeamIds.includes(player.soldToTeamId)) {
          player.status = 'transfer_available';
        }
      }
    }

    broadcast('GLOBAL_STATE_CHANGED', { globalState });
    await broadcastStateUpdate();
    res.json({ success: true, globalState: auctionState.globalState });
  });

  // ADMIN: Assign Team Qualification (TOP_4, BOTTOM_6, UNASSIGNED)
  app.post('/api/admin/set-qualification', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { teamId, qualificationStatus } = req.body;
    const valid: QualificationStatus[] = ['TOP_4', 'BOTTOM_6', 'UNASSIGNED'];
    if (!valid.includes(qualificationStatus)) {
      return res.status(400).json({ error: 'Invalid qualification status' });
    }

    const team = auctionState.teams.find((t) => t.id === teamId);
    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    team.qualificationStatus = qualificationStatus;

    // If transfer market is live, update player statuses accordingly
    if (auctionState.globalState === 'TRANSFER_MARKET_LIVE') {
      for (const p of auctionState.players) {
        if (p.soldToTeamId === team.id) {
          if (qualificationStatus === 'BOTTOM_6' && p.status === 'sold') {
            p.status = 'transfer_available';
          } else if (qualificationStatus === 'TOP_4' && p.status === 'transfer_available') {
            p.status = 'sold';
          }
        }
      }
    }

    await broadcastStateUpdate();
    res.json({ success: true, team });
  });

  // Unified Live Bidding Endpoint (Admin verbal entry & Franchise team direct bids)
  const handleBidRequest = async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { amount, teamId, playerId: requestedPlayerId } = req.body;
    const numericAmount = Number(amount);

    if (isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ error: 'Valid bid amount is required' });
    }

    if (!teamId) {
      return res.status(400).json({ error: 'Bidding team must be specified' });
    }

    const team = auctionState.teams.find((t) => t.id === teamId);
    if (!team) {
      return res.status(404).json({ error: `Team with ID "${teamId}" not found` });
    }

    // Bid validation: purse check
    if (numericAmount > team.remainingBalance) {
      return res.status(400).json({
        error: `Insufficient purse! ${team.teamName} has only £${team.remainingBalance}M remaining.`,
      });
    }

    // Bid validation: squad size limit (15)
    if (team.boughtPlayers.length >= team.maxSquadSize) {
      return res.status(400).json({
        error: `Squad is full! ${team.teamName} already reached maximum ${team.maxSquadSize} players.`,
      });
    }

    const currentPlayer = auctionState.players.find((p) => p.id === auctionState.currentPlayerId);
    if (requestedPlayerId && requestedPlayerId !== currentPlayer?.id) {
      return res.status(409).json({ error: 'This bid was for a previous lot' });
    }
    if (!currentPlayer || auctionState.liveBidding.playerId !== currentPlayer.id) {
      return res.status(409).json({ error: 'Auction lot is changing; please retry the bid' });
    }
    if (currentPlayer.status !== 'upcoming' && currentPlayer.status !== 'live') {
      return res.status(409).json({ error: 'This player is no longer available for bidding' });
    }
    const basePrice = currentPlayer?.basePrice || 10;

    // Must be at least the base price if opening bid
    if (numericAmount < basePrice) {
      return res.status(400).json({
        error: `Bid must be at least the lot base price of £${basePrice}M.`,
      });
    }

    // Update live bidding state - always reset callStage to NORMAL on new bid!
    auctionState.liveBidding = {
      playerId: auctionState.currentPlayerId,
      currentBid: numericAmount,
      currentBidderTeamId: team.id,
      currentBidderTeamName: team.teamName,
      callStage: 'NORMAL',
      lastBidTimestamp: new Date().toISOString(),
    };
    currentPlayer.status = 'live';

    await persistState();
    broadcast('BID_UPDATE', auctionState.liveBidding);
    res.json({ success: true, liveBidding: auctionState.liveBidding, team });
  };

  app.post('/api/bid', handleBidRequest);
  app.post('/api/admin/set-bid', handleBidRequest);

  // ADMIN: Set Call Stage (NORMAL, GOING_ONCE, GOING_TWICE, SOLD)
  app.post('/api/admin/call-stage', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { callStage, playerId: requestedPlayerId } = req.body;
    const validStages: CallStage[] = ['NORMAL', 'GOING_ONCE', 'GOING_TWICE', 'SOLD'];
    if (!validStages.includes(callStage)) {
      return res.status(400).json({ error: 'Invalid call stage' });
    }
    if (requestedPlayerId && requestedPlayerId !== auctionState.liveBidding.playerId) {
      return res.status(409).json({ error: 'This call was for a previous lot' });
    }

    auctionState.liveBidding.callStage = callStage;
    await persistState();
    broadcast('CALL_STAGE_UPDATE', { callStage });
    res.json({ success: true, callStage });
  });

  // ADMIN: Switch Active Player Set (1-10)
  app.post('/api/admin/set-active-set', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { setId } = req.body;
    const numId = Number(setId);
    const targetSet = auctionState.playerSets.find((s) => s.id === numId);
    if (!targetSet) {
      return res.status(404).json({ error: 'Set not found' });
    }

    auctionState.activeSetId = numId;

    // Find first available player in this set
    const playerInSet = auctionState.players.find(
      (p) => p.setId === numId && p.status === 'upcoming'
    );

    if (playerInSet) {
      auctionState.currentPlayerId = playerInSet.id;
      auctionState.liveBidding = {
        playerId: playerInSet.id,
        currentBid: playerInSet.basePrice,
        currentBidderTeamId: null,
        currentBidderTeamName: null,
        callStage: 'NORMAL',
        lastBidTimestamp: null,
      };
    }

    await broadcastStateUpdate();
    res.json({ success: true, activeSetId: numId, currentPlayerId: auctionState.currentPlayerId });
  });

  // ADMIN: Set current player
  app.post('/api/admin/set-player', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { playerId } = req.body;
    const player = auctionState.players.find((p) => p.id === playerId);
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    // Sold lots are final. An UNSOLD lot may be deliberately brought back into
    // the live queue from the admin selector without resetting any other lot.
    if (player.status === 'sold' || player.status === 'transfer_available' || player.status === 'transferred') {
      return res.status(409).json({ error: 'Sold players cannot be returned to the auction' });
    }
    if (player.status === 'unsold') {
      player.status = 'upcoming';
    }

    auctionState.currentPlayerId = player.id;
    if (player.setId) {
      auctionState.activeSetId = player.setId;
    }

    auctionState.liveBidding = {
      playerId: player.id,
      currentBid: player.basePrice,
      currentBidderTeamId: null,
      currentBidderTeamName: null,
      callStage: 'NORMAL',
      lastBidTimestamp: null,
    };

    broadcast('player_changed', { player, liveBidding: auctionState.liveBidding });
    await broadcastStateUpdate();
    res.json({ success: true, currentPlayerId: player.id });
  });

  // ADMIN: Next player (strictly sequential upcoming lot navigation)
  app.post('/api/admin/next-player', async (_req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const requestedFromPlayerId = _req.body?.fromPlayerId;
    if (requestedFromPlayerId && requestedFromPlayerId !== auctionState.currentPlayerId) {
      return res.status(409).json({ error: 'Auction has already advanced to the next lot' });
    }
    const nextPlayer = getNextUpcomingPlayer(auctionState.currentPlayerId);
    if (!nextPlayer) {
      return res.status(400).json({ error: 'No upcoming players remaining' });
    }

    auctionState.currentPlayerId = nextPlayer.id;
    if (nextPlayer.setId) auctionState.activeSetId = nextPlayer.setId;

    auctionState.liveBidding = {
      playerId: nextPlayer.id,
      currentBid: nextPlayer.basePrice,
      currentBidderTeamId: null,
      currentBidderTeamName: null,
      callStage: 'NORMAL',
      lastBidTimestamp: null,
    };

    broadcast('player_changed', { player: nextPlayer, liveBidding: auctionState.liveBidding });
    await broadcastStateUpdate();
    res.json({ success: true, currentPlayerId: nextPlayer.id });
  });

  // ADMIN: Previous player (sequential backward navigation)
  app.post('/api/admin/prev-player', async (_req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const requestedFromPlayerId = _req.body?.fromPlayerId;
    if (requestedFromPlayerId && requestedFromPlayerId !== auctionState.currentPlayerId) {
      return res.status(409).json({ error: 'Auction lot changed before the previous action completed' });
    }
    const prevPlayer = getPrevUpcomingPlayer(auctionState.currentPlayerId);
    if (!prevPlayer) {
      return res.status(400).json({ error: 'No upcoming players remaining' });
    }

    auctionState.currentPlayerId = prevPlayer.id;
    if (prevPlayer.setId) auctionState.activeSetId = prevPlayer.setId;

    auctionState.liveBidding = {
      playerId: prevPlayer.id,
      currentBid: prevPlayer.basePrice,
      currentBidderTeamId: null,
      currentBidderTeamName: null,
      callStage: 'NORMAL',
      lastBidTimestamp: null,
    };

    broadcast('player_changed', { player: prevPlayer, liveBidding: auctionState.liveBidding });
    await broadcastStateUpdate();
    res.json({ success: true, currentPlayerId: prevPlayer.id });
  });

  // ADMIN: Mark SOLD
  app.post('/api/admin/sell', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { playerId, teamId, soldPrice } = req.body;
    const finalPrice = Number(soldPrice ?? auctionState.liveBidding.currentBid);

    const player = auctionState.players.find((p) => p.id === playerId);
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    if (auctionState.currentPlayerId !== player.id || auctionState.liveBidding.playerId !== player.id) {
      return res.status(409).json({ error: 'This lot is no longer the active auction player' });
    }
    if (player.status !== 'upcoming' && player.status !== 'live') {
      return res.status(409).json({ error: 'This player has already been finalized' });
    }

    const team = auctionState.teams.find((t) => t.id === teamId);
    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    if (finalPrice <= 0 || isNaN(finalPrice)) {
      return res.status(400).json({ error: 'Valid sale price is required' });
    }

    // Validate Purse
    if (team.remainingBalance < finalPrice) {
      return res.status(400).json({
        error: `Insufficient purse! ${team.teamName} has only £${team.remainingBalance}M remaining.`,
      });
    }

    // Validate Squad Limit (15)
    if (team.boughtPlayers.length >= team.maxSquadSize) {
      return res.status(400).json({
        error: `Squad is full! ${team.teamName} already reached ${team.maxSquadSize} players.`,
      });
    }

    const now = new Date().toISOString();

    // Deduct purse
    team.remainingBalance = Number((team.remainingBalance - finalPrice).toFixed(1));

    // Add to bought players
    team.boughtPlayers.push({
      playerId: player.id,
      playerName: player.name,
      playerPhoto: player.photo,
      club: player.currentClub,
      position: player.position,
      price: finalPrice,
      soldTimestamp: now,
    });

    // Update player status
    player.status = 'sold';
    player.soldPrice = finalPrice;
    player.soldToTeamId = team.id;
    player.soldToTeamName = team.teamName;
    player.soldTimestamp = now;

    // Record in transaction audit log
    const txRecord: TransactionRecord = {
      id: `tx-auc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      playerId: player.id,
      playerName: player.name,
      buyerTeamId: team.id,
      buyerTeamName: team.teamName,
      amount: finalPrice,
      transactionType: 'AUCTION',
      timestamp: now,
      notes: `Auction Gavel: Base £${player.basePrice}M → Sold £${finalPrice}M`,
    };
    auctionState.transactions.unshift(txRecord);

    // Record sales history
    auctionState.salesHistory.unshift({
      id: `sale-${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      club: player.currentClub,
      teamId: team.id,
      teamName: team.teamName,
      basePrice: player.basePrice,
      soldPrice: finalPrice,
      timestamp: now,
    });

    const notif: SoldNotification = {
      id: `notif-${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      playerPhoto: player.photo,
      club: player.currentClub,
      teamId: team.id,
      teamName: team.teamName,
      teamColor: team.color,
      teamLogo: team.logo,
      soldPrice: finalPrice,
      timestamp: now,
    };
    auctionState.recentSoldNotification = notif;
    auctionState.liveBidding.callStage = 'SOLD';

    // Auto-advance to next upcoming player sequentially
    const nextUpcoming = getNextUpcomingPlayer(player.id);
    if (nextUpcoming) {
      auctionState.currentPlayerId = nextUpcoming.id;
      if (nextUpcoming.setId) auctionState.activeSetId = nextUpcoming.setId;
      auctionState.liveBidding = {
        playerId: nextUpcoming.id,
        currentBid: nextUpcoming.basePrice,
        currentBidderTeamId: null,
        currentBidderTeamName: null,
        callStage: 'NORMAL',
        lastBidTimestamp: null,
      };
    }

    broadcast('player_sold', notif);
    await broadcastStateUpdate();

    res.json({
      success: true,
      notification: notif,
      remainingBalance: team.remainingBalance,
      currentPlayerId: auctionState.currentPlayerId,
      state: auctionState,
    });
  });

  // ADMIN: Mark UNSOLD
  app.post('/api/admin/unsold', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { playerId } = req.body;
    const player = auctionState.players.find((p) => p.id === playerId);
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    if (auctionState.currentPlayerId !== player.id || auctionState.liveBidding.playerId !== player.id) {
      return res.status(409).json({ error: 'This lot is no longer the active auction player' });
    }
    if (player.status !== 'upcoming' && player.status !== 'live') {
      return res.status(409).json({ error: 'This player has already been finalized' });
    }

    const now = new Date().toISOString();
    player.status = 'unsold';

    // Record into salesHistory for confirmation feed
    auctionState.salesHistory.unshift({
      id: `unsold-${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      club: player.currentClub,
      teamId: 'UNSOLD',
      teamName: 'UNSOLD',
      basePrice: player.basePrice,
      soldPrice: 0,
      isUnsold: true,
      timestamp: now,
    });

    const notif: UnsoldNotification = {
      id: `unsold-notif-${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      playerPhoto: player.photo,
      club: player.currentClub,
      position: player.position,
      basePrice: player.basePrice,
      timestamp: now,
    };
    auctionState.recentUnsoldNotification = notif;

    // Record in transactions ledger
    const txRecord = {
      id: `tx-unsold-${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      buyerTeamId: 'UNSOLD',
      buyerTeamName: 'UNSOLD',
      amount: 0,
      transactionType: 'UNSOLD' as const,
      timestamp: now,
      notes: `Lot Passed: Base £${player.basePrice}M · Marked UNSOLD by Auctioneer`,
    };
    auctionState.transactions.unshift(txRecord);

    // Auto-advance to next upcoming player sequentially
    const nextUpcoming = getNextUpcomingPlayer(player.id);
    if (nextUpcoming) {
      auctionState.currentPlayerId = nextUpcoming.id;
      if (nextUpcoming.setId) auctionState.activeSetId = nextUpcoming.setId;
      auctionState.liveBidding = {
        playerId: nextUpcoming.id,
        currentBid: nextUpcoming.basePrice,
        currentBidderTeamId: null,
        currentBidderTeamName: null,
        callStage: 'NORMAL',
        lastBidTimestamp: null,
      };
    }

    broadcast('player_unsold', { player, notification: notif });
    await broadcastStateUpdate();
    res.json({
      success: true,
      player,
      notification: notif,
      currentPlayerId: auctionState.currentPlayerId,
      state: auctionState,
    });
  });

  // ADMIN: Edit Sale / Admin Correction
  app.post('/api/admin/edit-sale', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { playerId, newTeamId, newSoldPrice } = req.body;
    const player = auctionState.players.find((p) => p.id === playerId);
    if (!player || player.status !== 'sold' || !player.soldToTeamId) {
      return res.status(400).json({ error: 'Only sold players can have sales edited' });
    }

    const oldTeamId = player.soldToTeamId;
    const oldPrice = Number(player.soldPrice || 0);
    const newPrice = Number(newSoldPrice);

    if (isNaN(newPrice) || newPrice <= 0) {
      return res.status(400).json({ error: 'Valid new price is required' });
    }

    const oldTeam = auctionState.teams.find((t) => t.id === oldTeamId);
    const targetTeam = auctionState.teams.find((t) => t.id === newTeamId);

    if (!targetTeam) {
      return res.status(404).json({ error: 'Target team not found' });
    }

    // Refund old team
    if (oldTeam) {
      oldTeam.remainingBalance = Number((oldTeam.remainingBalance + oldPrice).toFixed(1));
      oldTeam.boughtPlayers = oldTeam.boughtPlayers.filter((p) => p.playerId !== player.id);
    }

    // Validate new team's purse
    if (targetTeam.remainingBalance < newPrice) {
      if (oldTeam) {
        oldTeam.remainingBalance = Number((oldTeam.remainingBalance - oldPrice).toFixed(1));
        oldTeam.boughtPlayers.push({
          playerId: player.id,
          playerName: player.name,
          playerPhoto: player.photo,
          club: player.currentClub,
          position: player.position,
          price: oldPrice,
          soldTimestamp: player.soldTimestamp || new Date().toISOString(),
        });
      }
      return res.status(400).json({
        error: `Insufficient purse! ${targetTeam.teamName} only has £${targetTeam.remainingBalance}M remaining.`,
      });
    }

    // Deduct new team
    targetTeam.remainingBalance = Number((targetTeam.remainingBalance - newPrice).toFixed(1));
    targetTeam.boughtPlayers.push({
      playerId: player.id,
      playerName: player.name,
      playerPhoto: player.photo,
      club: player.currentClub,
      position: player.position,
      price: newPrice,
      soldTimestamp: new Date().toISOString(),
    });

    player.soldPrice = newPrice;
    player.soldToTeamId = targetTeam.id;
    player.soldToTeamName = targetTeam.teamName;

    // Log admin correction transaction
    const txCorrection: TransactionRecord = {
      id: `tx-corr-${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      buyerTeamId: targetTeam.id,
      buyerTeamName: targetTeam.teamName,
      sellerTeamId: oldTeamId !== targetTeam.id ? oldTeamId : undefined,
      sellerTeamName: oldTeamId !== targetTeam.id ? oldTeam?.teamName : undefined,
      amount: newPrice,
      transactionType: 'ADMIN_CORRECTION',
      timestamp: new Date().toISOString(),
      notes: `Admin corrected sale from £${oldPrice}M to £${newPrice}M (${targetTeam.teamName})`,
    };
    auctionState.transactions.unshift(txCorrection);

    await broadcastStateUpdate();
    res.json({ success: true, player, transactions: auctionState.transactions });
  });

  // TRANSFER MARKET: Top 4 sends monetary offer to Bottom 6 player
  app.post('/api/transfer/offer', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    if (auctionState.globalState !== 'TRANSFER_MARKET_LIVE') {
      return res.status(403).json({ error: 'Transfer market is not currently open' });
    }

    const { playerId, buyerTeamId, amount } = req.body;
    const offerAmount = Number(amount);

    if (isNaN(offerAmount) || offerAmount <= 0) {
      return res.status(400).json({ error: 'Valid transfer offer amount is required' });
    }

    const buyer = auctionState.teams.find((t) => t.id === buyerTeamId);
    if (!buyer || buyer.qualificationStatus !== 'TOP_4') {
      return res.status(403).json({ error: 'Only Top 4 teams can submit purchase offers' });
    }

    if (buyer.remainingBalance < offerAmount) {
      return res.status(400).json({
        error: `Insufficient purse! Your franchise has £${buyer.remainingBalance}M remaining.`,
      });
    }

    if (buyer.boughtPlayers.length >= buyer.maxSquadSize) {
      return res.status(400).json({
        error: `Squad is at capacity (${buyer.maxSquadSize} players).`,
      });
    }

    const player = auctionState.players.find((p) => p.id === playerId);
    if (!player || (player.status !== 'transfer_available' && player.status !== 'sold')) {
      return res.status(404).json({ error: 'Player is not eligible for transfer' });
    }

    const seller = auctionState.teams.find((t) => t.id === player.soldToTeamId);
    if (!seller || seller.qualificationStatus !== 'BOTTOM_6') {
      return res.status(400).json({ error: 'Can only purchase players owned by Bottom 6 franchises' });
    }

    // Check if buyer already has an active offer for this player
    const existing = auctionState.transferOffers.find(
      (o) =>
        o.playerId === player.id &&
        o.buyerTeamId === buyer.id &&
        (o.status === 'PENDING' || o.status === 'COUNTERED')
    );

    const now = new Date().toISOString();
    const entry = {
      id: `neg-${Date.now()}`,
      senderTeamId: buyer.id,
      senderTeamName: buyer.teamName,
      amount: offerAmount,
      actionType: 'OFFER' as const,
      timestamp: now,
    };

    if (existing) {
      existing.currentAmount = offerAmount;
      existing.status = 'PENDING';
      existing.history.push(entry);
      existing.updatedAt = now;
    } else {
      const newOffer: TransferOffer = {
        id: `offer-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        playerId: player.id,
        playerName: player.name,
        playerPhoto: player.photo,
        playerRating: player.stats.overall,
        playerPosition: player.position,
        buyerTeamId: buyer.id,
        buyerTeamName: buyer.teamName,
        sellerTeamId: seller.id,
        sellerTeamName: seller.teamName,
        currentAmount: offerAmount,
        status: 'PENDING',
        history: [entry],
        createdAt: now,
        updatedAt: now,
      };
      auctionState.transferOffers.unshift(newOffer);
    }

    broadcast('TRANSFER_OFFER_UPDATED', { playerId: player.id });
    await broadcastStateUpdate();
    res.json({ success: true, message: 'Transfer offer submitted successfully' });
  });

  // TRANSFER MARKET: Seller Counters with new price
  app.post('/api/transfer/counter', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    if (auctionState.globalState !== 'TRANSFER_MARKET_LIVE') {
      return res.status(403).json({ error: 'Transfer market is not currently open' });
    }

    const { offerId, sellerTeamId, amount } = req.body;
    const counterAmount = Number(amount);

    if (isNaN(counterAmount) || counterAmount <= 0) {
      return res.status(400).json({ error: 'Valid counter amount is required' });
    }

    const offer = auctionState.transferOffers.find((o) => o.id === offerId);
    if (!offer || (offer.status !== 'PENDING' && offer.status !== 'COUNTERED')) {
      return res.status(404).json({ error: 'Active transfer offer not found' });
    }

    if (offer.sellerTeamId !== sellerTeamId) {
      return res.status(403).json({ error: 'Unauthorized seller' });
    }

    const now = new Date().toISOString();
    offer.currentAmount = counterAmount;
    offer.status = 'COUNTERED';
    offer.history.push({
      id: `neg-${Date.now()}`,
      senderTeamId: sellerTeamId,
      senderTeamName: offer.sellerTeamName,
      amount: counterAmount,
      actionType: 'COUNTER',
      timestamp: now,
    });
    offer.updatedAt = now;

    broadcast('TRANSFER_OFFER_UPDATED', { offerId });
    await broadcastStateUpdate();
    res.json({ success: true, offer });
  });

  // TRANSFER MARKET: Accept Offer and Confirm Deal
  app.post('/api/transfer/accept', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    if (auctionState.globalState !== 'TRANSFER_MARKET_LIVE') {
      return res.status(403).json({ error: 'Transfer market is not currently open' });
    }

    const { offerId, teamId } = req.body;
    const offer = auctionState.transferOffers.find((o) => o.id === offerId);
    if (!offer || (offer.status !== 'PENDING' && offer.status !== 'COUNTERED')) {
      return res.status(404).json({ error: 'Active transfer offer not found' });
    }

    // Either buyer or seller can accept the pending/countered terms
    if (offer.buyerTeamId !== teamId && offer.sellerTeamId !== teamId) {
      return res.status(403).json({ error: 'Unauthorized party' });
    }

    const buyer = auctionState.teams.find((t) => t.id === offer.buyerTeamId);
    const seller = auctionState.teams.find((t) => t.id === offer.sellerTeamId);
    const player = auctionState.players.find((p) => p.id === offer.playerId);

    if (!buyer || !seller || !player) {
      return res.status(404).json({ error: 'Buyer, seller or player not found' });
    }

    const transferFee = offer.currentAmount;

    // Validate Buyer Purse
    if (buyer.remainingBalance < transferFee) {
      return res.status(400).json({
        error: `Buyer has insufficient purse (£${buyer.remainingBalance}M remaining).`,
      });
    }

    // Validate Buyer Squad Limit
    if (buyer.boughtPlayers.length >= buyer.maxSquadSize) {
      return res.status(400).json({
        error: `Buyer squad limit reached (${buyer.maxSquadSize} max).`,
      });
    }

    const now = new Date().toISOString();

    // 1. Deduct fee from buyer, add to seller
    buyer.remainingBalance = Number((buyer.remainingBalance - transferFee).toFixed(1));
    seller.remainingBalance = Number((seller.remainingBalance + transferFee).toFixed(1));

    // 2. Remove player from seller squad, add to buyer squad
    seller.boughtPlayers = seller.boughtPlayers.filter((p) => p.playerId !== player.id);
    buyer.boughtPlayers.push({
      playerId: player.id,
      playerName: player.name,
      playerPhoto: player.photo,
      club: player.currentClub,
      position: player.position,
      price: transferFee,
      soldTimestamp: now,
    });

    // 3. Update player ownership & status
    player.status = 'transferred';
    player.soldPrice = transferFee;
    player.soldToTeamId = buyer.id;
    player.soldToTeamName = buyer.teamName;
    player.soldTimestamp = now;

    // 4. Update this offer to ACCEPTED
    offer.status = 'ACCEPTED';
    offer.history.push({
      id: `neg-${Date.now()}`,
      senderTeamId: teamId,
      senderTeamName: teamId === buyer.id ? buyer.teamName : seller.teamName,
      amount: transferFee,
      actionType: 'ACCEPT',
      timestamp: now,
    });
    offer.updatedAt = now;

    // 5. Close competing offers for this player
    for (const otherOffer of auctionState.transferOffers) {
      if (otherOffer.id !== offer.id && otherOffer.playerId === player.id && (otherOffer.status === 'PENDING' || otherOffer.status === 'COUNTERED')) {
        otherOffer.status = 'EXPIRED';
        otherOffer.history.push({
          id: `neg-${Date.now()}`,
          senderTeamId: 'system',
          senderTeamName: 'Transfer Market Protocol',
          amount: otherOffer.currentAmount,
          actionType: 'WITHDRAW',
          timestamp: now,
        });
      }
    }

    // 6. Record transaction in audit log
    const txTransfer: TransactionRecord = {
      id: `tx-tf-${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      buyerTeamId: buyer.id,
      buyerTeamName: buyer.teamName,
      sellerTeamId: seller.id,
      sellerTeamName: seller.teamName,
      amount: transferFee,
      transactionType: 'TRANSFER',
      timestamp: now,
      notes: `Transfer Agreed: ${seller.teamName} → ${buyer.teamName} for £${transferFee}M`,
    };
    auctionState.transactions.unshift(txTransfer);

    broadcast('TRANSFER_CONFIRMED', {
      transferOffer: offer,
      transaction: txTransfer,
      buyerPurse: buyer.remainingBalance,
      sellerPurse: seller.remainingBalance,
    });
    await broadcastStateUpdate();

    res.json({ success: true, message: 'Transfer successfully confirmed and executed!' });
  });

  // TRANSFER MARKET: Reject Offer
  app.post('/api/transfer/reject', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { offerId, teamId } = req.body;
    const offer = auctionState.transferOffers.find((o) => o.id === offerId);
    if (!offer) {
      return res.status(404).json({ error: 'Offer not found' });
    }

    const now = new Date().toISOString();
    offer.status = 'REJECTED';
    offer.history.push({
      id: `neg-${Date.now()}`,
      senderTeamId: teamId,
      senderTeamName: teamId === offer.sellerTeamId ? offer.sellerTeamName : offer.buyerTeamName,
      amount: offer.currentAmount,
      actionType: 'REJECT',
      timestamp: now,
    });
    offer.updatedAt = now;

    broadcast('TRANSFER_OFFER_UPDATED', { offerId });
    await broadcastStateUpdate();
    res.json({ success: true, offer });
  });

  // TRANSFER MARKET: Withdraw Offer
  app.post('/api/transfer/withdraw', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { offerId, buyerTeamId } = req.body;
    const offer = auctionState.transferOffers.find((o) => o.id === offerId);
    if (!offer || offer.buyerTeamId !== buyerTeamId) {
      return res.status(403).json({ error: 'Unauthorized to withdraw this offer' });
    }

    const now = new Date().toISOString();
    offer.status = 'WITHDRAWN';
    offer.history.push({
      id: `neg-${Date.now()}`,
      senderTeamId: buyerTeamId,
      senderTeamName: offer.buyerTeamName,
      amount: offer.currentAmount,
      actionType: 'WITHDRAW',
      timestamp: now,
    });
    offer.updatedAt = now;

    broadcast('TRANSFER_OFFER_UPDATED', { offerId });
    await broadcastStateUpdate();
    res.json({ success: true, offer });
  });

  // ADMIN: Reset Auction & Return to Fresh State
  app.post('/api/admin/reset', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const { password } = req.body;
    if (password !== 'moneyball2026' && password !== 'admin123' && password !== 'admin') {
      return res.status(403).json({ error: 'Invalid admin confirmation password' });
    }

    // Restore teams to £500M starting balance and empty bought lists
    for (const team of auctionState.teams) {
      team.remainingBalance = 500;
      team.startingBalance = 500;
      team.boughtPlayers = [];
      team.qualificationStatus = 'UNASSIGNED';
    }

    // Restore players to upcoming and sync stats
    for (const player of auctionState.players) {
      player.status = 'upcoming';
      delete player.soldPrice;
      delete player.soldToTeamId;
      delete player.soldToTeamName;
      delete player.soldTimestamp;
      const init = INITIAL_PLAYERS.find((p) => p.id === player.id);
      if (init) {
        player.stats = { ...init.stats };
        player.photo = init.photo;
        player.position = init.position;
        player.currentClub = init.currentClub;
        player.nationality = init.nationality;
        player.setId = init.setId;
        player.setName = init.setName;
        player.orderInSet = init.orderInSet;
      }
    }

    auctionState.salesHistory = [];
    auctionState.transferOffers = [];
    auctionState.transactions = [];
    auctionState.recentSoldNotification = null;
    auctionState.recentUnsoldNotification = null;
    auctionState.currentPlayerId = auctionState.players[0]?.id || null;
    auctionState.status = 'live';
    auctionState.globalState = 'AUCTION_LIVE';
    auctionState.activeSetId = 1;
    auctionState.liveBidding = {
      playerId: auctionState.players[0]?.id || null,
      currentBid: auctionState.players[0]?.basePrice || 60,
      currentBidderTeamId: null,
      currentBidderTeamName: null,
      callStage: 'NORMAL',
      lastBidTimestamp: null,
    };

    broadcast('AUCTION_RESET', { message: 'Auction and balances reset to £500M' });
    await broadcastStateUpdate();
    res.json({ success: true, message: 'Auction reset successfully with £500M purses' });
  });

  // ADMIN: Update Config
  app.post('/api/admin/config', async (req: Request, res: Response) => {
    await ensureStateLoaded(true);
    const newConfig = req.body;
    auctionState.config = { ...auctionState.config, ...newConfig };
    await broadcastStateUpdate();
    res.json({ success: true, config: auctionState.config });
  });

  // CSV Export endpoint
  app.get('/api/export-csv', (_req: Request, res: Response) => {
    let csv = 'Type,Timestamp,Player,Position,OVR,From Team,To Team,Amount (£M),Notes\n';

    for (const tx of auctionState.transactions) {
      csv += `"${tx.transactionType}","${tx.timestamp}","${tx.playerName}","","","${tx.sellerTeamName || 'Auction Pool'}","${tx.buyerTeamName}","${tx.amount}","${tx.notes || ''}"\n`;
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="moneyball-transactions.csv"');
    res.send(csv);
  });

  // CSV Export endpoint ends here

async function startServer() {
  const server = http.createServer(app);

  // WebSocket Server on /ws
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    wsClients.add(ws);

    // Send full current state on connection using pre-serialized cache
    ws.send(JSON.stringify({ type: 'INIT_STATE', payload: auctionState }));

    ws.on('message', (message: string) => {
      try {
        const parsed = JSON.parse(message.toString());
        if (parsed.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
        }
      } catch {
        // ignore malformed message
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
    });

    ws.on('error', () => {
      wsClients.delete(ws);
    });
  });

  // Vite development middleware (local development only)
  if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!process.env.VERCEL) {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 Moneyball Server ready!`);
    console.log(`   Open in browser → http://localhost:${PORT}`);
    console.log(`   WebSocket       → ws://localhost:${PORT}/ws\n`);
  });
}

// Only launch standalone HTTP server when not running in Vercel Serverless environment
if (!process.env.VERCEL) {
  startServer().catch(console.error);
}

export default app;
