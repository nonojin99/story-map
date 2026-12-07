# 스토리 지도 (story-map)

지도 위 **장수 말**이 직접 걸어 다니며 역사 이야기를 보여 주는 웹 지도 게임. 중학생 눈높이에 맞춘 탭 진행형이에요.

- 플레이: https://nonojin99.github.io/story-map/ (회차는 주소 끝 `#sg-01` 처럼 지정)
- 원작: [textbook_cards](https://github.com/nonojin99/textbook_cards) 삼국지 카드뉴스

## 구조

```
index.html               화면 틀
engine/engine.js         재생 엔진 (지도·말·카메라·대사·퀴즈)
engine/style.css
data/maps/han.json       후한 13주 지도 (군 단위 셀, 대략적 범위)
data/characters.json     인물(초상·세력) 목록
data/episodes/sg-01.json 회차 대본
portraits/*.webp         얼굴 말 이미지 (카드뉴스 그림에서 오림)
tools/build_geo.py       지도 생성 스크립트 (Natural Earth + 군 치소 좌표 보로노이)
```

새 회차는 **대본 JSON을 추가**하고 `data/episodes/index.json` 목록에 한 줄(`id`·`series`·`title`·`when`·`season`) 넣으면 돼요. 메뉴는 `season`별로 묶여요. 엔진은 그대로.
화면 위 **회차 ☰** 버튼으로 목록이 열리고, 회차 끝 버튼은 목록의 다음 회차로 이어져요.

## 대본 형식

`beats`의 항목 하나가 **탭 한 번**이고, `do` 안의 동작을 순서대로 실행해요.

| 동작 | 예시 | 설명 |
|---|---|---|
| `scene` | `{"scene":[2,"조정의 반격","184년 3월"],"card":["장면 2","조정의 반격","184년 3월"]}` | 상단 제목 + 장면 카드 |
| `cam` | `{"cam":"julu","dy":-10,"w":330,"wait":true}` | 카메라 이동 (w가 작을수록 확대) |
| `spawn` | `{"spawn":"r0","char":"rebel","at":"linzi","pips":2,"claim":{"f":"yellow","r":54}}` | 말 등장 (claim: 주변 땅 칠하기, side: 이 회차에서의 세력) |
| `walk` | `{"walk":"lu","to":{"place":"guangzong","dx":-12},"ms":1800}` | 말 이동 |
| `say` | `{"say":"liubei","text":"…","tip":"…","chip":"소설 장면"}` | 대사 (`narr` = 해설) |
| `paint` | `{"paint":"han","near":"changshe","r":58,"zhou":["yu"]}` | 땅 색 바꾸기 |
| `quiz` | `{"quiz":"질문","opts":["…"],"a":1,"explain":"…"}` | 맞혀 보기 |
| `par` | `{"par":[동작, 동작]}` | 동시에 실행 |
| `side` | `{"side":"lb","v":"dong"}` | 말의 세력(테두리 색) 바꾸기 — 편을 옮길 때 |
| `hide` | `{"hide":"cg"}` | 말 치우기(퇴장) |
| `rename` | `{"rename":"cl","v":"헌제"}` | 말 이름표 바꾸기 |
| 기타 | `wait` `bang` `focus` `pips` `countdown` `fall` `burst` `fire`/`unfire` `size` | |

좌표는 장소 키(`"luoyang"`), `{"place":키,"dx","dy"}`, `{"tok":말id,"dx","dy"}`, `[x,y]` 중 하나.

## 로컬 실행

`fetch`를 쓰므로 파일을 직접 열면 안 되고 서버가 필요해요: `python -m http.server` → http://localhost:8000

## 릴스 영상 만들기

```
node tools/reel.mjs sg-01        # → out/sg-01-reel.mp4 (1080×1920, 30fps) + out/sg-01-reel-cover.jpg
```

- 회차를 녹화 모드(`index.html?rec=1#sg-01`)로 열어 탭 없이 재생하고, 가상 시계로 한 프레임씩 찍어 MP4로 묶어요. 필요: Edge·python·ffmpeg.
- 대본에서 `"reel": true`를 단 비트만 보여 주고, 나머지 비트는 화면 상태(말 위치·땅 색)만 맞춘 채 건너뛰어요. 표시가 하나도 없으면 전부 재생(`?rec=all`도 전부).
- 대사는 글자 수에 맞춰 머물고, 퀴즈는 3초 세고 정답을 보여 줘요. 회차에 `"reelEnd": [작은 글, 제목, 아래 글]`이 있으면 마지막에 다음 화 카드를 띄워요.
- 목소리 없이 자막(대사창)만 들어가요. 음악은 인스타 앱에서 얹는 걸 전제로 해요. `out/`은 git에 올리지 않아요.

