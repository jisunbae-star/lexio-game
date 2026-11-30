실행: Node.js 18 이상 설치 후 이 폴더에서 npm start 실행. http://localhost:3000 접속.
온라인: Node.js 웹 서비스 호스팅에 이 폴더를 배포하고 시작 명령 npm start 설정. 공개 주소를 친구에게 공유. 같은 서버 인스턴스를 사용해야 합니다.
외부 라이브러리 없음. 서버 메모리에 방을 저장하므로 재시작 시 초기화됩니다. 간이 렉시오 규칙 및 점수이며 공식 규칙 완전 재현은 아닙니다. 자동 재접속은 동일 브라우저에서 지원하며 강퇴 기능은 없습니다.

폴더 구성
- server.js        공통 서버 (방 만들기·입장·레디·채팅·나가기)
- games/lexio.js   렉시오 규칙 (분배·족보·점수·시간 초과·해 2 자동 정리)
- games/no-thanks.js   노 땡스 기본판 규칙 및 점수
- index.html       화면
- test/            규칙·서버 동작 확인용 테스트

게임 추가 방법
games/ 폴더에 lexio.js와 같은 모양(id, name, minPlayers, maxPlayers, start, act, tick, view, reset)의 파일을 만들고
server.js 위쪽 GAMES 목록에 한 줄 추가하면 방 만들기 화면의 게임 선택에 자동으로 나타납니다.
(화면 쪽 패 표시 등은 index.html에 게임별로 추가가 필요합니다.)

채팅
- 최대 50자, 0.7초 안에 연속 전송 불가
- 기록을 보관하지 않음: 접속 중인 사람에게 전달하는 동안(약 15초)만 서버 메모리에 있다가 지워집니다.

노 땡스
방을 만들 때 노 땡스를 선택하세요. 3~7명이 입장해 모두 레디하면 시작합니다. 첫 차례는 서버에서 무작위로 정합니다. 카드와 칩을 가져가거나, 칩 1개를 내고 같은 카드를 다음 사람에게 넘길 수 있습니다. 종료하면 카드 점수, 남은 칩, 최종 점수와 우승자를 확인할 수 있습니다. 모두 다시 레디하면 새 판이 열립니다.
AMIGO 기본판 규칙서: https://blog.amigo-spiele.de/content/ap/rule/02455-GB-AmigoRule.pdf

테스트
- node test/rules.test.js
- node test/sim.test.js
- node test/no-thanks.test.js
