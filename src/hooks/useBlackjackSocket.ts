import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import {
  BlackjackRoomManager,
  dispatchRoomMessage,
} from '../shared/roomManager';
import type {
  ClientMessage,
  PlayerAction,
  RoomPreview,
  RoomSettings,
  RoomState,
  ServerMessage,
} from '../shared/types';

export type TransportMode = 'detecting' | 'ws' | 'p2p';

const PEER_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

function hostPeerId(code: string): string {
  return `salon21-triangle-v1-${code.trim().toUpperCase()}`;
}

function getOrCreatePlayerId(): string {
  if (typeof window === 'undefined') return 'server';
  const existing = window.sessionStorage.getItem('salon21_player_id');
  if (existing) return existing;
  const fresh =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `p-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
  window.sessionStorage.setItem('salon21_player_id', fresh);
  return fresh;
}

function parseServerMessage(raw: unknown): ServerMessage | null {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
      return null;
    }
    return parsed as ServerMessage;
  } catch {
    return null;
  }
}

function parseClientMessage(raw: unknown): ClientMessage | null {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
      return null;
    }
    return parsed as ClientMessage;
  } catch {
    return null;
  }
}

export function useBlackjackSocket() {
  const [playerId] = useState<string>(getOrCreatePlayerId);
  const [transportMode, setTransportMode] = useState<TransportMode>('detecting');
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [connected, setConnected] = useState(false);
  const [joining, setJoining] = useState(false);

  // WS refs
  const wsRef = useRef<WebSocket | null>(null);
  const pendingWsMessagesRef = useRef<ClientMessage[]>([]);
  const lastRoomCredsRef = useRef<{
    code: string;
    playerName: string;
  } | null>(null);

  // P2P refs
  const p2pRoleRef = useRef<'none' | 'host' | 'guest'>('none');
  const p2pManagerRef = useRef<BlackjackRoomManager | null>(null);
  const p2pPeerRef = useRef<Peer | null>(null);
  const p2pGuestConnsRef = useRef<Map<DataConnection, { code: string; playerId: string }>>(
    new Map()
  );
  const p2pHostConnRef = useRef<DataConnection | null>(null);
  const p2pJoinTimerRef = useRef<number | null>(null);
  const intentionalLeaveRef = useRef(false);

  const cleanupP2P = useCallback(() => {
    if (p2pJoinTimerRef.current !== null) {
      window.clearTimeout(p2pJoinTimerRef.current);
      p2pJoinTimerRef.current = null;
    }
    p2pRoleRef.current = 'none';
    p2pHostConnRef.current?.close();
    p2pHostConnRef.current = null;
    for (const conn of p2pGuestConnsRef.current.keys()) {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    }
    p2pGuestConnsRef.current.clear();
    if (p2pPeerRef.current) {
      try {
        p2pPeerRef.current.destroy();
      } catch {
        // Ignore
      }
      p2pPeerRef.current = null;
    }
    p2pManagerRef.current = null;
  }, []);

  const broadcastP2PState = useCallback((state: RoomState) => {
    const payload = JSON.stringify({
      type: 'room:state',
      state,
    } satisfies ServerMessage);
    for (const [conn, meta] of p2pGuestConnsRef.current.entries()) {
      if (meta.code === state.code && conn.open) {
        try {
          conn.send(payload);
        } catch {
          // Ignore broken peer frame
        }
      }
    }
    setRoomState(state);
    setError(null);
  }, []);

  const flushWsQueue = useCallback((ws: WebSocket) => {
    while (
      pendingWsMessagesRef.current.length > 0 &&
      ws.readyState === WebSocket.OPEN
    ) {
      const next = pendingWsMessagesRef.current.shift();
      if (next) ws.send(JSON.stringify(next));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connectWs = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;
      setConnecting(true);

      ws.onopen = () => {
        if (cancelled) return;
        setConnecting(false);
        setConnected(true);
        setError(null);
        if (lastRoomCredsRef.current) {
          ws.send(
            JSON.stringify({
              type: 'room:join',
              code: lastRoomCredsRef.current.code,
              playerId,
              playerName: lastRoomCredsRef.current.playerName,
            } satisfies ClientMessage)
          );
        }
        flushWsQueue(ws);
      };

      ws.onmessage = (event) => {
        const msg = parseServerMessage(event.data);
        if (!msg) return;
        if (msg.type === 'room:state') {
          setRoomState(msg.state);
          setJoining(false);
          setError(null);
          const me = msg.state.players.find((p) => p.id === playerId);
          if (me) {
            lastRoomCredsRef.current = {
              code: msg.state.code,
              playerName: me.name,
            };
          }
        } else if (msg.type === 'room:error') {
          setJoining(false);
          setError(msg.message);
        } else if (msg.type === 'room:left') {
          lastRoomCredsRef.current = null;
          setJoining(false);
          setRoomState(null);
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setConnected(false);
        setConnecting(false);
        reconnectTimer = window.setTimeout(connectWs, 1200);
      };

      ws.onerror = () => {
        // onclose retries cleanly
      };
    };

    const detectTransport = async () => {
      const search = new URLSearchParams(window.location.search);
      if (search.get('transport') === 'p2p') {
        if (cancelled) return;
        setTransportMode('p2p');
        setConnecting(false);
        setConnected(true);
        return;
      }

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 1400);
      try {
        const res = await fetch('/api/health', {
          cache: 'no-store',
          signal: controller.signal,
        });
        window.clearTimeout(timeout);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.toLowerCase().includes('application/json')) {
          const data = (await res.json()) as { ok?: boolean };
          if (data?.ok === true && !cancelled) {
            setTransportMode('ws');
            connectWs();
            return;
          }
        }
      } catch {
        window.clearTimeout(timeout);
      }

      if (!cancelled) {
        // Static deployment (e.g. Vercel): switch immediately to serverless P2P
        setTransportMode('p2p');
        setConnecting(false);
        setConnected(true);
      }
    };

    void detectTransport();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      wsRef.current?.close();
      cleanupP2P();
    };
  }, [cleanupP2P, flushWsQueue, playerId]);

  const startP2PHost = useCallback(
    (
      playerName: string,
      settings: RoomSettings,
      customStartingBalance?: number,
      preferredCode?: string
    ) => {
      cleanupP2P();
      intentionalLeaveRef.current = false;
      p2pRoleRef.current = 'host';

      const manager = new BlackjackRoomManager();
      p2pManagerRef.current = manager;
      const initialState = manager.createRoom({
        playerId,
        playerName,
        settings,
        customStartingBalance,
        preferredCode,
      });

      setRoomState(initialState);
      setError(null);
      lastRoomCredsRef.current = {
        code: initialState.code,
        playerName,
      };

      const peer = new Peer(hostPeerId(initialState.code), {
        config: PEER_ICE_CONFIG,
      });
      p2pPeerRef.current = peer;

      peer.on('connection', (conn) => {
        conn.on('data', (raw) => {
          const msg = parseClientMessage(raw);
          if (!msg || !p2pManagerRef.current) return;

          try {
            const result = dispatchRoomMessage(p2pManagerRef.current, msg);
            if (result.kind === 'preview') {
              conn.send(
                JSON.stringify({
                  type: 'room:preview_result',
                  preview: result.preview,
                } satisfies ServerMessage)
              );
            } else if (result.kind === 'state') {
              if (msg.type === 'room:join') {
                p2pGuestConnsRef.current.set(conn, {
                  code: result.state.code,
                  playerId: msg.playerId,
                });
              }
              broadcastP2PState(result.state);
            } else if (result.kind === 'left') {
              p2pGuestConnsRef.current.delete(conn);
              conn.send(JSON.stringify({ type: 'room:left' } satisfies ServerMessage));
              if (result.updatedState) {
                broadcastP2PState(result.updatedState);
              }
            }
          } catch (err) {
            const message =
              err instanceof Error ? err.message : 'Une erreur est survenue.';
            try {
              conn.send(
                JSON.stringify({
                  type: 'room:error',
                  message,
                } satisfies ServerMessage)
              );
            } catch {
              // Ignore
            }
          }
        });

        conn.on('close', () => {
          const meta = p2pGuestConnsRef.current.get(conn);
          p2pGuestConnsRef.current.delete(conn);
          if (meta && p2pManagerRef.current) {
            const updated = p2pManagerRef.current.markDisconnected(
              meta.code,
              meta.playerId
            );
            if (updated) {
              broadcastP2PState(updated);
            }
          }
        });
      });

      peer.on('disconnected', () => {
        if (!intentionalLeaveRef.current && !peer.destroyed) {
          window.setTimeout(() => {
            if (!intentionalLeaveRef.current && !peer.destroyed && peer.disconnected) {
              try {
                peer.reconnect();
              } catch {
                // Ignore
              }
            }
          }, 1200);
        }
      });

      peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
          // Rare room code collision on signaling server: spin up another code cleanly
          startP2PHost(playerName, settings, customStartingBalance);
          return;
        }
        setError(
          "Signalisation P2P perturbée : certains joueurs peuvent avoir du mal à vous joindre."
        );
      });
    },
    [broadcastP2PState, cleanupP2P, playerId]
  );

  const joinP2PRoom = useCallback(
    (code: string, playerName: string, customStartingBalance?: number) => {
      const normalized = code.trim().toUpperCase();
      cleanupP2P();
      intentionalLeaveRef.current = false;
      p2pRoleRef.current = 'guest';
      setJoining(true);
      setError(null);
      lastRoomCredsRef.current = { code: normalized, playerName };

      const peer = new Peer({ config: PEER_ICE_CONFIG });
      p2pPeerRef.current = peer;

      p2pJoinTimerRef.current = window.setTimeout(() => {
        setJoining(false);
        setError(
          `Impossible de joindre la table ${normalized}. Vérifiez que l'hôte garde bien sa table ouverte.`
        );
        cleanupP2P();
      }, 12000);

      peer.on('open', () => {
        const conn = peer.connect(hostPeerId(normalized), { reliable: true });
        p2pHostConnRef.current = conn;

        conn.on('open', () => {
          conn.send(
            JSON.stringify({
              type: 'room:join',
              code: normalized,
              playerId,
              playerName,
              customStartingBalance,
            } satisfies ClientMessage)
          );
        });

        conn.on('data', (raw) => {
          const msg = parseServerMessage(raw);
          if (!msg) return;
          if (msg.type === 'room:state') {
            if (p2pJoinTimerRef.current !== null) {
              window.clearTimeout(p2pJoinTimerRef.current);
              p2pJoinTimerRef.current = null;
            }
            setJoining(false);
            setRoomState(msg.state);
            setError(null);
          } else if (msg.type === 'room:error') {
            if (p2pJoinTimerRef.current !== null) {
              window.clearTimeout(p2pJoinTimerRef.current);
              p2pJoinTimerRef.current = null;
            }
            setJoining(false);
            setError(msg.message);
          } else if (msg.type === 'room:left') {
            if (p2pJoinTimerRef.current !== null) {
              window.clearTimeout(p2pJoinTimerRef.current);
              p2pJoinTimerRef.current = null;
            }
            setJoining(false);
            setRoomState(null);
            cleanupP2P();
          }
        });

        conn.on('close', () => {
          if (p2pJoinTimerRef.current !== null) {
            window.clearTimeout(p2pJoinTimerRef.current);
            p2pJoinTimerRef.current = null;
          }
          setJoining(false);
          if (!intentionalLeaveRef.current) {
            setError("Connexion fermée avec l'hôte de la table.");
          }
        });
      });

      peer.on('error', (err) => {
        if (p2pJoinTimerRef.current !== null) {
          window.clearTimeout(p2pJoinTimerRef.current);
          p2pJoinTimerRef.current = null;
        }
        setJoining(false);
        if (err.type === 'peer-unavailable') {
          setError(
            `Table ${normalized} introuvable ou hors ligne. Demandez à l'hôte de garder sa table ouverte.`
          );
        } else {
          setError(`Connexion P2P impossible (${err.type}).`);
        }
      });
    },
    [cleanupP2P, playerId]
  );

  const send = useCallback(
    (msg: ClientMessage) => {
      setError(null);
      if (transportMode === 'p2p') {
        if (p2pRoleRef.current === 'host' && p2pManagerRef.current) {
          try {
            const result = dispatchRoomMessage(p2pManagerRef.current, msg);
            if (result.kind === 'state') {
              broadcastP2PState(result.state);
            } else if (result.kind === 'left') {
              intentionalLeaveRef.current = true;
              lastRoomCredsRef.current = null;
              setRoomState(null);
              cleanupP2P();
            }
          } catch (err) {
            setError(
              err instanceof Error ? err.message : 'Une erreur est survenue.'
            );
          }
          return;
        }

        const conn = p2pHostConnRef.current;
        if (conn && conn.open) {
          conn.send(JSON.stringify(msg));
          if (msg.type === 'room:leave') {
            intentionalLeaveRef.current = true;
            lastRoomCredsRef.current = null;
            setRoomState(null);
            cleanupP2P();
          }
        } else {
          setError("Connexion à l'hôte interrompue.");
        }
        return;
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      } else {
        pendingWsMessagesRef.current.push(msg);
      }
    },
    [broadcastP2PState, cleanupP2P, transportMode]
  );

  const requestRoomPreview = useCallback(
    async (code: string): Promise<RoomPreview | null> => {
      const normalized = code.trim().toUpperCase();
      if (normalized.length < 4) return null;

      if (transportMode === 'ws') {
        try {
          const res = await fetch(
            `/api/rooms/${encodeURIComponent(normalized)}`,
            { cache: 'no-store' }
          );
          const contentType = res.headers.get('content-type') || '';
          if (!res.ok || !contentType.toLowerCase().includes('application/json')) {
            return null;
          }
          return (await res.json()) as RoomPreview;
        } catch {
          return null;
        }
      }

      if (transportMode !== 'p2p') return null;

      return await new Promise<RoomPreview | null>((resolve) => {
        let settled = false;
        const finish = (val: RoomPreview | null) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          try {
            probePeer.destroy();
          } catch {
            // Ignore
          }
          resolve(val);
        };

        const probePeer = new Peer({ config: PEER_ICE_CONFIG });
        const timer = window.setTimeout(() => finish(null), 4000);

        probePeer.on('open', () => {
          const conn = probePeer.connect(hostPeerId(normalized), {
            reliable: true,
          });
          conn.on('open', () => {
            conn.send(
              JSON.stringify({
                type: 'room:preview',
                code: normalized,
              } satisfies ClientMessage)
            );
          });
          conn.on('data', (raw) => {
            const msg = parseServerMessage(raw);
            if (msg?.type === 'room:preview_result') {
              finish(msg.preview);
            }
          });
          conn.on('error', () => finish(null));
        });

        probePeer.on('error', () => finish(null));
      });
    },
    [transportMode]
  );

  const createRoom = useCallback(
    (
      playerName: string,
      settings: RoomSettings,
      customStartingBalance?: number
    ) => {
      if (transportMode === 'p2p') {
        startP2PHost(playerName, settings, customStartingBalance);
        return;
      }
      send({
        type: 'room:create',
        playerId,
        playerName,
        settings,
        customStartingBalance,
      });
    },
    [playerId, send, startP2PHost, transportMode]
  );

  const joinRoom = useCallback(
    (code: string, playerName: string, customStartingBalance?: number) => {
      const normalized = code.trim().toUpperCase();
      if (transportMode === 'p2p') {
        joinP2PRoom(normalized, playerName, customStartingBalance);
        return;
      }
      setJoining(true);
      lastRoomCredsRef.current = { code: normalized, playerName };
      send({
        type: 'room:join',
        code: normalized,
        playerId,
        playerName,
        customStartingBalance,
      });
    },
    [joinP2PRoom, playerId, send, transportMode]
  );

  const leaveRoom = useCallback(() => {
    if (!roomState) return;
    lastRoomCredsRef.current = null;
    send({
      type: 'room:leave',
      code: roomState.code,
      playerId,
    });
  }, [playerId, roomState, send]);

  const updateBalance = useCallback(
    (amount: number) => {
      if (!roomState) return;
      send({
        type: 'room:update_balance',
        code: roomState.code,
        playerId,
        amount,
      });
    },
    [playerId, roomState, send]
  );

  const setBet = useCallback(
    (amount: number) => {
      if (!roomState) return;
      send({
        type: 'bet:set',
        code: roomState.code,
        playerId,
        amount,
      });
    },
    [playerId, roomState, send]
  );

  const setSideBets = useCallback(
    (perfectPairsBet: number, twentyOnePlusThreeBet: number) => {
      if (!roomState) return;
      send({
        type: 'bet:side',
        code: roomState.code,
        playerId,
        perfectPairsBet,
        twentyOnePlusThreeBet,
      });
    },
    [playerId, roomState, send]
  );

  const rebet = useCallback(() => {
    if (!roomState) return;
    send({
      type: 'bet:rebet',
      code: roomState.code,
      playerId,
    });
  }, [playerId, roomState, send]);

  const confirmBet = useCallback(() => {
    if (!roomState) return;
    send({
      type: 'bet:confirm',
      code: roomState.code,
      playerId,
    });
  }, [playerId, roomState, send]);

  const dealRound = useCallback(() => {
    if (!roomState) return;
    send({
      type: 'round:deal',
      code: roomState.code,
      playerId,
    });
  }, [playerId, roomState, send]);

  const decideInsurance = useCallback(
    (take: boolean) => {
      if (!roomState) return;
      send({
        type: 'insurance:decide',
        code: roomState.code,
        playerId,
        take,
      });
    },
    [playerId, roomState, send]
  );

  const skipInsurance = useCallback(() => {
    if (!roomState) return;
    send({
      type: 'insurance:skip',
      code: roomState.code,
      playerId,
    });
  }, [playerId, roomState, send]);

  const performAction = useCallback(
    (action: PlayerAction) => {
      if (!roomState) return;
      send({
        type: 'turn:action',
        code: roomState.code,
        playerId,
        action,
      });
    },
    [playerId, roomState, send]
  );

  const nextRound = useCallback(() => {
    if (!roomState) return;
    send({
      type: 'round:next',
      code: roomState.code,
      playerId,
    });
  }, [playerId, roomState, send]);

  const rebuy = useCallback(
    (amount?: number) => {
      if (!roomState) return;
      send({
        type: 'player:rebuy',
        code: roomState.code,
        playerId,
        amount,
      });
    },
    [playerId, roomState, send]
  );

  return {
    playerId,
    transportMode,
    roomState,
    error,
    clearError: () => setError(null),
    connecting,
    connected,
    joining,
    requestRoomPreview,
    createRoom,
    joinRoom,
    leaveRoom,
    updateBalance,
    setBet,
    setSideBets,
    rebet,
    confirmBet,
    dealRound,
    decideInsurance,
    skipInsurance,
    performAction,
    nextRound,
    rebuy,
  };
}
