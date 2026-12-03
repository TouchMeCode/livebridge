# ผลทดสอบ LIVEBRIDGE — อัปเดต 3 ธันวาคม 2026

ทดสอบบน Windows 11, Node v22.23.5 ผลในส่วนแรกบันทึกก่อน push/deploy; ผลหลัง Render deploy อยู่ท้ายเอกสาร ไม่มี dependency ใหม่

## รอบล่าสุด: เอกสารสด + Gemini สำรอง (3 ธันวาคม 2026)

**ผลชุดนี้บันทึกก่อน push/deploy** ภายหลังผู้ใช้อนุญาต push อย่างเดียว Render ยังใช้ commit `25a8548` จึงห้ามสรุปว่าหน้าสาธารณะเปลี่ยนแล้ว

| การตรวจ | ผลจริง |
| --- | --- |
| `npm run typecheck` | exit 0 ทั้ง client/server |
| `npm test` | 53 tests: ผ่าน 52, ล้มเหลว 0, ข้าม 1 (Gemini env test ไม่ได้ตั้ง key) รวม retry หลัง primary 503 เมื่อไม่ใช้ Gemini |
| Google Translate จริงในชุด server | 386ms ในรอบสุดท้าย ได้ “Hello, welcome to the presentation.” จากเครื่องพัฒนา; ไม่พิสูจน์ว่า endpoint บน Render หาย 429 |
| `npm run build` | exit 0; JS 316.38kB (gzip 100.08kB), CSS 12.80kB |
| `npm run test:browser` | exit 0, 19 กลุ่มผ่าน, 0 uncaught JavaScript errors; เสียง/อุปกรณ์/provider จำลองเฉพาะใน test |
| Gemini จริงผ่าน built server | บังคับ primary 429 เฉพาะใน test → REST `gemini-3.5-flash-lite` จริง → ผู้ฟัง Socket.IO สองราย ได้คำแปลเดียวกัน 1141ms; ยืนยัน refined=true และจบ session ได้ |
| คีย์ | public config ไม่มีคีย์, ไม่เขียนคีย์ลง source/.env/git; ใส่เฉพาะ environment ของ process ทดสอบ และร่างฟอร์ม Render ตามคำขอ |
| Detector layout | [] ก่อน/หลังแก้; ตรวจภาพ desktop/mobile/tablet/error/max font แยกจากผล detector |
| Finish review / documentation | reviewer อ่าน 9 ภาพ: `disposition: ship` เฉพาะ Audience revision; documenter ตรวจ DESIGN.md และ sidecar เทียบโค้ดครบ |
| Render Environment | กรอกร่างคีย์/โมเดล/timeout 6000/fallback true/max RPM 1 แล้ว ยังไม่ Save only, restart หรือ deploy |

Chrome ครอบคลุมเส้นทางเดิม 15 กลุ่มและกรณีเพิ่ม: อังกฤษหนึ่ง `<p>` ไทยอีก `<p>`, เรียง seq จากต้นไปท้าย, interim/final แทน span เดิม, สามช่วงพูดต่อกันเป็นบทความ, ไม่มี error ใหญ่ซ้ำ, primary ล้ม→Gemini สำรอง, ทั้งสองล้มคงไทย, จอ 320px ที่ 64px, หยุดตามเมื่อย้อนอ่าน/Back to live/ตามข้อความใหม่ และตามท้ายเมื่อขนาดช่องเปลี่ยน ใช้ viewport 390, 768, 1440, 844×390 และ 640×480 สำหรับการ reflow เทียบเท่าพื้นที่แคบเมื่อซูม; **ไม่ได้กด browser zoom 200% จริง**

ภาพอยู่ใน `.impeccable/review/` (ignored ไม่ส่งขึ้น Git): `audience-desktop.png`, `mobile.png`, `audience-tablet.png`, `audience-interim-mobile.png`, `audience-error-mobile.png`, `audience-max-font-320.png`, `audience-follow-mobile.png`, `audience-landscape.png`, `audience-zoom-reflow.png` ตัวอย่างอังกฤษในภาพเป็นข้อมูล QA ไม่ใช่ผล API production

เพิ่ม `npm run test:gemini-fallback` (ต้อง build และตั้ง GEMINI_API_KEY ใน process ก่อน) เพื่อทดสอบซ้ำโดยไม่แก้ provider production ใช้ `fetch`, `socket.io-client`, `node:assert` เดิม ไม่มี SDK/dependency ใหม่

ข้อผิดพลาดที่พบระหว่าง QA แก้แล้ว: test ใช้ speech resultIndex เดิมซ้ำจึงถูก dedupe ตามที่ออกแบบ, รอหน้า reload ตอน body ยังไม่มี, test ต้องเปิดไมค์ใหม่หลัง Clear, เปลี่ยนขนาดจอแล้วช่องไม่ตามท้าย, และ cleanup ของ harness ต้องปิด Chrome test ก่อนปิด HTTP server เพื่อไม่ให้ค้าง ผล 19 กลุ่มข้างบนเป็นรอบหลังแก้และจบ exit 0

ข้อจำกัดยังค้าง: ไมค์/Web Speech จริง, iPhone/Android จริง, ตัด Wi-Fi จริง, QR และ provider รุ่นใหม่บน Render ยังไม่ได้ทดสอบ ต้องตรวจโควตา project ใน AI Studio ก่อนเพิ่ม RPM — **ค่า 1 RPM ไม่พอแปลสำรองทุกท่อนของการพูดต่อเนื่อง** หากทั้งสอง provider ล้มยังรักษาไทยได้ แต่ไม่อ้างว่ามีคำแปลทุกท่อนหรือไม่มีวันล่ม ระบบยังเก็บ session ใน memory และ Render Free อาจพักบริการเมื่อไม่มีการใช้งาน

พยายามเปิดหน้า rate-limit ใน AI Studio ผ่านแท็บ Chrome ใหม่แล้ว เครื่องมือ `get_window_state` timeout จึงไม่ได้อ่าน/ยืนยันโควตา ไม่กดบันทึกร่าง Render หรือ deploy จากการตรวจนี้

---

ผลด้านล่างเป็นประวัติของรุ่นก่อนหน้า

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

## ผลเพิ่มเติมหลังผู้ใช้กด Deploy บน Render

วันที่ 2 ธันวาคม 2026: commit `25a8548` ที่ผู้ใช้อนุญาตให้ push แล้ว ขึ้น Live ที่ https://livebridge-ukdj.onrender.com บน Free / Singapore / Node 22.23.5; build และ npm start สำเร็จ ใช้พอร์ตที่ Render กำหนด 10000, Health Check `/api/health`, Auto-Deploy Off

ตรวจเครือข่ายสาธารณะจริงด้วย fetch และ socket.io-client ที่มีอยู่ (สคริปต์ชั่วคราว `.impeccable/review/public-smoke.mjs` ไม่ถูก commit):

- GET `/api/health`: HTTP 200 และ ok=true
- หน้า `/` และ `/s/invalid`: HTTP 200 พร้อม built JavaScript โหลดได้จริง
- หน้า Presenter เปิดใน Chrome แล้วเห็นฟอร์มรหัสเข้าใช้งานผ่าน HTTPS
- CSP/security headers มีอยู่ และ config แจ้ง requiresAccessKey=true
- POST access/check, sessions และ translate/check โดยไม่ใส่รหัส: HTTP 401 ทั้งสาม endpoint
- Socket.IO ผ่าน WSS เชื่อมต่อได้ และ audience:join ด้วย ID ผิดรูปแบบได้รับ ack INVALID_SESSION ตาม protocol
- provider คือ Google Translate free endpoint; Gemini ปิด; PUBLIC_URL ว่างจึงใช้ public origin สร้าง QR ได้

การตรวจด้วย fetch พิสูจน์ HTTP/asset/access control ส่วน Socket.IO ทดสอบเพิ่มจาก HTTP เพราะ HTTP ผ่านอย่างเดียวไม่รับประกันว่า proxy ของ host รองรับ WebSocket; หากไม่ตรวจอาจเห็นหน้าเว็บได้แต่คำบรรยายไม่ส่งถึงผู้ฟัง การตรวจครั้งนี้ไม่ได้อ่าน/คัดลอกรหัสผู้ใช้จาก Render และไม่ได้สร้าง production Session ทดสอบ

ยังไม่ยืนยันการแปลจริงบน Render หลัง login, ไมค์จริง, มือถือจริง หรือการสแกน QR ผ่านกล้อง ข้อจำกัดเหล่านี้ยังคงอยู่ แม้การตรวจ public HTTP/WSS ผ่านแล้ว ผู้ใช้ให้เลื่อนการต่อ DB ออกไปก่อน

ข้อสังเกต npm audit: log Render ระหว่าง npm ci แจ้ง high 3 รายการ แต่ตรวจ local full audit, omit-dev และ package-lock-only กับ https://registry.npmjs.org/ ได้ total=0 ทุกแบบ ผลต่างยังหาสาเหตุไม่ได้ ไม่ถือว่าได้แก้คำเตือนบน Render แล้ว ไม่มีการอัปเกรดแพ็กเกจหรือ redeploy ซ้ำอัตโนมัติ
