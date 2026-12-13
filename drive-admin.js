const SCOPE = 'https://www.googleapis.com/auth/drive.file';
let connection = null;
let connectionVersion = 0;

export function clearDriveConnection() {
  connection = null;
  connectionVersion++;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(fail, 12000);
    function fail() {
      clearTimeout(timer);
      script.remove();
      reject(new Error('구글 도구를 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.'));
    }
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = fail;
    script.src = src;
    document.head.append(script);
  });
}

async function loadPicker() {
  if (window.google?.picker) return;
  if (!window.gapi) await loadScript('https://apis.google.com/js/api.js');
  await new Promise((resolve, reject) => gapi.load('picker', {
    callback: resolve,
    onerror: () => reject(new Error('구글 파일 선택창을 열지 못했어요.')),
    timeout: 12000,
    ontimeout: () => reject(new Error('구글 파일 선택창을 열지 못했어요.')),
  }));
}

function signIn(clientId) {
  return new Promise((resolve, reject) => {
    const oauth = google.accounts.oauth2;
    const client = oauth.initTokenClient({
      client_id: clientId, scope: SCOPE, include_granted_scopes: false,
      callback: (response) => {
        if (!response.access_token || !oauth.hasGrantedAllScopes(response, SCOPE)) {
          reject(new Error('선택한 드라이브 파일을 관리할 권한이 필요해요.'));
          return;
        }
        const seconds = Number(response.expires_in) || 0;
        resolve({ token: response.access_token, expiresAt: Date.now() + seconds * 1000 });
      },
      error_callback: (error) => {
        if (error.type === 'popup_closed') resolve(null);
        else reject(new Error('구글 로그인 창을 열지 못했어요. 팝업 허용 후 다시 눌러 주세요.'));
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
}

async function authorize(settings) {
  if (!window.google?.accounts?.oauth2) await loadScript('https://accounts.google.com/gsi/client');
  const dialog = document.createElement('dialog');
  dialog.className = 'drive-connect';
  dialog.innerHTML = '<form method="dialog"><strong>구글 드라이브 연결</strong><p></p><div><button class="btn" value="cancel">취소</button><button class="btn primary" value="connect">구글 계정 선택</button></div></form>';
  dialog.querySelector('p').textContent = '이 탭에서 드라이브 원본을 관리할 계정을 연결해 주세요.';
  document.body.append(dialog);
  return new Promise((resolve, reject) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (dialog.returnValue !== 'connect') resolve(null);
    }, { once: true });
    dialog.querySelector('[value="connect"]').addEventListener('click', (event) => {
      event.preventDefault();
      dialog.close('connect');
      signIn(settings.clientId).then(resolve, reject);
    }, { once: true });
    dialog.showModal();
  });
}

function selectFile(settings, token, folder) {
  const picker = google.picker;
  return new Promise((resolve) => {
    const view = new picker.DocsView(picker.ViewId.VIDEO).setMode(picker.DocsViewMode.LIST);
    if (folder) view.setParent(folder);
    new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(settings.pickerKey)
      .setAppId(settings.projectNumber)
      .setOrigin(location.origin)
      .setLocale('ko')
      .setCallback((data) => {
        const action = data[picker.Response.ACTION];
        if (action === picker.Action.PICKED) resolve(data[picker.Response.DOCUMENTS][0][picker.Document.ID]);
        if (action === picker.Action.CANCEL) resolve(null);
      }).build().setVisible(true);
  });
}

export async function openDriveOriginal(settings, { id, folder }) {
  const version = connectionVersion;
  const current = connection?.expiresAt > Date.now() + 30000 ? connection : await authorize(settings);
  if (!current || version !== connectionVersion) return null;
  connection = current;
  const { token } = current;
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`);
  url.search = new URLSearchParams({ supportsAllDrives: 'true', fields: 'id,name,trashed,capabilities(canRename,canTrash)' });
  const request = async (changes) => {
    if (version !== connectionVersion) throw new Error('드라이브 연결이 종료됐어요.');
    const response = await fetch(url, {
      method: changes ? 'PATCH' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(changes ? { 'Content-Type': 'application/json' } : {}) },
      body: changes ? JSON.stringify(changes) : undefined,
    });
    if (response.status === 401) {
      if (connection === current) clearDriveConnection();
      throw new Error('구글 연결이 만료됐어요. 다시 눌러 주세요.');
    }
    if (response.status === 403 || response.status === 404) {
      throw Object.assign(new Error('선택한 계정에 이 파일을 관리할 권한이 없어요.'), { status: response.status });
    }
    if (!response.ok) throw new Error(`드라이브 작업을 완료하지 못했어요 (${response.status}).`);
    return response.json();
  };
  let file;
  try {
    file = await request();
  } catch (error) {
    if (![403, 404].includes(error.status)) throw error;
    await loadPicker();
    if (version !== connectionVersion) return null;
    const selected = await selectFile(settings, token, folder);
    if (!selected || version !== connectionVersion) return null;
    if (selected !== id) throw new Error('이 자료와 다른 파일을 골랐어요. 같은 원본을 선택해 주세요.');
    file = await request();
  }
  return { file, rename: (name) => request({ name }), trash: () => request({ trashed: true }) };
}
