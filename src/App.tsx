import { useCallback, useState } from 'react';
import { soundFX } from './audio/soundEffects';
import { LobbyScreen } from './components/LobbyScreen';
import { MainMenu } from './components/MainMenu';
import { SplashScreen } from './components/SplashScreen';

interface ActiveRoom {
  code: string;
  uid: string;
}

export default function App() {
  const [splashDone, setSplashDone] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundFX.isEnabled());
  const [activeRoom, setActiveRoom] = useState<ActiveRoom | null>(null);
  const [menuNotice, setMenuNotice] = useState<string | null>(null);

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
    setActiveRoom({ code, uid });
  }, []);

  const handleExitToMenu = useCallback((notice?: string) => {
    setActiveRoom(null);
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
        <LobbyScreen
          roomCode={activeRoom.code}
          currentUid={activeRoom.uid}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onExitToMenu={handleExitToMenu}
        />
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
