import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (showIOSGuide && !dlg.open) {
      dlg.showModal();
    } else if (!showIOSGuide && dlg.open) {
      dlg.close();
    }
  }, [showIOSGuide]);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        aria-label="Instalar aplicativo no dispositivo"
        className="btn secondary small pwa-install-btn"
        id="pwaInstallBtn"
        title="Instalar aplicativo"
        type="button"
        onClick={() => void install()}
      >
        <Download aria-hidden="true" size={14} />
        <span className="pwa-install-label">Instalar</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          aria-label="Como instalar no iPhone ou iPad"
          className="btn secondary small pwa-install-btn"
          id="pwaInstallIOSBtn"
          title="Instalar no iOS"
          type="button"
          onClick={() => setShowIOSGuide(true)}
        >
          <Download aria-hidden="true" size={14} />
          <span className="pwa-install-label">Instalar</span>
        </button>

        <dialog
          ref={dialogRef}
          aria-labelledby="pwaIosDialogTitle"
          className="confirm-dialog"
          onCancel={(e) => {
            e.preventDefault();
            setShowIOSGuide(false);
          }}
          onClick={(e) => {
            if (e.target === dialogRef.current) setShowIOSGuide(false);
          }}
          onClose={() => {
            if (showIOSGuide) setShowIOSGuide(false);
          }}
        >
          <h2 id="pwaIosDialogTitle">Instalar no iPhone / iPad</h2>
          <p>
            1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
            <br />
            2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
          </p>
          <div className="confirm-actions">
            <button
              className="btn secondary"
              type="button"
              onClick={() => setShowIOSGuide(false)}
            >
              Fechar
            </button>
          </div>
        </dialog>
      </>
    );
  }

  return null;
}
