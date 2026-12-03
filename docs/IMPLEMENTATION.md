# อธิบายโค้ดที่เพิ่มในงาน A–E

อ่านคู่กับ `HANDOFF.md` และผลทดสอบใน `docs/TEST-RESULTS.md` คำว่า **interim** คือข้อความที่ยังเปลี่ยนได้, **final** คือข้อความที่ยืนยันแล้ว, **ack** คือคำตอบยืนยันจาก server, **hook** คือฟังก์ชัน React ที่ดูแล state/lifecycle, **refiner** คือบริการขัดเกลาคำแปลชั้นที่สอง, **rev** คือตัวนับรุ่นข้อความ

ไม่เพิ่ม dependency ใหม่ ใช้ React/Socket.IO/qrcode ที่มีอยู่ และ standard APIs ของ Node/browser

## A — useSpeechRecognition

| ฟังก์ชัน/การตัดสินใจ | ทำอะไรและใช้ API ไหน | ทำไมเลือก และทางเลือกที่ไม่ได้เลือก | ถ้าไม่ทำจะเกิดอะไรขึ้น |
| --- | --- | --- | --- |
| `useSpeechRecognition` | เก็บ `status/error/level` ด้วย `useState`; เก็บ recognizer, timer, callback, ภาษาปัจจุบันด้วย `useRef` | ref อ่านค่าล่าสุดได้ใน callback ของ browser โดยไม่สร้าง recognizer ใหม่ทุก render; ไม่เก็บทุกอย่างใน state เพราะ callback เก่าอาจอ่านค่าล้าสมัย | recognizer ซ้ำ หรือใช้ภาษา/callback เก่า |
| `start` ตรวจความพร้อม | ใช้ `SpeechRecognition ?? webkitSpeechRecognition`, `isSecureContext`, `mediaDevices.getUserMedia` | ขอไมค์ก่อน recognizer เพื่อแยกไม่ได้รับอนุญาต/ไม่มีไมค์/ไมค์ไม่ว่าง ไม่ใช้ cloud STT ใหม่เพราะสเปกเลือก Web Speech ไว้แล้ว | ผู้พูดเห็น error กว้าง ๆ และไม่รู้ว่าต้องแก้อย่างไร |
| `start` ป้องกันการซ้อน | `wanted` กัน start ซ้ำ; `generation` ตรวจผล async ที่กลับหลัง stop | ใช้เลขรุ่นตรวจคำขอเก่า แทนเชื่อว่าคำขอ getUserMedia จะกลับก่อนผู้ใช้กดปิดเสมอ | อนุญาตไมค์ช้าแล้วไมค์กลับเปิดเองหลังผู้ใช้ปิด |
| `fail` | เรียก `stop` แล้วเปลี่ยน status/error เป็นภาษาไทย | ใช้ทางหยุดเดียวเพื่อคืนอุปกรณ์ครบ ไม่หยุดแค่ recognizer | ไฟแสดงไมค์ยังติด หรือ interval ยังทำงานหลัง error |
| level meter | ใช้ stream เดิม → `AudioContext.createMediaStreamSource` → `AnalyserNode.getByteTimeDomainData` คำนวณ RMS (ค่าเฉลี่ยกำลังเสียง) ทุก 100ms | ไม่ขอ stream ซ้ำ และไม่ใช้ animation ทุก frame เพราะ React จะ render ถี่เกินจำเป็น | ใช้ทรัพยากรเกินจำเป็นหรือระดับเสียงไม่ตรงกับไมค์ที่ขอ |
| `track.onended` | ตรวจไมค์ถูกถอด แล้ว hard fail (หยุดและให้ผู้ใช้แก้) | ต่างจาก network ซึ่งลองใหม่ได้เอง การถอดอุปกรณ์ต้องแจ้งผู้พูด ไม่วนเปิดอุปกรณ์ไม่สิ้นสุด | หน้าจออาจบอกกำลังฟังทั้งที่ไม่มีเสียงเข้า |
| `begin` | สร้าง recognizer ใหม่ ตั้ง continuous/interimResults/lang สร้าง runId ใหม่ทุกครั้ง | สร้างรอบใหม่ให้ resultIndex เริ่ม 0 โดยไม่ชนรอบเดิม แทนใช้ resultIndex เดี่ยว ๆ | server มองประโยครอบใหม่เป็นข้อความซ้ำของ final เก่าแล้วทิ้ง |
| `onresult` | วนตั้งแต่ resultIndex เก็บ interim ใน Map และส่งทุกผลที่มีข้อความ | ไม่อ่านเฉพาะผลสุดท้าย เพราะหนึ่ง event มีหลายประโยคได้ | ประโยคบางส่วนหาย และ interim ไม่ถูก final |
| `flush` | ส่ง interim ที่จำไว้ทั้งหมดเป็น final แล้วล้าง Map | ใช้ข้อความล่าสุดที่ recognizer ส่งแล้ว แทนทิ้งเมื่อ Chrome ตัดรอบ | ผู้ฟังเห็นข้อความจางค้างตลอดไป |
| `onend` | flush แล้วตั้ง timer เริ่มใหม่ 100ms หรือ network backoff 500→1000→2000→4000→5000ms | Chrome อาจจบรอบเองแม้ continuous=true ไม่ใช้ recursive start ทันทีเพราะ service ยังปิดไม่เสร็จและอาจวนถี่ | ถอดเสียงหยุดหลังเงียบ หรือเรียกถี่จนบริการล้ม |
| `onerror` | no-speech/aborted ไม่แจ้ง; network ต่อใหม่; permission/audio/language หยุดพร้อมคำแนะนำ | แยกปัญหาชั่วคราวกับปัญหาที่ต้องให้ผู้พูดแก้ ไม่ retry ทุก error | เกิด alert รบกวนตอนเงียบ หรือวน retry เมื่อถูกปฏิเสธสิทธิ์ |
| `stop` | flush, ถอด handlers, `abort`, คืน tracks/context/timers | abort หยุดทันทีหลังเก็บ interim แล้ว ต่างจากรอ stop อย่างเดียวซึ่งอาจยังมี event ย้อนมา | เสียงรอบเก่าไหลเข้า Session ใหม่ หรือเปิดไมค์ค้าง |
| `release` และ cleanup | `clearTimeout/clearInterval`, `MediaStreamTrack.stop`, `AudioContext.close`; `useEffect` เรียกเมื่อ unmount | คืนทุกทรัพยากรที่สร้างเอง ไม่อาศัย garbage collector ปิดอุปกรณ์ | ไมค์/timer ค้างหลังเปลี่ยนหน้า |
| เปลี่ยนภาษา | `useEffect([lang])` เรียก `rec.stop` แล้ว onend ใช้ภาษาจาก ref ล่าสุด | ไม่แก้ lang กลางรอบ เพราะ browser อาจไม่เปลี่ยนจริงจนเริ่มใหม่ | ตั้งค่าภาษาใหม่แต่ยังถอดเสียงด้วยภาษาเก่า |

## B — Presenter และคิวข้อความ

| ฟังก์ชัน/การตัดสินใจ | ทำอะไรและใช้ API ไหน | ทำไมเลือก และทางเลือกที่ไม่ได้เลือก | ถ้าไม่ทำจะเกิดอะไรขึ้น |
| --- | --- | --- | --- |
| `savedSession/readAccess/persist` | อ่าน/เขียน sessionStorage พร้อมตรวจรูปแบบและ try/catch | คืนสิทธิ์ในแท็บเดิมหลัง refresh โดยไม่ใส่ token ลง URL; ไม่ใช้ localStorage เพราะ token ไม่ควรอยู่ถาวรข้าม browser session | รีเฟรชแล้วเสียสิทธิ์ หรือ token ปรากฏใน URL ที่นำไปแชร์ |
| `request` | `fetch` พร้อม `x-access-key`, `AbortSignal.timeout`, อ่าน HTTP error | ใช้ REST ที่มีอยู่ ไม่เพิ่ม SDK/HTTP library และไม่รอไม่สิ้นสุด | ปุ่มโหลดค้างและไม่รู้ว่า server ปฏิเสธรหัส |
| `loadConfig/checkTranslation` | GET config, ตรวจรหัสเดิมถ้ามี, POST translate/check หลังผ่าน gate | เรียก API จริงเพื่อแสดงความพร้อม ไม่ใช้สีเขียวคงที่; รอผ่าน gate เพราะ endpoint ตรวจสิทธิ์ | หน้าอาจบอกพร้อมทั้งที่ provider ใช้งานไม่ได้ |
| `unlock` | ตรวจรหัสด้วย POST access/check ก่อนบันทึกและเปิดหน้าควบคุม | ไม่ตัดสินสิทธิ์จากรหัสฝั่ง client เพราะ server เป็นผู้ตรวจจริง | ผู้ใช้ข้าม gate ได้โดยแก้ client state |
| `startSession` | POST sessions, เก็บ credentials, ล้างประวัติรอบเดิม แล้ว join | ใช้ ID/token ที่ server สร้าง ไม่สร้างสิทธิ์เองใน browser | token ไม่ตรงและผู้ฟังเข้าผิด Session |
| `joinCurrent` | ทุก connect ใช้ emitWithTimeout ส่ง presenter:join, รับ snapshot, config และ live ซ้ำ | join ก่อนส่ง speech แทนพึ่ง Socket.IO send buffer; เลข version ทิ้ง ack ของรอบเก่า | speech ถูกส่งตอน server ยังไม่ยืนยันสิทธิ์ หรือ snapshot เก่าทับรอบใหม่ |
| retry join | timer 2 วินาทีเมื่อ timeout/ชั่วคราว; Session invalid/end/expire ล้างสิทธิ์ | ไม่ให้ผู้ใช้ refresh ทุกครั้งเมื่อ ack หาย และไม่ retry Session ที่ใช้ไม่ได้ตลอดไป | socket เชื่อมแล้วแต่ไม่เคยกลับเข้าห้อง หรือวนเข้าห้องที่จบแล้ว |
| `SpeechOutbox.setJoined` | เปิดส่งหลัง join และล้างบันทึกว่าอะไรเคยส่ง เมื่อเปลี่ยนการเชื่อมต่อ | เป็นคิวที่แอปควบคุมเอง ไม่ใช้ buffer ที่ flush ก่อน join | final ระหว่างหลุดถูก server ทิ้ง |
| `SpeechOutbox.accept` | เก็บ final ใน Map ตาม ID; interim ส่งเมื่อ joined และไม่เกินหนึ่งครั้ง/100ms | final ต้องรักษาไว้ แต่ interim เก่าทิ้งได้ ไม่ต่อคิว interim ทุกตัว | คิวใหญ่และส่งข้อความเก่า หรือชน socket rate limit |
| `SpeechOutbox.pump` | ส่ง final ครั้งละหนึ่งทุก 100ms ลองซ้ำหากไม่มี echo เกิน 2s | จำกัดอัตรารวมและใช้ ID เดิมให้ server dedupe ไม่ flush คิวทั้งหมดในหนึ่งครั้ง | หลังเน็ตกลับอาจถูก rate limit หรือ final ค้างตลอดถ้าคำขอแรกถูกทิ้ง |
| `acknowledge/clear/size` | ลบ final หลัง server echo/snapshot และจำ ID ที่ยืนยันแล้วไม่ให้เข้าคิวซ้ำ, ล้างเมื่อผู้ใช้ล้าง/จบ, อ่านจำนวนก่อนจบ | ไม่ลบทันทีหลัง emit เพราะยังไม่รับประกันว่า server รับแล้ว และไม่ส่ง final ที่ยืนยันแล้วซ้ำเพราะ server dedupe จะทิ้งโดยไม่ echo อีกรอบ | สัญญาณหลุดช่วงส่งทำให้ final หาย หรือคิวรอคำยืนยันของข้อความซ้ำตลอดไปจนจบ Session ไม่ได้ |
| callback `onSegment` | แสดง Live input ทั้งประโยคทันที, ส่ง interim ส่วนแรกไม่เกิน 1000 ตัวอักษร; แบ่ง final ตาม LIMITS.maxTextLength ด้วย ID ส่วนย่อยคงที่ | ไม่ตัด final ทิ้ง และไม่ส่ง interim หลายส่วนที่อาจถูกย่อให้สั้นลงเมื่อ recognizer แก้คำ ไม่เช่นนั้นส่วนท้ายที่ไม่มีแล้วอาจค้างเป็น interim | server ปฏิเสธประโยคยาว หรือมี interim ส่วนท้ายค้าง |
| `forget` และ replacement/end handlers | หยุดไมค์ ล้างสิทธิ์/คิว/จำนวนผู้ฟัง และแจ้งภาษาไทย | เมื่ออีกแท็บรับสิทธิ์แล้วไม่พยายาม join แย่งคืน; socket เดิมยังใช้สร้าง Session ใหม่ได้ | สองแท็บแย่งไมค์ หรือแท็บเก่ากลับคุม Session โดยไม่ตั้งใจ |
| ปุ่มไมค์/สถานะ live | เรียก hook start/stop และส่ง presenter:live ตามสถานะจริง | ไม่ตั้ง live=true ก่อนสิทธิ์ไมค์ผ่าน เพราะผู้ฟังควรรอจนพร้อม | ผู้ฟังเห็น Live ทั้งที่ browser ปฏิเสธไมค์ |
| `changeLanguage` | ใช้รายการจาก protocol, disabled Coming soon, ส่ง presenter:config | ไม่ทำรายการภาษาแยกจน client/server ไม่ตรงกัน | ผู้ใช้เลือกภาษาที่ server ปฏิเสธ |
| `action(clear/end)` | confirm, หยุดไมค์, รอ final ก่อน end, ส่ง event พร้อม ack/timeout | ไม่ล้าง token ก่อน ack เพราะต้องยืนยันจบจริง; clear ทิ้งคิวโดยเจตนาของผู้ใช้ | ผู้ฟังยัง Live ทั้งที่ผู้พูดคิดว่าจบ หรือ final สุดท้ายหาย |
| QR effect | QRCode.toDataURL, URL จาก publicUrl หรือ origin และ /s/id, ยกเลิกผลเก่า | ใช้ qrcode ที่ติดตั้งไว้แล้วเพราะ QR ต้องมี Reed–Solomon encoding ตรวจ/แก้ข้อมูลเสีย ไม่เขียน encoder เอง | QR สแกนไม่ได้ หรือ QR รอบเก่าทับ Session ใหม่ |
| QR dialog | native dialog.showModal/close รองรับ Escape และ focus | browser จัด focus ของหน้าซ้อนให้ ไม่ทำ div overlay ที่ keyboard หลุดออกด้านหลัง | ผู้ใช้คีย์บอร์ดปิดหน้าซ้อนไม่ได้ |
| `copyLink` | Clipboard.writeText แล้ว fallback textarea/execCommand('copy') แจ้ง Copied เมื่อสำเร็จจริง | รองรับ browser/permission ที่ต่างกัน ไม่แสดง success ปลอมเมื่อ copy ถูกปฏิเสธ | ผู้ใช้คิดว่าคัดลอกแล้วแต่ clipboard ยังเป็นข้อความเก่า |
| online/offline, QR private-host warning | ฟัง window events และตรวจ hostname ภายใน | แยกอินเทอร์เน็ตกับ socket; เตือน QR ที่ใช้นอกเครือข่ายไม่ได้ | ผู้พูดไม่รู้ว่ามือถือ cellular เข้า localhost ไม่ได้ |

## C — Audience

| ฟังก์ชัน/การตัดสินใจ | ทำอะไรและใช้ API ไหน | ทำไมเลือก และทางเลือกที่ไม่ได้เลือก | ถ้าไม่ทำจะเกิดอะไรขึ้น |
| --- | --- | --- | --- |
| `AudiencePage/join` | ทุก connect ส่ง audience:join รับ snapshot; ใช้ useSegments เรียง seq | รับสถานะจริงหลัง reconnect ไม่แค่ต่อ socket แล้วหวังว่าข้อความที่หายจะกลับมาเอง | ประวัติขาดและลำดับผิด |
| session error/end | แสดงคำอธิบายอังกฤษเต็มหน้าจอ ปิดการเชื่อมต่อเมื่อ Session จบจริง | ไม่วน reconnect ห้องที่จบแล้ว และไม่ใช้ข้อความ error ไทยของ server ตรง ๆ | ผู้ฟังไม่เข้าใจหรือรอ Session ที่ไม่มีวันกลับมา |
| Connected/Waiting/Live | ผสม navigator.onLine, สถานะ join, presenterConnected และ live | เชื่อมต่อ server สำเร็จไม่ได้หมายความว่าผู้พูดเปิดไมค์ | แสดง Live ขณะที่ผู้พูดยังไม่พร้อม |
| `preference/save/changeFont` | localStorage แบบ try/catch; ตรวจขนาด 0–5 ก่อนใช้ | เป็นความชอบต่ออุปกรณ์ ไม่เพิ่มตารางเก็บข้อมูลบน server | ตั้งใหม่ทุกครั้ง หรือค่าที่เสียทำให้อักษรเป็น NaN |
| Show Thai / `changeLang` | toggle ไทย, audience:lang พร้อม ack, disabled ภาษาที่ unavailable | ไม่เปลี่ยน UI ไปภาษาใหม่ก่อน server ยืนยัน | หน้าจออ้างภาษาที่จริงไม่มีคำแปล |
| wake lock `acquire` | request('screen'), ขอใหม่เมื่อ visibilitychange และ release เมื่อจบ/unmount | เป็น best effort บนอุปกรณ์รองรับ ไม่ใช้ timer เล่นวิดีโอปลอมกันจอดับ | จออาจดับกลางอ่าน หรือกินแบตโดยไม่คืน lock |
| captions layout | newest first, อังกฤษใหญ่สุด, interim จาง, caption-text wrap, safe-area | ไม่ใช้ลำดับรับแพ็กเก็ต และไม่ล็อกความกว้าง desktop | คำบรรยายสลับลำดับหรือล้นขอบ iPhone |
| App URL decoding | try/catch decodeURIComponent แล้วแสดง invalid-session | URL QR เสียควรแสดงคำแนะนำ ไม่ throw ระหว่าง render | ผู้ฟังเห็นจอว่างจาก URL ที่มี % ผิดรูปแบบ |

## D — ตั้งค่าและเอกสาร

| การตัดสินใจ | ทำอะไร/API | เหตุผลและทางเลือก | ถ้าไม่ทำ |
| --- | --- | --- | --- |
| `.env.example` | ครบตัวแปร server/Gemini พร้อมค่า default และคำอธิบายไทย | ใช้ process.loadEnvFile ของ Node ที่มีอยู่ ไม่เพิ่ม dotenv | ผู้ใช้ไม่รู้ว่าต้องตั้งตัวแปรใด |
| `render.yaml` | Free Web Service, health check, npm ci --include=dev, ปิด auto deploy | build ต้องใช้ Vite/tsc แม้ NODE_ENV=production; ไม่ deploy จริงเพราะต้องขออนุญาตก่อน | production ติดตั้งไม่ครบแล้ว build ล้ม หรือ deploy อัตโนมัติโดยไม่ได้อนุญาต |
| README | ขั้นตอน local/Render/Tunnel/keys/checklist และข้อจำกัด Session ใน memory | ทำให้ทดสอบซ้ำและกู้เหตุขัดข้องได้ ไม่อ้างว่าได้ทดสอบมือถือ/host ที่ยังไม่ได้ทดสอบ | ใช้ QR localhost ขึ้นเวที หรือเข้าใจผิดว่า restart แล้ว Session ยังอยู่ |

## E — Gemini

| ฟังก์ชัน/การตัดสินใจ | ทำอะไรและใช้ API ไหน | ทำไมเลือก และทางเลือกที่ไม่ได้เลือก | ถ้าไม่ทำจะเกิดอะไรขึ้น |
| --- | --- | --- | --- |
| `Refiner/RefinementContext` | กำหนด interface refine(text,from,to,context) | SessionManager ไม่ผูกกับ Google และส่ง fake ใน test ได้ ไม่สร้าง inheritance hierarchy ที่ยังไม่จำเป็น | ทดสอบต้องเรียก API จริงทุกครั้งและเปลี่ยน provider ยาก |
| `createRefiner` | คืน null เมื่อ key ว่าง; คืน REST provider เมื่อเปิด | ระบบหลักทำงานได้ทันทีโดยไม่มี Gemini ไม่บังคับติดตั้ง SDK หรือรอ key | ระบบหลักใช้งานไม่ได้เพราะบริการเสริมยังไม่ตั้งค่า |
| `refine` จำกัด RPM | เก็บเวลา request แบบ rolling 60s ร่วมทุก Session เต็มแล้ว throw RefinementSkipped | จำกัดทั้ง server ไม่ต่อคิวที่เพิ่ม latency และไม่ retry Gemini เพราะกินโควตา | ประโยคเก่ารอคิว หรือยิงเกินโควตาพร้อมกันหลาย Session |
| `refine` request | fetch generateContent, key ใน header, systemInstruction, JSON context 3 ประโยค, temperature 0.2; MINIMAL สำหรับ Flash Lite, LOW สำหรับ Gemini 3 รุ่นอื่น | รุ่นเริ่มต้น 3.5 Flash Lite ผ่าน API จริงและลดเวลารอ ไม่ส่ง key ใน frontend และไม่เพิ่ม SDK | API ปฏิเสธพารามิเตอร์ หรือ key รั่ว |
| `refine` response | อ่าน text parts ที่ไม่ใช่ thought, ตรวจ finishReason/ผลว่าง, strip quotes | ไม่แสดง chain-of-thought หรือผลที่ถูกตัดกลางประโยคแทนคำแปลเร็วที่สมบูรณ์ | ผู้ฟังได้ข้อความวิเคราะห์/คำแปลขาด ๆ |
| `translateSegment` | emit คำแปลเร็วก่อน แล้ว void refineSegment เฉพาะ final revision ปัจจุบัน | ไม่ await Gemini ในเส้นทางคำแปลเร็ว และไม่ refine interim | คำแปลหลักช้าขึ้นหลายวินาทีและหมดโควตากับข้อความที่ยังเปลี่ยน |
| `refineSegment` context | เรียง seq และเลือก 3 final ก่อนหน้า ส่ง source/translation ที่มีอยู่ | ไม่ส่งทั้งประวัติเพราะใช้เวลา/โทเคนเพิ่ม; ถ้าแปลก่อนหน้ายังไม่ทันจะส่ง translation ว่างโดยไม่รอ | ไม่มีบริบท หรือพูดต่อเร็วแล้วทั้งระบบรอประโยคก่อนหน้า |
| `stillCurrent` | ตรวจไม่ ended/expired, object เดิมยังใน Map, rev/appliedRev ตรง | เช็กตัวประโยคด้วย ไม่แค่ ID เพราะหลัง clear อาจมีการใช้ ID ซ้ำ | คำแปลเก่ากลับมาหลัง clear/end/expire หรือทับประโยคใหม่ |
| refinement status | สำเร็จตั้ง refined.en; error คงเร็ว ส่ง refiner:status เฉพาะผู้พูด; snapshot คืนสถานะล่าสุด | แยกจาก translation:status และไม่ตั้ง translationFailed เมื่อบริการเสริมล้ม | ผู้ฟังเห็น error ทั้งที่คำแปลหลักยังใช้ได้ หรือ reconnect แล้ว pill ลืม error |
| `createApp` wiring | สร้าง refiner ฝั่ง server, ส่งให้ manager; public config มีเฉพาะ refinerName | dependency injection ให้ test ส่ง fake/null; ไม่ส่ง key หรือ config ทั้งก้อน | ข้อมูลลับรั่วผ่าน config หรือ test เผลอเรียก Gemini จริง |

## เพิ่มเติม — เอกสารสดและ Gemini สำรอง (3 ธันวาคม 2026)

| ฟังก์ชัน/การตัดสินใจ | ทำอะไรและใช้ API ไหน | ทำไมเลือก และทางเลือกที่ไม่ได้เลือก | ถ้าไม่ทำจะเกิดอะไรขึ้น |
| --- | --- | --- | --- |
| `chronological` และ inline spans | reverse สำเนา segments ที่เรียง `seq` แล้ว; render อังกฤษใน `<p>` เดียวด้วย `key=segment.id` ส่วนไทยอยู่อีก `<p>` | เปลี่ยนเฉพาะ Audience ไม่แก้ shared hook ที่ Presenter ใช้อยู่ และไม่ต่อสตริงสะสมใน effect | Presenter เปลี่ยนลำดับโดยไม่ตั้งใจ หรือคำแปลฉบับแก้ไขเพิ่มซ้ำแทนการแทนที่ |
| `trackReading` | `onScroll` ตรวจระยะจากท้ายไม่เกิน 48px; เก็บสถานะตามสดใน ref/state | รับทั้งการเลื่อนด้วยเมาส์ สัมผัส และคีย์บอร์ด ไม่เลื่อนทั้งหน้า | ข้อความใหม่ดึงผู้อ่านออกจากประโยคเก่าที่กำลังอ่าน |
| effect ตามสด / `backToLive` | `useEffect` อัปเดต `scrollTop=scrollHeight` เมื่อยังตามสด; ปุ่มกลับท้ายและเปิดตามสดอีกครั้ง | ใช้ DOM API ที่มีอยู่ ไม่เพิ่มแพ็กเกจหรือ smooth animation ที่ตามไม่ทันข้อความถี่ | ไม่เห็นท้ายบทความ หรือมีปุ่มที่กดแล้วไม่กลับไปติดตาม |
| resize observer | `ResizeObserver` ปรับท้ายช่องเมื่อขนาดช่องอ่านเปลี่ยนและยังตามสด; disconnect ตอนถอด component | รองรับสลับแนวมือถือ/เปลี่ยนหน้าต่างโดยไม่รอท่อนถัดไป ไม่ใช้ interval คอยตรวจขนาด | หลังเปลี่ยนขนาดจออาจยังอ้างว่าตามสดแต่ข้อความท้ายอยู่ใต้ขอบช่อง |
| `missing/pending` และสถานะเดียว | นับท่อนที่ไม่มีคำแปล/กำลังรอ แสดง `role=status` จุดเดียว และเก็บต้นฉบับไทยทุกท่อน | ไม่ใส่ข้อความ error ขนาดเท่าคำแปลซ้ำในทุก span และไม่สร้างคำแปลจำลอง | บทความเต็มไปด้วย Translation unavailable จนอ่านเนื้อหาที่สำเร็จไม่รู้เรื่อง |
| CSS เอกสาร | `.transcript-reader` จำกัด 60dvh และเลื่อนได้, `.source-reader` จำกัด 28dvh; ขนาดอังกฤษเท่ากัน 22–64px, wrap ได้ | รักษาธีมเดิมและควบคุมพื้นที่อ่าน ไม่ใช้การ์ดแยกตามจังหวะหยุดพูด | มือถือกลายเป็นรายการยาวที่ขนาดอักษรกระโดดและดูย้อนลำบาก |
| `readBool` / config | อ่าน `GEMINI_FALLBACK_ENABLED` เฉพาะ true/false; เปลี่ยน default เป็น 3.5 Flash Lite | ค่าที่พิมพ์ผิดควรแจ้งตอนเริ่ม ไม่แปลง string false เป็น true ด้วย Boolean() | เข้าใจว่าปิด fallback แล้วแต่ยังเรียก API อยู่ |
| `callApi` / `TranslationError` | เก็บ HTTP status และ Retry-After ที่จำกัด 1–300 วินาที; 429 ไม่ retry ทันที | เคารพเวลาพักของ provider และไม่ส่ง raw response/key ให้ client | ยิงซ้ำระหว่างถูกจำกัดและกินเวลา/โควตาโดยไม่ช่วยให้แปลสำเร็จ |
| `translatePrimary` | พัก primary หลัง 429 ตาม Retry-After (ไม่มีใช้ 60 วินาที); พักข้อผิดพลาดชั่วคราว 3 วินาทีเฉพาะเมื่อมี Gemini สำรอง; ถ้าไม่มีสำรองยัง retry final หลัง 300ms ตามเดิม | ป้องกันการยิงซ้ำทุก interim/final โดยไม่ทำให้การ retry เมื่อใช้ provider เดียวถูก cooldown ปฏิเสธก่อนลองจริง | ทุกท่อนยิง endpoint ที่กำลังปฏิเสธ หรือ transient failure ครั้งเดียวทำให้ final ล้มทั้งที่ลองใหม่ได้ |
| `translateSegment` fallback | เมื่อ primary ล้ม ใช้ refiner แปลเฉพาะ final; ตั้ง refined และรายงานชื่อ provider จริง ไม่ refine ซ้ำ | รักษาเส้นทางเร็วเมื่อปกติและไม่ใช้ Gemini กับ interim ที่เปลี่ยนหลายครั้ง | primary 429 แล้วไม่มีอังกฤษ หรือเรียก Gemini สองครั้งต่อ final |
| `previousContext` | เลือก 3 final ก่อนหน้าเรียง seq ส่ง source/translation ที่มีให้ทั้ง refine และ fallback | ใช้บริบทเดียวกัน ไม่รอประโยคก่อนหน้าจนต่อกันเป็นคิว | ความหมายขาดบริบทหรือการพูดต่อเนื่องต้องรอทีละประโยค |
| `translateFallback` | Map cache และ in-flight Promise ตามข้อความ ภาษา และบริบท จำกัด cache 2000 รายการ | ลดคำขอซ้ำ ใช้ refiner instance เดียวกับงานขัดเกลาเพื่อรวม RPM | readiness/หลายผู้ฟังขอคำเดิมพร้อมกันแล้วกินโควตาซ้ำ |
| `checkTranslation` / HTTP check | `/api/translate/check` เรียก policy primary→fallback เดียวกับ final และคืน provider ที่ใช้จริง | ปุ่มตรวจต้องตรวจเส้นทางเดียวกับที่ผู้ฟังได้รับ ไม่ทดสอบเฉพาะ primary | ปุ่มบอกเสียทั้งที่สำรองแปลได้ หรือแสดงชื่อ provider ผิด |
| refiner cooldown | เก็บ blockedUntil หลัง Gemini 429/ข้อผิดพลาดชั่วคราว; ใช้ rolling RPM เดียวร่วมทุก session | ไม่เพิ่มคิวรอหรือ retry ถี่ แต่คงคำแปลเร็ว/ต้นฉบับเมื่อหมดโควตา | บริการเสริมเรียกซ้ำระหว่างติดลิมิตและทำให้ระบบหลักรอนาน |
| stale-result guards | ตรวจ ended/expiry, object ของ segment และ rev ก่อนนำผลแปลสำรองมาแสดง | เก็บหลักการเดิมของการแปล ไม่เชื่อเพียงรหัสเพราะ clear อาจใช้ ID ซ้ำ | ผลเก่ากลับมาหลังล้างหรือจบ session |

## เครื่องมือทดสอบ (รายละเอียด)

`tools/browser-test.mjs` ใช้ Node WebSocket ติดต่อ Chrome DevTools Protocol (คำสั่งสำหรับควบคุม browser ในการทดสอบ) เปิด profile ชั่วคราวแยกจาก browser ส่วนตัว รัน built UI + Express/Socket.IO จริง แล้วจำลองเฉพาะเสียง/อุปกรณ์/provider ในบริบท test เพราะเสียงจริงต้องให้ผู้ใช้พูดด้วยอุปกรณ์จริง ไม่ติดตั้ง Playwright/Puppeteer เพิ่ม `CDP.send/evaluate/wait/click/screenshot` ทำหน้าที่ส่งคำสั่ง รอ DOM ใช้งานปุ่ม และเก็บภาพพร้อมตรวจ overflow หากไม่ทดสอบผ่าน browser จะตรวจไม่พบปัญหาการคืนสิทธิ์หลัง refresh, clipboard, dialog และลำดับ reconnect

`test/outbox.test.ts` ทดสอบคิวและ retry โดยควบคุมเวลา `test/refiner.test.ts` ใช้ fake/deferred promises (Promise ที่ test กำหนดเวลาสำเร็จเอง) เพื่อพิสูจน์ผลกลับช้า, failure, context, RPM และ timeout การใช้ fake ใน test ทำให้ตรวจกรณีผิดพลาดได้แน่นอน ไม่รอโควตาหรือทำ API ล่มจริง ส่วนการเรียก Google Translate จริงคงไว้ และ Gemini จริง skip เฉพาะเมื่อไม่มี key

`tools/production-smoke.mjs` ใช้ `fetch` และ `socket.io-client` ที่มีอยู่ เชื่อม `npm start` จริง ตรวจ health/HTML ของสองเส้นทาง สร้าง Session ทดสอบ ใช้ provider จริงแปลข้อความไปยังผู้ฟังสอง client แล้วจบ Session คืนทรัพยากรใน finally เลือกทดสอบแบบนี้เพิ่มจาก fake tests เพราะต้องพิสูจน์ว่าคำสั่ง production, static files, socket และเครือข่าย provider ทำงานร่วมกันจริง ถ้าไม่ทำอาจมี unit tests ผ่านแต่คำสั่งเปิดใช้งานจริงหา frontend ไม่เจอ

`tools/gemini-fallback-smoke.mjs` import server ที่ build แล้ว ใช้คีย์จาก environment ของ process เท่านั้น บังคับ primary ตอบ 429 เฉพาะ test แล้วเรียก Gemini จริง ไม่แก้ provider production เพื่อพิสูจน์ว่า fallback ทั้งเส้นทางทำงาน ไม่ใช่แค่ API เดี่ยวตอบได้

| ฟังก์ชัน/การตัดสินใจของ smoke test | ทำอะไร/API | เหตุผลและทางเลือก | ถ้าไม่ทำ |
| --- | --- | --- | --- |
| `connect/ack` | Socket.IO WebSocket สองผู้ฟังและผู้พูด; ack มี timeout 8 วินาที | ใช้ socket.io-client เดิมและ protocol จริง ไม่แทน event ด้วยการเรียก method ภายในเพียงอย่างเดียว | มองไม่เห็นความผิดพลาดระหว่าง HTTP สร้าง session กับสิทธิ์ join/socket |
| รอ segment และ assert | รอ event ที่มีอังกฤษ ตรวจคำแปลเหมือนกันและ refined=true, จำกัดเวลา 12 วินาที | พิสูจน์ผลส่งถึงผู้ฟังทั้งสอง ไม่ใช้ log จาก provider เป็นหลักฐานแทนปลายทาง | server เรียก Gemini ได้แต่ไม่มีผู้ฟังได้รับคำแปลก็ยังถูกรายงานว่าผ่าน |
| public config/finally | ตรวจ public config ไม่รวม key, จบ session และ disconnect/close ใน finally | ไม่เขียนคีย์ลงไฟล์ ไม่ทิ้ง socket/server เมื่อทดสอบล้ม | key อาจรั่วหรือ process ทดสอบค้างและกินพอร์ต |
| browser harness cleanup | ปิด Chrome โปรไฟล์ test ก่อนรอ HTTP close | หยุด client reconnect ก่อนปิด server ไม่แตะ Chrome ส่วนตัว | test แสดงว่าผ่านแล้วแต่ process ไม่จบเพราะยังมี client ติดต่อ |
