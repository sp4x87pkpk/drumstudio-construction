// Single source of truth for Drum Studio (5.90m x 3.60m x 2.90m) construction drawings.
// Coordinate system (meters):
//   X: 0.00 (A2 entrance wall) -> 5.90 (A1 rear sealed wall)
//   Y: 0.00 (B1 left long wall) -> 3.60 (B2 right long wall / door hinge side)
//   Z: 0.00 (floor) -> 2.90 (ceiling)

export const STUDIO = {
  L: 5.90,
  W: 3.60,
  H: 2.90,
  areaSqm: 21.24,
  areaPing: 6.42,
  // Structural concrete beams
  beamA1: {
    xStart: 4.615,
    xEnd: 4.880,
    width: 0.265,
    depth: 0.345,
    zBottom: 2.555,
    gapToA1: 1.020,
  },
  beamA2: {
    xStart: 0.000,
    xEnd: 0.150,
    width: 0.150,
    depth: 0.345,
    zBottom: 2.555,
  },
  // A2 entrance wall (x = 0.00)
  a2: {
    leftSolidEndY: 1.200,
    winStartY: 1.200,
    winEndY: 2.700,
    winW: 1.500,
    winZBottom: 0.955,
    winZTop: 2.555,
    doorStartY: 2.700,
    doorEndY: 3.600,
    doorW: 0.900,
    doorH: 2.065,
    transomStartY: 2.700,
    transomEndY: 3.506,
    transomW: 0.806,
    transomZBottom: 2.065,
    transomZTop: 2.560,
  },
  // A1 rear sealed wall (x = 5.90)
  a1: {
    leftSolidEndY: 0.695,
    winLeftStartY: 0.695,
    winLeftEndY: 1.800,
    winLeftW: 1.105,
    winRightStartY: 1.800,
    winRightEndY: 2.715,
    winRightW: 0.915,
    winZBottom: 1.035,
    winZTop: 2.900,
    doorStartY: 2.715,
    doorEndY: 3.600,
    doorW: 0.885,
    doorBoardZBottom: 0.460,
    doorBoardZTop: 2.900,
  },
};

export const PAINT_SPEC = {
  ceilingColor: '#7896A3',
  ceilingName: '虹牌 450 平光水泥漆（電腦調色 2232 色卡 N206-6 莫蘭迪藍）',
  ceilingCode: 'N206-6',
  wallColor: '#F3EEE1',
  wallName: '虹牌 450 平光水泥漆（#4092 百合白）',
  wallCode: '#4092',
  woodColor: '#C9A882',
  doorFrameColor: '#5B4638',
  areas: {
    ceilingAndBeamsSqm: 26.8, // 21.24 ceiling + beam side faces (~5.56)
    solidWallsSqm: 41.2,      // B1 + B2 + A1 solid + A2 solid (excluding wood boards & door)
    excludedWoodSqm: 11.4,    // A1/A2 wood sealed doors & windows
  },
  notes: [
    '全室一次施工完畢（除膠 -> 批土整平 -> 底漆 -> 面漆）。',
    '天花板與兩根水泥橫梁（含 A1 前橫梁三面、A2 牆頂凸梁兩面）皆刷莫蘭迪藍 N206-6。',
    '四面水泥實牆（B1、B2、A1/A2 實牆區及封窗下方實牆）刷百合白 #4092。',
    'A1、A2 原木板封門窗區域不上漆，未來將由客製吸音板直接滿蓋。',
    '請留存少量莫蘭迪藍與百合白餘漆，供後續水電明管、冷氣與吸音板鑽孔局部補漆。',
  ],
};

export const ELECTRICAL_SPEC = {
  // Main dual tracks shifted to y = 0.70 / 2.90 (70cm from B1/B2 walls) to guarantee 18cm clearance from clouds (y = 0.88..2.72)
  tracks: [
    {
      id: 'T1',
      name: '主左長軌（迴路一＋二）',
      x1: 0.45,
      y1: 0.70,
      x2: 4.50,
      y2: 0.70,
      lengthCm: 405,
      distFromB1Cm: 70,
      circuits: '迴路一（線條燈）＋ 迴路二（聚光射燈）',
    },
    {
      id: 'T2',
      name: '主右長軌（迴路一＋二）',
      x1: 0.45,
      y1: 2.90,
      x2: 4.50,
      y2: 2.90,
      lengthCm: 405,
      distFromB2Cm: 70,
      circuits: '迴路一（線條燈）＋ 迴路二（聚光射燈）',
    },
    {
      id: 'T3',
      name: '梁後凹槽短軌（迴路三）',
      x1: 5.20,
      y1: 0.65,
      x2: 5.20,
      y2: 2.95,
      lengthCm: 230,
      distFromA1Cm: 70,
      circuits: '迴路三（背景洗牆與鼓手輪廓光）',
    },
  ],
  switches: [
    {
      id: 'SW1',
      wall: 'B2',
      x: 0.20,
      y: 3.60,
      z: 1.20,
      label: '三迴路燈光開關',
      detail: '距 A2 入口牆 20 cm、離地 120 cm（進門右手邊實牆）',
    },
    {
      id: 'SW-OLD',
      wall: 'B2',
      x: 2.95,
      y: 3.60,
      z: 1.20,
      label: '原有舊開關（待評估廢除或改插座）',
      detail: '位於 B2 牆中段，依現場拉線狀況決定改盲蓋或轉為壁插',
      isLegacy: true,
    },
  ],
  outlets: [
    {
      id: 'P-AC',
      wall: 'A2',
      x: 0.00,
      y: 1.08,
      z: 2.35,
      voltage: '220V',
      gangs: '專用迴路',
      label: '冷氣 220V 專用電源',
      usage: '冷氣室內機專用（由入口牆引入，獨立迴路防錄音干擾）',
      posText: 'A2 牆，距 B1 108 cm，離地 235 cm',
    },
    {
      id: 'P1',
      wall: 'A2',
      x: 0.00,
      y: 0.60,
      z: 0.35,
      voltage: '110V',
      gangs: '雙孔接地',
      label: 'P1 前區器材',
      usage: '鍵盤、前區器材、攝影腳架供電',
      posText: 'A2 牆，距 B1 60 cm，離地 35 cm',
    },
    {
      id: 'P2',
      wall: 'B1',
      x: 1.40,
      y: 0.00,
      z: 0.35,
      voltage: '110V',
      gangs: '四孔雙聯接地',
      label: 'P2 剪輯工作桌',
      usage: '電腦、錄音介面、螢幕、主動監聽喇叭',
      posText: 'B1 牆，距 A2 140 cm，離地 35 cm',
    },
    {
      id: 'P3',
      wall: 'B1',
      x: 2.80,
      y: 0.00,
      z: 0.35,
      voltage: '110V',
      gangs: '雙孔接地',
      label: 'P3 貝斯與氛圍燈',
      usage: '貝斯音箱、氛圍立燈、備用',
      posText: 'B1 牆，距 A2 280 cm，離地 35 cm',
    },
    {
      id: 'P4',
      wall: 'B1',
      x: 4.60,
      y: 0.00,
      z: 0.35,
      voltage: '110V',
      gangs: '四孔雙聯接地',
      label: 'P4 鼓組與錄音區',
      usage: 'Yamaha EAD10、電鼓、監聽、補光燈、風扇',
      posText: 'B1 牆，距 A2 460 cm，離地 35 cm',
    },
    {
      id: 'P5',
      wall: 'B2',
      x: 2.70,
      y: 3.60,
      z: 0.35,
      voltage: '110V',
      gangs: '雙孔接地',
      label: 'P5 沙發與吉他區',
      usage: '電吉他音箱、手機充電、客廳立燈',
      posText: 'B2 牆，距 A2 270 cm，離地 35 cm',
    },
    {
      id: 'P6',
      wall: 'B2',
      x: 4.50,
      y: 3.60,
      z: 0.35,
      voltage: '110V',
      gangs: '雙孔接地',
      label: 'P6 後右 PA／除濕',
      usage: 'PA 監聽、鼓組右側器材、除濕機',
      posText: 'B2 牆，距 A2 450 cm，離地 35 cm',
    },
  ],
  notes: [
    '配電箱位於室外，電源由入口側引入；全室水泥牆面無封板，採全室明管（建議 EMT 金屬管或直線壓條貼齊牆角與梁邊）。',
    '主雙軌設於距左右牆各 70 cm（y = 70 / 290 cm），與中央天花板吸音雲外緣（y = 88 / 272 cm）保持 18 cm 淨空，避免遮光與施工碰撞。',
    '主雙軌止於橫梁前方（x = 450 cm），梁後凹槽獨立短軌設於距 A1 牆 70 cm（x = 520 cm），位於橫梁包覆與 10 cm 斜掛板之 47.5 cm 淨空帶正中央。',
    '冷氣 220V 電源與 110V 音訊器材插座建議於室外配電箱分開獨立無熔絲開關，且 110V 插座務必確實接地以防錄音電流雜音。',
    '所有插座設於離地 35 cm（避開踢腳板與上方牆面吸音板），開關設於進門右手邊 B2 牆離地 120 cm。',
  ],
};

export const CEILING_ACOUSTIC_SPEC = {
  cloudDrop: 0.18, // 18cm steel wire suspension
  cloudThickness: 0.05,
  cloudLenX: 1.20,
  cloudLenY: 0.60,
  clouds: [
    // Row 1 (front): cx = 2.65 -> x = 2.05..3.25
    { id: 'C1', cx: 2.65, cy: 1.18 },
    { id: 'C2', cx: 2.65, cy: 1.80 },
    { id: 'C3', cx: 2.65, cy: 2.42 },
    // Row 2 (rear): cx = 3.90 -> x = 3.30..4.50
    { id: 'C4', cx: 3.90, cy: 1.18 },
    { id: 'C5', cx: 3.90, cy: 1.80 },
    { id: 'C6', cx: 3.90, cy: 2.42 },
  ],
  beamWrapThickness: 0.05, // 5cm U-shape wrap on front, bottom, back of beamA1
  slantCorner: {
    count: 3,
    panelFaceWidth: 0.60, // 60cm face
    panelLength: 1.18,    // 118cm x 3 = 354cm (leaves 3cm tolerance each end, or site-cut 120cm)
    panelThickness: 0.10, // User confirmed: 10cm thickness
    angleDeg: 45,
    // Geometry derived from 60cm face x 10cm thickness at 45 deg in corner (x=5.90, z=2.90):
    ceilTouchX: 5.476,    // back edge touches ceiling at x = 5.476m (42.4cm from A1)
    frontMostX: 5.405,    // front nose at ceiling x = 5.405m (49.5cm from A1)
    wallTouchZ: 2.476,    // back edge touches A1 at z = 2.476m (42.4cm below ceiling)
    lowestZ: 2.405,       // front lower nose at z = 2.405m (49.5cm below ceiling)
  },
  notes: [
    '懸吊吸音雲共 6 片（每片 120 × 60 × 5 cm，長邊沿房間縱深 X 軸），採四角鋼索垂降 18 cm（板頂離天花板 18 cm、板底離地 267 cm）。',
    '每片吸音雲四角鑽孔向內縮 10 cm（X 向）與 6 cm（Y 向），全組共 24 個天花板膨脹螺絲吊點。',
    '吸音雲整體範圍為 x = 205 ~ 450 cm、y = 88 ~ 272 cm，與兩側主軌道（y = 70 / 290 cm）維持 18 cm 淨空。',
    '水泥橫梁（x = 461.5 ~ 488.0 cm）採正面、底面、背面三面 ㄇ 字型 5 cm 吸音包覆；包覆後梁底淨高為 250.5 cm，梁背收於 x = 493.0 cm。',
    'A1 頂角 45° 斜掛陷阱共 3 片（60 × 118~120 × 10 cm 厚），跨牆角 45° 固定；前緣止於 x = 540.5 cm（距 A1 牆 49.5 cm），與梁後包覆間留出 47.5 cm 淨空帶供 x = 520 cm 短軌安裝。',
  ],
};

export const FLOOR_SPEC = {
  color: '#5A3E2B',
  direction: '長向鋪設（沿 590 cm 縱深方向，從 A2 往 A1 延伸）',
  style: '紐約老宅深色木地板（深胡桃木／煙燻橡木色系，實際材質待定：超耐磨或 SPC）',
  netAreaSqm: 21.24,
  netAreaPing: 6.42,
  orderPingWithWaste: '7.0 ~ 7.2 坪（含約 10% 損耗）',
  edgeTrim: '牆邊收邊待定（踢腳板 6~8 cm 或深色矽利康收邊）',
  notes: [
    '鋪設順序排在油漆、水電、冷氣與天花板吸音板全部完工之後進場，避免高空鑽孔與鋁梯刮傷地板。',
    '全室矩形無隔間，淨尺寸 590 × 360 cm（21.24 m² / 6.42 坪），建議採購量抓 7.0 ~ 7.2 坪。',
    '板材採長向鋪設（沿 A2 至 A1 之 590 cm 方向），視覺延伸感較佳。',
    'A2 入口鋁門為向外開啟 90°，不影響室內地板完成面高度，但門檻處須做金屬壓條或同色收邊條。',
    'A1 封門區（y = 271.5 ~ 360 cm）下方 46 cm 露出原鋁門框，鋪設至該處須緊密收邊，未來上方將由落地吸音板遮蔽。',
  ],
};

export const AC_SPEC = {
  wall: 'A2',
  // Mounted on A2 left solid concrete wall (y = 0.00..1.20), below beamA2 (z = 2.555)
  width: 0.92,   // 92cm typical 4.1kW indoor unit
  height: 0.30,  // 30cm
  depth: 0.24,   // 24cm
  yStart: 0.14,  // 14cm from B1 wall
  yEnd: 1.06,    // 106cm from B1 wall (14cm clear of A2 sealed window at y=120cm)
  zBottom: 2.10, // 210cm from floor
  zTop: 2.40,    // 240cm from floor (15.5cm air intake clearance below beamA2 bottom 255.5cm)
  recommendedCapacity: '約 3.6 ~ 4.1 kW（6.4 坪空間，考量鼓手運動量、燈光與錄音設備發熱建議 4.1 kW 變頻冷暖）',
  notes: [
    '室內機預計掛設於 A2 入口牆最左側實心水泥牆區（y = 0 ~ 120 cm，梁底淨高 255.5 cm），避免鎖在脆弱之木板封窗上。',
    '建議定位：機身離 B1 左牆 14 cm、寬約 92 cm（範圍 y = 14 ~ 106 cm）；機頂離地 240 cm（距上方 15 cm 凸梁底保留 15.5 cm 進風空間），機底離地 210 cm。',
    '避讓檢核：下方未來 A2 左牆直式吸音板（60 × 120 cm）設於離地 80 ~ 200 cm，與機底保持 10 cm 安全間距；前方不擋主雙軌（y = 70 / 290 cm）與天花板吸音雲。',
    '冷氣 220V 專用電源由 A2 入口牆引入，預留於機身右側上方（y = 108 cm、離地 235 cm）。',
    '室外機放置位置、冷媒管洗孔點與冷凝水排水坡度，待冷氣團隊現場勘查後最終定案。',
  ],
};

export const TRADES = [
  {
    key: 'paint',
    order: '01',
    title: '油漆工程',
    subtitle: '天花板莫蘭迪藍 N206-6 ＋ 四面實牆百合白 #4092（封板不上漆）',
    file: 'trade-paint.html',
    accent: '#4a7082',
    timing: '第 1 順位（除膠後一次完工，並留餘漆）',
  },
  {
    key: 'electrical',
    order: '02',
    title: '水電與軌道燈',
    subtitle: '全室明管、三迴路軌道燈、入口 B2 開關、6 組 110V 插座＋冷氣 220V',
    file: 'trade-electrical.html',
    accent: '#d97706',
    timing: '第 2 順位（與冷氣配管同步定位，軌道條先鎖固）',
  },
  {
    key: 'ac',
    order: '03',
    title: '冷氣工程',
    subtitle: 'A2 左實牆室內機定位、避讓吸音板與軌道、室外機現場勘查',
    file: 'trade-ac.html',
    accent: '#0284c7',
    timing: '第 2~3 順位（配管與水電配合，掛機於地板前完成）',
  },
  {
    key: 'ceiling-acoustic',
    order: '04',
    title: '天花板吸音板',
    subtitle: '6 片懸吊吸音雲（24 吊點）＋ 橫梁 5 cm 三面包覆 ＋ A1 頂角 10 cm 45° 斜掛',
    file: 'trade-ceiling-acoustic.html',
    accent: '#3b82f6',
    timing: '第 4 順位（軌道條定位後、鋪地板前高空施作）',
  },
  {
    key: 'floor',
    order: '05',
    title: '地板工程',
    subtitle: '深色木地板 590 × 360 cm（6.42 坪）長向鋪設與門檻收邊',
    file: 'trade-floor.html',
    accent: '#7c4a2d',
    timing: '第 5 順位（所有高空工程完工後最後進場）',
  },
];
