# LIVEBRIDGE — ข้อกำหนดต้นฉบับจากเจ้าของงาน

> คัดลอกจากคำสั่งต้นฉบับของ user ไว้ใช้อ้างอิง
> สิ่งที่ user ตัดสินใจเพิ่มภายหลังมีผลเหนือเอกสารนี้ ดูได้ใน [HANDOFF.md](../HANDOFF.md) ข้อ 1
> (Render, ใช้ TH→EN เป็นหลัก ภาษาอื่นเป็น Coming soon, เพิ่ม Gemini)

บทบาท: Senior Full-Stack Developer และ Software Architect พัฒนาเว็บไซต์ Real-Time Speech Translation สำหรับนำเสนอผลงานต่อคณะกรรมการ ระบบต้องพร้อมใช้งานจริงภายในเวลาจำกัด

## 1. Project Objective
มีผู้พูดหลัก 1 คนพูดภาษาไทยผ่านไมโครโฟน ระบบทำงานตามลำดับนี้:
1. แปลงเสียงเป็นข้อความภาษาไทย
2. แปลเป็นภาษาอังกฤษ
3. ส่งไปแสดงบนหน้าจอผู้ฟังทันที

ผู้ฟังเข้าร่วมผ่าน QR Code โดยไม่ต้องสมัครสมาชิกหรือติดตั้งแอป

เป้าหมาย:
- ผู้พูดพูดไทยตามปกติ
- แสดงข้อความไทยต้นฉบับ
- แปลอังกฤษแบบ Near Real-time
- กรรมการเห็นคำแปลผ่านมือถือทันที
- รองรับผู้เข้าร่วมหลายคนพร้อมกัน

## 2. Technology Stack
- Frontend: React, TypeScript, Vite, Tailwind CSS
- Backend: Node.js, Express.js, Socket.IO
- Speech Recognition: Streaming STT ที่รองรับภาษาไทยและส่งเสียงต่อเนื่องได้ ถ้าไม่มี API Key ต้องแจ้งวิธีตั้งค่าให้ชัดเจน
- Translation: API ที่รองรับ Thai→English แปลเป็นช่วงสั้น ๆ โดยรักษาบริบทและความหมาย
- Real-time: Socket.IO
- QR Code: สร้างจาก URL ของ Audience Page พร้อม Session ID

## 3. System Architecture
Microphone → Streaming STT → Thai Transcript → Translation API → English → Socket.IO Server → Audience Devices

- ข้อความที่กำลังพูดและยังไม่สมบูรณ์ แสดงเป็นข้อความชั่วคราวได้
- พอยืนยันแล้ว ให้แสดงเป็นข้อความสมบูรณ์
- ป้องกันข้อความซ้ำ และเรียงลำดับให้ถูกต้อง

## 4. Presenter Dashboard
1. Start Session
2. End Session
3. Microphone On/Off
4. สถานะไมโครโฟน
5. สถานะการเชื่อมต่อ API
6. เลือกภาษาต้นทาง (ค่าเริ่มต้น Thai)
7. เลือกภาษาปลายทาง (ค่าเริ่มต้น English)
8. ข้อความไทยที่ตรวจจับได้
9. คำแปลอังกฤษ
10. QR Code
11. จำนวนผู้เข้าร่วม
12. Copy QR Link
13. Clear Transcript

ใช้งานง่าย และเหมาะกับการนำเสนอหน้าห้องประชุม

## 5. Audience Page
- เข้าร่วมผ่าน QR โดยไม่ต้องสมัคร ไม่ต้อง login ไม่ต้องติดตั้งแอป
- รองรับ iOS, Android, Tablet และ Desktop
- แสดงข้อความอังกฤษขนาดใหญ่ และแสดงไทยต้นฉบับเป็นตัวเลือก
- ข้อความล่าสุดอยู่ก่อน และอัปเดตอัตโนมัติ
- มีสถานะ Waiting for Presenter และ Connected / Disconnected
- เชื่อมต่อใหม่อัตโนมัติ
- มีปุ่มเลือกภาษาแปล และปุ่มปรับขนาดตัวอักษร

## 6. UI / UX
- สไตล์ Modern Professional Technology: Minimal, Clean, Professional, Responsive
- ใช้สีขาว น้ำเงิน และสีที่ให้ความรู้สึกน่าเชื่อถือ
- Animation น้อย ไม่ใช้ gradient จนรบกวนการอ่าน
- Typography อ่านง่าย และรองรับมือถือ
- Presenter Dashboard คล้าย Control Center ส่วน Audience Page เน้นพื้นที่แสดงคำแปล
- ชื่อผลิตภัณฑ์ **LIVEBRIDGE** พร้อมข้อความ "Breaking Language Barriers in Real Time."

## 7. Session Management
- Session ID สุ่มและไม่ซ้ำ
- มี QR ต่อ Session และผู้ฟังเข้า Session ที่ถูกต้อง
- ผู้ฟังควบคุมไมค์ไม่ได้
- ผู้พูดจบ Session แล้วต้องแจ้งผู้ฟัง
- Session มีวันหมดอายุ
- ป้องกันบุคคลภายนอกส่งข้อความเข้าระบบ

## 8. Error Handling
ต้องจัดการกรณีเหล่านี้:
- ไม่อนุญาตให้ใช้ไมค์ / ไม่พบไมค์
- Internet Disconnected
- Speech API Error / Translation API Error
- Socket Disconnected
- Session Expired / Invalid Session ID

ข้อความแจ้งเตือนต้องเข้าใจง่าย และลองเชื่อมต่อใหม่ได้

## 9. Security
- API Keys อยู่ใน env ฝั่ง server เท่านั้น ห้ามเปิดเผยใน frontend
- ตรวจ Session ID
- จำกัดขนาดข้อมูลผ่าน socket และตรวจ input
- ใช้ HTTPS ตอน deploy
- จำกัดการเข้าถึง Presenter Dashboard
- ไม่เปิดเผยข้อมูลส่วนตัวผู้เข้าร่วม
- ไม่บันทึกเสียงโดยไม่ได้รับอนุญาต

## 10. Deployment
- มี Production Build, HTTPS และ env vars
- มี README, `.env.example` และคำสั่ง Start/Build ชัดเจน
- มือถือจากอินเทอร์เน็ตภายนอกต้องเชื่อมต่อได้
- **QR ต้องใช้ Public URL ไม่ใช่ localhost**

## 11. Testing
1. พูดไทยแล้วแสดงอังกฤษได้
2. ส่งถึงผู้ฟังหลายเครื่องพร้อมกัน
3. สแกน QR แล้วเข้าร่วมได้
4. เข้าร่วมระหว่างที่กำลังพูดได้
5. เน็ตหลุดแล้วกลับมาต่อได้
6. ปิด Session แล้วผู้ฟังได้รับแจ้ง
7. API ล้มเหลวแล้วมีการแจ้งเตือน
8. ทดสอบบน iPhone Safari และ Android Chrome
9. แสดงข้อความไทยและอังกฤษได้ถูกต้อง
10. พูดต่อเนื่องโดยไม่เกิดข้อความซ้ำ

## 12. Priority (ต้องใช้งานจริงวันพรุ่งนี้)
- **P0:** Presenter Dashboard, Microphone Access, Thai STT, Thai→English, Real-time Socket, Audience Page, QR Code, Public Deployment
- **P1:** ภาษาเพิ่มเติม, ปรับขนาดตัวอักษร, Transcript History, Auto Reconnect
- **P2 (ยังไม่ทำ):** ระบบสมาชิก, ชำระเงิน, Analytics, Admin, Database ระยะยาว

## 13. Development Instructions
1. ตรวจโครงสร้างโปรเจกต์ก่อน และรักษาโครงสร้างเดิม
2. ต้องเป็นระบบที่ใช้งานได้จริง ไม่ใช่ mockup
3. ห้ามใช้ข้อมูลจำลองแทน API จริงใน production
4. ห้ามมีปุ่มที่ไม่มีฟังก์ชัน
5. ตรวจ error ทุกขั้น และทดสอบ frontend กับ backend ร่วมกัน
6. ถ้าต้องใช้ API Key ให้ระบุ provider วิธีสมัคร และวิธีตั้งค่า
7. ถ้าบริการใดใช้ไม่ได้ ให้แจ้งข้อจำกัดและเสนอทางเลือกที่ทำได้จริง
8. ให้ความสำคัญกับความเร็วและความเสถียร และอย่าเสียเวลากับฟีเจอร์ที่ไม่จำเป็น

## 14. Final Deliverables
- Source Code
- Presenter Dashboard และ Audience Page
- QR System, Backend API และ Real-time
- Env config, README และ Deployment Instructions
- Test Results

**FINAL OBJECTIVE:** ผู้พูดเปิดเว็บ กด Start Session แล้วพูดไทยผ่านไมค์ กรรมการสแกน QR แล้วอ่านคำแปลอังกฤษต่อเนื่องได้จริง
