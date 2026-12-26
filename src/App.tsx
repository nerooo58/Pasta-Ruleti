import { useCallback, useState } from 'react';
import { soundFX } from './audio/soundEffects';
import { GameScreen } from './components/GameScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { MainMenu } from './components/MainMenu';
import { SplashScreen } from './components/SplashScreen';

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

  const handleSplashComplete = useCallback(() => {
    setSplashDone(true);
  }, []);

  const handleToggleSound = useCallback(() => {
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
          <GameScreen
            roomCode={activeRoom.code}
            currentUid={activeRoom.uid}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            onReturnToLobby={handleReturnToLobby}
            onExitToMenu={handleExitToMenu}
          />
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
