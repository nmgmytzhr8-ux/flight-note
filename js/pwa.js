(() => {
  const offlineNotice = document.querySelector('#pwa-offline');
  function showConnectionStatus() {
    offlineNotice.hidden = navigator.onLine;
  }
  window.addEventListener('online', showConnectionStatus);
  window.addEventListener('offline', showConnectionStatus);
  showConnectionStatus();

  if (!('serviceWorker' in navigator)) return;

  const notice = document.querySelector('#pwa-update');
  const worker = navigator.serviceWorker;

  function showUpdate() {
    notice.hidden = false;
    notice.textContent = '새 버전이 준비되었습니다. 작성 중인 기록을 저장한 뒤 FLIGHT NOTE 탭과 앱 창을 모두 닫았다가 다시 열면 적용됩니다.';
  }

  async function register() {
    // Keep the same worker URL across releases so existing installations update.
    const registration = await worker.register('./sw.js', { updateViaCache: 'none' });
    function checkWaiting() {
      if (registration.waiting && worker.controller) showUpdate();
    }
    function watchInstallation() {
      registration.installing?.addEventListener('statechange', checkWaiting);
    }
    registration.addEventListener('updatefound', watchInstallation);
    watchInstallation();
    checkWaiting();

    function checkForUpdate() {
      if (navigator.onLine) registration.update().catch(() => {});
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkForUpdate();
    });
    window.addEventListener('online', checkForUpdate);
  }

  register().catch(error => console.warn('FLIGHT NOTE 오프라인 준비 실패:', error));
})();
