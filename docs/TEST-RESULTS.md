# ผลทดสอบ LIVEBRIDGE — 2 ธันวาคม 2026

ทดสอบบน Windows 11, Node v22.23.5 ไม่มีการ push, deploy หรือเปิด Tunnel สาธารณะ ไม่มี dependency ใหม่

## งาน A→D ก่อนเพิ่ม Gemini

- ตรวจ TypeScript ของ hook A: ไม่พบ error ใน hook แต่ App ยังหา pages B/C ไม่เจอตามสถานะเดิม จากนั้นเพิ่ม B/C แล้ว `npm run typecheck` ผ่าน
- `npm test` ชุดเดิมผ่าน 23/23 รวม Google Translate จริง 499ms
- หลังเพิ่มคิว final และ unit test: ผ่าน 24/24
- `npm run build` ผ่าน และ `npm start` เปิด localhost:3000 ได้ `/api/health` ตอบ `{ok:true}` และหน้า `/` ตอบ HTTP 200
- Chrome อัตโนมัติรอบระบบหลัก: ผ่าน 10 กลุ่ม, uncaught JavaScript errors 0 ทดสอบ access gate, สร้าง Session/QR, ผู้ฟังสองแท็บ, ไมค์จำลอง, interim/final, restart, reconnect พร้อม final queue, preferences, copy/dialog, refresh, clear/end และ invalid Session

## หลังเพิ่มงาน E

| คำสั่ง | ผลล่าสุด |
| --- | --- |
| `npm run typecheck` | ผ่าน exit 0 ทั้ง client/server |
| `npm test` | 41 tests · pass 40 · fail 0 · skip 1 |
| `npm run build` | ผ่าน Vite + TypeScript server; client JS ประมาณ 314.65 kB (gzip 99.56 kB), CSS 12.10 kB |
| `npm run test:browser` | 15 กลุ่มผ่าน · uncaught JavaScript errors 0 · ตรวจขอบ controls/captions เทียบ viewport จริง |
| `npm start` | เปิด server จริง localhost:3000 |
| `npm run test:production` | HTTP health + หน้า / และ /s/id ผ่าน, ส่งไทยผ่าน WebSocket จริง → provider จริง → ผู้ฟังสอง client ได้อังกฤษตรงกันใน 364ms และรับ session:ended ทั้งคู่ |

ผลแปลจริงจาก production smoke:

```text
Hello, welcome to the presentation.
```

### สิ่งที่ชุดทดสอบอัตโนมัติครอบคลุม

- server integration เดิมครบ: สิทธิ์, token, ID, ภาษา coming soon, หลายผู้ฟัง, dedupe, ลำดับ, rev, interim/final, เข้ากลางคัน, reconnect, refresh/takeover, clear/end/expiry, rate limit และแปลจริง
- เพิ่มตรวจว่า Google/Azure/Gemini API keys ไม่ปรากฏใน `/api/config`
- คิว final: ไม่ส่งก่อน join, รอ echo ก่อนลบ, replay หลังต่อใหม่, ส่งแบบจำกัดอัตรา, retry เมื่อคำขอถูกทิ้งโดยไม่มี reconnect และไม่เข้าคิวซ้ำเมื่อ browser ส่ง final ที่ server ยืนยันแล้วมาอีก
- Gemini fake/refiner: ส่งคำแปลเร็วออกก่อน, แทนที่หลังสำเร็จ, failure คงเร็ว, ทิ้งผลหลัง clear/end/expiry/ใช้ ID ใหม่, refine เฉพาะ final, บริบทตรง 3 final ก่อนหน้า, ปิดเมื่อไม่มี key, REST/header/thinking LOW/quote/thought parsing, RPM rolling minute/skip ไม่ต่อคิว, 429/ผลว่าง/ผลตัดกลาง/timeout
- Gemini network test ถูก skip อัตโนมัติเพราะไม่มี `GEMINI_API_KEY` การที่ fake tests ผ่านไม่ถือว่าการเรียก Gemini จริงผ่าน

### การตรวจหน้าจอ

ใช้ Chrome headless เปิด built UI กับ Express/Socket.IO จริง โดย fake speech/audio/translator/refiner ถูก inject **เฉพาะใน test** ไม่อยู่ใน production app ตรวจ desktop 1440px, mobile 390px, tablet 768px พร้อมภาพใน `.impeccable/review/`

พบและแก้จริงจากภาพ: Presenter mobile ล้นเพราะ grid ใช้ intrinsic minimum ของ select จึงเพิ่ม min-width:0/minmax(0,1fr) และแก้ assertion ให้เทียบ viewport ที่ขอจริง ไม่ใช้ innerWidth ที่ browser อาจขยายเอง อีกจุดคือ interim opacity ทำให้สีไทย contrast ต่ำ จึงเปลี่ยนเป็น foreground สี #53657c + italic ไม่ลด opacity ทั้ง container ผู้ตรวจอิสระตรวจซ้ำแล้วให้ **ship เฉพาะสอง finding ที่แก้** ไม่ถือว่าเป็นการรับรองอุปกรณ์จริง

Chrome รอบสุดท้ายผ่าน 15 กลุ่ม ครอบคลุม access gate/QR/สองผู้ฟัง, permission และ error ของไมค์, RMS, interim→final, automatic restart, queue ระหว่าง socket หลุด, preferences/copy/dialog, desktop/mobile/tablet, refresh, network backoff 0.5→1s, final ยาวที่ recognizer ย่อจาก interim 2100 เป็น final 1100 ตัวอักษรโดยข้อมูลครบและไม่มี interim ท้ายค้าง, Gemini failure/recovery, ถอดไมค์แล้วคืนทรัพยากร, clear/end และ URL ผิดรูปแบบ

เครื่องมือ detector รอบแรกคืน `[]` แต่ยังตรวจภาพด้วยตาเพราะ detector ไม่เห็น overflow ทุกกรณี ภาพ error/สถานะ interim เพิ่มหลังแก้ด้วย

### ข้อจำกัดสภาพแวดล้อมทดสอบ

บางคำสั่งใน sandbox ถูกปฏิเสธด้วย `spawn EPERM` และ Chrome เริ่มไม่สำเร็จ จึงขอรันคำสั่งทดสอบนอก sandbox ผ่านระบบ approval แล้วทดสอบสำเร็จ ข้อผิดพลาดนั้นเป็นข้อจำกัด process ของ sandbox ไม่ใช่ผลทดสอบโค้ดที่ถูกนับว่าผ่าน

## ยังไม่ได้ทดสอบและยังยืนยันไม่ได้

- ไมโครโฟนจริง และความแม่นยำ/ความต่อเนื่องของ Web Speech service จริงในการพูดภาษาไทย
- iPhone Safari, Android Chrome และ tablet จริง รวมการกันจอดับ/แบตเตอรี่/สิทธิ์ browser
- การตัด Wi-Fi ของเครื่องจริง; ทดสอบแล้วเฉพาะปิด transport/บล็อก Socket.IO และต่อใหม่ใน Chrome
- สแกน QR จากมือถือบนเครือข่ายภายนอก ผ่าน HTTPS/Tunnel/Render จริง (QR สร้างจริงใน browser แล้ว แต่ยังไม่สแกนด้วยกล้องจริง)
- Render build/deploy และพฤติกรรม cold start จริง มีไฟล์และคู่มือเตรียมไว้เท่านั้น
- Gemini จริงและโควตาบัญชี: รุ่น free tier ตรวจจากเอกสาร Google แล้ว แต่ RPM ของ project ต้องดูใน AI Studio ตั้ง local cap 1 RPM แบบระวัง ยังยืนยันไม่ได้ว่าต่ำกว่า quota ของบัญชีที่ไม่มี key

ก่อนนำเสนอให้ทำ checklist ใน README โดยเฉพาะทดลองพูดจริงและสแกนด้วย iPhone/Android จากเครือข่ายภายนอก
