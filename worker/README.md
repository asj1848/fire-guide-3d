# 웹 링크용 AI 서버 (Cloudflare Workers)

GitHub Pages 링크는 화면만 있고 서버가 없어서 Claude를 부를 수 없습니다.
이 폴더의 작은 서버를 Cloudflare(무료)에 올리면, 링크에서도 도면 AI 분석(주제 D)과 3D 관제의 AI 안내가 동작합니다.

- Claude 키는 **Cloudflare의 비밀 값**에만 두고, 화면(브라우저)이나 GitHub에는 절대 넣지 않습니다.
- 서버 코드는 로컬 서버와 같은 `claude.js`를 씁니다(배포 스크립트가 복사).

## 한 번만 하는 설정 (약 10분)

1. **Claude 키 만들기** — https://console.anthropic.com → API Keys → Create Key. 만든 키는 바로 다음 단계에만 붙여 넣고 어디에도 적어 두지 마세요.
   - 같은 화면의 **Limits(사용 한도)** 에서 월 사용 한도를 낮게(예: 1만 원어치) 걸어 두세요. 링크는 누구나 열 수 있어서, 한도가 마지막 안전장치입니다.
2. **Cloudflare 가입** — https://dash.cloudflare.com (무료 플랜).
3. **Worker 만들기** — 왼쪽 메뉴 *Workers 및 Pages* → *만들기* → *Git 저장소 가져오기(Import a repository)* → GitHub 연결 → `asj1848/fire-guide-3d` 선택.
   - 프로젝트 이름: `fire-guide-ai`
   - **루트 디렉터리(Root directory): `worker`**
   - 빌드 명령은 비워 두고, 배포 명령은 기본값(`npx wrangler deploy`) 그대로 → *배포*.
4. **키 넣기** — 만들어진 Worker → *설정* → *변수 및 비밀* → *추가* → 종류 **비밀(Secret)**, 이름 `CLAUDE_API_KEY`, 값에 1번 키 → 저장 후 다시 배포.
5. **주소 확인** — Worker 화면의 주소(예: `https://fire-guide-ai.아이디.workers.dev`)를 열었을 때 `{"ok":true,"ai":true}` 가 보이면 성공.
6. 이 주소를 Claude에게 알려 주면 `artifact/ai-server.txt` 에 적고 웹 링크를 다시 배포합니다.

## 안전장치

- 허용한 주소(`https://asj1848.github.io`, 로컬 `http://localhost:3210`)에서 연 화면만 AI를 부를 수 있습니다(`wrangler.toml`의 `ALLOWED_ORIGINS`).
- 같은 사람(IP)은 1분에 10번까지만 부를 수 있습니다(`ratelimits`).
- 그래도 링크가 퍼지면 요금이 나갈 수 있으니 1번의 **사용 한도**를 꼭 거세요. 시연이 끝나면 Console에서 키를 지우면 바로 멈춥니다.
- 잠깐 끄고 싶으면 Worker 변수에 `AI` = `off` 를 넣으면 됩니다(화면은 예시 모드로 돌아감).
