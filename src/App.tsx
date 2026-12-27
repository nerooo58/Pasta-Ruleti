import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { musicPlayer } from './audio/musicPlayer';
import { soundFX } from './audio/soundEffects';
import { LobbyScreen } from './components/LobbyScreen';
import { MainMenu } from './components/MainMenu';
import { SplashScreen } from './components/SplashScreen';

const GameScreen = lazy(() =>
  import('./components/GameScreen').then((m) => ({ default: m.GameScreen })),
);

type ActiveView = 'lobby' | 'game';

interface ActiveRoom {
  code: string;
  uid: string;
  view: ActiveView;
}

export default function App() {
  const [splashDone, setSplashDone] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundFX.isEnabled());
  const [activeRoom, setActiveRoom] = useState<ActiveRoom | null>(null);
  const [menuNotice, setMenuNotice] = useState<string | null>(null);
  const [lobbyNotice, setLobbyNotice] = useState<string | null>(null);

  useEffect(() => {
    const unlockOnce = () => {
      musicPlayer.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce);
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  useEffect(() => {
    if (!splashDone) {
      musicPlayer.setTrack('none');
    } else if (activeRoom?.view === 'game') {
      musicPlayer.setTrack('game');
    } else {
      musicPlayer.setTrack('menu');
    }
  }, [splashDone, activeRoom?.view]);

  const handleSplashComplete = useCallback(() => {
    setSplashDone(true);
  }, []);

  const handleToggleSound = useCallback(() => {
    musicPlayer.unlock();
    setSoundEnabled((prev) => {
      const next = !prev;
      soundFX.setEnabled(next);
      return next;
    });
  }, []);

  const handleEnterLobby = useCallback((code: string, uid: string) => {
    setMenuNotice(null);
    setLobbyNotice(null);
    setActiveRoom({ code, uid, view: 'lobby' });
  }, []);

  const handleEnterGame = useCallback(() => {
    setLobbyNotice(null);
    setActiveRoom((prev) => (prev ? { ...prev, view: 'game' } : prev));
  }, []);

  const handleReturnToLobby = useCallback((notice?: string) => {
    setLobbyNotice(notice ?? null);
    setActiveRoom((prev) => (prev ? { ...prev, view: 'lobby' } : prev));
  }, []);

  const handleExitToMenu = useCallback((notice?: string) => {
    setActiveRoom(null);
    setLobbyNotice(null);
    if (notice) {
      setMenuNotice(notice);
    }
  }, []);

  const handleClearMenuNotice = useCallback(() => {
    setMenuNotice(null);
  }, []);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-black">
      {activeRoom ? (
        activeRoom.view === 'game' ? (
          <Suspense fallback={<div className="h-dvh w-screen bg-[#120A07]" />}>
            <GameScreen
              roomCode={activeRoom.code}
              currentUid={activeRoom.uid}
              soundEnabled={soundEnabled}
              onToggleSound={handleToggleSound}
              onReturnToLobby={handleReturnToLobby}
              onExitToMenu={handleExitToMenu}
            />
          </Suspense>
        ) : (
          <LobbyScreen
            roomCode={activeRoom.code}
            currentUid={activeRoom.uid}
            soundEnabled={soundEnabled}
            externalNotice={lobbyNotice}
            onToggleSound={handleToggleSound}
            onEnterGame={handleEnterGame}
            onExitToMenu={handleExitToMenu}
          />
        )
      ) : (
        <MainMenu
          isVisible={splashDone}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          externalNotice={menuNotice}
          onClearExternalNotice={handleClearMenuNotice}
          onEnterLobby={handleEnterLobby}
        />
      )}

      {!splashDone && <SplashScreen onComplete={handleSplashComplete} />}
    </div>
  );
}
