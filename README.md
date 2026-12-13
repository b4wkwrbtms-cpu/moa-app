# 대본 복사

유튜브 링크를 넣으면 영상 대본(자막)을 불러와 한 번에 복사하는 웹앱입니다.

- 주소: https://b4wkwrbtms-cpu.github.io/moa-app/
- `index.html` — 화면 (GitHub Pages로 배포)
- 자막을 받아 오는 서버 기능은 Supabase `kjy-game` 프로젝트의 Edge Function `yt-transcript`에 있습니다.

이 저장소에 있던 예전 모아앱 파일은 커밋 기록(8e88ca2)에 그대로 남아 있습니다.

## 마니또 쪽지함 (`manito/`)

- 주소: https://b4wkwrbtms-cpu.github.io/moa-app/manito/
- 받은 쪽지 코드로 가입·로그인, 익명 단체방, 1:1 비밀 대화, 편지, 웹 푸시 알림, 방장이 누르는 공개 버튼
- 서버: Supabase `kjy-game` 프로젝트의 `mn_` 테이블·함수와 Edge Function `mn-notify`
