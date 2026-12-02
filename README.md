# 미디어 서재 · 설치 안내

영상·사진·자료를 모아 두는 개인 서재 사이트예요. 모두 무료로 쓸 수 있어요.

- **사이트:** GitHub Pages (무료, 결제 수단 필요 없음)
- **자료·댓글·파일 저장:** Supabase 무료 요금제 (결제 수단 필요 없음)
- **편집:** 나(관리자)만 할 수 있어요.
- **보기·댓글:** 링크가 있으면 누구나, 로그인 없이 할 수 있어요.

## 파일 구성

| 파일 | 하는 일 |
|---|---|
| `index.html`, `style.css`, `app.js` | 사이트 본체 (고칠 필요 없음) |
| `config.js` | **Supabase 주소와 키를 넣는 곳** |
| `supabase.sql` | Supabase에 한 번 실행하는 설정 (관리자 이메일 넣기) |

---

## 1단계 · Supabase 만들기 (약 10분)

1. https://supabase.com 에 가입해요. GitHub 계정으로 가입하면 편해요.
2. **New project**를 눌러요.
   - Name: `library` 같은 아무 이름
   - Database Password: 아무 비밀번호(따로 적어 두기만 하면 돼요)
   - Region: **Northeast Asia (Seoul)**
   - Free 요금제 그대로 → **Create new project** → 1~2분 기다려요.
3. 왼쪽 메뉴 **SQL Editor** → **New query**를 눌러요.
4. `supabase.sql` 내용을 전부 복사해서 붙여 넣어요.
5. 맨 위 `'me@example.com'`을 **내가 로그인에 쓸 이메일**로 바꾸고 **Run**을 눌러요.
   - `Success. No rows returned`가 나오면 성공이에요.
6. 관리자 계정을 만들어요.
   - 왼쪽 **Authentication** → **Users** → **Add user** → **Create new user**
   - 5번에 적은 이메일과 사이트에서 쓸 비밀번호를 넣어요.
   - **Auto Confirm User**를 체크하고 만들어요.
7. 다른 사람이 계정을 만들지 못하게 막아요.
   - **Authentication** → **Sign In / Providers**(또는 Settings)
   - **Allow new users to sign up**을 끄고 저장해요.
8. 주소와 키를 복사해요.
   - 위쪽 **Connect** 버튼, 또는 **Project Settings → API Keys / Data API**에서 찾을 수 있어요.
   - **Project URL** (`https://xxxx.supabase.co`)
   - **Publishable key** (`sb_publishable_…`), 없으면 **anon public** 키
   - ⚠️ **secret / service_role 키는 절대 쓰지 마세요.**

## 2단계 · config.js 채우기

`config.js`를 메모장으로 열어 따옴표 안에 넣어요.

```js
export const SUPABASE_URL = 'https://xxxx.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_xxxxxxxx';
export const SITE_TITLE = '미디어 서재';
```

Publishable 키는 공개돼도 괜찮은 키예요. 편집 권한은 1단계의 관리자 설정이 지켜 줘요.

## 3단계 · GitHub Pages에 올리기 (약 5분)

1. https://github.com 에 가입해요.
2. 오른쪽 위 **+** → **New repository**를 눌러요.
   - Repository name: `library` (사이트 주소에 들어가요)
   - **Public** 선택 → **Create repository**
3. 화면의 **uploading an existing file** 링크를 눌러요.
4. 파일 6개(`index.html`, `style.css`, `app.js`, `config.js`, `supabase.sql`, `README.md`)를 끌어다 놓고 **Commit changes**를 눌러요.
5. 저장소의 **Settings** → 왼쪽 **Pages**로 가요.
   - Source: **Deploy from a branch**
   - Branch: **main**, 폴더 **/ (root)** → **Save**
6. 1~2분 뒤 같은 화면 위쪽에 사이트 주소가 나와요: `https://내아이디.github.io/library/`

## 4단계 · 사용하기

1. 사이트 맨 아래 **관리자**를 눌러 로그인해요.
2. **+ 자료 추가**를 누르거나 파일을 화면에 끌어다 놓아요.
3. 사이트 주소를 다른 사람에게 보내요. 자료 하나만 보내려면 자료 창의 **링크 복사**를 쓰면 돼요.

---

## 영상 올리는 방법

| 방법 | 서재 안에서 바로 재생 | 용량 |
|---|---|---|
| **유튜브 '일부 공개'** 주소 붙여 넣기 (추천) | ✓ | 제한 없음, 썸네일·제목 자동 |
| **구글 드라이브** 주소 붙여 넣기 | ✓ | 드라이브 15GB 안에서 |
| 영상 파일 직접 올리기 | ✓ | 파일당 50MB, 전체 1GB |

- 유튜브 **'비공개'** 영상은 다른 사람에게 재생되지 않아요. 반드시 **'일부 공개'**로 올려요.
- 구글 드라이브는 파일 **공유 → 일반 액세스 → 링크가 있는 모든 사용자**로 바꾼 뒤 링크를 복사해요.
- 드라이브에 막 올린 영상은 처리 중이라 몇 분 동안 재생이 안 될 수 있어요.

## 알아 둘 점

- **무료 한도(Supabase Free):** DB 500MB, 파일 저장 1GB, 파일 하나 50MB.
- **일시정지:** 일주일 정도 아무도 사이트를 열지 않으면 Supabase 프로젝트가 일시정지될 수 있어요. 대시보드에서 **Restore**를 누르면 다시 켜져요.
- **댓글 관리:** 누구나 로그인 없이 댓글을 쓸 수 있어요. 관리자는 모든 댓글을 지울 수 있고, 쓴 사람은 같은 브라우저에서 자기 댓글을 지울 수 있어요.
- **사이트 수정:** 파일을 고친 뒤 GitHub 저장소에 같은 이름으로 다시 올리면 1~2분 뒤 반영돼요.
- **데모 모드:** `config.js`가 비어 있으면 '데모 모드'로 열려요. 이때 자료는 그 브라우저에만 임시로 저장돼요.
