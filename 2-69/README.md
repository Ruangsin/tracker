# ระบบเก็บคะแนน 2/2569 — วิธีติดตั้ง

1. สร้าง Google Sheet ไฟล์ใหม่ (อย่าใช้ไฟล์เทอม 1) → ส่วนขยาย > Apps Script
2. วางเนื้อหา Code.gs ทับของเดิม แล้วบันทึก
3. เลือกฟังก์ชัน `setup` กด Run และอนุญาตสิทธิ์ (ได้ชีต Courses, Students, Assignments, Scores)
4. การตั้งค่าโปรเจกต์ > Script properties > เพิ่ม `TEACHER_PASSWORD` (อย่างน้อย 8 ตัว ควรยาวและเดายาก)
5. Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone → คัดลอก URL ที่ลงท้าย /exec
6. วาง URL ใน config.js ระหว่างเครื่องหมายคำพูด
7. GitHub repo `tracker` > Add file > Upload files > ลากทั้งโฟลเดอร์ `2-69` ขึ้นไป
   - อาจารย์: https://ruangsin.github.io/tracker/2-69/#teacher
   - นักศึกษา: https://ruangsin.github.io/tracker/2-69/
8. เข้าหน้าอาจารย์ > เลือกวิชา > เพิ่มรายชื่อ (วาง 2 คอลัมน์ รหัส + ชื่อ จาก Excel)

## ใช้งาน
- คลิกหัวคอลัมน์งานเพื่อแก้ชื่อ คะแนนเต็ม วันที่ ซ่อน หรือลบ
- ช่องว่าง = ยังไม่มีคะแนน, 0 = ได้ศูนย์
- วางคะแนนจาก Excel ได้ทั้งคอลัมน์ (เรียงตามเลขที่) แล้วกดบันทึก
- เปิดใช้ PIN: เพิ่มรายชื่อให้ครบ แล้วรัน `generatePins` ใน Apps Script ดู PIN ในชีต Students และแจกรายคน
- ลบหรือแก้รายชื่อ: แก้ในชีต Students
- แก้ Code.gs ภายหลัง: Deploy > Manage deployments > แก้ไข > New version (URL เดิม)
