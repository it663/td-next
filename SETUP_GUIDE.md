# คู่มือ Deploy TD Next ขึ้น Cloud
## Firebase Firestore + GitHub Pages

> เป้าหมาย: ให้ทีมเข้าใช้แอปผ่านลิงก์เดียวกัน เห็นข้อมูลชุดเดียวกัน real-time
> เวลารวม: ~1 ชั่วโมง · ค่าใช้จ่าย: ฟรี

---

## ภาพรวมระบบ

```
ทีมงาน → เปิดลิงก์ GitHub Pages (เว็บฟรี)
       → login ด้วย Google ของตัวเอง
       → ข้อมูลทั้งหมดอยู่ใน Firebase Firestore (เก็บส่วนกลาง)
       → รูปภาพอยู่ใน Firebase Storage
       → security rules จำกัดเฉพาะ email ที่อยู่ใน whitelist
```

**สิ่งที่ต้องเตรียม:**
- บัญชี Google (อันที่จะเป็น admin — แนะนำใช้ thaidrill.ai@gmail.com)
- บัญชี GitHub (สมัครฟรี https://github.com/signup)
- เวลา ~1 ชั่วโมง

---

# เฟส 1 — ตั้งค่า Firebase (~15 นาที)

## 1.1 สร้าง Firebase Project

1. เปิด https://console.firebase.google.com
2. กด **Add project**
3. ตั้งชื่อ เช่น `td-next` → Continue
4. **ปิด** Google Analytics (ไม่จำเป็น) → Create project
5. รอสักครู่ → Continue

## 1.2 เปิด Firestore Database

1. เมนูซ้าย → **Build → Firestore Database**
2. กด **Create database**
3. Region: เลือก **`asia-southeast1` (Singapore)** ← ใกล้ไทยที่สุด
4. เลือก **Start in test mode** (เราจะแก้ rules ในเฟส 5)
5. กด Enable / Create

## 1.3 เปิด Storage

1. เมนูซ้าย → **Build → Storage**
2. กด **Get started**
3. เลือก **Start in test mode**
4. Region: ใช้อันเดียวกับ Firestore (`asia-southeast1`)
5. Done

## 1.4 เปิด Authentication (Google Sign-In)

1. เมนูซ้าย → **Build → Authentication**
2. กด **Get started**
3. tab **Sign-in method**
4. คลิก **Google** → toggle **Enable**
5. ใส่ project public-facing name + support email (ของคุณ)
6. Save

## 1.5 เพิ่ม Web App + คัดลอก Config

1. กดไอคอน ⚙ ข้าง **Project Overview** → **Project settings**
2. เลื่อนลงหา **Your apps** → กดไอคอน **`</>`** (Web)
3. ตั้งชื่อ app: `TD Next Web` → **ไม่ต้อง** ติ๊ก Firebase Hosting → Register app
4. หน้าถัดมาจะโชว์โค้ดประมาณนี้:

```javascript
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "td-next.firebaseapp.com",
  projectId: "td-next",
  storageBucket: "td-next.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc..."
};
```

5. **คัดลอกทั้งบล็อก** เก็บไว้ — ส่งให้ผมในแชต

> ⚠ **หมายเหตุความปลอดภัย:** `apiKey` ของ Firebase web SDK ไม่ใช่ความลับ ใส่ลงโค้ด public ได้ปกติ การควบคุมความปลอดภัยจริงทำผ่าน **Security Rules** ในเฟส 5

---

# เฟส 2 — ติดตั้ง Git + สร้าง GitHub Repo (~15 นาที)

## 2.1 สร้างบัญชี GitHub (ถ้ายังไม่มี)

1. เปิด https://github.com/signup
2. กรอก email, password, username (ชื่อนี้จะปรากฏใน URL ของเว็บ เช่น `username.github.io`)
3. ยืนยัน email

## 2.2 ติดตั้ง Git บนเครื่อง (Windows)

1. ดาวน์โหลด https://git-scm.com/download/win
2. ติดตั้งด้วย default settings
3. เปิด PowerShell ใหม่ ตรวจสอบ:
```powershell
git --version
```

## 2.3 ตั้งค่า Git (ครั้งแรกครั้งเดียว)

```powershell
git config --global user.name "ชื่อคุณ"
git config --global user.email "email@gmail.com"
```

## 2.4 สร้าง Repository บน GitHub

1. login GitHub → กด **+** มุมขวาบน → **New repository**
2. Repository name: `td-next` (หรือชื่ออื่น)
3. เลือก **Public** (ต้อง public ถึงจะใช้ Pages ฟรีได้)
4. **ไม่ต้อง** ติ๊ก Add README/license
5. Create repository
6. หน้าถัดมาจะโชว์คำสั่ง — เก็บ URL ของ repo ไว้ เช่น `https://github.com/username/td-next.git`

## 2.5 Push โค้ดขึ้น GitHub

เปิด PowerShell ในโฟลเดอร์โปรเจกต์ (`d:\work thai dril and TDNEXT\test code`):

```powershell
git init
git add .
git commit -m "initial commit"
git branch -M main
git remote add origin https://github.com/USERNAME/td-next.git
git push -u origin main
```

(เปลี่ยน `USERNAME` เป็นชื่อ GitHub ของคุณ)

ครั้งแรกอาจถาม login → ใช้ Personal Access Token (สร้างได้ที่ Settings → Developer settings → Tokens)

---

# เฟส 3 — เปิด GitHub Pages (~5 นาที)

## 3.1 เปิด Pages

1. ในหน้า repo บน GitHub → tab **Settings**
2. เมนูซ้าย → **Pages**
3. **Source**: เลือก **Deploy from a branch**
4. **Branch**: เลือก **main** → folder **/(root)** → Save
5. รอ 1-2 นาที → URL จะปรากฏที่ด้านบนของหน้านี้
   - เช่น `https://username.github.io/td-next/`

## 3.2 ตรวจสอบว่าเปิดได้

เปิดลิงก์ที่ได้ + ต่อท้ายด้วย `GPS_Next_Task_Tracker.html`

เช่น `https://username.github.io/td-next/GPS_Next_Task_Tracker.html`

> ⚠ ตอนนี้แอปจะ **ยังเชื่อม Drive ไม่ได้** เพราะ OAuth ยังไม่ authorize domain ใหม่ → ทำต่อในเฟส 4

---

# เฟส 4 — เพิ่ม URL ใหม่ใน OAuth (~5 นาที)

## 4.1 เพิ่มใน Google Cloud Console

1. เปิด https://console.cloud.google.com
2. มุมบน เลือก project ที่ผูกกับ OAuth Client ID เดิม (ที่สร้าง `95061720494-...` ไว้)
3. เมนูซ้าย → **APIs & Services → Credentials**
4. คลิกที่ **OAuth 2.0 Client IDs** อันที่ใช้อยู่
5. **Authorized JavaScript origins** → กด **+ ADD URI** เพิ่ม:
   - `https://username.github.io`
6. **Authorized redirect URIs** → กด **+ ADD URI** เพิ่ม:
   - `https://username.github.io`
7. Save

(เปลี่ยน `username` เป็นชื่อ GitHub ของคุณ)

## 4.2 เพิ่มใน Firebase Auth Authorized Domains

1. กลับไป Firebase Console
2. **Build → Authentication → Settings**
3. tab **Authorized domains** → **Add domain**
4. ใส่ `username.github.io` → Add

---

# เฟส 5 — ตั้ง Security Rules (~5 นาที)

> เปลี่ยนจาก "test mode" (ใครก็ read/write ได้) → เฉพาะ email ทีมเท่านั้น

## 5.1 เตรียมรายชื่อ email ทีม

ทำลิสต์ email Google ของทุกคนในทีม เช่น:
```
thaidrill.ai@gmail.com
member1@gmail.com
member2@thaidrill.com
```

## 5.2 ใส่ Rules ใน Firestore

1. Firebase Console → **Firestore Database** → tab **Rules**
2. ลบของเดิมออก แล้ววางอันนี้:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAllowed() {
      return request.auth != null && request.auth.token.email in [
        'thaidrill.ai@gmail.com',
        'member1@gmail.com',
        'member2@thaidrill.com'
      ];
    }
    match /{document=**} {
      allow read, write: if isAllowed();
    }
  }
}
```

3. **Publish**

## 5.3 ใส่ Rules ใน Storage

1. Firebase Console → **Storage** → tab **Rules**
2. วาง:

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    function isAllowed() {
      return request.auth != null && request.auth.token.email in [
        'thaidrill.ai@gmail.com',
        'member1@gmail.com',
        'member2@thaidrill.com'
      ];
    }
    match /{allPaths=**} {
      allow read, write: if isAllowed();
    }
  }
}
```

3. **Publish**

> 💡 ภายหลังถ้ามีคนเข้าใหม่/ออก → แค่กลับมาแก้ลิสต์ email ใน rules แล้ว Publish ใหม่

---

# เฟส 6 — ทดสอบ + แชร์

## 6.1 ทดสอบกับเครื่อง/บัญชีอื่น

1. เปิดเบราว์เซอร์ใหม่ (incognito) หรือเครื่องอื่น
2. เปิดลิงก์ `https://username.github.io/td-next/GPS_Next_Task_Tracker.html`
3. กด **Sign in with Google** → login ด้วย email ที่อยู่ใน whitelist
4. ลองเพิ่มงาน → กลับมาเปิดบนเครื่องคุณ → ต้องเห็นเหมือนกัน

## 6.2 แชร์ลิงก์ทีม

ส่งลิงก์ + วิธีใช้สั้นๆ เช่น:

> 📌 เปิดลิงก์: https://username.github.io/td-next/GPS_Next_Task_Tracker.html
> 📌 login ด้วย Google ของบริษัท
> 📌 ถ้าเข้าไม่ได้ บอกพี่ ___ ให้เพิ่ม email ใน whitelist

---

# 🚨 ปัญหาที่อาจเจอ + วิธีแก้

## "OAuth error: redirect_uri_mismatch"
→ ลืมเพิ่ม URL ใหม่ใน Google Cloud Credentials (เฟส 4.1)

## "Missing or insufficient permissions" (Firestore)
→ email ที่ login ไม่อยู่ใน whitelist ของ rules (เฟส 5)

## หน้า GitHub Pages ขึ้น 404
→ รอ 1-2 นาทีหลัง enable Pages · ตรวจ branch ตั้งเป็น `main`
→ ตรวจ path ของไฟล์: ต้องลงท้ายด้วย `/GPS_Next_Task_Tracker.html`

## แก้โค้ดแล้วเว็บไม่อัปเดต
→ GitHub Pages cache ~1 นาที · หลัง push:
```powershell
git add .
git commit -m "update"
git push
```
→ รอ 1-2 นาทีแล้วรีเฟรช (Ctrl+F5 hard refresh)

## รูปภาพไม่ขึ้นหลัง migrate
→ รูปเก่าอยู่ใน Drive · ต้อง re-upload หรือใช้ migration script (จะมีในตอนแก้โค้ด)

---

# 📋 Checklist สรุป

- [ ] เฟส 1: สร้าง Firebase project + Firestore + Storage + Auth + Web app
- [ ] เฟส 1.5: ส่ง `firebaseConfig` ให้ผมในแชต
- [ ] เฟส 2: ติดตั้ง Git + สร้าง GitHub repo + push
- [ ] เฟส 3: เปิด GitHub Pages
- [ ] เฟส 4: เพิ่ม URL ใหม่ใน Google Cloud + Firebase Auth
- [ ] เฟส 5: ตั้ง security rules + ใส่ email ทีม
- [ ] เฟส 6: ทดสอบ + แชร์ลิงก์

ระหว่างทาง: ผมจะแก้โค้ดในระบบให้ใช้ Firestore แทน Drive (ระหว่างคุณทำเฟส 1-3)

ติดตรงไหนถามได้ทุกขั้น
