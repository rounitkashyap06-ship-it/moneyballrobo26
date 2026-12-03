import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import type {
  AuctionState,
  AuthUser,
  SoldNotification,
  UnsoldNotification,
  AuctionConfig,
  GlobalEventState,
  QualificationStatus,
  CallStage,
} from '../types/auction.ts';
import { soundEffects } from '../utils/audio.ts';
import confetti from 'canvas-confetti';

interface AuctionContextType {
  state: AuctionState | null;
  currentUser: AuthUser | null;
  loading: boolean;
  error: string | null;
  wsConnected: boolean;
  soldPopup: SoldNotification | null;
  unsoldPopup: UnsoldNotification | null;
  isMuted: boolean;
  hasSeenIntro: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  markIntroSeen: () => void;
  replayIntro: () => void;
  toggleMute: () => void;
  dismissSoldPopup: () => void;
  dismissUnsoldPopup: () => void;
  refreshState: () => Promise<void>;
  // Global & Auction Controls
  startAuction: () => Promise<boolean>;
  pauseAuction: () => Promise<boolean>;
  setGlobalState: (globalState: GlobalEventState) => Promise<boolean>;
  setQualification: (teamId: string, qualificationStatus: QualificationStatus) => Promise<boolean>;
  recordBid: (amount: number, teamId: string) => Promise<{ success: boolean; error?: string }>;
  setCallStage: (callStage: CallStage) => Promise<boolean>;
  setActiveSet: (setId: number) => Promise<boolean>;
  setPlayer: (playerId: string) => Promise<boolean>;
  nextPlayer: () => Promise<boolean>;
  prevPlayer: () => Promise<boolean>;
  sellPlayer: (playerId: string, teamId: string, soldPrice: number) => Promise<{ success: boolean; error?: string }>;
  markUnsold: (playerId: string) => Promise<{ success: boolean; error?: string }>;
  editSale: (playerId: string, newTeamId: string, newSoldPrice: number) => Promise<{ success: boolean; error?: string }>;
  resetAuction: (password: string) => Promise<{ success: boolean; error?: string }>;
  updateConfig: (config: Partial<AuctionConfig>) => Promise<boolean>;
  // Transfer Market Controls
  sendTransferOffer: (playerId: string, amount: number) => Promise<{ success: boolean; error?: string }>;
  counterTransferOffer: (offerId: string, amount: number) => Promise<{ success: boolean; error?: string }>;
  acceptTransferOffer: (offerId: string) => Promise<{ success: boolean; error?: string }>;
  rejectTransferOffer: (offerId: string) => Promise<{ success: boolean; error?: string }>;
  withdrawTransferOffer: (offerId: string) => Promise<{ success: boolean; error?: string }>;
}

const isAllowedLoginRole = (role?: string): boolean =>
  role === 'admin' || role === 'projector' || role === 'viewer';

const AuctionContext = createContext<AuctionContextType | null>(null);

export const AuctionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuctionState | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const stored = localStorage.getItem('moneyball_user');
      const parsed = stored ? JSON.parse(stored) : null;
      if (parsed && isAllowedLoginRole(parsed.role)) {
        return parsed;
      }
      if (stored) {
        localStorage.removeItem('moneyball_user');
      }
      return null;
    } catch {
      return null;
    }
  });
  const [hasSeenIntro, setHasSeenIntro] = useState<boolean>(() => {
    return localStorage.getItem('moneyball_intro_seen') === 'true';
  });
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [soldPopup, setSoldPopup] = useState<SoldNotification | null>(null);
  const [unsoldPopup, setUnsoldPopup] = useState<UnsoldNotification | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  const lastProcessedSoldIdRef = useRef<string | null>(null);
  const lastProcessedUnsoldIdRef = useRef<string | null>(null);
  const lastRealtimeBidKeyRef = useRef<string | null>(null);
  const lastRealtimeCallStageKeyRef = useRef<string | null>(null);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  const dismissSoldPopup = useCallback(() => {
    setSoldPopup(null);
  }, []);

  const dismissUnsoldPopup = useCallback(() => {
    setUnsoldPopup(null);
  }, []);

  // Trigger unsold notification
  const triggerUnsold = useCallback((notif: UnsoldNotification) => {
    setUnsoldPopup(notif);
  }, []);

  const lastStateVersionRef = useRef<string>('');

  // Fetch current state via REST with HTTP 304 ETag validation (0 bytes if unchanged)
  const refreshState = useCallback(async () => {
    if (refreshInFlightRef.current) return refreshInFlightRef.current;

    const request = (async () => {
      try {
        const headers: Record<string, string> = {};
        if (lastStateVersionRef.current) {
          headers['If-None-Match'] = `"${lastStateVersionRef.current}"`;
        }
        const res = await fetch('/api/state', { headers });
        if (res.status === 304) {
          // State unchanged — 0ms parsing, 0 re-renders, 0 lag
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data.lastUpdated && data.lastUpdated === lastStateVersionRef.current) {
            return;
          }
          lastStateVersionRef.current = data.lastUpdated || '';
          setState(data);
        }
      } catch (err) {
        console.error('Failed to fetch state:', err);
      } finally {
        setLoading(false);
      }
    })();

    let trackedRequest: Promise<void>;
    trackedRequest = request.finally(() => {
      if (refreshInFlightRef.current === trackedRequest) {
        refreshInFlightRef.current = null;
      }
    });
    refreshInFlightRef.current = trackedRequest;
    return trackedRequest;
  }, []);

  // Trigger celebration explosion
  const triggerCelebration = useCallback((notif: SoldNotification) => {
    setSoldPopup(notif);
    soundEffects.playSoldCelebration();

    try {
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#FFD600', '#3D5AFE', '#00C853', '#FFFFFF'],
      });

      setTimeout(() => {
        confetti({
          particleCount: 60,
          angle: 60,
          spread: 60,
          origin: { x: 0 },
          colors: ['#FFD600', '#3D5AFE'],
        });
        confetti({
          particleCount: 60,
          angle: 120,
          spread: 60,
          origin: { x: 1 },
          colors: ['#00C853', '#FF3D00'],
        });
      }, 250);
    } catch {
      // Confetti fallback
    }
  }, []);

  // Synchronize sold popups across all connected clients (Team, Admin, Projector)
  useEffect(() => {
    if (state?.recentSoldNotification && state.recentSoldNotification.id !== lastProcessedSoldIdRef.current) {
      lastProcessedSoldIdRef.current = state.recentSoldNotification.id;
      const notifTime = new Date(state.recentSoldNotification.timestamp).getTime();
      const now = Date.now();
      if (now - notifTime < 30000) {
        triggerCelebration(state.recentSoldNotification);
      }
    }
  }, [state?.recentSoldNotification, triggerCelebration]);

  // Synchronize unsold popups across all connected clients (Team, Admin, Projector)
  useEffect(() => {
    if (state?.recentUnsoldNotification && state.recentUnsoldNotification.id !== lastProcessedUnsoldIdRef.current) {
      lastProcessedUnsoldIdRef.current = state.recentUnsoldNotification.id;
      const notifTime = new Date(state.recentUnsoldNotification.timestamp).getTime();
      const now = Date.now();
      if (now - notifTime < 30000) {
        triggerUnsold(state.recentUnsoldNotification);
      }
    }
  }, [state?.recentUnsoldNotification, triggerUnsold]);

  // Native WebSocket real-time connection with SSE fallback
  useEffect(() => {
    refreshState();

    let isUnmounted = false;
    let eventSource: EventSource | null = null;

    const applyFullState = (nextState: AuctionState) => {
      if (!nextState || nextState.lastUpdated === lastStateVersionRef.current) return;
      lastStateVersionRef.current = nextState?.lastUpdated || '';
      setState(nextState);
      setLoading(false);
    };

    const handleRealtimeEvent = (type: string, rawPayload: string) => {
      try {
        const payload = rawPayload ? JSON.parse(rawPayload) : null;
        if (type === 'INIT_STATE' || type === 'STATE_UPDATE' || type === 'state_update') {
          applyFullState(payload?.payload || payload);
        } else if (type === 'BID_UPDATE') {
          setState((prev) => (prev ? { ...prev, liveBidding: payload } : prev));
          const bidKey = `${payload?.playerId}:${payload?.currentBid}:${payload?.currentBidderTeamId}:${payload?.lastBidTimestamp}`;
          if (bidKey !== lastRealtimeBidKeyRef.current) {
            lastRealtimeBidKeyRef.current = bidKey;
            soundEffects.playBidSound();
          }
        } else if (type === 'CALL_STAGE_UPDATE') {
          setState((prev) =>
            prev
              ? { ...prev, liveBidding: { ...prev.liveBidding, callStage: payload.callStage } }
              : prev
          );
          const callStageKey = `${payload?.callStage}:${state?.currentPlayerId}`;
          if (callStageKey !== lastRealtimeCallStageKeyRef.current) {
            lastRealtimeCallStageKeyRef.current = callStageKey;
            soundEffects.playGavelWarning();
          }
        } else if (type === 'player_sold') {
          if (payload?.id && payload.id !== lastProcessedSoldIdRef.current) {
            lastProcessedSoldIdRef.current = payload.id;
            triggerCelebration(payload);
          }
        } else if (type === 'player_unsold') {
          const notification = payload?.notification || payload;
          if (notification?.id && notification.id !== lastProcessedUnsoldIdRef.current) {
            lastProcessedUnsoldIdRef.current = notification.id;
            triggerUnsold(notification);
          }
        } else if (type === 'TRANSFER_OFFER_UPDATED' || type === 'TRANSFER_CONFIRMED') {
          // Transfer events are emitted before the full state broadcast. Fetching here
          // keeps every portal current even when a state-update frame is missed.
          void refreshState();
        }
      } catch (err) {
        console.error('Error handling realtime event:', err);
      }
    };

    function connectSse() {
      if (isUnmounted || eventSource) return;
      try {
        const source = new EventSource('/api/events');
        eventSource = source;
        const forward = (type: string) => (event: MessageEvent) => handleRealtimeEvent(type, event.data);
        source.addEventListener('state_update', forward('state_update'));
        source.addEventListener('STATE_UPDATE', forward('STATE_UPDATE'));
        source.addEventListener('BID_UPDATE', forward('BID_UPDATE'));
        source.addEventListener('CALL_STAGE_UPDATE', forward('CALL_STAGE_UPDATE'));
        source.addEventListener('player_sold', forward('player_sold'));
        source.addEventListener('player_unsold', forward('player_unsold'));
        source.addEventListener('TRANSFER_OFFER_UPDATED', forward('TRANSFER_OFFER_UPDATED'));
        source.addEventListener('TRANSFER_CONFIRMED', forward('TRANSFER_CONFIRMED'));
        source.onerror = () => {
          source.close();
          if (eventSource === source) eventSource = null;
          if (!isUnmounted) {
            window.setTimeout(connectSse, 1000);
          }
        };
      } catch {
        eventSource = null;
      }
    }

    function connectWs() {
      if (isUnmounted) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      try {
        const socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.onopen = () => {
          if (isUnmounted) return;
          setWsConnected(true);
          setError(null);
        };

        socket.onmessage = (event) => {
          if (isUnmounted) return;
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'AUCTION_RESET') {
              refreshState();
            } else {
              handleRealtimeEvent(msg.type, JSON.stringify(msg.payload));
            }
          } catch (err) {
            console.error('Error handling WebSocket message:', err);
          }
        };

        socket.onclose = () => {
          if (isUnmounted) return;
          setWsConnected(false);
          connectSse();
          // Auto reconnect after 2 seconds
          reconnectTimeoutRef.current = window.setTimeout(connectWs, 2000);
        };

        socket.onerror = () => {
          if (isUnmounted) return;
          setWsConnected(false);
        };
      } catch {
        if (!isUnmounted) {
          reconnectTimeoutRef.current = window.setTimeout(connectWs, 3000);
        }
      }
    }

    // Keep SSE connected even when WebSocket reports open. Some hosting proxies
    // complete the WebSocket handshake but drop later broadcast frames.
    connectSse();
    connectWs();

    // Keep a lightweight ETag check active on every portal. A few serverless and
    // reverse-proxy deployments can accept realtime connections but drop broadcasts;
    // unchanged state returns 304 with no payload, while transfer changes arrive
    // within one interval without requiring a page refresh.
    const syncInterval = window.setInterval(() => {
      if (!eventSource) connectSse();
      void refreshState();
    }, 1500);

    return () => {
      isUnmounted = true;
      if (syncInterval) clearInterval(syncInterval);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) wsRef.current.close();
      if (eventSource) eventSource.close();
    };
  }, [refreshState, triggerCelebration]);

  // Sync user back into localStorage
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('moneyball_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('moneyball_user');
    }
  }, [currentUser]);

  const login = async (username: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      let data: any = {};
      try {
        data = await res.json();
      } catch {
        return { success: false, error: 'Server unavailable or backend not reachable. Please check server status.' };
      }
      if (!res.ok) {
        return { success: false, error: data.error || 'Login failed' };
      }
      if (!isAllowedLoginRole(data.user?.role)) {
        return { success: false, error: 'Only Admin and Projector Screen logins are allowed.' };
      }
      setCurrentUser(data.user);
      return { success: true };
    } catch (err: any) {
      console.error('Login error:', err);
      return { success: false, error: err?.message || 'Network error during login' };
    }
  };

  const logout = () => {
    setCurrentUser(null);
  };

  const markIntroSeen = () => {
    setHasSeenIntro(true);
    localStorage.setItem('moneyball_intro_seen', 'true');
  };

  const replayIntro = () => {
    setHasSeenIntro(false);
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEffects.setMuted(next);
  };

  // ADMIN API ACTIONS
  const startAuction = async () => {
    return await setGlobalState('AUCTION_LIVE');
  };

  const pauseAuction = async () => {
    return await setGlobalState('AUCTION_CLOSED');
  };

  const setGlobalState = async (globalState: GlobalEventState) => {
    try {
      const res = await fetch('/api/admin/set-global-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ globalState }),
      });
      if (res.ok) {
        await refreshState();
        return true;
      }
    } catch (err) {
      console.error(err);
    }
    return false;
  };

  const setQualification = async (teamId: string, qualificationStatus: QualificationStatus) => {
    try {
      const res = await fetch('/api/admin/set-qualification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, qualificationStatus }),
      });
      if (res.ok) {
        await refreshState();
        return true;
      }
    } catch (err) {
      console.error(err);
    }
    return false;
  };

  const recordBid = async (amount: number, teamId: string) => {
    try {
      const res = await fetch('/api/bid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, teamId, playerId: state?.currentPlayerId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Bid rejected' };
      }
      if (data.liveBidding) {
        setState((prev) => (prev ? { ...prev, liveBidding: data.liveBidding } : prev));
        soundEffects.playBidSound();
      }
      return { success: true };
    } catch {
      return { success: false, error: 'Network error placing bid' };
    }
  };

  const setCallStage = async (callStage: CallStage) => {
    try {
      setState((prev) =>
        prev
          ? {
              ...prev,
              liveBidding: { ...prev.liveBidding, callStage },
            }
          : prev
      );
      const res = await fetch('/api/admin/call-stage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callStage, playerId: state?.currentPlayerId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const setActiveSet = async (setId: number) => {
    try {
      const res = await fetch('/api/admin/set-active-set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const setPlayer = async (playerId: string) => {
    try {
      const res = await fetch('/api/admin/set-player', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const nextPlayer = async () => {
    try {
      const res = await fetch('/api/admin/next-player', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromPlayerId: state?.currentPlayerId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const prevPlayer = async () => {
    try {
      const res = await fetch('/api/admin/prev-player', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromPlayerId: state?.currentPlayerId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const sellPlayer = async (playerId: string, teamId: string, soldPrice: number) => {
    try {
      const res = await fetch('/api/admin/sell', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, teamId, soldPrice }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Could not sell player' };
      }
      if (data.state) {
        lastStateVersionRef.current = data.state.lastUpdated || '';
        setState(data.state);
      }
      if (data.notification) {
        lastProcessedSoldIdRef.current = data.notification.id;
        triggerCelebration(data.notification);
      }
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  };

  const markUnsold = async (playerId: string) => {
    try {
      const res = await fetch('/api/admin/unsold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Could not mark unsold' };
      }
      if (data.state) {
        lastStateVersionRef.current = data.state.lastUpdated || '';
        setState(data.state);
      }
      if (data.notification) {
        lastProcessedUnsoldIdRef.current = data.notification.id;
        triggerUnsold(data.notification);
      }
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  };

  const editSale = async (playerId: string, newTeamId: string, newSoldPrice: number) => {
    try {
      const res = await fetch('/api/admin/edit-sale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, newTeamId, newSoldPrice }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to update transaction' };
      }
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  };

  const resetAuction = async (password: string) => {
    try {
      const res = await fetch('/api/admin/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Reset failed' };
      }
      await refreshState();
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  };

  const updateConfig = async (config: Partial<AuctionConfig>) => {
    try {
      const res = await fetch('/api/admin/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  // TRANSFER MARKET API ACTIONS
  const sendTransferOffer = async (playerId: string, amount: number) => {
    if (!currentUser?.teamId) {
      return { success: false, error: 'Must be logged in as a team' };
    }
    try {
      const res = await fetch('/api/transfer/offer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, buyerTeamId: currentUser.teamId, amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Offer submission failed' };
      }
      await refreshState();
      return { success: true };
    } catch {
      return { success: false, error: 'Network error sending offer' };
    }
  };

  const counterTransferOffer = async (offerId: string, amount: number) => {
    const offer = state?.transferOffers.find((item) => item.id === offerId);
    const sellerTeamId = currentUser?.role === 'admin' ? offer?.sellerTeamId : currentUser?.teamId;
    if (!sellerTeamId) {
      return { success: false, error: 'Must be logged in as a team' };
    }
    try {
      const res = await fetch('/api/transfer/counter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId, sellerTeamId, amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Counter offer failed' };
      }
      await refreshState();
      return { success: true };
    } catch {
      return { success: false, error: 'Network error sending counter offer' };
    }
  };

  const acceptTransferOffer = async (offerId: string) => {
    const teamId = currentUser?.teamId || 'admin';
    try {
      const res = await fetch('/api/transfer/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId, teamId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Accept transfer failed' };
      }
      soundEffects.playSoldCelebration();
      await refreshState();
      return { success: true };
    } catch {
      return { success: false, error: 'Network error confirming transfer' };
    }
  };

  const rejectTransferOffer = async (offerId: string) => {
    const offer = state?.transferOffers.find((item) => item.id === offerId);
    const teamId = currentUser?.role === 'admin' ? offer?.sellerTeamId || 'admin' : currentUser?.teamId;
    if (!teamId) {
      return { success: false, error: 'Must be logged in as a team' };
    }
    try {
      const res = await fetch('/api/transfer/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId, teamId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Reject transfer failed' };
      }
      await refreshState();
      return { success: true };
    } catch {
      return { success: false, error: 'Network error rejecting transfer' };
    }
  };

  const withdrawTransferOffer = async (offerId: string) => {
    if (!currentUser?.teamId) {
      return { success: false, error: 'Must be logged in as a buyer' };
    }
    try {
      const res = await fetch('/api/transfer/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId, buyerTeamId: currentUser.teamId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Withdraw failed' };
      }
      await refreshState();
      return { success: true };
    } catch {
      return { success: false, error: 'Network error withdrawing offer' };
    }
  };

  return (
    <AuctionContext.Provider
      value={{
        state,
        currentUser,
        loading,
        error,
        wsConnected,
        soldPopup,
        unsoldPopup,
        isMuted,
        hasSeenIntro,
        login,
        logout,
        markIntroSeen,
        replayIntro,
        toggleMute,
        dismissSoldPopup,
        dismissUnsoldPopup,
        refreshState,
        startAuction,
        pauseAuction,
        setGlobalState,
        setQualification,
        recordBid,
        setCallStage,
        setActiveSet,
        setPlayer,
        nextPlayer,
        prevPlayer,
        sellPlayer,
        markUnsold,
        editSale,
        resetAuction,
        updateConfig,
        sendTransferOffer,
        counterTransferOffer,
        acceptTransferOffer,
        rejectTransferOffer,
        withdrawTransferOffer,
      }}
    >
      {children}
    </AuctionContext.Provider>
  );
};

export const useAuction = () => {
  const context = useContext(AuctionContext);
  if (!context) {
    throw new Error('useAuction must be used within an AuctionProvider');
  }
  return context;
};
