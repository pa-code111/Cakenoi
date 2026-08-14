/*
  แก้ข้อความและรูปของเว็บไซต์ที่ไฟล์นี้ไฟล์เดียว
  ห้ามลบเครื่องหมายคำพูดหรือเครื่องหมายจุลภาคท้ายบรรทัด
*/
window.CAKE_CONFIG = {
  name: "เค้ก",

  // เพลง: Risk It All (Saxophone Cover by Dori Wirawan)
  musicSrc: "assets/audio/risk-it-all.mp3",
  musicVolume: 0.2,

  // ระยะเวลาที่ต้องแตะค้างเพื่อสแกน หน่วยเป็นมิลลิวินาที
  scanHoldMs: 1800,

  text: {
    scanTitle: "ยืนยันตัวตน",
    scanSubtitle: "สแกนนิ้ว",
    scanInstruction: "แตะค้างไว้เพื่อสแกน",
    scanChecking: "กำลังตรวจสอบ...",
    scanRetry: "อีกนิดเดียว ลองแตะค้างไว้นานกว่านี้นะ",
    scanSuccess: "น้องเค้กนี่นา มีอะไรให้พอดีเลย",
    scanOpening: "น้องเค้กนี่นา มีอะไรให้พอดีเลย",
    tunnelText: "",

    heartPrompt: "ไหนลองดูสิ มันมีอะไรบ้างเนี่ย",
    orbitHint: "แตะหนึ่งครั้งเพื่อเลือก แตะซ้ำเพื่อเปิด",

    gachaMenuTitle: "หมุนกาชาปอง",
    gachaMenuCaption: "สุ่มลุ้นรับคูปองสุดพิเศษ",
    gameMenuTitle: "เกมจับคู่",
    gameMenuCaption: "ลองเล่นดูสิ อ้วนจะจับคู่ได้ครบไหมนะ",

    cakeUnlockCta: "ยังไม่จบนะ ลองกดสิ",
    cakeTitle: "สุขสันต์วันเกิดนะ",
    cakeIntro: "มาจุดเทียนกัน",
    cakeLightButton: "จุดเทียน",
    cakeLighting: "กำลังจุดเทียน...",
    cakeWish: "หลับตาขอพรนะ",
    cakeBlowButton: "เป่าเลย!",
    notificationTitle: "ข้อความใหม่",
    notificationSender: "จากคนตรงหน้า",
    notificationBody: "มีจดหมายส่งมาถึงเค้ก แตะเพื่อเปิดอ่าน",

    gachaTitle: "ตู้สุ่มกาชาปอง",
    gachaInstruction: "หมุนคันโยกเพื่อสุ่มลุ้นรับคูปองสุดพิเศษ!",

    gameTitle: "เกมจับคู่",
    gameInstruction: "เปิดครั้งละสองใบ แล้วจับคู่รูปที่เหมือนกันให้ครบ",
    gameMovesLabel: "จำนวนครั้งที่เปิด",
    gamePairsLabel: "จับคู่สำเร็จ",
    gameCorrect: "เจอคู่แล้ว",
    gameWrong: "ยังไม่ใช่คู่นี้ ลองใหม่อีกทีนะ",
    gameCompleteTitle: "จับคู่ครบแล้ว",
    gameCompleteText: "เก่งเหมือนกันนะอ้วน",
    playAgain: "เล่นใหม่",
    goToLetter: "กลับหน้าหลัก",

    sealedHint: "แตะที่ตราประทับเพื่อเปิด",
    letterTo: "ถึง เค้ก",
    wishTitle: "สุขสันต์วันเกิดนะคะ",
    goToFinal: "ไปต่อ",

    finalTitle: "จบแล้วว",
    finalMain: "ถึงของขวัญจะหมดแล้ว แต่เค้ายังไม่หมดนะ ิิ",
    finalFood: "เอาไว้เค้าพาหนูไปกินทุกอย่างที่หนูอยากกินเลย",
    signature: "จากคนตรงหน้า แบร่",
    watchAgain: "ดูอีกครั้ง"
  },

  // คำอวยพร แก้เป็นย่อหน้าได้ตามต้องการ
  wishParagraphs: [
    "เค้าขอให้ปีนี้เป็นปีที่ดีของหนูนะ ขอให้มีแต่เรื่องดี ๆ เข้ามาในชีวิต ได้กินของที่อยากกินเยอะ ๆ แล้วก็ขอให้ทุกอย่างสมตามที่หนูปรารถนา",
    "เค้าดีใจนะที่ได้รู้จักและก็ได้คุยกับหนู ขอให้หลังจากนี้เราได้รู้จักกันมากขึ้น แล้วก็มีความทรงจำดี ๆ ด้วยกันเพิ่มเยอะ ๆ เลย ให้เค้าพาหนูไปกินเตี๊ยวทุกที่เลยนะะ หิ ๆ",
    "ขอให้เป็น 22 ที่ดีนะคับ หนูกลับไปเค้าคงคิดถึงหนูแย่เลย"
  ],

  // ใช้ 6 รูปนี้ทำเกมจับคู่ รูปละ 2 ใบ รวม 12 ใบ
  // นำรูปจริงมาตั้งชื่อ photo-01.jpg ถึง photo-06.jpg แล้ววางทับใน assets/photos/
  photos: [
    "assets/photos/photo-01.jpg",
    "assets/photos/photo-02.jpg",
    "assets/photos/photo-03.jpg",
    "assets/photos/photo-04.jpg",
    "assets/photos/photo-05.jpg",
    "assets/photos/photo-06.jpg"
  ],

  // ตั้งค่าตู้กาชาปอง และล็อกผลคูปอง
  gachaConfig: {
    lockedIndex: 0, // ล็อกให้ได้คูปองใบที่ 1 (จุ๊บฟรีตลอดชีพ) เสมอ
    coupons: [
      {
        title: 'คูปอง "จุ๊บ" ฟรี ตลอดชีพ',
        image: "assets/photos/coupon-ticket-handdrawn-v2.png",
        description: "คูปองนี้ใช้เมื่อไหร่ก็ได้ ไม่มีวันหมดอายุเลยนะ!"
      }
    ]
  }
};
