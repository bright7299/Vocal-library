// ─────────────────────────────────────────────────────────────
// 서재 설정 파일
// 아래 두 칸을 비워 두면 '데모 모드'로 열려요(이 브라우저에만 임시 저장).
// Supabase 정보를 넣으면 실제 서재로 동작해요. 자세한 방법은 README.md 참고.
// ─────────────────────────────────────────────────────────────

// Supabase 프로젝트 주소. 예: 'https://abcdefghijkl.supabase.co'
export const SUPABASE_URL = 'https://qqwawhvvligwuendyoci.supabase.co';

// Publishable key(sb_publishable_로 시작) 또는 anon public key.
// ※ secret key / service_role key는 절대 넣지 마세요.
export const SUPABASE_KEY = 'sb_publishable_t12WzCjtku-dN3ijbcqsnA_s1iZ7H78';

// ── 구글 드라이브 폴더 연동 (선택) ──
// 이 폴더에 영상을 올리면 사이트에 자동으로 보이고 바로 재생돼요. 두 칸 중 하나라도 비우면 꺼져요.
// 폴더는 '링크가 있는 모든 사용자(뷰어)'로 공유해 주세요. 방법은 README.md 참고.
// API 키: Google Cloud에서 만든 키. 반드시 '웹사이트 제한(bright7299.github.io)'과 'Google Drive API만'으로 제한해요.
export const DRIVE_API_KEY = 'AIzaSyB5l7DMULIhF-540b9k2Vij82Nk5XZ1S5U';
// 폴더 주소를 그대로 붙여 넣어도 돼요. 예: 'https://drive.google.com/drive/folders/1AbC…'
export const DRIVE_FOLDER = 'https://drive.google.com/drive/folders/1uB-VQlpdK9Qn-jKuLRqvPDu5OF0BK80x';

// ── 관리 바로가기 (관리자가 로그인하면 사이트 이름 옆에 보여요) ──
// ※ 화면에서만 숨겨요. 이 파일은 공개라 주소 자체는 누구나 볼 수 있지만, 각 서비스는 로그인해야 관리할 수 있어요.
export const ADMIN_LINKS = [
  { label: 'GitHub 저장소', icon: 'code', url: 'https://github.com/bright7299/Vocal-library' },
  { label: 'Supabase', icon: 'db', url: 'https://supabase.com/dashboard/project/qqwawhvvligwuendyoci' },
  { label: '구글 드라이브 폴더', icon: 'folder', url: 'https://drive.google.com/drive/folders/1uB-VQlpdK9Qn-jKuLRqvPDu5OF0BK80x' },
  { label: 'Google Cloud (API 키)', icon: 'key', url: 'https://console.cloud.google.com/apis/credentials' },
];

// 드라이브 원본 관리용 공개 설정. 기존 목록 조회 API 키와 별개예요.
export const DRIVE_ADMIN = { clientId: '971899337723-hvv7s2vf5dnbimns770hmth57i8v2dpl.apps.googleusercontent.com', projectNumber: '971899337723', pickerKey: 'AIzaSyCZdPPyFUEfxzpoWW0u2mP-OaxrBbYwgYI' };

// 사이트 이름
export const SITE_TITLE = '형빈 저장소';
