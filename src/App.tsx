import { useEffect, useRef, useState } from 'react';
import { BlackjackTable } from './components/BlackjackTable';
import { LobbyScreen } from './components/LobbyScreen';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PWAInstallTutorial } from './components/PWAInstallTutorial';
import { UserMenuModal } from './components/UserMenuModal';
import { FirebaseAuthProvider } from './contexts/FirebaseAuthContext';
import { useBlackjackSocket } from './hooks/useBlackjackSocket';

function Salon21App() {
  const {
    playerId,
    roomState,
    error,
    clearError,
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
  } = useBlackjackSocket();

  const [userMenuOpen, setUserMenuOpen] = useState(false);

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
          dealerRule: 'S17',
          allowSideBets: true,
          allowInsurance: true,
          allowSurrender: true,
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
      <UserMenuModal
        open={userMenuOpen}
        onClose={() => setUserMenuOpen(false)}
      />
      {roomState ? (
        <BlackjackTable
          room={roomState}
          playerId={playerId}
          error={error}
          onClearError={clearError}
          onOpenUserMenu={() => setUserMenuOpen(true)}
          onLeave={handleLeave}
          onUpdateBalance={updateBalance}
          onSetBet={setBet}
          onSetSideBets={setSideBets}
          onRebet={rebet}
          onConfirmBet={confirmBet}
          onDealRound={dealRound}
          onDecideInsurance={decideInsurance}
          onSkipInsurance={skipInsurance}
          onAction={performAction}
          onNextRound={nextRound}
          onRebuy={rebuy}
        />
      ) : (
        <LobbyScreen
          initialRoomCode={initialRoomCode}
          connected={connected}
          joining={joining}
          error={error}
          onClearError={clearError}
          onOpenUserMenu={() => setUserMenuOpen(true)}
          onPreviewRoom={requestRoomPreview}
          onCreateRoom={createRoom}
          onJoinRoom={joinRoom}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <FirebaseAuthProvider>
      <Salon21App />
    </FirebaseAuthProvider>
  );
}
