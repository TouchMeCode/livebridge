---
name: LIVEBRIDGE
description: ศูนย์ควบคุมการนำเสนอและคำบรรยายสดภาษาไทยเป็นอังกฤษ
colors:
  blue: "#174fbe"
  blue-hover: "#113d95"
  ink: "#172b48"
  muted: "#53657c"
  line: "#dce3ec"
  surface: "#fff"
  ground: "#f3f6fa"
  field-line: "#bbc9d9"
  control-hover: "#ecf2fc"
  focus: "#3972d5"
  ready-text: "#166041"
  ready-surface: "#edf8f1"
  ready-line: "#bbddc9"
  danger: "#ad2439"
  warning-text: "#745019"
  warning-surface: "#fff7e7"
  warning-line: "#dcc087"
typography:
  headline:
    fontFamily: 'system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", "Leelawadee UI", "Thonburi", Tahoma, sans-serif'
    fontSize: "clamp(1.35rem, 2.6vw, 1.8rem)"
    fontWeight: 700
    lineHeight: 1.4
  title:
    fontFamily: 'system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", "Leelawadee UI", "Thonburi", Tahoma, sans-serif'
    fontSize: "1.05rem"
    fontWeight: 700
  body:
    fontFamily: 'system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", "Leelawadee UI", "Thonburi", Tahoma, sans-serif'
    lineHeight: 1.65
  label:
    fontFamily: 'system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", "Leelawadee UI", "Thonburi", Tahoma, sans-serif'
    fontSize: ".9rem"
    fontWeight: 600
  caption:
    fontFamily: 'system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", "Leelawadee UI", "Thonburi", Tahoma, sans-serif'
    fontSize: "34px"
    fontWeight: 500
    lineHeight: 1.45
rounded:
  control: "8px"
  panel: "14px"
  pill: "99px"
spacing:
  compact: "8px"
  control-y: "9px"
  control-x: "14px"
  mobile-panel: "20px"
  section: "24px"
  panel: "26px"
components:
  button-primary:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "9px 14px"
  button-primary-hover:
    backgroundColor: "{colors.blue-hover}"
    textColor: "{colors.surface}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "9px 14px"
  button-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
    padding: "9px 14px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "9px 14px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "26px"
  status-ready:
    backgroundColor: "{colors.ready-surface}"
    textColor: "{colors.ready-text}"
    rounded: "{rounded.pill}"
    padding: "5px 10px"
---

# Design System: LIVEBRIDGE

## Overview

**Creative North Star: "Professional Control Center"**

LIVEBRIDGE ใช้ศูนย์ควบคุมที่อ่านสถานะและลงมือทำได้ทันที พื้นผิวขาวบนพื้นเทาฟ้า ตัวอักษรน้ำเงินเข้ม และปุ่มหลักสีน้ำเงินสร้างบรรยากาศเรียบ มืออาชีพ ตามทิศทางที่ผู้ใช้กำหนด สีเขียวบอกความพร้อมหรือกำลังทำงาน สีแดงใช้กับข้อผิดพลาดและการจบ Session

ความหนาแน่นปรับตามหน้าที่: ผู้พูดเห็นเครื่องมือและข้อความเป็นกลุ่ม ส่วนผู้ฟังอ่านคำบรรยายตัวใหญ่โดยมีเครื่องมือขนาดเล็กอยู่ด้านบน ใช้ฟอนต์ระบบที่รองรับภาษาไทยเพื่อให้อ่านได้ตั้งแต่เปิดหน้าโดยไม่รอโหลดฟอนต์ ไม่มีภาพตกแต่งแบบบิตแมป; ภาพ QR เป็นข้อมูลที่สร้างจากลิงก์ Session จริงด้วย `QRCode.toDataURL`

**Key Characteristics:**

- พื้นขาว เส้นแบ่งบาง และสีฟ้าเทาที่สงบ
- แสดงสถานะด้วยข้อความประกอบสีเสมอ
- อังกฤษต่อเนื่องเป็นเอกสารเดียวตามลำดับที่พูด และภาษาไทยตัดบรรทัดได้บนมือถือ
- ปุ่มและช่องควบคุมสูงอย่างน้อย 44px พร้อมเส้นโฟกัสที่มองเห็น

## Colors

พาเลตใช้สีน้ำเงินเป็นสีหลักและกลุ่มสีกลางเย็น โดยมีสีสถานะตามความหมาย ค่าอ้างอิงที่ใช้จริงอยู่ใน frontmatter; ชื่อด้านล่างอธิบายหน้าที่ของค่านั้น

### Primary

- **น้ำเงินควบคุม** (`blue`): ปุ่มเริ่มงาน ลิงก์ ตัวบ่งชี้แบรนด์ และเส้นรอคำบรรยาย
- **น้ำเงินกดชัด** (`blue-hover`): พื้นปุ่มหลักเมื่อชี้เมาส์
- **ฟ้าโฟกัส** (`focus`): เส้นโฟกัสรอบองค์ประกอบที่ผู้ใช้เลือกด้วยคีย์บอร์ด

### Secondary

- **เขียวพร้อมใช้งาน** (`ready-text`, `ready-surface`, `ready-line`): ป้ายสถานะพร้อมหรือเชื่อมต่อแล้ว; ปุ่มไมค์ขณะเปิดใช้เขียวชุดเฉพาะที่ระบุใน component snippet
- **แดงต้องจัดการ** (`danger`): ข้อผิดพลาดและข้อความปุ่มจบ Session
- **อำพันแจ้งเตือน** (`warning-text`, `warning-surface`, `warning-line`): กล่องข้อความที่ช่วยให้ผู้ใช้แก้สถานการณ์ได้

### Neutral

- **หมึกน้ำเงิน** (`ink`): ข้อความหลัก
- **หมึกข้อมูลรอง** (`muted`): คำอธิบาย ภาษาไทยประกอบคำแปล และคำแปลระหว่างประมวลผล
- **ขาวพื้นผิว** (`surface`) กับ **เทาฟ้าพื้นหลัง** (`ground`): แยกกลุ่มข้อมูลโดยไม่พึ่งเงา
- **เส้นแบ่งอ่อน** (`line`) กับ **เส้นช่องควบคุม** (`field-line`): บอกขอบเขตและลำดับเนื้อหา
- **ฟ้าเมื่อชี้** (`control-hover`): ปฏิกิริยาของปุ่มรองเมื่อชี้เมาส์

**The Status Has Words Rule.** สถานะต้องมีข้อความกำกับสี เช่น Connected, Live หรือกำลังต่อใหม่ เพื่อให้เข้าใจได้แม้แยกสีไม่ได้

## Typography

**Display Font / Body Font:** ใช้ชุดฟอนต์ระบบเดียวกันตาม `fontFamily` ใน frontmatter รองรับ Windows, macOS/iOS และ Android โดยไม่เพิ่มฟอนต์จากเครือข่าย

**Character:** ตัวอักษรตรง อ่านง่าย มีน้ำหนักหนาช่วยแยกหัวเรื่องและส่วนควบคุม ระยะบรรทัดคำบรรยายเผื่อสระและวรรณยุกต์ไทย

### Hierarchy

- **Headline:** หัวเรื่องหลักผู้พูดปรับขนาดด้วย `clamp`; หน้ารอผู้ฟังใช้ `clamp(1.6rem, 4vw, 2.4rem)`
- **Title:** หัวแผงควบคุมและหัวประวัติข้อความ
- **Body:** คำอธิบายใช้ line-height ตามบทบาท body; ตัวอักษรทั่วไปสืบทอดขนาดเริ่มต้นของระบบ
- **Label:** ป้ายช่องภาษาและรหัสเข้าใช้งาน
- **Caption:** ค่าเริ่มต้นผู้ฟัง 34px ปรับได้ตามชุด 22, 28, 34, 42, 52, 64px; ทุกท่อนใช้น้ำหนัก 500 และขนาดเท่ากัน กว้างไม่เกิน 65ch เรียงตามการพูดในย่อหน้าเดียว
- **Thai caption:** ขนาด `clamp(1rem, calc(var(--caption-size) * .6), 1.5rem)` อยู่ใต้ภาษาอังกฤษ ผู้ฟังเลือกซ่อนหรือแสดงได้
- **Interim:** คำแปลที่ยังไม่ final ใช้หมึกข้อมูลรอง ตัวเอียง และน้ำหนัก 400 โดยไม่ลด opacity ของทั้งประโยค

**The Readable Thai Rule.** ข้อความถอดเสียงไทยและคำบรรยายใช้ `overflow-wrap: anywhere` กับ line-height 1.45 เพื่อไม่ให้ข้อความยาวดันความกว้างหน้าจอ

## Layout

หน้าผู้พูดกว้างสูงสุด 1420px มีระยะขอบภายใน 28px 36px 48px บน desktop แผงหลักแบ่งเป็นคอลัมน์ยืดหยุ่น `minmax(0, 1fr)` กับคอลัมน์ QR 330px ห่างกัน 24px แผงและคอลัมน์ภายในมี `min-width: 0` เพื่อให้เนื้อหายาวย่อและตัดบรรทัดได้ แถวภาษาใช้สองช่องยืดหยุ่นคั่นลูกศร 24px

ที่ความกว้างไม่เกิน 950px คอลัมน์ QR เหลือ 280px ช่องว่างเหลือ 16px และแผงลด padding เป็น 20px; ไม่เกิน 720px เปลี่ยนเป็นคอลัมน์เดียว หน้าผู้พูดมีระยะซ้ายขวา 14px หัวแผงและป้ายสถานะขึ้นบรรทัดได้

หน้าผู้ฟังกว้างสูงสุด 1200px เว้นขอบซ้ายขวาอย่างน้อย 32px บน desktop และ 20px บนมือถือ พื้นที่ปลอดภัยรอบรอยบากและขอบจอใช้ `env(safe-area-inset-*)` แถบเครื่องมือขึ้นบรรทัดได้ อังกฤษเป็นย่อหน้าเดียวในช่องเลื่อนได้สูงสุด 60dvh ไทยอยู่อีกส่วนสูงสุด 28dvh ในแผงเดียว ไม่มีเส้นแบ่งรายท่อน ตามท้ายอัตโนมัติจนผู้ใช้เลื่อนย้อนอ่าน แล้วใช้ Back to live เพื่อกลับท้าย

## Elevation & Depth

ระบบไม่มี box-shadow และไม่มี motion token ที่ประกาศไว้ ความลึกเกิดจากพื้นผิวขาวบนพื้นเทาฟ้า เส้นขอบบาง และช่องว่าง แผง QR แบบขยายใช้ native `<dialog>` พร้อมฉากหลัง `#11243fe6` เพื่อแยกบริบทจากหน้าควบคุม โดยไม่เพิ่มเงาหรือแอนิเมชันตกแต่ง

## Shapes

ช่องควบคุมและกล่องแจ้งเตือนใช้มุมโค้งตาม `control` แผงและ dialog ใช้มุมตาม `panel` ส่วนป้ายสถานะเป็นเม็ดยาตาม `pill` เส้นขอบหลักหนา 1px จุดแบรนด์และจุด Live เป็นวงกลม 8px QR รักษาสัดส่วนจัตุรัสบนพื้นขาวเพื่อการสแกน

## Components

### Buttons

ปุ่มอ่านชัดและมีพื้นที่กดจริง ทุกปุ่มสูงอย่างน้อย 44px ใช้ padding ตาม component token และน้ำหนัก 600 ปุ่มหลักใช้น้ำเงินกับข้อความขาว ปุ่มรองพื้นขาวมีเส้นขอบ ปุ่มจบ Session ใช้ข้อความแดงและมีการยืนยันก่อนทำงาน

เมื่อชี้เมาส์ปุ่มรองเปลี่ยนพื้นเป็นฟ้าอ่อนและเส้นเป็นน้ำเงิน ปุ่มหลักเปลี่ยนเป็นน้ำเงินเข้ม โฟกัสใช้ outline 3px ห่างจากองค์ประกอบ 3px ปุ่ม disabled ใช้ opacity .48 และ cursor `not-allowed`

### Chips

ป้ายสถานะเป็นข้อมูล ไม่ใช่ปุ่ม มีข้อความเล็ก .75rem เส้นขอบ และ padding 5px 10px สถานะพร้อมใช้สีเขียว สถานะอื่นใช้พื้นขาวและหมึกข้อมูลรอง ไม่มีการสร้างสีเขียวแทนผลตรวจระบบจริง

### Cards / Containers

แผงสีขาวมีเส้นขอบอ่อนและ padding ตาม `panel` ลดตาม breakpoint แผงไมค์ ประวัติ และ QR แยกกลุ่มด้วยระยะห่างและหัวเรื่อง ใช้ `min-width: 0` เพื่อไม่ให้ URL หรือคำไทยยาวดันแผง

### Inputs / Fields

ใช้ native input/select เพื่อรักษาพฤติกรรมคีย์บอร์ดและเมนูของเครื่อง มีเส้นขอบและมุมเดียวกับปุ่ม ช่องรหัสเต็มความกว้างและ caret สีน้ำเงิน ช่องภาษาย่อได้และมีป้ายกำกับ ภาษาอื่นนอกจาก Thai → English แสดง Coming soon และเลือกไม่ได้

### Navigation

แถบแบรนด์ใช้ LIVEBRIDGE น้ำหนัก 800 ขนาด 1.45rem ระยะตัวอักษร -.035em กับจุดน้ำเงิน ไม่มีเมนูนำทางหลายชั้น หน้าผู้พูดมีลิงก์แบรนด์กลับ `/` หน้าผู้ฟังเป็นข้อความแบรนด์เพื่อคงการอ่าน Session ปัจจุบัน

### Microphone Control

ปุ่มไมค์เต็มความกว้าง มีไอคอน SVG ขนาด 28px ข้อความหลักและสถานะด้านขวา เมื่อเปิดเปลี่ยนเป็นเขียว แถบระดับเสียงเป็น native `<meter>` สูง 10px รับระดับเสียงจริง ผู้พูดใช้ Web Speech API บน desktop Chrome/Edge; สถานะไม่รองรับหรือขัดข้องต้องบอกตรงตามระบบ

### Live Captions

ภาษาอังกฤษเป็นเนื้อหาหลักในย่อหน้าเดียวต่อเนื่อง ส่วนภาษาไทยรวมเป็นอีกย่อหน้าที่ซ่อนได้ ขนาดทุกท่อนเท่ากันและ A−/A+ มีขอบเขตพร้อม disabled เมื่อถึงขอบ ข้อความระหว่างประมวลผลใช้สี muted และตัวเอียง ข้อผิดพลาดสรุปครั้งเดียวเหนือเนื้อหา ไม่แทรกคำเตือนใหญ่ซ้ำในบทความ ข้อความยาวต้องห่อบรรทัดทั้งสองภาษา

### QR Invitation

QR สร้างจาก URL ของ Session ปัจจุบันด้วย `QRCode.toDataURL` และมีข้อความทางเลือก ลิงก์ตัดบรรทัดได้ ปุ่มคัดลอกแสดงผล Copied เมื่อทำสำเร็จ ปุ่มขยายเปิด native dialog ที่ปิดด้วยปุ่มหรือ Escape ได้ ภาพ QR เป็นบิตแมปเพื่อการใช้งานจริง ไม่ใช่ภาพตกแต่งของแบรนด์

## Do's and Don'ts

### Do:

- **Do** รักษาพื้นขาว น้ำเงิน และตัวอักษรระบบที่รองรับไทยตามค่าจริงใน frontmatter
- **Do** รักษาความสูงควบคุมอย่างน้อย 44px และเส้นโฟกัสที่มองเห็น
- **Do** ทดสอบคำไทยยาวและ URL ยาวบนมือถือ โดยไม่มีการเลื่อนแนวนอน
- **Do** คงขนาดที่ผู้ฟังเลือก และให้ย้อนอ่านได้โดยไม่ถูกดึงกลับท้ายจนกด Back to live
- **Do** ใช้ข้อความกำกับสถานะและแสดง Coming soon สำหรับภาษาที่ยังไม่เปิด

### Don't:

- **Don't** เปลี่ยนแนวทางศูนย์ควบคุมขาวน้ำเงินเป็นธีมตกแต่งใหม่โดยไม่มีคำขอ
- **Don't** ลด opacity ของคำแปล interim ทั้งประโยคจนอ่านยาก
- **Don't** เพิ่มภาพตกแต่งหรือฟอนต์เครือข่ายเพื่อแทนระบบที่มีอยู่
- **Don't** ทำให้สีเขียวหรือแถบระดับเสียงแสดงสถานะที่ไม่ได้มาจากระบบจริง
