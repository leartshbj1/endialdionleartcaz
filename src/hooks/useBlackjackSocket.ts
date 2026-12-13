import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientMessage,
  RoomSettings,
  RoomState,
  ServerMessage,
} from '../shared/types';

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

export function useBlackjackSocket() {
  const [playerId] = useState<string>(getOrCreatePlayerId);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [connected, setConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingMessagesRef = useRef<ClientMessage[]>([]);
  const lastRoomCredsRef = useRef<{
    code: string;
    playerName: string;
  } | null>(null);

  const flushQueue = useCallback((ws: WebSocket) => {
    while (
      pendingMessagesRef.current.length > 0 &&
      ws.readyState === WebSocket.OPEN
    ) {
      const next = pendingMessagesRef.current.shift();
      if (next) ws.send(JSON.stringify(next));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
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
        flushQueue(ws);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as ServerMessage;
          if (msg.type === 'room:state') {
            setRoomState(msg.state);
            setError(null);
            const me = msg.state.players.find((p) => p.id === playerId);
            if (me) {
              lastRoomCredsRef.current = {
                code: msg.state.code,
                playerName: me.name,
              };
            }
          } else if (msg.type === 'room:error') {
            setError(msg.message);
          } else if (msg.type === 'room:left') {
            lastRoomCredsRef.current = null;
            setRoomState(null);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setConnected(false);
        setConnecting(false);
        reconnectTimer = window.setTimeout(connect, 1200);
      };

      ws.onerror = () => {
        // Closed handler handles retry cleanly
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      wsRef.current?.close();
    };
  }, [flushQueue, playerId]);

  const send = useCallback((msg: ClientMessage) => {
    setError(null);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      pendingMessagesRef.current.push(msg);
    }
  }, []);

  const createRoom = useCallback(
    (
      playerName: string,
      settings: RoomSettings,
      customStartingBalance?: number
    ) => {
      send({
        type: 'room:create',
        playerId,
        playerName,
        settings,
        customStartingBalance,
      });
    },
    [playerId, send]
  );

  const joinRoom = useCallback(
    (code: string, playerName: string, customStartingBalance?: number) => {
      const normalized = code.trim().toUpperCase();
      lastRoomCredsRef.current = { code: normalized, playerName };
      send({
        type: 'room:join',
        code: normalized,
        playerId,
        playerName,
        customStartingBalance,
      });
    },
    [playerId, send]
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

  const performAction = useCallback(
    (action: 'hit' | 'stand' | 'double' | 'split') => {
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
    roomState,
    error,
    clearError: () => setError(null),
    connecting,
    connected,
    createRoom,
    joinRoom,
    leaveRoom,
    updateBalance,
    setBet,
    confirmBet,
    dealRound,
    performAction,
    nextRound,
    rebuy,
  };
}
