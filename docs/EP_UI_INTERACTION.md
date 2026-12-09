# EP_apps UI 상호작용·스타일·모션

사내 업무 UI는 `@/shared/components/ui` 프리미티브를 우선 사용한다. Capability·페이지에서 버튼/인풋/셀렉트 스타일을 로컬로 복제하지 않는다.

관련 코드: `src/shared/components/ui/`  
에이전트 규칙: `.cursor/rules/ep-ui-interaction.mdc`

---

## 0. 데스크탑 우선

기본 레이아웃·밀도·네비는 **≥1024px 업무 PC**에 맞춘다. 좁은 폭은 깨지지 않게만 유지하고, 모바일 전용 크롬은 신규·재도입하지 않는다.

| 규칙 | 내용 |
|------|------|
| 기본 작업면 | `WorkAppShell` 사이드 내비 + 테이블/멀티컬럼 (`WorkPageFrame` + `PageHeader`) |
| 목록 | `@/shared/components/ui`의 `ResponsiveTable` (가로 스크롤 테이블). 모바일 카드 목록을 주 UI로 쓰지 않는다 |
| 거터 | `workPageSpacing.ts`의 `WORK_PAGE_*`만 사용. `DENSITY.pagePad`로 업무 화면 패딩을 두지 않는다 |
| 금지 | BottomNav / MobileBottomDock, 신규 `md:hidden`/`lg:hidden` 카드 주 UI, 커스텀 `fixed inset-0`, raw `<button>` / 스타일드 `<input>` |
| 셸 | 글로벌 사이드바·`ModuleSidebar` 미사용. 앱 내부만 `WorkAppShell` 상시 사이드바 |

도메인 예외(서명·캘린더·간트)는 §4. 주변 크롬만 이 절을 따른다.

---

## 1. 컨트롤 매핑

| 역할 | 컴포넌트 |
|------|----------|
| CTA / 생성·저장·확정 | `Button` `primary` + `isLoading` (브랜드 indigo — `className`으로 색 덮어쓰기 금지) |
| 승인·재개 등 긍정 확정 | `Button` `success` + `isLoading` |
| 조회·필터·모달 열기·부가 | `Button` `outline` (화이트 + slate 테두리) |
| 취소 · 텍스트 보조 | `outline` \| `ghost` |
| 행 안 보조 액션 (연한 색) | `Button` `soft` + `tone` (`brand`·`neutral`·`success`·`warning`·`danger`·`info`) |
| 행 안 삭제 아이콘 · 호버 때만 위험 색 | `IconButton` / `Button` `ghost` + `tone="danger"` (tone 없는 ghost 는 기본 회색) |
| 의미 색 테두리 (예: 반려·주의 보조) | `Button` `outline` + `tone` (tone 없는 outline 은 기본 slate) |
| 다크 CTA · 의미 색 단색 (예: 경고 확정) | `Button` `solid` + `tone` (`neutral` = slate-900 다크, `warning` = amber 단색 …; brand 는 `primary` 와 동일) |
| 문장 안 텍스트 액션 (전체 선택·약관·다시 쓰기) | `Button` `link` + `tone` + `size="inline"` (높이·패딩 없음 — 필요하면 `className`으로 `min-h-[44px]`) |
| 모듈 색 CTA (teal·cyan 등 모듈 액센트) | `Button` + `tone="module"` (화면/모듈 스코프의 액센트: `ModuleAppShell` 의 `data-accent`=모듈 테마, 또는 컨테이너에 `accentScope('teal')`) · 한 버튼만이면 `accent="cyan"` (tone 생략 시 module). `ToggleButton`·`IconButton`·`SelectableCard` 도 같은 `tone`/`accent`. 색 클래스(`bg-teal-600`)로 덮어쓰기 금지 |
| 색 배경(배너·그라디언트) 위 버튼 | `Button` `inverse`(흰 버튼) \| `translucent`(반투명 흰) · 밀집 배너는 `size="xs"`(28px) |
| 공개 랜딩 히어로 CTA | `Button` `size="xl"`(56px, text-lg) |
| 붙은 버튼 묶음 (이전 · 오늘 · 다음) | `ButtonGroup` 안에 `IconButton`/`Button` `ghost` (모서리·구분선은 묶음이 담당) |
| 삭제 · 반려 · 위험 확정 | `destructive` |
| 상태 표시 (`마감됨` 등) | `Badge` — 클릭 가능 버튼과 구분. 상태용 rose/amber raw chip 금지 |
| 태그 칩 + × 제거 | `Badge` `onRemove` (`removeLabel` 기본 "<내용> 제거") |
| 여러 줄 선택 카드 · 목록 행 (아이콘+제목+설명, 사이드바·검색 결과) | `SelectableCard` — `appearance` card(테두리)·row(목록 행)·flush(모서리·최소 높이 없는 구분선 목록/스트립)·plain(안의 Card 를 감쌀 때), `selected` + `selectionMode` toggle(aria-pressed, 기본)·radio(+`SelectableCardGroup` 화살표 이동)·checkbox·current(aria-current, 내비)·none(강조만), `selectedStyle` soft·solid, `tone`/`accent`, `padding` none·sm·md·lg. 레이아웃(flex·gap)만 `className` |
| 원형 요일·짧은 글자 토글 | `ToggleButton` `appearance="circle"` (44px) |
| 색 견본 고르기 | `ColorSwatch` (`color` 데이터 값, `aria-label` 필수, aria-pressed) |
| 페이지 헤더 | `PageHeader` (`WorkspacePageHeader` 별칭) — 좌 제목+설명 / 우 `actions` |
| 아이콘만 | `IconButton` (`aria-label` 필수, `size` md 44px 기본 · sm 36px · xs 28px 표·툴바 밀집) |
| 텍스트 입력 | `Input` + `FormField` (`inputSize` xs 28px 표·행 안 숫자 · sm · md · lg, 아이콘·단위 글자는 `leftIcon`/`rightIcon`, 누를 수 있는 오른쪽 요소는 `rightSlot`, 값이 바뀐 셀 강조는 `highlight`, 레이아웃은 `wrapperClassName` · 고정 폭이면 `fullWidth={false}`) |
| 비밀번호 | `PasswordInput` (보기/숨기기 버튼 내장, `visible`/`onVisibleChange` 로 제어 가능) |
| select | `Select` (스타일드 native select, `selectSize` sm/md/lg = Input 높이) + `FormField` · 헤더·툴바 라벨 칩 안 필터는 `variant="ghost"`(테두리·배경 없음) |
| 체크박스 · 라디오 | `Checkbox` \| `Radio` \| `RadioGroup` (`label`·`description`, 라벨 없으면 `aria-label`, 모듈 색은 `accent`) |
| 탭 / 모드 | `SegmentedControl` \| `FilterTabs` (고정 옵션) · `ToggleButton` + `ToggleGroup` (아이콘·개수 등 자유 내용, `selected` → aria-pressed / role=tab 이면 aria-selected; `appearance` chip·segment·pill(회색 트랙 위 흰 알약)·underline(밑줄 탭)) · 앱 구간은 `WorkAppShell` 사이드 메뉴 |
| 검색 | `SearchField` |
| 최초 로딩 | `PageListSkeleton` \| `Skeleton` |
| refetch | `InlineBusy` |
| 빈 화면 | `EmptyState` \| `EmptyStateHero` |
| 오버레이 | 공용 `Modal` (커스텀 `fixed inset-0` 시트 신규 금지) |
| 패널 전환 페이드 | `ContentFadeIn` |
| 페이지 fetch 막대 | `PageProgressBar` |

### 예시

```tsx
import {
  Button,
  Checkbox,
  FormField,
  IconButton,
  Input,
  Select,
  ToggleButton,
  ToggleGroup,
  SelectableCard,
  SelectableCardGroup,
  ButtonGroup,
  PasswordInput,
  accentScope,
  ContentFadeIn,
  PageProgressBar,
} from '@/shared/components/ui';

<Button variant="primary" isLoading={busy} type="submit">저장</Button>

<FormField label="공개범위" htmlFor="vis">
  <Select id="vis" value={v} onChange={...}>
    <option value="PRIVATE">비공개</option>
  </Select>
</FormField>

<Checkbox label="로그인 유지" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
<IconButton aria-label="삭제" icon={<Trash2 className="w-4 h-4" />} size="sm" />
<Button variant="soft" tone="danger" size="sm">파손</Button>
<Button variant="solid" tone="neutral" size="sm">확인</Button>
<Button variant="link" size="inline" className="text-xs">전체 선택</Button>
<Button variant="solid" accent="cyan" size="sm">대여 등록</Button>
<div {...accentScope('teal')}><Button variant="solid" tone="module">점검 추가</Button></div>
<SelectableCardGroup aria-label="공개 범위" className="grid grid-cols-3 gap-2">
  <SelectableCard selectionMode="radio" selected={vis === 'PUBLIC'} onClick={() => setVis('PUBLIC')}>공개</SelectableCard>
</SelectableCardGroup>
<SelectableCard appearance="row" selectionMode="current" selected={tab === t} onClick={() => go(t)}>{label}</SelectableCard>
<ButtonGroup aria-label="날짜 이동"><IconButton aria-label="이전" icon={<ChevronLeft />} size="sm" /><Button variant="ghost" size="sm">오늘</Button></ButtonGroup>
<Select variant="ghost" selectSize="sm" aria-label="부서">…</Select>
<PasswordInput leftIcon={<Lock className="w-5 h-5" />} inputSize="lg" />
<ToggleGroup role="tablist" aria-label="보기">
  <ToggleButton role="tab" appearance="segment" selected={mode === 'table'} onClick={() => setMode('table')}>표</ToggleButton>
</ToggleGroup>

<PageProgressBar active={isFetching} />
<ContentFadeIn motionKey={panel}>{children}</ContentFadeIn>
```

---

## 2. 플레이스홀더 · 호버

- **placeholder**: 짧은 안내만 (`이름·초성`, `사유를 입력하세요`). 예문·업무 규칙은 `FormField hint` 또는 상단 안내 박스.
- **호버**: 클릭 가능 컨트롤에만. 읽기 전용 텍스트·배지·잠금 라벨에 hover 장식 금지. 호버 스타일은 프리미티브에 맡긴다.

---

## 3. 모션 (허용 / 금지)

화면마다 커스텀 `@keyframes` 를 만들지 않는다. 아래 표만 사용한다.

| 이펙트 | 용도 | 구현 |
|--------|------|------|
| 모달·시트 진입 | 오버레이 | `Modal` (`fade-in` + 모바일 `slide-in-from-bottom` / 데스크탑 `zoom-in-95`) |
| 패널 콘텐츠 페이드 | 탭 전환 직후 본문 | `ContentFadeIn` (`uiMotion.CONTENT_FADE`, `motionKey`로 리마운트) |
| 스켈레톤 → 데이터 | 목록 첫 로드 완료 | 스켈레톤 제거 후 `ContentFadeIn` 1회 |
| 페이지 상단 프로그레스 | 라우트·허브 fetch | `PageProgressBar` |
| 진행률 채움 | KPI·진척 바 | `uiMotion.PROGRESS_WIDTH` |
| 칩/세그먼트 눌림 | 탭·필터 | `active:scale-[0.98]` (`SegmentedControl` / `FilterTabs` 내장) |
| 아코디언 셰브론 | 접기/펼치기 | `transition-transform` + `rotate-180` |
| 저장 성공 스낵 | 설정 저장 등 | 기존 토스트·스낵 fade/slide |
| Empty hero 스태거 | 빈 상태 | `EmptyStateHero` |

**금지**: glow / blur 장식 / 펄스 CTA / 무한 bounce / purple 테마·다층 그림자 / 목록 행마다 stagger / `prefers-reduced-motion: reduce` 무시.

`ContentFadeIn`·`PageProgressBar`는 reduced-motion 시 애니메이션을 끈다.

---

## 4. 예외

간트·캘린더 드래그 핸들, 서명 패드, 지도 등 도메인 특화 인터랙션은 예외. **주변 크롬**(툴바·모달 푸터·검색)만 이 문서를 따른다.

남은 부채는 0 이다(2026-12 기준). 남겨 두기로 한 raw 패턴(§4 셀, 메뉴 역할 버튼, 외부 브랜드 색, 사용자 데이터 색, 다크 콘솔 등)은 `scripts/ui-consistency-exceptions.json` 에 파일·규칙·사유별 개수로 기록한다. `check:ui-consistency` 가 "의도된 예외"와 "남은 부채"를 나눠 출력하며, 예외가 실제보다 많으면 실패한다.

---

## 5. 마이그레이션 원칙

1. 신규 TSX: raw `<button>` / 스타일드 `<input>` 추가 금지.
2. 기존 파일 수정 시: 닿는 컨트롤부터 프리미티브로 교체.
3. Select 라이브러리 신규 도입 없음 — native 기반 공용 `Select`.
4. **CI 가드**: `npm run check:ui-consistency`(CI quality 잡 / `check:all`)가 `src/shared/components/ui` 밖에서 raw `<button>`, 텍스트형 `<input>`, `fixed inset-0`, `alert`/`confirm`/`prompt`, `.tsx` 인라인 hex, raw `<select>`, checkbox/radio `<input>`이 **파일별 기준치**(`scripts/ui-consistency-baseline.json`)보다 늘어나면 실패한다. 줄였다면 `npm run check:ui-consistency -- --update`로 기준치를 낮춘다.
