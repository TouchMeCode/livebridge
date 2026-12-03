# LIVEBRIDGE

Breaking Language Barriers in Real Time.

ผู้พูดใช้ Chrome/Edge บนคอมพิวเตอร์ พูดไทยผ่านไมค์ ผู้ฟังสแกน QR เพื่ออ่านคำบรรยายอังกฤษบนมือถือโดยไม่ต้องติดตั้งแอป ภาษาอื่นแสดง Coming soon

## เปิดใช้งานบนเครื่อง

ต้องใช้ Node.js >=22.12 และ npm ไม่ต้องใช้ Docker

```powershell
npm ci
Copy-Item .env.example .env
```

ตั้ง `PRESENTER_ACCESS_KEY` ใน `.env` ก่อนเปิดให้คนภายนอกเข้า ไม่มี key แปลภาษาก็ใช้ `google-free` ได้ แต่เป็น endpoint ที่ไม่เป็นทางการ ไม่มี SLA (การรับประกันความพร้อมของบริการ) และอาจถูกจำกัด

พัฒนาโดยเปิดสอง terminal:

```powershell
npm run dev:server
```

```powershell
npm run dev:client
```

เปิด http://localhost:5173 (Vite ส่ง `/api` และ `/socket.io` ไป server :3000) ห้ามใช้พอร์ต 8080 บนเครื่องนี้

ทดสอบและเปิด production build บนเครื่อง:

```powershell
npm run typecheck
npm test
npm run build
npm start
```

เปิด http://localhost:3000 → เริ่ม Session → เปิดไมโครโฟน → อนุญาตไมค์ → พูดไทย เมื่อปิดไมค์ browser จะหยุดใช้อุปกรณ์ เสียงไม่ถูกบันทึกลง server ของแอป แต่ browser ส่งเสียงให้บริการถอดเสียงของผู้ให้บริการ browser ส่วนข้อความถูกส่งให้ API แปลภาษา

รีเฟรชหน้าผู้พูดในแท็บเดิมจะกลับมาควบคุม Session ได้ ต้องกดเปิดไมค์ใหม่ อย่าเปิดแท็บผู้พูดซ้ำ เพราะแท็บล่าสุดจะรับสิทธิ์ควบคุมแทน

## ตั้งค่า API

API keys อยู่ใน `.env` ฝั่ง server เท่านั้น `/api/config` ส่งเฉพาะชื่อและสถานะ ห้ามใส่ key ในตัวแปร `VITE_*` หรือ commit `.env`

- **Google Cloud Translation:** สร้าง project และเปิด Cloud Translation API ใน [Google Cloud](https://cloud.google.com/translate/docs/setup) เปิด billing ตามเงื่อนไขบริการ สร้าง API key จำกัดสิทธิ์ให้ API นี้ แล้วตั้ง `TRANSLATE_PROVIDER=google` และ `GOOGLE_TRANSLATE_API_KEY`
- **Azure Translator:** สร้าง Translator resource ใน [Azure](https://learn.microsoft.com/en-us/azure/ai-services/translator/quickstart/rest-api) คัดลอก key, region และ endpoint ตั้ง `TRANSLATE_PROVIDER=azure`, `AZURE_TRANSLATOR_KEY`, `AZURE_TRANSLATOR_REGION` และ `AZURE_TRANSLATOR_ENDPOINT`
- **Gemini:** ขอ key ที่ [Google AI Studio](https://aistudio.google.com/apikey) เลือก project ที่ต้องการ ตั้ง `GEMINI_API_KEY` ฝั่ง server เท่านั้น หากเว้นว่างจะใช้คำแปลชั้นเร็วเพียงชั้นเดียว

### การขัดเกลาและแปลสำรองด้วย Gemini

ค่าเริ่มต้นเป็น [`gemini-3.5-flash-lite`](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) ใช้ thinking ระดับ MINIMAL เพื่อลดเวลารอ เรียก REST `generateContent` ผ่าน `fetch` ไม่ติดตั้ง SDK ทดสอบ API จริงและเส้นทางแปลสำรองผ่าน server ที่ build แล้วเมื่อ **3 ธันวาคม 2026** สำเร็จ ส่วนรุ่น 3.8 ที่ลองก่อนหน้าเคยตอบ 503

ระบบแสดงคำแปลชั้นเร็วทันที แล้วขัดเกลาเฉพาะ final โดยแนบต้นฉบับและคำแปลที่มีอยู่ของ final ก่อนหน้าสูงสุด 3 ประโยค ถ้าประโยคก่อนหน้ายังแปลไม่เสร็จ ช่องคำแปลบริบทจะว่าง ถ้า Gemini ช้าเกิน `GEMINI_TIMEOUT_MS=6000`, ผิดพลาด หรือติดโควตา จะคงคำแปลเร็ว ผู้ฟังไม่เห็น error ของ Gemini ผู้พูดเห็น `AI Refine: Gemini (on/off/error)` สถานะ on หมายถึงเปิดใช้งาน ยังไม่ได้รับประกันว่า key/โควตาใช้งานได้จนกว่าจะมีการขัดเกลาจริง

เมื่อ provider หลักล้ม และ `GEMINI_FALLBACK_ENABLED=true` ระบบใช้ Gemini แปล final โดยตรง ไม่เรียกซ้ำเพื่อขัดเกลาอีก ไม่ใช้ Gemini กับ interim เพื่อลดการใช้โควตา หลัง 429 จะพัก provider ตาม `Retry-After` (ค่าเริ่มต้น 60 วินาที) แทนการยิงซ้ำทุกท่อน ถ้าทั้งสองบริการล้ม ระบบเก็บไทยไว้และแจ้งผู้พูด/ผู้ฟัง ไม่สร้างคำแปลปลอม ข้อความใหม่ลองแปลได้อีกเมื่อ provider กลับมา ส่วนท่อนที่ล้มยังเก็บต้นฉบับไว้

`GEMINI_MAX_RPM=1` เป็นเพดานเริ่มต้นแบบระวัง รวมทุก Session ใน server เดียว นับย้อนหลัง 60 วินาที เต็มแล้วข้ามทันที ไม่รอคิว ค่านี้ **ยังยืนยันไม่ได้ว่าต่ำกว่าโควตาของบัญชีคุณ** เพราะ [เอกสาร rate limits](https://aistudio.google.com/docs/rate-limits) ให้ตรวจค่าตาม project ที่ [AI Studio](https://aistudio.google.com/rate-limit) และยังมี TPM/RPD (โทเคนต่อนาที/คำขอต่อวัน) ก่อนใช้งานจริงให้ตรวจโควตา เลือก RPM ที่ต่ำกว่าค่านั้น และเว้น key ว่างถ้า project ไม่มีสิทธิ์ free tier อย่าเพิ่มเพดานโดยอิงค่าของบัญชีอื่น

**1 RPM ไม่พอให้ Gemini แปลสำรองทุกท่อนของการพูดต่อเนื่อง** ต้องตั้งเพดานตามโควตา project จริง หรือใช้ Google/Azure อย่างเป็นทางการเป็นตัวแปลหลัก จึงยังรับประกันการแปลต่อเนื่องบน free tier ไม่ได้

ทดสอบ Gemini จริงด้วย `npm test` หลังตั้ง key (ถ้าไม่มี key test นี้จะ skip อัตโนมัติ) ทดสอบอัตโนมัติอื่นใช้ fake refiner เฉพาะใน test ครอบคลุมผลสำเร็จ/ล้มเหลว, clear/end/expiry, บริบท, โควตา และ timeout

เปลี่ยน `.env` แล้ว restart server ค่าจริงจาก environment ของ host มีผลเหนือไฟล์

### หน้าผู้ฟังแบบเอกสารสด

แปลทันทีทีละท่อน แต่แสดงอังกฤษต่อกันในย่อหน้าเดียว เรียงต้นไปท้ายตาม `seq` และรวมไทยต้นฉบับไว้อีกส่วนหนึ่ง การพักพูดไม่เปิดกล่องใหม่ อัปเดตคำแปลแทน span เดิมด้วย `segmentId` จึงไม่เพิ่มข้อความซ้ำ ปรับอักษร/ซ่อนไทยได้ตามเดิม เลื่อนย้อนในช่องอังกฤษแล้วหยุดตามอัตโนมัติ กด `Back to live` เพื่อกลับท้ายและตามข้อความใหม่ เก็บประวัติล่าสุดไม่เกิน 300 ท่อนตามข้อจำกัดเดิม ไม่ใช่เอกสารถาวรใน DB

## นำขึ้น Render เมื่อเจ้าของงานอนุญาต

ขั้นตอนนี้เป็นคู่มือสำหรับรุ่นใหม่ ผู้ใช้อนุญาตส่งรุ่นเอกสารสด/แปลสำรองขึ้น GitHub แล้ว แต่ยังไม่อนุญาต deploy รอบนี้ (รุ่นแรก `25a8548` ขึ้น Live แล้ว)

1. ตรวจว่า `.env` อยู่ใน `.gitignore` และทดสอบทุกคำสั่งข้างต้นผ่าน
2. local Git branch `main` และ remote `origin` เตรียมไว้สำหรับ `https://github.com/TouchMeCode/livebridge.git` แล้ว เมื่อได้รับอนุญาตจึง push source กับ `package-lock.json` ขึ้น GitHub
3. ใน [Render](https://render.com/docs/infrastructure-as-code) เลือก New → Blueprint เชื่อม repository และเลือก `render.yaml`
4. ใส่ `PRESENTER_ACCESS_KEY` ที่เดายาก ใส่ `GEMINI_API_KEY` ถ้าต้องการใช้ หรือเว้นว่าง ถ้ายังไม่ทราบ URL ให้ตั้ง `PUBLIC_URL` หลังสร้าง service
5. Blueprint ใช้ `npm ci --include=dev && npm run build` เพราะแม้ production ก็ต้องมี TypeScript/Vite สำหรับ build แล้วใช้ `npm start` เปิด Express และ Socket.IO ใน service เดียว Render กำหนด `PORT` ให้เอง
6. เมื่อได้ `https://....onrender.com` ให้ใส่ค่านั้นใน `PUBLIC_URL` และเริ่ม service ใหม่ ตรวจ `/api/health` แล้วสร้าง Session ใหม่ ทดสอบ QR จากมือถือคนละเครือข่าย
7. ปิด automatic deploy ไว้ (`autoDeployTrigger: off`) ก่อน deploy ครั้งถัดไปต้องขออนุญาตอีกครั้ง

[Render Free](https://render.com/docs/free) หยุด service เมื่อไม่มี HTTP/WebSocket traffic ขาเข้า 15 นาที และเริ่มใหม่เมื่อมีผู้เข้า **เปิดเว็บทิ้งไว้ก่อนนำเสนอ 2–3 นาที** ตรวจสถานะจริงก่อนขึ้นเวที Free service อาจ restart ได้ ระบบเก็บ Session ในหน่วยความจำ หาก server restart หรือ redeploy Session และ transcript จะหาย ต้องสร้าง Session และ QR ใหม่ ใช้ service instance เดียว

## แผนสำรอง Cloudflare Tunnel

รัน production บนเครื่องไว้ก่อน แล้วเปิด terminal อีกหน้าต่าง:

```powershell
npm run tunnel
```

คัดลอก URL `https://....trycloudflare.com` มาเปิดหน้าผู้พูดผ่าน URL นี้ (QR จะใช้งานได้ทันทีถ้า `PUBLIC_URL` ว่าง) หรือเปลี่ยน `PUBLIC_URL` เป็น URL นี้แล้ว restart server และสร้าง Session ใหม่ อย่าใช้ `localhost`, `127.*`, `192.168.*` หรือ `10.*` ใน QR สำหรับผู้ฟังจากอินเทอร์เน็ต ต้องเปิด terminal และเครื่องทิ้งไว้ URL ชั่วคราวเปลี่ยนเมื่อเปิด tunnel ใหม่

## ข้อจำกัดและการกู้คืน

- ผู้พูดใช้ Chrome/Edge บนคอมพิวเตอร์ และ HTTPS หรือ localhost Web Speech API ต้องใช้อินเทอร์เน็ตและอาจขึ้นกับนโยบาย browser/เครือข่าย ผู้ฟังใช้ Safari หรือ Chrome ได้โดยไม่ต้องใช้ไมค์
- หากปฏิเสธไมค์ ให้กดไอคอนข้างที่อยู่เว็บ → Microphone → Allow แล้วเปิดไมค์ใหม่ หากไม่พบอุปกรณ์ให้ตรวจระบบปฏิบัติการ
- เน็ตหลุด: เปิดแท็บเดิมไว้ final จะอยู่ในคิวจน server ยืนยันและส่งหลัง join ใหม่ คิวนี้อยู่ในหน่วยความจำ browser หากปิดหรือรีเฟรชแท็บขณะหลุด ข้อความที่ยังส่งไม่ถึงจะหาย interim ระหว่างหลุดอาจถูกทิ้ง
- ถ้าแปลล้มเหลว ผู้พูดเห็นสถานะขัดข้อง ผู้ฟังเห็น Translation unavailable และยังอ่านไทยได้
- Gemini free tier ไม่มี SLA และ [ข้อมูลในบริการที่ไม่เสียเงินอาจถูกใช้พัฒนาผลิตภัณฑ์ Google](https://ai.google.dev/gemini-api/terms#unpaid-services) หลีกเลี่ยงข้อมูลส่วนบุคคลหรือข้อมูลลับ
- หน้าผู้ฟังพยายามขอ screen wake lock กันจอดับ แต่ระบบประหยัดพลังงานหรือ browser อาจปฏิเสธได้

## ตรวจสอบก่อนขึ้นเวที

- [ ] เปิดเว็บก่อน 2–3 นาที ตรวจ Server และ Translation พร้อม
- [ ] ถ้าเปิด Gemini ตรวจโควตา project และทดลองพูด final จนสถานะไม่เป็น error (หรือปิดด้วยการเว้น key ว่าง)
- [ ] ตรวจ Public URL และ QR ให้มือถือใช้ cellular สแกนเข้าได้
- [ ] ทดลองพูดไทยด้วยไมค์จริง ได้ไทยและอังกฤษตรงกันในผู้ฟังสองเครื่อง
- [ ] ตรวจ iPhone Safari และ Android Chrome ตัวอักษรไม่ล้นจอ ปรับ A− / A+ และ Show Thai ได้
- [ ] ทดลองปิดเครือข่ายแล้วต่อใหม่ เปิดแท็บเดิมไว้และตรวจ final ไม่หาย
- [ ] ทดลองจบ Session ให้ทุกเครื่องเห็นข้อความแจ้ง
- [ ] ปิดการพักเครื่อง เตรียมที่ชาร์จและเครือข่ายสำรอง เตรียม Tunnel

ดู [HANDOFF.md](HANDOFF.md) สำหรับสถานะ และ [docs/SPEC.md](docs/SPEC.md) สำหรับข้อกำหนด

ทดสอบ UI อัตโนมัติด้วย `npm run build` แล้ว `npm run test:browser` ต้องมี Chrome ติดตั้งอยู่ (`CHROME_PATH` ใช้ระบุ Edge/Chrome ตำแหน่งอื่นได้) ใช้ HTTP/Socket.IO และหน้าเว็บที่ build จริง โดยจำลองไมค์/เสียง/provider เฉพาะ test ภาพหน้าจออยู่ใน `.impeccable/review/` ไม่แทนการตรวจไมค์จริงหรือ Safari บน iPhone

ขณะ `npm start` ทำงาน สามารถรัน `npm run test:production` ในอีก terminal เพื่อตรวจ HTTP, เส้นทางหน้าเว็บ, Socket.IO และ provider แปลจริงไปยังผู้ฟังสอง client แล้วจบ Session ทดสอบนั้นเอง
