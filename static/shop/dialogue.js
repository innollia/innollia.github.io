/* 봉봉봉 사이트의 글 전부. 이 파일만 고치면 된다.
   1부는 말풍선 대사, 2부는 화면에 적힌 글(상품 이름·설명, 버튼, 안내문, 주문서).
   {이름}처럼 중괄호로 감싼 자리는 가게가 채워 넣는 값이다. 글자는 바꿔도 되지만 중괄호 이름은 그대로 둘 것.
   ['말1', '말2']처럼 대괄호로 묶으면 그중 하나가 무작위로 나온다(말풍선 대사만).
   신탁 점술 답 185줄은 oracle.js에 따로 있다. */
window.DIALOGUE = {
  /* ════════════════════════════════════════════════════════════════
     1부. 말풍선 대사
     ════════════════════════════════════════════════════════════════ */

  // 처음 들어왔을 때
  hello: '어서오세요.',

  // 범주 탭을 누르거나 진열대가 그 범주로 넘어갔을 때
  cat: {
    make: '여럿이서 돈 모아서 파티게임 만드는거 어떰.',
    voice: '글카스 대신 읽어드립니다.',
    brain: '내가 하늘 위에 서겠다.',
    ss0: '잡다한 기능 많아지기',
    me: '',
  },

  // 상품 창을 열었을 때
  item: {
    game: '사주세요사주세요사주세요사주세요사주세요사주세요사주세요.',
    web: '이거 퀄리티 아직 보장 못함',
    bot: '봇은 유지보수 해줌.',
    read: '나한테 무슨 헤코지를 하려는 거야.',
    song: '양심껏 글읽기보단 값싸게 책정했는데 값싸다는 옛날에 비싸다는 뜻이었지만 근대에 와서 뜻이 반대가 됐음.',
    oracle: '자원봉사.',
    research: '고닉 과거글 고고학 행동하기. 근데 보통 인터넷에서 진짜 괴랄한거 보면 대부분 조현병 찍으면 맞음.',
    xpost: '내 사회적 위신을 돈내고 깎으려 하다니. 감사합니다.',
    dm: '다른 거 하나만 사도 DM 열어줄거야.',
    partner: "나의 동료가 되거라. 멜론 머스크는 '유능함' + '같은 비전을 공유'하는 동료를 구하라고 함.", // 안에 ' 를 쓰려고 바깥을 " 로 감쌌다
  },
  soonItem: '{이름}은(는) 아직 입고 전이야. 사실 요청만 하면 여기 없는것도 해줄거야',
  // 비워 둔 글('')은 나오지 않는다. 대사는 말풍선에 하던 말이 남고, 화면 글은 그 줄이 안 보인다.
  // 12-14: Claude가 지어 넣은 글은 사용자 말로 모두 비웠다. Claude가 새 글을 지어 넣지 않는다
  editing: '',
  editingNow: '',
  exampleAdded: '',
  // 「한눈에 보기」로 진열대를 펼쳤을 때
  spread: '',

  // 게임 시간 막대
  hours: '{시간}시간.',
  hoursExact: '',
  hoursMore: '',
  // 웹사이트 시간 막대가 단계를 넘을 때
  webStep: '{단계}! {가격}.',
  // 동업자: PICO-8 게임
  cartPlay: '이정도 수준으로 만들어도 되니까 도전하렴.',
  webGamePlay: '',
  cartBaking: '',

  // 왼쪽 위 간판을 눌렀을 때 / 빨리 다섯 번 눌러서 입이 물었을 때
  signPoke: '',
  signBite: '',

  // 담기
  added: '',
  edited: '',

  // 장바구니·주문서
  cartEmptied: '',
  undone: '',
  order: '',
  more: '',
  sent: '',

  // 25초 동안 아무것도 안 할 때만 나오는 헛소리(문장생성기에서 뽑아 통과한 줄).
  // 문장생성기의 `shopkeeper_lines.py accept`가 아래 두 표시 사이에 줄을 더한다. 표시 줄은 지우지 말 것.
  idle: [
    // ▼ idle 시작
    '시냅스소포 팽창한다.',
    '소리껏 단절을 선언한다, 구동축이.',
    '주기장 단말기.',
    '딸가당, 서보모터 탈락.',
    '실시간위치추적 센서가 나선형 회로판 위에서 펄스를 가학하다.',
    '닭곰 기름방울의 미세 진동.',
    '밸리자유도 분극을 거꾸로 뒤집는 초전도 선륜.',
    '공항운영데이터베이스 속으로 미등록 인광 물질을 갤키다.',
    '신경원섬유엉킴.',
    '뒤틀린 생체인식게이트 격벽.',
    '떠들석하다, 절단된 광섬유 다발의 저주파 잡음이.',
    '고둥 껍데기 형상의 브릴루앙 영역.',
    '셀프백드롭 램프의 냉랭한 기화.',
    '알파시누클레인의 잔류 파동.',
    '분산된다, 터미널 블록이.',
    // ▲ idle 끝
  ],

  /* ════════════════════════════════════════════════════════════════
     2부. 화면에 적힌 글 (버튼, 상품 이름·설명, 안내문, 주문서)
     ════════════════════════════════════════════════════════════════ */

  // 맨 위 간판 둘레
  page: {
    title: '봉봉봉',                                   // 브라우저 탭에 뜨는 이름
    signSmall: '',                 // 간판 밑 작은 글
    description: '', // 검색·링크 미리보기 설명
    keeperLabel: '상점 주인',                          // 화면 읽기 프로그램이 읽는 이름(눈에는 안 보임)
    railLabel: '진열대',                               // 〃
    calmOn: '움직임 줄이기',                            // 왼쪽 위 작은 단추(누르면 효과가 멈춘다)
    calmOff: '움직임 켜기',
    // 처음 들어오면 한 번 뜨는 가게 소개(\n은 줄바꿈). 왼쪽 위 '이 가게는?'으로 다시 연다
    introOpen: '',
    introTitle: '',
    introText: '',
    introGo: '구경하기',
    // 간판 밑 모금 게이지(목표는 stock.js goal, 모인 돈은 명예의 전당 supporters.json 합계)
    goalText: '목표 {목표}',
  },

  // 범주 탭. name은 탭 이름, sub는 그 밑 작은 글
  cats: {
    make: { name: '제작소', sub: '' },
    voice: { name: '목소리', sub: '' },
    brain: { name: '머리 빌리기', sub: '' },
    ss0: { name: 'ss0 봇', sub: '' },
    me: { name: '이놀아안', sub: '' },
  },

  // 상품. 칸마다 이렇게 쓴다(없는 줄은 그 상품에 안 쓰이는 것)
  //   name 이름 · sub 이름 밑 한 줄 · price 칸에 적힌 값 글(실제 계산 값은 shop.js에 있음) · badge 모서리 딱지
  //   desc 상품 창 맨 위 설명(\n은 줄바꿈) ('이걸로 뭐 할 건데?' 활용 예시는 examples.js에 따로 있다)
  //   field 적는 칸 제목 · hint 적는 칸에 흐리게 보이는 글 · unit 개수 단위
  trialBadge: '시범가', // 시범가 상품의 모서리 딱지(어느 상품이 시범가인지는 올투모로우 재고·가격에서 고른다)
  goods: {
    game: { name: '게임 제작', sub: '', price: '', badge: '간판', // 가격표는 stock.js 값으로 자동
      desc: '',
      field: '', hint: '' },
    web: { name: '웹사이트', sub: '최대 6시간', price: '',
      desc: '',
      field: '무슨 사이트?', hint: '' },
    bot: { name: '새 디스코드 봇', sub: '', price: '',
      desc: '',
      field: '어떤 봇?', hint: '' },
    read: { name: '글 읽어주기', sub: '', price: '글자당 10~50원',
      desc: '',
      field: '읽을 글', hint: '' },
    song: { name: '노래 1곡', sub: '', price: '2,000원', unit: '곡',
      desc: '',
      field: '', hint: '' },
    oracle: { name: '신탁', sub: '', price: '원하는데로', badge: '자율',
      desc: '',
      field: '물어볼 것', hint: '' },
    research: { name: '지식을 배우다', sub: '', price: '10,000원',
      desc: 'AI한테 물어도 안 나오는 각종 정보를 가능한 한계까지 조사합니다.',
      field: '', hint: '' },
    xpost: { name: 'X 대리 포스트', sub: '', price: '1,000원', unit: '개',
      desc: '',
      field: '올릴 글', hint: '' },
    dm: { name: 'ss0 DM 해금', sub: '', price: '5,000원', badge: '서비스',
      desc: '' },
    ss0feat: { name: 'ss0 기능 추가', sub: '', price: '검토 후 가격',
      desc: '',
      field: '', hint: '' },
    draw: { name: '그림 그리기', sub: '', price: '', // 가격표는 stock.js 시급의 두 배로 자동
      desc: '',
      field: '어떤 그림?', hint: '그릴 것, 분위기, 참고 그림, 어디에 쓸 건지…' },
    partner: { name: '동업자 되기', sub: '', price: '0원 · 도전', badge: '모집',
      desc: '',
      field: '', hint: '' },
    namjang: { name: '남장', sub: '', price: '검토 후 가격', unit: '번', // 가격을 stock.js에 넣으면 그 값으로 자동
      desc: '',
      field: '어떤 남장?', hint: '' },
    yeojang: { name: '여장', sub: '', price: '검토 후 가격', unit: '번',
      desc: '',
      field: '어떤 여장?', hint: '' },
    potato: { name: '감자 사주기', sub: '그냥 후원', price: '원하는 만큼',
      desc: '',
      field: '한마디', hint: '' },
    // 입고 예정(아직 못 사는 것)
    giftgame: { name: '선물 게임', sub: '생일·기념일용 이상한거' },
    aisetup: { name: 'AI 작업환경 세팅', sub: '내 컴퓨터에 딸깍뭉텡이 깔고 키우기' },
    playtest: { name: '플레이테스트', sub: '' },
    trpg: { name: 'TRPG 캐릭터 패키지', sub: '' },
    theme: { name: '개인 등장 테마', sub: '8비트 BGM 루프' },
  },

  // 상품 창 안의 글(상품마다)
  detail: {
    // 게임 제작: 시간 막대 위 카드와 계산식
    gameHead: '{시간}시간 주문',
    gameBreakdown: '<b>{시간}시간</b> = <b>{합계}</b>', // <b>굵게</b>, <br>줄바꿈
    gameBreakdownSale: '<b>{시간}시간</b> = <s>{정가}</s><br>AI 제작 {할인}% 할인 → <b>{합계}</b>', // 할인 중일 때
    from: '{가격}~',                                   // 게임·그림·웹사이트·봇 가격표(가장 싼 값부터. 시간당 값은 안 보인다)
    soldOut: '일시품절',                                // 품절 상품의 담기 단추
    // 웹사이트: 시간 막대 일곱 칸(순서대로 30분, 1, 2, 3, 4, 5, 6시간)
    webSteps: [
      { title: '한 장짜리', desc: '' },
      { title: '꾸민 한 장', desc: '' },
      { title: '여러 장', desc: '' },
      { title: '놀거리 있는 사이트', desc: '' },
      { title: '작은 도구', desc: '' },
      { title: '이벤트 사이트', desc: '' },
      { title: '최대치', desc: '' },
    ],
    halfHour: '30분',
    hoursN: '{시간}시간',
    minutesN: '{분}분',
    // 그림 그리기: 캐릭터 말풍선(비우면 이름 줄이 안 나온다)
    artistName: '',
    artistHours: '',
    // 시간 막대 밑 도움말(손가락 화면 / 마우스 화면)
    barHintTouch: '',
    barHintMouse: '',
    barLabel: '작업 시간',

    // 글 읽어주기
    readTierTitle: '',
    readTiers: {
      plain: { name: '담백', sub: '또박또박' },
      base: { name: '기본', sub: '자연스럽게' },
      act: { name: '연기', sub: '감정 넣어서' },
      soul: { name: '혼신', sub: '다역·효과음까지' },
    },
    readTierSub: '{값}원/자 · {설명}',
    readCount: '띄어쓰기 포함 {글자}자 · 최소 1,000원',
    readTrial: '',                  // 시범가일 때만 위 줄 뒤에 붙는다(시범가는 올투모로우 재고·가격에서 켜고 끈다)
    readPrice: '{등급} · {값}원/자',
    readSum: '{등급} · {글자}자',

    // 노래·X 포스트(개수 고르기)
    qtyTitle: '개수',
    qtyLess: '하나 빼기',
    qtyMore: '하나 더',
    qtyEach: '{가격} / {단위}',

    // 동업자 되기
    cartsTitle: '',
    carts: { bounce: '바운스', curser2: '커서 2', squashy: '스퀴시', train: '트레인', eatkano: '잇 카노' },
    cartTry: '',
    cartBaking: '{이름}',
    cartBar: '화면을 한 번 누르면 시작 · 방향키 + Z/X',
    webGameBar: '',
    partnerPrice: '도전장',
    partnerZero: '0원',

    // 신탁(값 고르기). 출처 글은 라이선스상 꼭 있어야 하니 {링크}와 출처는 지우지 말 것
    payTitle: '',
    payZero: '',
    paySmall: '',      // 1만 원보다 적을 때
    payBig: '끼룩끼룩',        // 1만 원 이상
    payInput: '직접 입력',
    payPrice: '원하는 만큼',
    paySum: '자율',
    oracleCredit: '출처: C. Gilman 『Oracles from the Poets』, {링크} (CC BY 4.0)',

    // ss0 DM 해금
    dmFreeTitle: '무료 조건',
    dmFreeYes: '서비스입니다.',
    dmFreeNo: '엘렐렐레 레렐레렐 엘레레렐레레.',
    dmHowTitle: '',
    dmHow: '',
    dmFreePrice: '무료 해금',

    // ss0 기능 추가
    featTitle: '',
    featKinds: {
      cmd: { name: '간단 명령', sub: '' },
      data: { name: '놀이·데이터', sub: '' },
      ui: { name: '버튼·화면', sub: '' },
      ai: { name: 'AI 연동', sub: '' },
      mem: { name: '기억·외부 연동', sub: '' },
    },
    featNote: '', // 비우면 안 나온다
    featPrice: '검토 후 가격',
    featWait: '견적 대기',

    // 새 디스코드 봇
    botTierTitle: '',
    botTiers: {
      mini: { name: '꼬마 봇', sub: '' },
      work: { name: '일꾼 봇', sub: '' },
      soul: { name: '영혼 봇', sub: '' },
    },
    botTierSub: '{제작비} + 월 {월} · {설명}',
    botNote: '',
    botPrice: '제작비 (월 {월} 별도)',
    botSum: '{등급} · 월 {월}',

    // 모든 상품 공통(창 아래 값과 버튼)
    price: '가격 (후불)',
    buy: '담기',
    editDone: '수정 완료',                              // (안 씀) 고친 건 바로 반영돼서 단추가 '닫기'가 된다
    close: '닫기',
  },

  // 진열대(돌아가는 원통)
  shelf: {
    open: '열어 보기',
    spread: '한눈에 보기',
    unspread: '돌려 보기',
    prev: '이전 상품',
    next: '다음 상품',
    ringLabel: '상품 (←/→로 돌리기)',
    dotsLabel: '상품 고르기',
    soonStamp: '입고 예정',
    soldStamp: '일시품절',                              // 품절 상품 칸에 찍히는 도장(품절은 stock.js)
    saleSticker: '-{할인}%',                            // AI 제작 할인 딱지
    peekPrice: '가격 {가격} (후불)',
  },

  // 진열대 아래 두 칸
  extras: {
    soonTitle: '입고 예정',
    soonSub: '',
    hallTitle: '똘라따무',
    hallSub: '봉 신주해 를비소',
    hallEmpty: '아직이 술 마신다요. 티-원이 되어 주세요!',
    coffee: '☕ 커피 한 잔 사 주기',
  },

  // 아래 장바구니 막대
  cart: {
    total: '합계 (후불)',
    empty: '',
    order: '주문하기',
    orderN: '주문하기 ({개수})',
    edit: '수정',
    seeOrder: '주문서 보기',
    remove: '{이름} 빼기',
    quote: '견적',
    removed: '{이름} 뺐어요',
    undo: '되돌리기',
  },

  // 주문서 창
  orderForm: {
    code: '주문번호',
    title: '주문서',
    more: '← 더 고르기',
    note: '요청 사항',
    edit: '수정',
    remove: '빼기',
    total: '합계 {합계}',
    totalMonthly: ' + 월 {월}',
    totalTail: ' (후불)',
    nameLabel: '연락받을 디코 적어',
    nameHint: '예) 이놀아안, innollia',
    nameHelp: '서버 닉네임 적어.',
    needName: '디스코드 이름 적어.',
    send: '디스코드로 주문 보내기',
    sending: '보내는 중…',
    sentBtn: '보냈어요 ✓',
    sentMsg: '주문이 들어갔어요! 이놀아안이 "{이름}"님을 찾아 DM 줄게요.',
    fail: '보내기에 실패했어요.',
    failHelp: '그럴 땐 {DM}으로 주문번호와 원하는 걸 보내 주세요.',
    failDm: '이놀아안에게 DM',
  },

  // 디스코드 주문 채널에 실제로 올라가는 글(손님에게는 안 보이고 이놀아안이 받는다)
  // "디스코드 사용자명:" 줄은 Eve가 사람을 찾을 때 읽으니 앞부분을 바꾸지 말 것
  discord: {
    head: '[봉봉봉 주문서] {번호}',
    line: '{순번}. {이름}{요약}: {가격}',
    quote: '견적 요청',
    total: '합계: {합계}',
    totalMonthly: ' (+ 월 {월})',
    totalTail: ' · 결제는 결과물 받은 뒤(후불)',
    quoteNote: '※ 견적 상품은 검토 후 가격을 알려 주세요.',
    user: '디스코드 사용자명: {이름}',
    thread: '{번호} · {이름}',
    threadMore: ' 외 {개수}',
  },
};
