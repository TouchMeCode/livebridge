# HANDOFF — LIVEBRIDGE (ส่งต่องาน)

วันที่อัปเดต: 2026-12-03 · ต้องใช้นำเสนอจริง: **2026-12-03**
อ่าน [AGENTS.md](AGENTS.md) ก่อน (มีกติกาการทำงานกับ user และคำสั่งต่าง ๆ)

> **ขอบเขตอนุญาตล่าสุด (2026-12-03):** ผู้ใช้สั่ง `push` สำหรับโค้ดเอกสารสดและ Gemini สำรอง ให้ส่งขึ้น `main` ของ `TouchMeCode/livebridge` ได้ การ deploy และบันทึกค่า Render ยังไม่ได้รับอนุญาตในรอบนี้; Auto-Deploy Off ผลทดสอบด้านล่างเป็นผลก่อน push

> **ผลพัฒนาก่อน push (2026-12-03 — ยังไม่ deploy):** ผู้ใช้เลือก “แปลทีละท่อนทันที แต่แสดงต่อกันในช่องใหญ่เดียว” จึงแก้ Audience เป็นอังกฤษย่อหน้าเดียวเรียงต้นไปท้าย และไทยต้นฉบับอีกส่วน ใช้ span เดิมตาม ID เมื่อคำแปลแก้ไข; มีตามสด/หยุดตามเมื่อย้อนอ่าน/Back to live; ข้อผิดพลาดแจ้งครั้งเดียว เก็บล่าสุด 300 ท่อนตามเดิม ไม่ได้เพิ่ม DB หรือหน่วงรวมเสียงเป็นย่อหน้า
>
> แก้กรณี Render google-free 429 ให้ Gemini แปล final สำรอง มี cooldown ตาม Retry-After, cache/dedupe และไม่ refine ซ้ำ รุ่นเริ่มต้น `gemini-3.5-flash-lite` MINIMAL ผ่าน API จริงจาก server ที่ build แล้ว → ผู้ฟัง Socket.IO สองรายใน 1141ms ไม่เผย key ใน public config คีย์อยู่ใน process ทดสอบและร่างฟอร์ม Renderเท่านั้น ไม่บันทึกลงไฟล์/เอกสาร/git
>
> Render ยังเป็น `25a8548`; เปิดหน้า Environment และกรอกร่าง GEMINI_API_KEY/MODEL/TIMEOUT_MS/FALLBACK_ENABLED/MAX_RPM แล้ว **ยังไม่กด Save only** และไม่ restart/deploy ค่า timeout 6000, fallback true, cap 1 RPM ต้องตรวจโควตา project ใน AI Studio ก่อนเพิ่ม — **1 RPM ไม่พอแปลสำรองทุกท่อนของการพูดต่อเนื่อง** ห้ามอ้างว่า production พร้อมหรือรับประกันไม่มีล่มเมื่อ quota ยังไม่ยืนยัน
>
> ตรวจ `typecheck`, build ผ่าน; server 53 tests: pass 52/fail 0/skip 1 (Gemini env test ไม่มี key; ทดสอบ Gemini จริงแยกต่างหากสำเร็จ) รวม transient primary retry เมื่อไม่ใช้ Gemini Chrome 19 กลุ่มผ่าน 0 uncaught errors ด้วยไมค์/เสียง/provider จำลองเฉพาะ test; ยังต้องทดสอบไมค์จริง iPhone/Android จริง และ public deployment รุ่นใหม่ ขออนุญาตผู้ใช้ก่อน push/deploy รอบใหม่ตามข้อตกลงเดิม ดูคำอธิบายรายฟังก์ชันใน docs/IMPLEMENTATION.md
>
> Finish reviewer: `disposition: ship` เฉพาะหน้าผู้ฟังจากภาพ 9 สถานะ; documenter ตรวจ DESIGN.md/sidecar เทียบโค้ดและแก้ถ้อยคำ Character ให้ตรง ลองเปิดหน้าโควตา AI Studio ในแท็บใหม่แล้วเครื่องมืออ่านหน้าต่าง timeout จึงยังยืนยันโควตาไม่ได้ ร่าง Render อยู่แท็บเดิม ยังไม่ได้บันทึก

> **สถานะล่าสุดหลัง deploy (2026-12-02):** ผู้ใช้อนุญาต push แล้ว และกด Deploy บน Render ด้วยตนเอง commit `25a8548` บน `main` ขึ้น Live ที่ **https://livebridge-ukdj.onrender.com** service `srv-dc7uq1k9v7es73fkuo60` เป็น Free / Singapore / Node 22.23.5, Auto-Deploy Off, Health Check `/api/health`, ตั้งรหัสผู้พูดแล้ว (ห้ามคัดลอกรหัสลงเอกสาร) ใช้ google-free; Gemini ปิด และผู้ใช้ยืนยันให้ต่อ DB ภายหลัง
>
> ตรวจ public HTTPS แล้ว: health, หน้า Presenter/Audience และ JS assets, security headers, API ไม่ใส่รหัสตอบ 401, WSS และ Socket.IO ack ผ่าน ยังไม่ได้ login ด้วยรหัสผู้ใช้เพื่อทดสอบแปล/พูดจริงบน host และยังไม่ได้สแกน QR ด้วยมือถือจริง `PUBLIC_URL` ยังว่างได้เพราะ QR ใช้ origin ของเว็บสาธารณะนี้
>
> Log build บน Render แจ้ง high vulnerabilities 3 รายการ แต่ `npm audit` ทั้ง full/omit-dev/package-lock-only ผ่าน registry.npmjs.org ในเครื่องได้ 0 จึงยังยืนยันสาเหตุของผลต่างไม่ได้ ไม่ได้อัปเกรด dependency หรือ redeploy เพื่อแก้แบบเดาสุ่ม ดู [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md) เพิ่มเติม บันทึกสถานะหลัง deploy นี้ยังเป็นการแก้เอกสารในเครื่อง ยังไม่ได้ push เพิ่ม

> บันทึกก่อน deploy (2026-12-02): **พัฒนา A→D และ E แล้ว** ขณะบันทึกส่วนนี้ยังไม่มีการ push/deploy เพิ่มหน้า Presenter/Audience, speech hook, คิว final, เอกสาร Render และ Gemini แบบ optional ดูคำอธิบายรายฟังก์ชันใน [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) และผล/ข้อจำกัดการทดสอบใน [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md)
>
> `npm run typecheck` และ `npm run build` ผ่าน; `npm test`: 41 tests, pass 40, fail 0, skip 1 (Gemini จริง ไม่มี key) ทดสอบ Chrome อัตโนมัติและ production pipeline จริงแล้ว สิ่งที่ยังต้องทดสอบ: ไมค์/Web Speech จริง, มือถือ iPhone/Android จริง, ตัด Wi-Fi จริง, QR ผ่าน Public HTTPS และ Render/Tunnel

---

## 1. การตัดสินใจที่ user ยืนยันแล้ว (ห้ามเปลี่ยนโดยไม่ถาม)

| เรื่อง | ข้อสรุป |
| --- | --- |
| Deploy | **Render (Free Web Service)** เป็นตัวหลัก และ Cloudflare Tunnel (`npm run tunnel`) เป็นตัวสำรอง |
| ภาษา | **Thai → English** เป็นหลัก ภาษาอื่นแสดงเป็น "Coming soon" (ทำแล้วใน `shared/protocol.ts`) |
| หน้าผู้ฟัง (ยืนยันล่าสุด) | **แปลทันทีทีละท่อน แต่แสดงต่อกันในช่องใหญ่เดียว** อังกฤษเรียงต้นไปท้าย ไทยแยกส่วน ไม่มีการ์ดรายท่อน; ข้อนี้แทนกติกา newest-first ของ Audience ใน SPEC เดิม ส่วน Presenter ยัง newest-first |
| AI | **เพิ่ม Google Gemini (free tier)** มาช่วยขัดเกลาคำแปลของประโยคที่ final แล้ว โดยใช้บริบทจากประโยคก่อนหน้า (สเปกอยู่ในข้อ 4) |
| Speech-to-Text | Web Speech API ของ Chrome/Edge บนเครื่องผู้พูด (ฟรี ไม่ต้องใช้ key รองรับ th-TH และข้อความ interim) |
| แปลเร็ว (ชั้นแรก) | `TRANSLATE_PROVIDER` ซึ่งถ้าไม่มี key จะ fallback ไปใช้ `google-free` (endpoint ฟรีแบบไม่เป็นทางการ ทดสอบจริงแล้วใช้ได้ 0.3–0.7 วิ) |

## 2. สถานะปัจจุบัน

### เสร็จแล้วและทดสอบแล้ว ✅
- `shared/protocol.ts`: events, types, LIMITS, รายการภาษาพร้อม flag `available`
- `server/config.ts`: อ่าน env (PORT, PUBLIC_URL, PRESENTER_ACCESS_KEY, SESSION_TTL_MINUTES, MAX_SESSIONS, TRANSLATE_PROVIDER, GOOGLE_TRANSLATE_API_KEY, AZURE_TRANSLATOR_KEY/REGION/ENDPOINT, TRANSLATE_TIMEOUT_MS, INTERIM_TRANSLATE_INTERVAL_MS)
- `server/translate.ts`: provider 3 ตัว เรียกผ่าน `fetch` และมี timeout ด้วย `AbortSignal.timeout` ข้อความ error เป็นภาษาไทยที่ไม่มี key รั่วออกไป
- `server/sessions.ts`: สร้าง session (ID 10 ตัวจาก alphabet ที่ไม่มีตัวอักษรหน้าตาคล้ายกัน), token, ตรวจสิทธิ์, dedupe, `seq`, `rev`, throttle interim, cache และ in-flight dedupe ของคำแปล, backfill ภาษาใหม่, หมดอายุและ tombstone, รายงานสถานะการแปล
- `server/app.ts`:
  - HTTP: `GET /api/health`, `GET /api/config`, `POST /api/access/check`, `POST /api/sessions`, `POST /api/translate/check`
  - security headers, CSP, redirect ไป HTTPS เมื่อเป็น production, rate limit ต่อ IP, SPA fallback
  - Socket.IO handlers ทั้งหมด พร้อม rate limit ต่อ socket
- `test/server.test.ts`: **23/23 ผ่าน** ครอบคลุม access key, ID ไม่ซ้ำ, invalid/unknown session, token ผิด, audience ส่งข้อความไม่ได้, ข้อความยาวเกิน, ส่งถึงผู้ฟังหลายเครื่อง, interim→final, กันข้อความซ้ำ, ผลแปลช้าไม่ทับของใหม่, ลำดับ, เข้าร่วมกลางคัน, จำนวนผู้ฟัง, clear, แปลล้มเหลว, reconnect, refresh แท็บผู้พูด, end session, expiry, ภาษา coming soon, rate limit และแปลจริงผ่าน provider
- ฝั่ง client ที่เสร็จ: `index.html`, `favicon.svg`, `src/main.tsx`, `src/App.tsx` (routing `/s/<id>` → Audience ส่วนที่เหลือ → Presenter), `src/index.css`, `src/speech.d.ts`, `src/lib/socket.ts`, `src/lib/useSegments.ts`

### เพิ่มเสร็จในการทำงานต่อ ✅
- A: `useSpeechRecognition.ts` ตรวจไมค์, RMS, restart/backoff, flush interim และ cleanup
- B: Presenter พร้อม access gate, restore session, QR/copy/dialog, สถานะ, คิว final รอ echo/retry และปุ่มควบคุมจริง
- C: Audience พร้อม reconnect/history, ขนาด 6 ระดับ, Show Thai, ภาษา, wake lock และ safe area
- D: `.env.example`, `render.yaml` (auto deploy ปิด), README ภาษาไทย
- E: Gemini REST ผ่าน fetch, จำกัด RPM รวมทั้ง server, บริบท 3 final, คงแปลเร็วเมื่อ Gemini ล้ม และสถานะเฉพาะผู้พูด
- เพิ่ม `test/outbox.test.ts`, `test/refiner.test.ts`, `tools/browser-test.mjs`, `tools/production-smoke.mjs`

### ยังต้องทำร่วมกับผู้ใช้ ❌
- บันทึกร่าง Gemini บน Render และนำโค้ดใหม่ขึ้นเมื่อได้รับอนุญาต; รุ่นใหม่ `gemini-3.5-flash-lite` MINIMAL ผ่าน API จริงแล้ว ต้องตรวจ RPM/TPM/RPD ตาม project ใน AI Studio และปรับ local cap ให้เหมาะสมก่อนใช้สำรองต่อเนื่อง
- ทดสอบไมค์จริง, Web Speech service จริง, iPhone Safari/Android Chrome จริง และตัดเครือข่ายจริง
- ทดสอบ Public HTTPS/QR รุ่นใหม่ผ่าน Render หลังได้รับอนุญาต deploy; commit แรก `25a8548` push/deploy แล้วตามบันทึกประวัติ ส่วนรุ่นเอกสารสด/แปลสำรองได้รับอนุญาต push อย่างเดียว

## 3. งานที่เหลือ (ทำตามลำดับนี้ ระบบหลักต้องใช้ได้ก่อนเพิ่ม Gemini)

### งาน A — `client/src/lib/useSpeechRecognition.ts`
Hook ที่ห่อ Web Speech API โดยรับ `{ lang, onSegment(segmentId, text, isFinal) }` และคืน `{ status, error, level, start, stop }`

- `start()`:
  1. เช็ก `window.SpeechRecognition ?? window.webkitSpeechRecognition` ถ้าไม่มี ให้ `status='unsupported'` พร้อมข้อความ "ใช้ Chrome หรือ Edge บนคอมพิวเตอร์"
  2. เช็ก `window.isSecureContext` (ต้องเป็น HTTPS หรือ localhost)
  3. เรียก `getUserMedia({ audio: true })` **ก่อน** เพื่อแยกประเภท error ให้ชัด:
     - `NotAllowedError` / `SecurityError` → "ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน" พร้อมวิธีกด Allow ที่ไอคอนแม่กุญแจ
     - `NotFoundError` / `OverconstrainedError` → "ไม่พบไมโครโฟน"
     - `NotReadableError` → "ไมโครโฟนถูกโปรแกรมอื่นใช้อยู่"
  4. ใช้ stream เดียวกันทำ level meter: `AudioContext` + `AnalyserNode` คำนวณ RMS แล้วอัปเดต state ทุก 100ms ด้วย `setInterval` (ไม่อัปเดตทุก frame เพราะ re-render ถี่เกินไป)
  5. ดัก `track.onended` กรณีถอดไมค์ระหว่างใช้งาน
- recognizer: `continuous=true`, `interimResults=true`, `lang`
  - ทุกครั้งที่ start ให้สร้าง `runId` ที่ไม่ซ้ำ เช่น `Date.now().toString(36)+counter`
  - `segmentId = ${runId}-${resultIndex}` (ต้องผ่าน regex `SEGMENT_ID_PATTERN`)
- `onresult`: วนตั้งแต่ `ev.resultIndex` ถึง `results.length` แล้วส่งทุกตัว พร้อมจำ interim ที่ค้างอยู่ไว้ใน Map
- `onend`: ถ้ายังต้องการฟังอยู่ ให้ **restart อัตโนมัติ** เพราะ Chrome ตัด session เองเมื่อเงียบหรือครบเวลา
  - ก่อน restart ให้ **flush interim ที่ค้างอยู่เป็น final** ไม่อย่างนั้นข้อความจะค้างเป็น interim บนจอผู้ฟัง
  - ถ้าจบปกติหรือเพราะ `no-speech` ให้ restart ใน 100ms ถ้าจบเพราะ `network` ให้ backoff 0.5→5s
- `onerror`:
  - `no-speech` และ `aborted` ให้เงียบ ไม่ใช่ error
  - `not-allowed`, `service-not-allowed`, `audio-capture`, `language-not-supported` เป็น hard fail: หยุดฟังและแสดงข้อความ
  - `network` เป็น soft: แสดงว่า "กำลังเชื่อมต่อบริการถอดเสียงใหม่"
- ถ้าเปลี่ยน `lang` ระหว่างฟัง ให้เรียก `rec.stop()` แล้วให้ `onend` restart ด้วยภาษาใหม่
- unmount: หยุดทุกอย่าง (recognizer, tracks, AudioContext, interval)
- เรียก `rec.start()` ซ้อนตอนกำลังทำงานจะได้ `InvalidStateError` ต้อง guard ไว้

### งาน B — `client/src/pages/PresenterPage.tsx` (สไตล์ Control Center)
ใช้ `createSocket()`, `useSegments()` และ `useSpeechRecognition()`

- **Access gate:** ถ้า `GET /api/config` ตอบ `requiresAccessKey=true` ให้แสดงฟอร์มรหัส แล้วตรวจด้วย `POST /api/access/check` (header `x-access-key`) ผ่านแล้วเก็บใน `sessionStorage`
- **Start Session:** `POST /api/sessions` → เก็บ `{sessionId, presenterToken, expiresAt}` ใน `sessionStorage` (refresh แล้วกลับมาคุมต่อได้) → emit `presenter:join`
- **ทุก `connect` (รวม reconnect) ต้อง `presenter:join` ใหม่**:
  - ถ้าสำเร็จ: `reset(snapshot.segments)` แล้วส่ง `presenter:live` และ `presenter:config` ปัจจุบันซ้ำ
  - ถ้า ack บอก `SESSION_ENDED` / `SESSION_EXPIRED` / `SESSION_NOT_FOUND` ให้ล้าง storage และแจ้งผู้ใช้
- ⚠️ **กับดักสำคัญ:** Socket.IO client จะส่ง emit ที่ buffer ไว้ระหว่างหลุด**ก่อน**ที่เราจะ join ใหม่ทัน server จึงทิ้งข้อความพวกนั้น
  - วิธีแก้: ห้าม emit `presenter:speech` ถ้ายังไม่ joined
  - interim ระหว่างหลุดทิ้งได้ แต่ **final ต้องเก็บเข้าคิวเอง** แล้ว flush หลัง join สำเร็จ
- **End Session:** `confirm()` → หยุดไมค์ → `presenter:end` → ล้าง storage
- **Mic On/Off:** ปุ่มใหญ่ ใช้ได้เมื่อมี session เปิด mic แล้ว emit `presenter:live {live:true}` และปิดก็ emit false แสดง level meter
- **แถบสถานะ (pills):**
  - Server: socket connected / reconnecting
  - Microphone: off / listening / error
  - Speech: สถานะ recognizer
  - Translation: ตอนโหลดหน้าเรียก `POST /api/translate/check` จากนั้นอัปเดตตาม event `translation:status` และแสดงชื่อ provider
- **เลือกภาษา:** ใช้ `SOURCE_LANGUAGES` / `TARGET_LANGUAGES` ตัวที่ `available:false` ให้เป็น `<option disabled>` พร้อมข้อความ "(Coming soon)" เมื่อเปลี่ยน emit `presenter:config` และส่ง `lang` ใหม่ให้ hook
- **Transcript:**
  - กล่อง "Live input" แสดงข้อความ interim ล่าสุดจาก recognizer ตรง ๆ เพื่อให้เห็นทันทีแม้เซิร์ฟเวอร์หลุด
  - รายการ segment ที่ได้จาก server (ไทยพร้อมอังกฤษ) เรียงใหม่สุดก่อน interim แสดงสีจางลง
  - ถ้า `translationFailed.en` ให้ขึ้นว่า "แปลไม่สำเร็จ"
- **QR:**
  - `joinUrl = (config.publicUrl || location.origin) + '/s/' + sessionId`
  - สร้างด้วย `QRCode.toDataURL` จากแพ็กเกจ `qrcode` (ติดตั้งแล้ว เหตุผลที่ใช้: QR ต้องใช้ Reed–Solomon encoding ซึ่งเขียนเองเสี่ยงผิด)
  - ถ้า host เป็น localhost / 127.* / 192.168.* / 10.* ให้เตือนตัวแดงว่ามือถือภายนอกเข้าไม่ได้
  - มีปุ่ม "แสดง QR เต็มจอ" สำหรับฉายขึ้นโปรเจกเตอร์
- **Copy QR Link:** `navigator.clipboard.writeText` ถ้าใช้ไม่ได้ fallback เป็น textarea + `document.execCommand('copy')` และแสดงว่า "Copied"
- **Clear Transcript:** `confirm()` → `presenter:clear` (ack) → `reset()`
- แสดงจำนวนผู้ฟัง (event `audience:count`) และเวลาหมดอายุของ session
- event `presenter:replaced`: หยุดไมค์และแจ้งว่า "Session ถูกเปิดในแท็บอื่น"
- event `session:ended`: หยุดไมค์ ล้าง storage และแจ้ง
- ฟัง `window` `online`/`offline` แล้วแสดงแถบเตือนเมื่ออินเทอร์เน็ตหลุด
- ข้อความแจ้งผู้พูดเป็นภาษาไทย และ header มี **LIVEBRIDGE** พร้อม "Breaking Language Barriers in Real Time."

### งาน C — `client/src/pages/AudiencePage.tsx` (เน้นพื้นที่แสดงคำแปล ข้อความ UI เป็นภาษาอังกฤษ)
- เมื่อ connect หรือ reconnect ทุกครั้ง: emit `audience:join {sessionId, lang}` แล้ว `reset(snapshot.segments)`
- error ให้แสดงเต็มจอ อ่านเข้าใจง่าย:
  - `INVALID_SESSION` / `SESSION_NOT_FOUND`: "Session not found — please scan the QR code again"
  - `SESSION_ENDED` / `SESSION_EXPIRED`: ข้อความตามกรณี
- event `session:ended` ให้แสดงว่า "The presenter has ended this session"
- **สถานะ:**
  - Connected / Reconnecting… / Disconnected (ดูจาก socket และ `navigator.onLine`)
  - **Waiting for Presenter** เมื่อ `!presenterConnected || !live` และ **Live** เมื่อพร้อม
- **การแสดงผล:**
  - ประโยคล่าสุดตัวใหญ่ภาษาอังกฤษอยู่บนสุด แล้วประวัติเรียงใหม่สุดก่อน
  - interim แสดงจางลง ถ้ายังไม่มีคำแปลให้แสดง "Translating…"
  - ใช้ class `caption-text` เพราะภาษาไทยไม่มีเว้นวรรค ต้องให้ตัดบรรทัดได้
- **ปุ่ม:**
  - Show Thai (toggle ค่าเริ่มต้นเปิด เก็บใน localStorage)
  - A− / A+ ปรับขนาด 6 ระดับ เก็บใน localStorage
  - เลือกภาษา (en ใช้ได้ ที่เหลือเป็น Coming soon) ส่งด้วย `audience:lang`
- เรียก `navigator.wakeLock.request('screen')` กันจอมือถือดับ ถ้าไม่รองรับก็ข้ามไปเงียบ ๆ และเมื่อ `visibilitychange` กลับมาให้ขอใหม่
- ต้องใช้ได้บน iOS Safari, Android Chrome, tablet และ desktop เผื่อ safe-area (`viewport-fit=cover` ตั้งไว้แล้ว)

### งาน D — ไฟล์ deploy และเอกสาร
- `.env.example`: ทุกตัวแปรใน `server/config.ts` และตัวแปร Gemini ในข้อ 4 พร้อมคำอธิบายภาษาไทย
- `render.yaml` (Render Blueprint):
  ```yaml
  services:
    - type: web
      name: livebridge
      runtime: node
      plan: free
      buildCommand: npm ci --include=dev && npm run build   # NODE_ENV=production ทำให้ npm ข้าม devDeps ถ้าไม่ใส่ --include=dev จะ build ไม่ได้
      startCommand: npm start
      healthCheckPath: /api/health
      envVars:
        - { key: NODE_ENV, value: production }
        - { key: NODE_VERSION, value: "22" }
        - { key: PRESENTER_ACCESS_KEY, sync: false }
        - { key: PUBLIC_URL, sync: false }
        - { key: GEMINI_API_KEY, sync: false }
  ```
- `README.md` (ภาษาไทย):
  - ติดตั้ง, dev, build/start
  - deploy Render ทีละขั้น: push ขึ้น GitHub → New → Blueprint → ใส่ env → ได้ URL แล้วตั้ง `PUBLIC_URL`
  - วิธีขอ key แต่ละ provider: Gemini ที่ aistudio.google.com, Google Cloud Translation, Azure Translator
  - แผนสำรอง Cloudflare Tunnel
  - ข้อจำกัด:
    - Web Speech ใช้ได้แค่ Chrome/Edge ฝั่งผู้พูด
    - Render free หลับหลังไม่มีใช้งาน 15 นาที **ต้องเปิดเว็บทิ้งไว้ก่อนนำเสนอ 2–3 นาที**
    - google-free และ Gemini free tier ไม่มี SLA และข้อมูลใน free tier ของ Gemini อาจถูกนำไปใช้พัฒนาโมเดล
  - checklist ก่อนขึ้นเวที
- ⚠️ ห้ามทำ git push หรือ deploy จริงโดยไม่ถาม user ก่อน (เป็นการกระทำที่ออกสู่ภายนอก)

## 4. สเปก Gemini (งาน E — ทำหลังระบบหลักใช้ได้ครบแล้ว)

**แนวคิด:** แปลเป็นสองชั้น
1. **ชั้นเร็ว:** provider เดิม (google-free/google/azure) แปลทั้ง interim และ final แสดงผลทันที
2. **ชั้นขัดเกลา:** พอประโยค **final** ได้คำแปลชั้นเร็วแล้ว ส่งให้ Gemini แปลใหม่โดยแนบ 3 ประโยค final ก่อนหน้า (ต้นฉบับพร้อมคำแปล) เป็นบริบท แล้วแทนที่คำแปลเดิม
3. ถ้า Gemini ช้า ล่ม หรือติดลิมิต ให้ **คงคำแปลชั้นเร็วไว้** ผู้ฟังต้องไม่เห็น error

**env ใหม่ (ใส่ใน `config.ts` และ `.env.example`):**
- `GEMINI_API_KEY`: ว่างไว้ = ปิดชั้นขัดเกลา
- `GEMINI_MODEL`: **ให้ตรวจชื่อโมเดล Flash รุ่นปัจจุบันที่อยู่ใน free tier จาก docs ของ Google ก่อน** ห้ามเดา
- `GEMINI_TIMEOUT_MS` (ค่าเริ่มต้น 6000)
- `GEMINI_MAX_RPM`: จำกัดจำนวนครั้งต่อนาทีให้ต่ำกว่าลิมิต free tier ที่ตรวจได้ ถ้าเกินโควตาให้ข้ามการขัดเกลาประโยคนั้น ไม่ต้องรอคิว

**การเรียก API:** REST ผ่าน `fetch` ไม่ต้องลง SDK ให้เหมือน provider อื่น
- `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` header `x-goog-api-key`
- body: `systemInstruction`, `contents`, `generationConfig: { temperature: 0.2 }`
- ตรวจกับ docs ว่าโมเดลที่เลือกต้องปิดหรือลด thinking เพื่อลด latency หรือไม่
- อ่านผลจาก `candidates[0].content.parts[].text`
- prompt: "Translate the LAST Thai sentence into natural English for live captions. Output only the translation. Context (earlier sentences) is for meaning only — do not translate it."
- ตัด quote และช่องว่างหัวท้ายออก และถ้าผลว่างเปล่าให้ถือว่าล้มเหลว

**จุดที่ต้องแก้:**
- `server/translate.ts`: เพิ่ม `interface Refiner { name; refine(text, from, to, context: {source:string; translation:string}[]): Promise<string> }` และ `createRefiner(config): Refiner | null`
- `server/sessions.ts`:
  - ใน `translateSegment` เมื่อประโยค final และแปลชั้นเร็วสำเร็จ ให้เรียก refiner แบบ async โดยไม่ block
  - ก่อนนำผลไปใช้ ให้เช็กเงื่อนไขชุดเดียวกับที่มีอยู่: session ยังไม่จบ, segment ยังอยู่ (ไม่ถูก clear), `rev` ยังตรง
  - แล้วตั้ง `segment.refined = { en: true }` และ emit `segment`
- `shared/protocol.ts`:
  - เพิ่ม `refined?: Record<string, boolean>` ใน `Segment`
  - เพิ่ม `refinerName: string` (ว่าง = ปิด) ใน `PublicConfig`
- UI:
  - Presenter แสดง pill "AI Refine: Gemini (on/off/error)"
  - Audience ไม่ต้องแสดงอะไรเพิ่ม (หรือจะใส่จุดเล็ก ๆ ว่าขัดเกลาแล้วก็ได้)
- **test เพิ่ม** (ใช้ fake refiner ใน test):
  - refine สำเร็จแล้วแทนที่คำแปล
  - refine ล้มเหลวแล้วคงคำแปลชั้นเร็ว
  - refine กลับมาหลัง clear แล้วไม่ถูกนำไปใช้
  - เกิน RPM แล้วข้าม
  - มี context ถูกส่งไปจริง

  และเพิ่ม test เครือข่ายจริงที่ **skip อัตโนมัติถ้าไม่มี `GEMINI_API_KEY`**

## 5. Definition of Done

1. `npm run typecheck` ผ่าน, `npm test` ผ่านทั้งหมด, `npm run build` ผ่าน และ `npm start` เปิด http://localhost:3000 ได้
2. ทดสอบ end-to-end บนเครื่อง:
   1. เปิด Presenter ใน Chrome → Start Session → Mic On → พูดไทย → เห็นไทยและอังกฤษ
   2. เปิด `/s/<id>` อีก 2 แท็บหรือ 2 เครื่อง แล้วเห็นข้อความพร้อมกัน
   3. ปิด Wi-Fi แล้วเปิดใหม่ ระบบต้องต่อกลับเองโดยไม่เสีย final
   4. End Session แล้วผู้ฟังได้รับแจ้ง
3. ทดสอบผ่าน `npm run tunnel` ด้วยมือถือจริง: สแกน QR → อ่านคำแปลได้ (iPhone Safari และ Android Chrome)
4. รายงานผลให้ user แยกให้ชัดว่า**ทดสอบอะไรแล้ว** และ**อะไรยังไม่ได้ทดสอบ** (ไมค์จริงและมือถือจริงต้องให้ user ช่วยทดสอบ)

## 6. Test results ณ ตอนส่งต่อเดิม (ก่อนพัฒนา A–E)

```
npm test  →  tests 23 · pass 23 · fail 0
provider=Google Translate (free endpoint) latency=267ms -> "Hello, welcome to the presentation."
```
สถานะข้างบนเป็นผลก่อนงานต่อเท่านั้น ผลปัจจุบันดู [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md)
