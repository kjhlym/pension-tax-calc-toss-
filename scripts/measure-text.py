#!/usr/bin/env python3
"""모바일 폭(360/390px)에서 제목·탭·버튼·금액이 잘리지 않는지 글자 폭으로 점검.

레이아웃 엔진 없이, CSS에서 계산한 글자 크기(clamp)와 실제 한글 폰트(Noto Sans CJK KR)의
글자 폭으로 '들어가는지'만 확인합니다. Pretendard/Apple SD Gothic Neo 와 폭이 비슷합니다.
"""
from PIL import ImageFont

FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
PAD = 14  # .wrap 좌우 패딩


def clamp(min_v, pref_vw, max_v, vw):
    return max(min_v, min(pref_vw / 100 * vw, max_v))


def width(text, size, bold=False):
    f = ImageFont.truetype(FONT, int(round(size * 4)))  # 4배로 재서 정밀도 확보
    w = f.getlength(text) / 4
    return w * (1.03 if bold else 1.0)  # 굵은 글씨는 살짝 넓게


def check(vw):
    content = vw - PAD * 2
    rows = []

    badge_w = width("2026", 11, bold=True) + 16
    title_size = clamp(15, 4.35, 19, vw)
    title = "💰 연말정산·연금 계산기"
    title_avail = content - badge_w - 10
    rows.append(("제목", title, title_size, title_avail, True))

    # 탭: 컨테이너 패딩 4*2, gap 4, 각 버튼 패딩 4*2
    tab_w = (content - 8 - 4) / 2 - 8
    tab_size = clamp(12, 3.55, 14, vw)
    rows.append(("탭1 '연말정산 환급'", "연말정산 환급", tab_size, tab_w, True))
    rows.append(("탭2 '실수령 연금'", "실수령 연금", tab_size, tab_w, True))

    # 요약 카드: 카드 패딩 15*2
    card_inner = content - 30
    amount_size = clamp(25, 8, 33, vw)
    for label, text in [
        ("환급액 1,794,375원", "1,794,375원"),
        ("환급액(큰 수) 12,345,678원", "12,345,678원"),
        ("연금 3,141,819원", "3,141,819원"),
    ]:
        rows.append((label, text, amount_size, card_inner, True))

    # 요약 하단 2칸: gap 8, 각 패딩 10*2
    split_w = (card_inner - 8) / 2 - 20
    split_size = clamp(13, 4, 15, vw)
    rows.append(("결정세액 값 932,445원", "932,445원", split_size, split_w, True))
    rows.append(("라벨 '결정세액 (국세)'", "결정세액 (국세)", 11, split_w, False))

    # 카드 제목 + 배지
    h2_size = 13.5
    badge2 = width("16.5% 공제", 10.5, bold=True) + 12
    rows.append(("카드 제목 '연금계좌 납입액'", "연금계좌 납입액", h2_size, card_inner - badge2 - 6, True))
    badge3 = width("한도 4,000만 원", 10.5, bold=True) + 12
    rows.append(("카드 제목 '카드 사용액'", "카드 사용액", h2_size, card_inner - badge3 - 6, True))

    # 세그먼트 버튼 (grid2 한 칸 = (content-10)/2, seg 패딩 3*2, 버튼 패딩 2*2)
    seg_w = (content - 10) / 2 - 6 - 4
    rows.append(("종신형 토글 '아니요'", "아니요", 12, seg_w, True))
    rows.append(("종신형 토글 '종신형'", "종신형", 12, seg_w, True))

    # 나이 배지
    rows.append(("나이 '95세'", "95세", 13, 60, True))

    # 계산 내역 행: 값(굵게, nowrap) + 라벨
    row_size = 12.5
    rows.append(("내역 값 '1,794,375원'", "1,794,375원", row_size, content - 120, True))
    rows.append(("내역 라벨 '건강·장기요양·고용보험료'", "건강·장기요양·고용보험료", row_size, content - 90, False))

    # 절세 포인트 문구는 줄바꿈되므로 제외. 알림 문구도 동일.

    print(f"\n=== {vw}px (본문 폭 {content}px) ===")
    worst = 0
    for label, text, size, avail, bold in rows:
        w = width(text, size, bold)
        ratio = w / avail
        worst = max(worst, ratio)
        flag = "OK " if ratio <= 1 else "넘침"
        print(f"{flag} {label:34s} {w:6.1f}px / {avail:6.1f}px  ({ratio*100:5.1f}%)  {size:.2f}px")
    return worst


w360 = check(360)
w390 = check(390)
print(f"\n최대 사용률: 360px {w360*100:.1f}% / 390px {w390*100:.1f}%")
if w360 > 1 or w390 > 1:
    print("❌ 일부 글자가 넘칩니다")
    raise SystemExit(1)
print("✅ 360~390px 에서 잘리거나 넘치는 글자 없음")
