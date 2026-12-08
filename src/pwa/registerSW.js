/**
 * Registro de Service Worker, gestión del botón nativo de instalación PWA
 * (`beforeinstallprompt`) e indicador de modo offline para uso en pabellón.
 */
export function initPWA({ installBtn, onNotify } = {}) {
  let deferredPrompt = null;

  const notify = (msg) => {
    if (typeof onNotify === 'function') onNotify(msg);
  };

  // 1. Registro del Service Worker con ruta relativa compatible con GitHub Pages
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let hasReloadedForUpdate = false;

    // Si ya había una versión anterior y entra una nueva, recargar automáticamente una sola vez
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || hasReloadedForUpdate) return;
      hasReloadedForUpdate = true;
      window.location.reload();
    });

    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });

        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              notify('Actualizando a la nueva versión...');
              worker.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      } catch (err) {
        console.warn('[PWA] No se pudo registrar el Service Worker:', err);
      }
    });
  }

  // 2. Prompt de instalación nativo (Android, ChromeOS, Desktop)
  if (installBtn) {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      installBtn.hidden = false;
    });

    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.hidden = true;
      if (outcome === 'accepted') {
        notify('Pizarra Futsal instalada en tu dispositivo');
      }
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      installBtn.hidden = true;
      notify('Aplicación instalada · Disponible sin conexión');
    });
  }

  // 3. Feedback de conectividad (útil en pabellones sin cobertura)
  window.addEventListener('offline', () => {
    notify('Modo sin conexión activo · Tus jugadas se guardan localmente');
  });
  window.addEventListener('online', () => {
    notify('Conexión restablecida');
  });
}
