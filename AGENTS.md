# AGENTS.md — กติกาการทำงานในโปรเจกต์ LIVEBRIDGE

> ไฟล์นี้สำหรับ AI coding agent (Codex ฯลฯ) ที่มารับงานต่อ อ่านให้จบก่อนแตะโค้ด
> สถานะงานและรายการงานที่เหลืออยู่ใน [HANDOFF.md](HANDOFF.md)
> ข้อกำหนดฉบับเต็มจากเจ้าของงานอยู่ใน [docs/SPEC.md](docs/SPEC.md)

## ข้อตกลงกับ user (สำคัญที่สุด)

1. **ตอบเป็นภาษาไทยเสมอ** ศัพท์เทคนิคที่ไม่ใช่พื้นฐานให้อธิบายสั้น ๆ ตอนใช้ครั้งแรก
2. **เขียนหรือแก้โค้ดเสร็จต้องอธิบายทุกครั้ง** ไม่ต้องรอให้ถาม ต่อหนึ่งฟังก์ชันหรือหนึ่งการตัดสินใจต้องครบ 4 ข้อ:
   1. ทำอะไร
   2. ใช้ฟังก์ชันหรือ API ตัวไหน
   3. ทำไมเลือกตัวนั้น และทางเลือกอื่นที่ไม่ได้เลือกคืออะไร เพราะอะไร
   4. ถ้าไม่ทำแบบนี้จะเกิดอะไรขึ้น

   เหตุผล: user กำลังเรียนเขียนโปรแกรม ข้อนี้สำคัญกว่าความกระชับ
3. **ห้ามเพิ่ม dependency โดยไม่อธิบายเหตุผล** ลองใช้ standard library หรือของที่มีอยู่แล้วก่อน
   (เช่น เรียก REST ด้วย `fetch` แทนการลง SDK และโหลด `.env` ด้วย `process.loadEnvFile` แทน dotenv)
4. เขียนโค้ดตรงไปตรงมา อ่านง่าย แม้จะยาวกว่า อย่าใช้ idiom ซับซ้อน และอย่าสร้าง abstraction ที่ยังไม่มีเหตุผลรองรับ
5. ทุกอย่างที่ส่งมอบต้อง**รันและทดสอบจริง** แล้วแสดงผลทดสอบให้ดู ส่วนไหนทดสอบไม่ได้ (เช่น ไมค์จริง หรือ iPhone จริง) ให้บอกตรง ๆ
6. ห้ามทำปุ่มที่ไม่มีฟังก์ชัน และห้ามใช้ข้อมูลจำลองแทน API จริงใน production (ใน test ใช้ได้)

## เครื่องที่ใช้พัฒนา (Windows 11)

| เรื่อง | รายละเอียด |
| --- | --- |
| Node | v22.23 (โปรเจกต์ต้องการ >= 22.12) |
| พอร์ต 8080 | ถูก `AgentService` ยึดอยู่ประจำ ห้ามใช้ โปรเจกต์นี้ใช้ 3000 (server) และ 5173 (Vite dev) |
| `curl` ใน PowerShell | เป็น alias ของ `Invoke-WebRequest` ต้องเรียก `curl.exe` |
| Docker Desktop | มักไม่ได้เปิด ไม่ต้องใช้ในโปรเจกต์นี้ |
| `cloudflared` | ติดตั้งอยู่แล้ว ใช้เปิด HTTPS URL สาธารณะชั่วคราวได้ด้วย `npm run tunnel` |
| Chrome / Edge | ติดตั้งอยู่ (Web Speech API ใช้ได้เฉพาะ Chrome/Edge) |

## คำสั่ง

```bash
npm install            # ติดตั้ง (ทำไปแล้ว)
npm run dev:server     # server :3000 (tsx watch)
npm run dev:client     # Vite :5173 — proxy /api และ /socket.io ไป :3000
npm run build          # vite build -> dist/client และ tsc -> dist-server
npm start              # production: node dist-server/server/index.js (เสิร์ฟทั้ง UI และ socket ที่ :3000)
npm run typecheck      # tsc ทั้งฝั่ง client และ server
npm test               # integration tests (node:test + socket.io-client จริง)
```

## โครงสร้าง

```
shared/protocol.ts   สัญญาร่วม client/server: ชื่อ event, payload, LIMITS, รายการภาษา (available flag)
server/config.ts     อ่าน env + คำเตือนการตั้งค่า
server/translate.ts  interface Translator + providers: google | azure | google-free (ใช้ fetch ล้วน)
server/sessions.ts   SessionManager: สร้าง/ตรวจ/หมดอายุ session, dedupe, ลำดับ, throttle การแปล interim
server/app.ts        Express (HTTP API + security headers + static) และ Socket.IO handlers
server/index.ts      entry point
client/              React + Vite + Tailwind v4 (root ของ Vite คือ client/)
test/server.test.ts  23 integration tests (ผ่านทั้งหมด ณ ตอนส่งมอบ)
```

## หลักการออกแบบที่ต้องรักษาไว้

- **API keys อยู่ฝั่ง server เท่านั้น** ห้ามส่งไป client และห้ามโผล่ใน `/api/config`
- ข้อความแต่ละประโยคมี `segmentId` ที่ browser ของผู้พูดสร้าง:
  - ถ้าประโยคนั้น final แล้ว อะไรที่ส่งมาซ้ำให้ทิ้ง (กันข้อความซ้ำ)
  - ลำดับที่ใช้แสดงคือ `seq` ที่ server แจกให้ ไม่ใช่ลำดับที่ข้อความมาถึง
- คำแปลใช้ตัวนับ `rev` ต่อประโยค ผลแปลที่กลับมาช้าและเก่ากว่าสิ่งที่แสดงอยู่ต้องไม่ทับของใหม่ (มี test ครอบอยู่)
- ผู้ฟังมีแค่ `sessionId` ส่วนผู้พูดต้องมี `presenterToken` (server เก็บเป็น sha256 และเทียบด้วย `timingSafeEqual`)
- ภาษาที่ยังไม่เปิดใช้ (`available: false`) ต้องแสดงใน UI เป็น "Coming soon" กดไม่ได้ และ server ต้องปฏิเสธ
  ขอบเขตตอนนี้คือ **Thai → English เท่านั้น**
- ทุกครั้งที่แก้ `server/` ต้องรัน `npm test` ให้ผ่านทั้งหมดก่อนส่งงาน
