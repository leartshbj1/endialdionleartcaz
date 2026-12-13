import { useEffect, useRef } from 'react';
import { BlackjackTable } from './components/BlackjackTable';
import { LobbyScreen } from './components/LobbyScreen';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PWAInstallTutorial } from './components/PWAInstallTutorial';
import { useBlackjackSocket } from './hooks/useBlackjackSocket';

export default function App() {
  const {
    playerId,
    roomState,
    error,
    clearError,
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
  } = useBlackjackSocket();

  const params =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const initialRoomCode = params.get('room');
  const autostart = params.get('autostart') === '1';

  const autostartFiredRef = useRef(false);

  useEffect(() => {
    document.body.dataset.state = roomState ? 'playing' : 'title';
  }, [roomState]);

  useEffect(() => {
    if (roomState && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.get('room') !== roomState.code) {
        url.searchParams.set('room', roomState.code);
        url.searchParams.delete('autostart');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, [roomState]);

  useEffect(() => {
    if (autostart && connected && !roomState && !autostartFiredRef.current) {
      autostartFiredRef.current = true;
      createRoom(
        'Leart',
        {
          startingBalance: 1000,
          minBet: 25,
          maxPlayers: 3,
          deckCount: 6,
        },
        1000
      );
    }
  }, [autostart, connected, roomState, createRoom]);

  const handleLeave = () => {
    leaveRoom();
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
  };

  return (
    <>
      <PWAInstallTutorial />
      <OfflineIndicator />
      {roomState ? (
        <BlackjackTable
          room={roomState}
          playerId={playerId}
          error={error}
          onClearError={clearError}
          onLeave={handleLeave}
          onUpdateBalance={updateBalance}
          onSetBet={setBet}
          onConfirmBet={confirmBet}
          onDealRound={dealRound}
          onAction={performAction}
          onNextRound={nextRound}
          onRebuy={rebuy}
        />
      ) : (
        <LobbyScreen
          initialRoomCode={initialRoomCode}
          connected={connected}
          error={error}
          onClearError={clearError}
          onCreateRoom={createRoom}
          onJoinRoom={joinRoom}
        />
      )}
    </>
  );
}
